// The shared whiteboard: draggable notes over a layer of pen strokes.
// Notes and strokes are separate records, so two people can work at once.
import * as store from "./store.js";
import { esc, icon, openSheet, closeSheet, toast, editTodo } from "./app.js";

const NOTE_COLORS = ["Sand", "Turquoise", "Copper", "Violet"];
const PENS = ["ink", "teal", "copper"];
const saved = JSON.parse(sessionStorage.getItem("board") || "null");
const cam = saved || { x: 16, y: 72, z: 1 };

export function mountBoard(view) {
  let tool = "move", pen = 0, drag = null, stroke = null, pinch = null, undo = [];
  const pointers = new Map();
  view.innerHTML = `<div class="board"><div class="world"><svg><g></g><path class="live"/></svg><div class="notes"></div></div>
    <p class="hint" hidden>Add a note, or pick the pen and draw. Drag with one finger to move around, two to zoom.</p>
    <div class="tools" role="toolbar" aria-label="Whiteboard">
      <button data-t="note">${icon("plus")}Note</button>
      <button data-t="move">Move</button><button data-t="pen">Pen<i></i></button><button data-t="erase">Erase</button>
      <button data-t="undo">Undo</button><button data-t="fit">Fit</button></div></div>`;
  const el = view.firstElementChild, world = el.querySelector(".world"), notes = el.querySelector(".notes");
  const ink = el.querySelector("g"), liveInk = el.querySelector(".live"), hint = el.querySelector(".hint");

  const place = () => {
    world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`;
    el.style.setProperty("--grid", 28 * cam.z + "px");
    el.style.backgroundPosition = `${cam.x}px ${cam.y}px`;
    sessionStorage.setItem("board", JSON.stringify(cam));
  };
  const at = (e) => {
    const r = el.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top, x: (e.clientX - r.left - cam.x) / cam.z, y: (e.clientY - r.top - cam.y) / cam.z };
  };
  const line = (p) => {
    let d = `M${p[0]} ${p[1]}`;
    if (p.length === 2) return d + "h.1";
    for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
    return d + `L${p[p.length - 2]} ${p[p.length - 1]}`;
  };
  const showTools = () => {
    for (const b of el.querySelectorAll("[data-t]")) {
      if (["move", "pen", "erase"].includes(b.dataset.t)) b.setAttribute("aria-pressed", b.dataset.t === tool);
      if (b.dataset.t === "undo") b.disabled = !undo.length;
    }
    el.querySelector(".tools i").className = PENS[pen];
    el.dataset.tool = tool;
  };

  function update() {
    ink.innerHTML = Object.values(store.data.strokes).map((s) => `<path class="${PENS[s.c] || "ink"}" d="${line(s.p.map(Number))}"/>`).join("");
    const all = Object.values(store.data.notes).sort((a, b) => (a.up || a.at) - (b.up || b.at));
    const focused = document.activeElement?.dataset?.note;
    notes.innerHTML = all.map((n) => {
      const pos = drag?.id === n.id ? drag : n;
      return `<button class="sticky c${Number(n.c) || 0}" data-note="${esc(n.id)}" style="left:${Number(pos.x)}px;top:${Number(pos.y)}px">${esc(n.t)}<small>${esc(store.person(n.by)?.name || "")}</small></button>`;
    }).join("");
    if (focused) notes.querySelector(`[data-note="${focused}"]`)?.focus({ preventScroll: true });
    hint.hidden = all.length + Object.keys(store.data.strokes).length > 0;
  }

  function editNote(n, id) {
    const c = Number(n.c) || 0;
    openSheet(id ? "Edit note" : "New note", `<label>Note<textarea name="t" rows="4" maxlength="600">${esc(n.t)}</textarea></label>
      <fieldset class="swatches"><legend>Color</legend>${NOTE_COLORS.map((name, i) => `<label class="c${i}"><input type="radio" name="c" value="${i}" ${i === c ? "checked" : ""}><span>${name}</span></label>`).join("")}</fieldset>
      <footer>${id ? '<button type="button" class="ghost danger" data-del>Delete</button><button type="button" class="ghost" data-todo>Make a to-do</button>' : ""}<button class="primary">${id ? "Save" : "Add note"}</button></footer>`,
    (form) => {
      if (!id) form.t.focus();
      form.onsubmit = (e) => {
        e.preventDefault();
        const t = form.t.value.trim();
        if (!t) return form.t.focus();
        const fields = { t, c: Number(new FormData(form).get("c")), up: Date.now() };
        store.put("notes", id || store.newId(), id ? fields : { ...fields, x: n.x, y: n.y, by: store.me.uid, at: Date.now() });
        closeSheet();
      };
      if (!id) return;
      form.querySelector("[data-del]").onclick = () => closeSheet(() => toast("Note deleted", "Undo", store.del("notes", id)));
      form.querySelector("[data-todo]").onclick = () => closeSheet(() => editTodo({ text: n.t }));
    });
  }

  function fit() {
    const xs = [], ys = [];
    for (const n of notes.children) { xs.push(n.offsetLeft, n.offsetLeft + n.offsetWidth); ys.push(n.offsetTop, n.offsetTop + n.offsetHeight); }
    for (const s of Object.values(store.data.strokes)) s.p.forEach((v, i) => (i % 2 ? ys : xs).push(v));
    if (!xs.length) Object.assign(cam, { x: 16, y: 72, z: 1 });
    else {
      const min = (a) => a.reduce((m, v) => Math.min(m, v)), max = (a) => a.reduce((m, v) => Math.max(m, v));
      const [x0, x1, y0, y1] = [min(xs), max(xs), min(ys), max(ys)];
      const w = el.clientWidth - 40, h = el.clientHeight - 120;
      cam.z = Math.max(0.2, Math.min(1.2, w / Math.max(1, x1 - x0), h / Math.max(1, y1 - y0)));
      cam.x = 20 + (w - (x1 - x0) * cam.z) / 2 - x0 * cam.z;
      cam.y = 20 + (h - (y1 - y0) * cam.z) / 2 - y0 * cam.z;
    }
    place();
  }

  function eraseAt({ x, y }) {
    const reach = 14 / cam.z;
    const near = (p) => {
      for (let i = 0; i < p.length; i += 2) {
        const [ax, ay, bx, by] = [p[i], p[i + 1], p[i + 2] ?? p[i], p[i + 3] ?? p[i + 1]];
        const len = (bx - ax) ** 2 + (by - ay) ** 2;
        const t = len ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len)) : 0;
        if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < reach) return true;
      }
    };
    for (const s of Object.values(store.data.strokes)) if (near(s.p)) undo.push(store.del("strokes", s.id));
    showTools();
  }

  function endStroke() {
    if (!stroke) return;
    const id = store.newId();
    store.put("strokes", id, { c: pen, p: stroke, by: store.me.uid, at: Date.now() });
    undo.push(() => store.data.strokes[id] && store.del("strokes", id));
    stroke = null;
    liveInk.removeAttribute("d");
    showTools();
  }

  el.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".tools")) return;
    pointers.set(e.pointerId, at(e));
    el.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      // A second finger always means zoom; drop whatever the first one started.
      stroke = null; drag = null; liveInk.removeAttribute("d");
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), mx: (a.sx + b.sx) / 2, my: (a.sy + b.sy) / 2, cam: { ...cam } };
      update();
      return;
    }
    if (pointers.size > 2) return;
    const p = at(e);
    const note = e.target.closest("[data-note]");
    if (tool === "pen") {
      stroke = [Math.round(p.x), Math.round(p.y)];
      liveInk.setAttribute("class", "live " + PENS[pen]);
      liveInk.setAttribute("d", line(stroke));
    } else if (tool === "erase") eraseAt(p);
    else if (note) {
      const n = store.data.notes[note.dataset.note];
      drag = { id: n.id, x: n.x, y: n.y, dx: p.x - n.x, dy: p.y - n.y, sx: p.sx, sy: p.sy, moved: false };
    } else drag = { pan: true, dx: p.sx - cam.x, dy: p.sy - cam.y };
  });

  el.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = at(e);
    pointers.set(e.pointerId, p);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const z = Math.max(0.2, Math.min(3, pinch.cam.z * (Math.hypot(a.sx - b.sx, a.sy - b.sy) / Math.max(1, pinch.d))));
      cam.x = (a.sx + b.sx) / 2 - ((pinch.mx - pinch.cam.x) / pinch.cam.z) * z;
      cam.y = (a.sy + b.sy) / 2 - ((pinch.my - pinch.cam.y) / pinch.cam.z) * z;
      cam.z = z;
      place();
    } else if (stroke) {
      const [lx, ly] = stroke.slice(-2);
      // Long drawings are split so no single record gets too big.
      if (Math.hypot(p.x - lx, p.y - ly) * cam.z > 3) stroke.push(Math.round(p.x), Math.round(p.y));
      liveInk.setAttribute("d", line(stroke));
      if (stroke.length > 3000) { const tail = stroke.slice(-2); endStroke(); stroke = tail; }
    } else if (tool === "erase" && !pinch) eraseAt(p);
    else if (drag?.pan) { cam.x = p.sx - drag.dx; cam.y = p.sy - drag.dy; place(); }
    else if (drag) {
      if (!drag.moved && Math.hypot(p.sx - drag.sx, p.sy - drag.sy) < 6) return;
      drag.moved = true;
      drag.x = Math.round(p.x - drag.dx);
      drag.y = Math.round(p.y - drag.dy);
      const n = notes.querySelector(`[data-note="${drag.id}"]`);
      if (n) { n.style.left = drag.x + "px"; n.style.top = drag.y + "px"; }
    }
  });

  const up = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pinch) { if (!pointers.size) pinch = null; return; }
    if (stroke) return endStroke();
    const d = drag;
    drag = null;
    const n = d?.id && store.data.notes[d.id];
    if (!n || e.type === "pointercancel") return update();
    if (!d.moved) return editNote(n, n.id);
    const { x, y } = n;
    undo.push(() => store.data.notes[n.id] && store.put("notes", n.id, { x, y }));
    store.put("notes", n.id, { x: d.x, y: d.y, up: Date.now() });
    showTools();
  };
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("keydown", (e) => {
    const n = store.data.notes[e.target.dataset?.note];
    if (n && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); editNote(n, n.id); }
  });
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    const p = at(e);
    cam.z = Math.max(0.2, Math.min(3, cam.z * Math.exp(-e.deltaY / 400)));
    cam.x = p.sx - p.x * cam.z;
    cam.y = p.sy - p.y * cam.z;
    place();
  }, { passive: false });

  el.querySelector(".tools").onclick = (e) => {
    const t = e.target.closest("[data-t]")?.dataset.t;
    if (!t) return;
    if (t === "note") {
      const spread = (Object.keys(store.data.notes).length % 5) * 18;
      editNote({ t: "", c: 0, x: Math.round((el.clientWidth / 2 - 80 - cam.x) / cam.z + spread), y: Math.round((el.clientHeight / 3 - cam.y) / cam.z + spread) });
    } else if (t === "undo") undo.pop()?.();
    else if (t === "fit") fit();
    else { if (t === "pen" && tool === "pen") pen = (pen + 1) % PENS.length; tool = t; }
    showTools();
  };

  place();
  update();
  showTools();
  return { update, leave: endStroke };
}
