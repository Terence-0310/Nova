import { Badge } from "@/components/ui/badge";

const LABEL: Record<string, string> = {
  DRAFT: "Nháp", SOURCE_CHECKED: "Đã đối chiếu nguồn", TECHNICALLY_VALIDATED: "Đã kiểm thử", PENDING_REVIEW: "Chờ chuyên gia duyệt",
  APPROVED: "Đã duyệt", PUBLISHED: "Đã xuất bản", NEEDS_REVISION: "Cần sửa", REJECTED: "Bị loại",
};
const TONE: Record<string, "muted" | "soft" | "teal" | "mint" | "navy" | "warn" | "danger"> = {
  DRAFT: "muted", SOURCE_CHECKED: "soft", TECHNICALLY_VALIDATED: "soft", PENDING_REVIEW: "warn", APPROVED: "teal", PUBLISHED: "mint", NEEDS_REVISION: "warn", REJECTED: "danger",
};

export function ReviewStatusBadge({ status }: { status: string }) {
  return <Badge tone={TONE[status] ?? "muted"}>{LABEL[status] ?? status}</Badge>;
}

export function TestBadge({ result }: { result: string }) {
  const tone = result === "PASS" ? "mint" : result === "FAIL" ? "danger" : "muted";
  return <Badge tone={tone}>{result}</Badge>;
}
