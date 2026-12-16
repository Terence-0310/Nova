/**
 * Knowledge Graph — logic thuần (không DB) trên danh sách cạnh kề (adjacency list).
 * REQUIRES phải là DAG; các quan hệ khác được phép có chu trình (§13).
 */
import type { Relationship } from "./schema";

export type GraphIssue = { rel_id: string | null; message: string };

/** Cạnh tiên quyết: from REQUIRES to  ⇒  "to" phải học trước "from". */
export function prerequisiteEdges(rels: Relationship[]) {
  return rels.filter((r) => r.type === "REQUIRES");
}

/** Tìm một chu trình trong đồ thị REQUIRES (DFS ba màu). Trả về đường đi của chu trình hoặc null. */
export function findPrerequisiteCycle(rels: Relationship[]): string[] | null {
  const adj = new Map<string, string[]>();
  for (const r of prerequisiteEdges(rels)) adj.set(r.from_id, [...(adj.get(r.from_id) ?? []), r.to_id]);
  const color = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const dfs = (n: string): string[] | null => {
    color.set(n, 1); stack.push(n);
    for (const m of adj.get(n) ?? []) {
      const c = color.get(m) ?? 0;
      if (c === 1) return [...stack.slice(stack.indexOf(m)), m];
      if (c === 0) { const cyc = dfs(m); if (cyc) return cyc; }
    }
    stack.pop(); color.set(n, 2);
    return null;
  };
  for (const n of adj.keys()) if ((color.get(n) ?? 0) === 0) { const c = dfs(n); if (c) return c; }
  return null;
}

/** Kiểm tra cấu trúc: tự tham chiếu, cạnh trùng, node thiếu, chu trình tiên quyết. */
export function checkGraph(rels: Relationship[], knownNodes: Set<string>): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const seen = new Set<string>();
  for (const r of rels) {
    if (r.from_id === r.to_id) issues.push({ rel_id: r.rel_id, message: `tự tham chiếu ${r.from_id}` });
    const key = `${r.from_id}|${r.type}|${r.to_id}`;
    if (seen.has(key)) issues.push({ rel_id: r.rel_id, message: `cạnh trùng ${key}` });
    seen.add(key);
    for (const n of [r.from_id, r.to_id]) if (!knownNodes.has(n)) issues.push({ rel_id: r.rel_id, message: `node không tồn tại: ${n}` });
    if (r.type === "REQUIRES" && !r.rationale_vi.trim()) issues.push({ rel_id: r.rel_id, message: "quan hệ tiên quyết thiếu rationale" });
  }
  const cyc = findPrerequisiteCycle(rels);
  if (cyc) issues.push({ rel_id: null, message: `chu trình tiên quyết: ${cyc.join(" → ")}` });
  return issues;
}

/**
 * Tất cả kiến thức nền (bắc cầu) cần cho một mục tiêu.
 * Dừng tại nút nằm trong `stopAt` (đã vững): nền tảng của một kiến thức đã vững không còn là khoảng trống.
 */
export function prerequisitesOf(target: string, rels: Relationship[], stopAt: Set<string> = new Set()): Set<string> {
  const adj = new Map<string, string[]>();
  for (const r of prerequisiteEdges(rels)) adj.set(r.from_id, [...(adj.get(r.from_id) ?? []), r.to_id]);
  const out = new Set<string>();
  const walk = (n: string) => { for (const m of adj.get(n) ?? []) if (!out.has(m)) { out.add(m); if (!stopAt.has(m)) walk(m); } };
  walk(target);
  return out;
}

/**
 * Lộ trình học cho mục tiêu: sắp xếp tô-pô (Kahn) các kiến thức nền + chính mục tiêu,
 * bỏ những gì người học đã vững (mastered). Thứ tự ổn định theo ID để tái lập được.
 */
export function learningPath(target: string, rels: Relationship[], mastered: Set<string> = new Set()): string[] {
  const need = new Set([...prerequisitesOf(target, rels, mastered), target]);
  for (const m of mastered) need.delete(m);
  const indeg = new Map<string, number>([...need].map((n) => [n, 0]));
  const out = new Map<string, string[]>();
  for (const r of prerequisiteEdges(rels)) {
    if (!need.has(r.from_id) || !need.has(r.to_id)) continue;
    // to_id (nền) → from_id (phụ thuộc)
    out.set(r.to_id, [...(out.get(r.to_id) ?? []), r.from_id]);
    indeg.set(r.from_id, (indeg.get(r.from_id) ?? 0) + 1);
  }
  const queue = [...need].filter((n) => indeg.get(n) === 0).sort();
  const order: string[] = [];
  while (queue.length) {
    const n = queue.shift()!;
    order.push(n);
    for (const m of (out.get(n) ?? []).sort()) {
      indeg.set(m, indeg.get(m)! - 1);
      if (indeg.get(m) === 0) { queue.push(m); queue.sort(); }
    }
  }
  if (order.length !== need.size) throw new Error("Đồ thị tiên quyết có chu trình — không tạo được lộ trình");
  return order;
}

/** Kiến thức còn thiếu: nền tảng của mục tiêu mà người học chưa vững. */
export function skillGaps(target: string, rels: Relationship[], mastered: Set<string>): string[] {
  return [...prerequisitesOf(target, rels, mastered)].filter((n) => !mastered.has(n)).sort();
}
