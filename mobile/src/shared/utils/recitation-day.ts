export const RECITATION_DAYS_MAP: Record<number, string> = {
  1: 'الإثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
  6: 'السبت',
  7: 'الأحد',
};

export function getRecitationDayName(day: number): string {
  return RECITATION_DAYS_MAP[day] || `يوم ${day}`;
}
