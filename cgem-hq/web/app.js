import { GUIDES, GROUPS, CHECKED } from "./guides.js";
import * as store from "./store.js";
import { mountBoard } from "./board.js";

const $ = (sel, root = document) => root.querySelector(sel);
const view = $("#view");
const sheet = $("#sheet");
const native = window.CGemAndroid;

/* ---------- helpers ---------- */
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const linkify = (s) =>
  esc(s).replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" target="_blank" rel="noopener">${url}</a>`);

const ICONS = {
  today: '<path d="M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z"/>',
  guides: '<path d="M6 4v16M6 6h6l3 3h3M6 12h9M6 18h5"/><circle cx="19.5" cy="9" r="1.5"/><circle cx="16.5" cy="12" r="1.5"/><circle cx="12.5" cy="18" r="1.5"/>',
  board: '<path d="M4 5h16v11H4zM8 20l2-4M16 20l-2-4M8 12l3-3 2 2 3-3"/>',
  chat: '<path d="M4 5h16v11h-9l-4 4v-4H4z"/>',
  team: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3.5 2.5-6 6-6s6 2.5 6 6M15.5 5.5a3 3 0 0 1 0 5M17 13.5c2.5.7 4 2.8 4 5.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', send: '<path d="M4 12h15M13 6l6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>',
};
export const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const DAY = 864e5;
const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const showDay = (iso) => {
  const d = new Date(iso + "T12:00");
  const diff = Math.round((d - new Date(isoDay() + "T12:00")) / DAY);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff === -1) return "yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(Math.abs(diff) > 300 && { year: "numeric" }) });
};
const clock = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const when = (ts) => (isoDay(new Date(ts)) === isoDay() ? clock(ts) : showDay(isoDay(new Date(ts))));
const nameOf = (uid) => (uid === store.me?.uid ? "You" : store.person(uid)?.name || "Someone");

let toastTimer;
export function toast(text, action, fn) {
  const el = $("#toast");
  el.innerHTML = `<span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ""}`;
  el.classList.add("on");
  if (action) $("button", el).onclick = () => { el.classList.remove("on"); fn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), action ? 6000 : 3000);
}

async function copy(text, done = "Copied") {
  if (native) native.copyText(text);
  else await navigator.clipboard?.writeText(text);
  toast(done);
}

/* ---------- bottom sheet (Android's back button closes it) ---------- */
let afterClose;
export function openSheet(title, body, bind) {
  sheet.innerHTML = `<form method="dialog" novalidate><header><h2>${esc(title)}</h2><button type="button" class="ghost" data-close>Close</button></header>${body}</form>`;
  if (!sheet.open) {
    history.pushState({ sheet: true }, "");
    sheet.showModal();
  }
  sheet.scrollTop = 0;
  $("[data-close]", sheet).onclick = () => closeSheet();
  bind?.($("form", sheet));
}
export function closeSheet(then) {
  if (!sheet.open) return then?.();
  afterClose = then;
  history.back();
}
addEventListener("popstate", () => {
  if (!sheet.open) return;
  sheet.close();
  const then = afterClose;
  afterClose = null;
  then?.();
});
sheet.addEventListener("cancel", (e) => { e.preventDefault(); closeSheet(); });
sheet.addEventListener("click", (e) => { if (e.target === sheet) closeSheet(); });
const onSubmit = (form, fn) => { form.onsubmit = (e) => { e.preventDefault(); fn(new FormData(form)); }; };

/* ---------- guides and progress ---------- */
const key = (g, s) => `${g.id}__${s[0]}`;
const prog = (g, s) => store.data.progress[key(g, s)] || {};
const doneCount = (g) => g.steps.filter((s) => prog(g, s).done).length;
const nextStep = (g) => g.steps.find((s) => !prog(g, s).done);
const setStep = (g, s, fields) => store.put("progress", key(g, s), fields);
const toggleStep = (g, s) => {
  const done = !prog(g, s).done;
  setStep(g, s, { done, doneBy: store.me.uid, doneAt: Date.now() });
};
const findStep = (id) => {
  const [gid, sid] = id.split("__");
  const g = GUIDES.find((x) => x.id === gid);
  const s = g?.steps.find((x) => x[0] === sid);
  return s && { g, s };
};

const whoField = (value) => `<label>Who's on it
  <select name="who"><option value="">Either of us</option>${store.people().map((p) =>
    `<option value="${esc(p.uid)}" ${p.uid === value ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>`;

/* ---------- to-dos ---------- */
export function editTodo(todo = {}, id) {
  openSheet(id ? "Edit to-do" : "New to-do", `
    <label>What needs doing<textarea name="text" rows="2" required>${esc(todo.text)}</textarea></label>
    <div class="pair">${whoField(todo.who)}<label>Due<input type="date" name="due" value="${esc(todo.due)}"></label></div>
    <footer>${id ? '<button type="button" class="ghost danger" data-del>Delete</button>' : ""}<button class="primary">${id ? "Save" : "Add to-do"}</button></footer>`,
  (form) => {
    onSubmit(form, (f) => {
      const text = f.get("text").trim();
      if (!text) return form.text.focus();
      const fields = { text, who: f.get("who"), due: f.get("due") };
      store.put("todos", id || store.newId(), id ? fields : { ...fields, done: false, by: store.me.uid, at: Date.now() });
      closeSheet();
    });
    const del = $("[data-del]", form);
    if (del) del.onclick = () => closeSheet(() => toast("To-do deleted", "Undo", store.del("todos", id)));
  });
}

const todoRow = (t) => `<li class="todo ${t.done ? "done" : ""}">
  <button class="pad" role="checkbox" aria-checked="${!!t.done}" aria-label="${esc(t.text)}" data-todo="${esc(t.id)}">${icon("check")}</button>
  <button class="body" data-edit="${esc(t.id)}"><span>${esc(t.text)}</span>${t.who || t.due ? `<small>${[
    t.who && esc(nameOf(t.who)), t.due && `<span class="${!t.done && t.due < isoDay() ? "late" : ""}">Due ${showDay(t.due)}</span>`].filter(Boolean).join(" · ")}</small>` : ""}</button></li>`;

/* ---------- Today ---------- */
const STATUS = {
  local: "Only on this phone", syncing: "Syncing", synced: "In sync", offline: "Offline, will sync later",
  signin: "Sign in again", removed: "No access", error: "Sync problem",
};
const statusPill = () => `<a class="status ${store.status}" href="#team">${STATUS[store.status]}</a>`;

const today = {
  mount() {
    view.innerHTML = `<header class="brand"><div class="mark" aria-hidden="true"><svg viewBox="0 0 48 48"><path class="g1" d="M14 8h20l8 11-18 22L6 19z"/><path class="g2" d="M14 8l4 11h12l4-11M6 19h36M18 19l6 22 6-22"/></svg></div>
      <div><h1>C-Gem</h1><p>Casa Grande Electronics Market</p></div><div data-status></div></header>
      <div data-body></div>`;
    view.onclick = (e) => {
      const pad = e.target.closest("[data-todo]");
      const edit = e.target.closest("[data-edit]");
      if (pad) {
        const t = store.data.todos[pad.dataset.todo];
        store.put("todos", t.id, { done: !t.done, doneBy: store.me.uid, doneAt: Date.now() });
      } else if (edit) editTodo(store.data.todos[edit.dataset.edit], edit.dataset.edit);
      else if (e.target.closest("[data-new]")) editTodo();
    };
    this.update();
  },
  update() {
    $("[data-status]", view).innerHTML = statusPill();
    const mine = store.me.uid;
    const assigned = GUIDES.flatMap((g) => g.steps.filter((s) => !prog(g, s).done && prog(g, s).who === mine).map((s) => ({ g, s })));
    const next = GROUPS.map((group) => GUIDES.find((g) => g.group === group && nextStep(g))).filter(Boolean)
      .map((g) => ({ g, s: nextStep(g) })).filter(({ g, s }) => !assigned.some((a) => a.g === g && a.s === s));
    const steps = [...assigned, ...next].slice(0, Math.max(4, assigned.length));
    const todos = Object.values(store.data.todos);
    const openTodos = todos.filter((t) => !t.done).sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || a.at - b.at);
    const doneTodos = todos.filter((t) => t.done && t.doneAt > Date.now() - DAY).sort((a, b) => b.doneAt - a.doneAt);
    const news = [
      ...Object.entries(store.data.progress).filter(([id, p]) => p.done && p.doneBy !== mine && findStep(id))
        .map(([id, p]) => ({ at: p.doneAt, uid: p.doneBy, text: `finished “${findStep(id).s[1]}”`, href: `#guides/${id.split("__")[0]}` })),
      ...todos.filter((t) => t.by !== mine).map((t) => ({ at: t.at, uid: t.by, text: `added a to-do: ${t.text}`, href: "#today" })),
      ...todos.filter((t) => t.done && t.doneBy !== mine).map((t) => ({ at: t.doneAt, uid: t.doneBy, text: `did “${t.text}”`, href: "#today" })),
      ...Object.values(store.data.notes).filter((n) => n.by !== mine).map((n) => ({ at: n.at, uid: n.by, text: `put up a note: ${n.t}`, href: "#board" })),
      ...Object.values(store.data.messages).filter((m) => m.by !== mine).map((m) => ({ at: m.at, uid: m.by, text: `said: ${m.text}`, href: `#chat/${m.ch}` })),
    ].filter((n) => n.at).sort((a, b) => b.at - a.at).slice(0, 5);

    $("[data-body]", view).innerHTML = `
      ${store.status === "local" ? `<a class="callout" href="#team"><strong>Share this with your partner</strong><span>Right now everything stays on this phone. Set up sharing once and both phones stay in step.</span></a>` : ""}
      <section><div class="head"><h2>To-do</h2><button class="ghost" data-new>${icon("plus")}Add</button></div>
        ${openTodos.length || doneTodos.length ? `<ul class="list">${[...openTodos, ...doneTodos].map(todoRow).join("")}</ul>` : `<p class="empty">Nothing on the list. Add calls to make, things to buy, dates to remember.</p>`}</section>
      <section><div class="head"><h2>Next steps</h2><a class="ghost" href="#guides">All guides</a></div>
        <ul class="list">${steps.map(({ g, s }) => `<li><a class="next" href="#guides/${g.id}"><small>${esc(g.title)}${prog(g, s).who ? ` · ${esc(nameOf(prog(g, s).who))}` : ""}</small><span>${esc(s[1])}</span></a></li>`).join("") || `<li class="empty">Every guide is finished.</li>`}</ul></section>
      ${news.length ? `<section><h2>Latest from your team</h2><ul class="list news">${news.map((n) =>
        `<li><a href="${esc(n.href)}"><span><b>${esc(nameOf(n.uid))}</b> ${esc(n.text)}</span><small>${when(n.at)}</small></a></li>`).join("")}</ul></section>` : ""}`;
  },
};

/* ---------- Guides ---------- */
const guides = {
  mount() { this.update(); },
  update() {
    view.innerHTML = `<header class="page"><h1>Guides</h1><p>Tick steps off as you go. Both of you see the same progress.</p></header>
      ${GROUPS.map((group) => `<section><h2>${group}</h2><ul class="list">${GUIDES.filter((g) => g.group === group).map((g) => {
        const n = doneCount(g);
        return `<li><a class="guide" href="#guides/${g.id}"><span class="t">${esc(g.title)}</span><span class="n">${n === g.steps.length ? "Done" : `${n} of ${g.steps.length}`}</span>
          <span class="trace" aria-hidden="true">${g.steps.map((s) => `<i class="${prog(g, s).done ? "on" : ""}"></i>`).join("")}</span></a></li>`;
      }).join("")}</ul></section>`).join("")}
      <p class="fine">Prices and rules were checked in ${CHECKED} and do change. These guides are general information, not legal or tax advice, so confirm before you pay or sign.</p>`;
  },
};

const guide = {
  mount(id) {
    this.g = GUIDES.find((g) => g.id === id);
    if (!this.g) return location.replace("#guides");
    this.open = new Set([nextStep(this.g)?.[0]]);
    view.onclick = (e) => {
      const el = e.target.closest("[data-act]");
      if (!el) return;
      const s = this.g.steps.find((x) => x[0] === el.closest("[data-step]").dataset.step);
      if (el.dataset.act === "done") {
        toggleStep(this.g, s);
        if (prog(this.g, s).done) this.open.delete(s[0]);
      } else if (el.dataset.act === "open") {
        this.open.has(s[0]) ? this.open.delete(s[0]) : this.open.add(s[0]);
        this.update();
      } else this.edit(s);
    };
    this.update();
  },
  edit(s) {
    const p = prog(this.g, s);
    openSheet(s[1], `${whoField(p.who)}<label>Notes for this step<textarea name="note" rows="5" placeholder="Who you called, prices, dates, account numbers to look up">${esc(p.note)}</textarea></label>
      <footer><button class="primary">Save</button></footer>`,
    (form) => onSubmit(form, (f) => {
      setStep(this.g, s, { who: f.get("who"), note: f.get("note").trim() });
      this.open.add(s[0]);
      closeSheet(() => this.update());
    }));
  },
  update() {
    const g = this.g;
    if (!g) return;
    const focus = document.activeElement?.closest?.("[data-step]") && [document.activeElement.closest("[data-step]").dataset.step, document.activeElement.dataset.act];
    view.innerHTML = `<header class="page"><a class="back" href="#guides">${icon("back")}Guides</a><h1>${esc(g.title)}</h1><p>${esc(g.blurb)}</p>
        <dl><div><dt>Cost</dt><dd>${esc(g.cost)}</dd></div><div><dt>Time</dt><dd>${esc(g.time)}</dd></div></dl>
        ${g.note ? `<p class="warn">${esc(g.note)}</p>` : ""}</header>
      <ol class="steps">${g.steps.map((s, i) => {
        const p = prog(g, s);
        const open = this.open.has(s[0]);
        const meta = [p.done ? `Done by ${p.doneBy === store.me.uid ? "you" : esc(nameOf(p.doneBy))}, ${when(p.doneAt)}` : p.who ? esc(nameOf(p.who)) : "", p.note && !open ? "Has notes" : ""].filter(Boolean).join(" · ");
        return `<li data-step="${s[0]}" class="${p.done ? "done" : ""}">
          <button class="pad" data-act="done" role="checkbox" aria-checked="${!!p.done}" aria-label="${esc(s[1])}">${p.done ? icon("check") : i + 1}</button>
          <div><button class="title" data-act="open" aria-expanded="${open}"><span>${esc(s[1])}</span>${meta ? `<small>${meta}</small>` : ""}</button>
          ${open ? `<div class="detail"><p>${esc(s[2])}</p>
            ${s[3] ? `<p class="links">${s[3].map(([label, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`).join("")}</p>` : ""}
            ${p.note ? `<div class="note">${linkify(p.note)}</div>` : ""}
            <button class="ghost" data-act="edit">${p.note || p.who ? "Edit notes" : "Add notes or assign"}</button></div>` : ""}</div></li>`;
      }).join("")}</ol>
      <p class="fine">Checked in ${CHECKED}. Confirm prices and rules before you pay or sign.</p>`;
    if (focus) $(`[data-step="${focus[0]}"] [data-act="${focus[1]}"]`, view)?.focus({ preventScroll: true });
  },
};

/* ---------- Chat ---------- */
const TOPICS = [["general", "General"], ["ideas", "Ideas"], ["events", "Booths & events"], ["suppliers", "Suppliers & stock"], ["cards", "Cards"], ["money", "Money"]];
const topics = () => [...TOPICS.map(([id, name]) => ({ id, name })), ...Object.values(store.data.channels).sort((a, b) => a.at - b.at)];
const seen = JSON.parse(localStorage.getItem("cgem.seen") || "{}");
const markSeen = (ch) => {
  const last = Math.max(0, ...Object.values(store.data.messages).filter((m) => m.ch === ch).map((m) => m.at));
  if (last > (seen[ch] || 0)) { seen[ch] = last; localStorage.setItem("cgem.seen", JSON.stringify(seen)); }
};
const unread = (ch) => Object.values(store.data.messages).filter((m) => (!ch || m.ch === ch) && m.by !== store.me?.uid && m.at > (seen[m.ch] || 0)).length;

const chat = {
  mount(ch) {
    this.ch = topics().some((t) => t.id === ch) ? ch : "general";
    this.pins = false;
    view.innerHTML = `<div class="chat"><header><div class="topics" role="group" aria-label="Topics"></div></header>
      <div class="log" aria-live="polite"></div>
      <form><textarea name="text" rows="1" aria-label="Message" placeholder="Message" enterkeyhint="enter"></textarea><button class="primary" aria-label="Send">${icon("send")}</button></form></div>`;
    const form = $("form", view);
    const box = form.text;
    box.value = sessionStorage.getItem("draft-" + this.ch) || "";
    const size = () => { box.style.height = "auto"; box.style.height = Math.min(box.scrollHeight + 2, 140) + "px"; };
    box.oninput = () => { sessionStorage.setItem("draft-" + this.ch, box.value); size(); };
    size();
    // Keep the keyboard up when tapping Send.
    $("button", form).onpointerdown = (e) => e.preventDefault();
    onSubmit(form, () => {
      const text = box.value.trim();
      if (!text) return;
      store.put("messages", store.newId(), { ch: this.ch, text, by: store.me.uid, name: store.me.name, at: Date.now() });
      box.value = "";
      box.oninput();
      this.toEnd();
    });
    view.onclick = (e) => {
      const topic = e.target.closest("[data-topic]");
      const msg = e.target.closest("[data-msg]");
      if (topic) location.replace("#chat/" + topic.dataset.topic);
      else if (e.target.closest("[data-pins]")) { this.pins = !this.pins; this.update(); }
      else if (e.target.closest("[data-newtopic]")) this.newTopic();
      else if (msg && !e.target.closest("a")) this.actions(store.data.messages[msg.dataset.msg]);
    };
    this.update();
    this.toEnd();
    $('[aria-pressed="true"]', view)?.scrollIntoView({ inline: "center", block: "nearest" });
  },
  toEnd() { const log = $(".log", view); log.scrollTop = log.scrollHeight; },
  newTopic() {
    openSheet("New topic", `<label>Name<input name="name" maxlength="30" placeholder="Website" required></label><footer><button class="primary">Create topic</button></footer>`,
      (form) => onSubmit(form, (f) => {
        const name = f.get("name").trim();
        if (!name) return form.elements.name.focus();
        const id = store.newId();
        store.put("channels", id, { name, by: store.me.uid, at: Date.now() });
        closeSheet(() => location.replace("#chat/" + id));
      }));
  },
  actions(m) {
    openSheet("Message", `<blockquote>${esc(m.text)}</blockquote><div class="menu">
      <button type="button" data-a="pin">${m.pin ? "Unpin" : "Pin to this topic"}</button>
      <button type="button" data-a="todo">Make it a to-do</button>
      <button type="button" data-a="board">Put it on the whiteboard</button>
      <button type="button" data-a="copy">Copy text</button>
      ${m.by === store.me.uid ? '<button type="button" class="danger" data-a="del">Delete</button>' : ""}</div>`,
    (form) => $(".menu", form).onclick = (e) => {
      const a = e.target.dataset.a;
      if (a === "pin") { store.put("messages", m.id, { pin: !m.pin }); closeSheet(); }
      if (a === "todo") closeSheet(() => editTodo({ text: m.text }));
      if (a === "board") {
        const n = Object.keys(store.data.notes).length;
        store.put("notes", store.newId(), { t: m.text, c: 0, x: 20 + (n % 5) * 26, y: 20 + (n % 7) * 26, by: store.me.uid, at: Date.now() });
        closeSheet(() => toast("Added to the whiteboard", "Open", () => location.replace("#board")));
      }
      if (a === "copy") closeSheet(() => copy(m.text));
      if (a === "del") closeSheet(() => toast("Message deleted", "Undo", store.del("messages", m.id)));
    });
  },
  update() {
    const log = $(".log", view);
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    markSeen(this.ch);
    const all = Object.values(store.data.messages).filter((m) => m.ch === this.ch).sort((a, b) => a.at - b.at);
    const pinned = all.filter((m) => m.pin);
    if (!pinned.length) this.pins = false;
    const bar = $(".topics", view);
    const left = bar.scrollLeft;
    bar.innerHTML = topics().map((t) => {
      const n = t.id === this.ch ? 0 : unread(t.id);
      return `<button data-topic="${esc(t.id)}" aria-pressed="${t.id === this.ch}">${esc(t.name)}${n ? `<b>${n}</b>` : ""}</button>`;
    }).join("") + `<button data-newtopic aria-label="New topic">${icon("plus")}</button>`;
    bar.scrollLeft = left;
    let day = "", last = {};
    log.innerHTML = (pinned.length ? `<button class="pins" data-pins aria-pressed="${this.pins}">${icon("pin")}${this.pins ? "Show all messages" : `${pinned.length} pinned`}</button>` : "") +
      ((this.pins ? pinned : all).map((m) => {
        const d = isoDay(new Date(m.at));
        const line = d !== day ? `<p class="day">${showDay(d)}</p>` : "";
        const follow = !line && last.by === m.by && m.at - last.at < 3e5;
        day = d;
        last = m;
        const own = m.by === store.me.uid;
        return `${line}<div class="msg ${own ? "own" : ""} ${follow ? "follow" : ""}" data-msg="${esc(m.id)}" tabindex="0" role="button">
          ${own || follow ? "" : `<b>${esc(store.person(m.by)?.name || m.name)}</b>`}<p>${linkify(m.text)}</p><small>${m.pin ? icon("pin") : ""}${clock(m.at)}</small></div>`;
      }).join("") || `<p class="empty">Nothing in this topic yet. Tap a message later to pin it, turn it into a to-do, or put it on the whiteboard.</p>`);
    if (atEnd) this.toEnd();
  },
};

/* ---------- Board ---------- */
const board = {
  mount() { this.board = mountBoard(view); },
  update(what) { if (what === "notes" || what === "strokes") this.board.update(); },
  leave() { this.board.leave(); },
};

/* ---------- Team and sharing ---------- */
const RULES_URL = "firestore.rules";
const team = {
  mount() {
    view.onclick = (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "profile") editProfile();
      if (a === "setup") setupSharing();
      if (a === "join") joinTeam();
      if (a === "signin") joinTeam(store.inviteCode());
      if (a === "invite") invite();
      if (a === "lock") store.setOpen(!store.shop.open);
      if (a === "leave") leaveSharing();
      const uid = e.target.closest("[data-remove]")?.dataset.remove;
      if (uid) removePerson(uid);
    };
    this.update();
  },
  update() {
    const st = store.status;
    const shared = st !== "local";
    const say = {
      local: "Everything you add is saved on this phone only.",
      synced: "Changes show up on every phone on the team within a second or two.",
      syncing: "Catching up with the shared database.",
      offline: "No internet. Keep working; your changes will send when you're back online.",
      signin: "You're signed out on this phone. Sign in to see the shared data.",
      removed: "This account can't open the team's data. Ask the person who set it up for a new invite, then sign in again.",
      error: "The last change didn't go through. Check your internet, then close and reopen the app.",
    }[st];
    view.innerHTML = `<header class="page"><h1>Team</h1><p>${say}</p>${shared ? statusPill() : ""}</header>
      <section><h2>People</h2><ul class="list">${store.people().map((p) => `<li class="person"><div><span>${esc(p.name)}${p.uid === store.me.uid ? " (you)" : ""}</span><small>${esc(p.title)}</small></div>
        ${p.uid === store.me.uid ? '<button class="ghost" data-a="profile">Edit</button>' : store.isOwner() ? `<button class="ghost danger" data-remove="${esc(p.uid)}">Remove</button>` : ""}</li>`).join("")}</ul></section>
      ${st === "local" ? `<section><h2>Share with your partner</h2><p>One of you sets up a free, private database. The other joins with a code.</p>
          <div class="actions"><button class="primary" data-a="setup">Set up sharing</button><button data-a="join">I have an invite code</button></div></section>`
        : st === "signin" || st === "removed" ? `<section><div class="actions">${st === "signin" ? '<button class="primary" data-a="signin">Sign in</button>' : ""}<button data-a="leave">Remove sharing from this phone</button></div></section>`
        : `<section><h2>Add people</h2><p>${store.shop?.open === false ? "The team is locked. Nobody new can join, even with the code." : "Anyone with the invite code can join and see everything. Lock the team once everyone is in."}</p>
          <div class="actions">${store.shop?.open === false ? "" : '<button class="primary" data-a="invite">Send an invite</button>'}${store.shop ? `<button data-a="lock">${store.shop.open === false ? "Let new people join" : "Lock the team"}</button>` : ""}</div></section>
          <section><h2>This phone</h2><div class="actions"><button data-a="leave">Sign out on this phone</button></div></section>`}`;
  },
};

function editProfile(then) {
  const me = store.me || {};
  const titles = ["Co-CEO", "Co-CEO / CFO"];
  openSheet("Your name", `${profileFields(me, titles)}<footer><button class="primary">Save</button></footer>`,
    (form) => onSubmit(form, (f) => { if (saveProfile(form, f)) closeSheet(then); }));
}
const profileFields = (me, titles = ["Co-CEO", "Co-CEO / CFO"]) => `<label>Name<input name="name" autocomplete="given-name" maxlength="40" value="${esc(me.name)}" required></label>
  <label>Title<input name="title" list="titles" maxlength="40" value="${esc(me.title || titles[0])}"></label><datalist id="titles">${titles.map((t) => `<option>${t}</option>`).join("")}</datalist>`;
function saveProfile(form, f) {
  const name = f.get("name").trim();
  if (!name) { form.elements.name.focus(); return false; }
  store.setMe({ name, title: f.get("title").trim() });
  return true;
}

const accountFields = (email = "") => `<label>Email<input type="email" name="email" autocomplete="email" value="${esc(email)}" required></label>
  <label>Password for this app<input type="password" name="password" autocomplete="current-password" minlength="6" required></label>
  <p class="error" role="alert" hidden></p>`;

/** Runs a connect form: shows progress, then errors in the form or the team page. */
function connectForm(form, getTarget, doneText) {
  const error = $(".error", form);
  const say = (text) => { error.hidden = !text; error.textContent = text || ""; if (text) error.scrollIntoView({ block: "center" }); };
  const forgot = $("[data-forgot]", form);
  if (forgot) forgot.onclick = async () => {
    const target = getTarget(new FormData(form));
    if (typeof target === "string") return say(target);
    try {
      await store.resetPassword(target.config, form.email.value.trim());
      say("");
      toast("Password reset email sent");
    } catch (err) { say(store.explain(err)); }
  };
  onSubmit(form, async (f) => {
    const target = getTarget(f);
    if (typeof target === "string") return say(target);
    say("");
    const button = $(".primary", form);
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "Connecting…";
    try {
      await store.connect(target, f.get("email").trim(), f.get("password"));
      if (sheet.open) closeSheet(() => { location.replace("#team"); route(); toast(doneText); });
    } catch (err) {
      say(store.explain(err));
      button.disabled = false;
      button.textContent = label;
    }
  });
}

async function setupSharing() {
  const rules = await (await fetch(RULES_URL)).text();
  openSheet("Set up sharing", `<p>This takes about 10 minutes, once. If you use a computer for steps 1 to 4, email the rules to yourself first, then email the firebaseConfig block back to this phone. Your data lives in your own free Google Firebase project, so only your team can read it.</p>
    <ol class="setup">
      <li><b>Create the project.</b> Go to <a href="https://console.firebase.google.com" target="_blank" rel="noopener">console.firebase.google.com</a>, sign in with the business Google account and create a project. You can turn Analytics off.</li>
      <li><b>Turn on sign-in.</b> Open Authentication, tap Get started, choose Email/Password and enable it.</li>
      <li><b>Create the database.</b> Open Firestore Database and create one in production mode. Then open its Rules tab, replace everything with these rules, and publish. <button type="button" class="ghost" data-rules>Copy the rules</button></li>
      <li><b>Get the code.</b> In Project settings, under Your apps, add a Web app (the &lt;/&gt; icon). Copy the firebaseConfig block and paste it here.
        <label>firebaseConfig<textarea name="config" rows="5" autocapitalize="off" spellcheck="false" placeholder="const firebaseConfig = { … }"></textarea></label></li>
      <li><b>Make your login.</b> This is a new password for this app, not your email password. ${accountFields()}</li>
    </ol><footer><button class="primary">Turn on sharing</button></footer>`,
  (form) => {
    $("[data-rules]", form).onclick = () => copy(rules, "Rules copied");
    connectForm(form, (f) => {
      const config = store.parseConfig(f.get("config"));
      return config ? { config } : "Paste the whole firebaseConfig block from step 4. It needs apiKey, projectId and appId.";
    }, "Sharing is on. Send your partner an invite.");
  });
}

function joinTeam(code = "") {
  openSheet(code ? "Sign in" : "Join the team", `
    <label ${code ? "hidden" : ""}>Invite code<textarea name="code" rows="4" autocapitalize="off" spellcheck="false" placeholder="Paste the whole message your partner sent">${esc(code)}</textarea></label>
    <p>${code ? "Use the email and password you chose for this app." : "Choose an email and a new password for this app. If you've joined before, use the same ones."}</p>
    ${accountFields(code ? store.cloud.email : "")}
    <footer><button type="button" class="ghost" data-forgot>Forgot password</button><button class="primary">${code ? "Sign in" : "Join"}</button></footer>`,
  (form) => connectForm(form, (f) => store.parseInvite(f.get("code")) || "That invite code isn't complete. Copy the whole message and paste it again.", "You're on the team"));
}

function invite() {
  const text = `Join our team in the C-Gem HQ app. Install the app, open it, tap “I have an invite code”, and paste this whole message. Keep it private.\n\n${store.inviteCode()}`;
  openSheet("Send an invite", `<p>Send your partner the app file and this message. Treat the code like a house key, and lock the team once they've joined.</p>
    <blockquote class="code">${esc(text)}</blockquote>
    <footer><button type="button" class="ghost" data-copy>Copy</button><button class="primary">Share</button></footer>`,
  (form) => {
    $("[data-copy]", form).onclick = () => copy(text, "Invite copied");
    onSubmit(form, () => {
      if (native) native.shareText(text);
      else if (navigator.share) navigator.share({ text }).catch(() => {});
      else copy(text, "Invite copied");
    });
  });
}

const confirmSheet = (title, text, label, fn) =>
  openSheet(title, `<p>${esc(text)}</p><footer><button class="primary danger">${esc(label)}</button></footer>`, (form) => onSubmit(form, () => closeSheet(fn)));
const removePerson = (uid) => confirmSheet(`Remove ${nameOf(uid)}?`, "They lose access right away. Lock the team as well, or they could rejoin with the old invite code.", "Remove", () => store.removeMember(uid));
const leaveSharing = () => confirmSheet("Sign out on this phone?",
  "The shared data stays safe online and on your partner's phone. To come back, you'll need an invite code and your password. Copy the code first if you're the only one on the team.", "Sign out", store.disconnect);

/* ---------- first launch ---------- */
const welcome = {
  mount() {
    view.innerHTML = `<div class="welcome"><div class="mark" aria-hidden="true"><svg viewBox="0 0 48 48"><path class="g1" d="M14 8h20l8 11-18 22L6 19z"/><path class="g2" d="M14 8l4 11h12l4-11M6 19h36M18 19l6 22 6-22"/></svg></div>
      <h1>C-Gem HQ</h1><p>Guides, a whiteboard, to-dos and team chat for Casa Grande Electronics Market.</p>
      <form novalidate>${profileFields({})}<button class="primary" value="start">Get started</button><button value="join">I have an invite code</button></form></div>`;
    const form = $("form", view);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!saveProfile(form, new FormData(form))) return;
      if (e.submitter?.value === "join") { location.replace("#team"); route(); joinTeam(); }
      else { location.replace("#today"); route(); }
    };
  },
  update() {},
};

/* ---------- routing ---------- */
const TABS = [["today", "Today"], ["guides", "Guides"], ["board", "Board"], ["chat", "Chat"], ["team", "Team"]];
const VIEWS = { today, guides, board, chat, team };
let current, currentHash;

function drawTabs() {
  const tab = location.hash.slice(1).split("/")[0] || "today";
  const n = unread();
  $("#tabs").hidden = !store.me;
  $("#tabs").innerHTML = TABS.map(([id, label]) =>
    `<a href="#${id}" ${id === tab ? 'aria-current="page"' : ""}>${icon(id)}<span>${label}</span>${id === "chat" && n ? `<b aria-label="${n} unread">${n > 99 ? "99+" : n}</b>` : ""}</a>`).join("");
}
$("#tabs").onclick = (e) => {
  const a = e.target.closest("a");
  if (a) { e.preventDefault(); location.replace(a.hash); }
};

function route() {
  const [tab, arg] = location.hash.slice(1).split("/");
  let next = store.me ? VIEWS[tab] || today : welcome;
  if (next === guides && arg) next = guide;
  current?.leave?.();
  $("#toast").classList.remove("on");
  current = next;
  currentHash = location.hash;
  view.onclick = null;
  view.className = next === chat || next === board ? "fixed" : "";
  view.scrollTop = 0;
  next.mount(arg);
  drawTabs();
}
addEventListener("hashchange", () => { if (location.hash !== currentHash) route(); });

let lastSeenMessage = Date.now();
store.onChange((what) => {
  if (what === "messages") {
    const fresh = Object.values(store.data.messages).filter((m) => m.by !== store.me?.uid && m.at > lastSeenMessage).sort((a, b) => b.at - a.at)[0];
    if (fresh) {
      lastSeenMessage = fresh.at;
      if (!(current === chat && chat.ch === fresh.ch)) toast(`${nameOf(fresh.by)}: ${fresh.text.slice(0, 80)}`, "Open", () => location.replace("#chat/" + fresh.ch));
    }
  }
  current?.update(what);
  drawTabs();
});

route();
store.start();
