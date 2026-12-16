import { mindset, programmingFundamentals } from "./01-foundations";
import { javascript, typescript } from "./02-js-ts";
import { webFundamentals, htmlCss, reactNext } from "./03-web";
import { backend, sql, git } from "./04-backend-data";
import { oop, problemSolving } from "./05-oop-ps";
import { NOVA_MODULES } from "./nova";
import type { ModuleContent } from "./types";

/** Thứ tự module trong lộ trình. Thêm module mới: tạo file nội dung rồi thêm vào đây. */
export const MODULES: ModuleContent[] = [
  mindset,
  programmingFundamentals,
  javascript,
  typescript,
  webFundamentals,
  htmlCss,
  reactNext,
  backend,
  sql,
  git,
  oop,
  problemSolving,
  ...NOVA_MODULES,
];
