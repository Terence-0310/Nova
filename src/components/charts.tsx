"use client";

import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--muted)", fontSize: 11, tickLine: false, axisLine: false } as const;

function TipBox({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow-pop)]">
      <p className="font-semibold text-headline">{title}</p>
      {lines.map((l) => (
        <p key={l} className="text-paragraph">
          {l}
        </p>
      ))}
    </div>
  );
}

/** Số phút học mỗi ngày – 1 chuỗi; hôm nay được tô màu nhấn. Đường tham chiếu = mục tiêu ngày. */
export function MinutesBarChart({ data, goal, height = 200 }: { data: { label: string; minutes: number; isToday?: boolean }[]; goal?: number; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label="Biểu đồ số phút học theo ngày">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="0" />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" tickFormatter={(v: string) => v.split(" ")[0]} />
          <YAxis {...axis} allowDecimals={false} width={40} />
          <Tooltip
            cursor={{ fill: "var(--secondary)", opacity: 0.6 }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TipBox title={String(payload[0].payload.label)} lines={[`${payload[0].value} phút học${payload[0].payload.isToday ? " (hôm nay)" : ""}`]} />
              ) : null
            }
          />
          {goal ? <ReferenceLine y={goal} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: `mục tiêu ${goal}′`, position: "insideTopRight", fill: "var(--muted)", fontSize: 10 }} /> : null}
          <Bar dataKey="minutes" radius={[4, 4, 0, 0]} maxBarSize={28}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.isToday ? "var(--primary)" : "var(--brand-strong)"} stroke={d.isToday ? "var(--brand-ink)" : "none"} strokeWidth={d.isToday ? 1.5 : 0} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Điểm các lượt kiểm tra theo thời gian – 1 chuỗi, đường ngưỡng qua bài. */
export function ScoreLineChart({ data, passScore = 70, height = 220 }: { data: { n: number; score: number; label: string; date: string }[]; passScore?: number; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label="Biểu đồ điểm kiểm tra theo lượt làm">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="n" {...axis} tickFormatter={(v) => `#${v}`} />
          <YAxis {...axis} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} width={40} />
          <ReferenceLine y={passScore} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: `qua bài ${passScore}%`, position: "insideBottomRight", fill: "var(--muted)", fontSize: 10 }} />
          <Tooltip
            cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }}
            content={({ active, payload }) =>
              active && payload?.length ? <TipBox title={`Lượt #${payload[0].payload.n} · ${payload[0].payload.date}`} lines={[String(payload[0].payload.label), `Điểm: ${payload[0].value}%`]} /> : null
            }
          />
          <Line type="monotone" dataKey="score" stroke="var(--headline)" strokeWidth={2} dot={{ r: 4, fill: "var(--brand)", stroke: "var(--headline)", strokeWidth: 2 }} activeDot={{ r: 6, fill: "var(--brand-strong)", stroke: "var(--surface)", strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
