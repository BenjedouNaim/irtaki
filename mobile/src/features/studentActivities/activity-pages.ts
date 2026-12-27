import type { MemorizationPortion } from '@/shared/api/activities.client';

export function estimatedPageLabel(pages: number) {
  if (pages === 0) return '0 صفحة';
  if (pages < 0.05) return 'أقل من 0.1 صفحة';
  return `نحو ${Number(pages.toFixed(1))} صفحة`;
}

export function memorizationRangePageLabel(
  memo: MemorizationPortion,
  endAyah: number,
) {
  const estimate = memo.page_estimates?.[endAyah - memo.from.ayah];
  return estimate === undefined ? undefined : estimatedPageLabel(estimate);
}
