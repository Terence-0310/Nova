"use client";

import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { TimeInput } from "@/components/ui/time-input";
import { plannerDay } from "@/lib/planner";
import { joinDateTime, splitDateTime } from "@/lib/time-input";

/**
 * Mốc ngày-giờ "YYYY-MM-DDTHH:mm" gồm ô ngày + ô giờ 24 giờ.
 * Thay cho input datetime-local (trình duyệt có thể hiện AM/PM theo locale).
 * - id gắn vào ô ngày (Label htmlFor trỏ tới đây); ô giờ có nhãn "<label> – giờ".
 * - Chọn ngày khi chưa có giờ → dùng defaultTime. Gõ giờ khi chưa có ngày → lấy hôm nay.
 * - Không bắt buộc thì có nút xóa mốc.
 */
export function DateTimeInput({
  id, label, value, onChange, required, defaultTime = "09:00",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  defaultTime?: string;
}) {
  const { date, time } = splitDateTime(value);
  return (
    <div className="flex items-center gap-1.5">
      <Input
        id={id}
        type="date"
        value={date}
        required={required}
        className="min-w-0 flex-[1.4]"
        onChange={(e) => onChange(joinDateTime(e.target.value, time, defaultTime))}
      />
      <TimeInput
        id={`${id}-time`}
        aria-label={`${label} – giờ`}
        value={time}
        required={required || !!date}
        placeholder={defaultTime}
        className="min-w-0 flex-1 tabular-nums"
        onChange={(t) => onChange(joinDateTime(date || plannerDay(), t, defaultTime))}
      />
      {!required && value && (
        <button type="button" onClick={() => onChange("")} aria-label={`Xóa ${label.toLowerCase()}`} className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-headline">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
