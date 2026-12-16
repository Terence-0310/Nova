/**
 * Bước 4–6 của pipeline (§9): kiểm tra quyền truy cập → tải nội dung được phép → tách văn bản.
 *
 *   npx tsx knowledge/scripts/fetch-sources.ts [--dry-run] [--force] [--only SRC-ID,...] [--max N]
 *
 * - Chỉ tải nguồn có fetch_allowed=true và host nằm trong allowed_hosts.
 * - Tôn trọng robots.txt (User-agent: * và UA của pipeline), giới hạn tốc độ theo host, timeout,
 *   retry có exponential backoff, ngân sách request mỗi lần chạy.
 * - Idempotent: bỏ qua nguồn đã tải trong refetch_after_days (trừ khi --force). Checkpoint sau mỗi nguồn → chạy lại sẽ tiếp tục.
 * - Lưu snapshot (HTML + văn bản) vào raw-authorized/ (KHÔNG commit) chỉ khi license.raw_storage_allowed === true.
 *   Legal notice / REFERENCE_ONLY: lưu vào raw-authorized/_transient/ chỉ để kiểm tra trích đoạn, có thể xóa bất cứ lúc nào.
 * - Không vượt đăng nhập, CAPTCHA, paywall. Gặp 401/403/429 lặp lại → BLOCKED, ghi failure log, đi tiếp.
 * - Không đánh dấu "đã đọc" (CONTENT_INSPECTED) — việc đó chỉ xảy ra khi có bằng chứng được trích và kiểm tra.
 */
import fs from "node:fs";
import path from "node:path";
import { P, readJson, readJsonl, writeJsonl, appendJsonl, sha256, htmlToText, canonicalUrl } from "../lib/io";
import type { SourceRecord } from "../lib/schema";

type Cfg = {
  user_agent: string; timeout_ms: number; max_retries: number; backoff_base_ms: number; per_host_min_interval_ms: number;
  concurrency_hosts: number; max_requests_per_run: number; max_bytes_per_document: number; refetch_after_days: number; allowed_hosts: string[];
};

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(n);
const opt = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const DRY = flag("--dry-run"), FORCE = flag("--force");
const ONLY = opt("--only")?.split(",").map((s) => s.trim());
const cfg = readJson<Cfg>(P.pipeline);
const MAX = Number(opt("--max") ?? cfg.max_requests_per_run);
const CHECKPOINT = path.join(P.checkpoints, "fetch-sources.json");

let requests = 0;
const lastHit = new Map<string, number>();
const robotsCache = new Map<string, string[]>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function throttle(host: string) {
  const wait = (lastHit.get(host) ?? 0) + cfg.per_host_min_interval_ms - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
}

async function rawGet(url: string): Promise<{ status: number; body: string; type: string; lastModified: string | null; etag: string | null }> {
  if (requests >= MAX) throw new Error(`BUDGET: đã đạt giới hạn ${MAX} request/lần chạy`);
  const host = new URL(url).host;
  let attempt = 0;
  for (;;) {
    await throttle(host);
    requests++;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), cfg.timeout_ms);
    try {
      const res = await fetch(url, { headers: { "User-Agent": cfg.user_agent, Accept: "text/html,text/plain;q=0.9,*/*;q=0.5" }, signal: ctrl.signal, redirect: "follow" });
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > cfg.max_bytes_per_document) throw new Error(`quá kích thước (${buf.length} byte)`);
      const out = { status: res.status, body: buf.toString("utf8"), type: res.headers.get("content-type") ?? "", lastModified: res.headers.get("last-modified"), etag: res.headers.get("etag") };
      if ((res.status === 429 || res.status >= 500) && attempt < cfg.max_retries) {
        attempt++;
        await sleep(cfg.backoff_base_ms * 2 ** (attempt - 1));
        continue;
      }
      return out;
    } catch (e) {
      if (String(e).includes("BUDGET")) throw e;
      if (attempt >= cfg.max_retries) throw e;
      attempt++;
      await sleep(cfg.backoff_base_ms * 2 ** (attempt - 1));
    } finally {
      clearTimeout(t);
    }
  }
}

/** Trả về danh sách tiền tố Disallow áp dụng cho UA của pipeline (nhóm * hoặc nhóm khớp tên). */
export function parseRobots(txt: string, ua: string): string[] {
  const groups: { agents: string[]; dis: string[] }[] = [];
  let cur: { agents: string[]; dis: string[] } | null = null;
  let lastWasAgent = false;
  for (const line of txt.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*(#.*)?$/.exec(line);
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2];
    if (k === "user-agent") {
      if (!cur || !lastWasAgent) { cur = { agents: [], dis: [] }; groups.push(cur); }
      cur.agents.push(v.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && k === "disallow" && v) cur.dis.push(v);
    }
  }
  const name = ua.split("/")[0].toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && name.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
  return chosen.flatMap((g) => g.dis);
}

async function robotsAllows(url: string): Promise<boolean> {
  const u = new URL(url);
  if (!robotsCache.has(u.host)) {
    try {
      const r = await rawGet(`${u.protocol}//${u.host}/robots.txt`);
      robotsCache.set(u.host, r.status === 200 ? parseRobots(r.body, cfg.user_agent) : []);
    } catch {
      robotsCache.set(u.host, []); // không đọc được robots.txt → theo quy ước coi như không cấm, nhưng vẫn giới hạn tốc độ
    }
  }
  const pathQ = u.pathname + u.search;
  return !robotsCache.get(u.host)!.some((d) => {
    const re = new RegExp("^" + d.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    return re.test(pathQ);
  });
}

function storeDir(s: SourceRecord): string | null {
  if (s.license.raw_storage_allowed === true) return path.join(P.raw, s.source_id);
  if (s.source_type === "LEGAL_NOTICE" || s.license.category === "REFERENCE_ONLY" || s.license.category === "UNKNOWN_LICENSE")
    return path.join(P.raw, "_transient", s.source_id);
  return null;
}

async function main() {
  const sources = readJsonl<SourceRecord>(P.sources);
  const checkpoint: Record<string, string> = fs.existsSync(CHECKPOINT) ? JSON.parse(fs.readFileSync(CHECKPOINT, "utf8")) : {};
  const runId = new Date().toISOString();
  const summary = { run_id: runId, dry_run: DRY, fetched: 0, unchanged: 0, skipped: 0, blocked: 0, failed: 0 };

  const todo = sources.filter((s) => (!ONLY || ONLY.includes(s.source_id)));
  // Nhóm theo host để chạy song song giữa các host, tuần tự trong cùng host (lịch sự với máy chủ nguồn).
  const byHost = new Map<string, SourceRecord[]>();
  for (const s of todo) {
    const h = new URL(s.canonical_url).host;
    byHost.set(h, [...(byHost.get(h) ?? []), s]);
  }

  const processOne = async (s: SourceRecord) => {
    const log = (status: string, extra: Record<string, unknown> = {}) =>
      !DRY && appendJsonl(P.fetchLog, { run_id: runId, source_id: s.source_id, url: s.canonical_url, status, at: new Date().toISOString(), ...extra });
    const host = new URL(s.canonical_url).host;
    if (!s.fetch_allowed) { summary.skipped++; return console.log(`· ${s.source_id}: fetch_allowed=false (chỉ lưu metadata)`); }
    if (!cfg.allowed_hosts.includes(host)) { summary.skipped++; log("SKIPPED_HOST_NOT_ALLOWED"); return console.log(`· ${s.source_id}: host ${host} chưa nằm trong allowed_hosts`); }
    if (canonicalUrl(s.canonical_url) !== s.canonical_url) console.warn(`! ${s.source_id}: canonical_url chưa chuẩn hóa → ${canonicalUrl(s.canonical_url)}`);
    const fresh = s.retrieved_at && Date.now() - Date.parse(s.retrieved_at) < cfg.refetch_after_days * 864e5;
    if (fresh && !FORCE) { summary.skipped++; return console.log(`· ${s.source_id}: đã tải ${s.retrieved_at} (dùng --force để tải lại)`); }
    if (DRY) { summary.skipped++; return console.log(`[dry-run] sẽ tải ${s.canonical_url} → ${storeDir(s) ?? "(không lưu)"}`); }

    if (!(await robotsAllows(s.canonical_url))) {
      summary.blocked++; s.access_status = "BLOCKED"; s.verification_notes = `robots.txt không cho phép (${runId})`;
      log("BLOCKED_ROBOTS"); return console.log(`✗ ${s.source_id}: robots.txt chặn`);
    }
    let r;
    try { r = await rawGet(s.canonical_url); } catch (e) {
      summary.failed++; log("FAILED", { error: String((e as Error).message ?? e) });
      if (String(e).includes("BUDGET")) throw e;
      return console.log(`✗ ${s.source_id}: ${(e as Error).message}`);
    }
    if (r.status === 401 || r.status === 403 || r.status === 451) {
      summary.blocked++; s.access_status = "BLOCKED"; log("BLOCKED_HTTP", { http_status: r.status });
      return console.log(`✗ ${s.source_id}: HTTP ${r.status} (không vượt rào)`);
    }
    if (r.status !== 200) { summary.failed++; log("FAILED_HTTP", { http_status: r.status }); return console.log(`✗ ${s.source_id}: HTTP ${r.status}`); }

    const text = /html/i.test(r.type) ? htmlToText(r.body) : r.body;
    const hash = sha256(r.body);
    const changed = hash !== s.content_hash;
    const dir = storeDir(s);
    if (dir) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${hash.slice(0, 16)}.${/html/i.test(r.type) ? "html" : "txt"}`), r.body);
      fs.writeFileSync(path.join(dir, `${hash.slice(0, 16)}.text.txt`), text);
      fs.writeFileSync(path.join(dir, "latest.json"), JSON.stringify({ hash, text_file: `${hash.slice(0, 16)}.text.txt`, retrieved_at: new Date().toISOString(), http_last_modified: r.lastModified, etag: r.etag }, null, 2));
    }
    if (changed && s.content_hash) console.log(`  ↻ ${s.source_id}: nội dung đã thay đổi so với lần trước — cần tái xác minh evidence liên quan`);
    s.content_hash = hash;
    s.retrieved_at = new Date().toISOString();
    if (["DISCOVERED", "METADATA_VERIFIED", "BLOCKED"].includes(s.access_status)) s.access_status = "ACCESSIBLE";
    changed ? summary.fetched++ : summary.unchanged++;
    log(changed ? "FETCHED" : "UNCHANGED", { http_status: r.status, content_hash: hash, bytes: r.body.length, text_chars: text.length, stored: dir ? path.relative(P.raw, dir) : null, http_last_modified: r.lastModified });
    console.log(`✓ ${s.source_id}: ${r.body.length} byte, ${text.length} ký tự văn bản${dir ? "" : " (không lưu snapshot — giấy phép)"}`);
    checkpoint[s.source_id] = s.retrieved_at;
    fs.mkdirSync(P.checkpoints, { recursive: true });
    fs.writeFileSync(CHECKPOINT, JSON.stringify(checkpoint, null, 2));
    writeJsonl(P.sources, sources); // lưu sau mỗi nguồn → ngắt giữa chừng vẫn giữ được tiến độ
  };

  const hosts = [...byHost.keys()];
  const workers = Array.from({ length: Math.min(cfg.concurrency_hosts, hosts.length) }, async () => {
    for (let h = hosts.shift(); h; h = hosts.shift()) for (const s of byHost.get(h)!) await processOne(s);
  });
  try { await Promise.all(workers); } catch (e) { console.error(`Dừng: ${(e as Error).message}`); }
  if (!DRY) writeJsonl(P.sources, sources);
  console.log(`\nTổng kết: ${JSON.stringify(summary)} · requests=${requests}`);
}

if (process.argv[1] && /fetch-sources/.test(process.argv[1])) main();
