'use client';

import { DialogModal } from '@/components/ui/DialogModal';

interface CoreHypothesisModalProps {
  open: boolean;
  onClose: () => void;
}

const VALIDATION_SIGNALS = [
  {
    title: '여러 쇼핑몰의 상품을 모으는지',
    description:
      '상품을 2건 이상 저장한 사람 중 서로 다른 쇼핑몰 2곳 이상에서 저장한 비율을 봅니다.',
  },
  {
    title: '저장한 상품을 다시 보는지',
    description:
      '저장하고 일정 기간이 지난 뒤 상세 화면을 다시 연 상품의 비율을 봅니다.',
  },
  {
    title: '쇼핑 행동으로 이어지는지',
    description:
      '원본 쇼핑몰을 열었거나 구매 완료로 표시한 상품의 비율을 봅니다.',
  },
] as const;

export function CoreHypothesisModal({ open, onClose }: CoreHypothesisModalProps) {
  return (
    <DialogModal
      open={open}
      onClose={onClose}
      title="왜 이 가설을 검증하나요?"
      description={
        '관심 상품이 쇼핑몰마다 흩어져 있으면 다시 찾을 때 여러 앱을 오가야 합니다.\n저장 건수만으로는 집어가 쇼핑몰별 찜 목록을 대신하는지 알기 어렵습니다.'
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-info-border bg-info px-4 py-3">
          <p className="text-xs font-semibold text-info-foreground">핵심 검증 가설</p>
          <p className="mt-1 text-sm font-medium text-foreground">
            여러 쇼핑몰에서 눈여겨본 상품을 집어에 모아 두고 다시 보거나 실제로 구매할까요?
          </p>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-foreground">어떤 행동을 확인하나요?</h3>
          <ul className="space-y-2.5">
            {VALIDATION_SIGNALS.map((signal) => (
              <li
                key={signal.title}
                className="rounded-xl border border-border bg-tile px-4 py-3"
              >
                <p className="text-sm font-semibold text-foreground">{signal.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {signal.description}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </DialogModal>
  );
}
