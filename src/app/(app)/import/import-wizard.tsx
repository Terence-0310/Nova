"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ClipboardCopy, FileUp, Info, TriangleAlert, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";

const SNIPPET =
  "copy(JSON.stringify({format:'nova-legacy-export',version:1,keys:Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('nova')).map(k=>[k,localStorage.getItem(k)]))}))";

interface Preview {
  sources: string[];
  warnings: string[];
  summary: { lessons: number; scored: number; markedDone: number; notes: number; mistakes: number; labs: number; bosses: number };
  unknown: string[];
  lessons: { slug: string; title: string; bestPct: number | null; markedDone: boolean; notes: number; mistakes: number }[];
  path: { key: string; title: string; done: boolean }[];
}
interface Result { lessonsUpdated: number; becameDone: number; notesCreated: number; mistakesCreated: number; pathItems: number; unlocked: number }

export function ImportWizard() {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const check = async (payload: string) => {
    setBusy(true);
    setResult(null);
    try {
      const r = await api<{ preview: Preview }>("/api/import/legacy", "POST", { payload, dryRun: true });
      setPreview(r.preview);
    } catch (e) {
      setPreview(null);
      toast({ title: "Không đọc được dữ liệu", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const t = await f.text();
    setText(t);
    await check(t);
  };

  const apply = async () => {
    setBusy(true);
    try {
      const r = await api<{ result: Result }>("/api/import/legacy", "POST", { payload: text });
      setResult(r.result);
      setPreview(null);
      toast({ title: "Đã nhập tiến độ cũ", tone: "success" });
    } catch (e) {
      toast({ title: "Chưa nhập được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Bước 1 · Lấy dữ liệu từ trang cũ</CardTitle>
            <CardDescription>Làm trên đúng trình duyệt bạn đã dùng để học các trang cũ.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-paragraph">
          <div className="rounded-xl border border-line bg-secondary/40 p-4">
            <p className="font-semibold text-headline">Cách A (dễ nhất): nút “Xuất tiến độ”</p>
            <p className="mt-1">
              Mở một trong các file <code>legacy/Nova-Academy.html</code>, <code>legacy/lo-trinh-hoc-nova.html</code>, <code>legacy/nova-database-academy.html</code> → bấm nút <b>⬇ Xuất tiến độ</b> ở góc dưới phải → được file <code>nova-tien-do-cu.json</code>.
              Vì 3 trang mở từ cùng thư mục dùng chung localStorage, xuất từ một trang là đủ.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-secondary/40 p-4">
            <p className="font-semibold text-headline">Cách B: dùng Console</p>
            <p className="mt-1">Mở trang cũ → F12 → tab Console → dán lệnh dưới đây và Enter. Dữ liệu được chép vào clipboard, rồi dán vào ô ở bước 2.</p>
            <div className="mt-2 flex items-start gap-2">
              <code className="block flex-1 overflow-x-auto whitespace-pre rounded-lg bg-headline/90 p-3 text-xs text-bg">{SNIPPET}</code>
              <Button
                size="icon"
                variant="outline"
                aria-label="Chép lệnh"
                onClick={() => navigator.clipboard.writeText(SNIPPET).then(() => toast({ title: "Đã chép lệnh", tone: "success" }))}
              >
                <ClipboardCopy />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Bước 2 · Tải lên hoặc dán</CardTitle>
            <CardDescription>Hệ thống kiểm tra trước, chưa ghi gì cho tới khi bạn xác nhận.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <input ref={fileRef} type="file" accept=".json,application/json,text/plain" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} data-testid="import-file" />
          <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}>
            <FileUp /> Chọn file nova-tien-do-cu.json
          </Button>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='…hoặc dán JSON vào đây, ví dụ {"nova-academy-v1":"{…}","nova-roadmap-v1":"{…}"}'
            className="h-36 w-full rounded-xl border border-line bg-surface p-3 font-mono text-xs text-headline outline-none focus:border-stroke"
            aria-label="Dữ liệu JSON"
          />
          <Button onClick={() => check(text)} disabled={busy || !text.trim()}>
            Kiểm tra dữ liệu
          </Button>
        </CardContent>
      </Card>

      {preview && (
        <Card data-testid="import-preview">
          <CardHeader>
            <div>
              <CardTitle>Bước 3 · Xem trước & xác nhận</CardTitle>
              <CardDescription>Tìm thấy dữ liệu của: {preview.sources.join(", ")}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Bài có dữ liệu" value={preview.summary.lessons} />
              <Stat label="Bài có điểm quiz" value={preview.summary.scored} />
              <Stat label="Ghi chú" value={preview.summary.notes} />
              <Stat label="Lỗi sai" value={preview.summary.mistakes} />
              <Stat label="Bước lab xong" value={preview.summary.labs} />
              <Stat label="Boss đã hạ" value={preview.summary.bosses} />
              <Stat label="Bài đánh dấu xong" value={preview.summary.markedDone} />
            </div>
            {(preview.warnings.length > 0 || preview.unknown.length > 0) && (
              <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-paragraph">
                <p className="flex items-center gap-2 font-semibold text-headline">
                  <TriangleAlert className="size-4" /> Lưu ý
                </p>
                <ul className="mt-1 list-disc pl-5">
                  {preview.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                  {preview.unknown.length > 0 && <li>Bỏ qua {preview.unknown.length} mục không khớp nội dung hiện tại: {preview.unknown.slice(0, 8).join(", ")}{preview.unknown.length > 8 ? "…" : ""}</li>}
                </ul>
              </div>
            )}
            {preview.lessons.length > 0 && (
              <details className="rounded-xl border border-line p-3">
                <summary className="cursor-pointer font-semibold text-headline">Chi tiết {preview.lessons.length} bài học</summary>
                <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
                  {preview.lessons.map((l) => (
                    <li key={l.slug} className="flex justify-between gap-3 border-b border-line/60 py-1">
                      <span className="truncate">{l.title}</span>
                      <span className="shrink-0 text-muted">
                        {l.bestPct != null ? `${l.bestPct}%` : l.markedDone ? "đã xong" : "—"}
                        {l.notes ? ` · ${l.notes} ghi chú` : ""}
                        {l.mistakes ? ` · ${l.mistakes} lỗi` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <p className="flex items-start gap-2 text-muted">
              <Info className="mt-0.5 size-4 shrink-0" /> Chỉ gộp thêm: giữ điểm cao hơn, không xóa ghi chú hay tiến độ hiện có. Nhập lại nhiều lần cũng an toàn.
            </p>
            <Button onClick={apply} disabled={busy} size="lg">
              <Upload /> Nhập vào tài khoản
            </Button>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card data-testid="import-result">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-success" /> Đã nhập xong
              </CardTitle>
              <CardDescription>
                Cập nhật {result.lessonsUpdated} bài ({result.becameDone} bài chuyển sang hoàn thành), {result.notesCreated} ghi chú, {result.mistakesCreated} lỗi sai, {result.pathItems} lab/boss của lộ trình
                {result.unlocked ? `, mở khóa ${result.unlocked} thành tích` : ""}.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link href="/roadmap" className="underline">Xem lộ trình</Link>
            <Link href="/path" className="underline">Lộ trình đồ án Nova</Link>
            <Link href="/mistakes" className="underline">Sổ lỗi sai</Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="font-display text-xl font-bold text-headline">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
