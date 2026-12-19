import { programmingFundamentals } from "./01-foundations";
import { javascript, typescript } from "./02-js-ts";
import { webFundamentals, htmlCss, reactNext } from "./03-web";
import { backend, sql, git } from "./04-backend-data";
import { oop, problemSolving } from "./05-oop-ps";
import { NOVA_MODULES } from "./nova";
import { jsPractice } from "./06-js-practice";
import { lichHocMau } from "./07-lich-hoc-mau";
import type { ModuleContent } from "./types";

/** Thứ tự module trong lộ trình. Thêm module mới: tạo file nội dung rồi thêm vào đây. */
export const MODULES: ModuleContent[] = [
  programmingFundamentals,
  javascript,
  jsPractice,
  typescript,
  webFundamentals,
  htmlCss,
  reactNext,
  backend,
  sql,
  git,
  oop,
  problemSolving,
  lichHocMau,
  ...NOVA_MODULES,
];

/**
 * Module đã gỡ khỏi lộ trình nhưng còn trong DB của bản cài cũ (giữ nguyên tiến độ, ghi chú, thẻ đã học).
 * Seed đổi track thành ARCHIVED_TRACK nên module không còn hiện ở danh mục, hành trình, gợi ý hay tìm kiếm.
 * - tu-duy-hoc-lai: bài phân tích "vì sao người mất gốc hay bỏ học". Người học đã biết mình mất gốc;
 *   lộ trình vào thẳng bài lập trình đầu tiên (chuong-trinh-la-gi).
 */
export const ARCHIVED_MODULE_SLUGS = ["tu-duy-hoc-lai"];
