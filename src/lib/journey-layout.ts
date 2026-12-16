/**
 * NOVA Journey Map: tính bố cục nút + đường đi (thuần, không phụ thuộc DOM → có unit test).
 * Xem docs/design/journey-map.md.
 *
 * Không có toạ độ hard-code: mọi vị trí suy ra từ (số nút, bề rộng khung).
 *  - "serpentine": các hàng ngang đổi chiều luân phiên (trái→phải, phải→trái), nối bằng cung ở mép.
 *  - "zigzag": một nút mỗi hàng, lệch trái/phải quanh trục giữa (màn hình hẹp).
 */

export type JourneyLayoutMode = "serpentine" | "zigzag";

export interface JourneyLayoutOptions {
  /** Số nút. */
  count: number;
  /** Bề rộng khả dụng (px). */
  width: number;
  /** Đường kính nút (px). */
  nodeSize?: number;
  /** Khoảng ngang tối thiểu giữa tâm hai nút (đủ chỗ cho nhãn). */
  minSpacing?: number;
  /** Số cột tối đa ở chế độ serpentine. */
  maxColumns?: number;
  /** Khoảng dọc giữa tâm hai hàng (gồm chỗ cho nhãn dưới nút). */
  rowGap?: number;
  /** Ép chế độ; mặc định tự chọn theo bề rộng. */
  mode?: JourneyLayoutMode;
}

export interface JourneyPoint {
  x: number;
  y: number;
  row: number;
  col: number;
}

export interface JourneyLayout {
  mode: JourneyLayoutMode;
  columns: number;
  nodeSize: number;
  /** Bề rộng tối đa dành cho nhãn dưới mỗi nút. */
  labelWidth: number;
  width: number;
  height: number;
  points: JourneyPoint[];
  /** segments[i] nối points[i] → points[i+1] (SVG path "d"). */
  segments: string[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function computeJourneyLayout(opts: JourneyLayoutOptions): JourneyLayout {
  const count = Math.max(0, Math.floor(opts.count));
  const width = Math.max(240, Math.floor(opts.width));
  const nodeSize = opts.nodeSize ?? 64;
  const minSpacing = opts.minSpacing ?? 168;
  const maxColumns = opts.maxColumns ?? 5;
  // Chỗ cho: nhãn 2 dòng dưới nút (~64px) + pill "Bạn đang ở đây" trên nút kế (~28px)
  const rowGap = opts.rowGap ?? nodeSize + 100;

  // Lề ngang đủ cho nửa nút + phần phình của cung nối hàng (cực trị bezier = 0.75 × độ phình)
  const bulge = Math.min(56, nodeSize * 0.8);
  const padX = Math.max(nodeSize / 2 + 0.75 * bulge + 8, 0);
  const inner = width - padX * 2;
  const fitCols = Math.max(1, Math.min(maxColumns, Math.floor(inner / minSpacing) + 1));
  const mode: JourneyLayoutMode = opts.mode ?? (fitCols >= 3 ? "serpentine" : "zigzag");
  const padTop = nodeSize / 2 + 12;

  const points: JourneyPoint[] = [];
  let columns = 1;
  let labelWidth: number;

  if (mode === "serpentine") {
    columns = Math.max(1, Math.min(fitCols, count || 1));
    const step = columns > 1 ? inner / (columns - 1) : 0;
    // Nhãn không vượt mép khung: nút ngoài cùng nằm cách mép padX
    labelWidth = Math.max(96, Math.min(168, (columns > 1 ? step : inner) - 16, 2 * padX - 4));
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / columns);
      const k = i % columns;
      const col = row % 2 === 0 ? k : columns - 1 - k;
      const x = columns > 1 ? padX + col * step : width / 2;
      points.push({ x: r1(x), y: r1(padTop + row * rowGap), row, col });
    }
  } else {
    // Zigzag: lệch theo mẫu 0, +a, 0, −a — đường cong mềm, nhãn không chồng nhau vì mỗi hàng một nút
    const amp = Math.max(0, Math.min(width * 0.2, 96, width / 2 - nodeSize / 2 - 8));
    const pattern = [0, 1, 0, -1];
    labelWidth = Math.max(96, Math.min(200, width - 2 * amp - 24));
    const zigGap = opts.rowGap ?? nodeSize + 96;
    for (let i = 0; i < count; i++) {
      points.push({ x: r1(width / 2 + pattern[i % 4] * amp), y: r1(padTop + i * zigGap), row: i, col: pattern[i % 4] + 1 });
    }
    columns = 1;
  }

  const segments: string[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const p = points[i];
    const q = points[i + 1];
    if (p.row === q.row) {
      segments.push(`M${p.x} ${p.y} L${q.x} ${q.y}`);
    } else if (mode === "serpentine") {
      // Cung nối hàng ở mép: phình ra ngoài theo hướng đang đi
      const dir = p.col === 0 ? -1 : 1;
      const cx = columns > 1 ? p.x + dir * bulge : p.x + bulge;
      segments.push(`M${p.x} ${p.y} C${r1(cx)} ${p.y} ${r1(cx)} ${q.y} ${q.x} ${q.y}`);
    } else {
      const my = r1((p.y + q.y) / 2);
      segments.push(`M${p.x} ${p.y} C${p.x} ${my} ${q.x} ${my} ${q.x} ${q.y}`);
    }
  }

  const lastY = points.length ? points[points.length - 1].y : padTop;
  const height = Math.ceil(lastY + nodeSize / 2 + 64);
  return { mode, columns, nodeSize, labelWidth: Math.floor(labelWidth), width, height, points, segments };
}
