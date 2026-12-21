import fs from 'node:fs';
import path from 'node:path';

const translationsPath = path.resolve('src/data/translations.ts');
const languagesPath = path.resolve('src/data/languages.ts');

const transSrc = fs.readFileSync(translationsPath, 'utf8');
const langSrc = fs.readFileSync(languagesPath, 'utf8');

function extractKeys(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  if (start === -1) throw new Error(`Start marker not found: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  if (end === -1) throw new Error(`End marker not found: ${endMarker}`);
  const block = src.slice(start, end);
  return [...block.matchAll(/^\s+([a-zA-Z0-9_]+):/gm)].map((m) => m[1]);
}

const enKeys = extractKeys(transSrc, 'export const EN_STRINGS = {', '} as const;');
const teKeys = extractKeys(transSrc, 'const TELUGU_COMPLETE: TranslationBundle = {', '};');

const enSet = new Set(enKeys);
const teSet = new Set(teKeys);

const missingInTe = enKeys.filter((k) => !teSet.has(k));
const extraInTe = teKeys.filter((k) => !enSet.has(k));

const langCodes = [...langSrc.matchAll(/code:\s*'([^']+)'/g)].map((m) => m[1]);

console.log(`Languages registered: ${langCodes.length} (${langCodes.join(', ')})`);
console.log(`EN_STRINGS keys: ${enKeys.length}`);
console.log(`TELUGU_COMPLETE keys: ${teKeys.length}`);
console.log(`Missing in Telugu: ${missingInTe.length}`);
console.log(`Extra in Telugu: ${extraInTe.length}`);

if (missingInTe.length > 0) {
  console.error('Missing keys in Telugu:', missingInTe);
  process.exit(1);
}
if (extraInTe.length > 0) {
  console.error('Extra keys in Telugu:', extraInTe);
  process.exit(1);
}
if (langCodes.length < 23) {
  console.error(`Expected English + 22 scheduled Indian languages (23 total), found ${langCodes.length}`);
  process.exit(1);
}

console.log('PASS: All 23 languages registered and Telugu (default) has 100% key parity.');
