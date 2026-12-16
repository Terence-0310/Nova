import { getUser } from "@/features/user";
import { PageHeader } from "@/components/ui/page-header";
import { ImportWizard } from "./import-wizard";

export const metadata = { title: "Nhập tiến độ cũ" };

export default async function ImportPage() {
  await getUser();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Chuyển dữ liệu"
        title="Nhập tiến độ từ trang cũ"
        description="Mang điểm quiz, bài đã xong, ghi chú, lỗi sai và tiến độ lộ trình từ 3 trang HTML cũ (lưu trong localStorage của trình duyệt) vào tài khoản. Chỉ gộp thêm, không xóa gì đã có."
      />
      <ImportWizard />
    </div>
  );
}
