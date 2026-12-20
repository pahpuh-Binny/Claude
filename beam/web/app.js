/*
 * Beam: video calls between phones.
 *
 * One file drives both the Android app (which hosts this page in a WebView and
 * exposes window.BeamAndroid) and the plain web version.
 *
 * How a call works
 *   Everyone who has Beam open is registered on a PeerJS server under
 *   "beam-v1-<their code>". The server only introduces the two phones; the
 *   video itself goes directly between them over WebRTC (encrypted), or
 *   through a TURN relay when a network blocks direct connections.
 *
 *   caller                              callee
 *   ── data connection ───────────────▶
 *   {t:'ring', name}                    shows the incoming call, rings
 *                    ◀─────────────── {t:'accept', name}   (or 'decline' / 'busy')
 *   peer.call(stream) ───────────────▶  answer(stream)
 *   ◀────────── video both ways ──────▶
 *   {t:'state', mic, cam}  ◀────────▶   mute / camera indicators
 *   {t:'bye'} or {t:'cancel'} ends the call.
 */
'use strict';

(() => {
  const ID_PREFIX = 'beam-v1-';
  const RING_TIMEOUT_MS = 45000;
  const CONNECT_TIMEOUT_MS = 25000;
  const native = window.BeamAndroid || null;
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- storage

  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem('beam.' + key);
        return v == null ? fallback : JSON.parse(v);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try { localStorage.setItem('beam.' + key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
    },
  };

  let profile = store.get('profile', null); // { name, code }
  let people = store.get('people', []);     // [{ code, name, custom, last, dir, result, dur, missed }]
  let server = store.get('server', null);   // { host, port, path, key, secure } or null for the public PeerJS server

  // ---------------------------------------------------------------- helpers

  const CODE_RE = /^[a-z0-9](?:[a-z0-9-]{1,22})[a-z0-9]$/;
  const PALETTE = ['#e8833a', '#d65db1', '#6c7cf0', '#2fa7c9', '#3fb37f', '#c79a1e', '#e0565b', '#8f6ce0'];

  /** Turns whatever was typed or pasted (a code, an invite message or link) into a code. */
  function parseCode(raw) {
    let s = String(raw || '').trim();
    const m = /[?&]call=([A-Za-z0-9-]+)/.exec(s) || /\bcode(?:\s+is)?[:\s]+([A-Za-z0-9-]+)/i.exec(s);
    if (m) s = m[1];
    return s.toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24);
  }
  const isValidCode = (code) => CODE_RE.test(code);

  function generateCode(name) {
    const first = String(name || '').trim().split(/\s+/)[0] || '';
    const base = first.toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '').slice(0, 10) || 'beam';
    return base + '-' + (1000 + Math.floor(Math.random() * 9000));
  }

  const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 30);

  function initials(name) {
    const parts = String(name || '?').trim().split(/[\s_-]+/).filter(Boolean);
    if (!parts.length) return '?';
    const first = Array.from(parts[0])[0] || '?';
    const second = parts.length > 1 && /^\p{L}/u.test(parts[1]) ? Array.from(parts[1])[0] : '';
    return (first + second).toUpperCase();
  }

  function colorFor(code) {
    let h = 0;
    for (const ch of String(code)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return PALETTE[h % PALETTE.length];
  }

  function setAvatar(el, name, code) {
    el.textContent = initials(name);
    el.style.setProperty('--c', colorFor(code));
  }

  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const ss = String(s).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  }

  function fmtWhen(ts) {
    const d = new Date(ts), now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 86400000);
    if (diff === 0) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (diff === 1) return 'Yesterday';
    if (diff < 7) return d.toLocaleDateString([], { weekday: 'long' });
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  let toastTimer = 0;
  function toast(msg, ms = 2800) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  function stopStream(stream) {
    if (stream) stream.getTracks().forEach((t) => t.stop());
  }

  function show(screen) {
    for (const id of ['setup', 'home', 'call']) $('screen-' + id).hidden = id !== screen;
  }

  // ---------------------------------------------------------------- tones (web version; the app uses the phone's ringtone)

  const tones = (() => {
    let ctx = null, ringbackTimer = 0, ringTimer = 0;
    function audio() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    function beep(freqs, dur, vol, delay = 0) {
      const a = audio();
      if (!a) return;
      const t = a.currentTime + delay;
      const g = a.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.setValueAtTime(vol, t + dur - 0.05);
      g.gain.linearRampToValueAtTime(0, t + dur);
      g.connect(a.destination);
      for (const f of freqs) {
        const o = a.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        o.connect(g);
        o.start(t);
        o.stop(t + dur);
      }
    }
    return {
      unlock: audio,
      ringback(on) {
        clearInterval(ringbackTimer);
        ringbackTimer = 0;
        if (!on) return;
        const play = () => beep([440, 480], 1.6, 0.05);
        play();
        ringbackTimer = setInterval(play, 4000);
      },
      ringtone(on) {
        clearInterval(ringTimer);
        ringTimer = 0;
        if (!on) return;
        const play = () => {
          beep([784], 0.18, 0.12);
          beep([988], 0.18, 0.12, 0.22);
          beep([1175], 0.32, 0.12, 0.44);
        };
        play();
        ringTimer = setInterval(play, 2200);
      },
    };
  })();

  // ---------------------------------------------------------------- recents

  const findPerson = (code) => people.find((p) => p.code === code);
  function displayName(code, fallback) {
    const p = findPerson(code);
    return (p && p.name) || fallback || code;
  }

  function savePeople() {
    people.sort((a, b) => (b.last || 0) - (a.last || 0));
    if (people.length > 200) people.length = 200;
    store.set('people', people);
    renderPeople();
  }

  function upsertPerson(code, fields) {
    let p = findPerson(code);
    if (!p) {
      p = { code, name: '', custom: false, last: 0 };
      people.push(p);
    }
    Object.assign(p, fields);
    savePeople();
    return p;
  }

  /** Remembers the name someone announced, unless you renamed them yourself. */
  function learnName(code, name) {
    name = cleanName(name);
    const p = findPerson(code);
    if (name && p && !p.custom && p.name !== name) {
      p.name = name;
      savePeople();
    }
  }

  const RESULT_TEXT = {
    out: { answered: 'Outgoing', 'no-answer': 'No answer', declined: 'Declined', busy: 'Busy', unavailable: 'Not available', cancelled: 'Cancelled', failed: 'Call failed' },
    in: { answered: 'Incoming', missed: 'Missed call', declined: 'Declined', failed: 'Call failed' },
  };

  function renderPeople() {
    const list = $('people-list');
    list.textContent = '';
    $('people-empty').hidden = people.length > 0;
    for (const p of people) {
      const li = document.createElement('li');
      li.className = 'person' + (p.missed ? ' missed' : '');
      li.dataset.code = p.code;
      li.innerHTML =
        '<button class="person-main" type="button" data-act="more">' +
          '<span class="avatar"></span>' +
          '<span class="person-text"><span class="person-name"></span><span class="person-sub"></span></span>' +
        '</button>' +
        '<button class="icon-btn" type="button" data-act="call"><svg><use href="#i-video"/></svg></button>';
      setAvatar(li.querySelector('.avatar'), p.name || p.code, p.code);
      li.querySelector('.person-name').textContent = p.name || p.code;
      li.querySelector('[data-act="call"]').setAttribute('aria-label', `Video call ${p.name || p.code}`);
      const sub = li.querySelector('.person-sub');
      if (p.last) {
        const dirIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        dirIcon.innerHTML = `<use href="#i-${p.dir === 'in' ? 'in' : 'out'}"/>`;
        sub.appendChild(dirIcon);
        const label = (RESULT_TEXT[p.dir] || RESULT_TEXT.out)[p.result] || 'Call';
        const dur = p.result === 'answered' && p.dur ? ` · ${fmtDuration(p.dur)}` : '';
        sub.appendChild(document.createTextNode(`${label}${dur} · ${fmtWhen(p.last)}`));
      } else {
        sub.textContent = p.code;
      }
      list.appendChild(li);
    }
  }

  // ---------------------------------------------------------------- connection to the PeerJS server

  let peer = null;
  let peerState = 'offline';
  let retryTimer = 0;
  let retryDelay = 2000;
  let takenTries = 0;

  function peerOptions() {
    // PeerJS's defaults include public STUN and TURN servers, so calls also work
    // between phones on mobile data or behind strict routers.
    const o = { debug: 1 };
    if (server && server.host) {
      o.host = server.host;
      o.secure = server.secure !== false;
      o.port = Number(server.port) || (o.secure ? 443 : 80);
      o.path = server.path || '/';
      if (server.key) o.key = server.key;
    }
    return o;
  }

  const STATE_LABEL = { online: 'Online', connecting: 'Connecting…', offline: 'Offline', taken: 'Code in use' };
  function setPeerState(state) {
    peerState = state;
    const el = $('status');
    el.dataset.state = state;
    el.querySelector('span').textContent = STATE_LABEL[state];
    const hint = $('status-hint');
    hint.classList.toggle('warn', state === 'offline' || state === 'taken');
    hint.textContent = {
      online: native
        ? 'People can call you while Beam is running. Back or Home keeps it running.'
        : 'People can call you while this page is open.',
      connecting: 'Connecting to the call service…',
      offline: "Can't reach the call service. Check your internet connection; Beam keeps retrying.",
      taken: 'This code is already online on another phone or tab. Close Beam there, or pick a new code in Settings.',
    }[state];
  }

  function clearRetry() {
    clearTimeout(retryTimer);
    retryTimer = 0;
  }

  function connectPeer() {
    clearRetry();
    if (!profile) return;
    if (call && peer && !peer.destroyed) {
      // Never tear down the peer during a call: that would drop the call.
      if (peer.disconnected) try { peer.reconnect(); } catch { /* retried later */ }
      return;
    }
    if (peer) {
      const old = peer;
      peer = null;
      try { old.destroy(); } catch { /* already gone */ }
    }
    if (typeof window.Peer !== 'function') {
      setPeerState('offline');
      return;
    }
    setPeerState('connecting');
    let p;
    try {
      p = new window.Peer(ID_PREFIX + profile.code, peerOptions());
    } catch (e) {
      console.error(e);
      setPeerState('offline');
      scheduleRetry();
      return;
    }
    peer = p;
    p.on('open', () => {
      if (p !== peer) return;
      retryDelay = 2000;
      takenTries = 0;
      setPeerState('online');
    });
    p.on('connection', (conn) => (p === peer ? onIncomingConnection(conn) : conn.close()));
    p.on('call', (mc) => (p === peer ? onIncomingMedia(mc) : mc.close()));
    p.on('disconnected', () => {
      if (p !== peer || p.destroyed) return;
      setPeerState('connecting');
      clearRetry();
      retryTimer = setTimeout(() => {
        retryTimer = 0;
        if (p !== peer || p.destroyed || !p.disconnected) return;
        try { p.reconnect(); } catch { connectPeer(); }
      }, 1000);
    });
    p.on('error', (err) => onPeerError(p, err));
  }

  function scheduleRetry(delay) {
    clearRetry();
    const wait = delay || retryDelay;
    if (!delay) retryDelay = Math.min(retryDelay * 2, 30000);
    retryTimer = setTimeout(() => {
      retryTimer = 0;
      connectPeer();
    }, wait);
  }

  /** Reconnects if needed. Called on resume, when the network returns, and by the app's keep-alive. */
  function ensureOnline(force) {
    if (!profile) return;
    if (peerState === 'taken' && !force) return;
    if (force && peerState === 'taken') takenTries = 0;
    if (retryTimer && !force) return;
    if (!peer || peer.destroyed) connectPeer();
    else if (peer.disconnected) {
      setPeerState('connecting');
      try { peer.reconnect(); } catch { connectPeer(); }
    }
  }

  function onPeerError(p, err) {
    if (p !== peer) return;
    const type = err && err.type;
    console.warn('Beam: peer error', type, err && err.message);
    switch (type) {
      case 'peer-unavailable': {
        const m = /peer (\S+)/.exec((err && err.message) || '');
        const target = m ? m[1] : '';
        const c = call;
        if (c && c.role === 'out' && c.state === 'calling' && (!target || target === ID_PREFIX + c.code)) {
          endCall({ result: 'unavailable', title: `${c.name} isn't available`, sub: 'They need to have Beam open to get your call. Check the code, too.' });
        }
        return;
      }
      case 'unavailable-id':
        // Usually our own previous session that the server hasn't dropped yet.
        takenTries++;
        if (takenTries <= 12) {
          setPeerState('connecting');
          scheduleRetry(5000);
        } else {
          setPeerState('taken');
        }
        return;
      case 'invalid-id':
        setPeerState('taken');
        toast("That call code can't be used. Pick another in Settings.");
        return;
      case 'invalid-key':
        setPeerState('offline');
        toast('The call server rejected its key. Check Settings → Call server.');
        return;
      case 'browser-incompatible':
        setPeerState('offline');
        toast("This browser can't make video calls.");
        return;
      case 'webrtc':
        if (call && call.state !== 'active') {
          endCall({ result: 'failed', title: "Couldn't connect", sub: 'The video connection could not be set up.' });
        }
        return;
      default:
        // network, server-error, socket-error, socket-closed, ssl-unavailable, disconnected
        if (p.destroyed || p.disconnected) {
          setPeerState('offline');
          scheduleRetry();
        }
    }
  }

  // ---------------------------------------------------------------- calls

  /** The one call in progress, or null. */
  let call = null;
  let ticker = 0;
  let hideTimer = 0;
  let endedTimer = 0;

  function newCall(role, code, name, conn) {
    return {
      role, code, name, conn,
      announcedName: '',
      media: null, local: null, remote: null,
      state: role === 'out' ? 'calling' : 'incoming',
      started: 0, timer: 0,
      mic: true, cam: true, hasVideo: true, facing: 'user',
      remoteMic: true, remoteCam: true,
      reconnecting: false, lost: false, flipping: false,
    };
  }

  function videoConstraints(facing, exact) {
    return {
      facingMode: exact ? { exact: facing } : facing,
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30, max: 30 },
    };
  }

  async function getMedia(c) {
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) {
      const e = new Error('getUserMedia unavailable');
      e.name = 'NotSupportedError';
      throw e;
    }
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    try {
      return await md.getUserMedia({ audio, video: videoConstraints(c.facing, false) });
    } catch (e) {
      if (e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError' || e.name === 'NotReadableError')) {
        // No usable camera: carry on as a voice call.
        const s = await md.getUserMedia({ audio });
        c.hasVideo = false;
        c.cam = false;
        return s;
      }
      throw e;
    }
  }

  function mediaErrorText(e) {
    const name = e && e.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return native
        ? 'Allow Camera and Microphone for Beam: Settings → Apps → Beam → Permissions.'
        : 'Allow camera and microphone for this site, then try again.';
    }
    if (name === 'NotSupportedError') return "This browser can't use the camera here. Open Beam from an https:// address.";
    if (name === 'NotFoundError') return 'No microphone was found.';
    return 'Another app may be using the camera or microphone.';
  }

  function setInCall(on) {
    // The app keeps the screen on, routes the volume keys to the call and shows
    // an "On a call" notification with a Hang up button.
    if (native && native.setInCall) native.setInCall(!!on, (on && call && call.name) || '');
    if (!native && 'wakeLock' in navigator) {
      if (on && !setInCall.lock) {
        navigator.wakeLock.request('screen').then((l) => { setInCall.lock = l; }).catch(() => {});
      } else if (!on && setInCall.lock) {
        setInCall.lock.release().catch(() => {});
        setInCall.lock = null;
      }
    }
  }

  function startRinging(name) {
    if (native && native.startRinging) {
      native.startRinging(name);
    } else {
      tones.ringtone(true);
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification('Beam', { body: `${name} is calling…`, tag: 'beam-call' }); } catch { /* not allowed here */ }
      }
    }
  }

  function stopRinging() {
    if (native && native.stopRinging) native.stopRinging();
    tones.ringtone(false);
  }

  function sendState() {
    const c = call;
    if (c && c.conn && c.conn.open) {
      try { c.conn.send({ t: 'state', mic: c.mic, cam: c.cam && c.hasVideo }); } catch { /* channel closing */ }
    }
  }

  // ----- outgoing

  async function startCall(raw) {
    if (call) return;
    const code = parseCode(raw);
    if (!isValidCode(code)) {
      toast("Enter your friend's call code, like max-4821.");
      return;
    }
    if (code === profile.code) {
      toast("That's your own code. Enter a friend's code.");
      return;
    }
    if (peerState !== 'online' || !peer || peer.disconnected) {
      toast('Not connected yet. Try again in a moment.');
      ensureOnline(true);
      return;
    }
    tones.unlock();
    $('dial-code').value = '';
    const c = (call = newCall('out', code, displayName(code), null));
    showCall();

    try {
      c.local = await getMedia(c);
    } catch (e) {
      if (call === c) endCall({ result: 'failed', title: 'Camera or microphone blocked', sub: mediaErrorText(e) });
      return;
    }
    if (call !== c) {
      stopStream(c.local);
      return;
    }
    attachLocal();
    renderCall();
    setInCall(true);

    const conn = peer.connect(ID_PREFIX + code, { reliable: true, metadata: { v: 1 } });
    c.conn = conn;
    conn.on('open', () => {
      if (call !== c) return void conn.close();
      try { conn.send({ t: 'ring', name: profile.name, video: c.hasVideo }); } catch { /* handled by close */ }
      c.state = 'ringing';
      renderCall();
      tones.ringback(true);
    });
    conn.on('data', (msg) => onSignal(conn, msg));
    conn.on('close', () => onConnClosed(conn));
    conn.on('error', (e) => console.warn('Beam: data connection error', e));

    c.timer = setTimeout(() => {
      if (call !== c) return;
      if (c.state === 'ringing') {
        endCall({ result: 'no-answer', title: 'No answer', sub: `${c.name} didn't pick up.`, send: 'cancel' });
      } else if (c.state === 'calling') {
        endCall({ result: 'unavailable', title: `Couldn't reach ${c.name}`, sub: 'Check your internet connection and the code, then try again.' });
      }
    }, RING_TIMEOUT_MS);
  }

  // ----- incoming

  function onIncomingConnection(conn) {
    const code = conn.peer.startsWith(ID_PREFIX) ? conn.peer.slice(ID_PREFIX.length) : '';
    if (!isValidCode(code)) {
      conn.close();
      return;
    }
    conn.on('data', (msg) => {
      if (msg && msg.t === 'ring') onRing(conn, code, msg);
      else onSignal(conn, msg);
    });
    conn.on('close', () => onConnClosed(conn));
    conn.on('error', (e) => console.warn('Beam: data connection error', e));
  }

  function onRing(conn, code, msg) {
    const name = cleanName(msg.name);
    if (call) {
      if (call.conn === conn) return;
      try { conn.send({ t: 'busy' }); } catch { /* closing anyway */ }
      setTimeout(() => conn.close(), 1000);
      logCall({ role: 'in', code, announcedName: name }, 'missed', 0);
      if (native && native.missedCall) native.missedCall(displayName(code, name || code));
      return;
    }
    learnName(code, name);
    const c = (call = newCall('in', code, displayName(code, name || code), conn));
    c.announcedName = name;
    showCall();
    startRinging(c.name);
    c.timer = setTimeout(() => {
      if (call === c && c.state === 'incoming') endCall({ result: 'missed', silent: true });
    }, RING_TIMEOUT_MS + 5000);
  }

  async function acceptCall() {
    const c = call;
    if (!c || c.role !== 'in' || c.state !== 'incoming') return;
    clearTimeout(c.timer);
    stopRinging();
    c.state = 'connecting';
    renderCall();
    try {
      c.local = await getMedia(c);
    } catch (e) {
      if (call === c) endCall({ result: 'failed', title: 'Camera or microphone blocked', sub: mediaErrorText(e), send: 'decline' });
      return;
    }
    if (call !== c) {
      stopStream(c.local);
      return;
    }
    attachLocal();
    renderCall();
    setInCall(true);
    try {
      c.conn.send({ t: 'accept', name: profile.name });
    } catch {
      endCall({ result: 'failed', title: 'Call ended' });
      return;
    }
    c.timer = setTimeout(() => {
      if (call === c && c.state === 'connecting') {
        endCall({ result: 'failed', title: "Couldn't connect", sub: 'The video connection could not be set up.', send: 'bye' });
      }
    }, CONNECT_TIMEOUT_MS);
  }

  function declineCall() {
    const c = call;
    if (!c || c.state !== 'incoming') return;
    endCall({ result: 'declined', send: 'decline', silent: true });
  }

  function onIncomingMedia(mc) {
    const c = call;
    if (!c || c.role !== 'in' || !c.conn || mc.peer !== c.conn.peer || !c.local || c.media) {
      try { mc.close(); } catch { /* ignore */ }
      return;
    }
    c.media = mc;
    wireMedia(c, mc);
    mc.answer(c.local);
  }

  // ----- both sides

  function onSignal(conn, msg) {
    const c = call;
    if (!c || c.conn !== conn || !msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'accept': {
        if (c.role !== 'out' || (c.state !== 'ringing' && c.state !== 'calling')) return;
        clearTimeout(c.timer);
        tones.ringback(false);
        c.announcedName = cleanName(msg.name);
        if (c.announcedName) {
          learnName(c.code, c.announcedName);
          c.name = displayName(c.code, c.announcedName);
        }
        if (!peer || peer.destroyed || peer.disconnected) {
          endCall({ result: 'failed', title: "Couldn't connect", sub: 'Lost the connection to the call service.', send: 'bye' });
          return;
        }
        c.state = 'connecting';
        renderCall();
        const mc = peer.call(conn.peer, c.local, {
          metadata: { v: 1 },
          // Ask for their video even if we have no camera ourselves.
          constraints: { offerToReceiveAudio: true, offerToReceiveVideo: true },
        });
        if (!mc) {
          endCall({ result: 'failed', title: "Couldn't connect", send: 'bye' });
          return;
        }
        c.media = mc;
        wireMedia(c, mc);
        c.timer = setTimeout(() => {
          if (call === c && c.state === 'connecting') {
            endCall({ result: 'failed', title: "Couldn't connect", sub: 'The video connection could not be set up.', send: 'bye' });
          }
        }, CONNECT_TIMEOUT_MS);
        break;
      }
      case 'decline':
        endCall({ result: 'declined', title: `${c.name} declined` });
        break;
      case 'busy':
        endCall({ result: 'busy', title: `${c.name} is busy`, sub: "They're on another call. Try again later." });
        break;
      case 'cancel':
        if (c.role === 'in') endCall({ result: c.state === 'incoming' ? 'missed' : 'failed', silent: c.state === 'incoming', title: 'Call ended' });
        break;
      case 'bye':
        endCall({ result: 'failed', title: 'Call ended' });
        break;
      case 'state':
        c.remoteMic = msg.mic !== false;
        c.remoteCam = msg.cam !== false;
        renderCall();
        break;
      default:
        break;
    }
  }

  function onConnClosed(conn) {
    const c = call;
    if (!c || c.conn !== conn) return;
    if (c.role === 'in' && c.state === 'incoming') {
      endCall({ result: 'missed', silent: true });
    } else if (c.state === 'calling') {
      endCall({ result: 'unavailable', title: `Couldn't reach ${c.name}`, sub: 'Check the code and try again.' });
    } else {
      endCall({ result: 'failed', title: c.lost ? 'Connection lost' : 'Call ended' });
    }
  }

  function wireMedia(c, mc) {
    mc.on('stream', (stream) => {
      if (call !== c || c.media !== mc) return;
      c.remote = stream;
      const v = $('remote-video');
      if (v.srcObject !== stream) {
        v.srcObject = stream;
        v.play().catch(() => {});
      }
      if (c.state !== 'active') {
        clearTimeout(c.timer);
        c.state = 'active';
        c.started = Date.now();
        startTicker();
        sendState();
        renderCall();
        showControls();
      }
    });
    mc.on('close', () => {
      if (call === c && c.media === mc) endCall({ result: 'failed', title: c.lost ? 'Connection lost' : 'Call ended' });
    });
    mc.on('error', (e) => {
      console.warn('Beam: media error', e);
      if (call === c) c.lost = true;
    });
    mc.on('iceStateChanged', (s) => {
      if (call !== c) return;
      c.reconnecting = s === 'disconnected';
      renderCall();
    });
  }

  /**
   * Ends the call in progress.
   *   result  what goes in Recents if the call never connected
   *   title   big status line on the "ended" screen
   *   sub     smaller explanation under it
   *   send    message to tell the other phone first ('bye', 'cancel', 'decline')
   *   silent  skip the "ended" screen and go straight home
   */
  function endCall({ result = 'failed', title = '', sub = '', send = null, silent = false } = {}) {
    const c = call;
    if (!c) return;
    call = null;
    clearTimeout(c.timer);
    clearTimeout(hideTimer);
    stopRinging();
    tones.ringback(false);
    stopTicker();

    const duration = c.started ? (Date.now() - c.started) / 1000 : 0;
    if (send && c.conn && c.conn.open) {
      try { c.conn.send({ t: send }); } catch { /* closing anyway */ }
    }
    const close = () => {
      try { if (c.media) c.media.close(); } catch { /* ignore */ }
      try { if (c.conn) c.conn.close(); } catch { /* ignore */ }
    };
    if (send) setTimeout(close, 600); // let the message go out first
    else close();

    stopStream(c.local);
    $('remote-video').srcObject = null;
    $('local-video').srcObject = null;
    setInCall(false);

    const finalResult = c.started ? 'answered' : result;
    logCall(c, finalResult, duration);
    if (c.role === 'in' && finalResult === 'missed' && native && native.missedCall) native.missedCall(c.name);
    if (peerState !== 'online') ensureOnline(true);

    if (silent) {
      goHome();
      if (finalResult === 'missed') toast(`Missed call from ${c.name}`);
      return;
    }
    const screen = $('screen-call');
    screen.classList.remove('controls-hidden');
    screen.dataset.phase = 'ended';
    $('call-name').textContent = c.name;
    $('call-status').textContent = c.started ? `${title || 'Call ended'} · ${fmtDuration(duration)}` : title || 'Call ended';
    $('call-sub').textContent = sub;
    clearTimeout(endedTimer);
    endedTimer = setTimeout(goHome, sub ? 3500 : 2000);
  }

  function logCall(c, result, duration) {
    const p = findPerson(c.code);
    const fields = {
      last: Date.now(),
      dir: c.role,
      result,
      dur: Math.round(duration),
      missed: c.role === 'in' && result === 'missed',
    };
    if (!p || !p.custom) {
      const name = cleanName(c.announcedName) || (p && p.name) || '';
      fields.name = name;
    }
    upsertPerson(c.code, fields);
  }

  function hangUp() {
    const c = call;
    if (!c) return;
    if (c.state === 'incoming') return declineCall();
    if (c.role === 'out' && (c.state === 'calling' || c.state === 'ringing')) {
      endCall({ result: 'cancelled', send: 'cancel', silent: true });
    } else {
      endCall({ result: 'failed', title: 'Call ended', send: 'bye' });
    }
  }

  // ----- in-call controls

  function toggleMic() {
    const c = call;
    if (!c || !c.local) return;
    c.mic = !c.mic;
    c.local.getAudioTracks().forEach((t) => { t.enabled = c.mic; });
    sendState();
    renderCall();
  }

  function toggleCam() {
    const c = call;
    if (!c || !c.local || !c.hasVideo) return;
    c.cam = !c.cam;
    c.local.getVideoTracks().forEach((t) => { t.enabled = c.cam; });
    sendState();
    renderCall();
  }

  function videoSender(c) {
    const pc = c.media && c.media.peerConnection;
    if (!pc || !pc.getTransceivers) return null;
    const isVideo = (t) => t && t.kind === 'video';
    const tr = pc.getTransceivers().find((t) => isVideo(t.sender && t.sender.track) || isVideo(t.receiver && t.receiver.track));
    return tr ? tr.sender : null;
  }

  async function flipCamera() {
    const c = call;
    if (!c || !c.local || !c.hasVideo || c.flipping) return;
    c.flipping = true;
    const md = navigator.mediaDevices;
    const want = c.facing === 'user' ? 'environment' : 'user';
    const old = c.local.getVideoTracks()[0];
    // Many phones can't open both cameras at once, so release the current one first.
    if (old) old.stop();
    let stream = null, facing = want;
    try {
      stream = await md.getUserMedia({ video: videoConstraints(want, true) });
    } catch {
      facing = c.facing;
      toast("Couldn't switch cameras.");
      try { stream = await md.getUserMedia({ video: videoConstraints(c.facing, false) }); } catch { /* camera lost */ }
    }
    c.flipping = false;
    if (call !== c) {
      stopStream(stream);
      return;
    }
    if (old) c.local.removeTrack(old);
    if (!stream) {
      c.cam = false;
      c.hasVideo = false;
      sendState();
      renderCall();
      return;
    }
    const track = stream.getVideoTracks()[0];
    track.enabled = c.cam;
    c.local.addTrack(track);
    c.facing = facing;
    const sender = videoSender(c);
    if (sender) {
      try { await sender.replaceTrack(track); } catch (e) { console.warn('Beam: replaceTrack failed', e); }
    }
    attachLocal();
    renderCall();
  }

  // ---------------------------------------------------------------- call screen

  function attachLocal() {
    const v = $('local-video');
    const c = call;
    if (!c || !c.local) return;
    v.srcObject = null;
    v.srcObject = c.local;
    v.play().catch(() => {});
  }

  function showCall() {
    clearTimeout(endedTimer);
    closeSheet();
    const screen = $('screen-call');
    screen.classList.remove('controls-hidden');
    $('self').dataset.corner = 'tr';
    $('self').style.transform = '';
    $('call-sub').textContent = '';
    show('call');
    renderCall();
  }

  const STATUS_TEXT = { calling: 'Calling…', ringing: 'Ringing…', connecting: 'Connecting…', incoming: 'Beam video call' };

  function renderCall() {
    const c = call;
    if (!c) return;
    const screen = $('screen-call');
    const phase = c.state === 'incoming' ? 'incoming' : c.state === 'active' ? 'active' : 'outgoing';
    screen.dataset.phase = phase;
    screen.style.setProperty('--c', colorFor(c.code));

    setAvatar($('call-avatar'), c.name, c.code);
    $('call-name').textContent = c.name;
    $('call-status').textContent = STATUS_TEXT[c.state] || '';
    $('call-top-name').textContent = c.name;

    // Remote side
    $('remote-off').hidden = !(phase === 'active' && !c.remoteCam);
    setAvatar($('remote-off-avatar'), c.name, c.code);
    $('remote-muted').hidden = !(phase === 'active' && !c.remoteMic);
    const banner = $('call-banner');
    banner.hidden = !(phase === 'active' && c.reconnecting);
    banner.textContent = 'Reconnecting…';

    // Self view
    $('self-off').hidden = c.cam && c.hasVideo;
    $('local-video').classList.toggle('mirror', c.facing === 'user');

    // Buttons
    const mic = $('btn-mic');
    mic.setAttribute('aria-pressed', String(!c.mic));
    mic.setAttribute('aria-label', c.mic ? 'Mute' : 'Unmute');
    mic.querySelector('use').setAttribute('href', c.mic ? '#i-mic' : '#i-mic-off');
    mic.querySelector('span').textContent = c.mic ? 'Mute' : 'Unmute';
    const cam = $('btn-cam');
    cam.setAttribute('aria-pressed', String(!c.cam));
    cam.setAttribute('aria-label', c.cam ? 'Turn camera off' : 'Turn camera on');
    cam.querySelector('use').setAttribute('href', c.cam ? '#i-video' : '#i-video-off');
    cam.disabled = !c.hasVideo || !c.local;
    $('btn-flip').disabled = !c.hasVideo || !c.local || !c.cam;
    mic.disabled = !c.local;
  }

  function startTicker() {
    stopTicker();
    const tick = () => {
      if (call && call.started) $('call-timer').textContent = fmtDuration((Date.now() - call.started) / 1000);
    };
    tick();
    ticker = setInterval(tick, 1000);
  }
  function stopTicker() {
    clearInterval(ticker);
    ticker = 0;
    $('call-timer').textContent = '0:00';
  }

  function showControls() {
    const screen = $('screen-call');
    screen.classList.remove('controls-hidden');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (call && call.state === 'active') screen.classList.add('controls-hidden');
    }, 5000);
  }

  function goHome() {
    clearTimeout(endedTimer);
    if (call) return;
    show('home');
    renderPeople();
  }

  /** The small self view can be dragged to any corner. */
  function setupSelfDrag() {
    const el = $('self');
    let start = null;
    el.addEventListener('pointerdown', (e) => {
      if ($('screen-call').dataset.phase !== 'active') return;
      start = { x: e.clientX, y: e.clientY, moved: false };
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) start.moved = true;
      el.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    const finish = () => {
      if (!start) return;
      start = null;
      el.classList.remove('dragging');
      const before = el.getBoundingClientRect();
      const cx = before.left + before.width / 2, cy = before.top + before.height / 2;
      el.style.transform = '';
      el.dataset.corner = (cy < window.innerHeight / 2 ? 't' : 'b') + (cx < window.innerWidth / 2 ? 'l' : 'r');
      const after = el.getBoundingClientRect();
      el.style.transition = 'none';
      el.style.transform = `translate(${before.left - after.left}px, ${before.top - after.top}px)`;
      void el.offsetWidth;
      el.style.transition = 'transform .35s cubic-bezier(.2, .8, .2, 1)';
      el.style.transform = '';
      setTimeout(() => { el.style.transition = ''; }, 400);
    };
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', finish);
  }

  // ---------------------------------------------------------------- sheets

  let sheetHandler = null;

  function openSheet(html, handler) {
    const sheet = $('sheet');
    sheet.innerHTML = html;
    sheet.hidden = false;
    $('sheet-scrim').hidden = false;
    sheetHandler = handler;
  }

  function closeSheet() {
    $('sheet').hidden = true;
    $('sheet-scrim').hidden = true;
    $('sheet').innerHTML = '';
    sheetHandler = null;
  }

  function personSheet(code) {
    const p = findPerson(code);
    if (!p) return;
    openSheet(
      '<div class="stack">' +
        '<div><h3 id="ps-name"></h3><p class="sub" id="ps-code"></p></div>' +
        '<button class="btn green big wide" type="button" data-act="call"><svg><use href="#i-video"/></svg>Video call</button>' +
        '<form class="stack" data-form="rename" autocomplete="off">' +
          '<label class="field"><span>Name</span><input name="name" maxlength="30" autocapitalize="words"></label>' +
          '<button class="btn" type="submit">Save name</button>' +
        '</form>' +
        '<button class="btn danger" type="button" data-act="remove">Remove from Recents</button>' +
      '</div>',
      (act, form) => {
        if (act === 'call') {
          closeSheet();
          startCall(code);
        } else if (act === 'rename') {
          const name = cleanName(form.elements.name.value);
          upsertPerson(code, { name, custom: !!name });
          closeSheet();
        } else if (act === 'remove') {
          people = people.filter((x) => x.code !== code);
          savePeople();
          closeSheet();
        }
      },
    );
    $('ps-name').textContent = p.name || p.code;
    $('ps-code').textContent = `Call code: ${p.code}`;
    $('sheet').querySelector('input[name="name"]').value = p.name || '';
    if (p.missed) {
      p.missed = false;
      savePeople();
    }
  }

  function settingsSheet() {
    const s = server || {};
    openSheet(
      '<form class="stack" data-form="settings" autocomplete="off">' +
        '<h3>Settings</h3>' +
        '<label class="field"><span>Your name</span><input name="name" maxlength="30" required autocapitalize="words"></label>' +
        '<label class="field"><span>Your call code</span><input name="code" maxlength="24" required autocapitalize="none" autocorrect="off" spellcheck="false">' +
          '<small>If you change it, friends need your new code.</small></label>' +
        '<details><summary>Call server (advanced)</summary><div class="stack">' +
          '<p class="sub">Beam uses the free public PeerJS server to introduce phones to each other. ' +
          'To use your own PeerJS server instead, fill these in. Everyone you call must use the same server.</p>' +
          '<label class="field"><span>Host</span><input name="host" placeholder="0.peerjs.com" autocapitalize="none" spellcheck="false"></label>' +
          '<label class="field"><span>Port</span><input name="port" inputmode="numeric" placeholder="443"></label>' +
          '<label class="field"><span>Path</span><input name="path" placeholder="/" autocapitalize="none" spellcheck="false"></label>' +
          '<label class="field"><span>Key</span><input name="key" placeholder="peerjs" autocapitalize="none" spellcheck="false"></label>' +
          '<label class="check"><input type="checkbox" name="secure"> Secure connection (https)</label>' +
        '</div></details>' +
        '<div class="actions">' +
          '<button class="btn primary big" type="submit">Save</button>' +
          (native && native.quit ? '<button class="btn danger" type="button" data-act="quit">Go offline and close Beam</button>' : '') +
        '</div>' +
        '<p class="about">Beam 1.0. Video goes directly between phones over an encrypted WebRTC connection; ' +
        'the server only helps the two phones find each other. Nothing is recorded.</p>' +
      '</form>',
      (act, form) => {
        if (act === 'quit') {
          if (peer) try { peer.destroy(); } catch { /* ignore */ }
          native.quit();
          return;
        }
        if (act !== 'settings') return;
        const f = form.elements;
        const name = cleanName(f.name.value);
        const code = parseCode(f.code.value);
        if (!name) return toast('Enter your name.');
        if (!isValidCode(code)) return toast('Codes are 3–24 letters, numbers or dashes.');
        const host = f.host.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        const newServer = host
          ? { host, port: f.port.value.trim(), path: f.path.value.trim() || '/', key: f.key.value.trim(), secure: f.secure.checked }
          : null;
        const reconnect = code !== profile.code || JSON.stringify(newServer) !== JSON.stringify(server);
        profile = { name, code };
        server = newServer;
        store.set('profile', profile);
        store.set('server', server);
        renderHome();
        closeSheet();
        if (reconnect) {
          takenTries = 0;
          if (peer) {
            const old = peer;
            peer = null;
            try { old.destroy(); } catch { /* ignore */ }
          }
          connectPeer();
        }
        toast('Saved');
      },
    );
    const f = $('sheet').querySelector('form').elements;
    f.name.value = profile.name;
    f.code.value = profile.code;
    f.host.value = s.host || '';
    f.port.value = s.port || '';
    f.path.value = s.path || '';
    f.key.value = s.key || '';
    f.secure.checked = s.secure !== false;
  }

  // ---------------------------------------------------------------- home & setup

  function renderHome() {
    $('my-code').textContent = profile.code;
    setPeerState(peerState);
    renderPeople();
  }

  function inviteText() {
    let text = `Video call me on Beam! My call code is ${profile.code}`;
    if (location.protocol === 'https:' && location.hostname !== 'appassets.androidplatform.net') {
      text += `\n${location.origin}${location.pathname}?call=${encodeURIComponent(profile.code)}`;
    }
    return text;
  }

  async function copyText(text, done) {
    if (native && native.copy) {
      native.copy(text);
      toast(done);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch {
      toast(text, 5000);
    }
  }

  async function shareInvite() {
    const text = inviteText();
    if (native && native.share) return native.share(text);
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    copyText(text, 'Invite copied');
  }

  function setupFirstRun() {
    show('setup');
    const nameIn = $('setup-name');
    const codeIn = $('setup-code');
    let codeEdited = false;
    nameIn.addEventListener('input', () => {
      if (!codeEdited) codeIn.value = nameIn.value.trim() ? generateCode(nameIn.value) : '';
    });
    codeIn.addEventListener('input', () => { codeEdited = true; });
    $('setup-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = cleanName(nameIn.value);
      const code = parseCode(codeIn.value || generateCode(name));
      if (!name) return toast('Enter your name.');
      if (!isValidCode(code)) return toast('Codes are 3–24 letters, numbers or dashes.');
      profile = { name, code };
      store.set('profile', profile);
      startHome();
    });
    setTimeout(() => nameIn.focus(), 300);
  }

  function startHome() {
    show('home');
    renderHome();
    connectPeer();
  }

  // ---------------------------------------------------------------- events

  function wireEvents() {
    $('dial-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('dial-code');
      const value = input.value;
      input.blur();
      startCall(value);
    });
    $('btn-copy').addEventListener('click', () => copyText(profile.code, 'Code copied'));
    $('btn-share').addEventListener('click', shareInvite);
    $('btn-settings').addEventListener('click', settingsSheet);

    $('people-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      const li = e.target.closest('li[data-code]');
      if (!btn || !li) return;
      if (btn.dataset.act === 'call') startCall(li.dataset.code);
      else personSheet(li.dataset.code);
    });

    $('btn-mic').addEventListener('click', () => { toggleMic(); showControls(); });
    $('btn-cam').addEventListener('click', () => { toggleCam(); showControls(); });
    $('btn-flip').addEventListener('click', () => { flipCamera(); showControls(); });
    $('btn-end').addEventListener('click', hangUp);
    $('btn-accept').addEventListener('click', acceptCall);
    $('btn-decline').addEventListener('click', declineCall);

    $('screen-call').addEventListener('click', (e) => {
      const screen = $('screen-call');
      if (screen.dataset.phase === 'ended') return goHome();
      if (screen.dataset.phase !== 'active') return;
      if (e.target.closest('.controls, .self, .incoming')) return;
      if (screen.classList.contains('controls-hidden')) showControls();
      else {
        clearTimeout(hideTimer);
        screen.classList.add('controls-hidden');
      }
    });
    setupSelfDrag();

    $('sheet-scrim').addEventListener('click', closeSheet);
    $('sheet').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (btn && sheetHandler) sheetHandler(btn.dataset.act, btn.closest('form'));
    });
    $('sheet').addEventListener('submit', (e) => {
      e.preventDefault();
      if (sheetHandler) sheetHandler(e.target.dataset.form, e.target);
    });

    window.addEventListener('online', () => ensureOnline(true));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) ensureOnline(true);
    });
    window.addEventListener('pagehide', () => {
      if (call) hangUp();
      if (peer) try { peer.destroy(); } catch { /* ignore */ }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('sheet').hidden) closeSheet();
    });
  }

  // ---------------------------------------------------------------- Android app hooks

  /** Called by the Android app every few seconds, so a hidden WebView stays registered. */
  window.beamKeepAlive = () => {
    if (!profile) return;
    if (!peer || peer.destroyed || peer.disconnected) {
      ensureOnline(false);
      return;
    }
    try {
      if (peer.socket) peer.socket.send({ type: 'HEARTBEAT' });
    } catch { /* socket closing; PeerJS reports it */ }
  };

  /** Events from the Android app. Returns a string the app can act on. */
  window.beamNative = (event, value) => {
    switch (event) {
      case 'back':
        if (!$('sheet').hidden) {
          closeSheet();
          return 'handled';
        }
        if (call) return 'call';
        return 'none';
      case 'pip':
        document.body.classList.toggle('pip', !!value);
        return 'ok';
      case 'answer':
        acceptCall();
        return 'ok';
      case 'decline':
        declineCall();
        return 'ok';
      case 'hangup':
        hangUp();
        return 'ok';
      case 'resume':
        ensureOnline(true);
        return 'ok';
      default:
        return 'unknown';
    }
  };

  // ---------------------------------------------------------------- start

  function init() {
    wireEvents();
    const pending = parseCode(new URLSearchParams(location.search).get('call') || '');
    if (pending) $('dial-code').value = pending;
    if (profile && profile.name && isValidCode(profile.code)) startHome();
    else setupFirstRun();
  }

  init();
})();
