export const normalizeSearch = (value: string) =>
  value
    .trim()
    .normalize('NFD')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا');
