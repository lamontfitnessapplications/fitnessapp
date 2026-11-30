// Runs after every build (also on Vercel). Fails the build if the finished app contains regex lookbehind
// ("(?<=" or "(?<!"): iPhones older than iOS 16.4 can't load a page that has it, so the WHOLE app would be blank.
// A failed build means Vercel keeps the last good version live.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const bad = [];
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|mjs|html)$/.test(f)) {
      const s = readFileSync(p, 'utf8');
      for (const needle of ['(?<=', '(?<!']) {
        let i = s.indexOf(needle);
        while (i !== -1) { bad.push(`${p}: ${needle} near "${s.slice(Math.max(0, i - 40), i + 40).replace(/\s+/g, ' ')}"`); i = s.indexOf(needle, i + 1); }
      }
    }
  }
};
walk('dist');
if (bad.length) {
  console.error('\nBUILD STOPPED: regex lookbehind would break older iPhones:\n' + bad.join('\n'));
  process.exit(1);
}
console.log('Old-iPhone check: OK (no regex lookbehind in the built app).');
