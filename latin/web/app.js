/* Latin tutor: lessons, spaced review, grammar tables, graded texts and a word list. */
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
    // A laurel wreath, open at the top.
    seal: (() => {
      const leaves = [];
      for (const side of [-1, 1]) for (let k = 0; k < 8; k++) {
        const a = Math.PI / 2 + side * (0.22 + k * 0.335);
        const x = 50 + 36 * Math.cos(a), y = 50 + 36 * Math.sin(a);
        for (const lean of [-1, 1]) leaves.push(`<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a * 180 / Math.PI + side * 90 + lean * 32).toFixed(0)})" d="M0 0 Q7 -5 15 0 Q7 5 0 0z"/>`);
      }
      return `<svg viewBox="0 0 100 100" aria-hidden="true"><g class="leaves">${leaves.join('')}</g><path d="M42 85.5 A36 36 0 0 1 28 21.5 M58 85.5 A36 36 0 0 0 72 21.5"/></svg>`;
    })(),
  };
  const stars = n => `<span class="stars" aria-label="${n} of 3 stars">${[1, 2, 3].map(i => ICON.star(i <= n)).join('')}</span>`;

  /* ================= content indexes ================= */

  const G = Grammar;
  const SOUND = Object.fromEntries(SOUNDS.map(s => [s.id, s]));
  const TEXT = Object.fromEntries(TEXTS.map(t => [t.n, t]));
  const LESSON = Object.fromEntries(LESSONS.map(l => [l.id, l]));

  const tokenize = text => text.split(/\s+/).map(chunk => {
    const m = chunk.match(/^([^\p{L}]*)([\p{L}]+)(.*)$/u);
    return m && { pre: m[1], raw: m[2], punct: m[3], key: m[2].toLowerCase() };
  }).filter(Boolean);

  const LEX = new Map(LEXICON.map(row => [row[0], { w: row[0], m: row[1], pos: row[2], row }]));
  const WORDS = [...LEX.values()].sort((a, b) => G.plain(a.w).localeCompare(G.plain(b.w)));

  /* Texts, word by word: LINES['1:0'] = [{raw, pre, punct, key, gloss, lemma}] */
  const LINES = {};
  const OCC = new Map();
  for (const t of TEXTS) t.lines.forEach(([la, , gl], i) => {
    const glosses = gl.split('|');
    LINES[`${t.n}:${i}`] = tokenize(la).map((tok, j) => {
      const [gloss, forced] = glosses[j].split('@');
      const lemma = forced || G.lookup(tok.raw, true)[0].lemma;
      if (!OCC.has(lemma)) OCC.set(lemma, []);
      const list = OCC.get(lemma);
      if (!list.some(o => o.t === t.n && o.i === i)) list.push({ t: t.n, i });
      return Object.assign(tok, { gloss, lemma });
    });
  });
  const lineOf = (t, i) => LINES[`${t}:${i}`];

  /* Two meanings clash if they share a sense, so one can't be a wrong answer for the other. */
  const senses = m => m.toLowerCase().replace(/\(.*?\)/g, '').split(/[,;]/)
    .map(x => x.replace(/\b(the|a|an|of|to|in|by|with)\b/g, '').replace(/[^a-z]/g, '')).filter(Boolean);
  const clash = (a, b) => { const A = senses(a), B = senses(b); return a === b || A.some(x => B.includes(x)); };

  /* ================= word rendering ================= */

  /* No lang="la" on Latin text: it makes EB Garamond draw every u as v. */
  const la = s => `<span class="en">${esc(s)}</span>`;
  const caps = s => `<span class="caps" aria-hidden="true">${esc(G.inscription(s))}</span>`;
  const stressed = (w, at) => {
    const { parts, stress } = G.syllables(w);
    const n = at === undefined ? stress : at;
    return parts.map((p, i) => (i === n && parts.length > 1 ? `<b>${esc(p.toUpperCase())}</b>` : esc(p))).join('·');
  };
  const breakdown = w => `<div class="syll" aria-label="Syllables, stress in capitals">${stressed(w)}</div>`;

  function nounTable(row) {
    const f = G.nounForms(row);
    const nums = Object.keys(f);
    return `<table class="forms"><thead><tr><th></th>${nums.map(n => `<th scope="col">${cap(G.NUM_NAME[n])}</th>`).join('')}</tr></thead><tbody>
      ${G.CASES.map(c => `<tr><th scope="row">${cap(G.CASE_NAME[c])}</th>${nums.map(n => `<td class="form">${esc(f[n][c])}</td>`).join('')}</tr>`).join('')}
    </tbody></table>`;
  }
  function adjTable(row) {
    const f = G.adjForms(row);
    return ['sg', 'pl'].map(n => `<table class="forms three"><caption>${cap(G.NUM_NAME[n])}</caption><thead><tr><th></th>${['m', 'f', 'n'].map(g => `<th scope="col"><abbr title="${G.GENDER_NAME[g]}">${g}.</abbr></th>`).join('')}</tr></thead><tbody>
      ${G.CASES.map(c => `<tr><th scope="row"><abbr title="${G.CASE_NAME[c]}">${cap(c)}.</abbr></th>${['m', 'f', 'n'].map(g => `<td class="form">${esc(f[g][n][c])}</td>`).join('')}</tr>`).join('')}
    </tbody></table>`).join('');
  }
  function verbTable(row, tense) {
    return `<table class="forms verb"><tbody>${G.verbForms(row)[tense].map((x, p) =>
      `<tr><td class="form">${esc(x)}</td><td class="muted">${esc(G.verbEnglish(row, tense, p))}</td></tr>`).join('')}</tbody></table>`;
  }
  function tableHTML([w, tense]) {
    const row = LEX.get(w).row;
    const body = row[2] === 'n' ? nounTable(row) : row[2] === 'a' ? adjTable(row) : verbTable(row, tense || 'pres');
    return `<div class="table-card"><div class="table-head">${la(w)} <span class="muted">${esc(row[1])}${row[2] === 'v' ? ' · ' + G.TENSE_NAME[tense || 'pres'] : ''}</span></div>${body}</div>`;
  }

  /* ================= saved progress ================= */

  const STORE = 'latin.v1';
  const defaults = () => ({
    v: 1, xp: 0, streak: 0, lastDay: null, daily: { day: null, xp: 0 },
    lessons: {}, srs: {}, speedBest: 0,
    settings: { theme: 'system', goal: 30, caps: false, english: true },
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
    if (kind === 'S') return !!SOUND[a];
    if (kind === 'W') return LEX.has(a);
    if (kind === 'P') return !!(TEXT[a] && TEXT[a].lines[b]);
    if (kind === 'G') return !!(LESSON[a] && LESSON[a].quiz);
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
    const tab = { learn: 'learn', grammar: 'grammar', practice: 'practice', read: 'read', words: 'words' }[name] || 'learn';
    $$('.tabbar a').forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    switch (name) {
      case 'grammar': viewGrammar(arg); break;
      case 'practice': viewPractice(); break;
      case 'read': arg ? viewText(+arg) : viewTexts(); break;
      case 'words': viewWords(); break;
      case 'session': if (SESSION) renderStep(); else location.replace('#learn'); break;
      default: viewLearn();
    }
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  /* ================= Learn ================= */

  function lessonPreview(l) {
    if (l.kind === 'sounds') return `<span class="en">${l.sounds.map(s => esc(SOUND[s].show.split(' ')[0])).join(' · ')}</span>`;
    if (l.kind === 'words') return `<span class="en">${l.words.slice(0, 4).join(' · ')}${l.words.length > 4 ? ' …' : ''}</span>`;
    if (l.kind === 'text') return `<span class="en">${esc(TEXT[l.text].lines[l.from - 1][0].replace(/[,;.:]$/, ''))} …</span>`;
    const t = l.cards.find(c => c.table);
    if (l.note || !t) return `<span class="en">${esc(l.note || '')}</span>`;
    const row = LEX.get(t.table[0]).row;
    const f = row[2] === 'v' ? G.verbForms(row)[t.table[1]] : row[2] === 'n' ? Object.values(G.nounForms(row).sg) : ['m', 'f', 'n'].map(g => G.adjForms(row)[g].sg.nom);
    return `<span class="en">${[...new Set(f)].slice(0, 3).map(esc).join(' · ')} …</span>`;
  }
  const KIND_LABEL = { sounds: 'Sounds', words: 'Words', grammar: 'Grammar', text: 'Reading' };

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
    const done = LESSONS.filter(l => S.lessons[l.id]).length;
    view.innerHTML = `
      <section class="card hero">
        <div class="hero-row">
          <div>
            <h1>Latin</h1>
            <div class="title-caps">${caps('Lingua Latīna')}</div>
          </div>
          <button class="icon-btn" id="about-btn" aria-label="About this app and settings">${ICON.info}</button>
        </div>
        <p class="muted small" style="margin-top:8px">The language of ancient Rome, from your first word to the first lines of the Aeneid.</p>
        <div class="stats">
          <div class="stat"><b>${streak()}</b><span>day streak</span></div>
          <div class="stat"><b>${S.xp}</b><span>total XP</span></div>
          <div class="stat"><b>${learnedWords().length}</b><span>words met</span></div>
        </div>
        ${goalBar()}
      </section>
      ${due ? `
      <button class="card due-card" id="review-btn" style="width:100%;text-align:left">
        <span class="count">${due}</span>
        <span class="grow"><b>Review is ready</b><br><span class="muted small">${due === 1 ? 'One item is' : due + ' items are'} due. Keep them fresh.</span></span>
        <span class="btn primary small">Review</span>
      </button>` : ''}
      <div class="section-title">Your course · ${done} of ${LESSONS.length} done</div>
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
    $$('[data-lesson]').forEach(b => b.onclick = () => startLesson(LESSON[b.dataset.lesson]));
  }

  /* ================= question builders ================= */

  function mc(fields, correct, wrong) {
    const opts = shuffle([correct, ...wrong]);
    return Object.assign({ t: 'mc', options: opts, answer: opts.indexOf(correct) }, fields);
  }

  /* Up to n wrong answers from `list` whose text differs from the right one and from each other. */
  function distinct(list, right, n) {
    const seen = new Set([right]), out = [];
    for (const x of shuffle(list)) {
      if (out.length >= n) break;
      if (!seen.has(x)) { seen.add(x); out.push(x); }
    }
    return out;
  }

  function qSound(id, kind) {
    const s = SOUND[id];
    const [w, right, ...wrong] = s.quiz;
    const item = 'S:' + id;
    const explain = `${la(w)} is said <b>${esc(right)}</b>.<br><span class="muted">${esc(s.say)}</span>`;
    if (kind === 'rule') {
      return mc({ item, label: 'How did the Romans say this?', prompt: `<div class="prompt-caps">${esc(s.show)}</div>`, explain: esc(s.say) },
        esc(s.say), sample(SOUNDS.filter(x => x.id !== id), 2).map(x => esc(x.say)));
    }
    return mc({ item, label: 'How did the Romans say this word?', prompt: `<div class="prompt-text">${esc(w)}</div>`, explain }, esc(right), wrong.map(esc));
  }

  function wordDistractors(w, pool, n) {
    const e = LEX.get(w);
    const out = [];
    const take = list => {
      for (const c of shuffle(list)) {
        if (out.length >= n) return;
        if (c.w !== w && !clash(c.m, e.m) && !out.some(o => clash(o.m, c.m))) out.push(c);
      }
    };
    take(pool.map(x => LEX.get(x)).filter(Boolean));
    take(WORDS.filter(c => c.pos === e.pos));
    take(WORDS);
    return out;
  }

  function qWord(w, kind, pool = []) {
    const e = LEX.get(w);
    const item = 'W:' + w;
    const dict = G.dictionaryForm(e.row);
    const explain = `${la(w)} means “${esc(e.m)}”.${dict ? `<br><span class="muted small">${esc(dict)}</span>` : ''}`;
    switch (kind) {
      case 'reverse':
        return mc({ item, label: 'Which word means…', prompt: `<div class="prompt-text" style="font-size:1.7rem">“${esc(e.m)}”</div>`, explain },
          la(w), wordDistractors(w, pool, 3).map(d => la(d.w)));
      case 'spell': {
        const letters = [...w];
        const have = new Set(G.plain(w));
        const extra = sample([...'abcdefgilmnopqrstuv'].filter(c => !have.has(c)), Math.max(2, 6 - letters.length));
        return { t: 'spell', item, w, tiles: shuffle([...letters, ...extra]), explain };
      }
      default: // meaning
        return mc({ item, label: 'What does this word mean?', prompt: `<div class="prompt-text">${esc(w)}</div>`, explain },
          esc(e.m), wordDistractors(w, pool, 3).map(d => esc(d.m)));
    }
  }
  const canSpell = w => w.length >= 3 && w.length <= 9;

  /* ---- grammar questions ---- */

  const IRREGULAR_PLURAL = { man: 'men', woman: 'women', wolf: 'wolves', foot: 'feet' };
  const plural = s => IRREGULAR_PLURAL[s] || (/[^aeiou]y$/.test(s) ? s.slice(0, -1) + 'ies' : /(s|x|ch|sh)$/.test(s) ? s + 'es' : s + 's');
  const CASE_ENGLISH = {
    nom: x => `the ${x} (subject)`, gen: x => `of the ${x}`, dat: x => `to or for the ${x}`,
    acc: x => `the ${x} (object)`, abl: x => `by, with or from the ${x}`,
  };

  function qNoun(w, cases, nums, kind) {
    const row = LEX.get(w).row;
    const f = G.nounForms(row);
    const slots = nums.flatMap(n => cases.map(c => ({ c, n, form: f[n][c] })));
    const target = pick(slots);
    const name = s => `${G.CASE_NAME[s.c]} ${G.NUM_NAME[s.n]}`;
    const word = row[1].split(/[,;(]/)[0].trim();
    const english = s => CASE_ENGLISH[s.c](s.n === 'pl' ? plural(word) : word);
    const wrong = slots.filter(s => s.form !== target.form);
    const explain = `${la(target.form)} is ${slots.filter(s => s.form === target.form).map(s => `the ${name(s)}, “${esc(english(s))}”`).join(', or ')}.`;
    if (kind === 'pick') {
      return mc({ label: `Which form is the ${name(target)}?`, prompt: `<div class="prompt-text">${esc(w)}</div><p class="muted prompt-note">${esc(G.dictionaryForm(row))} · ${esc(row[1])}</p>`, explain },
        la(target.form), distinct(wrong.map(s => s.form), target.form, 3).map(la));
    }
    const say = kind === 'english' ? english : s => cap(name(s));
    return mc({ label: kind === 'english' ? 'What can this form mean?' : 'Which case is this?', prompt: `<div class="prompt-text">${esc(target.form)}</div><p class="muted prompt-note">from ${la(w)}, ${esc(row[1])}</p>`, explain },
      esc(say(target)), distinct(wrong.map(say), say(target), 3).map(esc));
  }

  function qVerb(w, tenses, kind) {
    const row = LEX.get(w).row;
    const f = G.verbForms(row);
    const slots = tenses.filter(t => f[t]).flatMap(t => f[t].map((form, p) => ({ t, p, form, en: G.verbEnglish(row, t, p) })));
    const target = pick(slots);
    const others = slots.filter(s => s.form !== target.form && s.en !== target.en);
    // Near misses first: the same person in another tense, then the same tense in another person.
    const near = [...sample(others.filter(s => s.p === target.p), 2), ...shuffle(others.filter(s => s.t === target.t))];
    const wrong = key => { const out = []; for (const s of near) if (out.length < 3 && s[key] !== target[key] && !out.includes(s[key])) out.push(s[key]); return out; };
    const explain = `${la(target.form)} means “${esc(target.en)}”: ${G.TENSE_NAME[target.t]} of ${la(w)}.`;
    if (kind === 'toLatin') {
      return mc({ label: 'How do you say…', prompt: `<div class="prompt-text" style="font-size:1.7rem">“${esc(target.en)}”</div><p class="muted prompt-note">${esc(G.dictionaryForm(row))}</p>`, explain },
        la(target.form), wrong('form').map(la));
    }
    return mc({ label: 'What does this verb say?', prompt: `<div class="prompt-text">${esc(target.form)}</div>`, explain }, esc(target.en), wrong('en').map(esc));
  }

  function qStress(w) {
    const { parts, stress } = G.syllables(w);
    const from = Math.max(0, parts.length - 4);
    const all = parts.map((_, i) => i).filter(i => i >= from);
    const heavy = stress === parts.length - 2;
    return mc({ label: 'Where does the stress fall?', prompt: `<div class="prompt-text">${esc(w)}</div>`,
      explain: `${la(w)} is <b>${stressed(w)}</b>. ${parts.length < 3 ? 'With two syllables, the first is stressed.' : heavy ? 'The second-last syllable is heavy, so it takes the stress.' : 'The second-last syllable is light, so the stress moves back.'}` },
      `<span class="syll-opt">${stressed(w)}</span>`, all.filter(i => i !== stress).map(i => `<span class="syll-opt">${stressed(w, i)}</span>`));
  }

  function qSentence([prompt, right, ...wrong]) {
    if (prompt.includes('___')) {
      return mc({ label: 'Choose the form that fits', prompt: `<div class="prompt-phrase">${esc(prompt).replace('___', '<span class="blank"></span>')}</div>`, explain: la(prompt.replace(/ ?\(.*\)/, '').replace('___', right)) },
        la(right), wrong.map(la));
    }
    return mc({ label: 'What does this mean?', prompt: `<div class="prompt-phrase">${esc(prompt)}</div>`, explain: `${la(prompt)}<br>${esc(right)}` }, esc(right), wrong.map(esc));
  }

  /* n questions for a grammar lesson: its sentences, and forms built by the engine. */
  function grammarQuestions(l, n) {
    const q = l.quiz, makers = [];
    if (q.nouns) {
      const ws = shuffle(q.nouns);
      makers.push(i => qNoun(ws[i % ws.length], q.cases, q.nums, ['name', 'pick', 'english'][i % 3]));
    }
    if (q.verbs) {
      const ws = shuffle(q.verbs);
      makers.push(i => qVerb(ws[i % ws.length], q.tenses, i % 2 ? 'toLatin' : 'toEnglish'));
    }
    if (q.stress) { const ws = shuffle(q.stress); makers.push(i => qStress(ws[i % ws.length])); }
    const sents = shuffle(q.sent || []).map(qSentence);
    const out = sents.slice(0, makers.length ? Math.ceil(n * 0.4) : n);
    for (let i = 0; makers.length && out.length < n; i++) out.push(makers[i % makers.length](i));
    return shuffle(out);
  }

  /* ---- lines of a text ---- */

  function qLine(t, i, kind) {
    const [l, tr] = TEXT[t].lines[i];
    const item = `P:${t}:${i}`;
    const explain = `${la(l)}<br>${esc(tr)}`;
    const toks = lineOf(t, i);
    const others = key => sample(TEXT[t].lines.filter((_, j) => j !== i), 3).map(x => x[key]);
    switch (kind) {
      case 'meaning-phrase':
        return mc({ item, label: 'Which line says…', prompt: `<div class="prompt-english">“${esc(tr)}”</div>`, explain }, la(l), others(0).map(la));
      case 'word': {
        const target = pick(toks);
        const phrase = toks.map(x => esc(x.pre) + (x === target ? `<mark>${esc(x.raw)}</mark>` : esc(x.raw)) + esc(x.punct)).join(' ');
        const near = toks.filter(x => !clash(x.gloss, target.gloss)).map(x => x.gloss);
        const rest = shuffle(TEXT[t].lines.flatMap((_, j) => lineOf(t, j))).filter(x => !clash(x.gloss, target.gloss)).map(x => x.gloss);
        const wrong = [];
        for (const g of [...shuffle(near).slice(0, 2), ...rest]) if (wrong.length < 3 && !wrong.some(x => clash(x, g))) wrong.push(g);
        return mc({ item: 'W:' + target.lemma, label: 'What does the marked word mean here?', prompt: `<div class="prompt-phrase">${phrase}</div>`, explain: `${la(target.raw)}: “${esc(target.gloss)}”.<br><span class="muted">${esc(tr)}</span>` },
          esc(target.gloss), wrong.map(esc));
      }
      case 'order':
        if (toks.length < 3) return qLine(t, i, 'phrase-meaning');
        return { t: 'order', item, k: t, i, tiles: shuffle(toks.map((x, j) => ({ j, raw: x.raw, key: x.key }))), explain };
      default: // phrase-meaning
        return mc({ item, label: 'What does this line mean?', prompt: `<div class="prompt-phrase">${esc(l)}</div>`, explain }, esc(tr), others(1).map(esc));
    }
  }

  function qMatchWords(ws) {
    const uniq = [];
    for (const w of ws) if (!uniq.some(u => clash(LEX.get(u).m, LEX.get(w).m))) uniq.push(w);
    return { t: 'match', label: 'Match each word to its meaning', pairs: uniq.map(w => ({ id: w, a: la(w), b: esc(LEX.get(w).m) })) };
  }

  function qForItem(id) {
    const [kind, a, b] = id.split(':');
    if (kind === 'S') return qSound(a, pick(['rule', 'word']));
    if (kind === 'G') return Object.assign(grammarQuestions(LESSON[a], 1)[0], { item: id });
    if (kind === 'W') return qWord(a, pick(['meaning', 'reverse', canSpell(a) ? 'spell' : 'meaning']), learnedWords());
    return qLine(+a, +b, pick(lineOf(a, b).length <= 7 ? ['phrase-meaning', 'meaning-phrase', 'order'] : ['phrase-meaning', 'meaning-phrase']));
  }

  /* ================= lesson builders ================= */

  const grammarItems = l => [0, 1, 2].map(n => `G:${l.id}:${n}`);

  function buildLesson(l) {
    const steps = [];
    let items = [];
    if (l.kind === 'sounds') {
      for (const id of l.sounds) {
        steps.push({ t: 'teachSound', id });
        steps.push(qSound(id, 'word'));
      }
      steps.push(...sample(l.sounds, 5).map(id => qSound(id, 'rule')));
      items = l.sounds.map(id => 'S:' + id);
    } else if (l.kind === 'words') {
      for (const w of l.words) {
        steps.push({ t: 'teachWord', w });
        steps.push(qWord(w, 'meaning', l.words));
      }
      steps.push(...sample(l.words, 6).map((w, i) => qWord(w, i % 2 && canSpell(w) ? 'spell' : 'reverse', l.words)));
      steps.push(qMatchWords(sample(l.words, 5)));
      items = l.words.map(w => 'W:' + w);
    } else if (l.kind === 'grammar') {
      l.cards.forEach((_, i) => steps.push({ t: 'teachCard', l, i }));
      steps.push(...grammarQuestions(l, Math.max(10, (l.quiz.sent || []).length)));
      items = grammarItems(l);
    } else if (l.kind === 'text') {
      const lines = [];
      for (let i = l.from - 1; i < l.to; i++) lines.push(i);
      for (const i of lines) {
        steps.push({ t: 'teachLine', k: l.text, i });
        steps.push(qLine(l.text, i, 'phrase-meaning'));
      }
      steps.push(...shuffle(lines.map((i, n) => qLine(l.text, i, ['order', 'word', 'meaning-phrase'][n % 3]))));
      steps.push(qLine(l.text, pick(lines), 'word'));
      items = lines.map(i => `P:${l.text}:${i}`);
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
    const words = drillWords();
    const done = LESSONS.filter(l => l.kind === 'grammar' && S.lessons[l.id]);
    // Until a matching lesson is finished, drill the first one.
    const lessons = (key, first) => { const d = done.filter(l => l.quiz[key]); return d.length ? d : [LESSON[first]]; };
    let steps;
    if (kind === 'meanings') steps = sample(words, 10).map((w, i) => qWord(w, i % 2 ? 'reverse' : 'meaning', words));
    else if (kind === 'spell') steps = sample(words.filter(canSpell), 8).map(w => qWord(w, 'spell', words));
    else if (kind === 'nouns') {
      const ls = lessons('nouns', 'g3');
      steps = Array.from({ length: 12 }, (_, i) => { const q = pick(ls).quiz; return qNoun(pick(q.nouns), q.cases, q.nums, ['name', 'pick', 'english'][i % 3]); });
    } else if (kind === 'verbs') {
      const ls = lessons('verbs', 'g2');
      steps = Array.from({ length: 12 }, (_, i) => { const q = pick(ls).quiz; return qVerb(pick(q.verbs), q.tenses, i % 2 ? 'toLatin' : 'toEnglish'); });
    } else steps = [...sample(SOUNDS, 6).map(s => qSound(s.id, 'word')), ...sample(LESSON.g0.quiz.stress, 6).map(qStress)];
    const titles = { meanings: 'Meanings', spell: 'Spelling', nouns: 'Noun endings', verbs: 'Verb endings', sounds: 'Sounds and stress' };
    startSession({ title: titles[kind], steps, mode: 'drill' });
  }
  function drillWords() {
    const learned = learnedWords();
    return learned.length >= 8 ? learned : [...LESSON.w1.words, ...LESSON.w2.words];
  }

  function startTextPractice(n) {
    const t = TEXT[n];
    const idx = sample(t.lines.map((_, i) => i), 8);
    const steps = idx.map((i, k) => qLine(n, i, ['phrase-meaning', 'word', 'meaning-phrase', 'order'][k % 4]));
    startSession({ title: t.title, steps, items: idx.map(i => `P:${n}:${i}`), mode: 'text' });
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
    if (step.t === 'teachSound') inner = teachSoundHTML(step.id);
    else if (step.t === 'teachCard') inner = teachCardHTML(step.l, step.i);
    else if (step.t === 'teachWord') inner = teachWordHTML(step.w);
    else if (step.t === 'teachLine') inner = teachLineHTML(step.k, step.i);
    else if (step.t === 'mc') inner = `<div class="q-label">${step.label}</div>${step.prompt}
        <div class="options">${step.options.map((o, i) => `<button class="opt" data-i="${i}">${o}</button>`).join('')}</div>`;
    else if (step.t === 'match') inner = matchHTML(step);
    else if (step.t === 'spell') inner = spellHTML(step);
    else if (step.t === 'order') inner = orderHTML(step);
    view.innerHTML = playerFrame(inner);
    $('#quit').onclick = () => history.back();
    const body = $('.player-body');
    if (step.t.startsWith('teach')) {
      body.insertAdjacentHTML('beforeend', `<div class="feedback"><button class="btn primary" id="next">Continue</button></div>`);
      $('#next').onclick = next;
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
    if (step.item && itemExists(step.item) && !s.graded.has(step.item)) {
      s.graded.add(step.item);
      if (s.mode === 'review') srsAnswer(step.item, ok);
      else if ((s.mode === 'drill' || s.mode === 'text') && S.srs[step.item] && (!ok || S.srs[step.item].d <= Date.now())) srsAnswer(step.item, ok);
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

  function soundFacts(s) {
    const [w, right] = s.quiz;
    return `<div class="letter-facts facts">
        <div class="fact wide"><div class="k">In ancient Rome</div><div class="v">${esc(s.say)}</div></div>
        <div class="fact wide"><div class="k">Example</div><div class="v">${la(w)} · ${esc(right)}</div></div>
        ${s.church ? `<div class="fact wide"><div class="k">In church Latin</div><div class="v">${esc(s.church)}</div></div>` : ''}
      </div>`;
  }

  function teachSoundHTML(id) {
    const s = SOUND[id];
    return `<div class="teach">
      <div class="q-label">${s.group}</div>
      <div class="prompt-caps big">${esc(s.show)}</div>
      ${soundFacts(s)}
    </div>`;
  }

  function teachWordHTML(w) {
    const e = LEX.get(w);
    const occ = (OCC.get(w) || [])[0];
    const dict = G.dictionaryForm(e.row);
    return `<div class="teach">
      <div class="q-label">New word</div>
      <div class="word-caps">${caps(w)}</div>
      <h2 class="en" style="font-weight:500">${esc(w)}</h2>
      ${breakdown(w)}
      <p style="font-size:1.25rem;margin:10px 0 6px">“${esc(e.m)}”</p>
      <p class="muted small">${dict ? esc(dict) + '<br>' : ''}${esc(G.label(e.row))}</p>
      ${occ ? exampleHTML(occ.t, occ.i, w) : ''}
    </div>`;
  }

  const cardHTML = c => `<h2 style="font-size:1.6rem">${esc(c.h)}</h2>${c.p ? `<p class="card-text">${c.p}</p>` : ''}${c.table ? tableHTML(c.table) : ''}`;
  const teachCardHTML = (l, i) => `<div class="teach left"><div class="q-label">${esc(l.title)}</div>${cardHTML(l.cards[i])}</div>`;

  function teachLineHTML(k, i) {
    const [l, tr, , src] = TEXT[k].lines[i];
    return `<div class="teach">
      <div class="q-label">${esc(TEXT[k].title)} · ${i + 1}</div>
      <div class="prompt-phrase" style="margin-bottom:6px;font-size:1.65rem">${esc(l)}</div>
      <p style="font-size:1.12rem">“${esc(tr)}”</p>
      ${src ? `<p class="muted small">${esc(src)}</p>` : ''}
      <div class="letter-facts">
        ${lineOf(k, i).map(t => `<div class="fact"><div class="v en">${esc(t.raw)}</div><div class="gloss">${esc(t.gloss)}</div></div>`).join('')}
      </div>
    </div>`;
  }

  function exampleHTML(k, i, w) {
    const marked = lineOf(k, i).map(t => esc(t.pre) + (t.lemma === w ? `<b>${esc(t.raw)}</b>` : esc(t.raw)) + esc(t.punct)).join(' ');
    return `<div class="example"><div class="src">${esc(TEXT[k].title)} · ${i + 1}</div><div class="latin">${marked}</div><div class="tr">${esc(TEXT[k].lines[i][1])}</div></div>`;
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

  /* ---- spell a word with letter tiles ---- */

  function spellHTML(step) {
    const e = LEX.get(step.w);
    return `<div class="q-label">Spell this word in Latin</div>
      <div class="prompt-english" style="font-size:1.5rem">“${esc(e.m)}”</div>
      <div class="answer-row" id="answer" aria-label="Your answer"></div>
      <div class="tiles">${step.tiles.map((c, n) => `<button class="tile" data-n="${n}">${esc(c)}</button>`).join('')}</div>
      <div style="margin-top:22px"><button class="btn primary block" id="check" disabled>Check</button></div>`;
  }
  /* Tiles for spelling and word order work the same way: tap to add, tap again to take back. */
  function mountTiles(step, body, needAll, judge) {
    const answer = $('#answer', body), check = $('#check', body);
    const chosen = [];
    const sync = () => {
      answer.innerHTML = chosen.map(b => `<button class="${b.className.replace(' used', '')}" data-n="${b.dataset.n}">${b.innerHTML}</button>`).join('');
      $$('.tile', answer).forEach(t => t.onclick = () => {
        if (SESSION.locked) return;
        const k = chosen.findIndex(c => c.dataset.n === t.dataset.n);
        chosen[k].classList.remove('used');
        chosen.splice(k, 1);
        sync();
      });
      check.disabled = needAll ? chosen.length !== step.tiles.length : !chosen.length;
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
      const { ok, html } = judge(chosen.map(c => step.tiles[c.dataset.n]));
      check.parentElement.remove();
      record(step, ok);
      feedback(ok, html);
    };
  }
  const mountSpell = (step, body) => mountTiles(step, body, false, got => ({ ok: got.join('') === step.w, html: step.explain }));

  /* ---- put words in order ---- */

  function orderHTML(step) {
    return `<div class="q-label">Rebuild the line</div>
      <div class="prompt-english">“${esc(TEXT[step.k].lines[step.i][1])}”</div>
      <div class="answer-row" id="answer" aria-label="Your answer"></div>
      <div class="tiles">${step.tiles.map((t, n) => `<button class="tile text" data-n="${n}">${esc(t.raw)}</button>`).join('')}</div>
      <div style="margin-top:22px"><button class="btn primary block" id="check" disabled>Check</button></div>`;
  }
  const mountOrder = (step, body) => mountTiles(step, body, true, got => {
    const ok = got.map(t => t.key).join(' ') === lineOf(step.k, step.i).map(t => t.key).join(' ');
    return { ok, html: step.explain + (ok ? '' : '<br><span class="muted small">Latin word order is flexible, so yours may be good Latin too. This is the order in the text.</span>') };
  });

  /* ---- speed round ---- */

  function renderSpeed() {
    const s = SESSION;
    if (s.timeLeft <= 0) return finishSession();
    const pool = drillWords();
    const w = pick(pool.filter(x => x !== s.last));
    s.last = w;
    const q = qWord(w, 'meaning', pool);
    view.innerHTML = playerFrame(`<div class="q-label">Speed round · ${s.score} correct</div>${q.prompt}
      <div class="options">${q.options.map((o, i) => `<button class="opt" data-i="${i}">${o}</button>`).join('')}</div>`);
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
      extra = `<p class="muted">${s.score} words in 60 seconds${s.misses ? `, ${s.misses} missed` : ''}. Best: ${S.speedBest}.</p>`;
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
      } else if (s.mode === 'text' || s.mode === 'grammar') {
        s.items.forEach(srsAdd);
        headline = 'Bene fēcistī!';
        extra = `<p class="muted">“Well done!” ${s.mode === 'text' ? 'These lines are' : 'This topic is'} now in your review deck.</p>`;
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

  /* ================= Grammar ================= */

  let findText = '';

  function viewGrammar(sub = 'tables') {
    const tabs = [['tables', 'Tables'], ['notes', 'Notes'], ['sounds', 'Sounds'], ['find', 'Look up']];
    if (!tabs.some(t => t[0] === sub)) sub = 'tables';
    const about = { tables: 'Every ending, by family', notes: 'The explanations from the course', sounds: 'How to say it', find: 'Type any form to see what it is' };
    view.innerHTML = `
      <header class="page-head"><div><h1>Grammar</h1><div class="sub">${about[sub]}</div></div></header>
      <div class="seg" role="group" aria-label="View">${tabs.map(([id, name]) => `<button aria-pressed="${id === sub}" data-go="#grammar/${id}">${name}</button>`).join('')}</div>
      <div id="grammar-body" style="margin-top:16px"></div>`;
    $$('[data-go]').forEach(b => b.onclick = () => location.replace(b.dataset.go));
    ({ tables: viewTables, notes: viewNotes, sounds: viewSounds, find: viewFind })[sub]($('#grammar-body'));
  }

  const MODELS = [
    ['Nouns', [['puella', '1st declension'], ['amīcus', '2nd, in -us'], ['ager', '2nd, in -er'], ['bellum', '2nd, neuter'], ['rēx', '3rd declension'], ['urbs', '3rd, -ium'], ['flūmen', '3rd, neuter'], ['mare', '3rd, neuter in -e'], ['manus', '4th declension'], ['diēs', '5th declension']]],
    ['Adjectives', [['magnus', '1st and 2nd'], ['pulcher', '1st and 2nd, in -er'], ['omnis', '3rd, two endings'], ['fēlīx', '3rd, one ending']]],
    ['Verbs', [['amō', '1st conjugation'], ['videō', '2nd conjugation'], ['mittō', '3rd conjugation'], ['capiō', '3rd, in -iō'], ['audiō', '4th conjugation'], ['sum', 'to be'], ['possum', 'to be able']]],
  ];
  function viewTables(box) {
    box.innerHTML = MODELS.map(([name, list]) => `<div class="section-title">${name}</div><div class="model-grid">
      ${list.map(([w, d]) => `<button class="model" data-w="${w}"><span class="en">${w}</span><span>${d}</span></button>`).join('')}</div>`).join('') +
      '<p class="muted small" style="margin-top:14px">Every noun, adjective and regular verb on the Words tab has its own table too.</p>';
    $$('.model', box).forEach(b => b.onclick = () => openTable(b.dataset.w));
  }

  function openTable(w, tense = 'pres') {
    const row = LEX.get(w).row;
    const verb = row[2] === 'v';
    const f = verb ? G.verbForms(row) : null;
    openSheet(`<div>
      <h2 id="sheet-title" class="en" style="font-size:1.8rem">${esc(w)}</h2>
      <p class="muted" style="margin:4px 0 12px">“${esc(row[1])}” · ${esc(G.dictionaryForm(row))}</p>
      ${verb ? `<div class="chips wrap" role="group" aria-label="Tense">${G.TENSES.filter(t => f[t]).map(t => `<button class="chip" data-tense="${t}" aria-pressed="${t === tense}">${cap(G.TENSE_NAME[t])}</button>`).join('')}</div>` : ''}
      ${tableHTML([w, tense])}
      ${verb ? `<div class="letter-facts"><div class="fact"><div class="k">Infinitive</div><div class="v en">${f.inf}</div></div>
        ${f.imp ? `<div class="fact"><div class="k">Command</div><div class="v en">${f.imp[0]}! ${f.imp[1]}!</div></div>` : ''}</div>` : ''}
      <button class="btn block" id="see-word" style="margin-top:14px">About this word</button>
    </div>`, body => {
      $$('[data-tense]', body).forEach(b => b.onclick = () => openTable(w, b.dataset.tense));
      $('#see-word', body).onclick = () => openWord(w);
    });
  }

  function viewNotes(box) {
    const list = LESSONS.filter(l => l.kind === 'grammar');
    box.innerHTML = `<div class="drill-list">${list.map(l => `<button class="drill" data-id="${l.id}"><span><b>${esc(l.title)}</b><span>${esc(l.cards.map(c => c.h).join(' · '))}</span></span></button>`).join('')}</div>`;
    $$('.drill', box).forEach(b => b.onclick = () => {
      const l = LESSON[b.dataset.id];
      openSheet(`<div class="notes"><div class="q-label" id="sheet-title">${esc(l.title)}</div>${l.cards.map(c => `<section>${cardHTML(c)}</section>`).join('')}
        <button class="btn primary block" id="go">Practise this</button></div>`, body => {
        $('#go', body).onclick = () => closeSheet(() => startSession({ title: l.title, steps: grammarQuestions(l, 10), items: grammarItems(l), mode: 'grammar' }));
      });
    });
  }

  function viewSounds(box) {
    const groups = [...new Set(SOUNDS.map(s => s.group))];
    box.innerHTML = groups.map(g => `<div class="section-title">${g}</div><div class="letter-grid">
      ${SOUNDS.filter(s => s.group === g).map(s => `<button class="ltile" data-id="${s.id}"><span class="dot ${level('S:' + s.id)}"></span><span class="big">${esc(s.show.split(' ')[0])}</span><span class="lt">${la(s.quiz[0])}</span></button>`).join('')}</div>`).join('') +
      `<p class="muted small" style="margin-top:14px">This app teaches the classical pronunciation, as scholars have reconstructed it for Cicero's time. Church Latin follows Italian; tap a letter to compare.</p>`;
    $$('.ltile', box).forEach(b => b.onclick = () => {
      const s = SOUND[b.dataset.id];
      openSheet(`<div class="teach"><h2 id="sheet-title" class="prompt-caps big">${esc(s.show)}</h2>${soundFacts(s)}</div>`);
    });
  }

  function viewFind(box) {
    box.innerHTML = `
      <div class="search">${ICON.search}<input type="search" id="fq" placeholder="Try puellarum" value="${esc(findText)}" aria-label="Latin form to look up" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
      <div class="chips" aria-label="Examples">${['puellarum', 'amabunt', 'virumque', 'vocantur', 'flumina'].map(x => `<button class="chip" data-x="${x}">${x}</button>`).join('')}</div>
      <div id="found" aria-live="polite"></div>`;
    const input = $('#fq', box), out = $('#found', box);
    const render = () => {
      findText = input.value;
      const words = tokenize(findText).slice(0, 12);
      if (!words.length) { out.innerHTML = '<p class="empty">Type a Latin word or a short sentence. Long marks are optional.</p>'; return; }
      out.innerHTML = words.map(t => {
        const hits = G.lookup(t.raw);
        if (!hits.length) return `<div class="section-title">${esc(t.raw)}</div><p class="muted">Not found. The finder knows every form of the ${WORDS.length} words in this app.</p>`;
        const by = new Map();
        hits.forEach(h => { if (!by.has(h.lemma)) by.set(h.lemma, []); by.get(h.lemma).push(h); });
        return `<div class="section-title">${esc(t.raw)}</div>` + [...by].map(([lemma, hs]) => `<button class="card found" data-w="${esc(lemma)}">
          <span class="en">${esc(lemma)}</span> <span>${esc(LEX.get(lemma).m)}</span>
          ${hs[0].enclitic ? `<span class="muted small">with -${hs[0].enclitic}, “${{ que: 'and', ne: '?', ve: 'or' }[hs[0].enclitic]}”</span>` : ''}
          <ul>${hs.map(h => `<li><i>${esc(h.form)}</i> ${esc(h.what)}</li>`).join('')}</ul></button>`).join('');
      }).join('');
      $$('.found', out).forEach(b => b.onclick = () => openWord(b.dataset.w));
    };
    input.addEventListener('input', render);
    $$('[data-x]', box).forEach(b => b.onclick = () => { input.value = b.dataset.x; render(); });
    render();
  }

  /* ================= Practice ================= */

  function viewPractice() {
    const due = dueItems().length;
    const all = Object.keys(S.srs).filter(itemExists);
    const total = all.length;
    const nextDue = all.map(id => S.srs[id].d).filter(d => d > Date.now()).sort((a, b) => a - b)[0];
    const words = learnedWords();
    const wordsMastered = words.filter(w => level('W:' + w) === 'mastered').length;
    const lines = all.filter(id => id.startsWith('P:')).length;
    const lineTotal = TEXTS.reduce((n, t) => n + t.lines.length, 0);
    const topics = LESSONS.filter(l => l.kind === 'grammar');
    const topicsDone = topics.filter(l => S.lessons[l.id]).length;
    const when = d => {
      const h = Math.round((d - Date.now()) / 3600000);
      return h < 1 ? 'within the hour' : h < 24 ? `in about ${h} hour${h === 1 ? '' : 's'}` : `in ${Math.round(h / 24)} day${Math.round(h / 24) === 1 ? '' : 's'}`;
    };
    const meter = (name, text, part) => `<div class="mastery-row"><span>${name}</span><span class="muted">${text}</span></div><div class="meter"><div style="width:${part * 100}%"></div></div>`;
    const drill = (id, ic, name, text) => `<button class="drill" data-drill="${id}"><span class="ic">${ic}</span><span><b>${name}</b><span>${text}</span></span></button>`;
    view.innerHTML = `
      <header class="page-head"><div><h1>Practice</h1><div class="sub">Spaced review keeps what you learn</div></div></header>
      <section class="card">
        <h2>${due ? `${due} ${due === 1 ? 'item' : 'items'} to review` : total ? 'All caught up' : 'No reviews yet'}</h2>
        <p class="muted" style="margin-top:6px">${due ? 'Items you have learned come back just before you would forget them.' : total ? `Your next review is ready ${when(nextDue)}.` : 'Finish a lesson on the Learn tab and what it taught you starts coming back here.'}</p>
        ${due ? '<button class="btn primary block" id="review">Start review</button>' : total ? '<button class="btn block" id="anyway">Practise anyway</button>' : '<a class="btn primary block" href="#learn">Go to lessons</a>'}
        ${meter('Words', `${wordsMastered} mastered · ${words.length}/${WORDS.length} learned`, words.length / WORDS.length)}
        ${meter('Grammar', `${topicsDone}/${topics.length} topics`, topicsDone / topics.length)}
        ${meter('Lines of text', `${lines}/${lineTotal} learned`, lines / lineTotal)}
      </section>
      <div class="section-title">Drills</div>
      <div class="drill-list">
        ${drill('meanings', 'Aa', 'Meanings', words.length >= 8 ? 'Words you have learned' : 'Words from the first lessons')}
        ${drill('spell', 'abc', 'Spelling', 'Build Latin words from letter tiles')}
        ${drill('nouns', '-am', 'Noun endings', 'Which case is it, and what does it mean?')}
        ${drill('verbs', '-mus', 'Verb endings', 'Who is acting, and when?')}
        ${drill('sounds', 'Ā', 'Sounds and stress', 'Say it the Roman way')}
        <button class="drill" id="speed"><span class="ic">LX</span><span><b>Speed round</b><span>60 seconds of words · best ${S.speedBest}</span></span></button>
      </div>`;
    const rv = $('#review'); if (rv) rv.onclick = () => startReview();
    const an = $('#anyway'); if (an) an.onclick = () => startReview(true);
    $$('[data-drill]').forEach(b => b.onclick = () => startDrill(b.dataset.drill));
    $('#speed').onclick = startSpeed;
  }

  /* ================= Read ================= */

  function viewTexts() {
    view.innerHTML = `
      <header class="page-head"><div><h1>Read</h1><div class="sub">Real Latin, with help on every word</div></div></header>
      ${TEXTS.map(t => `<a class="card key-card" href="#read/${t.n}">
        <div class="num">${esc(t.level)} · ${t.lines.length} lines</div>
        <h3>${esc(t.title)}</h3>
        <div class="muted small">${esc(t.by)}</div>
        <div class="first">${esc(t.lines[0][0])}</div>
        <div class="muted">${esc(t.blurb)}</div>
      </a>`).join('')}`;
  }

  function viewText(n) {
    const t = TEXT[n];
    if (!t) { location.replace('#read'); return; }
    const showC = S.settings.caps, showE = S.settings.english;
    view.innerHTML = `
      <header class="page-head">
        <div style="display:flex;align-items:center;gap:6px">
          <a class="icon-btn" href="#read" aria-label="All texts">${ICON.back}</a>
          <div><h1 style="font-size:1.7rem">${esc(t.title)}</h1><div class="sub">${esc(t.by)}</div></div>
        </div>
      </header>
      <div class="reader-tools">
        <label class="toggle"><input type="checkbox" id="t-english" ${showE ? 'checked' : ''}> English</label>
        <label class="toggle"><input type="checkbox" id="t-caps" ${showC ? 'checked' : ''}> Roman capitals</label>
      </div>
      <section class="card" style="padding:4px 14px">
        ${t.lines.map(([l, tr, , src], i) => `<div class="kline">
          <span class="num">${i + 1}</span>
          ${showC ? `<div class="kcaps">${tokenize(l).map(x => caps(x.raw)).join(' · ')}</div>` : ''}
          <div class="latin">${lineOf(n, i).map((x, j) => `${esc(x.pre)}<button class="wbtn" data-i="${i}" data-j="${j}">${esc(x.raw)}</button>${esc(x.punct)}`).join(' ')}</div>
          <div class="tr ${showE ? '' : 'hidden-tr'}" ${showE ? '' : 'role="button" tabindex="0"'}><span>${esc(tr)}</span></div>
          ${src ? `<div class="muted small">${esc(src)}</div>` : ''}
        </div>`).join('')}
      </section>
      <button class="btn primary block" id="practise-text" style="margin-top:16px">Practise this text</button>
      <p class="muted small" style="margin-top:12px">Tap any Latin word for its meaning and form.</p>`;
    $('#t-caps').onchange = e => { S.settings.caps = e.target.checked; save(); viewText(n); };
    $('#t-english').onchange = e => { S.settings.english = e.target.checked; save(); viewText(n); };
    $$('.hidden-tr').forEach(el => {
      const reveal = () => el.classList.remove('hidden-tr');
      el.onclick = reveal;
      el.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') reveal(); };
    });
    $$('.wbtn').forEach(b => b.onclick = () => { const x = lineOf(n, b.dataset.i)[b.dataset.j]; openWord(x.lemma, x); });
    $('#practise-text').onclick = () => startTextPractice(n);
  }

  /* ================= Words ================= */

  let wordQuery = '', wordFilter = 'all';

  function viewWords() {
    view.innerHTML = `
      <header class="page-head"><div><h1>Words</h1><div class="sub">${WORDS.length} words, with all their forms</div></div></header>
      <div class="search">${ICON.search}<input type="search" id="wq" placeholder="Search Latin or English" value="${esc(wordQuery)}" aria-label="Search words" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
      <div class="chips" role="group" aria-label="Filter">
        ${[['all', 'All'], ['mine', 'Learned'], ['n', 'Nouns'], ['v', 'Verbs'], ['a', 'Adjectives'], ['x', 'Other words']].map(([v, l]) =>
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
    const q = wordQuery.trim().toLowerCase(), ql = G.plain(q);
    const byForm = new Set(ql.length > 2 ? G.lookup(q).map(h => h.lemma) : []);
    const list = WORDS.filter(e => {
      if (wordFilter === 'mine' ? !S.srs['W:' + e.w] : wordFilter !== 'all' && e.pos !== wordFilter) return false;
      return !q || (ql && G.plain(e.w).includes(ql)) || e.m.toLowerCase().includes(q) || byForm.has(e.w);
    });
    const ul = $('#wlist');
    ul.innerHTML = list.length ? list.map(e => `<li><button class="wrow" data-w="${esc(e.w)}">
        <span class="lhs"><span class="en">${esc(e.w)}</span>${S.srs['W:' + e.w] ? `<span class="tag">${level('W:' + e.w) === 'mastered' ? 'MASTERED' : 'LEARNING'}</span>` : ''}<br><span class="mean">${esc(e.m)}</span></span>
        <span class="pos">${{ n: 'noun', v: 'verb', a: 'adj.' }[e.pos] || ''}</span></button></li>`).join('')
      : `<li class="empty">${wordFilter === 'mine' && !learnedWords().length ? 'Words you learn in lessons appear here.' : 'No words match.'}</li>`;
    $$('.wrow', ul).forEach(b => b.onclick = () => openWord(b.dataset.w));
  }

  /* `tok` is the word as it stands in a text, when opened from the reader. */
  function openWord(w, tok) {
    const e = LEX.get(w);
    const occ = OCC.get(w) || [];
    const inDeck = !!S.srs['W:' + w];
    const dict = G.dictionaryForm(e.row);
    const parses = tok ? G.lookup(tok.raw, true).filter(h => h.lemma === w) : [];
    const here = tok ? `<div class="here"><div class="k">In this line</div><b class="en">${esc(tok.raw)}</b> “${esc(tok.gloss)}”
        ${parses.filter(h => h.what !== e.row[3]).length ? `<div class="muted small">${parses.map(h => esc(h.what)).join('<br>or ')}${parses[0].enclitic ? `<br>with -${parses[0].enclitic}, “and”` : ''}</div>` : ''}</div>` : '';
    openSheet(`<div class="word-detail">
      <div class="word-caps">${caps(w)}</div>
      <h2 id="sheet-title" class="en">${esc(w)}</h2>
      ${breakdown(w)}
      <div class="meaning">“${esc(e.m)}”</div>
      <p class="muted small">${dict ? esc(dict) + '<br>' : ''}${esc(G.label(e.row))}</p>
      ${here}
      ${occ.slice(0, 3).map(o => exampleHTML(o.t, o.i, w)).join('')}
      ${occ.length > 3 ? `<p class="muted small" style="margin-top:8px">…and ${occ.length - 3} more ${occ.length === 4 ? 'line' : 'lines'} in the texts.</p>` : ''}
      ${e.pos !== 'x' ? '<button class="btn block" id="all-forms" style="margin-top:16px">Show all forms</button>' : ''}
      <button class="btn ${inDeck ? '' : 'primary'} block" id="deck" style="margin-top:10px" ${inDeck ? 'disabled' : ''}>${inDeck ? `In your review deck · ${level('W:' + w) === 'mastered' ? 'mastered' : 'learning'}` : 'Add to my review deck'}</button>
    </div>`, body => {
      const af = $('#all-forms', body);
      if (af) af.onclick = () => openTable(w);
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
      <h2 id="sheet-title">About this app</h2>
      <p>Latin began as the language of Rome and the region around it, Latium. It spread with the Roman empire, grew into Italian, Spanish, French, Portuguese and Romanian, and stayed the common written language of scholars in Europe for over a thousand years. More than half of English words come from it, directly or through French.</p>
      <h3>How the course works</h3>
      <p>Lessons alternate between new words, a point of grammar and something to read. You start with a short story and finish with the opening of Vergil's <i>Aeneid</i>. Lessons are all open, so skip ahead if you already know some Latin.</p>
      <h3>Long marks</h3>
      <p>The line over a vowel (ā) shows that it is long. Romans rarely wrote it, but it changes meanings: <i>malum</i> is “a bad thing”, <i>mālum</i> is “an apple”; <i>venit</i> is “comes”, <i>vēnit</i> is “came”. You never need to type it here.</p>
      <h3>Roman capitals</h3>
      <p>On stone the Romans used only capitals, wrote V for both u and v, and often put a dot between words: <span class="caps">SENATVS · POPVLVSQVE · ROMANVS</span>.</p>
      <h3>Pronunciation</h3>
      <p>The app teaches the classical pronunciation, so Caesar's <i>vēnī, vīdī, vīcī</i> is “WAY-nee, WEE-dee, WEE-kee”. Church Latin, which follows Italian, is noted where it differs.</p>
      <p class="note">The first story was written for this app. The other texts are ancient or proverbial, with long marks and new translations added for learners. The tables cover the main forms; the subjunctive is explained only where a text uses it.</p>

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
          <button class="btn small" id="share-code" ${window.LatinAndroid ? '' : 'hidden'}>Share code</button>
          <button class="btn small" id="load-code">Restore from code</button>
          <button class="btn small" id="reset" style="margin-left:auto;color:var(--bad)">Erase progress</button>
        </div>
      </div>
      <p class="muted small" style="margin-top:20px">Fonts: EB Garamond and Atkinson Hyperlegible, SIL Open Font License.</p>
    </div>`, body => {
      const code = $('#code', body);
      const encode = () => 'LATIN1:' + btoa(unescape(encodeURIComponent(JSON.stringify(S))));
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
        if (window.LatinAndroid) { window.LatinAndroid.copyText(code.value); toast('Code copied'); return; }
        code.select();
        const done = () => toast('Code copied');
        if (navigator.clipboard) navigator.clipboard.writeText(code.value).then(done, () => { document.execCommand('copy'); done(); });
        else { document.execCommand('copy'); done(); }
      };
      $('#share-code', body).onclick = () => window.LatinAndroid && window.LatinAndroid.shareText(encode());
      $('#load-code', body).onclick = () => {
        try {
          const raw = code.value.trim();
          if (!raw.startsWith('LATIN1:')) throw new Error('prefix');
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
