export interface ReleaseEntry {
  version: string;
  releaseMonth: string;
  isExample?: boolean;
  changes: readonly string[];
}

export const DASHBOARD_RELEASES: readonly ReleaseEntry[] = [
  {
    version: 'v0.1.0',
    releaseMonth: '2026.12',
    isExample: true,
    changes: [
      '개요·지속 활용·가설 검증 탭에서 지표를 나눠 볼 수 있습니다.',
      '수치 패널마다 집계 기준을 보여 주는 툴팁을 추가했습니다.',
      '주간 상세 표를 최신순으로 정렬하고 막대 눈금을 추가했습니다.',
    ],
  },
];

export const RELEASE_HISTORY_NOTICE =
  '실제 운영 배포 전 단계이며, 배포 시점마다 최신 릴리스 이력을 이 목록 상단에 등록합니다.';

export function getLatestRelease(): ReleaseEntry | null {
  return DASHBOARD_RELEASES[0] ?? null;
}
