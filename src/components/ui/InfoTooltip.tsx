'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  label: string;
  content: string;
  align?: 'left' | 'center' | 'right';
}

/**
 * D2 수정:
 * - hover / keyboard focus / click(tap) pin 상태를 분리해
 *   마우스 클릭이나 터치 탭 시 mouseenter→focus→click 순서로 열렸다가 즉시 닫히는 충돌을 방지한다.
 */
export function InfoTooltip({ label, content, align = 'center' }: InfoTooltipProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const tooltipId = useId();

  const open = hovered || focused || pinned;

  useEffect(() => {
    if (!pinned) return;

    const handlePointerDownOutside = (event: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setPinned(false);
        setHovered(false);
        setFocused(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false);
        setHovered(false);
        setFocused(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [pinned]);

  const positionClass =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span
      ref={wrapperRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        aria-label={`${label} 집계 기준 안내`}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={(event) => {
          event.stopPropagation();
          setPinned((prev) => {
            if (prev) {
              setHovered(false);
              setFocused(false);
              return false;
            }
            return true;
          });
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) {
            setFocused(true);
          }
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            setPinned(false);
            setHovered(false);
            setFocused(false);
          }
        }}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          className={`pointer-events-none absolute top-full z-40 mt-2 w-64 rounded-lg border border-border bg-foreground px-3 py-2 text-left text-xs leading-relaxed font-normal text-background shadow-lg ${positionClass}`}
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
