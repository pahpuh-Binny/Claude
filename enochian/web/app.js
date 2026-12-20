/* Enochian tutor: lessons, spaced review, the Keys, a word list and a scribe. */
'use strict';
(() => {

  /* ================= helpers ================= */

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const sample = (a, n) => shuffle(a).slice(0, n);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const DAY = 86400000;
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const view = $('#view');

  const ICON = {
    check: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    star: on => `<svg viewBox="0 0 24 24" class="${on ? 'on' : 'off'}" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>`,
    // A seven-pointed star, after the heptagram on Dee's Sigillum Dei.
    seal: (() => {
      const pts = [];
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + i * 2 * Math.PI / 7;
        pts.push([50 + 44 * Math.cos(a), 50 + 44 * Math.sin(a)]);
      }
      const star = [0, 3, 6, 2, 5, 1, 4].map(i => pts[i].map(v => v.toFixed(1)).join(',')).join(' ');
      return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/><polygon points="${star}"/><circle cx="50" cy="50" r="12"/></svg>`;
    })(),
  };
  const stars = n => `<span class="stars" aria-label="${n} of 3 stars">${[1, 2, 3].map(i => ICON.star(i <= n)).join('')}</span>`;

  /* ================= content indexes ================= */

  const LETTER = Object.fromEntries(LETTERS.map(l => [l.id, l]));
  const ALL_LETTER_IDS = LETTERS.map(l => l.id);
  const latinOf = id => LETTER[id].latin.join(', ');

  const tokenize = text => text.split(/\s+/)
    .map(raw => ({ raw: raw.replace(/[,.;:!?]+$/, ''), punct: (raw.match(/[,.;:!?]+$/) || [''])[0], key: raw.toLowerCase().replace(/[^a-z]/g, '') }))
    .filter(t => t.key);

  const LEX = new Map();
  for (const [w, m, src] of LEXICON) {
    if (!LEX.has(w)) LEX.set(w, { w, m, srcs: src ? [src] : [], keys: [] });
  }
  const OCC = new Map();
  for (const k of KEYS) {
    k.lines.forEach(([e], i) => {
      for (const t of tokenize(e)) {
        if (!OCC.has(t.key)) OCC.set(t.key, []);
        const list = OCC.get(t.key);
        if (!list.some(o => o.key === k.n && o.line === i)) list.push({ key: k.n, line: i });
      }
    });
  }
  for (const entry of LEX.values()) {
    const keys = [...new Set((OCC.get(entry.w) || []).map(o => o.key))];
    entry.keys = keys;
    if (keys.length) entry.srcs = keys.map(n => `Key ${n}`);
  }
  const WORDS = [...LEX.values()].sort((a, b) => a.w.localeCompare(b.w));
  const KEY = Object.fromEntries(KEYS.map(k => [k.n, k]));
  const normMeaning = m => m.toLowerCase().replace(/\(.*?\)/g, '').replace(/\b(the|a|an|of|my|your)\b/g, '').replace(/[^a-z0-9]/g, '');

  /* ================= glyph rendering ================= */

  $('#glyph-sprite').innerHTML = LETTERS.map(l =>
    `<symbol id="g-${l.id}" viewBox="0 0 100 100">${GLYPHS[l.id].map(d => `<path d="${d}"/>`).join('')}</symbol>`).join('');

  const glyph = id => `<svg class="g" viewBox="0 0 100 100" aria-hidden="true"><use href="#g-${id}"/></svg>`;
  const lettersOf = w => [...w.toLowerCase()].map(c => LATIN_TO_LETTER[c]).filter(Boolean);
  const glyphWord = w => `<span class="ew" role="img" aria-label="${esc(w)} in Enochian letters">${lettersOf(w).map(glyph).join('')}</span>`;
  const glyphLine = text => `<div class="eline">${tokenize(text).map(t => glyphWord(t.key)).join('')}</div>`;
  const breakdown = w => `<div class="breakdown" aria-hidden="true">${lettersOf(w).map(id => `<span>${glyph(id)}<small>${LETTER[id].name}</small></span>`).join('')}</div>`;

  function bigGlyph(id, animate = true) {
    let t = 0;
    const paths = GLYPHS[id].map(d => {
      const p = `<path d="${d}" pathLength="1" ${animate ? `class="draw" style="--delay:${t.toFixed(2)}s"` : ''}/>`;
      t += 0.55;
      return p;
    }).join('');
    return `<div class="big-glyph" role="img" aria-label="The letter ${LETTER[id].name}"><svg viewBox="0 0 100 100">${paths}</svg></div>`;
  }

  /* ================= saved progress ================= */

  const STORE = 'enochian.v1';
  const defaults = () => ({
    v: 1, xp: 0, streak: 0, lastDay: null, daily: { day: null, xp: 0 },
    lessons: {}, srs: {}, speedBest: 0,
    settings: { theme: 'system', goal: 30, glyphs: true, english: true, scribeLatin: true, sort: 'az' },
  });
  let S = load();

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE));
      if (s && s.v === 1) {
        const d = defaults();
        return Object.assign(d, s, { settings: Object.assign(d.settings, s.settings || {}) });
      }
    } catch (e) { /* start fresh */ }
    return defaults();
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ }
  }

  function todayXP() { return S.daily.day === dayKey() ? S.daily.xp : 0; }
  function streak() {
    const y = dayKey(new Date(Date.now() - DAY));
    return (S.lastDay === dayKey() || S.lastDay === y) ? S.streak : 0;
  }
  function addXP(n) {
    const t = dayKey();
    if (S.daily.day !== t) S.daily = { day: t, xp: 0 };
    S.daily.xp += n;
    S.xp += n;
    if (S.lastDay !== t) {
      const y = dayKey(new Date(Date.now() - DAY));
      S.streak = S.lastDay === y ? S.streak + 1 : 1;
      S.lastDay = t;
    }
  }

  /* Spaced review: a Leitner box per item. Box n comes back after INTERVALS[n] days. */
  const INTERVALS = [0, 1, 2, 4, 8, 16, 32];
  const itemExists = id => {
    const [kind, a, b] = id.split(':');
    if (kind === 'L') return !!LETTER[a];
    if (kind === 'W') return LEX.has(a);
    if (kind === 'P') return !!(KEY[a] && KEY[a].lines[b]);
    return false;
  };
  function srsAdd(id) {
    if (!S.srs[id]) S.srs[id] = { b: 1, d: Date.now() + DAY - 3600000, s: 0, c: 0 };
  }
  function srsAnswer(id, ok) {
    const r = S.srs[id] || (S.srs[id] = { b: 0, d: 0, s: 0, c: 0 });
    r.s++;
    if (ok) {
      r.c++;
      r.b = Math.min(r.b + 1, INTERVALS.length - 1);
      r.d = Date.now() + INTERVALS[r.b] * DAY - 3600000;
    } else {
      r.b = 1;
      r.d = Date.now() + 10 * 60000;
    }
  }
  const dueItems = () => Object.keys(S.srs).filter(id => S.srs[id].d <= Date.now() && itemExists(id));
  const level = id => { const r = S.srs[id]; return !r ? 'new' : r.b >= 4 ? 'mastered' : 'learning'; };
  const learnedWords = () => WORDS.filter(e => S.srs['W:' + e.w]).map(e => e.w);

  /* ================= theme ================= */

  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    const t = S.settings.theme;
    const dark = t === 'dark' || (t === 'system' && darkQuery.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }
  darkQuery.addEventListener('change', applyTheme);
  applyTheme();

  /* ================= toast ================= */

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  /* ================= sheet ================= */

  const sheetLayer = $('#sheet-layer');
  const sheetBody = $('.sheet-body', sheetLayer);
  let sheetOpen = false;
  let afterSheet = null;

  function openSheet(html, mount) {
    sheetBody.innerHTML = html;
    sheetLayer.hidden = false;
    $('.sheet', sheetLayer).scrollTop = 0;
    if (!sheetOpen) {
      sheetOpen = true;
      history.pushState({ sheet: true }, '');
    }
    if (mount) mount(sheetBody);
  }
  function hideSheet() {
    sheetOpen = false;
    sheetLayer.hidden = true;
    sheetBody.innerHTML = '';
  }
  function closeSheet(then) {
    if (!sheetOpen) { if (then) then(); return; }
    afterSheet = then || null;
    history.back();
  }
  sheetLayer.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
  window.addEventListener('popstate', () => {
    if (sheetOpen) {
      hideSheet();
      const then = afterSheet;
      afterSheet = null;
      if (then) setTimeout(then, 0);
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen) closeSheet(); });

  /* ================= router ================= */

  let SESSION = null;

  function route() {
    const [name = 'learn', arg] = location.hash.replace(/^#/, '').split('/');
    if (sheetOpen) hideSheet();
    if (name !== 'session' && SESSION) { SESSION.dead = true; SESSION = null; }
    document.body.classList.toggle('in-lesson', name === 'session');
    const tab = { learn: 'learn', letters: 'letters', practice: 'practice', keys: 'keys', words: 'words' }[name] || 'learn';
    $$('.tabbar a').forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    switch (name) {
      case 'letters': viewLetters(arg); break;
      case 'practice': viewPractice(); break;
      case 'keys': arg ? viewKey(+arg) : viewKeys(); break;
      case 'words': viewWords(); break;
      case 'session': if (SESSION) renderStep(); else location.replace('#learn'); break;
      default: viewLearn();
    }
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  /* ================= Learn ================= */

  function lessonPreview(l) {
    if (l.kind === 'letters') return l.letters.map(glyph).join('');
    if (l.kind === 'words') return `<span class="en">${l.words.slice(0, 4).join(' · ')}${l.words.length > 4 ? ' …' : ''}</span>`;
    if (l.kind === 'phrases') return `<span class="en">${esc(KEY[l.key].lines[l.from - 1][0])} …</span>`;
    return `<span>${esc(l.note || '')}</span>`;
  }
  const KIND_LABEL = { letters: 'Letters', review: 'Review', words: 'Words', phrases: 'Phrases' };

  function goalBar() {
    const goal = S.settings.goal, xp = todayXP(), pct = Math.min(100, Math.round(xp / goal * 100));
    return `<div class="goal">
      <div class="goal-top"><span>Today's goal</span><span>${pct >= 100 ? 'Done! ' : ''}${xp} / ${goal} XP</span></div>
      <div class="meter" role="progressbar" aria-label="Today's goal" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(xp, goal)}"><div style="width:${pct}%"></div></div>
    </div>`;
  }

  function viewLearn() {
    const nextIdx = LESSONS.findIndex(l => !S.lessons[l.id]);
    const due = dueItems().length;
    const mastered = ALL_LETTER_IDS.filter(id => level('L:' + id) === 'mastered').length;
    const known = ALL_LETTER_IDS.filter(id => S.srs['L:' + id]).length;
    view.innerHTML = `
      <section class="card hero">
        <div class="hero-row">
          <div>
            <h1>Enochian</h1>
            <div class="title-glyphs">${glyphWord('enochian')}</div>
          </div>
          <button class="icon-btn" id="about-btn" aria-label="About Enochian and settings">${ICON.info}</button>
        </div>
        <p class="muted small" style="margin-top:8px">The angelic language recorded by John Dee and Edward Kelley, 1583–1584.</p>
        <div class="stats">
          <div class="stat"><b>${streak()}</b><span>day streak</span></div>
          <div class="stat"><b>${S.xp}</b><span>total XP</span></div>
          <div class="stat"><b>${known}<small class="muted" style="font-size:.9rem">/21</small></b><span>letters met</span></div>
        </div>
        ${goalBar()}
      </section>
      ${due ? `
      <button class="card due-card" id="review-btn" style="width:100%;text-align:left">
        <span class="count">${due}</span>
        <span class="grow"><b>Review is ready</b><br><span class="muted small">${due === 1 ? 'One item is' : due + ' items are'} due. Keep them fresh.</span></span>
        <span class="btn primary small">Review</span>
      </button>` : ''}
      <div class="section-title">Your course${mastered ? ` · ${mastered} letters mastered` : ''}</div>
      <ol class="path">
        ${LESSONS.map((l, i) => {
          const rec = S.lessons[l.id];
          const cls = rec ? 'done' : i === nextIdx ? 'next' : '';
          return `<li><button class="lesson ${cls}" data-lesson="${l.id}">
            <span class="badge">${rec ? ICON.check : i + 1}</span>
            <span class="info">
              <span class="kind">${KIND_LABEL[l.kind]}</span>
              <span class="name" style="display:block">${esc(l.title)}</span>
              <span class="preview">${lessonPreview(l)}</span>
            </span>
            ${rec ? stars(rec.stars) : i === nextIdx ? '<span class="start-tag">Start</span>' : ''}
          </button></li>`;
        }).join('')}
      </ol>
      <p class="muted small" style="text-align:center;margin-top:18px">Every lesson is open. Lessons you finish join your review deck.</p>`;
    $('#about-btn').onclick = openAbout;
    const rb = $('#review-btn');
    if (rb) rb.onclick = startReview;
    $$('[data-lesson]').forEach(b => b.onclick = () => startLesson(LESSONS.find(l => l.id === b.dataset.lesson)));
  }

  /* ================= question builders ================= */

  function distractorLetters(id, pool, n = 3) {
    let others = shuffle(pool.filter(x => x !== id)).slice(0, n);
    if (others.length < n) others = others.concat(shuffle(ALL_LETTER_IDS.filter(x => x !== id && !others.includes(x))).slice(0, n - others.length));
    return others;
  }
  function mc(fields, correct, wrong) {
    const opts = shuffle([correct, ...wrong]);
    return Object.assign({ t: 'mc', options: opts.map(o => o.html), answer: opts.indexOf(correct) }, fields);
  }

  function qLetter(id, kind, pool = ALL_LETTER_IDS) {
    const L = LETTER[id];
    const others = distractorLetters(id, pool);
    const item = 'L:' + id;
    const explain = `<span style="font-size:28px;vertical-align:middle">${glyph(id)}</span> is <b>${L.name}</b>, written for <b>${latinOf(id)}</b>.`;
    switch (kind) {
      case 'glyph-latin':
        return mc({ item, label: 'Which English letter does it write?', prompt: `<div class="prompt-glyph">${glyph(id)}</div>`, explain },
          { html: latinOf(id) }, others.map(o => ({ html: latinOf(o) })));
      case 'name-glyph':
        return mc({ item, label: 'Find the letter', prompt: `<div class="prompt-text">${L.name}</div>`, optsCls: 'glyphs', explain },
          { html: glyph(id), cls: 'glyph' }, others.map(o => ({ html: glyph(o), cls: 'glyph' })));
      case 'latin-glyph':
        return mc({ item, label: 'Which letter writes this sound?', prompt: `<div class="prompt-text">${L.latin[0]}</div><p class="muted" style="text-align:center;margin-top:-16px">${esc(L.sound)}</p>`, optsCls: 'glyphs', explain },
          { html: glyph(id), cls: 'glyph' }, others.map(o => ({ html: glyph(o), cls: 'glyph' })));
      default: // glyph-name
        return mc({ item, label: 'What is this letter called?', prompt: `<div class="prompt-glyph">${glyph(id)}</div>`, explain },
          { html: L.name }, others.map(o => ({ html: LETTER[o].name })));
    }
  }

  function wordDistractors(w, pool, n, by) {
    const e = LEX.get(w);
    const ok = c => c.w !== w && (by === 'spelling' ? c.w !== w : normMeaning(c.m) !== normMeaning(e.m));
    const seen = new Set();
    const out = [];
    const take = list => {
      for (const c of shuffle(list)) {
        if (out.length >= n) return;
        const sig = by === 'spelling' ? c.w : normMeaning(c.m);
        if (ok(c) && !seen.has(sig)) { seen.add(sig); out.push(c); }
      }
    };
    take(pool.map(x => LEX.get(x)).filter(Boolean));
    if (by === 'spelling') take(WORDS.filter(c => Math.abs(c.w.length - w.length) <= 1 && c.w[0] === w[0]));
    if (by === 'spelling') take(WORDS.filter(c => Math.abs(c.w.length - w.length) <= 2));
    take(WORDS);
    return out;
  }

  function qWord(w, kind, pool = []) {
    const e = LEX.get(w);
    const item = 'W:' + w;
    const explain = `<span class="en">${esc(w)}</span> means “${esc(e.m)}”.`;
    switch (kind) {
      case 'read': {
        const ds = wordDistractors(w, pool, 3, 'spelling');
        return mc({ item, label: 'Read this word', prompt: `<div class="prompt-word">${glyphWord(w)}</div><p class="muted small" style="text-align:center">Read from right to left</p>`, explain },
          { html: `<span class="en">${esc(w)}</span>` }, ds.map(d => ({ html: `<span class="en">${esc(d.w)}</span>` })));
      }
      case 'reverse': {
        const ds = wordDistractors(w, pool, 3, 'meaning');
        const opt = x => ({ html: `<span class="en">${esc(x)}</span>${glyphWord(x)}`, cls: 'word' });
        return mc({ item, label: 'Which word means…', prompt: `<div class="prompt-text" style="font-size:1.7rem">“${esc(e.m)}”</div>`, explain },
          opt(w), ds.map(d => opt(d.w)));
      }
      case 'spell': {
        const ids = lettersOf(w);
        const extra = sample(ALL_LETTER_IDS.filter(x => !ids.includes(x)), Math.max(2, 6 - ids.length));
        return { t: 'spell', item, w, tiles: shuffle([...ids, ...extra]), explain };
      }
      default: { // meaning
        const ds = wordDistractors(w, pool, 3, 'meaning');
        return mc({ item, label: 'What does this word mean?', prompt: `<div class="prompt-word">${glyphWord(w)}</div><div class="prompt-latin">${esc(w)}</div>`, explain },
          { html: esc(e.m) }, ds.map(d => ({ html: esc(d.m) })));
      }
    }
  }

  function lineDistractors(k, i, n) {
    const key = KEY[k];
    let idx = shuffle(key.lines.map((_, j) => j).filter(j => j !== i)).slice(0, n);
    return idx.map(j => key.lines[j]);
  }

  function qLine(k, i, kind) {
    const [e, tr] = KEY[k].lines[i];
    const item = `P:${k}:${i}`;
    const explain = `<span class="en">${esc(e)}</span><br>${esc(tr)}`;
    const toks = tokenize(e);
    switch (kind) {
      case 'meaning-phrase':
        return mc({ item, label: 'Which line says…', prompt: `<div class="prompt-english">“${esc(tr)}”</div>`, explain },
          { html: `<span class="en">${esc(e)}</span>` }, lineDistractors(k, i, 3).map(l => ({ html: `<span class="en">${esc(l[0])}</span>` })));
      case 'word': {
        const cands = toks.filter(t => LEX.has(t.key) && t.key.length > 1);
        if (!cands.length) return qLine(k, i, 'phrase-meaning');
        const target = pick(cands);
        const phrase = toks.map(t => t === target ? `<mark>${esc(t.raw)}</mark>` : esc(t.raw)).join(' ');
        const ds = wordDistractors(target.key, toks.map(t => t.key), 3, 'meaning');
        return mc({ item: 'W:' + target.key, label: 'What does the marked word mean?', prompt: `<div class="prompt-phrase">${phrase}</div>`, explain: `<span class="en">${esc(target.key)}</span> means “${esc(LEX.get(target.key).m)}”.<br><span class="muted">${esc(tr)}</span>` },
          { html: esc(LEX.get(target.key).m) }, ds.map(d => ({ html: esc(d.m) })));
      }
      case 'order':
        if (toks.length < 2) return qLine(k, i, 'phrase-meaning');
        return { t: 'order', item, k, i, tiles: shuffle(toks.map((t, j) => ({ j, raw: t.raw, key: t.key }))), explain };
      default: // phrase-meaning
        return mc({ item, label: 'What does this line mean?', prompt: `<div class="prompt-phrase">${esc(e)}</div>`, explain },
          { html: esc(tr) }, lineDistractors(k, i, 3).map(l => ({ html: esc(l[1]) })));
    }
  }

  function qMatchLetters(ids) {
    return { t: 'match', label: 'Match each letter to its name', pairs: ids.map(id => ({ id, a: glyph(id), b: LETTER[id].name })), aCls: 'gl' };
  }
  function qMatchWords(ws) {
    const seen = new Set();
    const uniq = ws.filter(w => { const m = normMeaning(LEX.get(w).m); if (seen.has(m)) return false; seen.add(m); return true; });
    return { t: 'match', label: 'Match each word to its meaning', pairs: uniq.map(w => ({ id: w, a: `<span class="en">${esc(w)}</span>`, b: esc(LEX.get(w).m) })) };
  }

  function qForItem(id) {
    const [kind, a, b] = id.split(':');
    if (kind === 'L') return qLetter(a, pick(['glyph-name', 'glyph-latin', 'name-glyph', 'latin-glyph']));
    if (kind === 'W') {
      const kinds = ['meaning', 'reverse', 'read'];
      if (lettersOf(a).length <= 6) kinds.push('spell');
      return qWord(a, pick(kinds), learnedWords());
    }
    const toks = tokenize(KEY[a].lines[b][0]).length;
    return qLine(+a, +b, pick(toks <= 7 ? ['phrase-meaning', 'meaning-phrase', 'order'] : ['phrase-meaning', 'meaning-phrase']));
  }

  /* ================= lesson builders ================= */

  function lettersBefore(lesson) {
    const out = [];
    for (const l of LESSONS) {
      if (l.kind === 'letters') out.push(...l.letters);
      if (l === lesson) break;
    }
    return out;
  }

  function buildLesson(l) {
    const steps = [];
    let items = [];
    if (l.kind === 'letters') {
      const pool = lettersBefore(l);
      for (const id of l.letters) {
        steps.push({ t: 'teachLetter', id });
        steps.push(qLetter(id, 'glyph-name', l.letters));
      }
      const mixed = l.letters.map(id => qLetter(id, pick(['glyph-latin', 'name-glyph', 'latin-glyph']), pool));
      steps.push(...shuffle(mixed));
      steps.push(qMatchLetters(sample(l.letters, 5)));
      items = l.letters.map(id => 'L:' + id);
    } else if (l.kind === 'review') {
      const ids = shuffle(ALL_LETTER_IDS);
      steps.push(qMatchLetters(ids.slice(0, 5)));
      ids.slice(0, 14).forEach((id, i) => steps.push(qLetter(id, ['glyph-name', 'glyph-latin', 'name-glyph', 'latin-glyph'][i % 4])));
      steps.splice(8, 0, qMatchLetters(ids.slice(14, 19)));
      items = ALL_LETTER_IDS.map(id => 'L:' + id);
    } else if (l.kind === 'words') {
      for (const w of l.words) {
        steps.push({ t: 'teachWord', w });
        steps.push(qWord(w, 'meaning', l.words));
      }
      const mixed = sample(l.words, 6).map((w, i) => qWord(w, ['read', 'reverse', 'spell'][i % 3], l.words));
      steps.push(...shuffle(mixed));
      steps.push(qMatchWords(sample(l.words, 5)));
      items = l.words.map(w => 'W:' + w);
    } else if (l.kind === 'phrases') {
      const lines = [];
      for (let i = l.from - 1; i < l.to; i++) lines.push(i);
      for (const i of lines) {
        steps.push({ t: 'teachLine', k: l.key, i });
        steps.push(qLine(l.key, i, 'phrase-meaning'));
      }
      const mixed = lines.map((i, n) => qLine(l.key, i, ['order', 'word', 'meaning-phrase'][n % 3]));
      steps.push(...shuffle(mixed));
      steps.push(qLine(l.key, pick(lines), 'word'));
      items = lines.map(i => `P:${l.key}:${i}`);
    }
    return { steps, items };
  }

  /* ================= sessions ================= */

  function startSession(cfg) {
    SESSION = Object.assign({
      queue: cfg.steps.slice(), idx: 0, total: cfg.steps.length, correct: 0, answered: 0, mistakes: 0,
      xp: 0, graded: new Set(), requeued: new Set(), locked: false, mode: 'lesson',
    }, cfg);
    if (location.hash !== '#session') location.hash = '#session';
    else renderStep();
  }

  function startLesson(l) {
    const { steps, items } = buildLesson(l);
    startSession({ title: l.title, steps, items, lesson: l, mode: 'lesson' });
  }

  function startReview(practiseAnyway) {
    let ids = shuffle(dueItems()).slice(0, 15);
    if (!ids.length && practiseAnyway === true) ids = sample(Object.keys(S.srs).filter(itemExists), 12);
    if (!ids.length) { toast('Nothing to review yet. Finish a lesson first.'); return; }
    startSession({ title: 'Review', steps: ids.map(qForItem), mode: 'review' });
  }

  function startDrill(kind) {
    const learned = learnedWords();
    const words = learned.length >= 6 ? learned : [...LESSONS[5].words, ...LESSONS[6].words];
    let steps;
    if (kind === 'names') steps = sample(ALL_LETTER_IDS, 12).map((id, i) => qLetter(id, i % 2 ? 'name-glyph' : 'glyph-name'));
    else if (kind === 'sounds') steps = sample(ALL_LETTER_IDS, 12).map((id, i) => qLetter(id, i % 2 ? 'latin-glyph' : 'glyph-latin'));
    else if (kind === 'read') steps = sample(words, 10).map(w => qWord(w, 'read', words));
    else if (kind === 'meanings') steps = sample(words, 10).map((w, i) => qWord(w, i % 2 ? 'reverse' : 'meaning', words));
    else if (kind === 'spell') steps = sample(words.filter(w => lettersOf(w).length <= 7), 8).map(w => qWord(w, 'spell', words));
    const titles = { names: 'Letter names', sounds: 'Letter sounds', read: 'Reading', meanings: 'Meanings', spell: 'Spelling' };
    startSession({ title: titles[kind], steps, mode: 'drill' });
  }

  function startKeyPractice(k) {
    const key = KEY[k];
    const idx = sample(key.lines.map((_, i) => i), 8);
    const steps = idx.map((i, n) => qLine(k, i, ['phrase-meaning', 'word', 'meaning-phrase', 'order'][n % 4]));
    startSession({ title: key.title, steps, items: idx.map(i => `P:${k}:${i}`), mode: 'key' });
  }

  function startSpeed() {
    startSession({ title: 'Speed round', steps: [], mode: 'speed', timeLeft: 60, score: 0, misses: 0 });
  }

  function playerFrame(inner) {
    const s = SESSION;
    const pct = s.mode === 'speed' ? (s.timeLeft / 60) * 100 : Math.round((s.idx / Math.max(1, s.total)) * 100);
    return `<div class="player">
      <div class="player-top">
        <button class="icon-btn" id="quit" aria-label="Leave">${ICON.close}</button>
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><div style="width:${pct}%"></div></div>
        ${s.mode === 'speed' ? `<span class="timer" id="timer">${s.timeLeft}</span>` : ''}
      </div>
      <div class="player-body">${inner}</div>
    </div>`;
  }

  function renderStep() {
    const s = SESSION;
    if (!s) return;
    if (s.mode === 'speed') return renderSpeed();
    const step = s.queue[s.idx];
    if (!step) return finishSession();
    s.locked = false;
    let inner = '';
    if (step.t === 'teachLetter') inner = teachLetterHTML(step.id);
    else if (step.t === 'teachWord') inner = teachWordHTML(step.w);
    else if (step.t === 'teachLine') inner = teachLineHTML(step.k, step.i);
    else if (step.t === 'mc') inner = `<div class="q-label">${step.label}</div>${step.prompt}
        <div class="options ${step.optsCls || ''}">${step.options.map((o, i) => `<button class="opt ${(step.optsCls === 'glyphs') ? 'glyph' : ''} ${o.includes('class="ew"') ? 'word' : ''}" data-i="${i}">${o}</button>`).join('')}</div>`;
    else if (step.t === 'match') inner = matchHTML(step);
    else if (step.t === 'spell') inner = spellHTML(step);
    else if (step.t === 'order') inner = orderHTML(step);
    view.innerHTML = playerFrame(inner);
    $('#quit').onclick = () => history.back();
    const body = $('.player-body');
    if (step.t.startsWith('teach')) {
      body.insertAdjacentHTML('beforeend', `<div class="feedback"><button class="btn primary" id="next">Continue</button></div>`);
      $('#next').onclick = next;
      const replay = $('#replay', body);
      if (replay) replay.onclick = () => { $('.big-glyph', body).outerHTML = bigGlyph(step.id); };
    } else if (step.t === 'mc') {
      const btns = $$('.opt', body);
      btns.forEach(b => b.onclick = () => answerMC(step, +b.dataset.i, btns));
    } else if (step.t === 'match') mountMatch(step, body);
    else if (step.t === 'spell') mountSpell(step, body);
    else if (step.t === 'order') mountOrder(step, body);
    view.focus({ preventScroll: true });
  }

  function next() {
    if (!SESSION) return;
    SESSION.idx++;
    window.scrollTo(0, 0);
    renderStep();
  }

  function record(step, ok) {
    const s = SESSION;
    s.answered++;
    if (ok) { s.correct++; s.xp += 1; }
    else {
      s.mistakes++;
      if (!s.requeued.has(step)) {
        s.requeued.add(step);
        const again = Object.assign({}, step, { retry: true });
        if (again.t === 'mc') { // reshuffle the options for the second try
          const correct = again.options[again.answer];
          again.options = shuffle(again.options);
          again.answer = again.options.indexOf(correct);
        }
        if (again.tiles) again.tiles = shuffle(again.tiles);
        s.requeued.add(again);
        s.queue.push(again);
        s.total++;
      }
    }
    if (step.item && !s.graded.has(step.item)) {
      s.graded.add(step.item);
      if (s.mode === 'review') srsAnswer(step.item, ok);
      else if ((s.mode === 'drill' || s.mode === 'key') && S.srs[step.item] && (!ok || S.srs[step.item].d <= Date.now())) srsAnswer(step.item, ok);
    }
  }

  function feedback(ok, html) {
    const body = $('.player-body');
    body.insertAdjacentHTML('beforeend', `<div class="feedback ${ok ? 'good' : 'bad'}" role="alert">
      <div class="fb-title">${ok ? pick(['Correct!', 'Well done!', 'Exactly.', 'Yes!']) : 'Not quite'}</div>
      <div class="fb-text">${html || ''}</div>
      <button class="btn primary" id="next">Continue</button></div>`);
    $('#next').onclick = next;
    $('#next').focus({ preventScroll: true });
    $('.feedback').scrollIntoView({ block: 'end', behavior: 'smooth' });
  }

  function answerMC(step, i, btns) {
    if (SESSION.locked) return;
    SESSION.locked = true;
    const ok = i === step.answer;
    btns[i].classList.add(ok ? 'correct' : 'wrong');
    if (!ok) btns[step.answer].classList.add('correct');
    btns.forEach((b, j) => { b.disabled = true; if (j !== i && j !== step.answer) b.classList.add('dim'); });
    record(step, ok);
    feedback(ok, step.explain);
  }

  /* ---- teaching cards ---- */

  function teachLetterHTML(id) {
    const L = LETTER[id];
    return `<div class="teach">
      <div class="q-label">New letter</div>
      ${bigGlyph(id)}
      <button class="btn small" id="replay">Draw again</button>
      <h2>${L.name}${L.alt ? ` <span class="muted" style="font-size:1.1rem">(also ${L.alt})</span>` : ''}</h2>
      <div class="latin-big">writes ${L.latin.map(x => `“${x}”`).join(' or ')}</div>
      <div class="letter-facts facts">
        <div class="fact wide"><div class="k">Sound</div><div class="v">${esc(L.sound)}</div></div>
        <div class="fact wide"><div class="k">How to spot it</div><div class="v">${esc(L.hint)}</div></div>
      </div>
    </div>`;
  }

  function teachWordHTML(w) {
    const e = LEX.get(w);
    const occ = (OCC.get(w) || [])[0];
    return `<div class="teach">
      <div class="q-label">New word</div>
      <div class="word-glyphs">${glyphWord(w)}</div>
      ${breakdown(w)}
      <h2 class="en" style="font-weight:500">${esc(w)}</h2>
      <p style="font-size:1.25rem;margin:6px 0 14px">“${esc(e.m)}”</p>
      ${occ ? exampleHTML(occ.key, occ.line, w) : `<p class="muted small">From ${esc(e.srcs.join(', '))}</p>`}
    </div>`;
  }

  function teachLineHTML(k, i) {
    const [e, tr] = KEY[k].lines[i];
    const toks = tokenize(e);
    return `<div class="teach">
      <div class="q-label">${esc(KEY[k].title)} · line ${i + 1}</div>
      <div class="phrase-glyphs">${glyphLine(e)}</div>
      <div class="prompt-phrase" style="margin-bottom:6px">${esc(e)}</div>
      <p style="font-size:1.12rem">“${esc(tr)}”</p>
      <div class="letter-facts" style="grid-template-columns:1fr 1fr">
        ${toks.map(t => `<div class="fact"><div class="v en">${esc(t.raw)}</div><div class="k" style="text-transform:none;letter-spacing:0;font-size:.85rem">${esc(LEX.get(t.key) ? LEX.get(t.key).m : '')}</div></div>`).join('')}
      </div>
    </div>`;
  }

  function exampleHTML(k, i, w) {
    const [e, tr] = KEY[k].lines[i];
    const marked = tokenize(e).map(t => (t.key === w ? `<b>${esc(t.raw)}</b>` : esc(t.raw)) + esc(t.punct)).join(' ');
    return `<div class="example"><div class="src">${esc(KEY[k].title)} · line ${i + 1}</div><div class="enoch">${marked}</div><div class="tr">${esc(tr)}</div></div>`;
  }

  /* ---- match pairs ---- */

  function matchHTML(step) {
    const left = shuffle(step.pairs), right = shuffle(step.pairs);
    return `<div class="q-label">${step.label}</div><div class="q-title">Tap a pair</div>
      <div class="match">
        <div class="col">${left.map(p => `<button class="${step.aCls || ''}" data-side="a" data-id="${p.id}">${p.a}</button>`).join('')}</div>
        <div class="col">${right.map(p => `<button data-side="b" data-id="${p.id}">${p.b}</button>`).join('')}</div>
      </div>`;
  }
  function mountMatch(step, body) {
    let sel = null, left = step.pairs.length, missed = false;
    $$('.match button', body).forEach(b => b.onclick = () => {
      if (b.classList.contains('ok')) return;
      if (!sel || sel.dataset.side === b.dataset.side) {
        if (sel) sel.classList.remove('sel');
        sel = b; b.classList.add('sel');
        return;
      }
      if (sel.dataset.id === b.dataset.id) {
        [sel, b].forEach(x => { x.classList.remove('sel'); x.classList.add('ok'); x.disabled = true; });
        sel = null;
        if (--left === 0) {
          SESSION.answered++;
          if (missed) SESSION.mistakes++; else { SESSION.correct++; SESSION.xp += 2; }
          feedback(true, missed ? 'All matched.' : 'All matched on the first try.');
        }
      } else {
        missed = true;
        const a = sel;
        [a, b].forEach(x => x.classList.add('no'));
        setTimeout(() => [a, b].forEach(x => x.classList.remove('no', 'sel')), 450);
        sel = null;
      }
    });
  }

  /* ---- spell a word with glyph tiles ---- */

  function spellHTML(step) {
    const e = LEX.get(step.w);
    return `<div class="q-label">Write this word in Enochian</div>
      <div class="prompt-latin" style="margin-bottom:2px">${esc(step.w)}</div>
      <p class="muted" style="text-align:center">“${esc(e.m)}” · start on the right</p>
      <div class="answer-row rtl" id="answer" aria-label="Your answer"></div>
      <div class="tiles">${step.tiles.map((id, n) => `<button class="tile" data-n="${n}" data-id="${id}" aria-label="${LETTER[id].name}">${glyph(id)}</button>`).join('')}</div>
      <div style="margin-top:22px"><button class="btn primary block" id="check" disabled>Check</button></div>`;
  }
  function mountSpell(step, body) {
    const answer = $('#answer', body), check = $('#check', body);
    const chosen = [];
    const sync = () => {
      answer.innerHTML = chosen.map(b => `<button class="tile" data-n="${b.dataset.n}">${glyph(b.dataset.id)}</button>`).join('');
      $$('.tile', answer).forEach(t => t.onclick = () => {
        if (SESSION.locked) return;
        const k = chosen.findIndex(c => c.dataset.n === t.dataset.n);
        chosen[k].classList.remove('used');
        chosen.splice(k, 1);
        sync();
      });
      check.disabled = !chosen.length;
    };
    $$('.tiles .tile', body).forEach(b => b.onclick = () => {
      if (SESSION.locked || b.classList.contains('used')) return;
      b.classList.add('used');
      chosen.push(b);
      sync();
    });
    check.onclick = () => {
      if (SESSION.locked) return;
      SESSION.locked = true;
      const ok = chosen.map(c => c.dataset.id).join() === lettersOf(step.w).join();
      check.parentElement.remove();
      record(step, ok);
      feedback(ok, ok ? step.explain : `It is written <span style="font-size:30px;vertical-align:middle">${glyphWord(step.w)}</span><br>${step.explain}`);
    };
  }

  /* ---- put words in order ---- */

  function orderHTML(step) {
    const tr = KEY[step.k].lines[step.i][1];
    return `<div class="q-label">Put the words in order</div>
      <div class="prompt-english">“${esc(tr)}”</div>
      <div class="answer-row" id="answer" aria-label="Your answer"></div>
      <div class="tiles">${step.tiles.map((t, n) => `<button class="tile text" data-n="${n}">${esc(t.raw)}</button>`).join('')}</div>
      <div style="margin-top:22px"><button class="btn primary block" id="check" disabled>Check</button></div>`;
  }
  function mountOrder(step, body) {
    const answer = $('#answer', body), check = $('#check', body);
    const chosen = [];
    const sync = () => {
      answer.innerHTML = chosen.map(b => `<button class="tile text" data-n="${b.dataset.n}">${esc(step.tiles[b.dataset.n].raw)}</button>`).join('');
      $$('.tile', answer).forEach(t => t.onclick = () => {
        if (SESSION.locked) return;
        const k = chosen.findIndex(c => c.dataset.n === t.dataset.n);
        chosen[k].classList.remove('used');
        chosen.splice(k, 1);
        sync();
      });
      check.disabled = chosen.length !== step.tiles.length;
    };
    $$('.tiles .tile', body).forEach(b => b.onclick = () => {
      if (SESSION.locked || b.classList.contains('used')) return;
      b.classList.add('used');
      chosen.push(b);
      sync();
    });
    check.onclick = () => {
      if (SESSION.locked) return;
      SESSION.locked = true;
      const want = tokenize(KEY[step.k].lines[step.i][0]).map(t => t.key).join(' ');
      const got = chosen.map(c => step.tiles[c.dataset.n].key).join(' ');
      const ok = want === got;
      check.parentElement.remove();
      record(step, ok);
      feedback(ok, step.explain);
    };
  }

  /* ---- speed round ---- */

  function renderSpeed() {
    const s = SESSION;
    if (s.timeLeft <= 0) return finishSession();
    const id = pick(ALL_LETTER_IDS.filter(x => x !== s.last));
    s.last = id;
    const q = qLetter(id, 'glyph-latin');
    view.innerHTML = playerFrame(`<div class="q-label">Speed round · ${s.score} correct</div>${q.prompt}
      <div class="options glyphs">${q.options.map((o, i) => `<button class="opt" style="text-align:center;font-size:1.3rem" data-i="${i}">${o}</button>`).join('')}</div>`);
    $('#quit').onclick = () => history.back();
    $$('.opt').forEach(b => b.onclick = () => {
      if (s.locked) return;
      s.locked = true;
      const ok = +b.dataset.i === q.answer;
      b.classList.add(ok ? 'correct' : 'wrong');
      if (ok) s.score++; else s.misses++;
      setTimeout(() => { s.locked = false; if (SESSION === s) renderSpeed(); }, ok ? 180 : 650);
    });
    if (!s.timer) {
      s.timer = setInterval(() => {
        if (s.dead || SESSION !== s) { clearInterval(s.timer); return; }
        s.timeLeft--;
        const t = $('#timer'); if (t) t.textContent = s.timeLeft;
        const bar = $('.progress > div'); if (bar) bar.style.width = (s.timeLeft / 60 * 100) + '%';
        if (s.timeLeft <= 0) { clearInterval(s.timer); finishSession(); }
      }, 1000);
    }
  }

  /* ---- results ---- */

  function finishSession() {
    const s = SESSION;
    if (!s || s.finished) return;
    s.finished = true;
    let headline = 'Session complete', extra = '', starCount = 0;
    if (s.mode === 'speed') {
      const best = s.score > S.speedBest;
      if (best) S.speedBest = s.score;
      s.xp = s.score;
      headline = best && s.score ? 'New best!' : 'Time!';
      extra = `<p class="muted">${s.score} letters read in 60 seconds${s.misses ? `, ${s.misses} missed` : ''}. Best: ${S.speedBest}.</p>`;
    } else {
      const acc = s.answered ? s.correct / s.answered : 1;
      starCount = s.mistakes <= 1 ? 3 : acc >= 0.75 ? 2 : 1;
      if (s.mode === 'lesson') {
        const prev = S.lessons[s.lesson.id];
        S.lessons[s.lesson.id] = { stars: Math.max(starCount, prev ? prev.stars : 0), n: (prev ? prev.n : 0) + 1 };
        s.items.forEach(srsAdd);
        s.xp += 10 + (s.mistakes === 0 ? 5 : 0);
        headline = prev ? 'Lesson practised' : 'Lesson complete!';
        extra = `<p class="muted">${esc(s.lesson.title)}${prev ? '' : ' joins your review deck. It comes back tomorrow.'}</p>`;
      } else if (s.mode === 'review') {
        s.xp += 5;
        headline = 'Review done';
        const left = dueItems().length;
        extra = `<p class="muted">${left ? `${left} more ${left === 1 ? 'item is' : 'items are'} due.` : 'You are all caught up.'}</p>`;
      } else if (s.mode === 'key') {
        s.items.forEach(srsAdd);
        headline = 'Well recited';
        extra = '<p class="muted">These lines are now in your review deck.</p>';
      }
    }
    if (s.xp) addXP(s.xp);
    save();
    const acc = s.answered ? Math.round(100 * s.correct / s.answered) : 100;
    view.innerHTML = `<div class="done-screen">
      <div class="seal">${ICON.seal}</div>
      <h1>${headline}</h1>
      ${s.mode !== 'speed' ? `<div style="margin-top:10px">${stars(starCount)}</div>` : ''}
      ${extra}
      <div class="done-stats">
        <div class="stat"><b>+${s.xp}</b><span>XP</span></div>
        ${s.mode === 'speed' ? `<div class="stat"><b>${s.score}</b><span>correct</span></div>` : `<div class="stat"><b>${acc}%</b><span>accuracy</span></div>`}
        <div class="stat"><b>${todayXP()}/${S.settings.goal}</b><span>today</span></div>
      </div>
      <button class="btn primary block" id="done">Continue</button>
      ${s.mode === 'speed' ? '<button class="btn block" id="again" style="margin-top:10px">Play again</button>' : ''}
    </div>`;
    $('#done').onclick = () => { SESSION = null; history.back(); };
    const again = $('#again');
    if (again) again.onclick = () => { SESSION = null; startSpeedAgain(); };
  }
  function startSpeedAgain() {
    SESSION = { title: 'Speed round', queue: [], idx: 0, total: 0, mode: 'speed', timeLeft: 60, score: 0, misses: 0, xp: 0, graded: new Set(), requeued: new Set() };
    renderStep();
  }

  /* ================= Letters ================= */

  let scribeText = 'zacar od zamran';

  function viewLetters(sub) {
    const scribe = sub === 'scribe';
    view.innerHTML = `
      <header class="page-head">
        <div><h1>Letters</h1><div class="sub">${scribe ? 'Write anything in Enochian letters' : '21 letters, written right to left'}</div></div>
      </header>
      <div class="seg" role="group" aria-label="View">
        <button aria-pressed="${!scribe}" data-go="#letters">Alphabet</button>
        <button aria-pressed="${scribe}" data-go="#letters/scribe">Scribe</button>
      </div>
      <div id="letters-body" style="margin-top:16px"></div>`;
    $$('[data-go]').forEach(b => b.onclick = () => location.replace(b.dataset.go));
    if (scribe) viewScribe($('#letters-body'));
    else viewAlphabet($('#letters-body'));
  }

  function sortedLetters() {
    return S.settings.sort === 'dee' ? LETTERS.slice().sort((a, b) => a.dee - b.dee) : LETTERS;
  }

  function viewAlphabet(box) {
    const list = sortedLetters();
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">
        <div class="chips" role="group" aria-label="Order">
          <button class="chip" aria-pressed="${S.settings.sort !== 'dee'}" data-sort="az">English order</button>
          <button class="chip" aria-pressed="${S.settings.sort === 'dee'}" data-sort="dee">Dee's order</button>
        </div>
      </div>
      <div class="letter-grid">
        ${list.map(L => `<button class="ltile" data-id="${L.id}" aria-label="${L.name}, ${latinOf(L.id)}">
          <span class="dot ${level('L:' + L.id)}"></span>
          ${glyph(L.id)}<span class="nm">${L.name}</span><span class="lt">${latinOf(L.id)}</span></button>`).join('')}
      </div>
      <p class="muted small" style="margin-top:14px">Tap a letter to watch it drawn and to practise writing it. A gold dot means you are learning it, green means mastered.</p>`;
    $$('[data-sort]', box).forEach(b => b.onclick = () => { S.settings.sort = b.dataset.sort; save(); viewAlphabet(box); });
    $$('.ltile', box).forEach(b => b.onclick = () => openLetter(b.dataset.id));
  }

  function openLetter(id) {
    const list = sortedLetters();
    const pos = list.findIndex(l => l.id === id);
    const L = LETTER[id];
    const r = S.srs['L:' + id];
    openSheet(`<div class="letter-detail">
      <div id="glyph-area">${bigGlyph(id)}</div>
      <h2 id="sheet-title">${L.name}${L.alt ? ` <span class="muted" style="font-size:1.1rem">(${L.alt})</span>` : ''}</h2>
      <div class="letter-facts">
        <div class="fact"><div class="k">English</div><div class="v">${L.latin.join(', ')}</div></div>
        <div class="fact"><div class="k">In Dee's table</div><div class="v">${L.dee} of 21</div></div>
        <div class="fact wide"><div class="k">Sound</div><div class="v">${esc(L.sound)}</div></div>
        <div class="fact wide"><div class="k">How to spot it</div><div class="v">${esc(L.hint)}</div></div>
        <div class="fact wide"><div class="k">Your progress</div><div class="v">${!r ? 'Not learned yet' : r.b >= 4 ? 'Mastered' : `Learning (box ${r.b} of 6)`}</div></div>
      </div>
      <div class="detail-nav">
        <button class="icon-btn" id="prev-l" aria-label="Previous letter">${ICON.prev}</button>
        <button class="btn" id="replay">Replay</button>
        <button class="btn primary" id="trace">Trace it</button>
        <button class="icon-btn" id="next-l" aria-label="Next letter">${ICON.next}</button>
      </div>
    </div>`, body => {
      $('#prev-l', body).onclick = () => openLetter(list[(pos + list.length - 1) % list.length].id);
      $('#next-l', body).onclick = () => openLetter(list[(pos + 1) % list.length].id);
      $('#replay', body).onclick = () => { $('#glyph-area', body).innerHTML = bigGlyph(id); };
      $('#trace', body).onclick = () => mountTrace($('#glyph-area', body), id, $('#trace', body));
    });
  }

  /* Trace practice: draw over a faint guide; the score compares your ink with the letter's strokes. */
  function mountTrace(area, id, btn) {
    area.innerHTML = `<div class="trace-box">
        <svg viewBox="0 0 100 100" aria-label="Tracing area for ${LETTER[id].name}">
          <g class="guide">${GLYPHS[id].map(d => `<path d="${d}"/>`).join('')}</g>
          <g class="ink"></g>
        </svg>
      </div>
      <div class="trace-score" id="trace-score">Trace over the grey letter with your finger.</div>`;
    btn.textContent = 'Check';
    const replayBtn = $('#replay', area.parentElement);
    replayBtn.textContent = 'Clear';
    const svg = $('svg', area), ink = $('.ink', svg), score = $('#trace-score', area);
    let strokes = [], cur = null;
    const pt = e => {
      const r = svg.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100];
    };
    const draw = () => {
      ink.innerHTML = strokes.map(s => `<path d="M${s.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L')}"/>`).join('');
    };
    svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); cur = [pt(e)]; strokes.push(cur); draw(); e.preventDefault(); });
    svg.addEventListener('pointermove', e => { if (!cur) return; cur.push(pt(e)); draw(); e.preventDefault(); });
    const end = () => { cur = null; };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    replayBtn.onclick = () => { strokes = []; draw(); score.textContent = 'Trace over the grey letter with your finger.'; score.className = 'trace-score'; };
    btn.onclick = () => {
      const guide = [];
      $$('.guide path', svg).forEach(p => {
        const len = p.getTotalLength();
        for (let d = 0; d <= len; d += 2) { const q = p.getPointAtLength(d); guide.push([q.x, q.y]); }
      });
      const ink = [];
      for (const s of strokes) {
        for (let i = 0; i < s.length; i++) {
          ink.push(s[i]);
          if (i) { // fill gaps between fast pointer samples
            const [a, b] = [s[i - 1], s[i]];
            const steps = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5);
            for (let k = 1; k < steps; k++) ink.push([a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps]);
          }
        }
      }
      if (ink.length < 5) { score.textContent = 'Draw the letter first.'; score.className = 'trace-score bad'; return; }
      const near = (p, set, r) => set.some(q => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 <= r * r);
      const coverage = guide.filter(p => near(p, ink, 8)).length / guide.length;
      const precision = ink.filter(p => near(p, guide, 10)).length / ink.length;
      const pct = Math.round(100 * Math.min(coverage, (coverage + precision) / 2));
      const good = pct >= 70;
      score.textContent = `${pct}% · ${pct >= 85 ? 'Beautifully written!' : good ? 'Well written.' : coverage < 0.7 ? 'Cover more of the letter.' : 'Stay closer to the guide.'}`;
      score.className = 'trace-score ' + (good ? 'good' : 'bad');
      if (good) { addXP(1); save(); }
    };
  }

  function viewScribe(box) {
    box.innerHTML = `
      <div class="card scribe-out" aria-live="polite"><div class="eline" id="scribe-out"></div></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin:12px 2px 8px;gap:10px;flex-wrap:wrap">
        <label class="toggle"><input type="checkbox" id="scribe-latin" ${S.settings.scribeLatin ? 'checked' : ''}> Show English letters</label>
        <span class="muted small">Reads right to left</span>
      </div>
      <textarea class="scribe-input" id="scribe-in" rows="2" autocapitalize="none" autocomplete="off" spellcheck="false" aria-label="Text to write in Enochian">${esc(scribeText)}</textarea>
      <div class="section-title">Enochian keyboard</div>
      <div class="keyboard">
        ${LETTERS.map(L => `<button data-ch="${L.latin[0].toLowerCase()}" aria-label="${L.name}">${glyph(L.id)}<small>${L.latin[0]}</small></button>`).join('')}
        <button class="wide-3" data-ch=" ">Space</button>
        <button class="wide" data-ch="back" aria-label="Delete">⌫ Delete</button>
        <button class="wide" data-ch="clear">Clear</button>
      </div>
      <p class="muted small" style="margin-top:14px">C and K both use Veh; I, J and Y use Gon; U, V and W use Van. Numbers and punctuation are left out. Enochian has no capital letters.</p>`;
    const input = $('#scribe-in', box), out = $('#scribe-out', box);
    const render = () => {
      scribeText = input.value;
      const words = scribeText.toLowerCase().split(/[^a-z]+/).filter(Boolean);
      out.innerHTML = words.length
        ? words.map(w => `<span class="w">${glyphWord(w)}${S.settings.scribeLatin ? `<span class="en">${esc(w)}</span>` : ''}</span>`).join('')
        : '<span class="muted" style="font-size:1rem">Type below or use the Enochian keyboard.</span>';
    };
    input.addEventListener('input', render);
    $('#scribe-latin', box).onchange = e => { S.settings.scribeLatin = e.target.checked; save(); render(); };
    $$('.keyboard button', box).forEach(b => b.onclick = () => {
      const ch = b.dataset.ch;
      if (ch === 'back') input.value = input.value.slice(0, -1);
      else if (ch === 'clear') input.value = '';
      else input.value += ch;
      render();
    });
    render();
  }

  /* ================= Practice ================= */

  function viewPractice() {
    const due = dueItems().length;
    const total = Object.keys(S.srs).filter(itemExists).length;
    const nextDue = Object.values(S.srs).map(r => r.d).filter(d => d > Date.now()).sort((a, b) => a - b)[0];
    const lettersMastered = ALL_LETTER_IDS.filter(id => level('L:' + id) === 'mastered').length;
    const lettersKnown = ALL_LETTER_IDS.filter(id => S.srs['L:' + id]).length;
    const words = learnedWords();
    const wordsMastered = words.filter(w => level('W:' + w) === 'mastered').length;
    const lines = Object.keys(S.srs).filter(id => id.startsWith('P:') && itemExists(id)).length;
    const when = d => {
      const h = Math.round((d - Date.now()) / 3600000);
      return h < 1 ? 'within the hour' : h < 24 ? `in about ${h} hour${h === 1 ? '' : 's'}` : `in ${Math.round(h / 24)} day${Math.round(h / 24) === 1 ? '' : 's'}`;
    };
    view.innerHTML = `
      <header class="page-head"><div><h1>Practice</h1><div class="sub">Spaced review keeps what you learn</div></div></header>
      <section class="card">
        <h2>${due ? `${due} ${due === 1 ? 'item' : 'items'} to review` : total ? 'All caught up' : 'No reviews yet'}</h2>
        <p class="muted" style="margin-top:6px">${due ? 'Items you have learned come back just before you would forget them.' : total ? `Your next review is ready ${when(nextDue)}.` : 'Finish a lesson on the Learn tab and its letters and words start coming back here.'}</p>
        ${due ? '<button class="btn primary block" id="review">Start review</button>' : total ? '<button class="btn block" id="anyway">Practise anyway</button>' : '<a class="btn primary block" href="#learn">Go to lessons</a>'}
        <div class="mastery-row"><span>Letters</span><span class="muted">${lettersMastered} mastered · ${lettersKnown}/21 learned</span></div>
        <div class="meter"><div style="width:${lettersKnown / 21 * 100}%"></div></div>
        <div class="mastery-row"><span>Words</span><span class="muted">${wordsMastered} mastered · ${words.length}/${WORDS.length} learned</span></div>
        <div class="meter"><div style="width:${words.length / WORDS.length * 100}%"></div></div>
        <div class="mastery-row"><span>Lines of the Keys</span><span class="muted">${lines}/${KEYS.reduce((n, k) => n + k.lines.length, 0)} learned</span></div>
      </section>
      <div class="section-title">Drills</div>
      <div class="drill-list">
        <button class="drill" data-drill="names"><span class="ic">${glyph('tal')}</span><span><b>Letter names</b><span>Un, Pa, Veh… match glyph and name</span></span></button>
        <button class="drill" data-drill="sounds"><span class="ic">${glyph('pa')}</span><span><b>Letter sounds</b><span>Which English letter does each one write?</span></span></button>
        <button class="drill" data-drill="read"><span class="ic">${glyph('ceph')}</span><span><b>Reading</b><span>Read whole words, right to left</span></span></button>
        <button class="drill" data-drill="meanings"><span class="ic">${glyph('med')}</span><span><b>Meanings</b><span>${words.length >= 6 ? 'Words you have learned' : 'Words from the first lessons'}</span></span></button>
        <button class="drill" data-drill="spell"><span class="ic">${glyph('graph')}</span><span><b>Spelling</b><span>Write words with glyph tiles</span></span></button>
        <button class="drill" id="speed"><span class="ic">${glyph('gisg')}</span><span><b>Speed round</b><span>60 seconds of letters · best ${S.speedBest}</span></span></button>
      </div>`;
    const rv = $('#review'); if (rv) rv.onclick = () => startReview();
    const an = $('#anyway'); if (an) an.onclick = () => startReview(true);
    $$('[data-drill]').forEach(b => b.onclick = () => startDrill(b.dataset.drill));
    $('#speed').onclick = startSpeed;
  }

  /* ================= Keys ================= */

  function viewKeys() {
    view.innerHTML = `
      <header class="page-head"><div><h1>The Keys</h1><div class="sub">Dee's Calls, with his own English</div></div></header>
      <p>In the spring of 1584 in Kraków, Kelley dictated the Calls (or Keys) letter by letter, and the angels then gave their English meaning. Eighteen Calls and the Call of the Thirty Aethyrs make up Dee's “48 Claves Angelicae”. Here are the first three.</p>
      ${KEYS.map(k => `<a class="card key-card" href="#keys/${k.n}">
        <div class="num">Key ${k.n} · ${k.lines.length} lines</div>
        <h3>${esc(k.title)}</h3>
        <div class="muted">${esc(k.blurb)}</div>
        <div class="first">${esc(k.lines[0][0])} …</div>
        ${glyphLine(k.lines[0][0])}
      </a>`).join('')}`;
  }

  function viewKey(n) {
    const k = KEY[n];
    if (!k) { location.replace('#keys'); return; }
    const showG = S.settings.glyphs, showE = S.settings.english;
    view.innerHTML = `
      <header class="page-head">
        <div style="display:flex;align-items:center;gap:6px">
          <a class="icon-btn" href="#keys" aria-label="All Keys">${ICON.back}</a>
          <div><h1 style="font-size:1.7rem">${esc(k.title)}</h1><div class="sub">Tap any word for its meaning</div></div>
        </div>
      </header>
      <div class="reader-tools">
        <label class="toggle"><input type="checkbox" id="t-glyphs" ${showG ? 'checked' : ''}> Enochian letters</label>
        <label class="toggle"><input type="checkbox" id="t-english" ${showE ? 'checked' : ''}> English</label>
      </div>
      <section class="card" style="padding:4px 14px">
        ${k.lines.map(([e, tr], i) => `<div class="kline">
          <span class="num">${i + 1}</span>
          ${showG ? glyphLine(e) : ''}
          <div class="enoch">${tokenize(e).map(t => `<button class="wbtn" data-w="${t.key}">${esc(t.raw)}</button>${esc(t.punct)}`).join(' ')}</div>
          <div class="tr ${showE ? '' : 'hidden-tr'}" ${showE ? '' : 'role="button" tabindex="0"'}><span>${esc(tr)}</span></div>
        </div>`).join('')}
      </section>
      <button class="btn primary block" id="practise-key" style="margin-top:16px">Practise this Key</button>
      <p class="muted small" style="margin-top:12px">Spellings follow the usual modern transcription of Dee's manuscripts; editions differ in small details. The English is Dee's own, received with the Call.</p>`;
    $('#t-glyphs').onchange = e => { S.settings.glyphs = e.target.checked; save(); viewKey(n); };
    $('#t-english').onchange = e => { S.settings.english = e.target.checked; save(); viewKey(n); };
    $$('.hidden-tr').forEach(el => {
      const reveal = () => el.classList.remove('hidden-tr');
      el.onclick = reveal;
      el.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') reveal(); };
    });
    $$('.wbtn').forEach(b => b.onclick = () => openWord(b.dataset.w));
    $('#practise-key').onclick = () => startKeyPractice(n);
  }

  /* ================= Words ================= */

  let wordQuery = '', wordFilter = 'all';

  function viewWords() {
    view.innerHTML = `
      <header class="page-head"><div><h1>Words</h1><div class="sub">${WORDS.length} words with Dee's meanings</div></div></header>
      <div class="search">${ICON.search}<input type="search" id="wq" placeholder="Search Enochian or English" value="${esc(wordQuery)}" aria-label="Search words" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
      <div class="chips" role="group" aria-label="Filter">
        ${[['all', 'All'], ['1', 'Key 1'], ['2', 'Key 2'], ['3', 'Key 3'], ['other', 'Other Calls'], ['mine', 'Learned']].map(([v, l]) =>
          `<button class="chip" data-f="${v}" aria-pressed="${wordFilter === v}">${l}</button>`).join('')}
      </div>
      <ul class="word-list" id="wlist"></ul>`;
    const input = $('#wq');
    input.addEventListener('input', () => { wordQuery = input.value; renderWordList(); });
    $$('[data-f]').forEach(b => b.onclick = () => {
      wordFilter = b.dataset.f;
      $$('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b));
      renderWordList();
    });
    renderWordList();
  }

  function renderWordList() {
    const q = wordQuery.trim().toLowerCase();
    const list = WORDS.filter(e => {
      if (wordFilter === 'mine' && !S.srs['W:' + e.w]) return false;
      if (wordFilter === 'other' && e.keys.length) return false;
      if (/^\d$/.test(wordFilter) && !e.keys.includes(+wordFilter)) return false;
      return !q || e.w.includes(q) || e.m.toLowerCase().includes(q);
    });
    const ul = $('#wlist');
    ul.innerHTML = list.length ? list.map(e => `<li><button class="wrow" data-w="${e.w}">
        <span class="lhs"><span class="en">${esc(e.w)}</span>${S.srs['W:' + e.w] ? `<span class="tag">${level('W:' + e.w) === 'mastered' ? 'MASTERED' : 'LEARNING'}</span>` : ''}<br><span class="mean">${esc(e.m)}</span></span>
        ${glyphWord(e.w)}</button></li>`).join('')
      : `<li class="empty">${wordFilter === 'mine' && !learnedWords().length ? 'Words you learn in lessons appear here.' : 'No words match.'}</li>`;
    $$('.wrow', ul).forEach(b => b.onclick = () => openWord(b.dataset.w));
  }

  function openWord(w) {
    const e = LEX.get(w);
    if (!e) { toast(`“${w}” is not in the word list yet.`); return; }
    const occ = OCC.get(w) || [];
    const inDeck = !!S.srs['W:' + w];
    openSheet(`<div class="word-detail">
      <div class="word-glyphs">${glyphWord(w)}</div>
      ${breakdown(w)}
      <h2 id="sheet-title" class="en">${esc(w)}</h2>
      <div class="meaning">“${esc(e.m)}”</div>
      <p class="muted small">${esc(e.srcs.join(' · '))}</p>
      ${occ.slice(0, 3).map(o => exampleHTML(o.key, o.line, w)).join('')}
      ${occ.length > 3 ? `<p class="muted small" style="margin-top:8px">…and ${occ.length - 3} more places in the Keys.</p>` : ''}
      <button class="btn ${inDeck ? '' : 'primary'} block" id="deck" style="margin-top:16px" ${inDeck ? 'disabled' : ''}>${inDeck ? `In your review deck · ${level('W:' + w) === 'mastered' ? 'mastered' : 'learning'}` : 'Add to my review deck'}</button>
    </div>`, body => {
      const b = $('#deck', body);
      if (!inDeck) b.onclick = () => {
        srsAdd('W:' + w);
        S.srs['W:' + w].d = Date.now(); // review it soon
        save();
        b.disabled = true; b.classList.remove('primary');
        b.textContent = 'Added to your review deck';
        if (location.hash === '#words') renderWordList();
      };
    });
  }

  /* ================= About & settings ================= */

  function openAbout() {
    openSheet(`<div class="prose">
      <h2 id="sheet-title">About Enochian</h2>
      <p>Enochian, which Dee called the Angelical or Adamical language, was recorded by the scholar <b>John Dee</b> and the scryer <b>Edward Kelley</b> between 1582 and 1589. Kelley described letters and words shown to him by angels in a crystal; Dee wrote them down. Dee believed it was the language Adam spoke in Paradise, last known to the patriarch Enoch.</p>
      <h3>The script</h3>
      <p>The alphabet has 21 letters, written <b>from right to left</b>, with no capitals. Each letter has a name, such as Un, Pa and Veh. Dee received the letters in 1583 in a fixed order, starting Pa, Veh, Ged, Gal; you can sort the alphabet that way on the Letters tab.</p>
      <h3>Saying the words</h3>
      <p>Nobody knows exactly how Dee and Kelley pronounced Enochian. A simple approach is to sound every letter, with vowels as in Latin: <i>a</i> as in father, <i>e</i> as in they, <i>i</i> as in machine, <i>o</i> as in note, <i>u</i> as in rule.</p>
      <p>The Golden Dawn tradition of the late 1800s adds vowels between clusters of consonants and often says Z as “zod”, so <i>Zacar</i> becomes “Zod-ah-kar” and <i>Zamran</i> “Zod-am-ran”.</p>
      <h3>Where the words come from</h3>
      <p>The meanings in this app are Dee's own English, given with the Calls in 1584. They are collected in Donald Laycock's <i>The Complete Enochian Dictionary</i> (1978). Dee's papers are in the British Library (Sloane MSS 3188 and 3191, Cotton Appendix XLVI). The vocabulary is small: almost everything known comes from the Calls.</p>
      <p class="note">The letter drawings were made for this app after the tables in Dee's manuscripts. Letter shapes, spellings and pronunciations vary between sources; treat this app as a starting point.</p>

      <h3>Settings</h3>
      <div class="settings-row"><span>Theme</span>
        <div class="seg" role="group" aria-label="Theme">${['system', 'light', 'dark'].map(t => `<button data-theme="${t}" aria-pressed="${S.settings.theme === t}">${cap(t)}</button>`).join('')}</div></div>
      <div class="settings-row"><span>Daily goal</span>
        <div class="seg" role="group" aria-label="Daily goal">${[10, 30, 50].map(g => `<button data-goal="${g}" aria-pressed="${S.settings.goal === g}">${g} XP</button>`).join('')}</div></div>

      <h3>Back up your progress</h3>
      <div class="backup">
        <p class="small muted">Your progress is stored on this device. Copy this code somewhere safe, or paste a code here to restore.</p>
        <textarea id="code" aria-label="Progress code" spellcheck="false"></textarea>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
          <button class="btn small" id="copy-code">Copy code</button>
          <button class="btn small" id="share-code" ${window.EnochianAndroid ? '' : 'hidden'}>Share code</button>
          <button class="btn small" id="load-code">Restore from code</button>
          <button class="btn small" id="reset" style="margin-left:auto;color:var(--bad)">Erase progress</button>
        </div>
      </div>
      <p class="muted small" style="margin-top:20px">Fonts: EB Garamond and Atkinson Hyperlegible, SIL Open Font License.</p>
    </div>`, body => {
      const code = $('#code', body);
      const encode = () => 'ENOCH1:' + btoa(unescape(encodeURIComponent(JSON.stringify(S))));
      code.value = encode();
      $$('[data-theme]', body).forEach(b => b.onclick = () => {
        S.settings.theme = b.dataset.theme; save(); applyTheme();
        $$('[data-theme]', body).forEach(x => x.setAttribute('aria-pressed', x === b));
      });
      $$('[data-goal]', body).forEach(b => b.onclick = () => {
        S.settings.goal = +b.dataset.goal; save();
        $$('[data-goal]', body).forEach(x => x.setAttribute('aria-pressed', x === b));
      });
      $('#copy-code', body).onclick = () => {
        code.value = encode();
        if (window.EnochianAndroid) { window.EnochianAndroid.copyText(code.value); toast('Code copied'); return; }
        code.select();
        const done = () => toast('Code copied');
        if (navigator.clipboard) navigator.clipboard.writeText(code.value).then(done, () => { document.execCommand('copy'); done(); });
        else { document.execCommand('copy'); done(); }
      };
      $('#share-code', body).onclick = () => window.EnochianAndroid && window.EnochianAndroid.shareText(encode());
      $('#load-code', body).onclick = () => {
        try {
          const raw = code.value.trim();
          if (!raw.startsWith('ENOCH1:')) throw new Error('prefix');
          const data = JSON.parse(decodeURIComponent(escape(atob(raw.slice(7)))));
          if (!data || data.v !== 1) throw new Error('version');
          const d = defaults();
          S = Object.assign(d, data, { settings: Object.assign(d.settings, data.settings || {}) });
          save(); applyTheme();
          toast('Progress restored');
          closeSheet(route);
        } catch (e) { toast('That code could not be read.'); }
      };
      const reset = $('#reset', body);
      reset.onclick = () => {
        if (reset.dataset.armed) {
          const theme = S.settings.theme;
          S = defaults(); S.settings.theme = theme; save();
          toast('Progress erased');
          closeSheet(route);
        } else {
          reset.dataset.armed = '1';
          reset.textContent = 'Tap again to erase';
          setTimeout(() => { delete reset.dataset.armed; reset.textContent = 'Erase progress'; }, 3000);
        }
      };
    });
  }

  /* ================= start ================= */

  if (!location.hash) history.replaceState(null, '', '#learn');
  route();
})();
