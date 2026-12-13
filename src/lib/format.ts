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
 * 0에서 시작하는 공통 막대 척도의 읽기 쉬운 상한·눈금 계산 (PRD §5.1)
 */
export function computeNiceBarAxis(
  values: readonly number[],
  segments = 4,
): { max: number; ticks: number[] } {
  const peak = Math.max(0, ...values);
  if (peak <= 0) {
    return { max: segments, ticks: Array.from({ length: segments + 1 }, (_, i) => i) };
  }

  const rawStep = peak / segments;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const residual = rawStep / magnitude;

  const niceResidual =
    residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 2.5 ? 2.5 : residual <= 5 ? 5 : 10;
  const step = niceResidual * magnitude;
  const max = Math.ceil(peak / step) * step;
  const count = Math.max(1, Math.round(max / step));
  const ticks = Array.from({ length: count + 1 }, (_, idx) => Math.round(idx * step));

  return { max, ticks };
}
