interface StatTileProps {
  label: string;
  value: string;
  caption: string;
  captionTone?: 'muted' | 'success';
}

export function StatTile({ label, value, caption, captionTone = 'muted' }: StatTileProps) {
  return (
    <div className="rounded-xl border border-border bg-tile p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="tabular-nums mt-1.5 text-2xl font-semibold text-foreground">{value}</p>
      <p
        className={`tabular-nums mt-1 text-xs ${
          captionTone === 'success'
            ? 'font-medium text-success-foreground'
            : 'text-muted-foreground'
        }`}
      >
        {caption}
      </p>
    </div>
  );
}
