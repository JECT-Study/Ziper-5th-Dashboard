'use client';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  ariaLabel: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  paddingClass?: string;
}

export function SegmentedControl<T extends string | number>({
  ariaLabel,
  options,
  value,
  onChange,
  disabled = false,
  paddingClass = 'px-2.5 py-1.5',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      className={`inline-flex items-center gap-0.5 rounded-xl bg-muted p-1 ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => onChange(opt.value)}
            className={`rounded-lg text-xs transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${paddingClass} ${
              selected
                ? 'bg-card font-semibold text-foreground shadow-xs'
                : 'font-normal text-muted-foreground hover:text-foreground'
            } disabled:cursor-not-allowed disabled:hover:text-muted-foreground`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
