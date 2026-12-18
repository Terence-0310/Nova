import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/utils";
import type { LegacyData } from "@/lib/legacy-import";
import { recomputeLessonStatus, SECTION_COUNT } from "./progress";
import { enrollLessonCards } from "./flashcards";
import { logActivity } from "./activity";
import { evaluateAchievements } from "./achievements";
import { enrollForLesson } from "./enrollment";

/** Kế hoạch nhập cho từng bài – tính trước để xem trước (dry run) và để ghi. */
interface LessonPlan {
  lessonId: number;
  slug: string;
  title: string;
  quizSize: number;
  bestPct: number | null;
  lastPct: number | null;
  attempts: number;
  markedDone: boolean; // trang lộ trình đánh dấu xong nhưng không có điểm chi tiết
  practiceDone: boolean;
  doneAt: Date | null;
  missedQuestionKeys: string[];
  missedPrompts: string[];
  notes: { title: string; content: string }[];
}
interface PathPlan {
  key: string;
  title: string;
  done: boolean;
  doneAt: Date | null;
  crit?: boolean[];
  note?: string;
}

const NOTE_LABELS: Record<string, string> = { guess: "Dự đoán", practice: "Lời giải thực hành", teach: "Dạy lại", note: "Ghi chú" };
const dateOf = (d: string | null | undefined) => (d ? new Date(`${d}T20:00:00`) : null);

type StageData = {
  steps: ({ key: string; type: "lesson"; slug: string } | { key: string; type: "lab"; title: string })[];
  boss: { key: string; title: string; criteria: string[] };
};

export async function planImport(data: LegacyData) {
  const lessons = await prisma.lesson.findMany({
    where: { slug: { startsWith: "nova-" } },
    select: { id: true, slug: true, title: true, kind: true, checklist: true, quiz: { select: { questions: { where: { source: "LESSON" }, select: { key: true, prompt: true, order: true } } } } },
  });
  const bySlug = new Map(lessons.map((l) => [l.slug, l]));
  const naBy = new Map<number, (typeof lessons)[number]>();
  for (const l of lessons) {
    const m = /^nova-(\d{2})-/.exec(l.slug);
    if (m && l.kind === "PROJECT") naBy.set(Number(m[1]), l);
  }
  const stages = await prisma.pathStage.findMany();
  const stepMap = new Map<string, { stage: string; step: StageData["steps"][number] | { key: string; type: "boss"; title: string; criteria: string[] } }>();
  for (const s of stages) {
    const d = parseJson<StageData>(s.data, { steps: [], boss: { key: "", title: "", criteria: [] } });
    for (const st of d.steps) stepMap.set(st.key, { stage: s.code, step: st });
    if (d.boss.key) stepMap.set(d.boss.key, { stage: s.code, step: { key: d.boss.key, type: "boss", title: d.boss.title, criteria: d.boss.criteria } });
  }

  const plans = new Map<number, LessonPlan>();
  const plan = (l: (typeof lessons)[number]) => {
    let p = plans.get(l.id);
    if (!p) {
      p = { lessonId: l.id, slug: l.slug, title: l.title, quizSize: l.quiz?.questions.length ?? 0, bestPct: null, lastPct: null, attempts: 0, markedDone: false, practiceDone: false, doneAt: null, missedQuestionKeys: [], missedPrompts: [], notes: [] };
      plans.set(l.id, p);
    }
    return p;
  };
  const score = (p: LessonPlan, best: number, last: number, attempts: number) => {
    p.bestPct = Math.max(p.bestPct ?? 0, best);
    p.lastPct = p.lastPct == null ? last : Math.max(p.lastPct, last);
    p.attempts = Math.max(p.attempts, attempts);
  };
  const unknown: string[] = [];

  // 1) Nova-Academy.html – điểm tính trên 5 câu
  if (data.na) {
    for (const [id, s] of Object.entries(data.na.scores)) {
      const l = naBy.get(Number(id));
      if (!l) { unknown.push(`NA #${id}`); continue; }
      const p = plan(l);
      const n = Math.max(1, p.quizSize || 5);
      score(p, Math.round((Math.min(s.best, n) / n) * 100), Math.round((Math.min(s.last, n) / n) * 100), s.attempts);
      for (const i of s.missed) p.missedQuestionKeys.push(`${l.slug}#q${i + 1}`);
    }
    for (const [id, text] of Object.entries(data.na.notes)) {
      const l = naBy.get(Number(id));
      if (l) plan(l).notes.push({ title: `Ghi chú cũ: ${l.title}`, content: text });
    }
    for (const id of data.na.done) {
      const l = naBy.get(id);
      if (l) plan(l).practiceDone = true;
    }
  }

  // 2) nova-database-academy.html – số câu đúng cao nhất
  if (data.da) {
    for (const [key, correct] of Object.entries(data.da)) {
      const l = bySlug.get(`nova-db-${key}`);
      if (!l) { unknown.push(`DA ${key}`); continue; }
      const p = plan(l);
      const pct = Math.round((Math.min(correct, p.quizSize || correct) / Math.max(1, p.quizSize || correct)) * 100);
      score(p, pct, pct, 1);
    }
  }

  // 3) lo-trinh-hoc-nova.html – mục đã xong, điểm quiz, ghi chú, tiêu chí boss, sổ lỗi sai
  const path = new Map<string, PathPlan>();
  if (data.roadmap) {
    const r = data.roadmap;
    const ids = new Set([...Object.keys(r.done), ...Object.keys(r.quiz), ...Object.keys(r.notes), ...Object.keys(r.crit)]);
    for (const id of ids) {
      const hit = stepMap.get(id);
      if (!hit) { unknown.push(id); continue; }
      const st = hit.step;
      const noteText = r.notes[id]
        ? Object.entries(r.notes[id]).map(([k, v]) => `### ${NOTE_LABELS[k] ?? k}\n\n${v}`).join("\n\n")
        : "";
      if (st.type === "lesson") {
        const l = bySlug.get(st.slug);
        if (!l) { unknown.push(id); continue; }
        const p = plan(l);
        if (r.quiz[id] != null) score(p, Math.round(r.quiz[id] * 100), Math.round(r.quiz[id] * 100), 1);
        if (id in r.done) {
          p.markedDone = true;
          p.doneAt = dateOf(r.done[id]) ?? p.doneAt;
          p.practiceDone = true;
        }
        if (noteText) p.notes.push({ title: `Lộ trình ${hit.stage}: ${l.title}`, content: noteText });
      } else {
        path.set(id, {
          key: id,
          title: st.type === "boss" ? `Boss: ${st.title}` : st.title,
          done: id in r.done,
          doneAt: dateOf(r.done[id]),
          crit: st.type === "boss" ? st.criteria.map((_, i) => !!r.crit[id]?.[i]) : undefined,
          note: noteText || undefined,
        });
      }
    }
    for (const m of r.mist) {
      const hit = stepMap.get(m.id);
      if (hit?.step.type !== "lesson") continue;
      const l = bySlug.get(hit.step.slug);
      if (l) plan(l).missedPrompts.push(m.q);
    }
  }

  // Đổi câu sai (theo thứ tự hoặc theo nội dung câu hỏi) thành khóa câu hỏi thật
  for (const p of plans.values()) {
    const qs = lessons.find((l) => l.id === p.lessonId)?.quiz?.questions ?? [];
    const keys = new Set(p.missedQuestionKeys.filter((k) => qs.some((q) => q.key === k)));
    for (const prompt of p.missedPrompts) {
      const q = qs.find((x) => x.prompt.trim() === prompt.trim());
      if (q) keys.add(q.key);
    }
    p.missedQuestionKeys = [...keys];
  }

  const list = [...plans.values()];
  return {
    lessons: list,
    path: [...path.values()],
    settings: data.roadmap ? { scope: data.roadmap.scope, days: data.roadmap.days, start: data.roadmap.start } : null,
    theme: data.theme,
    unknown,
    summary: {
      lessons: list.length,
      scored: list.filter((p) => p.bestPct != null).length,
      markedDone: list.filter((p) => p.markedDone && p.bestPct == null).length,
      notes: list.reduce((a, p) => a + p.notes.length, 0) + [...path.values()].filter((x) => x.note).length,
      mistakes: list.reduce((a, p) => a + p.missedQuestionKeys.length, 0),
      labs: [...path.values()].filter((x) => x.done && !x.key.endsWith("boss")).length,
      bosses: [...path.values()].filter((x) => x.done && x.key.endsWith("boss")).length,
    },
  };
}

export type ImportPlan = Awaited<ReturnType<typeof planImport>>;

/** Ghi kế hoạch vào DB của người dùng. Chỉ gộp thêm: không hạ điểm, không xóa gì, không tạo ghi chú trùng. */
export async function applyImport(userId: number, plan: ImportPlan) {
  const settings = await prisma.userSettings.findUnique({ where: { userId } });
  const passScore = settings?.passScore ?? 70;
  const now = new Date();
  let lessonsUpdated = 0;
  let notesCreated = 0;
  let mistakesCreated = 0;
  let becameDone = 0;

  for (const p of plan.lessons) {
    const existing = await prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId, lessonId: p.lessonId } } });
    // Đã đánh dấu xong trong lộ trình cũ nhưng không có điểm → ghi nhận bằng đúng điểm qua bài
    const best = p.bestPct ?? (p.markedDone ? passScore : null);
    const last = p.lastPct ?? (p.markedDone ? passScore : null);
    const at = p.doneAt ?? now;
    const checklistLen = parseJson<string[]>((await prisma.lesson.findUnique({ where: { id: p.lessonId }, select: { checklist: true } }))?.checklist, []).length;
    const checklist = parseJson<boolean[]>(existing?.checklistState, Array(checklistLen).fill(false));
    // Bài NA: mục cuối checklist là "Đã tự làm bài tập"
    if (p.practiceDone && checklistLen) checklist[checklistLen - 1] = true;

    const data = {
      bestScore: best == null ? existing?.bestScore ?? null : Math.max(existing?.bestScore ?? 0, best),
      lastScore: existing?.lastScore ?? last,
      attempts: Math.max(existing?.attempts ?? 0, p.attempts || (best != null ? 1 : 0)),
      maxSection: best != null ? SECTION_COUNT - 1 : Math.max(existing?.maxSection ?? 0, 1),
      checklistState: JSON.stringify(Array.from({ length: checklistLen }, (_, i) => !!checklist[i])),
      startedAt: existing?.startedAt ?? at,
      lastVisitedAt: existing?.lastVisitedAt ?? at,
    };
    if (existing) {
      await prisma.lessonProgress.update({ where: { id: existing.id }, data: { ...data, maxSection: Math.max(existing.maxSection, data.maxSection) } });
    } else {
      await prisma.lessonProgress.create({ data: { userId, lessonId: p.lessonId, status: "IN_PROGRESS", currentSection: 0, ...data } });
      await enrollForLesson(userId, p.lessonId); // tiến độ nhập vào cũng là khóa đang học
    }
    lessonsUpdated++;

    for (const key of p.missedQuestionKeys) {
      const q = await prisma.quizQuestion.findUnique({ where: { key } });
      if (!q) continue;
      const had = await prisma.mistakeRecord.findUnique({ where: { userId_questionId: { userId, questionId: q.id } } });
      if (had) continue;
      await prisma.mistakeRecord.create({ data: { userId, questionId: q.id, lessonId: p.lessonId, topic: q.topic, wrongAnswer: "(nhập từ trang cũ)", lastWrongAt: at } });
      mistakesCreated++;
    }

    for (const n of p.notes) {
      const dup = await prisma.note.findFirst({ where: { userId, lessonId: p.lessonId, content: n.content }, select: { id: true } });
      if (dup) continue;
      await prisma.note.create({ data: { userId, lessonId: p.lessonId, type: "NOTE", title: n.title.slice(0, 120), content: n.content } });
      notesCreated++;
    }

    const r = await recomputeLessonStatus(userId, p.lessonId);
    if (r?.becameDone) {
      becameDone++;
      await prisma.lessonProgress.update({ where: { id: r.progress.id }, data: { completedAt: at } });
      await enrollLessonCards(userId, p.lessonId);
    }
  }

  for (const it of plan.path) {
    const existing = await prisma.pathProgress.findUnique({ where: { userId_itemKey: { userId, itemKey: it.key } } });
    const old = parseJson<{ crit?: boolean[]; note?: string }>(existing?.data, {});
    const crit = it.crit ? it.crit.map((b, i) => b || !!old.crit?.[i]) : old.crit;
    const note = old.note?.trim() ? old.note : it.note;
    const done = (existing?.done ?? false) || it.done;
    await prisma.pathProgress.upsert({
      where: { userId_itemKey: { userId, itemKey: it.key } },
      create: { userId, itemKey: it.key, done, doneAt: done ? it.doneAt ?? now : null, data: JSON.stringify({ crit, note }) },
      update: { done, doneAt: done ? existing?.doneAt ?? it.doneAt ?? now : null, data: JSON.stringify({ crit, note }) },
    });
  }

  if (plan.settings) {
    await prisma.userSettings.update({
      where: { userId },
      data: { pathScope: plan.settings.scope, pathDays: plan.settings.days, pathStart: settings?.pathStart ?? plan.settings.start },
    });
  }

  const s = plan.summary;
  await logActivity(userId, "IMPORT", `Nhập tiến độ cũ: ${s.lessons} bài, ${notesCreated} ghi chú, ${s.labs + s.bosses} mục lộ trình`);
  await prisma.notification.create({
    data: {
      userId,
      type: "SYSTEM",
      title: "Đã nhập tiến độ từ các trang Nova cũ",
      body: `${lessonsUpdated} bài được cập nhật (${becameDone} bài đạt), ${notesCreated} ghi chú, ${mistakesCreated} câu vào sổ lỗi sai.`,
      link: "/roadmap",
    },
  });
  const unlocked = await evaluateAchievements(userId);
  return { lessonsUpdated, becameDone, notesCreated, mistakesCreated, pathItems: plan.path.length, unlocked: unlocked.length };
}
