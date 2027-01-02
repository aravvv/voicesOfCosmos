import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PHOTOS, dateWords, stationPhotoSet, newestWords, altitudeKm } from '../stationphotos.js';

const here = fileURLToPath(new URL('..', import.meta.url));

test('every photograph has a day, a credit, a caption and a file in the site', () => {
  assert.ok(PHOTOS.length >= 3);
  for (const photo of PHOTOS) {
    assert.match(photo.id, /^iss\d{3}e\d+$/);
    assert.ok(Number.isFinite(new Date(photo.date).getTime()), `${photo.id} has a real date`);
    assert.equal(photo.dateWords, dateWords(photo.date));
    assert.ok(photo.credit.length > 2, `${photo.id} credits someone`);
    assert.ok(photo.caption.length > 40, `${photo.id} keeps NASA's caption`);
    assert.match(photo.file, /^photos\/[a-z0-9]+\.jpg$/);
    const file = `${here}${photo.file}`;
    assert.ok(existsSync(file), `${photo.file} is in the site`);
    assert.ok(statSync(file).size > 8000, `${photo.file} is a real image`);
    assert.equal(photo.page, `https://images.nasa.gov/details/${photo.id}`);
  }
});

test('the set is newest first, so the newest date is the first one', () => {
  const dates = PHOTOS.map((photo) => new Date(photo.date).getTime());
  const sorted = [...dates].sort((a, b) => b - a);
  assert.deepEqual(dates, sorted);
  assert.equal(newestWords(), PHOTOS[0].dateWords);
});

test('the caption is NASA wording, never ours, and never still carries the credit line', () => {
  for (const photo of PHOTOS) {
    assert.doesNotMatch(photo.caption, /Credit:/i);
    assert.doesNotMatch(photo.caption, /^iss\d/i);
  }
});

test('the photographs are files in the site, not links off it, so a canvas can draw them', () => {
  // The reason is recorded where the next person will read it.
  const source = readFileSync(`${here}stationphotos.js`, 'utf8');
  assert.match(source, /Access-Control-Allow-Origin/);
  for (const photo of PHOTOS) assert.doesNotMatch(photo.file, /^https?:/);
});

test('the set is handed out as it is, without the page being able to edit it', () => {
  assert.equal(stationPhotoSet(), PHOTOS);
});

test('a day is written in words, and a broken date is refused', () => {
  assert.equal(dateWords('2026-09-09T00:00:00Z'), '9 September 2026');
  assert.equal(dateWords('nonsense'), null);
});

test('a photograph carries its own altitude, converted from NASA\'s miles', () => {
  // 263 miles is what NASA published under the Pacific photograph; the page
  // used to say "about 400 km" under it, which is 248 miles and a different
  // number from the caption directly above.
  assert.equal(altitudeKm('the station orbited 263 miles above Earth.'), 423);
  assert.equal(altitudeKm('as it orbited 267 miles above far western Kazakhstan.'), 430);
  assert.equal(altitudeKm('no altitude in this caption'), null);
  assert.equal(altitudeKm(undefined), null);
  // Every photograph in the set carries one, so no line is left without a
  // number it can stand behind.
  for (const photo of PHOTOS) assert.ok(altitudeKm(photo.caption), `${photo.id} has no altitude in its caption`);
});

import { titleAdds } from '../stationphotos.js';

test('a title that is the caption\'s own opening words is not shown twice', () => {
  const same = {
    title: 'The sun illuminating a cloudy Pacific Ocean',
    caption:
      'This view from a window on the SpaceX Dragon highlights the sun illuminating a cloudy Pacific Ocean as the International Space Station orbited 263 miles above Earth.',
  };
  assert.equal(titleAdds(same), false);
  // The last photograph's caption opens with the title word for word.
  const last = PHOTOS[PHOTOS.length - 1];
  assert.equal(titleAdds(last), false);
});

test('a title that says something the caption does not is kept', () => {
  const extra = {
    title: 'Noctilucent clouds pictured above far western Kazakhstan',
    caption:
      'Noctilucent clouds, polar mesospheric clouds illuminated by sunlight just after the Sun has set below the horizon, are pictured from the International Space Station.',
  };
  assert.equal(titleAdds(extra), true);
  // No title at all is not a title worth showing.
  assert.equal(titleAdds({ caption: 'A photograph.' }), false);
});
