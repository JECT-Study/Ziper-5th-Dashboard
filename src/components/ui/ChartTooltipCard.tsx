interface ChartTooltipRow {
  label: string;
  value: string;
  emphasize?: boolean;
}

interface ChartTooltipCardProps {
  title: string;
  rows?: readonly ChartTooltipRow[];
  note?: string;
}

export function ChartTooltipCard({ title, rows, note }: ChartTooltipCardProps) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-foreground">{title}</p>
      {note ? <p className="mt-1 text-muted-foreground">{note}</p> : null}
      {rows?.map((row) => (
        <p key={row.label} className="tabular-nums mt-1 text-muted-foreground">
          {row.label}{' '}
          <span className={`font-semibold ${row.emphasize ? 'text-primary' : 'text-foreground'}`}>
            {row.value}
          </span>
        </p>
      ))}
    </div>
  );
}
