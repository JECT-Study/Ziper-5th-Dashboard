'use client';

import { DialogModal } from '@/components/ui/DialogModal';
import { DASHBOARD_RELEASES, RELEASE_HISTORY_NOTICE } from '@/data/releases';

interface ReleaseHistoryModalProps {
  open: boolean;
  onClose: () => void;
}

export function ReleaseHistoryModal({ open, onClose }: ReleaseHistoryModalProps) {
  return (
    <DialogModal
      open={open}
      onClose={onClose}
      title="릴리스 이력"
      description="버전별 변경 사항을 최신순으로 확인할 수 있습니다."
    >
      <div className="space-y-4">
        {DASHBOARD_RELEASES.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-tile px-4 py-6 text-center text-sm text-muted-foreground">
            아직 등록된 릴리스 이력이 없습니다.
          </p>
        ) : (
          <div className="space-y-3">
            {DASHBOARD_RELEASES.map((entry) => (
              <section
                key={`${entry.version}-${entry.releaseMonth}`}
                className="rounded-xl border border-border bg-tile px-4 py-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{entry.version}</span>
                    {entry.isExample ? (
                      <span className="rounded-full border border-input bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        초기 스냅샷
                      </span>
                    ) : null}
                  </div>
                  <span className="tabular-nums text-xs font-medium text-muted-foreground">
                    {entry.releaseMonth}
                  </span>
                </div>
                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-foreground">
                  {entry.changes.map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">{RELEASE_HISTORY_NOTICE}</p>
      </div>
    </DialogModal>
  );
}
