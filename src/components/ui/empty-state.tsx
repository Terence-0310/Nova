import { cn } from "@/lib/utils";
import { Icon } from "./icon";

export function EmptyState({ icon = "Sprout", title, description, action, className }: { icon?: string; title: string; description?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-tertiary bg-secondary/40 px-6 py-10 text-center", className)}>
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-stroke bg-accent text-accent-ink">
        <Icon name={icon} className="h-6 w-6" />
      </div>
      <p className="font-display font-semibold text-headline">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
