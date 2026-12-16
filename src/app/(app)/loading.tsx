export default function Loading() {
  return (
    <div role="status" aria-label="Đang tải" data-loading className="animate-pulse space-y-4">
      <div className="h-8 w-64 rounded-lg bg-secondary" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="h-36 rounded-2xl bg-secondary" />
        <div className="h-36 rounded-2xl bg-secondary" />
        <div className="h-36 rounded-2xl bg-secondary" />
      </div>
      <div className="h-64 rounded-2xl bg-secondary/70" />
    </div>
  );
}
