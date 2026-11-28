// Tests the extension runtime (android/app/src/main/assets/js/ext-unit.js) in
// headless Chromium, the engine Android's WebView is built on.
// Run: npm install && npx playwright install chromium && npm run test:ext
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const TEMPLATE = fs.readFileSync(path.join(__dirname, '../../android/app/src/main/assets/js/ext-unit.js'), 'utf8');
const CODE_MARK = '/*__CODE__*/';
const UNIT_MARK = '/*__UNIT__*/null';

// Mirrors UnitScript.build in the app: config goes in the part after the code marker, code in between.
function build(over, code) {
  const cfg = Object.assign({
    ext: 'utest0000000001', secret: 'sek', bridge: '_extbridge', kind: 'userscript', name: 'T',
    matches: ['<all_urls>'], excludeMatches: [], includes: [], excludes: [], includeGlobs: [], globQ: false,
    runAt: 'document-idle', allFrames: true, grants: [], values: {}, css: [], resources: {},
    info: { name: 'T' }, meta: '', base: 'https://utest0000000001.mvext.invalid/', manifest: {}, messages: {},
  }, over);
  const i = TEMPLATE.indexOf(CODE_MARK);
  const head = TEMPLATE.slice(0, i);
  const tail = TEMPLATE.slice(i + CODE_MARK.length).replace(UNIT_MARK, () => JSON.stringify(cfg));
  return head + '\n' + code + '\n' + tail;
}

// A stand-in for the app's message object, in every frame.
const STUB = `
  window.__msgs = []; window.__listeners = [];
  window._extbridge = {
    postMessage: function (s) { window.__msgs.push(JSON.parse(s)); },
    addEventListener: function (t, fn) { if (t === 'message') window.__listeners.push(fn); }
  };
  window.__host = function (o) { window.__listeners.forEach(function (fn) { fn({ data: JSON.stringify(o) }); }); };
  window.__out = {}; window.__ran = []; window.__log = [];`;

const PAGE = '<!doctype html><html><head><title>t</title></head><body><div id="t">hi</div><iframe id="f" src="/dir/frame.html"></iframe></body></html>';
const FRAME = '<!doctype html><html><body>frame</body></html>';

const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p === '/dir/page.html' || p === '/slow.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(PAGE);
  }
  if (p === '/dir/frame.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(FRAME);
  }
  res.writeHead(404);
  res.end();
});

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + JSON.stringify(detail)));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch();

  async function open(scripts, url, extra) {
    const page = await browser.newPage();
    page.on('pageerror', () => {});
    await page.addInitScript(STUB);
    for (const s of scripts) await page.addInitScript(s);
    await page.goto(url || base + '/dir/page.html?x=1');
    await sleep(350);
    if (extra) await extra(page);
    return page;
  }
  const out = (page) => page.evaluate(() => window.__out);
  const msgs = (page) => page.evaluate(() => window.__msgs);

  // ---------------------------------------------------------------- which pages a script runs on
  {
    const mark = (name) => `window.__ran.push(${JSON.stringify(name)});`;
    const cases = [
      ['host wildcard scheme', { matches: ['*://127.0.0.1/*'] }, true],
      ['explicit port and path', { matches: [`http://127.0.0.1:${port}/dir/*`] }, true],
      ['wrong port', { matches: ['http://127.0.0.1:1/*'] }, false],
      ['https only', { matches: ['https://*/*'] }, false],
      ['other host', { matches: ['*://localhost/*'] }, false],
      ['<all_urls>', { matches: ['<all_urls>'] }, true],
      ['*.sub wildcard', { matches: ['*://*.0.0.1/*'] }, true],
      ['path with query', { matches: ['*://127.0.0.1/dir/page.html*'] }, true],
      ['path must include the query', { matches: ['*://127.0.0.1/dir/page.html'] }, false],
      ['http* scheme', { matches: ['http*://127.0.0.1/*'] }, true],
      ['@include glob', { matches: [], includes: ['http://127.0.0.1*'] }, true],
      ['@include regex', { matches: [], includes: ['/127\\.0\\.0\\.1:\\d+\\/dir\\/page/'] }, true],
      ['@include no match', { matches: [], includes: ['http://example.com/*'] }, false],
      ['@exclude beats match', { matches: ['<all_urls>'], excludes: ['*page.html*'] }, false],
      ['exclude_matches beats match', { matches: ['<all_urls>'], excludeMatches: ['*://127.0.0.1/*'] }, false],
      ['include_globs ? wildcard', { matches: ['<all_urls>'], includeGlobs: ['*dir/pa?e.html*'], globQ: true }, true],
      ['include_globs must also match', { matches: ['<all_urls>'], includeGlobs: ['*nothing*'] }, false],
      ['no sites listed', { matches: [] }, false],
      ['invalid pattern is ignored', { matches: ['not a pattern'] }, false],
    ];
    const scripts = cases.map(([n, o]) => build(Object.assign({ name: n, runAt: 'document-start' }, o), mark(n)));
    const page = await open(scripts);
    const ran = await page.evaluate(() => window.__ran);
    for (const [n, , expected] of cases) check('match: ' + n, ran.includes(n) === expected, { ran: ran.includes(n) });
    await page.close();

    const blank = await open([build({ name: 'blank', runAt: 'document-start' }, mark('blank'))], 'about:blank');
    check('does not run on about:blank', !(await blank.evaluate(() => window.__ran)).includes('blank'));
    await blank.close();
  }

  // ---------------------------------------------------------------- frames
  {
    const rec = (n) => `window.__ran.push(${JSON.stringify(n)});`;
    const page = await open([
      build({ name: 'everywhere', allFrames: true }, rec('everywhere')),
      build({ name: 'top-only', allFrames: false }, rec('top-only')),
    ]);
    const top = await page.evaluate(() => window.__ran);
    const frame = page.frames().find((f) => f.url().endsWith('/dir/frame.html'));
    const inner = await frame.evaluate(() => window.__ran);
    check('top-only script runs in the top page', top.includes('top-only') && top.includes('everywhere'), top);
    check('all-frames script runs in the iframe', inner.includes('everywhere'), inner);
    check('top-only script skips the iframe', !inner.includes('top-only'), inner);
    await page.close();
  }

  // ---------------------------------------------------------------- run-at
  {
    const rec = (n) => `window.__log.push({ n: ${JSON.stringify(n)}, body: !!document.body, state: document.readyState });`;
    const page = await open(['start', 'body', 'end', 'idle'].map((a) =>
      build({ name: a, runAt: 'document-' + a }, rec(a))));
    const log = await page.evaluate(() => window.__log);
    const by = Object.fromEntries(log.map((l) => [l.n, l]));
    check('document-start runs before the page body exists', by.start && !by.start.body, by.start);
    check('document-body waits for the body', by.body && by.body.body, by.body);
    check('document-end waits for the page to be parsed', by.end && by.end.state !== 'loading', by.end);
    check('document-idle runs last', by.idle && by.idle.state !== 'loading' && log.map((l) => l.n).indexOf('idle') > log.map((l) => l.n).indexOf('end'), log);
    check('document-start runs first', log[0] && log[0].n === 'start', log);
    await page.close();
  }

  // ---------------------------------------------------------------- userscript API
  {
    const grants = ['getvalue', 'setvalue', 'deletevalue', 'listvalues', 'addstyle', 'xmlhttprequest', 'opentab', 'setclipboard',
      'registermenucommand', 'getresourcetext', 'getresourceurl', 'notification', 'log', 'addvaluechangelistener'];
    const code = `
      var o = window.__out;
      o.a = GM_getValue('a'); o.dflt = GM_getValue('nope', 'dflt'); o.b = GM_getValue('b');
      var b = GM_getValue('b'); b.x.push(99); o.bIsolated = GM_getValue('b').x.length;
      GM_addValueChangeListener('c', function (k, ov, nv, remote) { o.changed = [k, ov, nv, remote]; });
      GM_setValue('c', { n: 5 }); o.c = GM_getValue('c');
      GM_deleteValue('a'); o.keys = GM_listValues();
      GM_addStyle('#t{color:rgb(9,8,7)}');
      o.res = GM_getResourceText('r1'); o.resUrl = GM_getResourceURL('r1');
      o.unsafe = unsafeWindow === window; o.thisIsWindow = this === window;
      o.info = GM_info.script.name; o.handler = GM_info.scriptHandler; o.gmType = typeof GM.getValue;
      o.callerHidden = arguments.callee.caller === null;
      GM_openInTab('/next', { active: true }); GM_setClipboard('copied'); GM_notification({ title: 'T', text: 'hello' });
      GM_registerMenuCommand('Do it', function () { o.menuRan = (o.menuRan || 0) + 1; });
      GM.getValue('b').then(function (v) { o.promised = v.x.length; });
      GM_download({ url: 'http://x/y', onerror: function (e) { o.download = e.error; } });
    `;
    const page = await open([build({ grants, values: { a: 1, b: { x: [1, 2] } }, resources: { r1: { b64: 'aGVsbG8=', mime: 'text/plain' } } }, code)],
      null, async (p) => {
        await p.evaluate(() => window.__host({ cmd: 'extCmd', e: 'utest0000000001', id: '1' }));
        await sleep(100);
      });
    const o = await out(page);
    check('GM_getValue / default / object values', o.a === 1 && o.dflt === 'dflt' && o.b.x.length === 2, o);
    check('GM_getValue returns copies', o.bIsolated === 2, o);
    check('GM_setValue then GM_getValue', o.c && o.c.n === 5, o);
    check('GM_deleteValue and GM_listValues', JSON.stringify(o.keys.sort()) === JSON.stringify(['b', 'c']), o.keys);
    check('value change listener fires locally', o.changed && o.changed[0] === 'c' && o.changed[2].n === 5 && o.changed[3] === false, o.changed);
    check('GM_addStyle applies', await page.evaluate(() => getComputedStyle(document.getElementById('t')).color === 'rgb(9, 8, 7)'));
    check('GM_getResourceText / GM_getResourceURL', o.res === 'hello' && o.resUrl === 'data:text/plain;base64,aGVsbG8=', o);
    check('unsafeWindow is window, this is window', o.unsafe && o.thisIsWindow, o);
    check('GM_info and GM object', o.info === 'T' && o.handler === 'Multiview' && o.gmType === 'function', o);
    check('GM promise API (and it returns an isolated copy)', o.promised === 2, o);
    check("script can't reach the runtime through .caller", o.callerHidden === true, o);
    check('GM_download is refused', o.download === 'not_supported', o);
    check('menu command runs when the app asks', o.menuRan === 1, o);
    const m = await msgs(page);
    const ops = m.map((x) => x.op);
    check('every message carries the secret and extension id', m.length > 0 && m.every((x) => x.s === 'sek' && x.e === 'utest0000000001'), m[0]);
    check('values are saved through the app', m.some((x) => x.op === 'set' && x.data.k === 'c' && x.data.v === '{"n":5}') && m.some((x) => x.op === 'set' && x.data.k === 'a' && x.data.v === null), ops);
    check('open tab / clipboard / notification / menu messages', ['openTab', 'clip', 'notify', 'menu', 'ran'].every((x) => ops.includes(x)), ops);
    const tab = m.find((x) => x.op === 'openTab');
    check('openTab url is made absolute', tab && tab.data.url === base + '/next' && tab.data.active === true, tab);
    await page.close();
  }

  // ---------------------------------------------------------------- grants
  {
    const code = `window.__out = { setValue: typeof GM_setValue, xhr: typeof GM_xmlhttpRequest, openTab: typeof GM_openInTab,
      clip: typeof GM_setClipboard, info: typeof GM_info, style: typeof GM_addStyle, win: typeof unsafeWindow,
      pageChrome: typeof chrome };`;
    const page = await open([build({ grants: [] }, code)]);
    const o = await out(page);
    check('nothing is available without @grant', o.setValue === 'undefined' && o.xhr === 'undefined' && o.openTab === 'undefined' && o.clip === 'undefined' && o.style === 'undefined', o);
    check('GM_info and unsafeWindow always are', o.info === 'object' && o.win === 'object', o);
    await page.close();
  }

  // ---------------------------------------------------------------- network requests
  {
    const code = `
      var o = window.__out; o.events = [];
      window.__req = GM_xmlhttpRequest({ method: 'post', url: '/api', headers: { A: 'b' }, data: 'body', responseType: 'json',
        onload: function (r) { o.events.push('load'); o.status = r.status; o.json = r.response; o.headers = r.responseHeaders; o.final = r.finalUrl; },
        onerror: function (e) { o.events.push('error:' + e.error); },
        onprogress: function (p) { o.events.push('progress:' + p.loaded); },
        onabort: function () { o.events.push('abort'); } });
      GM_xmlhttpRequest({ url: 'http://x/bin', responseType: 'arraybuffer', onload: function (r) { o.bytes = r.response.byteLength; } });
      GM_xmlhttpRequest({ url: 'http://x/bad', onerror: function (e) { o.err2 = e.error; } });
      GM_xmlhttpRequest({ url: 'http://x/form', data: new FormData(), onerror: function (e) { o.formErr = e.error; } });
      GM.xmlHttpRequest({ url: 'http://x/promise' }).then(function (r) { o.promiseText = r.responseText; });
      GM_xmlhttpRequest({ url: 'http://x/slow', onabort: function () { o.events.push('slow-abort'); } }).abort();
    `;
    const page = await open([build({ grants: ['xmlhttprequest'] }, code)], null, async (p) => {
      const m = await p.evaluate(() => window.__msgs.filter((x) => x.op === 'xhr'));
      const byUrl = Object.fromEntries(m.map((x) => [x.data.url, x]));
      const reply = (x, o) => p.evaluate((a) => window.__host(a), Object.assign({ id: x.id }, o));
      await reply(byUrl[base + '/api'], { ev: 'progress', loaded: 3, total: 10 });
      await reply(byUrl[base + '/api'], { ev: 'load', resp: { status: 201, statusText: 'Created', url: base + '/api2', headers: 'x: y\r\n', text: '{"ok":true}' } });
      await reply(byUrl['http://x/bin'], { ev: 'load', resp: { status: 200, b64: 'AAECAwQ=' } });
      await reply(byUrl['http://x/bad'], { ev: 'error', error: 'blocked by policy' });
      await reply(byUrl['http://x/promise'], { ev: 'load', resp: { status: 200, text: 'yes' } });
      await sleep(100);
    });
    const o = await out(page);
    const m = await msgs(page);
    const first = m.find((x) => x.op === 'xhr' && x.data.url === base + '/api');
    check('xhr request is sent to the app', first && first.data.method === 'POST' && first.data.body === 'body' && first.data.headers.A === 'b', first);
    check('xhr relative URL is made absolute', !!first);
    check('xhr events: progress then load', JSON.stringify(o.events.slice(0, 2)) === JSON.stringify(['progress:3', 'load']), o.events);
    check('xhr json response and details', o.status === 201 && o.json && o.json.ok === true && o.headers === 'x: y\r\n' && o.final === base + '/api2', o);
    check('xhr arraybuffer response', o.bytes === 5, o);
    check('xhr error reaches onerror', o.err2 === 'blocked by policy', o);
    check('xhr refuses non-text bodies', typeof o.formErr === 'string' && /text/i.test(o.formErr), o);
    check('GM.xmlHttpRequest promise', o.promiseText === 'yes', o);
    check('abort() tells the app', m.some((x) => x.op === 'xhrAbort'), m.map((x) => x.op));
    await page.close();
  }

  // ---------------------------------------------------------------- chrome-style extensions
  {
    const code = `
      var o = window.__out;
      chrome.storage.onChanged.addListener(function (ch, area) { o.changed = [Object.keys(ch).sort(), area]; });
      chrome.storage.local.set({ a: 1, b: 'x' }, function () {
        chrome.storage.local.get(['a', 'zz'], function (r) {
          o.get1 = r;
          chrome.storage.local.get({ a: 0, d: 9 }, function (r2) {
            o.get2 = r2;
            chrome.storage.local.remove('a', function () { chrome.storage.local.get(null, function (r3) { o.get3 = r3; }); });
          });
        });
      });
      browser.storage.sync.set({ s: [1, 2] }).then(function () { return browser.storage.sync.get('s'); }).then(function (r) { o.sync = r; });
      chrome.storage.session.set({ t: 1 }, function () { chrome.storage.session.get('t', function (r) { o.session = r; }); });
      o.url = chrome.runtime.getURL('/img/x.png'); o.id = chrome.runtime.id; o.manifest = chrome.runtime.getManifest().name;
      o.msg = chrome.i18n.getMessage('hello', ['World']); o.msg2 = chrome.i18n.getMessage('WITHPH'); o.msg3 = chrome.i18n.getMessage('missing');
      chrome.runtime.sendMessage({ a: 1 }, function () { o.lastErr = chrome.runtime.lastError && chrome.runtime.lastError.message; });
      o.noGM = typeof GM_getValue; o.sameApi = chrome === browser; o.noTabs = typeof chrome.tabs;
      chrome.runtime.getPlatformInfo(function (p) { o.os = p.os; });
    `;
    const page = await open([build({
      kind: 'chrome', name: 'Ext', manifest: { name: 'Ext', version: '1' },
      messages: { hello: { message: 'Hello $1!' }, withPh: { message: 'Hi $USER$', placeholders: { user: { content: 'Bob' } } } },
    }, code)]);
    const o = await out(page);
    check('chrome.storage.local get/set/remove/clear with defaults', JSON.stringify(o.get1) === '{"a":1}' && JSON.stringify(o.get2) === '{"a":1,"d":9}' && JSON.stringify(o.get3) === '{"b":"x"}', o);
    check('browser.* promises and sync/session areas', JSON.stringify(o.sync) === '{"s":[1,2]}' && JSON.stringify(o.session) === '{"t":1}', o);
    check('storage.onChanged fires in this page', o.changed && o.changed[0].includes('a') && o.changed[1] === 'local', o.changed);
    check('runtime id, getURL, getManifest', o.id === 'utest0000000001' && o.url === 'https://utest0000000001.mvext.invalid/img/x.png' && o.manifest === 'Ext', o);
    check('i18n substitutions and placeholders', o.msg === 'Hello World!' && o.msg2 === 'Hi Bob' && o.msg3 === '', o);
    check('sendMessage reports no receiver', /Receiving end does not exist/.test(o.lastErr || ''), o);
    check('chrome API only, no GM, no tabs', o.noGM === 'undefined' && o.sameApi === true && o.noTabs === 'undefined' && o.os === 'android', o);
    const m = await msgs(page);
    check('persistent storage writes go to the app, session does not', m.some((x) => x.op === 'set' && x.data.k === 'local/a') && m.some((x) => x.op === 'set' && x.data.k === 'sync/s') && !m.some((x) => x.op === 'set' && /session/.test(x.data.k)), m.filter((x) => x.op === 'set'));
    await page.close();
  }

  // ---------------------------------------------------------------- stylesheet
  {
    const page = await open([build({ kind: 'chrome', css: ['#t{background:rgb(1,2,3)}'], runAt: 'document-start' }, '')]);
    check('extension CSS is injected', await page.evaluate(() => getComputedStyle(document.getElementById('t')).backgroundColor === 'rgb(1, 2, 3)'));
    await page.close();
  }

  // ---------------------------------------------------------------- failures stay contained
  {
    const bad = build({ name: 'bad' }, 'this is ( not javascript');
    const thrower = build({ name: 'thrower' }, 'throw new Error("boom");');
    const good = build({ name: 'good' }, 'window.__ran.push("good");');
    const page = await open([bad, thrower, good]);
    const ran = await page.evaluate(() => window.__ran);
    const m = await msgs(page);
    check('a syntax error in one script does not stop the others', ran.includes('good'), ran);
    check('a thrown error is reported to the app', m.some((x) => x.op === 'error' && /boom/.test(x.data.message)), m.map((x) => x.op));
    await page.close();
  }

  // ---------------------------------------------------------------- no globals leak
  {
    const empty = await open([]);
    const before = await empty.evaluate(() => Object.getOwnPropertyNames(window).sort());
    await empty.close();
    const withUnit = await open([build({ grants: ['getvalue'] }, '')]);
    const after = await withUnit.evaluate(() => Object.getOwnPropertyNames(window).sort());
    const added = after.filter((n) => !before.includes(n));
    check('running a script adds no globals to the page', added.length === 0, added);
    await withUnit.close();
  }

  // ---------------------------------------------------------------- works with no app connection
  {
    const page = await browser.newPage();
    await page.addInitScript('window.__out = {}; window.__ran = [];');
    await page.addInitScript(build({}, 'window.__ran.push("ok"); GM_getValue; '));
    await page.goto(base + '/dir/page.html');
    await sleep(300);
    check('runs without the message object (no crash)', (await page.evaluate(() => window.__ran)).includes('ok'));
    await page.close();
  }

  await browser.close();
  server.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
