import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Bỏ dấu tiếng Việt + lowercase – dùng cho tìm kiếm "bien" khớp "biến". */
export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export function snippetAround(text: string, query: string, radius = 60): string {
  const plain = text.replace(/[#*`>_\-\[\]]/g, " ").replace(/\s+/g, " ");
  const idx = normalizeText(plain).indexOf(normalizeText(query));
  if (idx < 0) return plain.slice(0, radius * 2) + (plain.length > radius * 2 ? "…" : "");
  const start = Math.max(0, idx - radius);
  return (start > 0 ? "…" : "") + plain.slice(start, idx + query.length + radius) + "…";
}

export function plural(n: number, word: string) {
  return `${n} ${word}`;
}
