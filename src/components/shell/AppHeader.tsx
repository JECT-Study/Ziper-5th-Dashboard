import type { ReactNode } from 'react';
import Image from 'next/image';
import { ReleaseBadgeTrigger } from '@/components/shell/ReleaseBadgeTrigger';

interface AppHeaderProps {
  freshnessSlot: ReactNode;
}

/**
 * Suspense 바깥의 정적 PPR 셸 헤더.
 * 로고·제목·버전 배지는 정적 HTML에 즉시 프리렌더되고, 집계 시각 배지만 동적 슬롯으로 스트리밍된다.
 */
export function AppHeader({ freshnessSlot }: AppHeaderProps) {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <Image
            src="/app_icon_140.png"
            alt="Ziper 로고"
            width={36}
            height={36}
            className="rounded-lg"
            preload
          />
          <span className="text-base font-semibold tracking-tight text-foreground">
            Ziper 대시보드
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <ReleaseBadgeTrigger />
          {freshnessSlot}
        </div>
      </div>
    </header>
  );
}
