// Runs the page scripts the app itself generates (android: ExtensionSamplesTest writes them to
// app/build/ext-samples) in headless Chromium: real installs, real parsing, real script building.
// Run the Gradle unit tests first, then: npm run test:e2e
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '../../android/app/build/ext-samples');
if (!fs.existsSync(path.join(DIR, 'samples.json'))) {
  if (process.env.REQUIRE_SAMPLES) {
    console.error('FAIL no samples: run "./gradlew testDebugUnitTest" in android/ first');
    process.exit(1);
  }
  console.log('SKIP no samples found (run "./gradlew testDebugUnitTest" in android/ first)');
  process.exit(0);
}
const samples = JSON.parse(fs.readFileSync(path.join(DIR, 'samples.json'), 'utf8'));
const scripts = samples.scripts.map((s) => Object.assign({}, s, { code: fs.readFileSync(path.join(DIR, s.file), 'utf8') }));

const STUB = `
  window.__msgs = []; window.__listeners = [];
  window.${samples.bridge} = {
    postMessage: function (s) { window.__msgs.push(JSON.parse(s)); },
    addEventListener: function (t, fn) { if (t === 'message') window.__listeners.push(fn); }
  };
  window.__host = function (o) { window.__listeners.forEach(function (fn) { fn({ data: JSON.stringify(o) }); }); };`;

const PAGE = '<!doctype html><html><head><title>t</title></head><body><div id="t">hi</div></body></html>';
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(PAGE);
});

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + JSON.stringify(detail)));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();

  async function open(url) {
    const page = await browser.newPage();
    page.on('pageerror', () => {});
    await page.addInitScript(STUB);
    for (const s of scripts) await page.addInitScript(s.code);
    await page.goto(url);
    await sleep(500);
    return page;
  }
  const by = (id) => scripts.find((s) => s.id === id);

  const page = await open(base + '/index.html');
  const e2e = await page.evaluate(() => window.__e2e || {});
  const msgs = await page.evaluate(() => window.__msgs);
  const user = by(samples.userId), chrome = by(samples.chromeId), tricky = by(samples.trickyId);

  check('the generated sample scripts exist', scripts.length === 5, scripts.map((s) => s.name));

  // userscript
  check('userscript: @require library code ran first', e2e.lib === 42, e2e);
  check('userscript: saved value reached the page', e2e.saved === 41, e2e);
  check('userscript: @resource text (unicode intact)', e2e.greeting === 'Hello from a resource — ünïcödé ✓', e2e.greeting);
  check('userscript: GM_info comes from the header', e2e.name === 'Sample userscript' && e2e.version === '1.0', e2e);
  check('userscript: GM_addStyle applied', await page.evaluate(() => getComputedStyle(document.getElementById('t')).outlineColor === 'rgb(4, 5, 6)'));
  const set = msgs.find((m) => m.e === user.id && m.op === 'set' && m.data.k === 'visits');
  check('userscript: GM_setValue is sent to the app with its secret', set && set.data.v === '42' && set.s === user.secret, set);
  const menu = msgs.find((m) => m.e === user.id && m.op === 'menu');
  check('userscript: menu command registered', menu && menu.data.label === 'Say hi', menu);
  await page.evaluate((a) => window.__host({ cmd: 'extCmd', e: a.e, id: a.id }), { e: user.id, id: menu.data.id });
  const xhr = msgs.find((m) => m.e === user.id && m.op === 'xhr');
  check('userscript: request goes to the app', xhr && xhr.data.url === 'https://api.example.test/data' && xhr.s === user.secret, xhr);
  await page.evaluate((a) => window.__host({ id: a.id, ev: 'load', resp: { status: 200, text: 'pong' } }), { id: xhr.id });
  await sleep(100);
  const after = await page.evaluate(() => window.__e2e);
  check('userscript: menu command and request reply work', after.menu === 'hi' && after.net === 'pong', after);

  // Chrome-style extension
  check('extension: files of one content script share a scope', e2e.chromeShared === 'from a', e2e);
  check('extension: runtime.getURL points at its own host', e2e.chromeUrl === `https://${samples.chromeId}.mvext.invalid/img/icon.png`, e2e.chromeUrl);
  check('extension: translated text from _locales', e2e.chromeGreeting === 'Hello, World!', e2e);
  check('extension: stored value reached chrome.storage', e2e.chromeCount === 7, e2e);
  const cset = msgs.find((m) => m.e === chrome.id && m.op === 'set' && m.data.k === 'local/count');
  check('extension: chrome.storage write is sent to the app', cset && cset.data.v === '8' && cset.s === chrome.secret, cset);
  check('extension: CSS applied', await page.evaluate(() => getComputedStyle(document.body).borderTopColor === 'rgb(7, 8, 9)' && getComputedStyle(document.body).borderTopWidth === '5px'));

  // awkward text and broken neighbours
  check('names with quotes, backslashes and </script> survive', e2e.trickyRan === true, e2e);
  const ran = msgs.find((m) => m.e === tricky.id && m.op === 'ran');
  check('the awkward name arrives unchanged', ran && ran.data.name.includes('He said "hi" \\ $& ${x} </script> /* */'), ran);
  const odd = by(samples.oddId);
  const oddRan = msgs.find((m) => m.e === odd.id && m.op === 'ran');
  check('an extension name with line separators and </script> survives', e2e.oddRan === true && oddRan && oddRan.data.name.includes('\u2028') && oddRan.data.name.includes('\u2029') && oddRan.data.name.includes('</script> "q" $&'), oddRan);
  check('a script with a syntax error did not stop the others', !!e2e.lib && !!e2e.chromeShared && e2e.trickyRan === true);

  // every message carries the right secret for the extension it names
  const wrong = msgs.filter((m) => { const s = by(m.e); return !s || m.s !== s.secret; });
  check('every message carries its own extension\'s secret', msgs.length > 5 && wrong.length === 0, wrong.slice(0, 2));

  // @exclude
  const ex = await open(base + '/excluded/page.html');
  const exe = await ex.evaluate(() => window.__e2e || {});
  check('@exclude keeps the userscript off that page', exe.lib === undefined && exe.name === undefined, exe);
  check('...but the extension still runs there', exe.chromeShared === 'from a', exe);

  await browser.close();
  server.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
