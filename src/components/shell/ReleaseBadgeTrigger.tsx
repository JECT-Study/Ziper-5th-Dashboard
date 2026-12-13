'use client';

import { useCallback, useState } from 'react';
import { getLatestRelease } from '@/data/releases';
import { ReleaseHistoryModal } from '@/components/shell/ReleaseHistoryModal';

/**
 * 모달 열림 상태를 헤더 버튼 단위로 국소화해 모달 개폐 시 본문·차트 재렌더를 막는다.
 */
export function ReleaseBadgeTrigger() {
  const [open, setOpen] = useState(false);
  const latestRelease = getLatestRelease();
  const handleClose = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        aria-label="릴리스 이력 보기"
        onClick={() => setOpen(true)}
        className="tabular-nums inline-flex items-center rounded-full border border-input bg-muted px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {latestRelease ? `${latestRelease.version} · ${latestRelease.releaseMonth}` : 'v0.1.0'}
      </button>
      <ReleaseHistoryModal open={open} onClose={handleClose} />
    </>
  );
}
