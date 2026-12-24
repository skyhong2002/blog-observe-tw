// Photograph fixture-states.mjs: one browser, one page, one size at a time; the browser closes every BATCH shots and
// whenever another screenshot browser runs or memory is short, so nothing piles up on a shared host.
//   node docs/design-review/tools/fixture-capture.mjs http://127.0.0.1:WEB http://127.0.0.1:GATEWAY OUT [id-regex] [desktop|mobile]
// Env: CHROME=<browser binary>, FORCE=1 (retake existing), MIN_FREE_MB (default 2500), BATCH (default 12).
// Writes OUT/report.json: per shot, page errors, console errors, horizontal overflow and small touch targets.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { NOW } from './fixture-data.mjs';
import { SIZES, STATES } from './fixture-states.mjs';

const [base, gateway, out, filter = '.', only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const reportFile = join(out, 'report.json');
const report = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, 'utf8')) : {};
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const minFree = Number(process.env.MIN_FREE_MB ?? 2500);
const batch = Number(process.env.BATCH ?? 12);
let browser;
let shots = 0;

const freeMb = () => Number(/MemAvailable:\s+(\d+)/.exec(readFileSync('/proc/meminfo', 'utf8'))[1]) / 1024;
/** Playwright-launched browsers younger than an hour that are not ours: another review is taking pictures. */
function others() {
  let count = 0;
  const up = Number(readFileSync('/proc/uptime', 'utf8').split(' ')[0]);
  for (const pid of readdirSync('/proc').filter((n) => /^\d+$/.test(n))) {
    try {
      const args = readFileSync(`/proc/${pid}/cmdline`, 'utf8');
      if (!/(chrome|chromium|chrome-headless-shell|headless_shell)[\0 ]/.test(args.slice(0, 300)) || args.includes('--type=')) continue;
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' ');
      if (stat[1] !== String(process.pid) && up - Number(stat[19]) / 100 < 3600) count++;
    } catch {}
  }
  return count;
}
async function ready() {
  if (browser && shots % batch === 0) { await browser.close(); browser = undefined; }
  for (;;) {
    const busy = others(), free = freeMb();
    if (!busy && free >= minFree) break;
    await browser?.close();
    browser = undefined;
    console.log(`waiting: other browsers=${busy} available=${Math.round(free)}MB`);
    await pause(15000);
  }
  browser ??= await chromium.launch({ executablePath: process.env.CHROME, args: ['--renderer-process-limit=1', '--disable-dev-shm-usage'] });
}

const hue = (text) => [...text].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 360, 7);
/** Invented icons and thumbnails are drawn here; every other outside request is refused. */
function outside(route) {
  const url = new URL(route.request().url());
  const h = hue(url.pathname.replace(/^\/(?:favicons\/)?|\.\w+$/g, ''));
  const svg = (body, w, hgt) => route.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hgt}" viewBox="0 0 ${w} ${hgt}">${body}</svg>` });
  if (url.hostname === 'icons.example' || url.pathname.startsWith('/favicons/')) return svg(`<rect width="32" height="32" rx="7" fill="hsl(${h} 45% 42%)"/><circle cx="16" cy="16" r="${6 + (h % 5)}" fill="hsl(${h} 60% 88%)"/>`, 32, 32);
  if (url.hostname === 'images.example') return svg(`<rect width="320" height="220" fill="hsl(${h} 35% 72%)"/><circle cx="${80 + (h % 160)}" cy="80" r="34" fill="hsl(${(h + 40) % 360} 60% 86%)"/><path d="M0 220 L110 110 L190 180 L250 130 L320 220Z" fill="hsl(${h} 32% 45%)"/>`, 320, 220);
  return route.abort();
}

const setState = (data = 'normal', session = 'out') => fetch(`${gateway}/__state?data=${data}&session=${session}`);
for (const [sizeName, size] of Object.entries(SIZES).filter(([n]) => !only || n === only)) {
  for (const state of STATES.filter((s) => new RegExp(filter).test(s.id) && (!s.only || s.only === sizeName))) {
    const name = `${state.id}_${sizeName}`;
    const file = join(out, `${name}.png`);
    if (existsSync(file) && !process.env.FORCE) continue;
    await ready();
    const errors = [];
    const started = Date.now();
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.deviceScaleFactor, isMobile: !!size.isMobile, hasTouch: !!size.hasTouch, colorScheme: state.theme ?? 'light', locale: 'zh-TW', timezoneId: 'Asia/Taipei', reducedMotion: 'reduce', serviceWorkers: 'block' });
    try {
      await context.route((url) => url.origin !== new URL(base).origin || url.pathname.startsWith('/favicons/'), outside);
      // In production the gateway answers /api/status to a JSON request; Next alone would serve its own page there.
      await context.route((url) => url.pathname.replace(/\/$/, '') === '/api/status', async (route) => {
        if (route.request().resourceType() !== 'fetch') return route.fallback();
        const answer = await fetch(`${gateway}/api/status`);
        return route.fulfill({ status: answer.status, contentType: 'application/json', body: await answer.text() });
      });
      const page = await context.newPage();
      page.on('pageerror', (e) => errors.push(`page: ${e.message.split('\n')[0]}`));
      page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
      await page.clock.setFixedTime(new Date(NOW));
      const open = (path) => page.goto(base + path, { waitUntil: 'load', timeout: 20000 }).then(() => page.waitForLoadState('networkidle', { timeout: 4000 })).catch(() => {});
      if (state.navFrom) {
        await setState('normal', state.session);
        await open(state.navFrom);
        await setState(state.data, state.session);
        await page.evaluate((s) => document.querySelector(s)?.click(), state.navClick);
        await page.waitForTimeout(1500);
      } else {
        await setState(state.data, state.session);
        if (state.data === 'loading') { await page.goto(base + state.path, { waitUntil: 'commit' }); await page.waitForTimeout(2500); } else await open(state.path);
      }
      for (const selector of state.click ?? []) await page.locator(selector).first().click({ timeout: 4000 }).catch((e) => errors.push(`click ${selector}: ${e.message.split('\n')[0]}`));
      if (state.type) { await page.fill(state.type[0], state.type[1]); await page.press(state.type[0], 'Enter'); }
      if (!state.viewportOnly) {
        const h = Math.min(await page.evaluate(() => document.documentElement.scrollHeight), size.maxHeight + 600);
        for (let y = 0; y < h; y += 600) { await page.evaluate((t) => scrollTo(0, t), y); await page.waitForTimeout(25); }
        await page.evaluate(() => scrollTo(0, 0));
      }
      await page.waitForTimeout(250);
      const facts = await page.evaluate((mobile) => {
        const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const small = !mobile ? [] : [...document.querySelectorAll('main button, main select, main input:not([type=hidden]), main summary, main [role=tab]')].filter((e) => { const r = (e.closest('label') ?? e).getBoundingClientRect(); return r.width && r.height && r.height < 32 && getComputedStyle(e).visibility !== 'hidden'; }).map((e) => `${e.tagName.toLowerCase()} "${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 20)}" ${Math.round(e.getBoundingClientRect().height)}px`);
        return { height: document.documentElement.scrollHeight, wide, h1: document.querySelectorAll('h1').length, small: [...new Set(small)].slice(0, 8) };
      }, sizeName === 'mobile');
      const clip = { x: 0, y: 0, width: size.width, height: Math.max(size.height, Math.min(facts.height, size.maxHeight)) };
      await page.screenshot(state.viewportOnly ? { path: file, animations: 'disabled' } : { path: file, fullPage: true, clip, animations: 'disabled' });
      report[name] = { ...facts, errors };
      shots++;
      const notes = [facts.wide > 0 && `overflow ${facts.wide}px`, facts.h1 !== 1 && `h1=${facts.h1}`, facts.small.length && `small: ${facts.small.join(' | ')}`, ...errors].filter(Boolean);
      console.log(`${name} ${facts.height}px ${((Date.now() - started) / 1000).toFixed(1)}s${notes.length ? `  !! ${notes.join('; ')}` : ''}`);
    } catch (error) {
      console.log(`FAILED ${name}: ${error.message.split('\n')[0]}`);
    } finally {
      await setState();
      await context.close().catch(() => {});
      writeFileSync(reportFile, JSON.stringify(report, null, 1));
    }
  }
}
await browser?.close();
