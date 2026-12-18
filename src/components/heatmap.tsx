/** Heatmap 12 tuần – thang tuần tự một tông xanh (token --heat-1..4, có bản tối riêng). */
const HEAT = ["var(--line)", "var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)"];
export function heatLevel(min: number) {
  if (min <= 0) return 0;
  if (min < 10) return 1;
  if (min < 20) return 2;
  if (min < 35) return 3;
  return 4;
}

export function ActivityHeatmap({ weeks }: { weeks: { date: string; minutes: number; future: boolean }[][] }) {
  const rows = ["T2", "", "T4", "", "T6", "", "CN"];
  return (
    <div>
      <div className="flex gap-2">
        <div className="grid grid-rows-7 gap-[3px] pt-0 text-[10px] text-muted">
          {rows.map((r, i) => (
            <span key={i} className="flex h-4 items-center leading-none">
              {r}
            </span>
          ))}
        </div>
        <div className="flex gap-[3px] overflow-x-auto" role="grid" aria-label="Lịch hoạt động 12 tuần">
          {weeks.map((col, wi) => (
            <div key={wi} className="grid grid-rows-7 gap-[3px]">
              {col.map((d) => (
                <div
                  key={d.date}
                  title={d.future ? "" : `${d.date.split("-").reverse().join("/")}: ${d.minutes} phút`}
                  className="h-4 w-4 rounded-[4px]"
                  style={{ background: d.future ? "transparent" : HEAT[heatLevel(d.minutes)], border: d.future ? "1px dashed var(--line)" : "none" }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
        <span>Ít</span>
        {HEAT.map((c) => (
          <span key={c} className="h-3 w-3 rounded-[3px]" style={{ background: c }} />
        ))}
        <span>Nhiều</span>
        <span className="ml-2">(0 · &lt;10 · &lt;20 · &lt;35 · 35+ phút)</span>
      </div>
    </div>
  );
}
