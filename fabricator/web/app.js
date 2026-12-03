/* FABRICATOR — app logic. Plain JS, no build step, works offline. */
(function () {
  'use strict';

  const D = window.FAB_DATA;
  const { sprite } = window.FabSprites;
  const Android = window.FabricatorAndroid || null;

  const $ = (sel, root = document) => root.querySelector(sel);
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const pad2 = (n) => String(n).padStart(2, '0');
  const dateStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const todayStr = () => dateStr(new Date());
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); };
  const money = (n) => '$' + (Math.round(Number(n || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const clampNum = (v) => { const n = parseFloat(String(v).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? Math.max(0, Math.round(n * 100) / 100) : 0; };
  const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  /* ─── Index the guide ─────────────────────────────── */
  const SECTORS = D.sectors;
  const SMAP = {};
  const QMAP = {};
  const QUESTS = [];
  SECTORS.forEach((s) => {
    SMAP[s.id] = s;
    s.quests.forEach((q, i) => {
      q.sector = s;
      q.idx = i;
      q.no = `${s.code}-${i + 1}`;
      QUESTS.push(q);
      QMAP[q.id] = q;
    });
  });
  const TOTAL_STEPS = QUESTS.reduce((n, q) => n + q.steps.length, 0);
  const sid = (q, i) => `${q.id}.${i}`;
  const stepXP = (q) => 10 + 5 * q.threat;
  const clearXP = (q) => 20 * q.threat + (q.boss ? 50 : 0);
  const ACH_XP = 40;
  const QUIZ_XP = 30;
  const ACQ_XP = 250;
  const LEVELS = [0, 90, 300, 620, 1020, 1500, 2070, 2720, 3420, 4200];
  const ROUTE_SECTORS = ['salvage', 'signal', 'access', 'barter', 'forge', 'credit'];
  const LEAD_STATUS = ['SIGNAL', 'CONTACTED', 'NEGOTIATING', 'SECURED', 'LOST'];
  const LEAD_TYPES = ['FREE', 'EARN', 'TRADE', 'BUILD', 'BUY', 'ACCESS'];
  const ACQ_ROUTES = [
    ['salvage', 'Salvaged / given for free'],
    ['signal', 'Earned / won / funded'],
    ['barter', 'Traded for it'],
    ['forge', 'Built it'],
    ['credit', 'Bought it'],
    ['other', 'Other']
  ];

  /* ─── State ───────────────────────────────────────── */
  const KEY = 'fabricator.v1';
  const DEFAULT = () => ({
    v: 1,
    steps: {},
    days: [],
    ach: {},
    quiz: null,
    credits: { goal: 0, saved: 0 },
    leads: [],
    notes: '',
    acquired: null,
    daily: null,
    tip: 0,
    introSeen: false,
    settings: { sound: true, crt: true, motion: true, boot: true }
  });

  function hydrate(obj) {
    const base = DEFAULT();
    if (!obj || typeof obj !== 'object') return base;
    const out = Object.assign(base, obj);
    out.settings = Object.assign(DEFAULT().settings, obj.settings || {});
    out.credits = Object.assign(DEFAULT().credits, obj.credits || {});
    if (!out.steps || typeof out.steps !== 'object') out.steps = {};
    if (!out.ach || typeof out.ach !== 'object') out.ach = {};
    if (!Array.isArray(out.days)) out.days = [];
    if (!Array.isArray(out.leads)) out.leads = [];
    return out;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return hydrate(JSON.parse(raw));
    } catch (e) { /* corrupted save: start fresh */ }
    return DEFAULT();
  }

  let S = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ }
  }

  /* ─── Derived stats ───────────────────────────────── */
  function prog(q) {
    let done = 0;
    for (let i = 0; i < q.steps.length; i++) if (S.steps[sid(q, i)]) done++;
    return { done, total: q.steps.length, cleared: done === q.steps.length };
  }
  const isLocked = (s) => !!s.locked && !S.acquired;

  function streakNow() {
    const set = new Set(S.days);
    let d = todayStr();
    if (!set.has(d)) d = addDays(d, -1);
    let n = 0;
    while (set.has(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function streakBest() {
    const days = [...new Set(S.days)].sort();
    let best = 0, run = 0, prev = null;
    days.forEach((d) => {
      run = prev && addDays(prev, 1) === d ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
    });
    return best;
  }

  function levelInfo(xp) {
    let i = 0;
    while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1]) i++;
    const level = i + 1;
    const max = i + 1 >= LEVELS.length;
    const floor = LEVELS[i];
    const next = max ? null : LEVELS[i + 1];
    const pct = max ? 1 : (xp - floor) / (next - floor);
    return { level, rank: D.RANKS[i], max, floor, next, pct, xpIn: xp - floor, need: max ? 0 : next - floor };
  }

  function computeStats() {
    let xp = 0, steps = 0, rooms = 0, bosses = 0;
    const sec = {};
    SECTORS.forEach((s) => { sec[s.id] = { cleared: 0, total: s.quests.length, steps: 0, totalSteps: 0 }; });
    QUESTS.forEach((q) => {
      const p = prog(q);
      const ss = sec[q.sector.id];
      ss.steps += p.done;
      ss.totalSteps += p.total;
      steps += p.done;
      xp += p.done * stepXP(q);
      if (p.cleared) {
        rooms++;
        ss.cleared++;
        xp += clearXP(q);
        if (q.boss) bosses++;
      }
    });
    xp += Object.keys(S.ach).length * ACH_XP;
    if (S.quiz) xp += QUIZ_XP;
    if (S.acquired) xp += ACQ_XP;
    const sectorsWithClear = ROUTE_SECTORS.filter((id) => sec[id].cleared > 0).length;
    return Object.assign({
      xp, steps, rooms, bosses, sec, sectorsWithClear,
      mapPct: Math.floor((steps / TOTAL_STEPS) * 100),
      streak: streakNow(),
      bestStreak: streakBest()
    }, levelInfo(xp));
  }

  /* ─── Achievements ("upgrades") ───────────────────── */
  const ACH = [
    { id: 'first', n: 'FIRST CONTACT', d: 'Complete your first objective.', t: (st) => st.steps >= 1 },
    { id: 'scan', n: 'PATHFINDER', d: 'Run the route scanner.', t: () => !!S.quiz },
    { id: 'brief', n: 'BRIEFED', d: 'Clear every room in the Briefing Deck.', t: (st) => st.sec.brief.cleared === st.sec.brief.total },
    { id: 'salv', n: 'SCAVENGER', d: 'Clear 2 rooms in Salvage Wastes.', t: (st) => st.sec.salvage.cleared >= 2 },
    { id: 'sig', n: 'SIGNAL BOOST', d: 'Clear a room in Signal Towers.', t: (st) => st.sec.signal.cleared >= 1 },
    { id: 'acc', n: 'NODE HACKER', d: 'Clear a room in Access Nodes.', t: (st) => st.sec.access.cleared >= 1 },
    { id: 'bar', n: 'BARTER PROTOCOL', d: 'Clear a room in Barter Nexus.', t: (st) => st.sec.barter.cleared >= 1 },
    { id: 'forge', n: 'FORGEBORN', d: 'Clear a room in Forge Depths.', t: (st) => st.sec.forge.cleared >= 1 },
    { id: 'cred', n: 'CREDIT RUNNER', d: 'Clear a room in Credit Spire.', t: (st) => st.sec.credit.cleared >= 1 },
    { id: 'omni', n: 'OMNI-ROUTE', d: 'Clear rooms in 4 different route sectors.', t: (st) => st.sectorsWithClear >= 4 },
    { id: 'boss', n: 'BOSS HUNTER', d: 'Defeat 3 boss rooms.', t: (st) => st.bosses >= 3 },
    { id: 'cache', n: 'CACHE ONLINE', d: 'Set a savings goal in the Credit Cache.', t: () => S.credits.goal > 0 },
    { id: 'half', n: 'HALF CHARGED', d: 'Reach 50% of your savings goal.', t: () => S.credits.goal > 0 && S.credits.saved >= S.credits.goal / 2 },
    { id: 'full', n: 'FULLY CHARGED', d: 'Reach your savings goal.', t: () => S.credits.goal > 0 && S.credits.saved >= S.credits.goal },
    { id: 'leads', n: 'SIGNAL HUNTER', d: 'Log 5 leads in Signals.', t: () => S.leads.length >= 5 },
    { id: 'closer', n: 'THE CLOSER', d: 'Mark a lead as SECURED.', t: () => S.leads.some((l) => l.status === 'SECURED') },
    { id: 'st3', n: 'TRIPLE SCAN', d: 'Make progress 3 days in a row.', t: (st) => st.bestStreak >= 3 },
    { id: 'st7', n: 'WEEK OF WILL', d: 'Make progress 7 days in a row.', t: (st) => st.bestStreak >= 7 },
    { id: 'm25', n: 'CARTOGRAPHER I', d: 'Explore 25% of the map.', t: (st) => st.mapPct >= 25 },
    { id: 'm50', n: 'CARTOGRAPHER II', d: 'Explore 50% of the map.', t: (st) => st.mapPct >= 50 },
    { id: 'm100', n: 'FULL MAP', d: 'Explore 100% of the map.', t: (st) => st.mapPct >= 100 },
    { id: 'got', n: 'FABRICATOR ACQUIRED', d: 'Get a 3D printer.', t: () => !!S.acquired },
    { id: 'zero', n: 'ZERO-CREDIT LEGEND', d: 'Get a printer for $0.', t: () => !!S.acquired && Number(S.acquired.cost) === 0 },
    { id: 'layer', n: 'FIRST LAYER', d: 'Defeat the First Layer boss.', t: () => prog(QMAP.p2).cleared },
    { id: 'pif', n: 'PAY IT FORWARD', d: 'Clear the Pay It Forward room.', t: () => prog(QMAP.p7).cleared }
  ];

  function checkAchievements(st) {
    const fresh = [];
    ACH.forEach((a) => {
      if (!S.ach[a.id] && a.t(st)) {
        S.ach[a.id] = todayStr();
        fresh.push(a);
      }
    });
    return fresh;
  }

  /* ─── Sound (tiny chiptune synth) ─────────────────── */
  const SFX = {
    tick: [[880, 0, 0.035, 'square', 0.025]],
    check: [[660, 0, 0.06], [990, 0.06, 0.1]],
    uncheck: [[440, 0, 0.06], [294, 0.06, 0.1]],
    clear: [[523, 0, 0.08], [659, 0.08, 0.08], [784, 0.16, 0.08], [1046, 0.24, 0.22]],
    level: [[392, 0, 0.09], [523, 0.09, 0.09], [659, 0.18, 0.09], [784, 0.27, 0.09], [1046, 0.36, 0.12], [784, 0.5, 0.08], [1046, 0.58, 0.4], [131, 0, 0.6, 'triangle', 0.08]],
    ach: [[784, 0, 0.08], [988, 0.08, 0.08], [1175, 0.16, 0.08], [1568, 0.24, 0.26]],
    acquire: [
      [392, 0, 0.12], [392, 0.12, 0.12], [392, 0.24, 0.12], [523, 0.36, 0.5],
      [466, 0.9, 0.12], [523, 1.02, 0.12], [587, 1.14, 0.12], [784, 1.26, 0.7],
      [98, 0, 0.8, 'triangle', 0.09], [131, 0.9, 1.1, 'triangle', 0.09]
    ],
    error: [[150, 0, 0.16, 'sawtooth', 0.04]],
    key: [[1400, 0, 0.015, 'square', 0.015]],
    start: [[330, 0, 0.08], [494, 0.08, 0.08], [659, 0.16, 0.08], [988, 0.24, 0.32]]
  };
  const Sound = {
    ctx: null,
    init() {
      // Browsers only allow audio to start from a tap or key press.
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { try { this.ctx = new AC(); } catch (e) { this.ctx = null; } }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    play(name) {
      if (!S.settings.sound) return;
      const c = this.ctx;
      if (c && c.state === 'suspended') c.resume();
      const seq = SFX[name];
      if (!c || !seq) return;
      const now = c.currentTime + 0.01;
      seq.forEach(([f, t, d, type = 'square', vol = 0.045]) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, now + t);
        g.gain.setValueAtTime(vol, now + t);
        g.gain.exponentialRampToValueAtTime(0.0001, now + t + d);
        o.connect(g);
        g.connect(c.destination);
        o.start(now + t);
        o.stop(now + t + d + 0.03);
      });
    }
  };
  const vibrate = (ms) => {
    try {
      if (Android && Android.vibrate) Android.vibrate(ms);
      else if (navigator.vibrate) navigator.vibrate(ms);
    } catch (e) { /* not supported */ }
  };

  /* ─── FX: toasts, floaters, overlays ──────────────── */
  const fx = $('#fx');
  const ov = $('#overlay');

  function toast(t1, t2, opts = {}) {
    const n = fx.querySelectorAll('.toast').length;
    const el = document.createElement('div');
    el.className = 'toast' + (opts.cls ? ' ' + opts.cls : '');
    el.style.top = `calc(var(--safe-top) + ${74 + n * 62}px)`;
    el.innerHTML = `${sprite(opts.icon || 'trophy')}<div><div class="t1">${esc(t1)}</div><div class="t2">${esc(t2)}</div></div>`;
    fx.appendChild(el);
    setTimeout(() => el.remove(), 2650);
  }

  function floater(ev, text, neg) {
    if (!ev || ev.clientX == null || (ev.clientX === 0 && ev.clientY === 0)) return;
    const el = document.createElement('div');
    el.className = 'floater' + (neg ? ' neg' : '');
    el.textContent = text;
    el.style.left = Math.max(8, Math.min(window.innerWidth - 90, ev.clientX - 30)) + 'px';
    el.style.top = ev.clientY - 24 + 'px';
    fx.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  function flash() {
    if (!S.settings.motion) return;
    const el = document.createElement('div');
    el.className = 'flash';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 600);
  }

  const ovQueue = [];
  let ovCurrent = null;
  function showOverlay(item) {
    ovQueue.push(item);
    if (!ovCurrent) nextOverlay();
  }
  function nextOverlay() {
    ovCurrent = ovQueue.shift() || null;
    if (!ovCurrent) {
      ov.hidden = true;
      ov.innerHTML = '';
      return;
    }
    ov.innerHTML = ovCurrent.html;
    ov.hidden = false;
    if (ovCurrent.flash) flash();
    if (ovCurrent.sound) Sound.play(ovCurrent.sound);
    if (ovCurrent.vibrate) vibrate(ovCurrent.vibrate);
    if (ovCurrent.onShow) ovCurrent.onShow(ov);
    const btn = ov.querySelector('button');
    if (btn) btn.focus({ preventScroll: true });
  }
  function closeAllOverlays() {
    ovQueue.length = 0;
    if (ovCurrent && ovCurrent.onClose) ovCurrent.onClose();
    ovCurrent = null;
    ov.hidden = true;
    ov.innerHTML = '';
  }

  function askConfirm(title, text, yesLabel, onYes, accent = '#ff4d4d') {
    showOverlay({
      html: `<div class="ov-card" style="--accent:${accent}"><div class="panel" role="alertdialog" aria-labelledby="ovt">
        <div class="ov-sub">CONFIRM</div>
        <div class="ov-big" id="ovt" style="font-size:16px">${esc(title)}</div>
        <p class="ov-text">${esc(text)}</p>
        <div class="btn-row" style="justify-content:center">
          <button class="btn ghost" data-act="ov-next">CANCEL</button>
          <button class="btn danger" data-act="ov-yes">${esc(yesLabel)}</button>
        </div></div></div>`,
      onYes
    });
  }

  function levelUpOverlay(st) {
    showOverlay({
      sound: 'level', flash: true, vibrate: 60,
      html: `<div class="ov-card" style="--accent:#ffd23f"><div class="panel">
        <div class="ov-sub">PILOT UPGRADE</div>
        ${sprite('drone', 'ov-sprite')}
        <div class="ov-big">LEVEL UP!</div>
        <div class="kicker" style="color:var(--amber)">LV ${pad2(st.level)} · RANK ACQUIRED</div>
        <div class="h2" style="color:var(--amber)">${esc(st.rank)}</div>
        <p class="ov-text dim">${st.max ? 'Maximum rank reached. You are the fabrication legend now.' : `Next rank at ${LEVELS[st.level]} XP.`}</p>
        <button class="btn wide" data-act="ov-next">CONTINUE</button>
      </div></div>`
    });
  }

  function acquiredOverlay() {
    const a = S.acquired || {};
    showOverlay({
      sound: 'acquire', flash: true, vibrate: 120,
      html: `<div class="ov-card" style="--accent:#ff3fb4"><div class="panel">
        <div class="ov-sub">NEW ITEM</div>
        ${sprite('printer', 'ov-sprite')}
        <div class="ov-big">FABRICATOR ACQUIRED</div>
        <p class="ov-text"><b style="color:#fff">${esc(a.model || 'Your printer')}</b> is online. You can now materialize objects out of molten plastic.</p>
        <p class="ov-text" style="color:var(--violet)">NEW ZONE UNLOCKED: FABRICATION CORE</p>
        <button class="btn wide" data-act="ov-go" data-href="#/sector/core">ENTER THE CORE</button>
        <div class="press">+${ACQ_XP} XP</div>
      </div></div>`
    });
  }

  /* ─── Commit: save, then celebrate what changed ───── */
  let lastStats = computeStats();
  // Catch up on upgrades earned before this version, silently.
  if (checkAchievements(lastStats).length) { save(); lastStats = computeStats(); }

  function commit() {
    save();
    const before = lastStats;
    let st = computeStats();
    const fresh = checkAchievements(st);
    if (fresh.length) { save(); st = computeStats(); }
    lastStats = st;
    fresh.forEach((a, i) => setTimeout(() => {
      toast('UPGRADE ACQUIRED', a.n, { icon: 'trophy' });
      Sound.play('ach');
    }, 250 + i * 450));
    if (st.level > before.level) setTimeout(() => levelUpOverlay(st), fresh.length ? 700 : 350);
    renderHud(st, st.xp > before.xp);
    return st;
  }

  function markToday() {
    const t = todayStr();
    if (!S.days.includes(t)) {
      S.days.push(t);
      if (S.days.length > 400) S.days = S.days.slice(-400);
    }
  }

  /* ─── HUD & nav ───────────────────────────────────── */
  const hud = $('#hud');
  const nav = $('#nav');
  const view = $('#view');

  function tanksHTML(pct, n = 10, cls = 'tanks') {
    let out = `<div class="${cls}" role="img" aria-label="${Math.round(pct * 100)} percent">`;
    for (let i = 0; i < n; i++) {
      const f = Math.min(1, Math.max(0, pct * n - i));
      if (f >= 1) out += '<span class="tank full"></span>';
      else if (f > 0) out += `<span class="tank part" style="--p:${Math.round(f * 100)}%"></span>`;
      else out += '<span class="tank"></span>';
    }
    return out + '</div>';
  }

  function renderHud(st = lastStats, bump = false) {
    hud.innerHTML = `
      <div class="hud-row">
        <span class="hud-lv">LV${pad2(st.level)}</span>
        <span class="hud-rank">${esc(st.rank)}</span>
        <span class="hud-stat">MAP <b>${st.mapPct}%</b></span>
        <span class="hud-stat" title="Daily streak" style="display:inline-flex;align-items:center;gap:3px;color:var(--orange)">${sprite('flame')}<b style="color:var(--orange)">${st.streak}</b></span>
      </div>
      <div class="hud-row">
        <span class="hud-label">XP</span>
        ${tanksHTML(st.pct, 10, 'tanks' + (bump ? ' bump' : ''))}
        <span class="hud-xp">${st.max ? 'MAX' : `${st.xpIn}/${st.need}`}</span>
      </div>`;
  }

  function renderNav(tab) {
    const items = [['map', '#/', 'MAP'], ['scan', '#/scan', 'SCAN'], ['log', '#/log', 'LOG'], ['status', '#/status', 'STATUS']];
    const icons = { map: 'map', scan: 'scan', log: 'log', status: 'trophy' };
    nav.innerHTML = '<div class="nav-inner">' + items.map(([id, href, label]) =>
      `<a class="nav-btn${tab === id ? ' on' : ''}" href="${href}"${tab === id ? ' aria-current="page"' : ''}>${sprite(icons[id])}<span>${label}</span></a>`
    ).join('') + '</div>';
  }

  /* ─── Shared bits ─────────────────────────────────── */
  function pips(n) {
    let s = '<span class="pips" aria-hidden="true">';
    for (let i = 1; i <= 5; i++) s += `<i class="pip${i <= n ? ' on' : ''}"></i>`;
    return s + '</span>';
  }
  const costLabel = (q) => D.COST_TIERS[q.cost];
  const waypointSet = () => new Set(S.quiz ? S.quiz.waypoints : []);

  function nozPanel(text, opts = {}) {
    return `<section class="panel tight" style="--accent:#3df5ff">
      ${opts.tap ? '<button class="noz" data-act="tip-next" aria-label="Next tip from NOZ-1">' : '<div class="noz">'}
        ${sprite('drone', 'noz-bot')}
        <div class="noz-say"><div class="noz-name">NOZ-1${opts.label ? ' · ' + esc(opts.label) : ''}</div><div>${text}</div>${opts.tap ? '<div class="noz-tap">TAP FOR NEXT TIP ▸</div>' : ''}</div>
      ${opts.tap ? '</button>' : '</div>'}
    </section>`;
  }

  function questCard(q, way) {
    const p = prog(q);
    const locked = isLocked(q.sector);
    const tag = locked ? 'div' : 'a';
    const href = locked ? '' : ` href="#/quest/${q.id}"`;
    return `<${tag} class="panel link qcard${locked ? ' locked' : ''}"${href} style="--accent:${q.sector.color}">
      <div class="qno${p.cleared ? ' cleared' : ''}">${q.no}${p.cleared ? sprite('check') : locked ? sprite('lock') : ''}</div>
      <div>
        <div class="h2">${esc(q.t)}</div>
        <div class="chips">
          ${q.boss ? '<span class="chip boss">BOSS</span>' : ''}
          ${way && way.has(q.id) ? '<span class="chip way">★ WAYPOINT</span>' : ''}
          <span class="chip${q.cost === 0 ? ' free' : ''}">${costLabel(q)}</span>
          <span class="chip">THREAT ${pips(q.threat)}</span>
          ${q.odds ? `<span class="chip acc">ODDS ${D.ODDS[q.odds]}</span>` : '<span class="chip acc">INTEL</span>'}
        </div>
        <div class="bar" aria-hidden="true"><i style="width:${(p.done / p.total) * 100}%"></i></div>
        <div class="bar-label" style="margin:4px 0 0"><span>${p.done}/${p.total} OBJECTIVES</span><span>${p.cleared ? 'CLEARED' : `UP TO ${q.steps.length * stepXP(q) + clearXP(q)} XP`}</span></div>
      </div>
    </${tag}>`;
  }

  /* ─── Map (SVG) ───────────────────────────────────── */
  function mapSVG() {
    const R = 12, G = 3, PADX = 5, LABEL = 10, COLS = 3, GUT = 10;
    const way = waypointSet();
    const blocks = SECTORS.map((s) => {
      const n = s.quests.length;
      const cols = Math.min(COLS, n);
      const rows = Math.ceil(n / COLS);
      return { s, cols, rows, w: PADX * 2 + cols * R + (cols - 1) * G, h: LABEL + PADX + rows * R + (rows - 1) * G + PADX };
    });
    const colW = Math.max(...blocks.map((b) => b.w));
    const rowsN = Math.max(...SECTORS.map((s) => s.grid[1])) + 1;
    const rowH = new Array(rowsN).fill(0);
    blocks.forEach((b) => { rowH[b.s.grid[1]] = Math.max(rowH[b.s.grid[1]], b.h); });
    const rowY = [];
    let y = 3;
    for (let r = 0; r < rowsN; r++) { rowY[r] = y; y += rowH[r] + GUT; }
    const W = 3 * colW + 2 * GUT + 6;
    const H = y - GUT + 3;
    const by = {};
    blocks.forEach((b) => {
      b.x = 3 + b.s.grid[0] * (colW + GUT) + (colW - b.w) / 2;
      b.y = rowY[b.s.grid[1]] + (rowH[b.s.grid[1]] - b.h) / 2;
      b.cx = b.x + b.w / 2;
      b.cy = b.y + b.h / 2;
      by[b.s.id] = b;
    });

    const LINKS = [['brief', 'signal'], ['salvage', 'signal'], ['signal', 'access'], ['salvage', 'barter'], ['signal', 'forge'], ['access', 'credit'], ['barter', 'forge'], ['forge', 'credit'], ['forge', 'core']];
    let corridors = '';
    LINKS.forEach(([a, b]) => {
      const A = by[a], B = by[b];
      corridors += `<line x1="${A.cx}" y1="${A.cy}" x2="${B.cx}" y2="${B.cy}" stroke="#2e2868" stroke-width="5"/>`;
      corridors += `<line x1="${A.cx}" y1="${A.cy}" x2="${B.cx}" y2="${B.cy}" stroke="#0a0820" stroke-width="2"/>`;
    });

    let rooms = '';
    blocks.forEach((b) => {
      const s = b.s;
      const locked = isLocked(s);
      const st = lastStats.sec[s.id];
      const done = st.cleared === st.total;
      rooms += `<a href="#/sector/${s.id}" aria-label="Sector ${s.code} ${esc(s.name)}, ${st.cleared} of ${st.total} rooms cleared${locked ? ', locked' : ''}">`;
      rooms += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#090720" stroke="${locked ? '#3a3560' : s.color}" stroke-opacity="${done ? 1 : 0.55}" stroke-width="1"/>`;
      rooms += `<text x="${b.x + 3}" y="${b.y + 7.2}" class="sector-label" fill="${locked ? '#6d6aa0' : s.color}">${s.code} ${locked ? '???' : esc(s.name.split(' ')[0])}</text>`;
      s.quests.forEach((q, i) => {
        const cx = b.x + PADX + (i % COLS) * (R + G);
        const cy = b.y + LABEL + Math.floor(i / COLS) * (R + G);
        const p = prog(q);
        let fill = '#141238', stroke = '#3a3478', extra = '';
        if (locked) { fill = '#100e26'; stroke = '#2a2650'; }
        else if (p.cleared) { fill = s.color; stroke = '#ffffff'; }
        else if (p.done > 0) { fill = s.color; stroke = s.color; extra = ' fill-opacity="0.35"'; }
        rooms += `<rect x="${cx}" y="${cy}" width="${R}" height="${R}" fill="${fill}"${extra} stroke="${stroke}" stroke-width="1"/>`;
        if (!locked && p.cleared) rooms += `<rect x="${cx + 4}" y="${cy + 4}" width="4" height="4" fill="#05040c" fill-opacity="0.45"/>`;
        if (!locked && q.boss && !p.cleared) rooms += `<rect x="${cx + 4}" y="${cy + 4}" width="4" height="4" fill="#ff4d4d"/>`;
        if (!locked && way.has(q.id) && !p.cleared) rooms += `<rect class="room-way" x="${cx + 3}" y="${cy + 3}" width="6" height="6" fill="#ffd23f"/>`;
      });
      if (locked) {
        const lx = b.cx - 6, ly = b.y + LABEL + 2;
        rooms += `<g transform="translate(${lx} ${ly})" color="#8d86c9">${sprite('lock').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`;
      }
      rooms += '</a>';
    });

    return `<svg class="map-svg" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="group" aria-label="Sector map">${corridors}${rooms}</svg>`;
  }

  /* ─── Daily directive ─────────────────────────────── */
  function dailyPick() {
    const today = todayStr();
    if (S.daily && S.daily.date === today && S.daily.step) {
      const q = QMAP[S.daily.step.split('.')[0]];
      if (q && !isLocked(q.sector)) return S.daily;
    }
    const way = waypointSet();
    const pool = [];
    QUESTS.forEach((q) => {
      if (isLocked(q.sector)) return;
      const i = q.steps.findIndex((_, k) => !S.steps[sid(q, k)]);
      if (i < 0) return;
      const w = (way.has(q.id) ? 4 : 1) + (q.sector.id === 'brief' && !S.quiz ? 2 : 0) + (q.sector.id === 'core' ? 3 : 0);
      for (let k = 0; k < w; k++) pool.push(sid(q, i));
    });
    if (!pool.length) return null;
    S.daily = { date: today, step: pool[hashStr(today + ':' + Object.keys(S.steps).length) % pool.length] };
    save();
    return S.daily;
  }

  function dailyPanel(st) {
    const d = dailyPick();
    if (!d) {
      return `<section class="panel" style="--accent:#ff8a2a"><h2 class="ptitle">${sprite('flame')} DAILY DIRECTIVE</h2><p>Every room on the map is cleared. Legendary.</p></section>`;
    }
    const q = QMAP[d.step.split('.')[0]];
    const i = Number(d.step.split('.')[1]);
    const done = !!S.steps[d.step];
    return `<a class="panel link" href="#/quest/${q.id}" style="--accent:#ff8a2a">
      <h2 class="ptitle">${sprite('flame')} DAILY DIRECTIVE <span class="streak">STREAK ${st.streak}</span></h2>
      <div class="daily">
        ${sprite('flame', 'fl')}
        <div>
          <div class="kicker" style="color:${q.sector.color}">ROOM ${q.no} · ${esc(q.t)}</div>
          <div${done ? ' class="dim"' : ''}>${done ? '✓ ' : ''}${esc(q.steps[i])}</div>
          <div class="noz-tap" style="color:var(--orange)">${done ? 'DIRECTIVE COMPLETE · COME BACK TOMORROW' : `+${stepXP(q)} XP · TAP TO ENGAGE ▸`}</div>
        </div>
      </div>
    </a>`;
  }

  /* ─── Views ───────────────────────────────────────── */
  function viewMap() {
    const st = lastStats;
    const way = waypointSet();
    const tip = D.TIPS[S.tip % D.TIPS.length];

    let html = nozPanel(esc(tip), { tap: true, label: 'FIELD TIP' });
    html += dailyPanel(st);

    html += `<section class="panel">
      <h2 class="ptitle">${sprite('map')} SECTOR MAP · ${st.mapPct}%</h2>
      <div class="map-wrap">${mapSVG()}</div>
      <div class="map-legend">
        <span><i class="lg"></i>UNEXPLORED</span>
        <span><i class="lg ex"></i>IN PROGRESS</span>
        <span><i class="lg cl"></i>CLEARED</span>
        <span><i class="lg wy"></i>WAYPOINT</span>
      </div>
    </section>`;

    if (S.quiz) {
      const wq = S.quiz.waypoints.map((id) => QMAP[id]).filter((q) => q && !prog(q).cleared).slice(0, 3);
      if (wq.length) {
        html += `<h2 class="ptitle" style="margin-top:20px;--accent:#ffd23f">${sprite('star')} NEXT WAYPOINTS</h2>`;
        html += wq.map((q) => questCard(q, way)).join('');
      }
    } else {
      html += `<a class="panel link" href="#/scan" style="--accent:#ffd23f">
        <h2 class="ptitle">${sprite('scan')} ROUTE SCAN AVAILABLE</h2>
        <p>Answer 7 quick questions and NOZ-1 will plot the best acquisition route for your budget, time and skills.</p>
        <span class="btn sm">RUN SCAN ▸</span>
      </a>`;
    }

    html += `<h2 class="ptitle" style="margin-top:20px">${sprite('scan')} SECTORS</h2>`;
    SECTORS.forEach((s) => {
      const ss = st.sec[s.id];
      const locked = isLocked(s);
      html += `<a class="panel link sector-card${locked ? ' locked' : ''}" href="#/sector/${s.id}" style="--accent:${s.color}">
        <div class="sector-icon">${sprite(locked ? 'lock' : s.icon)}</div>
        <div>
          <div class="kicker">SECTOR ${s.code} · ${locked ? 'LOCKED' : 'ROUTE: ' + esc(s.route)}</div>
          <div class="h2">${locked ? '??? ??????' : esc(s.name)}</div>
          <div class="bar" style="margin-top:8px;height:8px" aria-hidden="true"><i style="width:${(ss.steps / ss.totalSteps) * 100}%"></i></div>
          <div class="bar-label" style="margin:4px 0 0"><span>${ss.cleared}/${ss.total} ROOMS CLEARED</span><span>${Math.floor((ss.steps / ss.totalSteps) * 100)}%</span></div>
        </div>
      </a>`;
    });

    if (S.acquired) {
      html += `<a class="panel link trophy-card" href="#/sector/core" style="--accent:#b98cff">
        ${sprite('printer', 'big')}
        <div class="kicker">FABRICATOR ONLINE</div>
        <div class="h2">${esc(S.acquired.model || 'Your printer')}</div>
        <p class="dim small" style="margin-top:6px">Acquired ${esc(S.acquired.date || '')} for ${money(S.acquired.cost)}</p>
      </a>`;
    } else {
      html += `<a class="btn big-cta" href="#/acquire" style="margin-top:14px">${sprite('printer')} I GOT A PRINTER!</a>`;
    }
    html += `<p class="foot">Prices, programs and stores change. Double-check before you spend.</p>`;
    return { html, tab: 'map' };
  }

  function viewSector(id) {
    const s = SMAP[id];
    if (!s) return viewMap();
    const st = lastStats.sec[s.id];
    const locked = isLocked(s);
    const way = waypointSet();
    let html = `<a class="crumb" href="#/" data-act="back" data-fallback="#/">◂ SECTOR MAP</a>`;
    html += `<section class="panel${locked ? ' locked' : ''}">
      <div class="sector-head">
        <div class="sector-icon">${sprite(locked ? 'lock' : s.icon)}</div>
        <div>
          <div class="kicker">SECTOR ${s.code} · ROUTE: ${esc(s.route)}</div>
          <h1 class="h1">${esc(s.name)}</h1>
        </div>
      </div>
      <p>${esc(s.blurb)}</p>
      <div class="bar-label" style="margin-top:12px"><span>${st.cleared}/${st.total} ROOMS CLEARED</span><span>${st.steps}/${st.totalSteps} OBJECTIVES</span></div>
      <div class="bar" aria-hidden="true"><i style="width:${(st.steps / st.totalSteps) * 100}%"></i></div>
    </section>`;
    if (locked) {
      html += nozPanel('This sector is sealed. Acquire a fabricator and log it to open the blast doors.', { label: 'LOCKED' });
      html += `<a class="btn big-cta" href="#/acquire">${sprite('printer')} I GOT A PRINTER!</a>`;
    }
    html += s.quests.map((q) => questCard(q, way)).join('');
    html += `<p class="legend">${esc(D.COST_LEGEND)}<br>THREAT = DIFFICULTY · ODDS = CHANCE IT LANDS YOU A PRINTER</p>`;
    return { html, tab: 'map', accent: s.color };
  }

  function viewQuest(id) {
    const q = QMAP[id];
    if (!q) return viewMap();
    const s = q.sector;
    const p = prog(q);
    const locked = isLocked(s);
    const daily = S.daily && S.daily.date === todayStr() ? S.daily.step : null;
    let html = `<a class="crumb" href="#/sector/${s.id}" data-act="back" data-fallback="#/sector/${s.id}">◂ SECTOR ${s.code} // ${esc(s.name)}</a>`;
    html += `<section class="panel">
      <div class="kicker">ROOM ${q.no}${q.boss ? ' · <span style="color:var(--red)">BOSS ROOM</span>' : ''}</div>
      <h1 class="h1">${esc(q.t)}</h1>
      <p style="margin-top:10px">${esc(q.sum)}</p>
      <div class="stats">
        <div class="stat"><div class="k">COST</div><div class="v">${esc(q.price)}</div></div>
        <div class="stat"><div class="k">THREAT</div><div class="v">${pips(q.threat)}</div></div>
        <div class="stat"><div class="k">TIME</div><div class="v">${esc(q.time)}</div></div>
        <div class="stat"><div class="k">ODDS</div><div class="v">${q.odds ? D.ODDS[q.odds] : 'INTEL'}</div></div>
        <div class="stat"><div class="k">CLEAR BONUS</div><div class="v">+${clearXP(q)} XP</div></div>
      </div>
      ${p.cleared ? '<div class="cleared-stamp">ROOM CLEARED</div>' : ''}
    </section>`;

    if (locked) html += nozPanel('Sector sealed. Log your fabricator to start these objectives.', { label: 'LOCKED' });

    html += `<section class="panel">
      <h2 class="ptitle">${sprite('check')} OBJECTIVES ${p.done}/${p.total}</h2>
      <ul class="steps">${q.steps.map((t, i) => {
        const k = sid(q, i);
        const done = !!S.steps[k];
        return `<li><button class="step${done ? ' done' : ''}${daily === k ? ' daily' : ''}" data-act="step" data-step="${k}" aria-pressed="${done}"${locked ? ' disabled' : ''}>
          <span class="box">${sprite('check')}</span><span class="stxt">${esc(t)}</span><span class="sxp">+${stepXP(q)} XP</span></button></li>`;
      }).join('')}</ul>
    </section>`;

    if (q.warn) {
      html += `<section class="hazard"><h2 class="ptitle">${sprite('warn')} HAZARD</h2><p>${esc(q.warn)}</p></section>`;
    }
    if (q.tips && q.tips.length) {
      html += `<section class="panel tight" style="--accent:#3df5ff"><div class="noz">${sprite('drone', 'noz-bot')}
        <div class="noz-say"><div class="noz-name">NOZ-1 · INTEL</div><ul class="tips">${q.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div></div></section>`;
    }
    if (q.links && q.links.length) {
      html += `<section class="panel"><h2 class="ptitle">${sprite('link')} UPLINKS</h2><ul class="links">${q.links.map(([label, url]) =>
        `<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${sprite('link')}<span>${esc(label)}<small>${esc(url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</small></span></a></li>`
      ).join('')}</ul></section>`;
    }

    const prev = s.quests[q.idx - 1];
    const next = s.quests[q.idx + 1];
    html += `<div class="qnav">
      ${prev ? `<a class="btn ghost" href="#/quest/${prev.id}">◂ ${prev.no}</a>` : `<a class="btn ghost" href="#/sector/${s.id}" data-act="back" data-fallback="#/sector/${s.id}">◂ SECTOR</a>`}
      ${next ? `<a class="btn" href="#/quest/${next.id}">ROOM ${next.no} ▸</a>` : `<a class="btn" href="#/sector/${s.id}" data-act="back" data-fallback="#/sector/${s.id}">SECTOR ▸</a>`}
    </div>`;
    return { html, tab: 'map', accent: s.color };
  }

  /* ─── Route scanner (quiz) ────────────────────────── */
  let quiz = null; // { i, answers } while scanning

  function scoreQuiz(answers) {
    const W = {};
    answers.forEach((ai, qi) => {
      const weights = D.QUIZ[qi].a[ai][1];
      Object.keys(weights).forEach((k) => { W[k] = (W[k] || 0) + weights[k]; });
    });
    const scored = QUESTS
      .filter((q) => ROUTE_SECTORS.includes(q.sector.id))
      .map((q) => {
        let sc = q.tags.reduce((n, t) => n + (W[t] || 0), 0);
        sc += (q.odds || 1.5) * 1.2;
        return { q, sc };
      })
      .sort((a, b) => b.sc - a.sc);
    const sectors = {};
    ROUTE_SECTORS.forEach((id) => {
      const top = scored.filter((x) => x.q.sector.id === id).slice(0, 3);
      sectors[id] = top.reduce((n, x) => n + x.sc, 0) / Math.max(1, top.length);
    });
    const order = ROUTE_SECTORS.slice().sort((a, b) => sectors[b] - sectors[a]);
    return {
      answers,
      date: todayStr(),
      route: order[0],
      backup: order[1],
      scores: sectors,
      waypoints: scored.slice(0, 6).map((x) => x.q.id)
    };
  }

  function viewScan() {
    let html = '';
    if (quiz) {
      const Q = D.QUIZ[quiz.i];
      html += `<section class="panel" style="--accent:#ffd23f">
        <div class="qprog">${D.QUIZ.map((_, i) => `<i class="${i <= quiz.i ? 'on' : ''}"></i>`).join('')}</div>
        <div class="kicker">SCAN ${quiz.i + 1} / ${D.QUIZ.length}</div>
        <h1 class="h1">${esc(Q.q)}</h1>
        <div class="answers">${Q.a.map((a, i) => `<button class="answer" data-act="quiz-answer" data-i="${i}"><span class="key">${String.fromCharCode(65 + i)}</span><span>${esc(a[0])}</span></button>`).join('')}</div>
      </section>
      <div class="btn-row"><button class="btn ghost sm" data-act="quiz-cancel">ABORT SCAN</button>${quiz.i > 0 ? '<button class="btn ghost sm" data-act="quiz-back">◂ BACK</button>' : ''}</div>`;
      return { html, tab: 'scan', accent: '#ffd23f' };
    }

    if (!S.quiz) {
      html += nozPanel('I can scan your situation and plot the fastest, cheapest route to a fabricator. Seven questions. No wrong answers.', { label: 'ROUTE SCANNER' });
      html += `<section class="panel" style="--accent:#ffd23f">
        <h2 class="ptitle">${sprite('scan')} ROUTE SCANNER</h2>
        <p>The scanner weighs your budget, timeline, tinkering tolerance, trade goods, community and design interest against every route in the guide.</p>
        <p class="dim">You get a primary route, a backup route and 6 waypoint rooms marked on your map.</p>
        <button class="btn wide" data-act="quiz-start">${sprite('scan')} BEGIN SCAN (+${QUIZ_XP} XP)</button>
      </section>`;
      return { html, tab: 'scan', accent: '#ffd23f' };
    }

    const R = S.quiz;
    const main = SMAP[R.route];
    const backup = SMAP[R.backup];
    const max = Math.max(...ROUTE_SECTORS.map((id) => R.scores[id]), 1);
    const way = waypointSet();
    html += `<section class="panel" style="--accent:${main.color}">
      <div class="kicker">ROUTE ANALYSIS COMPLETE · ${esc(R.date)}</div>
      <div class="sector-head" style="margin-top:8px">
        <div class="sector-icon">${sprite(main.icon)}</div>
        <div><div class="kicker">PRIMARY ROUTE · ${esc(main.route)}</div><h1 class="h1">${esc(main.name)}</h1></div>
      </div>
      <p>${esc(main.blurb)}</p>
      <p class="dim">BACKUP ROUTE: <span style="color:${backup.color}">${esc(backup.name)}</span> (${esc(backup.route)})</p>
      <a class="btn wide" href="#/sector/${main.id}" style="margin-top:6px">ENGAGE PRIMARY ROUTE ▸</a>
    </section>`;
    html += `<section class="panel" style="--accent:#ffd23f"><h2 class="ptitle">${sprite('scan')} ROUTE MATCH</h2><div class="rank-bars">
      ${ROUTE_SECTORS.slice().sort((a, b) => R.scores[b] - R.scores[a]).map((id) => {
        const s = SMAP[id];
        const pct = Math.max(4, Math.round((Math.max(0, R.scores[id]) / max) * 100));
        return `<div class="rank-bar" style="--accent:${s.color}"><span style="color:${s.color}">${esc(s.name.split(' ')[0])}</span><div class="bar"><i style="width:${pct}%"></i></div><span class="n">${pct}</span></div>`;
      }).join('')}
    </div></section>`;
    html += `<h2 class="ptitle" style="margin-top:20px;--accent:#ffd23f">${sprite('star')} YOUR WAYPOINTS</h2>`;
    html += R.waypoints.map((id) => QMAP[id]).filter(Boolean).map((q) => questCard(q, way)).join('');
    html += `<div class="btn-row" style="margin-top:14px"><button class="btn ghost wide" data-act="quiz-start">${sprite('scan')} RESCAN</button></div>`;
    return { html, tab: 'scan', accent: '#ffd23f' };
  }

  /* ─── Log: credits, leads, notes ──────────────────── */
  function viewLog() {
    const c = S.credits;
    const pct = c.goal > 0 ? Math.min(1, c.saved / c.goal) : 0;
    let html = `<section class="panel" style="--accent:#ffd23f">
      <h2 class="ptitle">${sprite('coin')} CREDIT CACHE</h2>
      <div class="row" style="align-items:baseline"><span class="cache-num">${money(c.saved)}</span><span class="dim">/ ${c.goal > 0 ? money(c.goal) + ' GOAL' : 'NO GOAL SET'}</span></div>
      ${tanksHTML(pct, 10, 'cache-tanks')}
      <div class="bar-label"><span>${Math.round(pct * 100)}% CHARGED</span><span>${c.goal > c.saved ? money(c.goal - c.saved) + ' TO GO' : c.goal > 0 ? 'GOAL REACHED' : ''}</span></div>
      <div class="btn-row" style="margin:10px 0 14px">
        <button class="btn sm" data-act="credit" data-amt="5">+$5</button>
        <button class="btn sm" data-act="credit" data-amt="10">+$10</button>
        <button class="btn sm" data-act="credit" data-amt="25">+$25</button>
        <button class="btn sm ghost" data-act="credit" data-amt="-5">−$5</button>
      </div>
      <form data-form="credit" class="grid2" autocomplete="off">
        <div class="field"><label for="amt">Amount</label><input class="input" id="amt" name="amt" inputmode="decimal" placeholder="0.00"></div>
        <div class="field"><span class="flabel">&nbsp;</span><div class="btn-row" style="flex-wrap:nowrap"><button class="btn sm" name="op" value="add" style="flex:1">ADD</button><button class="btn sm ghost" name="op" value="sub" style="flex:1">SPEND</button></div></div>
      </form>
      <form data-form="goal" class="grid2" autocomplete="off">
        <div class="field"><label for="goal">Savings goal</label><input class="input" id="goal" name="goal" inputmode="decimal" placeholder="e.g. 250" value="${c.goal || ''}"></div>
        <div class="field"><span class="flabel">&nbsp;</span><button class="btn sm ghost">SET GOAL</button></div>
      </form>
      <p class="dim small">Include filament and supplies. Even a free printer route needs about $20–40.</p>
    </section>`;

    html += `<section class="panel" style="--accent:#3df5ff">
      <h2 class="ptitle">${sprite('tower')} SIGNALS · ${S.leads.length} ${S.leads.length === 1 ? 'LEAD' : 'LEADS'}</h2>
      <p class="dim small">Track every lead: listings, people who might have a printer, trade offers, contests, grants.</p>
      <form data-form="lead" autocomplete="off">
        <div class="field"><label for="lw">What / who</label><input class="input" id="lw" name="what" required maxlength="120" placeholder="Ender-3 on Marketplace, Aunt Kim's old printer…"></div>
        <div class="grid2">
          <div class="field"><label for="lt">Type</label><select class="input" id="lt" name="type">${LEAD_TYPES.map((t) => `<option>${t}</option>`).join('')}</select></div>
          <div class="field"><label for="lp">Price / cost</label><input class="input" id="lp" name="price" maxlength="40" placeholder="$0"></div>
        </div>
        <div class="field"><label for="ls">Where / contact</label><input class="input" id="ls" name="where" maxlength="120" placeholder="Buy Nothing group, link, phone…"></div>
        <div class="field"><label for="ln">Notes</label><input class="input" id="ln" name="note" maxlength="240" placeholder="Needs new nozzle, pickup Saturday…"></div>
        <button class="btn wide">${sprite('tower')} LOG SIGNAL</button>
      </form>
      <hr class="dash">
      ${S.leads.length ? S.leads.slice().reverse().map((l) => `<div class="lead">
        <div class="lead-top">
          <div class="lead-what">${esc(l.what)}</div>
          <button class="chip-btn st-${l.status.toLowerCase()}" data-act="lead-status" data-id="${esc(l.id)}" aria-label="Status ${esc(l.status)}, tap to change">${esc(l.status)} ▸</button>
        </div>
        <div class="lead-meta">${[l.type, l.price, l.where].filter(Boolean).map(esc).join(' · ')}</div>
        ${l.note ? `<div class="lead-meta">${esc(l.note)}</div>` : ''}
        <div style="text-align:right"><button class="icon-btn" data-act="lead-del" data-id="${esc(l.id)}">DELETE ✕</button></div>
      </div>`).join('') : '<p class="empty">No signals yet. Every lead counts.</p>'}
    </section>`;

    html += `<section class="panel" style="--accent:#b98cff">
      <h2 class="ptitle">${sprite('log')} FIELD NOTES</h2>
      <label class="sr" for="notes">Field notes</label>
      <textarea class="input" id="notes" data-input="notes" placeholder="Things I want to print, contacts, ideas, prices I've seen…">${esc(S.notes)}</textarea>
      <p class="dim small" style="margin-top:6px">Saved automatically.</p>
    </section>`;
    return { html, tab: 'log', accent: '#3df5ff' };
  }

  /* ─── Status: pilot, upgrades, settings, save ─────── */
  function viewStatus() {
    const st = lastStats;
    const got = ACH.filter((a) => S.ach[a.id]).length;
    let html = `<section class="panel" style="--accent:#ffd23f">
      <div class="pilot">
        ${sprite('drone', 'noz-bot')}
        <div>
          <div class="kicker">PILOT · LV ${pad2(st.level)}</div>
          <h1 class="h1" style="color:var(--amber)">${esc(st.rank)}</h1>
          <div class="bar-label" style="margin-top:8px"><span>${st.xp} XP TOTAL</span><span>${st.max ? 'MAX RANK' : `${st.need - st.xpIn} XP TO LV ${pad2(st.level + 1)}`}</span></div>
          ${tanksHTML(st.pct)}
        </div>
      </div>
    </section>
    <section class="panel"><h2 class="ptitle">${sprite('scan')} TELEMETRY</h2><div class="statgrid">
      <div class="stat"><div class="k">OBJECTIVES</div><div class="v">${st.steps}/${TOTAL_STEPS}</div></div>
      <div class="stat"><div class="k">ROOMS</div><div class="v">${st.rooms}/${QUESTS.length}</div></div>
      <div class="stat"><div class="k">BOSSES</div><div class="v">${st.bosses}/${QUESTS.filter((q) => q.boss).length}</div></div>
      <div class="stat"><div class="k">MAP</div><div class="v">${st.mapPct}%</div></div>
      <div class="stat"><div class="k">STREAK</div><div class="v">${st.streak}<span class="dim" style="font-size:9px"> BEST ${st.bestStreak}</span></div></div>
      <div class="stat"><div class="k">SIGNALS</div><div class="v">${S.leads.length}</div></div>
    </div></section>`;

    if (S.acquired) {
      const routeName = (ACQ_ROUTES.find((r) => r[0] === S.acquired.route) || ['', 'Other'])[1];
      html += `<section class="panel trophy-card" style="--accent:#ff3fb4">
        <h2 class="ptitle">${sprite('printer')} FABRICATOR</h2>
        ${sprite('printer', 'big')}
        <div class="h2">${esc(S.acquired.model || 'Your printer')}</div>
        <p class="dim" style="margin-top:6px">${esc(routeName)} · ${money(S.acquired.cost)} · ${esc(S.acquired.date || '')}</p>
        <button class="icon-btn" data-act="acq-undo">UNDO ACQUISITION</button>
      </section>`;
    } else {
      html += `<a class="btn big-cta" href="#/acquire" style="margin-top:4px">${sprite('printer')} I GOT A PRINTER!</a>`;
    }

    html += `<section class="panel" style="--accent:#ffd23f"><h2 class="ptitle">${sprite('trophy')} UPGRADES ${got}/${ACH.length}</h2><div class="ach-grid">
      ${ACH.map((a) => {
        const has = !!S.ach[a.id];
        return `<div class="ach${has ? ' got' : ''}">${sprite(has ? 'trophy' : 'lock')}<div><div class="n">${has ? esc(a.n) : '??????'}</div><div class="d">${esc(a.d)}</div></div></div>`;
      }).join('')}
    </div><p class="dim small" style="margin-top:10px">Each upgrade is worth +${ACH_XP} XP.</p></section>`;

    const toggles = [
      ['sound', 'Sound effects'],
      ['crt', 'CRT scanlines'],
      ['motion', 'Animations'],
      ['boot', 'Boot sequence on launch']
    ];
    html += `<section class="panel"><h2 class="ptitle">${sprite('sound')} SYSTEM</h2>
      ${toggles.map(([k, label]) => `<button class="toggle" role="switch" aria-checked="${!!S.settings[k]}" data-act="setting" data-key="${k}"><span>${label}</span><span class="sw"></span></button>`).join('')}
    </section>`;

    html += `<section class="panel" style="--accent:#5dff6a"><h2 class="ptitle">${sprite('log')} SAVE CODE</h2>
      <p class="dim small">Your progress lives on this device. Back it up with a save code before uninstalling, or move it to another device.</p>
      <div class="btn-row" style="margin:10px 0"><button class="btn sm" data-act="save-copy">COPY CODE</button><button class="btn sm" data-act="save-share">SHARE CODE</button></div>
      <label class="flabel" for="code">Load a save code</label>
      <textarea class="input code-box" id="code" placeholder="Paste a FAB1: code here"></textarea>
      <button class="btn sm ghost" data-act="save-load" style="margin-top:10px">LOAD CODE</button>
    </section>`;

    html += `<section class="panel" style="--accent:#ff4d4d"><h2 class="ptitle">${sprite('warn')} DANGER ZONE</h2>
      <button class="btn danger wide" data-act="reset">RESET ALL PROGRESS</button>
    </section>
    <p class="foot">FABRICATOR v1.0 · Fonts: Press Start 2P, VT323, Silkscreen (SIL OFL)<br>Prices, programs and stores change. Double-check before you spend.</p>`;
    return { html, tab: 'status', accent: '#ffd23f' };
  }

  function viewAcquire() {
    const a = S.acquired || {};
    const html = `<a class="crumb" href="#/" data-act="back" data-fallback="#/">◂ BACK</a>
      ${nozPanel('Signal detected… is that a fabricator? Log it and I will open the FABRICATION CORE.', { label: 'ACQUISITION' })}
      <section class="panel" style="--accent:#ff3fb4">
        <h1 class="h1">LOG ACQUISITION</h1>
        <form data-form="acquire" autocomplete="off" style="margin-top:14px">
          <div class="field"><label for="am">Printer model</label><input class="input" id="am" name="model" maxlength="80" placeholder="e.g. Ender-3 V2" value="${esc(a.model || '')}" required></div>
          <div class="field"><label for="ar">How did you get it?</label><select class="input" id="ar" name="route">${ACQ_ROUTES.map(([v, l]) => `<option value="${v}"${a.route === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="grid2">
            <div class="field"><label for="ac">What you paid</label><input class="input" id="ac" name="cost" inputmode="decimal" placeholder="0" value="${a.cost != null ? esc(a.cost) : ''}"></div>
            <div class="field"><label for="ad">Date</label><input class="input" id="ad" name="date" type="date" value="${esc(a.date || todayStr())}"></div>
          </div>
          <button class="btn big-cta" style="margin-top:6px">${sprite('printer')} CONFIRM ACQUISITION</button>
        </form>
      </section>`;
    return { html, tab: 'status', accent: '#ff3fb4' };
  }

  /* ─── Router ──────────────────────────────────────── */
  let forwardNav = false;
  let currentHash = null;
  let prevHash = null;
  const scrollMem = {};

  function routeResult() {
    const hash = location.hash || '#/';
    const [name, arg] = hash.replace(/^#\/?/, '').split('/');
    switch (name) {
      case 'sector': return viewSector(arg);
      case 'quest': return viewQuest(arg);
      case 'scan': return viewScan();
      case 'log': return viewLog();
      case 'status': return viewStatus();
      case 'acquire': return viewAcquire();
      default: return viewMap();
    }
  }

  function paint(r) {
    view.innerHTML = r.html;
    document.getElementById('app').style.setProperty('--accent', r.accent || '#3df5ff');
    renderNav(r.tab);
  }

  function route() {
    if (currentHash !== null) scrollMem[currentHash] = window.scrollY;
    const hash = location.hash || '#/';
    prevHash = currentHash;
    currentHash = hash;
    if (ovCurrent && !ovCurrent.persist) closeAllOverlays();
    paint(routeResult());
    renderHud();
    if (S.settings.motion) {
      view.classList.remove('enter');
      void view.offsetWidth;
      view.classList.add('enter');
    }
    window.scrollTo(0, forwardNav ? 0 : scrollMem[hash] || 0);
    forwardNav = false;
  }

  /** Re-render the current view in place, keeping scroll and focus. */
  function refresh() {
    const y = window.scrollY;
    const active = document.activeElement;
    const key = active && active.dataset ? (active.dataset.step || active.dataset.key || active.dataset.id) : null;
    paint(routeResult());
    window.scrollTo(0, y);
    if (key) {
      const el = view.querySelector(`[data-step="${key}"],[data-key="${key}"],[data-id="${key}"]`);
      if (el) el.focus({ preventScroll: true });
    }
  }

  function go(hash) {
    forwardNav = true;
    if (location.hash === hash) route();
    else location.hash = hash;
  }

  /* ─── Actions ─────────────────────────────────────── */
  function toggleStep(key, ev) {
    const q = QMAP[key.split('.')[0]];
    if (!q || isLocked(q.sector)) return;
    const wasCleared = prog(q).cleared;
    if (S.steps[key]) {
      delete S.steps[key];
      Sound.play('uncheck');
      floater(ev, `-${stepXP(q)} XP`, true);
    } else {
      S.steps[key] = 1;
      markToday();
      Sound.play('check');
      vibrate(12);
      floater(ev, `+${stepXP(q)} XP`);
    }
    const nowCleared = prog(q).cleared;
    if (!wasCleared && nowCleared) {
      setTimeout(() => Sound.play('clear'), 160);
      toast(q.boss ? 'BOSS DEFEATED' : 'ROOM CLEARED', `${q.t} +${clearXP(q)} XP`, { cls: 'cyan', icon: 'check' });
    }
    commit();
    refresh();
  }

  function encodeSave() {
    const bytes = new TextEncoder().encode(JSON.stringify(S));
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return 'FAB1:' + btoa(bin);
  }
  function decodeSave(code) {
    const raw = String(code).trim().replace(/\s+/g, '');
    if (!raw.startsWith('FAB1:')) throw new Error('prefix');
    const bin = atob(raw.slice(5));
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    if (!obj || typeof obj !== 'object' || !obj.steps) throw new Error('shape');
    return hydrate(obj);
  }

  function copyText(text) {
    if (Android && Android.copyText) { Android.copyText(text); return Promise.resolve(); }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } finally { ta.remove(); }
    return Promise.resolve();
  }

  const ACTIONS = {
    step: (el, ev) => toggleStep(el.dataset.step, ev),
    'tip-next': () => {
      S.tip = (S.tip + 1) % D.TIPS.length;
      save();
      Sound.play('key');
      const say = view.querySelector('.noz-say div:nth-child(2)');
      if (say) say.textContent = D.TIPS[S.tip];
    },
    back: (el, ev) => {
      const fb = el.dataset.fallback;
      if (prevHash === fb && window.history.length > 1) {
        ev.preventDefault();
        history.back();
      }
    },
    'quiz-start': () => { quiz = { i: 0, answers: [] }; Sound.play('start'); go('#/scan'); },
    'quiz-cancel': () => { quiz = null; refresh(); },
    'quiz-back': () => { if (quiz && quiz.i > 0) { quiz.i--; quiz.answers.pop(); Sound.play('uncheck'); refresh(); } },
    'quiz-answer': (el) => {
      if (!quiz) return;
      quiz.answers[quiz.i] = Number(el.dataset.i);
      Sound.play('check');
      if (quiz.i + 1 < D.QUIZ.length) {
        quiz.i++;
        refresh();
        window.scrollTo(0, 0);
      } else {
        S.quiz = scoreQuiz(quiz.answers);
        S.daily = null;
        quiz = null;
        markToday();
        commit();
        refresh();
        window.scrollTo(0, 0);
        flash();
        Sound.play('clear');
      }
    },
    credit: (el) => {
      const amt = Number(el.dataset.amt);
      S.credits.saved = Math.max(0, Math.round((S.credits.saved + amt) * 100) / 100);
      Sound.play(amt > 0 ? 'check' : 'uncheck');
      commit();
      refresh();
    },
    'lead-status': (el) => {
      const l = S.leads.find((x) => x.id === el.dataset.id);
      if (!l) return;
      l.status = LEAD_STATUS[(LEAD_STATUS.indexOf(l.status) + 1) % LEAD_STATUS.length];
      Sound.play(l.status === 'SECURED' ? 'clear' : 'tick');
      commit();
      refresh();
    },
    'lead-del': (el) => {
      const id = el.dataset.id;
      askConfirm('DELETE SIGNAL?', 'This lead will be removed from your log.', 'DELETE', () => {
        S.leads = S.leads.filter((x) => x.id !== id);
        commit();
        refresh();
      });
    },
    setting: (el) => {
      const k = el.dataset.key;
      S.settings[k] = !S.settings[k];
      save();
      applySettings();
      Sound.play('tick');
      refresh();
    },
    'save-copy': () => {
      copyText(encodeSave()).then(() => toast('SAVE CODE', 'Copied to clipboard', { cls: 'cyan', icon: 'log' }))
        .catch(() => toast('SAVE CODE', 'Copy failed. Try Share.', { cls: 'cyan', icon: 'warn' }));
    },
    'save-share': () => {
      const code = encodeSave();
      if (Android && Android.shareText) Android.shareText(code);
      else if (navigator.share) navigator.share({ title: 'FABRICATOR save code', text: code }).catch(() => {});
      else copyText(code).then(() => toast('SAVE CODE', 'Copied to clipboard', { cls: 'cyan', icon: 'log' }));
    },
    'save-load': () => {
      const ta = $('#code');
      try {
        const next = decodeSave(ta.value);
        askConfirm('LOAD SAVE?', 'This replaces all progress on this device with the code you pasted.', 'LOAD', () => {
          S = next;
          save();
          lastStats = computeStats();
          applySettings();
          renderHud();
          refresh();
          toast('SAVE CODE', 'Progress restored', { cls: 'cyan', icon: 'check' });
          Sound.play('clear');
        }, '#5dff6a');
      } catch (e) {
        Sound.play('error');
        toast('SAVE CODE', 'That code is not valid', { icon: 'warn' });
      }
    },
    reset: () => {
      askConfirm('RESET EVERYTHING?', 'All objectives, upgrades, leads, notes and credits will be wiped. Back up a save code first if unsure.', 'RESET', () => {
        S = DEFAULT();
        S.introSeen = true;
        save();
        lastStats = computeStats();
        quiz = null;
        applySettings();
        go('#/');
      });
    },
    'acq-undo': () => {
      askConfirm('UNDO ACQUISITION?', 'FABRICATION CORE will lock again. Its objectives stay saved.', 'UNDO', () => {
        S.acquired = null;
        commit();
        refresh();
      });
    },
    'ov-next': () => { Sound.play('tick'); nextOverlay(); },
    'ov-yes': () => {
      const cb = ovCurrent && ovCurrent.onYes;
      nextOverlay();
      if (cb) cb();
    },
    'ov-go': (el) => { const h = el.dataset.href; closeAllOverlays(); go(h); },
    'intro-scan': () => { closeAllOverlays(); quiz = { i: 0, answers: [] }; Sound.play('start'); go('#/scan'); },
    'intro-map': () => { closeAllOverlays(); }
  };

  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[href^="#/"]');
    const el = ev.target.closest('[data-act]');
    if (el && !el.disabled && ACTIONS[el.dataset.act]) {
      ACTIONS[el.dataset.act](el, ev);
      if (ev.defaultPrevented) return;
    }
    if (a) {
      forwardNav = true;
      Sound.play('tick');
      if (a.getAttribute('href') === location.hash) { ev.preventDefault(); route(); }
    }
  });

  // Unlock audio on the first real gesture.
  ['pointerdown', 'keydown'].forEach((type) => document.addEventListener(type, () => { if (S.settings.sound) Sound.init(); }, { capture: true, passive: true }));

  document.addEventListener('submit', (ev) => {
    const form = ev.target.closest('form[data-form]');
    if (!form) return;
    ev.preventDefault();
    const f = new FormData(form);
    const kind = form.dataset.form;
    if (kind === 'credit') {
      const amt = clampNum(f.get('amt'));
      if (!amt) { Sound.play('error'); return; }
      const op = (ev.submitter && ev.submitter.value) || 'add';
      S.credits.saved = Math.max(0, Math.round((S.credits.saved + (op === 'sub' ? -amt : amt)) * 100) / 100);
      Sound.play(op === 'sub' ? 'uncheck' : 'check');
      commit();
      refresh();
    } else if (kind === 'goal') {
      S.credits.goal = clampNum(f.get('goal'));
      Sound.play('check');
      commit();
      refresh();
    } else if (kind === 'lead') {
      const what = String(f.get('what') || '').trim();
      if (!what) { Sound.play('error'); return; }
      S.leads.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        what,
        type: String(f.get('type') || 'FREE'),
        price: String(f.get('price') || '').trim(),
        where: String(f.get('where') || '').trim(),
        note: String(f.get('note') || '').trim(),
        status: 'SIGNAL',
        created: todayStr()
      });
      markToday();
      Sound.play('check');
      toast('SIGNAL LOGGED', what, { cls: 'cyan', icon: 'tower' });
      commit();
      refresh();
    } else if (kind === 'acquire') {
      const first = !S.acquired;
      S.acquired = {
        model: String(f.get('model') || '').trim(),
        route: String(f.get('route') || 'other'),
        cost: clampNum(f.get('cost')),
        date: String(f.get('date') || todayStr())
      };
      S.daily = null;
      markToday();
      commit();
      history.replaceState(null, '', '#/');
      forwardNav = true;
      route();
      if (first) acquiredOverlay();
      else toast('FABRICATOR', 'Record updated', { cls: 'cyan', icon: 'printer' });
    }
  });

  let notesTimer = null;
  document.addEventListener('input', (ev) => {
    if (ev.target.dataset && ev.target.dataset.input === 'notes') {
      S.notes = ev.target.value.slice(0, 20000);
      clearTimeout(notesTimer);
      notesTimer = setTimeout(save, 400);
    }
  });

  ov.addEventListener('click', (ev) => {
    // Tapping the dark backdrop dismisses celebration cards (not confirmations).
    if (ev.target === ov && ovCurrent && !ovCurrent.onYes && !ovCurrent.persist) nextOverlay();
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && ovCurrent) nextOverlay();
  });

  function applySettings() {
    document.body.classList.toggle('no-crt', !S.settings.crt);
    document.body.classList.toggle('reduce-motion', !S.settings.motion);
    Background.setAnimated(S.settings.motion);
  }

  /* ─── Background: parallax alien ruins ────────────── */
  const Background = (function () {
    const cv = $('#bg');
    const ctx = cv.getContext('2d');
    const SCALE = 3;
    let W = 0, H = 0, stars = [], far = null, near = null, spores = [], moon = null;
    let animated = true, raf = 0, last = 0, t = 0;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function rnd(a, b) { return a + Math.random() * (b - a); }
    function ruins(len, minH, maxH, towerChance) {
      const segs = [];
      let x = 0;
      while (x < len) {
        const w = Math.floor(rnd(3, 11));
        let h = Math.floor(rnd(minH, maxH));
        const tower = Math.random() < towerChance;
        if (tower) h += Math.floor(rnd(maxH * 0.3, maxH * 0.8));
        segs.push({ x, w, h, tower, win: tower && Math.random() < 0.7, wy: Math.floor(rnd(2, Math.max(3, h - 3))) });
        x += w;
      }
      return { segs, len: x };
    }
    function makeMoon(r) {
      const c = document.createElement('canvas');
      c.width = c.height = r * 2 + 2;
      const g = c.getContext('2d');
      for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
          const d = Math.sqrt(x * x + y * y);
          if (d > r) continue;
          const light = (x + y * 0.4) / r;
          const dither = ((x + y) & 1) === 0;
          let col = '#2a1650';
          if (light < -0.35) col = '#ff3fb4';
          else if (light < -0.1) col = dither ? '#ff3fb4' : '#7a2a8c';
          else if (light < 0.25) col = '#4a1f72';
          else if (light < 0.5) col = dither ? '#4a1f72' : '#24113f';
          else col = '#1a0d30';
          if (Math.abs(y + r * 0.25) < 1 && light < 0.3) col = '#b98cff';
          g.fillStyle = col;
          g.fillRect(x + r + 1, y + r + 1, 1, 1);
        }
      }
      return c;
    }
    function gen() {
      const cols = ['#ffffff', '#3df5ff', '#b98cff', '#ff3fb4', '#a9b5dd'];
      stars = Array.from({ length: Math.round((W * H) / 160) }, () => ({
        x: Math.random() * W, y: Math.random() * H * 0.85, big: Math.random() < 0.1,
        p: Math.random() * 6.28, sp: rnd(0.5, 2), c: cols[Math.floor(Math.random() * cols.length)]
      }));
      far = ruins(W * 2, H * 0.1, H * 0.22, 0.22);
      near = ruins(W * 2, H * 0.04, H * 0.09, 0.08);
      spores = Array.from({ length: 16 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: rnd(0.04, 0.14), c: Math.random() < 0.5 ? '#3df5ff' : '#ff3fb4', p: Math.random() * 6.28 }));
      moon = makeMoon(Math.max(10, Math.round(Math.min(W, H) * 0.16)));
    }
    function drawRuins(layer, off, color, edge, winColor) {
      const len = layer.len;
      const o = ((off % len) + len) % len;
      for (let rep = -1; rep <= 1; rep++) {
        layer.segs.forEach((s) => {
          const x = Math.floor(s.x - o + rep * len);
          if (x > W || x + s.w < 0) return;
          const top = H - s.h;
          ctx.fillStyle = color;
          ctx.fillRect(x, top, s.w, s.h);
          ctx.fillStyle = edge;
          ctx.fillRect(x, top, s.w, 1);
          if (s.win) {
            ctx.fillStyle = winColor;
            ctx.fillRect(x + Math.floor(s.w / 2), top + s.wy, 1, 1);
          }
        });
      }
    }
    function draw() {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#04030c');
      g.addColorStop(0.6, '#0d0828');
      g.addColorStop(1, '#1b0d3a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      stars.forEach((s) => {
        const a = 0.35 + 0.65 * Math.abs(Math.sin(s.p + t * 0.02 * s.sp));
        ctx.globalAlpha = a;
        ctx.fillStyle = s.c;
        const x = Math.floor((((s.x - t * 0.01) % W) + W) % W);
        ctx.fillRect(x, Math.floor(s.y), s.big ? 2 : 1, s.big ? 2 : 1);
      });
      ctx.globalAlpha = 1;
      if (moon) ctx.drawImage(moon, Math.floor(W * 0.68), Math.floor(H * 0.12));
      drawRuins(far, t * 0.05, '#150e33', '#2b1d5c', '#3df5ff');
      drawRuins(near, t * 0.16, '#09061a', '#3b2380', '#ff3fb4');
      spores.forEach((p) => {
        const y = (((p.y - t * p.v) % H) + H) % H;
        const x = Math.floor(p.x + Math.sin(p.p + t * 0.02) * 3);
        ctx.globalAlpha = 0.4 + 0.4 * Math.abs(Math.sin(p.p + t * 0.05));
        ctx.fillStyle = p.c;
        ctx.fillRect(x, Math.floor(y), 1, 1);
      });
      ctx.globalAlpha = 1;
    }
    function frame(ts) {
      raf = 0;
      if (!animated || document.hidden) return;
      if (ts - last > 50) {
        t += (ts - last) / 33;
        if (ts - last > 1000) t += 0;
        last = ts;
        draw();
      }
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (raf || !animated || reduced) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function resize() {
      W = Math.max(60, Math.ceil(window.innerWidth / SCALE));
      H = Math.max(80, Math.ceil(window.innerHeight / SCALE));
      cv.width = W;
      cv.height = H;
      gen();
      draw();
    }
    window.addEventListener('resize', () => { clearTimeout(resize.tm); resize.tm = setTimeout(resize, 150); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
    resize();
    return {
      setAnimated(on) {
        animated = on && !reduced;
        if (animated) start();
        else if (raf) { cancelAnimationFrame(raf); raf = 0; draw(); }
      }
    };
  })();

  /* ─── Boot & intro ────────────────────────────────── */
  function intro() {
    if (S.introSeen) return;
    S.introSeen = true;
    save();
    const text = 'Greetings, pilot. I am NOZ-1, your fabrication drone. Our mission: acquire a 3D printer for as few credits as possible, ideally zero. Explore the sectors, clear rooms by completing objectives, and level up as you go. Not sure where to start? Let me scan your situation and plot a route.';
    showOverlay({
      persist: true,
      html: `<div class="ov-card" style="--accent:#3df5ff"><div class="panel" style="text-align:left">
        <div class="noz">${sprite('drone', 'noz-bot')}<div class="noz-say"><div class="noz-name">NOZ-1 · INCOMING TRANSMISSION</div><div id="introText" class="type-cursor"></div></div></div>
        <div class="btn-row" style="margin-top:16px">
          <button class="btn" data-act="intro-scan" style="flex:1">${sprite('scan')} RUN ROUTE SCAN</button>
          <button class="btn ghost" data-act="intro-map" style="flex:1">${sprite('map')} EXPLORE MAP</button>
        </div></div></div>`,
      onShow(root) {
        const el = root.querySelector('#introText');
        if (!S.settings.motion) { el.textContent = text; el.classList.remove('type-cursor'); return; }
        let i = 0;
        const tick = () => {
          if (!el.isConnected) return;
          i = Math.min(text.length, i + 2);
          el.textContent = text.slice(0, i);
          if (i % 6 === 0) Sound.play('key');
          if (i < text.length) setTimeout(tick, 22);
          else el.classList.remove('type-cursor');
        };
        tick();
      }
    });
  }

  function boot(done) {
    let booted = false;
    try { booted = sessionStorage.getItem('fab-booted') === '1'; sessionStorage.setItem('fab-booted', '1'); } catch (e) { /* ignore */ }
    if (!S.settings.boot || booted) { done(); return; }
    const el = $('#boot');
    el.hidden = false;
    el.innerHTML = `<div class="boot-log" id="bootlog" aria-live="polite"></div>
      <div class="boot-title" id="boottitle">
        ${sprite('printer', 'boot-sprite')}
        <div class="logo">FABRICATOR</div>
        <div class="logo-sub">3D PRINTER ACQUISITION PROTOCOL</div>
        <div class="boot-press">TAP TO START</div>
      </div>
      <div class="boot-skip">${QUESTS.length} ROOMS · ${TOTAL_STEPS} OBJECTIVES · ${ACH.length} UPGRADES</div>`;
    const lines = [
      'FABRICATOR OS v1.0 ............ OK',
      `SECTOR DATA ................... ${SECTORS.length} SECTORS`,
      `ROOMS INDEXED ................. ${QUESTS.length}`,
      'NOZ-1 DRONE ................... ONLINE',
      'SCANNING PILOT INVENTORY ......',
      S.acquired ? `> FABRICATOR DETECTED: ${String(S.acquired.model || 'UNKNOWN').toUpperCase()}` : '> NO FABRICATOR DETECTED',
      S.acquired ? '> MISSION: MASTER IT.' : '> MISSION: ACQUIRE ONE.'
    ];
    const log = $('#bootlog');
    const title = $('#boottitle');
    let li = 0, ci = 0, typing = true, timer = 0;
    const showTitle = () => { typing = false; clearTimeout(timer); log.textContent = lines.join('\n'); title.classList.add('on'); };
    const step = () => {
      if (!typing) return;
      if (li >= lines.length) { timer = setTimeout(showTitle, 250); return; }
      ci += 3;
      if (ci >= lines[li].length) { li++; ci = 0; }
      log.textContent = lines.slice(0, li).join('\n') + (li < lines.length ? (li ? '\n' : '') + lines[li].slice(0, ci) : '');
      timer = setTimeout(step, ci === 0 ? 120 : 14);
    };
    if (!S.settings.motion) showTitle(); else step();
    const finish = () => {
      if (typing) { showTitle(); return; }
      el.removeEventListener('click', finish);
      document.removeEventListener('keydown', onKey);
      Sound.init();
      Sound.play('start');
      vibrate(30);
      el.hidden = true;
      el.innerHTML = '';
      done();
    };
    const onKey = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') finish(); };
    el.addEventListener('click', finish);
    document.addEventListener('keydown', onKey);
  }

  /* ─── Start ───────────────────────────────────────── */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (!location.hash || location.hash === '#') history.replaceState(null, '', '#/');
  applySettings();
  window.addEventListener('hashchange', route);
  route();
  boot(intro);

  // Expose a tiny hook for automated checks.
  window.__fab = { get state() { return S; }, stats: () => lastStats, QUESTS, TOTAL_STEPS };
})();
