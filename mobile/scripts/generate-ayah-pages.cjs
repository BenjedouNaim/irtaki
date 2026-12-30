// Run with Node 22.18+ after updating the authoritative Tunisian page data.
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const {
  TUNISIAN_PAGES,
} = require('../../backend/src/modules/progress/domain/tunisian-pages.data.ts');
writeFileSync(
  resolve(__dirname, '../src/features/studentActivities/tunisian-pages.json'),
  JSON.stringify(TUNISIAN_PAGES) + '\n',
);
