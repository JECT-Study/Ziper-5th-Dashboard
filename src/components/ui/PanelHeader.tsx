import type { ReactNode } from 'react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

interface PanelHeaderProps {
  title: string;
  tooltip?: string;
  tooltipLabel?: string;
  tooltipAlign?: 'left' | 'center' | 'right';
  subtitle?: string;
  as?: 'h2' | 'h3';
  size?: 'lg' | 'md' | 'sm';
  action?: ReactNode;
}

export function PanelHeader({
  title,
  tooltip,
  tooltipLabel,
  tooltipAlign = 'center',
  subtitle,
  as = 'h2',
  size = 'md',
  action,
}: PanelHeaderProps) {
  const Heading = as;
  const headingClass =
    size === 'lg'
      ? 'text-lg font-semibold text-foreground'
      : size === 'sm'
        ? 'text-sm font-semibold text-foreground'
        : 'text-base font-semibold text-foreground';

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <Heading className={headingClass}>{title}</Heading>
          {tooltip ? (
            <InfoTooltip
              label={tooltipLabel ?? title}
              content={tooltip}
              align={tooltipAlign}
            />
          ) : null}
        </div>
        {subtitle ? (
          <p className="tabular-nums text-xs leading-relaxed text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
