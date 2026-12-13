'use client';

import type { UnsupportedDomainRow } from '@/lib/analytics/types';
import { formatCount } from '@/lib/format';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { EmptyState } from '@/components/ui/EmptyState';

interface UnsupportedDomainsPanelProps {
  domains: readonly UnsupportedDomainRow[];
}

export function UnsupportedDomainsPanel({ domains }: UnsupportedDomainsPanelProps) {
  const maxSaved = Math.max(1, ...domains.map((d) => d.savedCards));

  return (
    <section className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-6">
      <div className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-semibold text-foreground">다음 자동 추출 지원 후보</h2>
            <InfoTooltip
              label="다음 자동 추출 지원 후보"
              content="입력 방식에 상관없이 미지원 도메인의 모든 저장을 셉니다. 저장자 수는 도메인별로 중복을 뺍니다."
              align="right"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            미지원 쇼핑몰의 전체 저장 건수 기준 상위 10개 도메인입니다.
          </p>
        </div>

        {domains.length === 0 ? (
          <EmptyState message="선택 기간에 저장된 미지원 쇼핑몰 도메인이 없습니다." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="w-12 py-2 pr-2 text-left font-medium">순위</th>
                  <th className="py-2 pr-4 text-left font-medium">정규화 도메인</th>
                  <th className="w-28 py-2 pr-3 text-right font-medium">저장 건수</th>
                  <th className="w-24 py-2 text-right font-medium">고유 저장자</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {domains.map((row) => {
                  const trackPct = Math.round((row.savedCards / maxSaved) * 100);
                  return (
                    <tr key={row.normalizedHost} className="hover:bg-tile/60">
                      <td className="tabular-nums py-2.5 pr-2 font-semibold text-subtle">
                        {String(row.rank).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-3">
                          <span className="min-w-[125px] font-medium text-foreground">
                            {row.normalizedHost}
                          </span>
                          <div className="hidden h-2 flex-1 overflow-hidden rounded-full bg-muted sm:block">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${trackPct}%`,
                                backgroundColor:
                                  row.rank <= 3
                                    ? 'var(--primary)'
                                    : 'var(--ziper-halo-source-manual)',
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="tabular-nums py-2.5 pr-3 text-right font-semibold text-foreground">
                        {formatCount(row.savedCards)}건
                      </td>
                      <td className="tabular-nums py-2.5 text-right text-muted-foreground">
                        {formatCount(row.uniqueSavers)}명
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        자동 추출을 지원하지 않는 쇼핑몰은 도메인으로 묶습니다. 주소 앞의 www.와 m.은 뺍니다.
      </p>
    </section>
  );
}
