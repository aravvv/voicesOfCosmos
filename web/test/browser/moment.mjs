// One browser round trip over the real page, not over its functions.
//
// The unit tests import what the page exports. That is why they were all green
// on the morning a shared moment link opened to a blank page: nothing in them
// presses a button, copies a link, or loads a URL. This check does the thing a
// person does - reads the card, presses "Copy a link to this moment", opens the
// link it produced in a browser that has never been to the page - and requires
// what makes the link worth sending: the banner saying it is a kept moment, the
// same reading, and a listen control that actually makes sound. It also fails
// on any page error, on a live camera inside a kept moment, and on a crew list
// that claims to be about now.
//
// The upstream feeds are stubbed, so a quiet NOAA or a rate-limited NASA key
// cannot make this fail, and a page that stops working cannot hide behind one.

import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { NOT_PUBLISHED, stageSite } from '../../../tools/stage-site.mjs';
import { movementWords } from '../../cosmos.js';

const here = dirname(fileURLToPath(import.meta.url));

// --- the reading every stub agrees on ------------------------------------
// Fixed, not "now", so a run at 3am and a run at noon see the same page.

const READING = {
  latitude: 12.418,
  longitude: 77.611,
  altitude: 421.3,
  velocity: 27586,
  visibility: 'daylight',
  timestamp: 1765800000,
};

const TLE = {
  line1: '1 25544U 98067A   26348.90453227  .00007782  00000+0  14493-3 0  9999',
  line2: '2 25544  51.6308 140.5419 0007170 119.4032 240.7674 15.49842334599303',
};

const CREW = {
  number: 10,
  iss_expedition: 75,
  expedition_start_date: '2026-09-27',
  people: [
    { name: 'Stub Commander', agency: 'NASA', position: 'Commander', spacecraft: 'Crew-12', launched: 1760000000, country: 'USA', iss: true },
    { name: 'Stub Flight Engineer', agency: 'ESA', position: 'Flight Engineer', spacecraft: 'Crew-12', launched: 1760000000, country: 'Denmark', iss: true },
  ],
};

// A 1x1 transparent PNG, so an image the page asks for is answered rather than
// aborted: an aborted image logs a console error that would be noise, not a bug.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

// --- a static server for the folder Pages publishes ----------------------

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function startServer(site) {
  const server = createServer(async (request, response) => {
    let path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(site, path);
    if (!file.startsWith(site + sep)) {
      response.writeHead(403).end('outside the site');
      return;
    }
    try {
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch (error) {
      response.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    }
  });
  return new Promise((ready) => server.listen(0, '127.0.0.1', () => ready(server)));
}

// --- the browser on this machine ----------------------------------------

function findChrome() {
  const candidates = [
    process.env.VOC_CHROME,
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  // A Chrome that @puppeteer/browsers downloaded for this job.
  const cache = join(process.env.HOME ?? '', '.cache', 'puppeteer', 'chrome');
  if (existsSync(cache)) {
    for (const version of readdirSync(cache)) {
      for (const inner of ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing']) {
        const path = join(cache, version, inner);
        if (existsSync(path)) return path;
      }
    }
  }
  return null;
}

// --- the stubs ----------------------------------------------------------

function stubRequest(request, seen) {
  const url = request.url();
  const cors = { 'Access-Control-Allow-Origin': '*' };
  const json = (body) =>
    request.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const text = (body) => request.respond({ status: 200, contentType: 'text/plain', headers: cors, body });
  const image = () => request.respond({ status: 200, contentType: 'image/png', headers: cors, body: PIXEL });

  if (url.startsWith('http://127.0.0.1')) return request.continue();

  const host = new URL(url).host;
  seen.add(host);

  // The element set on the station's own feed is JSON; Celestrak's copy of the
  // same two lines is the text the page also has to read.
  if (url.includes('api.wheretheiss.at') && url.includes('/tles')) return json(TLE);
  if (url.includes('api.wheretheiss.at')) return json(READING);
  if (url.includes('celestrak.org')) return text(`ISS (ZARYA)\n${TLE.line1}\n${TLE.line2}\n`);
  if (url.includes('services.swpc.noaa.gov')) {
    return json([{ product_id: 'ALTEF3', issue_datetime: '2026-12-15 00:00:00.000', message: 'stub alert' }]);
  }
  if (url.includes('api.nasa.gov')) return json([]);
  if (url.includes('corquaid.github.io')) return json(CREW);
  if (url.includes('geocoding-api.open-meteo.com')) return json({ results: [] });
  if (url.includes('gibs.earthdata.nasa.gov')) return image();

  // Nothing else should be needed. Answering it as empty rather than letting it
  // out keeps the check offline, and the host is printed so a new dependency on
  // a feed shows up here instead of in production.
  return request.abort();
}

// --- the checks ---------------------------------------------------------

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail });
}

const same = (a, b) => typeof a === 'string' && a.trim() !== '' && a === b;

async function openPage(context) {
  const page = await context.newPage();
  await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 1 });
  const errors = [];
  const seen = new Set();
  page.on('pageerror', (error) => errors.push(String(error?.message ?? error)));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // A blocked third-party request is reported here as a resource failure; it
    // is not the page failing, and every host is printed at the end anyway.
    if (/Failed to load resource|net::ERR_/.test(text)) return;
    errors.push(`console: ${text}`);
  });
  await page.setRequestInterception(true);
  page.on('request', (request) => stubRequest(request, seen));

  // The page's clock, pinned. The stub element set has a fixed epoch, so the
  // passes it produces move as the real calendar moves: on 27 December the same
  // stub that had nothing visible from Bengaluru had a pass in the window, and
  // two checks that depend on that scenario went red without the page changing
  // at all. The clock is set a day after the element set was written down, which
  // is the situation the stub describes.
  await page.evaluateOnNewDocument(() => {
    const FIXED = Date.UTC(2026, 11, 15, 6, 30, 0);
    const Real = Date;
    class PinnedDate extends Real {
      constructor(...args) {
        if (args.length === 0) super(FIXED);
        else super(...args);
      }
      static now() {
        return FIXED;
      }
    }
    window.Date = PinnedDate;
  });

  // The audio the page makes, so "a playable listen control" means sound
  // reached the speakers rather than a button that was merely clickable.
  await page.evaluateOnNewDocument(() => {
    window.__vocAudio = { contexts: [] };
    const Real = window.AudioContext || window.webkitAudioContext;
    if (!Real) return;
    window.AudioContext = class extends Real {
      constructor(...args) {
        super(...args);
        window.__vocAudio.contexts.push(this);
      }
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (target, ...rest) {
      const out = connect.call(this, target, ...rest);
      try {
        if (target instanceof AudioDestinationNode && !this.context.__vocAnalyser) {
          const analyser = this.context.createAnalyser();
          analyser.fftSize = 2048;
          connect.call(this, analyser);
          this.context.__vocAnalyser = analyser;
        }
      } catch (error) {
        /* a node that cannot be tapped is not a failure of the page */
      }
      return out;
    };
  });

  // Downloads, caught instead of written to disk: the page makes its picture and
  // its sound as blobs behind an <a download>, and what a visitor gets is the
  // file, so the check reads the file rather than trusting the button.
  await page.evaluateOnNewDocument(() => {
    window.__downloads = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) {
        window.__downloads.push({ name: this.download, href: this.href });
        return undefined;
      }
      return click.call(this);
    };
  });

  return { page, errors, seen };
}

/** Wait for the next download the page makes, and read its first bytes. */
async function nextDownload(page, timeout = 20000) {
  const started = await page.evaluate(() => (window.__downloads ? window.__downloads.length : 0));
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const made = await page.evaluate(() => (window.__downloads ? window.__downloads.length : 0));
    if (made > started) {
      return page.evaluate(async (index) => {
        const file = window.__downloads[index];
        const response = await fetch(file.href);
        const bytes = new Uint8Array(await response.arrayBuffer());
        return { name: file.name, size: bytes.length, head: Array.from(bytes.slice(0, 12)) };
      }, started);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
}

const tagButton = (page, label, id) =>
  page.evaluate(
    (text, tag) => {
      const button = [...document.querySelectorAll('button')].find((candidate) =>
        new RegExp(text, 'i').test(candidate.textContent || '')
      );
      if (!button) return false;
      button.id = tag;
      return true;
    },
    label,
    id
  );

/** What the page is showing, read from the page itself. */
const readCard = (page) =>
  page.evaluate(() => ({
    kicker: document.querySelector('.card .kicker')?.textContent?.trim() ?? null,
    big: document.querySelector('.card .big')?.textContent?.trim() ?? null,
    facts: [...document.querySelectorAll('.card .facts .fact')].map((row) => ({
      label: row.querySelector('dt')?.textContent?.trim() ?? '',
      value: row.querySelector('dd')?.textContent?.trim() ?? '',
    })),
    errorCard: Boolean(document.querySelector('.card-error')),
    askButton: (() => {
      const ask = document.getElementById('ask');
      if (!ask) return null;
      const box = ask.getBoundingClientRect();
      return { display: getComputedStyle(ask).display, width: Math.round(box.width), height: Math.round(box.height) };
    })(),
    crewBox: (() => {
      const crew = document.getElementById('crew');
      if (!crew) return null;
      const box = crew.getBoundingClientRect();
      return { height: Math.round(box.height) };
    })(),
    passesBox: (() => {
      const block = document.getElementById('passes');
      if (!block) return null;
      const box = block.getBoundingClientRect();
      return { height: Math.round(box.height), display: getComputedStyle(block).display };
    })(),
    legend: document.querySelector('.card .map-legend')?.textContent?.trim() ?? null,
    savedBanner: document.querySelector('.saved-kicker')?.textContent?.trim() ?? null,
    savedLine: document.querySelector('.saved-line')?.textContent?.trim() ?? null,
    liveCamera: Boolean(document.querySelector('#story .live, #story iframe, #story video')),
    crewHidden: document.getElementById('crew')?.hidden ?? null,
    crewRows: document.querySelectorAll('#crew .crew-row').length,
    title: document.title,
  }));

/**
 * Every element the page marks hidden, measured as a box.
 *
 * `hidden` is an attribute, and an attribute is a promise the page makes to a
 * visitor: this is not here. The page's own display rules beat the browser's
 * `[hidden]` rule, so a hidden element can sit on screen taking up room while
 * the attribute says it is gone. That is how a dead "Asking the station..."
 * button stayed under the pass line for days.
 *
 * Gone means no box. A hidden element inside a hidden parent still computes a
 * display of its own - display is not inherited - so asking only about the
 * display would name every element inside a closed panel and teach everyone to
 * ignore the check. What a visitor sees is the box.
 */
const auditHidden = (page) =>
  page.evaluate(() => {
    const offenders = [];
    let marked = 0;
    for (const element of document.querySelectorAll('[hidden]')) {
      marked += 1;
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      if (style.display === 'none') continue;
      if (box.width < 1 && box.height < 1) continue;
      offenders.push({
        element: element.tagName.toLowerCase() + (element.id ? `#${element.id}` : '') +
          (typeof element.className === 'string' && element.className ? `.${element.className.trim().split(/\s+/).join('.')}` : ''),
        display: style.display,
        box: `${Math.round(box.width)}x${Math.round(box.height)}`,
        says: (element.textContent || '').trim().slice(0, 40),
      });
    }
    return { marked, offenders };
  });

/**
 * A sweep that stops seeing things passes silently, which is worse than no
 * sweep: the check would go green over the exact bug it was written for. So
 * before trusting a clean result, plant a dead element - hidden, and still on
 * screen - and require the sweep to name it.
 */
async function sweepStillSees(page) {
  const planted = await page.evaluate(() => {
    const probe = document.createElement('p');
    probe.id = 'voc-hidden-probe';
    probe.hidden = true;
    probe.textContent = 'hidden but here';
    // The page sets `[hidden] { display: none !important }` so that a hidden
    // element cannot come back. A probe that only sets `display: block` would
    // lose to that rule and prove nothing; this one has to beat it, the way a
    // stylesheet regression would.
    probe.style.setProperty('display', 'block', 'important');
    probe.style.cssText += 'position:fixed;left:0;top:0;width:40px;height:12px;';
    document.body.append(probe);
    return true;
  });
  const audit = planted ? await auditHidden(page) : { offenders: [], marked: 0 };
  await page.evaluate(() => document.getElementById('voc-hidden-probe')?.remove());
  const named = audit.offenders.some((o) => o.element.includes('voc-hidden-probe'));
  check('the hidden sweep still catches a hidden element on screen', named, JSON.stringify(audit.offenders.map((o) => o.element)));
  return named;
}

/** Every hidden element, at this width, has to be gone. */
async function checkHidden(page, label) {
  const audit = await auditHidden(page);
  check(
    `every hidden element is gone, ${label}`,
    audit.offenders.length === 0,
    audit.offenders.length
      ? audit.offenders.map((o) => `${o.element} is ${o.display} at ${o.box} saying "${o.says}"`).join('; ')
      : `${audit.marked} hidden elements, none on screen`
  );
  return audit;
}

/** Press listen and report what came out of the speakers. */
async function pressListen(page, id) {
  const tagged = await tagButton(page, '^Play this moment$', id);
  if (!tagged) return { played: false, reason: 'no listen control' };
  await page.click(`#${id}`);
  try {
    await page.waitForSelector('.player', { timeout: 8000 });
  } catch (error) {
    return { played: false, reason: 'the player never appeared' };
  }
  const sound = await page.evaluate(async () => {
    const started = performance.now();
    let peak = 0;
    let running = null;
    while (performance.now() - started < 2500) {
      const context = (window.__vocAudio?.contexts ?? []).find((candidate) => candidate.state === 'running');
      if (context?.__vocAnalyser) {
        running = context;
        const buffer = new Float32Array(context.__vocAnalyser.fftSize);
        context.__vocAnalyser.getFloatTimeDomainData(buffer);
        let sum = 0;
        for (const sample of buffer) sum += sample * sample;
        peak = Math.max(peak, Math.sqrt(sum / buffer.length));
        if (peak > 0.001) break;
      }
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    return {
      state: running?.state ?? (window.__vocAudio?.contexts ?? [])[0]?.state ?? null,
      time: running ? Number(running.currentTime.toFixed(2)) : 0,
      rms: Number(peak.toFixed(4)),
      stateLine: document.querySelector('.player .act-state')?.textContent?.trim() ?? null,
      mapping: document.querySelector('.player .player-line')?.firstChild?.textContent?.trim() ?? null,
    };
  });
  return { played: true, ...sound };
}

// --- the round trip -----------------------------------------------------

async function main() {
  const chrome = findChrome();
  if (!chrome) {
    console.error('No Chrome on this machine. Set VOC_CHROME to one, or install @puppeteer/browsers.');
    process.exit(2);
  }

  // The same staged copy the deploy uploads: web/ minus the checks. The check
  // therefore reads the bytes a visitor would get, not the folder we edit.
  const staged = await stageSite(await mkdtemp(join(tmpdir(), 'voc-site-')));
  for (const name of NOT_PUBLISHED) {
    const present = await stat(join(staged, name)).then(() => true, () => false);
    check(`the copy that publishes leaves ${name}/ behind`, !present, present ? `${name}/ is in the staged copy` : 'left out');
  }
  check('the copy that publishes has a page in it', existsSync(join(staged, 'index.html')), staged);

  const server = await startServer(staged);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--mute-audio',
      '--autoplay-policy=document-user-activation-required',
    ],
  });
  const hosts = new Set();

  try {
    const context = await browser.defaultBrowserContext();
    await context.overridePermissions(base, ['clipboard-read', 'clipboard-write']);

    // 1. The page as a visitor first meets it, with the station answering.
    const live = await openPage(context);
    await live.page.goto(base, { waitUntil: 'networkidle2', timeout: 60000 });
    const liveDrew = await waitForReading(live.page);
    const before = await readCard(live.page);
    check('the page shows a reading', liveDrew && !before.errorCard, before.big ?? live.errors.join(' | '));
    check('and its legend is about now', /right now/i.test(before.legend ?? ''), before.legend);
    check(
      'the tab says what the page answers',
      /where is the space station right now/i.test(before.title ?? ''),
      before.title
    );
    const liveHeadline = await live.page.evaluate(() => document.querySelector('.headline')?.textContent?.replace(/\s+/g, ' ').trim() ?? null);
    check(
      'the live page keeps the present tense',
      /^There is a small house above your head\./.test(liveHeadline ?? '') && /has been moving/i.test(liveHeadline ?? ''),
      liveHeadline
    );

    // The same strip on the live page is the opposite: it counts, and it names
    // the next pass.
    const spineLive = await live.page.evaluate(() => ({
      now: document.querySelector('.spine-now')?.textContent?.trim() ?? null,
      next: document.querySelector('.spine-next')?.textContent?.trim() ?? null,
    }));
    check(
      'the live strip counts, and names the next pass',
      spineLive.now && !/at this moment/i.test(spineLive.now) && spineLive.next,
      `now: ${spineLive.now} | next: ${String(spineLive.next).slice(0, 60)}`
    );
    // Forgetting the diary takes two taps, and the armed state has to stand
    // down on its own: a button left one tap from deleting everything is a trap
    // for a visitor who tapped it by accident.
    const forgetArmed = await live.page.evaluate(async () => {
      const button = document.querySelector('.diary-forget');
      if (!button) return null;
      const before = button.textContent.trim();
      button.click();
      const armed = button.textContent.trim();
      document.querySelector('.headline')?.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
      const after = button.textContent.trim();
      const kept = Object.keys(localStorage).filter((key) => key.includes('diary')).length;
      return { before, armed, after, kept };
    });
    check(
      'forgetting the diary takes two taps, and stands down',
      Boolean(forgetArmed) && forgetArmed.armed !== forgetArmed.before && forgetArmed.after === forgetArmed.before && forgetArmed.kept > 0,
      JSON.stringify(forgetArmed)
    );

    // On the last line of the diary a tap starts it again, so the hint cannot
    // promise a next line: it said "tap for the next line · line 5 of 5" and
    // then quietly went back to line one.
    const endHint = await live.page.evaluate(async () => {
      const card = document.querySelector('.diary-line');
      const hint = () => document.querySelector('.diary-line-hint')?.textContent.trim() ?? '';
      if (!card) return null;
      let taps = 0;
      while (taps < 12 && !/last line/.test(hint())) {
        card.click();
        taps += 1;
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      const atEnd = hint();
      // Put the diary back on its first line for the checks that follow.
      let back = 0;
      while (back < 12 && !/line 1 of|page 1 of/.test(hint())) {
        card.click();
        back += 1;
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      return { atEnd, taps, restored: hint() };
    });
    check(
      'the last line of the diary says it is the last one',
      Boolean(endHint) && /last line/.test(endHint.atEnd) && /start again/.test(endHint.atEnd),
      JSON.stringify(endHint)
    );

    // The strip names a city the visitor never picked. Without the marker the
    // first thing they read is passes over somewhere they have nothing to do
    // with, and nothing on the page says why.
    const defaultCity = await live.page.evaluate(() => {
      const line = document.querySelector('.spine-next')?.textContent?.trim() ?? '';
      const note = document.querySelector('.passes-default');
      return { line, marked: /\(default city\)/.test(line), note: note && !note.hidden ? note.textContent.trim() : '' };
    });
    check(
      'the strip says when the city is not the visitor\'s',
      defaultCity.marked && /starts with/.test(defaultCity.note),
      JSON.stringify(defaultCity)
    );

    // With nothing visible the sentence above names the city, so the line under
    // it would be the third mention on one screen; with a pass it is the only
    // place the city is named.
    const cityLine = await live.page.evaluate(() => {
      const line = document.querySelector('.passes-where:not(.passes-default)');
      const sentence = document.querySelector('.passes-when')?.textContent ?? '';
      const city = document.querySelector('.passes-default')?.textContent?.split(' ')[0] ?? '';
      return { hidden: line ? line.hidden : null, named: city ? sentence.includes(city) : null, city };
    });
    check(
      'the pass block names the city once, in the sentence that needs it',
      cityLine.named === true && cityLine.hidden === true,
      JSON.stringify(cityLine)
    );

    // The list shows three of the visible passes and says how many more there
    // are; the working-out counts all of them. On one screen, the three numbers
    // have to add up.
    // The block works the passes out after the page is up, so wait for the
    // sentence that carries the count rather than reading an empty block.
    await live.page
      .waitForFunction(() => /of them visible/.test(document.querySelector('.passes-basis-body')?.textContent ?? ''), {
        timeout: 30000,
      })
      .catch(() => {});
    const counts = await live.page.evaluate(() => {
      const basis = document.querySelector('.passes-basis-body')?.textContent ?? '';
      // The block says "none of them visible" when there are none, and the
      // number otherwise; both have to parse.
      const visible = /none of them visible/.test(basis)
        ? 0
        : Number(/(\d+) of them visible/.exec(basis)?.[1] ?? NaN);
      const rows = document.querySelectorAll('.passes-next-row').length;
      const moreText = document.querySelector('.passes-next-more')?.textContent ?? '';
      const more = Number(/(\d+) more/.exec(moreText)?.[1] ?? 0);
      return { visible, rows, more, moreText };
    });
    check(
      'the passes listed and the passes counted add up',
      Number.isFinite(counts.visible) &&
        (counts.visible === 0
          ? counts.rows === 0 && counts.more === 0
          : counts.more
            ? counts.rows + counts.more + 1 === counts.visible
            : counts.rows + 1 === counts.visible),
      JSON.stringify(counts)
    );


    // The derived figures and NASA's own are two groups, each under its own
    // label. A tag inside one running list read as a heading over whatever
    // came next, and what came next was sometimes NASA's figures.
    const factGroups = await live.page.evaluate(() =>
      [...document.querySelectorAll('.facts-group')].map((group) => ({
        group: group.dataset.group ?? null,
        label: group.querySelector('.facts-source')?.textContent?.trim() ?? '',
        sources: [...group.querySelectorAll('.facts-row')].map((row) => row.dataset.source),
      }))
    );
    check(
      'each group of facts holds only facts of its own kind',
      factGroups.length === 2 &&
        factGroups[0].group === 'reading' &&
        factGroups[0].sources.length > 0 &&
        factGroups[0].sources.every((source) => source === 'reading') &&
        factGroups[1].group === 'nasa' &&
        factGroups[1].sources.length > 0 &&
        factGroups[1].sources.every((source) => source === 'nasa') &&
        /reading/i.test(factGroups[0].label) &&
        /nasa/i.test(factGroups[1].label),
      JSON.stringify(factGroups)
    );

    // The strip is a picture of the lap. Its label was set on a plain div,
    // where nothing exposes it, and the section around it carried a fixed
    // label, so a screen reader got "One orbit of the station" and never the
    // part that changes.
    const stripLabel = await live.page.evaluate(() => {
      const strip = document.querySelector('.spine-strip');
      return {
        role: strip?.getAttribute('role') ?? null,
        label: strip?.getAttribute('aria-label') ?? '',
        now: document.querySelector('.spine-now')?.textContent?.trim() ?? '',
      };
    });
    check(
      'the orbit strip describes itself in the words on the page',
      stripLabel.role === 'img' && /minutes/.test(stripLabel.label) && stripLabel.label.includes(stripLabel.now),
      JSON.stringify(stripLabel)
    );

    // The line under the orbit says when, never only that something ends:
    // "until the lap ends" left a visitor with no idea when that was.
    check(
      'the strip says when the lap ends, not just that it does',
      /(in \d+ min|in \d+ h( \d+ min)?|in a minute|now)$/.test(String(spineLive.now ?? '')),
      spineLive.now
    );

    // The strip is a strip: two short lines under the orbit. It used to carry
    // the whole explanation for a week with no visible pass, which the pass
    // block below also carried, so the page said the same sentence twice.
    check(
      'the strip line stays a strip line',
      String(spineLive.next ?? '').length <= 90 && !/Earth’s shadow/.test(String(spineLive.next ?? '')),
      `${String(spineLive.next ?? '').length} characters: ${spineLive.next}`
    );

    // The ask button is for the first reading. Once the card is there it has to
    // be gone: it stayed on the page saying "Asking the station..." for days,
    // because a display set in the stylesheet beat the browser's [hidden] rule.
    check(
      'the ask button is gone once the reading is there',
      before.askButton && before.askButton.display === 'none' && before.askButton.height === 0,
      JSON.stringify(before.askButton)
    );

    // A thumb is a button. It carried role="listitem" so the strip could be a
    // list, and that took the button role away from it: a screen reader said
    // "list item" and never said the thing could be pressed.
    const stripRoles = await live.page.evaluate(() => {
      const strip = document.querySelector('.library-strip');
      if (!strip) return null;
      const thumbs = [...strip.querySelectorAll('.library-thumb')];
      return {
        tag: strip.tagName,
        items: [...strip.children].every((child) => child.tagName === 'LI'),
        thumbs: thumbs.length,
        roles: thumbs.map((thumb) => thumb.getAttribute('role')),
        labelled: thumbs.every((thumb) => (thumb.getAttribute('aria-label') || '').length > 8),
      };
    });
    check(
      'the strip is a list of buttons, not a list of list items',
      Boolean(stripRoles) && stripRoles.tag === 'UL' && stripRoles.items && stripRoles.thumbs === 5 &&
        stripRoles.roles.every((role) => role === null) && stripRoles.labelled,
      JSON.stringify(stripRoles)
    );

    // The frame changes silently for anyone who is not looking at it: the
    // title, the caption and the picture all swap. One line says which
    // photograph is in the frame now, and it is the only thing that is read out.
    const spoken = await live.page.evaluate(() => {
      const line = document.querySelector('.library .sr-only');
      if (!line) return null;
      const box = line.getBoundingClientRect();
      return {
        live: line.getAttribute('aria-live'),
        text: line.textContent,
        hidden: Math.round(box.width) <= 1 && Math.round(box.height) <= 1,
      };
    });
    check(
      'the photograph in the frame is announced, not just shown',
      Boolean(spoken) && spoken.live === 'polite' && /^Photograph 1 of 5/.test(spoken.text) && spoken.hidden,
      JSON.stringify(spoken)
    );

    // Tapping a thumbnail emptied the frame until the new file arrived, which
    // on a phone is the better part of a second of nothing where a photograph
    // was. The frame has to hold a picture at every moment.
    const swap = await live.page.evaluate(async () => {
      const image = document.querySelector('.library-image');
      const thumbs = [...document.querySelectorAll('.library-thumb')];
      if (!image || thumbs.length < 3) return null;
      // The frame is lazy, so it has to be looked at before it holds anything.
      image.scrollIntoView({ block: 'center' });
      if (!image.naturalWidth) {
        await new Promise((resolve) => {
          image.addEventListener('load', resolve, { once: true });
          setTimeout(resolve, 8000);
        });
      }
      const before = image.naturalWidth;
      thumbs[2].click();
      return { before, immediately: image.naturalWidth, src: image.currentSrc.split('/').pop() };
    });
    check(
      'the frame keeps a photograph while the next one loads',
      Boolean(swap) && swap.before > 0 && swap.immediately > 0,
      JSON.stringify(swap)
    );

    // Nothing visible in the ten-day window is half an answer. The block looks
    // past it and names the first pass that can actually be seen.
    const furtherPass = await live.page
      .waitForFunction(
        () => {
          const node = document.querySelector('.passes-further');
          const text = node && !node.hidden ? node.textContent.trim() : '';
          return text && !/Looking further ahead/.test(text) ? text : false;
        },
        { timeout: 20000 }
      )
      .then((handle) => handle.jsonValue())
      .catch(() => null);
    check(
      'the pass block answers past a window with nothing visible in it',
      Boolean(furtherPass) &&
        /first one you could see/i.test(furtherPass) &&
        /\d/.test(furtherPass) &&
        // A date weeks out is tentative, and the page says so, with the day the
        // orbit it came from was written down.
        /tentative/i.test(furtherPass) &&
        /written down on \d+ \w+ \d{4}/.test(furtherPass),
      String(furtherPass).slice(0, 140)
    );

    // The note under "How this is worked out" says which day the orbit was
    // written down, not how long ago the page happened to load, and says that a
    // reboost is the bigger reason a date weeks out moves.
    const basis = await live.page.evaluate(() => document.querySelector('.passes-basis-body')?.textContent ?? '');
    check(
      'the note names the day the orbit was written down',
      /written down on \d+ \w+ \d{4}/.test(basis) && /reboosted/i.test(basis),
      basis.replace(/\s+/g, ' ').slice(0, 160)
    );

    // "Read at ... · 6 s ago" broke after the number, leaving "s ago" on a
    // line of its own: two halves of one fact. The age is one piece now, and
    // the dot travels with it.
    const ageLine = await live.page.evaluate(() => {
      const stamp = document.querySelector('.stamp');
      const age = document.querySelector('.stamp-age');
      if (!stamp || !age) return null;
      const before = age.textContent;
      const measure = (text) => {
        age.textContent = text;
        const lines = age.getClientRects().length;
        return lines;
      };
      // The longest age the card can show, at the width it is read at.
      const worst = measure('59 min ago');
      measure(before);
      return { worst, glued: stamp.textContent.includes('\u00a0·\u00a0'), text: stamp.textContent.trim() };
    });
    check(
      'the age stays in one piece, and the dot goes with it',
      ageLine && ageLine.worst === 1 && ageLine.glued,
      JSON.stringify(ageLine)
    );

    // Before the sweep is trusted at any width, it has to prove it can still
    // see a dead element. Then the real page gets swept.
    await sweepStillSees(live.page);
    await checkHidden(live.page, 'live page, phone');
    await live.page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    await checkHidden(live.page, 'live page, wide');
    await live.page.setViewport({ width: 430, height: 932, deviceScaleFactor: 1 });
    await new Promise((resolve) => setTimeout(resolve, 300));

    // A panel that opens and shuts is where a hidden element is most likely to
    // be left behind: measure it after the round trip, not only at rest.
    const churned = await tagButton(live.page, 'See who', 'voc-crew');
    if (churned) {
      await live.page.click('#voc-crew');
      await new Promise((resolve) => setTimeout(resolve, 800));
      await live.page.click('#voc-crew');
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    await checkHidden(live.page, 'live page, after the crew list opens and shuts');

    // 2. The control a person presses, pressed for real.
    const shared = await tagButton(live.page, 'Copy a link to this moment', 'voc-share');
    check('the share control is on the card', shared, 'Copy a link to this moment');
    let link = '';
    let from = 'nothing';
    if (shared) {
      await live.page.bringToFront();
      await live.page.click('#voc-share');
      await new Promise((resolve) => setTimeout(resolve, 400));
      const copied = await live.page.evaluate(async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (text) return { text, from: 'the clipboard' };
        } catch (error) {
          // No clipboard permission in this browser: read what the page offers
          // instead, which is the same link.
        }
        const field = document.querySelector('.card-actions .copy-field');
        if (field) {
          // Tapping the field is what selects the whole link; do what a thumb
          // does and then read the selection back.
          field.focus();
          field.click();
          const selected =
            typeof field.selectionStart === 'number' &&
            field.selectionStart === 0 &&
            field.selectionEnd === field.value.length;
          return { text: field.value, from: 'the field the page offers', selected };
        }
        return {
          text: document.querySelector('.card-actions .track-status')?.textContent?.trim() ?? '',
          from: 'the page',
        };
      });
      link = copied.text;
      from = copied.from;
      if (copied.from === 'the field the page offers') {
        check(
          'when the browser will not copy, the link is in a field that selects itself',
          copied.selected === true && /^http:\/\/127\.0\.0\.1:\d+\/#moment=\d/.test(copied.text),
          `selected=${copied.selected} value=${String(copied.text).slice(0, 60)}`
        );
        const why = await live.page.evaluate(
          () => document.querySelector('.card-actions .track-status')?.textContent?.trim() ?? ''
        );
        check('and the page says why it is there', /would not let the page copy/i.test(why), why.slice(0, 90));
      }
    }
    check(
      'pressing it hands out a link to this moment',
      /^http:\/\/127\.0\.0\.1:\d+\/#moment=\d/.test(link),
      `${link.slice(0, 120) || 'no link'} (from ${from})`
    );

    // The piece this reading makes, to compare with the piece the link makes.
    const liveListen = await pressListen(live.page, 'voc-listen-live');
    check('the live page plays the reading', liveListen.played && liveListen.rms > 0.001, JSON.stringify(liveListen));

    // 3. A browser that has never been to the page, opening the link.
    if (!/^http:\/\/127\.0\.0\.1:\d+\/#moment=\d/.test(link)) {
      // Without a link there is nothing to open, and the checks below would be
      // reading a page that was never asked for. Said once, plainly.
      check('the link opens the page', false, 'the page never handed out a link');
      return finish(hosts);
    }
    const stranger = await (browser.createBrowserContext
      ? browser.createBrowserContext()
      : browser.createIncognitoBrowserContext());
    const saved = await openPage(stranger);
    // A visitor with a diary of their own, on another day. A kept moment must
    // show the page this reading writes, not their page, and must not write
    // itself into their diary either.
    const seeded = 'This seeded page belongs to the visitor and is not the moment.';
    await saved.page.evaluateOnNewDocument((entry) => {
      try {
        localStorage.setItem(
          'voc.diary',
          JSON.stringify([{ day: '2026-12-01', date: 'December 1, 2026', title: 'Seeded', entry }])
        );
      } catch (error) {
        /* a browser with storage off: the check below still reads what is shown */
      }
    }, seeded);
    await saved.page.goto(link, { waitUntil: 'networkidle2', timeout: 60000 });
    const savedDrew = await waitForReading(saved.page);
    const after = await readCard(saved.page);
    check('the link opens the page', savedDrew, savedDrew ? 'a card with a reading' : saved.errors.join(' | ') || 'no card appeared');

    check('a kept moment says so', /moment someone kept/i.test(after.savedBanner ?? ''), after.savedBanner);
    check('and its tab says which moment', /, kept · voices of cosmos$/i.test(after.title ?? ''), after.title);
    check(
      'the banner says nothing here is live',
      /nothing here is live/i.test(after.savedLine ?? ''),
      after.savedLine
    );
    // A shared link is opened on a phone, and the banner has to be the first
    // thing on it: the reading column comes after the diary and the players.
    const whereBanner = await saved.page.evaluate(() => {
      const top = document.querySelector('.kept-slot .saved-kicker');
      const headline = document.querySelector('.headline');
      const inStory = document.querySelector('.story > .saved');
      const box = (node) => (node ? Math.round(node.getBoundingClientRect().top + window.scrollY) : null);
      const shown = (node) => {
        if (!node) return false;
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.height > 0;
      };
      return {
        slotShown: shown(document.querySelector('.kept-slot')),
        slotTop: box(top),
        headlineTop: box(headline),
        storyShown: shown(inStory),
        viewportHeight: window.innerHeight,
      };
    });
    const headline = await saved.page.evaluate(() => document.querySelector('.headline')?.textContent?.replace(/\s+/g, ' ').trim() ?? null);
    // The part of the day is the moment's own hour, worked out by the same
    // function the page uses: a reading taken at half past five in the evening
    // cannot say the station had been moving all night.
    const expected = movementWords(new Date(READING.timestamp * 1000), { past: true });
    check(
      'the headline is about then, in the same voice',
      /^There was a small house above your head\./.test(headline ?? '') &&
        (headline ?? '').endsWith(expected) &&
        !/There is /.test(headline ?? ''),
      `${headline} (expected to end "${expected}")`
    );

    const order = await saved.page.evaluate(() => {
      const top = (sel) => {
        const node = document.querySelector(sel);
        return node ? Math.round(node.getBoundingClientRect().top + window.scrollY) : null;
      };
      return { listen: top('.listen-start'), diary: top('.diary-head') };
    });
    // The reading is what was sent, so on a phone it comes before the players.
    const readingFirst = await saved.page.evaluate(() => {
      const top = (sel) => {
        const node = document.querySelector(sel);
        return node ? Math.round(node.getBoundingClientRect().top + window.scrollY) : null;
      };
      return {
        card: top('.card'),
        listen: top('.listen-start'),
        storyParent: document.querySelector('#story')?.parentElement?.className ?? null,
      };
    });
    check(
      'the reading comes before the players in a kept moment',
      readingFirst.card !== null && readingFirst.listen !== null && readingFirst.card < readingFirst.listen,
      JSON.stringify(readingFirst)
    );

    check(
      'the sound is above the diary in a kept moment',
      order.listen !== null && order.diary !== null && order.listen < order.diary,
      JSON.stringify(order)
    );

    check(
      'the banner is the first thing a phone shows',
      whereBanner.slotShown && whereBanner.slotTop !== null && whereBanner.slotTop < whereBanner.headlineTop && whereBanner.slotTop < whereBanner.viewportHeight,
      JSON.stringify(whereBanner)
    );
    check('and the reading column does not say it twice', whereBanner.storyShown === false, String(whereBanner.storyShown));
    // The picture a shared link offers: press the real button and read the file.
    const pictureButton = await tagButton(saved.page, '^Save it as a picture$', 'voc-picture');
    let picture = null;
    if (pictureButton) {
      const waiting = nextDownload(saved.page);
      await saved.page.click('#voc-picture');
      picture = await waiting;
    }
    check(
      'and the file is named after the moment, not after today',
      picture !== null && /2025-12-15/.test(picture.name),
      picture?.name
    );
    check(
      'the kept moment draws its picture',
      picture !== null && picture.size > 20000 && picture.head.slice(0, 4).join(',') === '137,80,78,71',
      picture ? `${picture.name} ${picture.size} bytes` : 'no download'
    );

    check(
      'and only one button offers the way back to now',
      after.askButton?.display === 'none' && after.askButton?.height === 0,
      JSON.stringify(after.askButton)
    );

    const whereItLives = await saved.page.evaluate(() => document.querySelector('.saved-where')?.textContent?.trim() ?? null);
    check(
      'and the banner says the moment lives in the link',
      /only copy/i.test(whereItLives ?? ''),
      whereItLives
    );

    check(
      'and the time it gives is the reader own clock',
      /your time/i.test(after.savedLine ?? '') && !/\b0\d:\d\d/.test(after.savedLine ?? ''),
      after.savedLine
    );
    check('it is the same reading, in the same place', same(after.big, before.big), `${before.big} -> ${after.big}`);
    check('the card still carries its numbers', after.facts.length >= 3 && after.facts.every((fact) => fact.value), JSON.stringify(after.facts));
    check('the kept card is not the error card', !after.errorCard, 'card-error present: ' + after.errorCard);
    // A counter belongs to a page watching something live. Measured twice, four
    // seconds apart: the kept stamp must read the same both times.
    const stampFirst = await saved.page.evaluate(() => document.querySelector('.card .stamp')?.textContent?.trim() ?? null);
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const stampSecond = await saved.page.evaluate(() => document.querySelector('.card .stamp')?.textContent?.trim() ?? null);
    const foot = await saved.page.evaluate(() => document.querySelector('.foot')?.textContent?.replace(/\s+/g, ' ').trim() ?? null);
    check(
      'the footer does not call the numbers live on a kept page',
      foot !== null && !/live numbers/i.test(foot) && /come from/i.test(foot),
      String(foot).slice(0, 80)
    );

    check(
      'the kept stamp does not tick',
      stampFirst !== null && stampFirst === stampSecond && !/ago\b/.test(stampFirst),
      `${stampFirst} -> ${stampSecond}`
    );
    check(
      'the map legend says the star is where the sun was, not where it is',
      /at this moment/i.test(after.legend ?? '') && !/right now/i.test(after.legend ?? ''),
      after.legend
    );
    check('no live camera inside a kept moment', !after.liveCamera, 'a .live figure or a video/iframe in the story');
    check('no crew list claiming to be about now', after.crewHidden === true && after.crewRows === 0, `hidden=${after.crewHidden} rows=${after.crewRows}`);
    check('and no empty gap where the crew was', after.crewBox?.height === 0, JSON.stringify(after.crewBox));
    check(
      'and no pass finder counting down to tonight',
      after.passesBox?.height === 0 && after.passesBox?.display === 'none',
      JSON.stringify(after.passesBox)
    );

    // Back to a phone after the laptop: the reading has to come up again, which
    // is what the placeholder and the width listener are for.
    const backOnPhone = await saved.page.evaluate(() => {
      const top = (sel) => {
        const node = document.querySelector(sel);
        return node ? Math.round(node.getBoundingClientRect().top + window.scrollY) : null;
      };
      return {
        card: top('.card'),
        listen: top('.listen-start'),
        storyParent: document.querySelector('#story')?.parentElement?.className ?? null,
        width: window.innerWidth,
      };
    });
    check(
      'and back on a phone the reading comes up again',
      backOnPhone.storyParent === 'stage-words' && backOnPhone.card < backOnPhone.listen,
      JSON.stringify(backOnPhone)
    );

    await checkHidden(saved.page, 'kept moment, phone');
    await saved.page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    await checkHidden(saved.page, 'kept moment, wide');
    const wideBanner = await saved.page.evaluate(() => {
      const shown = (node) => {
        if (!node) return false;
        const style = getComputedStyle(node);
        return style.display !== 'none' && node.getBoundingClientRect().height > 0;
      };
      return {
        slot: shown(document.querySelector('.kept-slot')),
        story: shown(document.querySelector('.story > .saved')),
      };
    });
    const wideStory = await saved.page.evaluate(() => document.querySelector('#story')?.parentElement?.className ?? null);
    check('and on a laptop the reading is back in its own column', wideStory === 'stage', String(wideStory));
    check(
      'on a laptop the banner is the top of the reading column, once',
      wideBanner.slot === false && wideBanner.story === true,
      JSON.stringify(wideBanner)
    );
    await saved.page.setViewport({ width: 430, height: 932, deviceScaleFactor: 1 });
    await new Promise((resolve) => setTimeout(resolve, 300));

    // 4. The listen control on the kept page makes sound, and the same piece.
    const savedListen = await pressListen(saved.page, 'voc-listen-saved');
    check('the kept moment has a playable listen control', savedListen.played, JSON.stringify(savedListen));
    const announced = await saved.page.evaluate(() => {
      const state = document.querySelector('.player .act-state');
      return state ? { live: state.getAttribute('aria-live'), text: state.textContent.trim() } : null;
    });
    check(
      'and the player says out loud that it is playing',
      announced?.live === 'polite' && /playing/i.test(announced?.text ?? ''),
      JSON.stringify(announced)
    );

    check(
      'pressing it makes sound',
      savedListen.state === 'running' && savedListen.time > 0.2 && savedListen.rms > 0.001,
      JSON.stringify(savedListen)
    );
    check(
      'and it is the same piece the link was cut from',
      same(savedListen.mapping, liveListen.mapping),
      `${liveListen.mapping} -> ${savedListen.mapping}`
    );

    // A link that was cut before it carried a whole moment: the page has to say
    // so, because the alternative is a live card labelled "Right now" that the
    // person who opened it believes is the moment they were sent.
    const cut = await openPage(context);
    await cut.page.goto(`${base}#moment=12.418,77.611`, { waitUntil: 'networkidle2', timeout: 60000 });
    const cutDrew = await waitForReading(cut.page);
    const cutRead = await cut.page.evaluate(() => ({
      notice: document.querySelector('.cut-link')?.textContent?.trim() ?? null,
      kicker: document.querySelector('.card .kicker')?.textContent?.trim() ?? null,
      visible: (() => {
        const note = document.querySelector('.cut-link');
        if (!note) return null;
        const box = note.getBoundingClientRect();
        return { display: getComputedStyle(note).display, height: Math.round(box.height) };
      })(),
    }));
    check('a link that was cut short says so', cutDrew && /cut short/.test(cutRead.notice ?? ''), cutRead.notice ?? 'no notice');
    check(
      'and it says so where a person can see it',
      cutRead.visible?.display !== 'none' && cutRead.visible?.height > 0 && cutRead.kicker === 'Right now',
      JSON.stringify(cutRead.visible) + ' kicker: ' + cutRead.kicker
    );
    check('a cut link opens without a page error', cut.errors.length === 0, cut.errors.join(' | '));

    // A link that names a place. A pass is only visible from somewhere, so the
    // place travels in the link, and everything that names it has to agree:
    // the block, the strip above it, and the address bar the visitor keeps.
    const linked = await openPage(context);
    await linked.page.goto(`${base}#where=Delhi%2C%20IN@28.614,77.209,216`, { waitUntil: 'networkidle2', timeout: 60000 });
    await waitForReading(linked.page);
    await linked.page
      .waitForFunction(
        () => !/Working out the next pass/.test(document.querySelector('.passes-when')?.textContent ?? ''),
        { timeout: 30000 }
      )
      .catch(() => {});
    const place = await linked.page.evaluate(() => ({
      where: document.querySelector('.passes-where:not(.passes-default)')?.textContent?.trim() ?? null,
      note: document.querySelector('.passes-default')?.hidden ? null : document.querySelector('.passes-default')?.textContent?.trim(),
      spine: document.querySelector('.spine-next')?.textContent?.trim() ?? '',
      forget: (() => {
        const button = document.querySelector('.passes-forget');
        return button ? !button.hidden : null;
      })(),
      hash: location.hash,
    }));
    check('a link that names a place works out the passes for that place', /Delhi/.test(place.where ?? ''), JSON.stringify(place.where));
    check(
      'and the block says the place came from the link, not from this browser',
      /came from the link/.test(place.note ?? '') && /saved in this browser/.test(place.note ?? ''),
      String(place.note)
    );
    check(
      'and the strip names the same place rather than the default city',
      /Delhi/.test(place.spine) && !/\(default city\)/.test(place.spine),
      place.spine
    );
    check('and there is nothing to forget, because nothing was stored', place.forget === false, String(place.forget));
    check('the address bar keeps the place after the page takes a fresh reading', /^#where=/.test(place.hash), place.hash);
    await checkHidden(linked.page, 'a page opened from a city link');

    // The block has to hand the same kind of link back, or the advice to come
    // back nearer the day has nothing behind it.
    const placeLink = await linked.page.evaluate(async () => {
      const button = [...document.querySelectorAll('.passes-links button')].find((b) => /Copy a link to this place/.test(b.textContent));
      if (!button) return { pressed: false, text: '', from: 'no such button' };
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      try {
        const text = await navigator.clipboard.readText();
        if (text) return { pressed: true, text, from: 'the clipboard' };
      } catch (error) {
        // No clipboard permission: read the field the page offers instead.
      }
      const field = document.querySelector('.passes-link-note .copy-field');
      if (field) {
        field.focus();
        field.click();
        return { pressed: true, text: field.value, from: 'the field the page offers' };
      }
      return { pressed: true, text: '', from: 'nothing' };
    });
    check(
      'the block hands back a link that comes to this place',
      /^http:\/\/127\.0\.0\.1:\d+\/#where=Delhi/.test(placeLink.text ?? ''),
      `${String(placeLink.text).slice(0, 120)} (from ${placeLink.from})`
    );


    // Which way to look first: the highest point alone does not tell a reader
    // standing outside where the pass comes up.
    const skyPath = await linked.page.evaluate(() => {
      const line = document.querySelector('.passes-path');
      return { hidden: line ? line.hidden : null, text: line ? line.textContent.trim() : null };
    });
    check(
      'the block says which way the pass comes up and goes down',
      skyPath.hidden === false &&
        /It comes up in the .+ and goes down in the .+/i.test(skyPath.text ?? '') &&
        /About .+ of it is above 30°\./.test(skyPath.text ?? ''),
      JSON.stringify(skyPath)
    );


    // The shape of the pass, not only its two ends: the drawing has to come
    // from the samples, so it has to have more than the two ends in it.
    const sky = await linked.page.evaluate(() => {
      const chart = document.querySelector('.passes-sky');
      const track = chart?.querySelector('.sky-track');
      return {
        drawn: Boolean(chart),
        label: chart?.getAttribute('aria-label') ?? null,
        points: track ? track.getAttribute('points').trim().split(/\s+/).length : 0,
        note: document.querySelector('.passes-sky-note')?.hidden === false,
        // The way it travels, drawn at the end it sets at.
        arrow: chart?.querySelector('.sky-arrow')?.getAttribute('transform') ?? null,
        // The thirty-degree ring, at the radius the projection gives it.
        thirty: (() => {
          const ring = chart?.querySelector('.sky-thirty');
          const rim = chart?.querySelector('.sky-rim');
          if (!ring || !rim) return null;
          return {
            ratio: Number(ring.getAttribute('r')) / Number(rim.getAttribute('r')),
          };
        })(),
      };
    });
    check(
      'the block draws the pass across the sky, from the samples it found',
      sky.drawn && sky.points >= 3 && sky.note,
      JSON.stringify(sky)
    );
    check(
      'the chart draws the thirty-degree line at the right radius',
      sky.thirty !== null && Math.abs(sky.thirty.ratio - Math.cos(Math.PI / 6)) < 0.01,
      JSON.stringify(sky.thirty)
    );
    check(
      'and the chart shows which way the pass travels',
      /translate\([\d.]+ [\d.]+\) rotate\(-?\d+\)/.test(sky.arrow ?? ''),
      String(sky.arrow)
    );
    check(
      'and the drawing says in words what it shows, for a reader who cannot see it',
      ['The sky looking up over ', 'comes up in the ', 'reaches ', ' and goes down in the '].every((part) =>
        (sky.label ?? '').includes(part)
      ),
      String(sky.label)
    );    // A place that came from the device is where the person is standing, and a
    // link is public. The control has to say what it will carry before it is
    // pressed, and neither the clipboard nor the field the page offers when a
    // browser will not copy may hold the device's coordinates. Synthetic
    // coordinates a few kilometres from the middle of Bengaluru, so the nearest
    // city is a different pair of numbers from the fix.
    const FIX = { latitude: 12.95, longitude: 77.62 };
    await context.overridePermissions(base, ['geolocation', 'clipboard-read', 'clipboard-write']);
    const here = await openPage(context);
    await here.page.setGeolocation({ ...FIX, accuracy: 20 });
    await here.page.goto(base, { waitUntil: 'networkidle2', timeout: 60000 });
    await waitForReading(here.page);
    await here.page.evaluate(() =>
      [...document.querySelectorAll('.passes-links button')].find((b) => /Change city/.test(b.textContent))?.click()
    );
    await new Promise((resolve) => setTimeout(resolve, 400));
    await here.page.evaluate(() =>
      [...document.querySelectorAll('.city-form button')].find((b) => /Use my location/.test(b.textContent))?.click()
    );
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const deviceLabel = await here.page.evaluate(
      () => document.querySelector('.passes-links button:last-child')?.textContent?.trim() ?? null
    );
    check(
      'a link from the device names the nearest city before it is pressed',
      /nearest city/.test(deviceLabel ?? ''),
      String(deviceLabel)
    );

    const deviceNote = await here.page.evaluate(() => {
      const note = document.querySelector('.passes-default');
      return { hidden: note ? note.hidden : null, text: note ? note.textContent.trim() : '' };
    });
    check(
      'and the block does not call the device place the city the page starts with',
      deviceNote.hidden === true,
      JSON.stringify(deviceNote)
    );

    const stripFollows = await here.page.evaluate(() => ({
      spine: document.querySelector('.spine-next')?.textContent?.trim() ?? '',
      where: document.querySelector('.passes-where:not(.passes-default)')?.textContent?.trim() ?? '',
    }));
    check(
      'the strip follows the device place instead of staying on the default city',
      /your location/.test(stripFollows.spine) && !/\(default city\)/.test(stripFollows.spine),
      JSON.stringify(stripFollows)
    );

    const pressCopy = () =>
      here.page.evaluate(async () => {
        document.querySelector('.passes-links button:last-child')?.click();
        await new Promise((resolve) => setTimeout(resolve, 400));
        try {
          const text = await navigator.clipboard.readText();
          if (text) return { text, from: 'the clipboard', field: null };
        } catch (error) {
          // No clipboard permission: read the field the page offers instead.
        }
        const field = document.querySelector('.passes-link-note .copy-field');
        if (field) {
          field.focus();
          field.click();
          return { text: field.value, from: 'the field the page offers', field: field.value };
        }
        return { text: '', from: 'nothing', field: null };
      });

    const deviceLink = await pressCopy();
    const fixIn = (text) => /12\.950|77\.620/.test(String(text ?? ''));
    check(
      'the link from the device carries the city, not the coordinates',
      /#where=Bengaluru@/.test(deviceLink.text ?? '') && !fixIn(deviceLink.text),
      `${String(deviceLink.text).slice(0, 120)} (from ${deviceLink.from})`
    );
    check(
      'and it says whose city that is, and how far',
      /nearest big city to your location \(\d+ km away\)/.test(
        await here.page.evaluate(() => document.querySelector('.passes-link-note')?.textContent ?? '')
      ),
      await here.page.evaluate(() => document.querySelector('.passes-link-note')?.textContent ?? '')
    );

    // The fallback path: the same link, and the same warning, when the browser
    // will not copy.
    await here.page.evaluate(() => {
      navigator.clipboard.writeText = async () => {
        throw new Error('no clipboard here');
      };
    });
    const fallbackLink = await pressCopy();
    check(
      'when the browser will not copy, the field carries the city too',
      /#where=Bengaluru@/.test(fallbackLink.field ?? '') && !fixIn(fallbackLink.field),
      String(fallbackLink.field ?? '').slice(0, 120)
    );
    check(
      'and the fallback says what the link holds before it is copied by hand',
      /nearest big city to your location/.test(
        await here.page.evaluate(() => document.querySelector('.passes-link-note')?.textContent ?? '')
      ),
      await here.page.evaluate(() => document.querySelector('.passes-link-note')?.textContent ?? '')
    );
    // The clipboard path itself. Headless Chrome refuses the real clipboard, so
    // the call is recorded and the string it was handed is read back - that is
    // the link a receiver would get.
    await here.page.evaluate(() => {
      window.__copied = [];
      navigator.clipboard.writeText = async (text) => {
        window.__copied.push(text);
      };
    });
    const copiedLink = await here.page.evaluate(async () => {
      document.querySelector('.passes-links button:last-child')?.click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      return {
        copied: window.__copied.slice(-1)[0] ?? '',
        note: document.querySelector('.passes-link-note')?.textContent ?? '',
        hash: location.hash,
      };
    });
    check(
      'the link on the clipboard is the city link, not the coordinates',
      /#where=Bengaluru@/.test(copiedLink.copied) && !fixIn(copiedLink.copied),
      copiedLink.copied.slice(0, 120)
    );
    check(
      'and the address bar gets the city link, not the coordinates',
      /^#where=Bengaluru@/.test(copiedLink.hash) && !fixIn(copiedLink.hash),
      copiedLink.hash
    );
    check(
      'and the note names the city and the distance',
      /nearest big city to your location \(\d+ km away\)/.test(copiedLink.note),
      copiedLink.note.slice(0, 140)
    );
    await checkHidden(here.page, 'a page using the device location');

    // A kept moment can be opened a year later, and its stamp is the one line
    // that says when it was kept.
    const keptStamp = await saved.page.evaluate(() => {
      const node = [...document.querySelectorAll('p, span, div')].find(
        (el) => el.children.length === 0 && /^Kept at /.test(el.textContent.trim())
      );
      return node ? node.textContent.trim() : null;
    });
    check(
      'a kept moment from another year says which year it was kept',
      /^Kept at .+ on \d+ \w+ 2025, your time/.test(keptStamp ?? ''),
      String(keptStamp)
    );

    // The strip names the next pass and the block that answers it is far below
    // the card on a phone, so the line is a signpost. In a kept moment there is
    // no pass in it, and an empty span with a role and a tab stop is a link a
    // keyboard reader lands on and hears nothing from.
    const signpost = await cut.page.evaluate(() => {
      const line = document.querySelector('.spine-next');
      const before = { role: line?.getAttribute('role') ?? null, tab: line?.getAttribute('tabindex') ?? null, text: line?.textContent?.trim() ?? '' };
      line?.click();
      const block = document.getElementById('passes');
      return { before, focused: document.activeElement === block, tabindex: block?.getAttribute('tabindex') ?? null };
    });
    check(
      'the strip pass line is a link to the pass block while it has a pass in it',
      signpost.before.role === 'link' && signpost.before.tab === '0' && signpost.before.text !== '',
      JSON.stringify(signpost.before)
    );
    check(
      'and pressing it puts the reader at the pass block',
      signpost.focused === true && signpost.tabindex === '-1',
      JSON.stringify({ focused: signpost.focused, tabindex: signpost.tabindex })
    );

    // The orbit strip at the top is the page's live instrument. In a kept
    // moment it has to be the moment's lap, frozen, with no countdown and no
    // pass to go and watch.
    const spineFrozen = await saved.page.evaluate(async () => {
      const read = () => ({
        now: document.querySelector('.spine-now')?.textContent?.trim() ?? null,
        next: document.querySelector('.spine-next')?.textContent?.trim() ?? null,
        head: document.querySelector('.spine-head')?.style?.left ?? null,
      });
      const first = read();
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const second = read();
      return { first, second };
    });
    const keptSignpost = await saved.page.evaluate(() => {
      const line = document.querySelector('.spine-next');
      return { role: line?.getAttribute('role') ?? null, tab: line?.getAttribute('tabindex') ?? null, text: line?.textContent?.trim() ?? '' };
    });
    check(
      'and in a kept moment the empty pass line is not a link',
      keptSignpost.text === '' && keptSignpost.role === null && keptSignpost.tab === null,
      JSON.stringify(keptSignpost)
    );

    check(
      'the kept moment strip is the moment, not tonight',
      /at this moment/i.test(spineFrozen.first.now ?? '') && !spineFrozen.first.next,
      `now: ${spineFrozen.first.now} | next: ${spineFrozen.first.next}`
    );
    check(
      'and its head does not move',
      spineFrozen.first.head !== null && spineFrozen.first.head === spineFrozen.second.head,
      `${spineFrozen.first.head} -> ${spineFrozen.second.head}`
    );

    // The diary inside a kept moment is the moment's page, not the visitor's.
    const diary = await saved.page.evaluate(() => ({
      heading: document.querySelector('.diary-head')?.textContent?.trim() ?? null,
      line: document.querySelector('.diary-line-text')?.textContent?.trim() ?? null,
      forget: Boolean(document.querySelector('.diary-forget')),
      save: Boolean(document.querySelector('.diary-save')),
      kept: (() => {
        try {
          return JSON.parse(localStorage.getItem('voc.diary') || '[]').map((entry) => entry.day);
        } catch (error) {
          return null;
        }
      })(),
    }));
    check(
      'the kept moment shows the page this reading writes',
      diary.line && !diary.line.includes('seeded') && /about this moment/i.test(diary.heading ?? ''),
      `heading: ${diary.heading} | line: ${String(diary.line).slice(0, 70)}`
    );
    check(
      'and it does not write itself into the visitor diary',
      Array.isArray(diary.kept) && diary.kept.length === 1 && diary.kept[0] === '2026-12-01',
      JSON.stringify(diary.kept)
    );
    check('and no forget button for a diary it is not showing', diary.forget === false, String(diary.forget));
    check(
      'and no save-a-file button for a diary it is not showing',
      diary.save === false,
      String(diary.save)
    );
    const hint = await saved.page.evaluate(() => document.querySelector('.diary-line-hint')?.textContent?.trim() ?? null);
    // The handwriting is the diary's whole voice, and it was never loading: the
    // @font-face named its family with a custom property, which is not a valid
    // descriptor, so the rule was dropped and the diary fell back to whatever
    // the system calls cursive.
    const hand = await saved.page.evaluate(async () => {
      await document.fonts.ready;
      const face = [...document.fonts].find((candidate) => /kalam/i.test(candidate.family));
      const text = document.querySelector('.diary-line-text');
      return {
        face: face ? { family: face.family, status: face.status } : null,
        used: text ? getComputedStyle(text).fontFamily : null,
      };
    });
    check(
      'the handwriting font actually loads',
      hand.face !== null && hand.face.status === 'loaded' && /kalam/i.test(hand.used ?? ''),
      JSON.stringify(hand)
    );

    check(
      'the one-page hint does not promise a page turn',
      /next line/i.test(hint ?? '') && !/turn the page/i.test(hint ?? ''),
      hint
    );
    check('and it says how many lines the page has', /line 1 of [2-9]/.test(hint ?? ''), hint);

    // The sound a shared link offers, saved as a file: the player renders a WAV
    // in the page, so the check presses the real button and reads the header.
    const saveWav = await tagButton(saved.page, 'Save it as a .wav', 'voc-wav');
    let wav = null;
    if (saveWav) {
      const waiting = nextDownload(saved.page, 30000);
      await saved.page.click('#voc-wav');
      wav = await waiting;
    }
    const tag = (file, from, to) => (file ? String.fromCharCode(...file.head.slice(from, to)) : '');
    check(
      'the kept moment saves the sound it plays',
      wav !== null && wav.size > 10000 && tag(wav, 0, 4) === 'RIFF' && tag(wav, 8, 12) === 'WAVE',
      wav ? `${wav.name} ${wav.size} bytes ${tag(wav, 0, 4)}/${tag(wav, 8, 12)}` : 'no download'
    );

    // And the way back out of a moment has to work, and land somewhere useful.
    const asked = await tagButton(saved.page, '^Ask for right now$', 'voc-ask-now');
    let backToNow = null;
    if (asked) {
      await saved.page.click('#voc-ask-now');
      await waitForReading(saved.page);
      await new Promise((resolve) => setTimeout(resolve, 400));
      backToNow = await saved.page.evaluate(() => ({
        kicker: document.querySelector('.card .kicker')?.textContent?.trim() ?? null,
        banner: Boolean(document.querySelector('.saved-kicker')),
        focus: document.activeElement?.className ?? document.activeElement?.tagName ?? null,
        focusedText: document.activeElement?.textContent?.trim()?.slice(0, 40) ?? null,
      }));
    }
    check(
      'asking for right now leaves the moment and shows a live reading',
      Boolean(backToNow) && backToNow.kicker === 'Right now' && backToNow.banner === false,
      JSON.stringify(backToNow)
    );
    check(
      'and puts the reader at the reading, not at the top of the page',
      /card.*big|\bbig\b/.test(backToNow?.focus ?? '') && /^Over /.test(backToNow?.focusedText ?? ''),
      `${backToNow?.focus} / ${backToNow?.focusedText}`
    );

    // A diary with more than one page, in a page of its own: a tap turns lines
    // before it turns the page, and with three pages the hint said "tap to turn
    // the page" for four taps in a row while the lines changed under it.
    const paged = await openPage(context);
    await paged.page.goto(base, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await paged.page.evaluate(() => {
      localStorage.setItem(
        'voc.diary',
        JSON.stringify([
          {
            day: '2025-12-15',
            date: 'Monday, December 15, 2025 · over Asia',
            title: 'Over Asia',
            entry: 'One line here. Two lines here. Three lines here.',
          },
          {
            day: '2025-12-16',
            date: 'Tuesday, December 16, 2025 · over Africa',
            title: 'Over Africa',
            entry: 'Four lines here. Five lines here.',
          },
        ])
      );
    });
    await paged.page.goto(base, { waitUntil: 'networkidle2', timeout: 60000 });
    await waitForReading(paged.page);
    const pagedHints = [];
    for (let tap = 0; tap < 8; tap += 1) {
      pagedHints.push(
        await paged.page.evaluate(() => document.querySelector('.diary-line-hint')?.textContent?.trim() ?? '')
      );
      await paged.page.click('.diary-line').catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    check(
      'with more than one page the hint follows the line, then the page',
      /line \d+ of \d+, page 1 of \d+/.test(pagedHints[0] ?? '') &&
        pagedHints.some((hint) => /^tap to turn the page · page 1 of/.test(hint)) &&
        pagedHints.some((hint) => /page 2 of/.test(hint)),
      JSON.stringify(pagedHints)
    );
    check('and the paged diary drew without a page error', paged.errors.length === 0, paged.errors.join(' | '));

    // The diary is in this browser and nowhere else, so the one way out has to
    // work: a file made here, from the pages that are here.
    const filePage = await openPage(context);
    await filePage.page.goto(base, { waitUntil: 'networkidle2', timeout: 60000 });
    await waitForReading(filePage.page);
    await filePage.page.evaluate(() => {
      localStorage.setItem(
        'voc.diary',
        JSON.stringify([
          { day: '2026-12-15', date: 'Tuesday, 15 December 2026 · over Asia', entry: 'The first page.' },
          { day: '2026-12-16', date: 'Wednesday, 16 December 2026 · over Africa', entry: 'The second page.' },
        ])
      );
    });
    await filePage.page.reload({ waitUntil: 'networkidle2', timeout: 60000 });
    await waitForReading(filePage.page);
    const diaryFile = await filePage.page.evaluate(async () => {
      const before = window.__downloads.length;
      const button = [...document.querySelectorAll('button')].find((b) => /Save the pages as a file/.test(b.textContent));
      if (!button) return { pressed: false };
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 600));
      const file = window.__downloads.slice(before).find((d) => /\.txt$/.test(d.name));
      if (!file) return { pressed: true, file: null };
      const text = await (await fetch(file.href)).text();
      return { pressed: true, file: file.name, text };
    });
    check(
      'the diary can be saved as a text file',
      /^voices-of-cosmos-diary-\d{4}-\d{2}-\d{2}\.txt$/.test(diaryFile.file ?? ''),
      String(diaryFile.file)
    );
    check(
      'and the file is the pages, newest first, in the page\u2019s own date order',
      // The page dates, not the bare dates: the header line names the day the
      // file was made, which can be one of them.
      typeof diaryFile.text === 'string' &&
        diaryFile.text.indexOf('Wednesday, 16 December 2026') > 0 &&
        diaryFile.text.indexOf('Wednesday, 16 December 2026') <
          diaryFile.text.indexOf('Tuesday, 15 December 2026'),
      String(diaryFile.text ?? '').slice(0, 160)
    );
    check('and saving it made no page error', filePage.errors.length === 0, filePage.errors.join(' | '));
    await paged.page.close();

    check('the link opened without a page error', saved.errors.length === 0, saved.errors.join(' | '));
    check('the page it was cut from had no page error', live.errors.length === 0, live.errors.join(' | '));

    for (const host of [...live.seen, ...saved.seen]) hosts.add(host);
    await stranger.close();
  } finally {
    await browser.close();
    await new Promise((done) => server.close(done));
    await rm(staged, { recursive: true, force: true });
  }

  finish(hosts);
}

/** Print what happened, and fail the job on anything that did not. */
function finish(hosts) {
  const failed = results.filter((result) => !result.ok);
  for (const result of results) {
    console.log(`${result.ok ? 'ok  ' : 'FAIL'}  ${result.name}${result.detail ? `  (${String(result.detail).slice(0, 200)})` : ''}`);
  }
  if (hosts?.size) console.log(`hosts the page asked for: ${[...hosts].sort().join(', ')}`);
  console.log(failed.length ? `${failed.length} of ${results.length} checks failed` : `all ${results.length} checks passed`);
  if (failed.length) {
    console.error(failed.map((result) => `- ${result.name}: ${result.detail}`).join('\n'));
    process.exitCode = 1;
  }
}

/** Wait for the card to say where the station is, or give up without throwing. */
async function waitForReading(page) {
  try {
    await page.waitForSelector('.card .big', { timeout: 20000 });
    await page.waitForFunction(
      () => /^Over \S/.test(document.querySelector('.card .big')?.textContent ?? ''),
      { timeout: 20000 }
    );
    return true;
  } catch (error) {
    return false;
  }
}

main().catch((error) => {
  console.error(error?.stack ?? String(error));
  process.exitCode = 1;
});
