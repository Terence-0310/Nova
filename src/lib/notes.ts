/** Loại ghi chú hợp lệ (dùng chung cho API tạo và sửa). REFLECTION = "tự giải thích kiến thức" trong ngày. */
export const NOTE_TYPES = ["NOTE", "SNIPPET", "SUMMARY", "REFLECTION", "CHEATSHEET"] as const;
export type NoteType = (typeof NOTE_TYPES)[number];
export const isNoteType = (t: unknown): t is NoteType => typeof t === "string" && (NOTE_TYPES as readonly string[]).includes(t);
