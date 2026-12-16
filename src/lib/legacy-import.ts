/**
 * Đọc tiến độ cũ lưu trong localStorage của 3 trang HTML (thư mục legacy/) – logic thuần, không đụng DB.
 *
 *  - "nova-academy-v1"  (Nova-Academy.html):         { scores: {id: {best,last,attempts,missed}}, notes: {id: text}, done: {id: true}, theme }
 *  - "nova-academy-v1"  (nova-database-academy.html): { "ban-do": 4, "git": 6, … }  ← CÙNG khóa, khác cấu trúc
 *  - "nova-roadmap-v1"  (lo-trinh-hoc-nova.html):     { done, doneAt, quiz, notes, crit, mist, scope, days, start }
 *
 * Chấp nhận: file JSON từ nút "Xuất sang Nova Academy", kết quả đoạn lệnh console, hoặc file
 * "nova-academy-progress.json" xuất từ trang Nova-Academy.html.
 */

export interface LegacyNa {
  scores: Record<number, { best: number; last: number; attempts: number; missed: number[] }>;
  notes: Record<number, string>;
  done: number[];
}
export type LegacyDa = Record<string, number>; // số câu đúng cao nhất
export interface LegacyRoadmap {
  done: Record<string, string | null>; // itemId → ngày hoàn thành (nếu có)
  quiz: Record<string, number>; // itemId → tỉ lệ đúng 0..1
  notes: Record<string, Record<string, string>>; // itemId → {guess, practice, teach, …}
  crit: Record<string, boolean[]>; // itemId (boss) → tiêu chí
  mist: { id: string; q: string; your: string }[];
  scope?: "db" | "all";
  days?: number;
  start?: string;
}
export interface LegacyData {
  na: LegacyNa | null;
  da: LegacyDa | null;
  roadmap: LegacyRoadmap | null;
  theme?: "light" | "dark";
}

const MAX_NOTE = 20000;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const int = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : null);
const str = (v: unknown, max = MAX_NOTE) => (typeof v === "string" ? v.slice(0, max) : "");
const ITEM_ID = /^V\d{2}-(\d{1,2}|boss)$/;
/** Mã 15 bài của nova-database-academy.html (cố định – trang cũ không còn thay đổi). */
export const DA_KEYS = ["ban-do", "git", "docker", "postgres", "mo-hinh", "rang-buoc", "trigger", "giao-dich", "flyway", "bao-mat", "hieu-nang", "kiem-thu", "van-hanh", "phase-02", "thi-cuoi"];
const isDaKey = (k: string) => DA_KEYS.includes(k);

function maybeJson(v: unknown): unknown {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

function parseNa(v: Record<string, unknown>): LegacyNa | null {
  const out: LegacyNa = { scores: {}, notes: {}, done: [] };
  if (isObj(v.scores)) {
    for (const [k, s] of Object.entries(v.scores)) {
      const id = int(Number(k), 1, 999);
      if (!id || !isObj(s)) continue;
      const best = int(s.best, 0, 100);
      if (best == null) continue;
      out.scores[id] = {
        best,
        last: Math.min(best, int(s.last, 0, 100) ?? best),
        attempts: int(s.attempts, 1, 100000) ?? 1,
        missed: Array.isArray(s.missed) ? [...new Set(s.missed.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < 50))] : [],
      };
    }
  }
  if (isObj(v.notes)) for (const [k, n] of Object.entries(v.notes)) {
    const id = int(Number(k), 1, 999);
    if (id && str(n).trim()) out.notes[id] = str(n);
  }
  if (isObj(v.done)) for (const [k, d] of Object.entries(v.done)) {
    const id = int(Number(k), 1, 999);
    if (id && d) out.done.push(id);
  }
  return Object.keys(out.scores).length || Object.keys(out.notes).length || out.done.length ? out : null;
}

function parseDa(v: Record<string, unknown>): LegacyDa | null {
  const out: LegacyDa = {};
  for (const [k, n] of Object.entries(v)) {
    const c = int(n, 0, 100);
    if (isDaKey(k) && c != null) out[k] = c;
  }
  return Object.keys(out).length ? out : null;
}

function parseRoadmap(v: Record<string, unknown>): LegacyRoadmap | null {
  const out: LegacyRoadmap = { done: {}, quiz: {}, notes: {}, crit: {}, mist: [] };
  const doneAt = isObj(v.doneAt) ? v.doneAt : {};
  if (isObj(v.done)) for (const [k, d] of Object.entries(v.done)) {
    if (!ITEM_ID.test(k) || !d) continue;
    const at = doneAt[k];
    out.done[k] = typeof at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(at) ? at : null;
  }
  if (isObj(v.quiz)) for (const [k, q] of Object.entries(v.quiz)) {
    if (ITEM_ID.test(k) && typeof q === "number" && q >= 0) out.quiz[k] = q > 1 ? Math.min(1, q / 100) : q;
  }
  if (isObj(v.notes)) for (const [k, n] of Object.entries(v.notes)) {
    if (!ITEM_ID.test(k) || !isObj(n)) continue;
    const fields: Record<string, string> = {};
    for (const [f, t] of Object.entries(n)) if (/^[a-z]{1,20}$/.test(f) && str(t).trim()) fields[f] = str(t);
    if (Object.keys(fields).length) out.notes[k] = fields;
  }
  if (isObj(v.crit)) for (const [k, c] of Object.entries(v.crit)) {
    if (!ITEM_ID.test(k) || !isObj(c)) continue;
    const arr: boolean[] = [];
    for (const [i, b] of Object.entries(c)) if (/^\d{1,2}$/.test(i)) arr[Number(i)] = !!b;
    out.crit[k] = Array.from(arr, (b) => !!b);
  }
  if (Array.isArray(v.mist)) for (const m of v.mist.slice(0, 2000)) {
    if (isObj(m) && typeof m.id === "string" && ITEM_ID.test(m.id) && typeof m.q === "string") out.mist.push({ id: m.id, q: m.q.slice(0, 2000), your: str(m.your, 500) });
  }
  if (v.scope === "db" || v.scope === "all") out.scope = v.scope;
  const days = int(v.days, 3, 120);
  if (days) out.days = days;
  if (typeof v.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.start)) out.start = v.start;
  const any = Object.keys(out.done).length + Object.keys(out.quiz).length + Object.keys(out.notes).length + Object.keys(out.crit).length + out.mist.length;
  return any ? out : null;
}

/** Nhận diện một object trạng thái thuộc trang nào. */
export function classifyState(v: unknown): "na" | "da" | "roadmap" | null {
  if (!isObj(v)) return null;
  if ("doneAt" in v || "crit" in v || "mist" in v || (isObj(v.done) && Object.keys(v.done).some((k) => ITEM_ID.test(k)))) return "roadmap";
  if ("scores" in v || ("notes" in v && "done" in v)) return "na";
  const entries = Object.entries(v);
  if (entries.length && entries.every(([k, n]) => isDaKey(k) && typeof n === "number")) return "da";
  return null;
}

export function parseLegacy(input: unknown): { data: LegacyData; warnings: string[]; sources: string[] } {
  const warnings: string[] = [];
  const sources: string[] = [];
  const data: LegacyData = { na: null, da: null, roadmap: null };
  let root = maybeJson(input);
  if (isObj(root) && isObj(root.keys)) root = root.keys; // định dạng của nút "Xuất sang Nova Academy"

  const states: unknown[] = [];
  if (isObj(root) && Object.keys(root).some((k) => k.startsWith("nova-"))) {
    for (const [k, v] of Object.entries(root)) if (k.startsWith("nova-")) states.push(maybeJson(v));
  } else states.push(root);

  for (const st of states) {
    const kind = classifyState(st);
    if (!kind || !isObj(st)) continue;
    if (kind === "na") {
      data.na = parseNa(st);
      if (data.na) sources.push("Nova-Academy.html");
      if (st.theme === "dark" || st.theme === "light") data.theme = st.theme;
    } else if (kind === "da") {
      data.da = parseDa(st);
      if (data.da) sources.push("nova-database-academy.html");
    } else {
      data.roadmap = parseRoadmap(st);
      if (data.roadmap) sources.push("lo-trinh-hoc-nova.html");
    }
  }
  if (!sources.length) warnings.push("Không tìm thấy tiến độ nào của các trang Nova cũ trong dữ liệu này.");
  return { data, warnings, sources };
}
