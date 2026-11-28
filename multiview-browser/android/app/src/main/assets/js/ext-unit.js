/*
 * Multiview extension runtime for ONE script.
 *
 * Each installed userscript, and each content-script entry of a Chrome-style
 * extension, becomes its own copy of this file: the app fills in the script's
 * settings where the UNIT placeholder is and its code where the CODE
 * placeholder is (see UnitScript.kt). Each copy is added to the browser as a
 * separate document-start script, so a syntax error in one script can't break
 * the others or the browser's own page script.
 *
 * It decides whether the script applies to this page and frame, waits for the
 * right moment (run-at), then runs the code with the GM_* (userscript) or
 * chrome.* (extension) API it was granted. Anything that needs the phone
 * (network requests, opening tabs, saving data, the clipboard) goes to the
 * app through the message object it was given, along with a secret that only
 * this script's closure knows; the app checks the secret and the script's
 * grants again before doing anything.
 *
 * Scripts run in the page's own JavaScript context (Android's WebView has no
 * separate worlds), so `unsafeWindow` is just `window`.
 *
 * The runtime is strict-mode code on purpose: the user's code is sloppy-mode,
 * and a sloppy function's `.caller` is null when its caller is strict, so the
 * code can't reach the runtime (and the secret in it) that way.
 */
(function () {
  var __code = function (unsafeWindow, GM, GM_info, GM_getValue, GM_setValue, GM_deleteValue, GM_listValues,
                         GM_addValueChangeListener, GM_removeValueChangeListener, GM_xmlhttpRequest, GM_addStyle,
                         GM_openInTab, GM_setClipboard, GM_registerMenuCommand, GM_unregisterMenuCommand,
                         GM_getResourceText, GM_getResourceURL, GM_notification, GM_log, GM_download,
                         chrome, browser) {
/*__CODE__*/
  };

  (function (__run) {
    'use strict';
    var U = /*__UNIT__*/null;
    if (!U) return;

    var win = window, doc = document, loc = location;
    var stringify = JSON.stringify, parse = JSON.parse;
    var hasOwn = Object.prototype.hasOwnProperty;

    var protocol = loc.protocol;
    if (protocol !== 'http:' && protocol !== 'https:') return;
    if (!U.allFrames && win !== win.top) return;

    // ------------------------------------------------------------ which pages

    function esc(s) { return s.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&'); }

    function globRe(g, q, ci) {
      var out = '';
      for (var i = 0; i < g.length; i++) {
        var c = g.charAt(i);
        out += c === '*' ? '.*' : (q && c === '?') ? '.' : esc(c);
      }
      return new RegExp('^' + out + '$', ci ? 'i' : '');
    }

    // Chrome-style match pattern: <scheme>://<host><path>, or <all_urls>.
    function matchPattern(p) {
      if (typeof p !== 'string') return false;
      if (p === '<all_urls>') return true;
      var m = /^(\*|https?|http\*):\/\/(\*|\*\.[^\/*:]+|[^\/*:]+)(?::(\*|\d+))?(\/.*)?$/.exec(p);
      if (!m) return false;
      var proto = protocol.slice(0, -1);
      if (m[1] !== '*' && m[1] !== 'http*' && m[1] !== proto) return false;
      var host = m[2].toLowerCase(), h = loc.hostname.toLowerCase();
      if (host !== '*') {
        if (host.indexOf('*.') === 0) {
          var base = host.slice(2);
          if (h !== base && h.slice(-(base.length + 1)) !== '.' + base) return false;
        } else if (h !== host) {
          return false;
        }
      }
      if (m[3] && m[3] !== '*' && m[3] !== (loc.port || (proto === 'https' ? '443' : '80'))) return false;
      return globRe(m[4] || '/*', false, false).test(loc.pathname + loc.search);
    }

    var hrefNoHash = loc.href.split('#')[0];

    // @include / @exclude / include_globs: a glob with * (and ? for Chrome), or a /regex/.
    function matchGlob(g, q) {
      if (typeof g !== 'string' || !g) return false;
      if (g.length > 2 && g.charAt(0) === '/') {
        var li = g.lastIndexOf('/');
        if (li > 0 && /^[gimsuy]*$/.test(g.slice(li + 1))) {
          try { return new RegExp(g.slice(1, li), g.slice(li + 1).replace(/[gy]/g, '')).test(hrefNoHash); } catch (e) { return false; }
        }
      }
      try { return globRe(g, q, true).test(hrefNoHash); } catch (e) { return false; }
    }

    function any(list, fn) {
      for (var i = 0; list && i < list.length; i++) if (fn(list[i])) return true;
      return false;
    }

    var q = !!U.globQ;
    if (!(any(U.matches, matchPattern) || any(U.includes, function (g) { return matchGlob(g, q); }))) return;
    if (any(U.excludeMatches, matchPattern) || any(U.excludes, function (g) { return matchGlob(g, q); })) return;
    if (U.includeGlobs && U.includeGlobs.length && !any(U.includeGlobs, function (g) { return matchGlob(g, true); })) return;

    // ------------------------------------------------------------ talking to the app

    var bridge = null;
    try { bridge = win[U.bridge]; } catch (e) { bridge = null; }
    var rawPost = null;
    if (bridge && typeof bridge.postMessage === 'function') rawPost = bridge.postMessage.bind(bridge);

    function post(op, data, id) {
      if (!rawPost) return;
      try { rawPost(stringify({ s: U.secret, e: U.ext, op: op, id: id || '', data: data || {} })); } catch (e) { /* page is going away */ }
    }

    var waiting = {};   // replies the app owes us, by request id
    var commands = {};  // menu commands by id
    var seq = 0;

    function newId() { return U.ext + ':' + (++seq) + ':' + Math.random().toString(36).slice(2, 8); }

    function fail(err) {
      var msg = String(err && err.message ? err.message : err).slice(0, 300);
      post('error', { message: msg });
      try { console.error('[Multiview] ' + U.name + ':', err); } catch (e) { /* no console */ }
    }

    if (bridge && typeof bridge.addEventListener === 'function') {
      try {
        bridge.addEventListener('message', function (ev) {
          var m;
          try { m = parse(ev.data); } catch (e) { return; }
          if (!m) return;
          if (m.cmd === 'extCmd') {
            if (m.e === U.ext && commands[m.id]) {
              try { commands[m.id](); } catch (err) { fail(err); }
            }
            return;
          }
          var h = m.id && waiting[m.id];
          if (h && h(m)) delete waiting[m.id];
        });
      } catch (e) { /* no listener support */ }
    }

    // ------------------------------------------------------------ helpers

    function clone(v) {
      if (v === undefined) return v;
      try { return parse(stringify(v)); } catch (e) { return v; }
    }

    function call(f, arg) { if (typeof f === 'function') f(arg); }

    function whenRoot(fn) {
      if (doc.documentElement) return fn();
      var mo = new MutationObserver(function () {
        if (doc.documentElement) { mo.disconnect(); fn(); }
      });
      mo.observe(doc, { childList: true });
    }

    function addStyle(css) {
      var el = doc.createElement('style');
      el.textContent = String(css);
      whenRoot(function () { (doc.head || doc.documentElement).appendChild(el); });
      return el;
    }

    function b64ToBytes(b64) {
      var bin = atob(b64), n = bin.length, out = new Uint8Array(n);
      for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
      return out;
    }

    function promised(f) {
      return function () {
        var a = arguments;
        return new Promise(function (res, rej) { try { res(f.apply(null, a)); } catch (e) { rej(e); } });
      };
    }

    // ------------------------------------------------------------ saved values

    var values = U.values || {};
    var valueListeners = {};
    var vseq = 0;

    function notifyChange(k, oldV, newV) {
      var l = valueListeners[k];
      if (!l) return;
      for (var id in l) { try { l[id](k, oldV, newV, false); } catch (e) { fail(e); } }
    }

    function getValue(k, d) { k = String(k); return hasOwn.call(values, k) ? clone(values[k]) : d; }
    function deleteValue(k) {
      k = String(k);
      var old = values[k];
      delete values[k];
      post('set', { k: k, v: null });
      notifyChange(k, old, undefined);
    }
    function setValue(k, v) {
      k = String(k);
      if (v === undefined || typeof v === 'function') return deleteValue(k);
      var old = values[k];
      values[k] = clone(v);
      post('set', { k: k, v: stringify(v) });
      notifyChange(k, old, values[k]);
    }
    function listValues() { return Object.keys(values); }

    // ------------------------------------------------------------ network requests (userscripts)

    function buildResponse(r, rt, ctx) {
      var out = {
        status: r.status, statusText: r.statusText || '', finalUrl: r.url || '', responseHeaders: r.headers || '',
        readyState: 4, context: ctx, response: null, responseText: ''
      };
      if (rt === 'arraybuffer' || rt === 'blob') {
        var bytes = b64ToBytes(r.b64 || '');
        out.response = rt === 'blob' ? new Blob([bytes]) : bytes.buffer;
      } else {
        out.responseText = r.text || '';
        if (rt === 'json') {
          try { out.response = parse(out.responseText); } catch (e) { out.response = null; }
        } else {
          out.response = out.responseText;
        }
      }
      return out;
    }

    function xhr(d) {
      d = d || {};
      var id = newId();
      var rt = d.responseType || '';
      var url;
      try { url = new URL(String(d.url), loc.href).href; } catch (e) {
        setTimeout(function () { call(d.onerror, { error: 'Invalid URL', status: 0, readyState: 4, context: d.context }); }, 0);
        return { abort: function () {} };
      }
      var body = d.data;
      if (body != null && typeof body !== 'string') {
        if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
          body = body.toString();
        } else {
          setTimeout(function () { call(d.onerror, { error: 'Only text request bodies are supported', status: 0, readyState: 4, context: d.context }); }, 0);
          return { abort: function () {} };
        }
      }
      waiting[id] = function (m) {
        var final = true;
        try {
          if (m.ev === 'load') {
            var resp = buildResponse(m.resp || {}, rt, d.context);
            call(d.onreadystatechange, resp);
            call(d.onload, resp);
          } else if (m.ev === 'progress') {
            final = false;
            call(d.onprogress, { lengthComputable: !!m.total, loaded: m.loaded || 0, total: m.total || 0, context: d.context });
          } else if (m.ev === 'timeout') {
            call(d.ontimeout, { error: 'timeout', status: 0, readyState: 4, context: d.context });
          } else if (m.ev === 'abort') {
            call(d.onabort, { context: d.context });
          } else {
            call(d.onerror, { error: m.error || 'Network error', status: 0, readyState: 4, responseText: '', context: d.context });
          }
        } catch (e) { fail(e); }
        return final;
      };
      post('xhr', {
        method: String(d.method || 'GET').toUpperCase(), url: url, headers: d.headers || {},
        body: body == null ? null : body, timeout: d.timeout | 0,
        rt: (rt === 'arraybuffer' || rt === 'blob') ? 'b64' : 'text'
      }, id);
      return { abort: function () { post('xhrAbort', {}, id); } };
    }

    // ------------------------------------------------------------ the userscript API

    function resource(name) { return (U.resources || {})[name]; }

    function buildUserscriptVars() {
      var grants = {};
      (U.grants || []).forEach(function (g) { grants[g] = true; });
      var info = U.info || {};
      var gm = { info: { script: info, scriptHandler: 'Multiview', version: '1.0', scriptMetaStr: U.meta || '' } };
      var v = { unsafeWindow: win, GM: gm, GM_info: gm.info, chrome: win.chrome, browser: win.browser };

      if (grants.getvalue || grants.setvalue || grants.deletevalue || grants.listvalues) {
        if (grants.getvalue) { v.GM_getValue = getValue; gm.getValue = promised(getValue); }
        if (grants.setvalue) { v.GM_setValue = setValue; gm.setValue = promised(setValue); }
        if (grants.deletevalue) { v.GM_deleteValue = deleteValue; gm.deleteValue = promised(deleteValue); }
        if (grants.listvalues) { v.GM_listValues = listValues; gm.listValues = promised(listValues); }
      }
      if (grants.addvaluechangelistener) {
        v.GM_addValueChangeListener = function (name, cb) {
          var id = ++vseq;
          (valueListeners[name] = valueListeners[name] || {})[id] = cb;
          return id;
        };
        v.GM_removeValueChangeListener = function (id) {
          for (var k in valueListeners) delete valueListeners[k][id];
        };
        gm.addValueChangeListener = promised(v.GM_addValueChangeListener);
        gm.removeValueChangeListener = promised(v.GM_removeValueChangeListener);
      }
      if (grants.xmlhttprequest) {
        v.GM_xmlhttpRequest = xhr;
        gm.xmlHttpRequest = function (d) {
          return new Promise(function (res, rej) {
            var o = {};
            for (var k in d) o[k] = d[k];
            o.onload = function (r) { res(r); };
            o.onerror = function (r) { rej(r); };
            o.ontimeout = function (r) { rej(r); };
            xhr(o);
          });
        };
      }
      if (grants.addstyle) { v.GM_addStyle = addStyle; gm.addStyle = promised(addStyle); }
      if (grants.opentab) {
        v.GM_openInTab = function (url, opts) {
          var active = typeof opts === 'object' && opts ? !!opts.active : opts === false;
          try { url = new URL(String(url), loc.href).href; } catch (e) { return null; }
          post('openTab', { url: url, active: active });
          return { close: function () {}, closed: false };
        };
        gm.openInTab = promised(v.GM_openInTab);
      }
      if (grants.setclipboard) {
        v.GM_setClipboard = function (text) { post('clip', { text: String(text).slice(0, 100000) }); };
        gm.setClipboard = promised(v.GM_setClipboard);
      }
      if (grants.registermenucommand) {
        var cseq = 0;
        v.GM_registerMenuCommand = function (name, fn) {
          var id = String(++cseq);
          commands[id] = fn;
          post('menu', { id: id, label: String(name).slice(0, 80) });
          return id;
        };
        v.GM_unregisterMenuCommand = function (id) { delete commands[id]; post('menuRemove', { id: String(id) }); };
        gm.registerMenuCommand = promised(v.GM_registerMenuCommand);
        gm.unregisterMenuCommand = promised(v.GM_unregisterMenuCommand);
      }
      if (grants.getresourcetext) {
        v.GM_getResourceText = function (n) {
          var r = resource(n);
          if (!r) return undefined;
          try { return new TextDecoder('utf-8').decode(b64ToBytes(r.b64)); } catch (e) { return undefined; }
        };
        gm.getResourceText = promised(v.GM_getResourceText);
      }
      if (grants.getresourceurl) {
        v.GM_getResourceURL = function (n) {
          var r = resource(n);
          return r ? 'data:' + (r.mime || 'application/octet-stream') + ';base64,' + r.b64 : undefined;
        };
        gm.getResourceUrl = promised(v.GM_getResourceURL);
      }
      if (grants.notification) {
        v.GM_notification = function (a, b) {
          var o = typeof a === 'object' && a ? a : { text: a, title: b };
          post('notify', { title: String(o.title || '').slice(0, 100), text: String(o.text || '').slice(0, 300) });
        };
        gm.notification = promised(v.GM_notification);
      }
      if (grants.log) { v.GM_log = function () { try { console.log.apply(console, arguments); } catch (e) { /* no console */ } }; }
      // Saving files straight to the phone isn't allowed: downloads go through the encrypted vault.
      v.GM_download = function (d) {
        var o = typeof d === 'object' && d ? d : {};
        setTimeout(function () { call(o.onerror, { error: 'not_supported', details: 'Downloads are blocked in Multiview' }); }, 0);
      };
      return v;
    }

    // ------------------------------------------------------------ the chrome.* API (extensions)

    function buildChromeVars() {
      var lastError = null;

      function later(fn) { Promise.resolve().then(fn); }

      // Works with a callback (chrome.*) or without one (returns a Promise, like browser.*).
      function api(fn) {
        return function () {
          var args = Array.prototype.slice.call(arguments);
          var cb = typeof args[args.length - 1] === 'function' ? args.pop() : null;
          if (cb) {
            later(function () { cb(fn.apply(null, args)); });
            return undefined;
          }
          return new Promise(function (res) { res(fn.apply(null, args)); });
        };
      }

      function event() {
        var l = [];
        return {
          addListener: function (f) { if (l.indexOf(f) < 0) l.push(f); },
          removeListener: function (f) { var i = l.indexOf(f); if (i >= 0) l.splice(i, 1); },
          hasListener: function (f) { return l.indexOf(f) >= 0; },
          fire: function () { var a = arguments; l.slice().forEach(function (f) { try { f.apply(null, a); } catch (e) { fail(e); } }); }
        };
      }

      var changed = event();

      function area(name, persistent) {
        var prefix = name + '/';
        var memory = {};
        var src = persistent ? values : memory;
        function keysOf(k) {
          if (k == null) return Object.keys(src).filter(function (x) { return x.indexOf(prefix) === 0; }).map(function (x) { return x.slice(prefix.length); });
          if (typeof k === 'string') return [k];
          if (Array.isArray(k)) return k;
          return Object.keys(k);
        }
        function read(k) { return hasOwn.call(src, prefix + k) ? clone(src[prefix + k]) : undefined; }
        var a = {
          get: api(function (keys) {
            var out = {};
            var defaults = keys && typeof keys === 'object' && !Array.isArray(keys) ? keys : null;
            keysOf(keys).forEach(function (k) {
              var v = read(k);
              if (v !== undefined) out[k] = v; else if (defaults && defaults[k] !== undefined) out[k] = clone(defaults[k]);
            });
            return out;
          }),
          set: api(function (items) {
            var change = {};
            Object.keys(items || {}).forEach(function (k) {
              var nv = clone(items[k]);
              if (nv === undefined) return;
              change[k] = { oldValue: read(k), newValue: nv };
              src[prefix + k] = nv;
              if (persistent) post('set', { k: prefix + k, v: stringify(nv) });
            });
            if (Object.keys(change).length) changed.fire(change, name);
          }),
          remove: api(function (keys) {
            var change = {};
            keysOf(keys).forEach(function (k) {
              if (!hasOwn.call(src, prefix + k)) return;
              change[k] = { oldValue: read(k) };
              delete src[prefix + k];
              if (persistent) post('set', { k: prefix + k, v: null });
            });
            if (Object.keys(change).length) changed.fire(change, name);
          }),
          clear: api(function () {
            var change = {};
            keysOf(null).forEach(function (k) {
              change[k] = { oldValue: read(k) };
              delete src[prefix + k];
              if (persistent) post('set', { k: prefix + k, v: null });
            });
            if (Object.keys(change).length) changed.fire(change, name);
          }),
          getBytesInUse: api(function (keys) {
            var n = 0;
            keysOf(keys).forEach(function (k) { var v = read(k); if (v !== undefined) n += k.length + stringify(v).length; });
            return n;
          }),
          onChanged: event()
        };
        return a;
      }

      var storage = {
        local: area('local', true), sync: area('sync', true), session: area('session', false), managed: area('managed', false),
        onChanged: changed
      };

      var msgs = U.messages || {};
      function getMessage(name, subs) {
        var key = String(name).toLowerCase(), entry = null;
        for (var k in msgs) if (k.toLowerCase() === key) { entry = msgs[k]; break; }
        if (!entry) return '';
        var text = String(entry.message || '');
        var ph = entry.placeholders || {};
        text = text.replace(/\$([A-Za-z0-9_@]+)\$/g, function (all, n) {
          for (var p in ph) if (p.toLowerCase() === n.toLowerCase()) return String(ph[p].content || '');
          return all;
        });
        if (subs != null) {
          var list = Array.isArray(subs) ? subs : [subs];
          text = text.replace(/\$([1-9])/g, function (all, n) { var s = list[+n - 1]; return s == null ? '' : String(s); });
        }
        return text;
      }

      function port(name) {
        return {
          name: name || '', postMessage: function () {}, disconnect: function () {},
          onMessage: event(), onDisconnect: event()
        };
      }

      var base = U.base || '';
      var runtime = {
        id: U.ext,
        getURL: function (p) { return base + String(p).replace(/^\/+/, ''); },
        getManifest: function () { return clone(U.manifest || {}); },
        // There's no background page to answer, so messages go nowhere (like an extension whose background script is gone).
        sendMessage: function () {
          var args = Array.prototype.slice.call(arguments);
          var cb = typeof args[args.length - 1] === 'function' ? args.pop() : null;
          if (cb) {
            later(function () {
              lastError = { message: 'Could not establish connection. Receiving end does not exist.' };
              try { cb(); } finally { lastError = null; }
            });
            return undefined;
          }
          return Promise.resolve(undefined);
        },
        connect: function (a, b) { return port(typeof a === 'string' ? a : (b && b.name)); },
        getPlatformInfo: api(function () { return { os: 'android', arch: 'arm', nacl_arch: 'arm' }; }),
        openOptionsPage: function () { return Promise.resolve(); },
        onMessage: event(), onConnect: event(), onInstalled: event(), onStartup: event()
      };
      Object.defineProperty(runtime, 'lastError', { get: function () { return lastError || undefined; }, enumerable: true });

      var c = {
        runtime: runtime,
        extension: { getURL: runtime.getURL, inIncognitoContext: false },
        storage: storage,
        i18n: {
          getMessage: getMessage,
          getUILanguage: function () { return navigator.language || 'en'; },
          getAcceptLanguages: api(function () { return (navigator.languages && Array.prototype.slice.call(navigator.languages)) || ['en']; })
        }
      };
      return { chrome: c, browser: c };
    }

    // ------------------------------------------------------------ run it

    var NAMES = ['unsafeWindow', 'GM', 'GM_info', 'GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_listValues',
      'GM_addValueChangeListener', 'GM_removeValueChangeListener', 'GM_xmlhttpRequest', 'GM_addStyle',
      'GM_openInTab', 'GM_setClipboard', 'GM_registerMenuCommand', 'GM_unregisterMenuCommand',
      'GM_getResourceText', 'GM_getResourceURL', 'GM_notification', 'GM_log', 'GM_download', 'chrome', 'browser'];

    function execute() {
      post('ran', { name: U.name });
      var vars;
      try {
        vars = U.kind === 'chrome' ? buildChromeVars() : buildUserscriptVars();
      } catch (e) { return fail(e); }
      var args = NAMES.map(function (n) { return vars[n]; });
      try { __run.apply(win, args); } catch (e) { fail(e); }
    }

    function schedule() {
      var at = U.runAt;
      if (at === 'document-start') return execute();
      if (at === 'document-body') {
        if (doc.body) return execute();
        var mo = new MutationObserver(function () { if (doc.body) { mo.disconnect(); execute(); } });
        mo.observe(doc, { childList: true, subtree: true });
        return;
      }
      if (at === 'document-end') {
        if (doc.readyState !== 'loading') return execute();
        doc.addEventListener('DOMContentLoaded', execute, { once: true });
        return;
      }
      if (doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', function () { setTimeout(execute, 0); }, { once: true });
      } else {
        setTimeout(execute, 0);
      }
    }

    if (U.css && U.css.length) addStyle(U.css.join('\n'));
    schedule();
  })(__code);
})();
