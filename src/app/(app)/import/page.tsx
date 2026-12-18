import { getUser } from "@/features/user";
import { PageHeader } from "@/components/ui/page-header";
import { ImportWizard } from "./import-wizard";

export const metadata = { title: "Nhập tiến độ cũ" };

export default async function ImportPage() {
  await getUser();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Nhập tiến độ cũ"
        description="Chỉ gộp thêm, không xóa dữ liệu đang có."
      />
      <ImportWizard />
    </div>
  );
}
