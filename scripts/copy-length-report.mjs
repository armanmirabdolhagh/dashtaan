// Ranks Persian UI copy by length, per region (first segment of the key).
// Usage: node scripts/copy-length-report.mjs            → region summary
//        node scripts/copy-length-report.mjs onboarding → that region's keys, longest first
// Measures src/messages.fa.js only; guide/self-check prose in content.fa.js is not keyed.
import { MESSAGES_FA } from '../src/messages.fa.js';

const LONG_WORDS = 25;
const PLURAL_SUFFIX = /\.(zero|one|two|few|many|other)$/;
const countWords = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const keys = Object.keys(MESSAGES_FA).filter((key) => !PLURAL_SUFFIX.test(key));

function printRegion(region) {
  keys.filter((key) => key.split('.')[0] === region)
    .map((key) => [countWords(MESSAGES_FA[key]), key])
    .sort((a, b) => b[0] - a[0])
    .forEach(([words, key]) => console.log(`${words}\t${key}\t${MESSAGES_FA[key]}`));
}

function printSummary() {
  const regions = new Map();
  for (const key of keys) {
    const region = key.split('.')[0];
    const words = countWords(MESSAGES_FA[key]);
    const row = regions.get(region) ?? { keys: 0, words: 0, long: 0 };
    row.keys += 1; row.words += words; if (words >= LONG_WORDS) row.long += 1;
    regions.set(region, row);
  }
  console.log(`region\tkeys\twords\t>=${LONG_WORDS}w`);
  [...regions].sort((a, b) => b[1].words - a[1].words)
    .forEach(([region, r]) => console.log(`${region}\t${r.keys}\t${r.words}\t${r.long}`));
}

const region = process.argv[2];
if (region) printRegion(region); else printSummary();
