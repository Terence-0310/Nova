/**
 * Nội dung "Đồ án Nova" – chuyển từ 3 trang HTML cũ (legacy/) sang định dạng bài học của app.
 * Dữ liệu gốc: prisma/content/legacy/nova.json (tạo bằng `node scripts/extract-legacy.mjs`).
 *
 *  - 30 bài NA (Nova-Academy.html)          → 7 module, định dạng markdown, kind = PROJECT
 *  - 15 bài DA (nova-database-academy.html) → 1 module, giữ HTML gốc,     kind = DEEP
 *  - 11 chặng lộ trình (lo-trinh-hoc-nova.html) → NOVA_STAGES (lab, boss, vấn đáp) cho trang /path
 *
 * Mỗi bài dùng 9 bước của trình học bài, đổi tên theo nhịp cũ: Đoán → Học → Thực hành → Kiểm tra → Dạy lại.
 */
import raw from "./legacy/nova.json";
import type { LessonContent, ModuleContent, QuestionContent } from "./types";

interface Concept { title: string; body: string }
interface LegacyQuiz { q: string; o: string[]; a: number; w: string }
interface NaLesson { t: string; m: number; goal: string; src: string; concepts: Concept[]; code: string; lang: string; walk: string; task: string; check: string; quiz: LegacyQuiz[] }
interface DaLesson { eyebrow: string; title: string; intro: string; chips: string[]; learn: string; practice: string; quiz: LegacyQuiz[] }
interface LabStep { s: "lab"; t: string; m: number; goal: string; how: string[]; code: string; check: string }
interface LessonStep { s: "na" | "da"; n: number | string; c?: string; note?: string; skim?: boolean }
interface Stage {
  v: string; ic: string; g: string; t: string; short: string; scope: string; hook: string; hard?: boolean;
  steps: (LessonStep | LabStep)[];
  boss: { t: string; d: string; crit: string[]; badge: string };
  oral: [string, string][];
}
interface NaModule { id: number; num: string; title: string; desc: string; icon: string }

const data = raw as unknown as {
  naModules: NaModule[];
  na: Record<string, NaLesson & { module?: number }>;
  da: Record<string, DaLesson>;
  stages: Stage[];
  levels: [number, string][];
  boss: { minutes: number; xp: number; pass: number };
};

// ─────────────── tiện ích ───────────────

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}
/** Văn bản thường → markdown an toàn (không bị hiểu nhầm thành HTML/định dạng). */
const md = (s: string) => s.replace(/\\/g, "\\\\").replace(/([`*_[\]])/g, "\\$1").replace(/</g, "&lt;");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const stripTags = (html: string) => decode(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
const firstSentence = (s: string) => (s.match(/^.*?[.!?](\s|$)/)?.[0] ?? s).trim();

const NA_MODULE_ICONS: Record<number, string> = { 1: "Compass", 2: "Database", 3: "Wrench", 4: "ShieldCheck", 5: "Coffee", 6: "Smartphone", 7: "Rocket" };
const NA_MODULE_OF: Record<number, number> = {};
// Thứ tự module của 30 bài NA lấy theo Nova-Academy.html (bài 1–2 → module 1, 3–7 → 2, …)
const NA_RANGES: [number, number, number][] = [
  [1, 1, 2],
  [2, 3, 7],
  [3, 8, 11],
  [4, 12, 18],
  [5, 19, 24],
  [6, 25, 28],
  [7, 29, 30],
];
for (const [mod, from, to] of NA_RANGES) for (let i = from; i <= to; i++) NA_MODULE_OF[i] = mod;

export const naSlug = (n: number | string) => `nova-${String(n).padStart(2, "0")}-${slugify(data.na[String(n)].t)}`;
export const daSlug = (k: string) => `nova-db-${k}`;

/** Chặng + ghi chú trọng tâm của một bài trong lộ trình. */
function stageOf(kind: "na" | "da", n: number | string) {
  for (const st of data.stages) {
    const steps = st.steps.filter((x): x is LessonStep => x.s !== "lab");
    const step = steps.find((x) => x.s === kind && String(x.n) === String(n));
    if (step) return { stage: st, step, isLast: steps[steps.length - 1] === step };
  }
  return null;
}

function quizOf(q: LegacyQuiz[], topic: string): QuestionContent[] {
  return q.map((x) => ({ type: "MCQ", prompt: x.q, options: x.o, answer: x.a, explanation: x.w, topic }));
}

const oralMd = (oral: [string, string][]) =>
  oral.length ? `\n\n### Câu hỏi vấn đáp của chặng\n\n${oral.map(([q, a]) => `**Hỏi:** ${md(q)}\n\n> ${md(a)}`).join("\n\n")}` : "";
const oralHtml = (oral: [string, string][]) =>
  oral.length
    ? `<h3>Câu hỏi vấn đáp của chặng</h3>${oral.map(([q, a]) => `<details class="ex"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}`
    : "";

// ─────────────── 30 bài NA → markdown ───────────────

function naLesson(n: number, prev: string | null): LessonContent {
  const L = data.na[String(n)];
  const ctx = stageOf("na", n);
  const mod = data.naModules.find((m) => m.id === NA_MODULE_OF[n])!;
  const why = [
    ctx ? `> **Câu hỏi của chặng ${ctx.stage.v} – ${md(ctx.stage.short)}**\n>\n> ${md(ctx.stage.hook)}` : "",
    `**Mục tiêu bài:** ${md(L.goal)}`,
    ctx?.step.note ? `**Trọng tâm trong lộ trình:** ${md(ctx.step.note)}` : "",
    "Trước khi đọc tiếp, hãy **viết dự đoán của bạn** vào ô ghi chú bên cạnh. Sai cũng không sao: bộ não nhớ lâu hơn khi được hỏi trước rồi mới nghe đáp án.",
  ]
    .filter(Boolean)
    .join("\n\n");
  const what =
    L.concepts.map((c, i) => `### ${i + 1}. ${md(c.title)}\n\n${md(c.body)}`).join("\n\n") +
    (L.src ? `\n\n---\n\nĐọc thêm trong repo đồ án: \`${L.src}\`` : "") +
    "\n\nĐọc xong mỗi khái niệm, nhìn đi chỗ khác và tự nói lại ý chính trong một câu.";
  const how = L.code
    ? `**Gõ tay, không copy.** Chạy thử nếu có thể.\n\n~~~${L.lang || "text"}\n${L.code}\n~~~\n\n${md(L.walk)}`
    : md(L.walk);
  const practice = `### Bài tập\n\n${md(L.task)}\n\nViết lời giải vào ô ghi chú bên cạnh **trước khi** đọc gợi ý.\n\n---\n\n**Tiêu chí tự chấm** (chỉ đọc sau khi đã tự làm):\n\n> ${md(L.check)}`;
  const teach =
    `Đóng tài liệu lại. Giải thích **thành tiếng** trong 1–2 phút, như đang giảng cho một bạn cùng nhóm:\n\n${L.concepts.map((c) => `- ${md(c.title)}`).join("\n")}\n\nChỗ nào bạn ấp úng chính là chỗ cần đọc lại.` +
    (ctx?.isLast ? oralMd(ctx.stage.oral) : "");
  const summary = L.concepts.map((c) => `- **${md(c.title)}**: ${md(firstSentence(c.body))}`).join("\n");
  return {
    slug: naSlug(n),
    title: L.t,
    estMinutes: L.m,
    difficulty: ctx?.stage.hard || mod.id === 4 ? "HARD" : mod.id === 1 ? "EASY" : "MEDIUM",
    objectives: [L.goal],
    keyPoints: L.concepts.map((c) => c.title),
    why,
    what,
    how,
    visualExample: practice,
    realExample: teach,
    summary,
    checklist: [...L.concepts.map((c) => `Giải thích được: ${c.title}`), `Đã tự làm bài tập: ${L.task}`],
    tags: ["đồ án nova", slugify(mod.title).replace(/-/g, " ")],
    prerequisites: prev ? [prev] : [],
    flashcards: L.concepts.map((c) => [c.title, c.body] as [string, string]),
    quiz: quizOf(L.quiz, mod.title),
    kind: "PROJECT",
    format: "md",
    source: L.src ?? "",
  };
}

// ─────────────── 15 bài DA → HTML gốc ───────────────

function daLesson(key: string, prev: string | null): LessonContent {
  const L = data.da[key];
  const ctx = stageOf("da", key);
  const goalsBlock = L.learn.match(/<ul class="goals">[\s\S]*?<\/ul>/)?.[0] ?? "";
  const goals = [...goalsBlock.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => stripTags(m[1]));
  const headings = [...L.learn.matchAll(/<h2>([\s\S]*?)<\/h2>/g)].map((m) => stripTags(m[1]));
  const minutes = parseInt(L.chips.find((c) => /phút/.test(c)) ?? "45", 10) || 45;
  const learn = L.learn.replace(goalsBlock, "").trim();
  const practice = L.practice.replace(/<div class="quiz"[^>]*><\/div>/g, "").trim();
  const why = [
    `<p class="eyebrow">${esc(L.eyebrow)}</p>`,
    `<p>${L.intro}</p>`,
    L.chips.length ? `<p>${L.chips.map((c) => `<span class="chip">${esc(c)}</span>`).join(" ")}</p>` : "",
    ctx ? `<div class="note"><b>Câu hỏi của chặng ${esc(ctx.stage.v)} – ${esc(ctx.stage.short)}</b>${esc(ctx.stage.hook)}</div>` : "",
    ctx?.step.note ? `<p><b>Trọng tâm trong lộ trình:</b> ${esc(ctx.step.note)}</p>` : "",
    ctx?.step.skim ? `<div class="note warn"><b>Đọc lướt</b>Phần lý thuyết đã có ở bài trước trong lộ trình — tập trung vào phần thực hành trên repo Nova.</div>` : "",
    `<p>Mở VS Code song song và mở đúng file được nhắc tới trong bài. Ghi dự đoán của bạn vào ô ghi chú bên cạnh trước khi đọc tiếp.</p>`,
  ]
    .filter(Boolean)
    .join("\n");
  const teach =
    `<p>Đóng tài liệu lại và giải thích <b>thành tiếng</b>, mỗi ý tối đa 1 phút:</p><ol class="steps">${headings.map((h) => `<li>${esc(h)}</li>`).join("")}</ol>` +
    (ctx?.isLast ? oralHtml(ctx.stage.oral) : "");
  const summary = `<ul>${L.quiz.map((q) => `<li>${esc(q.w)}</li>`).join("")}</ul>`;
  const keyPoints = headings.filter((h) => !/^(Thực hành|Kiểm tra)/i.test(h)).slice(0, 6);
  return {
    slug: daSlug(key),
    title: L.title,
    estMinutes: minutes,
    difficulty: ctx?.stage.hard ? "HARD" : "MEDIUM",
    objectives: goals.length ? goals : [stripTags(L.intro)],
    keyPoints: keyPoints.length ? keyPoints : [L.title],
    why,
    what: learn,
    how: practice,
    visualExample: "",
    realExample: teach,
    summary,
    checklist: goals.length ? goals : ["Mình đã đọc hết bài và làm phần thực hành"],
    tags: ["đồ án nova", "database"],
    prerequisites: prev ? [prev] : [],
    flashcards: L.quiz.slice(0, 8).map((q) => [q.q, `${q.o[q.a]}\n\n${q.w}`] as [string, string]),
    quiz: quizOf(L.quiz, `Database Nova · ${L.eyebrow.split("·")[0].trim()}`),
    kind: "DEEP",
    format: "html",
    source: "",
  };
}

// ─────────────── module ───────────────

export const NOVA_MODULES: ModuleContent[] = [
  ...data.naModules.map((m): ModuleContent => {
    const [, from, to] = NA_RANGES.find(([mod]) => mod === m.id)!;
    const lessons: LessonContent[] = [];
    for (let n = from; n <= to; n++) lessons.push(naLesson(n, n > from ? naSlug(n - 1) : null));
    return {
      slug: `nova-${m.num}-${slugify(m.title)}`,
      title: `Nova ${m.num} · ${m.title}`,
      description: m.desc,
      icon: NA_MODULE_ICONS[m.id] ?? "BookOpen",
      level: "Đồ án Nova",
      track: "NOVA",
      chapters: [{ slug: `nova-${m.num}-c1`, title: m.title, lessons }],
    };
  }),
  {
    slug: "nova-database-chuyen-sau",
    title: "Nova DB · Database chuyên sâu (L00–L14)",
    description: "Đi từng file thật của đồ án: Git, Docker, PostgreSQL, 73 bảng, trigger, Flyway, RLS, pgTAP, vận hành.",
    icon: "HardDrive",
    level: "Đồ án Nova",
    track: "NOVA",
    chapters: [
      {
        slug: "nova-db-c1",
        title: "Database Nova từ L00 đến L14",
        lessons: Object.keys(data.da).map((k, i, keys) => daLesson(k, i > 0 ? daSlug(keys[i - 1]) : null)),
      },
    ],
  },
];

// ─────────────── lộ trình 11 chặng ───────────────

export type PathStep =
  | { key: string; type: "lesson"; kind: "na" | "da"; slug: string; label: string; minutes: number; note: string; skim: boolean }
  | { key: string; type: "lab"; title: string; minutes: number; goal: string; how: string[]; code: string; check: string };

export interface PathStageContent {
  code: string;
  title: string;
  short: string;
  scope: "db" | "all";
  group: string;
  icon: string;
  hook: string;
  hard: boolean;
  steps: PathStep[];
  boss: { key: string; title: string; description: string; criteria: string[]; badge: string; minutes: number; xp: number };
  oral: [string, string][];
}

const STAGE_ICONS: Record<string, string> = {
  compass: "Compass",
  "hdd-stack": "HardDrive",
  terminal: "Terminal",
  "diagram-3": "Boxes",
  "lightning-charge": "Zap",
  "cash-coin": "Coins",
  "gear-wide-connected": "Settings",
  trophy: "Trophy",
  "cup-hot": "Coffee",
  "phone-vibrate": "Smartphone",
  "rocket-takeoff": "Rocket",
};

export const NOVA_STAGES: PathStageContent[] = data.stages.map((st) => ({
  code: st.v,
  title: st.t,
  short: st.short,
  scope: st.scope === "all" ? "all" : "db",
  group: st.g,
  icon: STAGE_ICONS[st.ic] ?? "Flag",
  hook: st.hook,
  hard: !!st.hard,
  steps: st.steps.map((x, i): PathStep => {
    const key = `${st.v}-${i}`;
    if (x.s === "lab") return { key, type: "lab", title: x.t, minutes: x.m, goal: x.goal, how: x.how, code: x.code, check: x.check };
    if (x.s === "na") return { key, type: "lesson", kind: "na", slug: naSlug(x.n), label: `NA #${x.n}`, minutes: data.na[String(x.n)].m, note: x.note ?? "", skim: !!x.skim };
    const m = parseInt(data.da[String(x.n)].chips.find((c) => /phút/.test(c)) ?? "45", 10) || 45;
    return { key, type: "lesson", kind: "da", slug: daSlug(String(x.n)), label: `DA ${x.c ?? ""}`.trim(), minutes: x.skim ? Math.round(m * 0.65) : m, note: x.note ?? "", skim: !!x.skim };
  }),
  boss: { key: `${st.v}-boss`, title: st.boss.t, description: st.boss.d, criteria: st.boss.crit, badge: st.boss.badge, minutes: data.boss.minutes, xp: data.boss.xp },
  oral: st.oral,
}));

/** Cấp độ theo XP (giữ nguyên thang của trang lộ trình cũ). */
export const NOVA_LEVELS = data.levels;
/** Tỉ lệ tiêu chí boss cần tick để qua (0.8 = 80%). */
export const BOSS_PASS = data.boss.pass;
