import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/utils";
import { dayKey } from "@/lib/dates";
import { isDone, type LessonStatus } from "@/lib/progress-logic";
import { dayIndex, pathStats, schedule, type PathItemLike } from "@/lib/path-logic";

type RawStep =
  | { key: string; type: "lesson"; kind: "na" | "da"; slug: string; label: string; minutes: number; note: string; skim: boolean }
  | { key: string; type: "lab"; title: string; minutes: number; goal: string; how: string[]; code: string; check: string };
interface RawStage {
  steps: RawStep[];
  boss: { key: string; title: string; description: string; criteria: string[]; badge: string; minutes: number; xp: number };
  oral: [string, string][];
}

export type PathItem = PathItemLike & {
  title: string;
  label: string;
  day: number;
  stageCode: string;
  // lesson
  slug?: string;
  status?: LessonStatus;
  note?: string;
  skim?: boolean;
  // lab
  goal?: string;
  how?: string[];
  code?: string;
  check?: string;
  // lab + boss
  userNote?: string;
  crit?: boolean[];
};

export interface PathStageView {
  code: string;
  title: string;
  short: string;
  scope: string;
  group: string;
  icon: string;
  hook: string;
  hard: boolean;
  items: PathItem[];
  boss: RawStage["boss"];
  oral: [string, string][];
  done: number;
  minutes: number;
}

export async function getPath(userId: number) {
  const [stages, settings, progress] = await Promise.all([
    prisma.pathStage.findMany({ orderBy: { order: "asc" } }),
    prisma.userSettings.findUnique({ where: { userId } }),
    prisma.pathProgress.findMany({ where: { userId } }),
  ]);
  const scope = settings?.pathScope === "all" ? "all" : "db";
  const days = settings?.pathDays ?? 21;
  const start = settings?.pathStart ?? dayKey();

  const parsed = stages.map((s) => ({ s, d: parseJson<RawStage>(s.data, { steps: [], boss: { key: `${s.code}-boss`, title: "", description: "", criteria: [], badge: "", minutes: 30, xp: 100 }, oral: [] }) }));
  const slugs = parsed.flatMap(({ d }) => d.steps.flatMap((x) => (x.type === "lesson" ? [x.slug] : [])));
  const lessons = await prisma.lesson.findMany({
    where: { slug: { in: slugs } },
    select: { slug: true, title: true, progress: { where: { userId }, select: { status: true } } },
  });
  const lessonMap = new Map(lessons.map((l) => [l.slug, { title: l.title, status: (l.progress[0]?.status ?? "NOT_STARTED") as LessonStatus }]));
  const pMap = new Map(progress.map((p) => [p.itemKey, p]));

  const all: PathStageView[] = parsed.map(({ s, d }) => {
    const items: PathItem[] = d.steps.map((x) => {
      if (x.type === "lesson") {
        const l = lessonMap.get(x.slug);
        const status = l?.status ?? "NOT_STARTED";
        return { key: x.key, type: "lesson", title: l?.title ?? x.slug, label: x.label, minutes: x.minutes, xp: x.minutes, done: isDone(status), day: 0, stageCode: s.code, slug: x.slug, status, note: x.note, skim: x.skim };
      }
      const p = pMap.get(x.key);
      const pd = parseJson<{ note?: string }>(p?.data, {});
      return { key: x.key, type: "lab", title: x.title, label: "LAB", minutes: x.minutes, xp: x.minutes, done: !!p?.done, day: 0, stageCode: s.code, goal: x.goal, how: x.how, code: x.code, check: x.check, userNote: pd.note ?? "" };
    });
    const bp = pMap.get(d.boss.key);
    const bd = parseJson<{ crit?: boolean[]; note?: string }>(bp?.data, {});
    items.push({
      key: d.boss.key,
      type: "boss",
      title: `Boss: ${d.boss.title}`,
      label: "BOSS",
      minutes: d.boss.minutes,
      xp: d.boss.xp,
      done: !!bp?.done,
      day: 0,
      stageCode: s.code,
      crit: d.boss.criteria.map((_, i) => !!bd.crit?.[i]),
      userNote: bd.note ?? "",
    });
    return {
      code: s.code,
      title: s.title,
      short: s.short,
      scope: s.scope,
      group: s.group,
      icon: s.icon,
      hook: s.hook,
      hard: s.hard,
      items,
      boss: d.boss,
      oral: d.oral,
      done: items.filter((i) => i.done).length,
      minutes: items.reduce((a, i) => a + i.minutes, 0),
    };
  });

  const visibleStages = all.filter((s) => scope === "all" || s.scope === "db");
  const items = visibleStages.flatMap((s) => s.items);
  const plan = schedule(items, days);
  for (const it of items) it.day = plan.day[it.key];

  const today = Math.max(1, dayIndex(start, dayKey()));
  const next = items.find((i) => !i.done) ?? null;
  // Việc hôm nay: mục chưa xong được xếp tới ngày hôm nay (bao gồm việc trễ hạn)
  const todayItems = items.filter((i) => !i.done && i.day <= today).slice(0, 6);
  const overdue = items.filter((i) => !i.done && i.day < today).length;

  return {
    stages: visibleStages,
    hiddenStages: all.length - visibleStages.length,
    settings: { scope, days, start },
    stats: pathStats(items),
    plan: { budget: plan.budget, total: plan.total, today: Math.min(today, days), overdue, finished: today > days },
    next,
    todayItems: todayItems.length ? todayItems : next ? [next] : [],
  };
}

export type PathData = Awaited<ReturnType<typeof getPath>>;

/** Mục lab/boss hợp lệ (để API không ghi khóa tùy ý). */
export async function findPathItem(key: string) {
  const code = key.split("-")[0];
  const stage = await prisma.pathStage.findUnique({ where: { code } });
  if (!stage) return null;
  const d = parseJson<RawStage>(stage.data, { steps: [], boss: { key: "", title: "", description: "", criteria: [], badge: "", minutes: 30, xp: 100 }, oral: [] });
  if (d.boss.key === key) return { type: "boss" as const, stage, boss: d.boss };
  const lab = d.steps.find((x): x is Extract<RawStep, { type: "lab" }> => x.key === key && x.type === "lab");
  return lab ? { type: "lab" as const, stage, lab } : null;
}
