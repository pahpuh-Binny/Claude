#!/usr/bin/env node
/*
 * Plays every lesson, drill and page in a phone-sized Chromium and fails on
 * any script error, bad question or sideways overflow.
 * Run: node tests/browser.js [screenshot folder]   (needs Playwright)
 */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const shots = process.argv[2];
const url = 'file://' + path.join(__dirname, '../web/index.html');
const problems = new Set();

async function open(browser, dark) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.add('error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.add('console: ' + m.text()); });
  await page.goto(url);
  return page;
}
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(60); };
const closed = page => page.waitForSelector('#sheet-layer', { state: 'hidden' });

async function overflow(page, where) {
  const found = await page.evaluate(() => {
    const bad = [...document.querySelectorAll('#view *, .sheet *')].filter(e => !e.closest('.chips') && !e.closest('svg') && e.getBoundingClientRect().right > innerWidth + 1);
    return bad.length ? bad[0].className + ': ' + bad[0].textContent.slice(0, 40) : '';
  });
  if (found) problems.add(`overflow in ${where}: ${found}`);
}

/* Runs in the page: answers steps until the results screen. `wrong` misses some on purpose. */
function play(wrong) {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const bad = [];
  let n = 0;
  while (!$('.done-screen') && n++ < 200) {
    const text = $('.player-body').textContent;
    if (document.documentElement.scrollWidth > innerWidth) bad.push('wide: ' + text.slice(0, 80));
    if (/undefined|NaN|\[object/.test(text)) bad.push('text: ' + text.slice(0, 120));
    if ($('.opt')) {
      const texts = $$('.opt').map(o => o.innerHTML);
      if (new Set(texts).size !== texts.length || texts.length < 2) bad.push('options: ' + text.slice(0, 160));
      $$('.opt')[wrong ? n % texts.length : 0].click();
      if (!$('.opt.correct')) bad.push('no right answer');
    } else if ($('.match')) {
      $$('.match [data-side=a]').forEach(a => { a.click(); $$('.match [data-side=b]').find(b => b.dataset.id === a.dataset.id).click(); });
    } else if ($('.tiles')) {
      $$('.tiles .tile').forEach(t => t.click());
      $('#check').click();
    }
    $('#next').click();
  }
  if (!$('.done-screen')) bad.push('never finished');
  else $('#done').click();
  return bad;
}

async function main() {
  const browser = await chromium.launch();
  const first = await open(browser);
  const lessons = await first.$$eval('[data-lesson]', b => b.map(x => x.dataset.lesson));

  const run = async (part, dark) => {
    const page = await open(browser, dark);
    for (const id of part) for (const again of [0, 1, 2]) {
      await page.click(`[data-lesson="${id}"]`);
      await page.waitForSelector('.player');
      (await page.evaluate(play, again === 1)).forEach(b => problems.add(`${id}: ${b}`));
      await page.waitForSelector('[data-lesson]');
    }
    return page;
  };
  const third = k => lessons.filter((_, i) => i % 3 === k);
  const [page] = await Promise.all([run(third(0)), run(third(1), true), run(third(2))]);

  // Review of everything learned, then each drill.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage['latin.v1']);
    for (const k in s.srs) s.srs[k].d = 0;
    localStorage['latin.v1'] = JSON.stringify(s);
  });
  await page.reload();
  await go(page, '#practice');
  for (let i = 0; i < 6 && await page.$('#review'); i++) {
    await page.click('#review');
    await page.waitForSelector('.player');
    (await page.evaluate(play, true)).forEach(b => problems.add('review: ' + b));
    await page.waitForSelector('.drill');
  }
  for (const d of ['meanings', 'spell', 'nouns', 'verbs', 'sounds']) {
    await page.click(`[data-drill=${d}]`);
    await page.waitForSelector('.player');
    (await page.evaluate(play, false)).forEach(b => problems.add(`${d}: ${b}`));
    await page.waitForSelector('.drill');
  }

  // Every page and the sheets it opens.
  const pages = ['#grammar', '#grammar/notes', '#grammar/sounds', '#grammar/find', '#read', '#words', '#practice', '#learn', '#read/1', '#read/2', '#read/3', '#read/4', '#read/5', '#read/6'];
  for (const h of pages) {
    await go(page, h);
    await overflow(page, h);
    for (const sel of ['.model', '.ltile', '#view .drill[data-id]', '.wbtn']) {
      const n = await page.locator(sel).count();
      for (let i = 0; i < n; i += sel === '.wbtn' ? 7 : 1) {
        await page.locator(sel).nth(i).click();
        await overflow(page, `${h} ${sel} ${i}`);
        const t = await page.textContent('.sheet');
        if (/undefined|NaN|\[object/.test(t)) problems.add(`${h} ${sel} ${i}: ${t.slice(0, 80)}`);
        await page.keyboard.press('Escape');
        await closed(page);
      }
    }
  }

  // Every word sheet and every table.
  await go(page, '#words');
  const sheetProblems = await page.evaluate(() => {
    const out = [], $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
    const check = w => {
      const s = $('.sheet');
      if (s.scrollWidth > s.clientWidth) out.push('wide sheet: ' + w);
      if (/undefined|NaN/.test(s.textContent)) out.push('sheet text: ' + w);
    };
    for (const r of $$('.wrow')) {
      r.click();
      check(r.dataset.w);
      if (!$('#all-forms')) continue;
      $('#all-forms').click();
      check(r.dataset.w + ' forms');
      for (let i = 0; i < $$('[data-tense]').length; i++) { $$('[data-tense]')[i].click(); check(r.dataset.w + ' tense ' + i); }
    }
    return out;
  });
  sheetProblems.forEach(b => problems.add(b));
  await page.keyboard.press('Escape');
  await closed(page);
  await page.fill('#wq', 'puellarum');
  if (await page.locator('.wrow').count() !== 1) problems.add('word search by form');
  await go(page, '#grammar/find');
  await page.fill('#fq', 'virumque');
  if (!/accusative singular/.test(await page.textContent('#found'))) problems.add('form finder');

  // The back-up code restores progress.
  await go(page, '#learn');
  await page.click('#about-btn');
  const code = await page.inputValue('#code');
  await page.click('#reset');
  await page.click('#reset');
  await closed(page);
  await page.waitForTimeout(100);
  if (await page.locator('.lesson.done').count()) problems.add('erase');
  await page.click('#about-btn');
  await page.fill('#code', code);
  await page.click('#load-code');
  await page.waitForSelector('.lesson.done').catch(() => problems.add('restore'));

  if (shots) await screenshots(browser);
  await browser.close();
  return lessons.length;
}

async function screenshots(browser) {
  const p = await open(browser), d = await open(browser, true);
  const shot = async (pg, name) => { await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(shots, name + '.png') }); };
  await shot(p, '01-learn');
  await shot(d, '02-learn-dark');
  await p.click('[data-lesson=w2]');
  await shot(p, '03-word');
  await p.click('#next');
  await p.click('.opt');
  await shot(p, '04-question');
  await go(p, '#learn');
  await p.click('[data-lesson=g5]');
  await shot(p, '05-card');
  await go(p, '#learn');
  await p.click('[data-lesson=p8]');
  await shot(p, '06-line');
  await go(p, '#grammar');
  await shot(p, '07-tables');
  await p.click('[data-w=magnus]');
  await shot(p, '08-adjective');
  await go(d, '#grammar');
  await d.click('[data-w=mittō]');
  await shot(d, '09-verb-dark');
  await p.keyboard.press('Escape');
  await closed(p);
  await go(p, '#read');
  await shot(p, '10-read');
  await go(p, '#read/4');
  await p.locator('.wbtn').nth(3).click();
  await shot(p, '11-gloss');
  await p.keyboard.press('Escape');
  await closed(p);
  await go(p, '#words');
  await shot(p, '12-words');
  await go(p, '#grammar/find');
  await p.fill('#fq', 'virumque cano');
  await shot(p, '13-find');
  await d.keyboard.press('Escape');
  await closed(d);
  await go(d, '#practice');
  await shot(d, '14-practice-dark');
  await go(p, '#learn');
  await p.click('[data-lesson=g1]');
  await p.waitForSelector('#next');
  await p.evaluate(() => {
    for (let n = 0; n < 60 && !document.querySelector('.done-screen'); n++) {
      const o = document.querySelector('.opt');
      if (o) o.click();
      document.querySelector('#next').click();
    }
  });
  await shot(p, '15-done');
}

main().then(n => {
  if (problems.size) { console.error([...problems].join('\n')); process.exit(1); }
  console.log(`OK: ${n} lessons played three times, plus reviews, drills and every page.`);
}).catch(e => { console.error([...problems].join('\n')); console.error(e); process.exit(1); });
