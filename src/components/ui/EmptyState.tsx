import { Info } from 'lucide-react';

interface EmptyStateProps {
  title?: string;
  message: string;
  compact?: boolean;
}

export function EmptyState({ title, message, compact = false }: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-tile text-center ${
        compact ? 'gap-1.5 px-4 py-6' : 'gap-2 px-6 py-10'
      }`}
    >
      <Info className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      {title ? (
        <p className="text-sm font-semibold text-foreground">{title}</p>
      ) : null}
      <p className="max-w-md text-xs leading-relaxed text-muted-foreground">{message}</p>
    </div>
  );
}
