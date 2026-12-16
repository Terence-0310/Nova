/**
 * Đối chiếu bộ đáp án của câu PREDICT_OUTPUT với kết quả đã chạy thật.
 *
 * `expected_output` là output của test case (dòng cách nhau bằng "\n", cột bằng "|", NULL là ô rỗng).
 * Lựa chọn trắc nghiệm được viết cho người đọc: các hàng nối bằng ", " hoặc " và ", NULL ghi là "NULL".
 * Hàm ở đây đưa cả hai về cùng một dạng (mảng hàng × ô) rồi so sánh đúng thứ tự,
 * vì thứ tự hàng là một phần của đáp án khi truy vấn có ORDER BY.
 *
 * Lựa chọn không phân tích được thành bảng (ví dụ "Lỗi cú pháp") đơn giản là không khớp.
 */

const NULL_CELL = "\u0000NULL";

export type ResultTable = string[][];

function normCell(cell: string): string {
  const c = cell.trim().replace(/\s+/g, " ");
  if (c === "" || /^\(?null\)?$/i.test(c)) return NULL_CELL;
  return c;
}

/** Output thật của test: "A1|10\nA3|" → [["A1","10"],["A3",NULL]]. */
export function parseExpected(expected: string): ResultTable {
  const lines = expected.replace(/\r\n/g, "\n").split("\n");
  // Bỏ dòng trống ở cuối do định dạng file, nhưng giữ nguyên số cột của từng hàng.
  while (lines.length > 1 && lines[lines.length - 1].trim() === "") lines.pop();
  return lines.map((l) => l.split("|").map(normCell));
}

/**
 * Lựa chọn trắc nghiệm: "A1|10, A3|NULL" hoặc "Alice|500.00 và Bob|100.00" hoặc "Tẩy, Bút, Vở".
 * Dấu phẩy nằm trong ngoặc không được coi là dấu tách hàng.
 */
export function parseOption(option: string): ResultTable {
  const rows: string[] = [];
  let depth = 0, cur = "";
  const src = option.replace(/\s+và\s+/g, ",");
  for (const ch of src) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { rows.push(cur); cur = ""; continue; }
    cur += ch;
  }
  rows.push(cur);
  return rows.map((r) => r.split("|").map(normCell));
}

export function sameTable(a: ResultTable, b: ResultTable): boolean {
  return a.length === b.length && a.every((row, i) => row.length === b[i].length && row.every((c, j) => c === b[i][j]));
}

export type AnswerKeyCheck =
  | { status: "OK" }
  | { status: "UNCHECKABLE" }                         // không lựa chọn nào biểu diễn được output → không kết luận
  | { status: "WRONG_KEY"; matching: number[] }       // output thật khớp lựa chọn khác, không khớp đáp án
  | { status: "AMBIGUOUS"; matching: number[] };      // nhiều lựa chọn cùng khớp output thật

/** Kiểm một câu trắc nghiệm một đáp án có expected_output. */
export function checkAnswerKey(options: string[], correct: number, expected: string): AnswerKeyCheck {
  const target = parseExpected(expected);
  const matching = options.map((o, i) => (sameTable(parseOption(o), target) ? i : -1)).filter((i) => i >= 0);
  if (matching.length === 0) return { status: "UNCHECKABLE" };
  if (matching.length > 1) return { status: "AMBIGUOUS", matching };
  return matching[0] === correct ? { status: "OK" } : { status: "WRONG_KEY", matching };
}
