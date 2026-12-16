import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getUser } from "@/features/user";
import { getRoadmap } from "@/features/progress";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { formatMinutes } from "@/lib/dates";
import { parseJson, cn } from "@/lib/utils";

export const metadata = { title: "Module & bài học" };

export default async function ModulesPage() {
  const user = await getUser();
  const r = await getRoadmap(user.id);
  const focus = parseJson<string[]>(user.focusAreas, []);
  return (
    <div>
      <PageHeader eyebrow="Thư viện khóa học" title="Module & bài học" description={`${r.modules.length} module · ${r.totalLessons} bài học ngắn, đi thẳng vào trọng tâm.`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {r.modules.map((m, i) => (
          <Link key={m.slug} href={`/modules/${m.slug}`} className="group">
            <Card className="flex h-full flex-col p-5 transition-all group-hover:-translate-y-0.5 group-hover:border-stroke group-hover:shadow-[var(--shadow-pop)]">
              <div className="flex items-start justify-between">
                <span className={cn("flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-stroke", m.percent === 100 ? "bg-tertiary text-[#272343]" : m.done || m.inProgress ? "bg-accent text-accent-ink" : "bg-secondary text-headline")}>
                  <Icon name={m.icon} className="h-6 w-6" />
                </span>
                <div className="flex gap-1.5">
                  {focus.includes(m.slug) && <Badge tone="yellow">Ưu tiên</Badge>}
                  <Badge tone="outline">{m.level}</Badge>
                </div>
              </div>
              <p className="mt-4 text-xs font-bold text-muted">MODULE {i + 1}</p>
              <h2 className="font-display text-lg font-bold text-headline">{m.title}</h2>
              <p className="mt-1 flex-1 text-sm text-paragraph">{m.description}</p>
              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="text-muted">
                    {m.total} bài · {formatMinutes(m.minutes)}
                  </span>
                  <span className="font-bold text-headline">{m.percent}%</span>
                </div>
                <Progress value={m.percent} size="sm" />
              </div>
              <p className="mt-4 flex items-center gap-1 text-sm font-semibold text-headline">
                {m.percent === 100 ? "Ôn lại module" : m.done || m.inProgress ? "Học tiếp" : "Khám phá"} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
