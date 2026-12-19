import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, type Page, type TestInfo } from "@playwright/test";

/** Kích thước theo pixel CSS, đúng thứ tự trong tài liệu yêu cầu (mục 5). */
export const VIEWPORTS: [number, number][] = [
  [320, 568], [360, 800], [390, 844], [430, 932], [768, 1024], [1024, 768], [1280, 720], [1366, 768], [1440, 900], [1920, 1080],
];

export const FLOWS = [
  { code: "001–010", name: "Bắt đầu từ số 0", pass: "Đăng ký, chọn mục tiêu và mở đúng bài đầu. Lộ trình không có bài trùng." },
  { code: "011–020", name: "Học trong 5 phút", pass: "Mở phiên ngắn, dừng, tải lại rồi tiếp tục đúng bước. Không cộng trùng XP." },
  { code: "021–030", name: "Vừa học vừa làm", pass: "Thêm việc từ Tổng quan. Đúng ngày, loại và giờ khi mở lại trong lịch." },
  { code: "031–040", name: "Ôn thi", pass: "Tìm Programming Fundamentals, lọc, mở bài và quay lại đúng danh sách." },
  { code: "041–050", name: "Xem hành trình", pass: "Tìm “Biến và kiểu dữ liệu”, giải thích được điều kiện mở khóa trước và sau khi qua bài." },
  { code: "051–060", name: "Học và thi lại", pass: "Thử sức sai rồi đúng. Nộp quiz 1/5 rồi 5/5. Kiểm tra 4 lỗi đã sửa, tiến độ, XP và bài tiếp." },
  { code: "061–070", name: "Ôn thẻ", pass: "Từ tài khoản chưa có thẻ, học đến bước thẻ nhớ. Ôn 1 trong 4 thẻ, tải lại còn 3 thẻ đến hạn." },
  { code: "071–080", name: "Xếp giờ học", pass: "Tạo khoảng bận, nhận gợi ý không trùng. Bấm hai lần vẫn chỉ tạo một buổi." },
  { code: "081–090", name: "Quản lý giờ lẻ", pass: "Tạo 07:17–08:43, sửa qua ngày rồi xóa. Kiểm tra từng chế độ xem và dữ liệu sau tải lại." },
  { code: "091–100", name: "Dùng Kanban", pass: "Thêm thẻ, chuyển Cần làm → Đang làm → Xong. Mở lại và đối chiếu danh sách, thống kê." },
];

export const OUT = process.env.QA_OUT ?? "docs/qa/qa100/latest";
export const VERSION = process.env.QA_VERSION ?? "unknown";

/** SQL chỉ trên DB nova_e2e (scripts/e2e-sql.mjs). */
export const sql = (q: string) => execFileSync(process.execPath, ["scripts/e2e-sql.mjs", q], { encoding: "utf8" }).trim();

/** Ngày theo giờ Việt Nam, cách hôm nay `offset` ngày. */
export const vnDay = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);

export interface Check { name: string; ok: boolean; detail?: string }

/** Một ca: ghi thao tác, kiểm tra mềm (đi tiếp để thu đủ bằng chứng), ảnh chụp và kết quả JSON. */
export class Case {
  readonly id: string;
  readonly flow: (typeof FLOWS)[number];
  readonly viewport: [number, number];
  readonly steps: string[] = [];
  readonly checks: Check[] = [];
  readonly shots: string[] = [];
  readonly consoleErrors: string[] = [];
  input: Record<string, unknown> = {};
  blocked: string | null = null;
  email = "";
  readonly started = Date.now();

  constructor(readonly n: number, readonly page: Page) {
    this.id = String(n).padStart(3, "0");
    this.flow = FLOWS[Math.floor((n - 1) / 10)];
    this.viewport = VIEWPORTS[(n - 1) % 10];
    page.on("console", (m) => m.type() === "error" && this.consoleErrors.push(m.text().slice(0, 300)));
    page.on("pageerror", (e) => this.consoleErrors.push(`pageerror: ${e.message.slice(0, 300)}`));
  }

  step(s: string) {
    this.steps.push(s);
  }

  /** Kiểm tra mềm: ghi đạt/lỗi rồi đi tiếp. Trả về true nếu đạt. */
  async check(name: string, fn: () => Promise<unknown>): Promise<boolean> {
    try {
      await fn();
      this.checks.push({ name, ok: true });
      return true;
    } catch (e) {
      this.checks.push({ name, ok: false, detail: String((e as Error).message ?? e).split("\n").filter(Boolean).slice(0, 4).join(" | ").slice(0, 400) });
      return false;
    }
  }

  async shot(label: string, fullPage = false) {
    const dir = path.join(OUT, "shots");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${this.id}-${label}.png`);
    await this.page.screenshot({ path: file, fullPage }).catch(() => undefined);
    this.shots.push(path.relative(OUT, file).replace(/\\/g, "/"));
  }

  /** Tràn ngang của trang (px): 0 = không tràn. */
  async overflow(): Promise<number> {
    return this.page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
  }

  async noOverflow(where: string) {
    await this.check(`Không tràn ngang ở ${where} (${this.viewport[0]}px)`, async () => {
      const o = await this.overflow();
      expect(o, `trang rộng hơn màn hình ${o}px`).toBeLessThanOrEqual(0);
    });
  }

  write(_info: TestInfo, error: unknown) {
    const dir = path.join(OUT, "results");
    fs.mkdirSync(dir, { recursive: true });
    const failed = this.checks.filter((c) => !c.ok);
    const crashed = !!error;
    const status = this.blocked ? "BLOCKED" : failed.length || crashed ? "FAIL" : "PASS";
    const out = {
      id: this.id,
      version: VERSION,
      flow: this.flow.name,
      viewport: `${this.viewport[0]}×${this.viewport[1]}`,
      expected: this.flow.pass,
      input: this.input,
      steps: this.steps,
      checks: this.checks,
      actual: crashed ? `Dừng giữa chừng: ${String((error as Error)?.message ?? error).split("\n")[0].slice(0, 300)}` : failed.length ? failed.map((c) => c.name).join("; ") : "Đạt mọi điều kiện",
      status,
      blocked: this.blocked,
      shots: this.shots,
      consoleErrors: [...new Set(this.consoleErrors)].slice(0, 5),
      durationMs: Date.now() - this.started,
    };
    fs.writeFileSync(path.join(dir, `${this.id}.json`), JSON.stringify(out, null, 2));
  }
}

let ipSeq = 0;
/** Tài khoản QA mới qua API (dải IP thử nghiệm riêng mỗi ca để không chạm giới hạn đăng ký theo IP). */
export async function newUser(c: Case, opts: { onboard?: boolean; level?: string } = {}) {
  const ip = qaIp(c.n);
  await c.page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
  c.email = `qa100-${c.id}-${Date.now().toString(36)}-${(ipSeq++).toString(36)}@nova.test`;
  const r = await c.page.request.post("/api/auth/register", { data: { name: `SV ${c.id}`, email: c.email, password: "matkhau123" }, headers: { "x-forwarded-for": ip } });
  expect(r.ok(), await r.text()).toBe(true);
  if (opts.onboard !== false) {
    const o = await c.page.request.post("/api/onboarding", { data: { name: `SV ${c.id}`, level: opts.level ?? "ZERO", goal: "Lấy lại nền tảng lập trình", dailyMinutes: 15, track: "FOUNDATION" } });
    expect(o.ok()).toBe(true);
  }
  c.input.account = c.email.replace(/^(.{10}).*(@.*)$/, "$1…$2");
}

export function qaIp(n: number) {
  const run = Number(process.env.QA_RUN ?? Math.floor(Math.random() * 40));
  return `198.18.${(run * 3 + Math.floor(n / 100)) % 250}.${n}`;
}

export interface QuestionRow { id: number; type: string; options: string[]; answer: string; code: string | null; prompt: string }
/** Câu hỏi quiz của bài (đáp án đọc từ DB QA để biết chọn đúng/sai). */
export function quizOf(slug: string): { quizId: number; questions: QuestionRow[] } {
  const quizId = Number(sql(`select z.id from "Quiz" z join "Lesson" l on l.id = z."lessonId" where l.slug = '${slug}'`));
  const raw = sql(`select json_agg(json_build_object('id', q.id, 'type', q.type, 'options', q.options, 'answer', q.answer, 'code', q.code, 'prompt', q.prompt) order by q."order") from "QuizQuestion" q where q."quizId" = ${quizId} and q.source = 'LESSON' and q."retiredAt" is null`);
  const questions = (JSON.parse(raw) as (Omit<QuestionRow, "options"> & { options: string })[]).map((q) => ({ ...q, options: JSON.parse(q.options) as string[] }));
  return { quizId, questions };
}

export function correctGiven(q: QuestionRow): string {
  if (q.type === "FILL_BLANK") return (JSON.parse(q.answer) as string[])[0];
  return q.answer;
}

export async function xpOf(page: Page): Promise<number> {
  const r = await page.request.get("/api/rewards");
  const j = await r.json();
  return Number(j.xp ?? j.data?.xp ?? 0);
}

/** Đợi trang client hydrate xong (React gắn handler) trước khi bấm. */
export async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => undefined);
}
