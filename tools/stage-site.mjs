// The folder GitHub Pages publishes.
//
// The page lives in web/ and is edited there, but web/ also holds the checks,
// and a page should not ship its own test file to everyone who visits it. So
// what publishes is a staged copy of web/ with the checks left out. The browser
// check serves this same staged copy, so the thing that was checked and the
// thing that was uploaded are the same bytes.
//
// Run it with a target: `node tools/stage-site.mjs dist`

import { cp, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const SITE = resolve(here, '..', 'web');

/** Names inside web/ that are not part of the published site. */
export const NOT_PUBLISHED = ['test'];

/** Copy web/ to `target`, leaving the checks behind. */
export async function stageSite(target) {
  const out = resolve(target);
  if (out === SITE) throw new Error('the staged copy cannot be web/ itself');
  await rm(out, { recursive: true, force: true });
  await cp(SITE, out, {
    recursive: true,
    filter: (source) => {
      const name = source.slice(SITE.length + 1).split('/')[0];
      return !NOT_PUBLISHED.includes(name);
    },
  });
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const target = process.argv[2];
  if (!target) {
    console.error('usage: node tools/stage-site.mjs <target folder>');
    process.exit(2);
  }
  const out = await stageSite(target);
  for (const name of NOT_PUBLISHED) {
    try {
      await stat(join(out, name));
      console.error(`${name} is still in ${out}`);
      process.exit(1);
    } catch (error) {
      /* left out, which is the point */
    }
  }
  console.log(`staged ${out} from web/, leaving out: ${NOT_PUBLISHED.join(', ')}`);
}
