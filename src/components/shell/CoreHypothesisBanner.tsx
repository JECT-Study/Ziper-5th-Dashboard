'use client';

import { useCallback, useState } from 'react';
import { Info } from 'lucide-react';
import { CoreHypothesisModal } from '@/components/shell/CoreHypothesisModal';

/**
 * 가설 안내 배너와 모달 상태를 국소화해 모달 개폐 시 본문·차트 재렌더를 막는다.
 */
export function CoreHypothesisBanner() {
  const [open, setOpen] = useState(false);
  const handleClose = useCallback(() => setOpen(false), []);

  return (
    <>
      <div className="mx-auto max-w-[1440px] px-6 lg:px-8">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-info-border bg-info px-5 py-3 text-left transition-colors hover:bg-primary-soft/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-info-foreground">
              <Info className="h-4 w-4" aria-hidden="true" />
              핵심 가설
            </span>
            <span className="text-sm text-foreground">
              여러 쇼핑몰에서 눈여겨본 상품을 집어에 모아 두고 다시 보거나 실제로 구매할까요?
            </span>
          </span>
          <span
            aria-hidden="true"
            className="inline-flex items-center rounded-lg bg-card px-3 py-1.5 text-xs font-semibold text-info-foreground shadow-2xs"
          >
            선정 이유 보기
          </span>
        </button>
      </div>
      <CoreHypothesisModal open={open} onClose={handleClose} />
    </>
  );
}
