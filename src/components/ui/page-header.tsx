import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions, eyebrow, className }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: string; className?: string }) {
  return (
    <div className={cn("mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div>
        {eyebrow && <p className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-bold text-headline sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-paragraph/90">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
