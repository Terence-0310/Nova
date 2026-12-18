"use client";

import { useEffect, useState, type InputHTMLAttributes } from "react";
import { Input } from "@/components/ui/input";
import { isTime24, normalizeTime, stepTime } from "@/lib/time-input";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "step"> & {
  value: string;
  onChange: (value: string) => void;
};

/**
 * Ô nhập giờ luôn hiển thị 24 giờ (HH:mm), không phụ thuộc locale trình duyệt.
 * Gõ "0730", "7:30", "19h" đều được; ↑/↓ đổi 1 phút, Shift+↑/↓ đổi 15 phút.
 * onChange chỉ được gọi với giá trị hợp lệ; rời ô khi giá trị sai thì trả lại giá trị cũ.
 */
export function TimeInput({ value, onChange, onBlur, onKeyDown, ...props }: Props) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  const commit = (v: string) => {
    setDraft(v);
    if (v !== value) onChange(v);
  };

  return (
    <Input
      placeholder="HH:mm"
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={5}
      pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
      title="Giờ dạng 24 giờ, ví dụ 07:30 hoặc 19:00"
      value={draft}
      onChange={(e) => {
        const v = e.target.value;
        setDraft(v);
        if (isTime24(v) && v !== value) onChange(v);
      }}
      onBlur={(e) => {
        const n = normalizeTime(draft);
        if (n) commit(n);
        else setDraft(value);
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          commit(stepTime(normalizeTime(draft) ?? value, (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 15 : 1)));
        } else if (e.key === "Enter") {
          const n = normalizeTime(draft);
          // Giá trị vừa được chuẩn hóa thì giữ Enter lại, để form không gửi đi giá trị cũ.
          if (n && n !== draft) { e.preventDefault(); commit(n); }
        }
        onKeyDown?.(e);
      }}
    />
  );
}
