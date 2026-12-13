export function formatCount(value: number): string {
  return value.toLocaleString('ko-KR');
}

export function formatPct(value: number | null, digits = 1): string {
  if (value === null || Number.isNaN(value)) return '—';
  return `${value.toFixed(digits)}%`;
}

export function formatDecimal(value: number | null, digits = 1): string {
  if (value === null || Number.isNaN(value)) return '—';
  return value.toFixed(digits);
}

/**
 * 0에서 시작하는 정수 카운트용 공통 막대 척도의 읽기 쉬운 상한·눈금 계산 (PRD §5.1, D3 수정)
 * - 항상 정수 step(>= 1)을 강제해 중복 눈금과 max-라벨 불일치를 원천 차단한다.
 */
export function computeNiceBarAxis(
  values: readonly number[],
  segments = 4,
): { max: number; ticks: number[] } {
  const safeSegments = Math.max(1, Math.floor(segments));
  const peak = Math.max(0, ...values);

  if (peak <= 0) {
    return {
      max: safeSegments,
      ticks: Array.from({ length: safeSegments + 1 }, (_, idx) => idx),
    };
  }

  const rawStep = peak / safeSegments;
  if (rawStep <= 1) {
    const max = Math.max(1, Math.ceil(peak));
    return {
      max,
      ticks: Array.from({ length: max + 1 }, (_, idx) => idx),
    };
  }

  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const residual = rawStep / magnitude;
  const candidates = [1, 2, 2.5, 5, 10];
  let step = Math.ceil(rawStep);

  for (const factor of candidates) {
    const candidate = factor * magnitude;
    if (residual <= factor && Number.isInteger(candidate) && candidate >= 1) {
      step = candidate;
      break;
    }
  }

  if (!Number.isInteger(step) || step < 1) {
    step = Math.max(1, Math.ceil(rawStep));
  }

  const tickCount = Math.max(1, Math.ceil(peak / step));
  const max = tickCount * step;
  const ticks = Array.from({ length: tickCount + 1 }, (_, idx) => idx * step);

  return { max, ticks };
}
