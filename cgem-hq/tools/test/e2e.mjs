// Drives two separate "phones" through the app against a local Firebase
// emulator running the real security rules. See ../README.md to run it.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");

const WEB = new URL("../../web/", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://x").pathname;
    const body = await readFile(join(WEB, path === "/" ? "index.html" : path));
    res.writeHead(200, { "content-type": TYPES[extname(path)] || (path === "/" ? "text/html" : "text/plain") }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(5055);

// Start from an empty database every run.
await fetch("http://127.0.0.1:8080/emulator/v1/projects/demo-cgem/databases/(default)/documents", { method: "DELETE" });
await fetch("http://127.0.0.1:9099/emulator/v1/projects/demo-cgem/accounts", { method: "DELETE" });

const browser = await chromium.launch();
const errors = [];
async function phone(label, colorScheme = "light") {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 800 }, hasTouch: true, isMobile: true, colorScheme, permissions: ["clipboard-read", "clipboard-write"] });
  await ctx.addInitScript(() => { window.CGEM_EMULATOR = true; });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(`${label}: ${e.message}`));
  await page.goto("http://localhost:5055/");
  return page;
}
const shot = (page, name) => SHOTS && page.waitForTimeout(250).then(() => page.screenshot({ path: join(SHOTS, name + ".png") }));
const tab = (page, name) => page.locator("#tabs a", { hasText: name }).tap();
const sheet = (page) => page.locator("#sheet");
const ok = (msg) => console.log("ok  " + msg);

try {
  /* one phone, no sharing */
  const a = await phone("A");
  await shot(a, "01-welcome");
  await a.fill("[name=name]", "Sam");
  await a.getByRole("button", { name: "Get started" }).tap();
  await a.getByText("Only on this phone").waitFor();
  await a.locator("[data-new]").tap();
  await a.fill("#sheet [name=text]", "Call about booth fees <b>&</b>");
  await a.fill("#sheet [name=due]", "2026-12-20");
  await sheet(a).getByRole("button", { name: "Add to-do" }).tap();
  await a.locator(".todo", { hasText: "Call about booth fees <b>&</b>" }).waitFor();
  await tab(a, "Guides");
  await shot(a, "02-guides");
  await a.locator('.guide[href="#guides/llc"]').tap();
  await a.locator('[data-step=name] .pad').tap();
  await a.locator('[data-step=agent] .title').tap();
  await a.locator('[data-step=agent] [data-act=edit]').tap();
  await a.fill("#sheet [name=note]", "Sam will be the agent");
  await sheet(a).getByRole("button", { name: "Save" }).tap();
  await a.locator(".detail .note", { hasText: "Sam will be the agent" }).waitFor();
  await shot(a, "03-guide");
  await a.goBack();
  await a.locator(".guide", { hasText: "1 of 11" }).waitFor();
  await a.reload();
  await a.locator(".guide", { hasText: "1 of 11" }).waitFor();
  ok("works on one phone and survives a restart; Back leaves a guide");

  await tab(a, "Team");
  await a.locator("[data-a=setup]").tap();
  await sheet(a).waitFor();
  await a.goBack();
  assert.equal(await sheet(a).isVisible(), false);
  assert.equal(await a.locator("h1").innerText(), "Team");
  ok("Back closes a sheet without leaving the page");

  /* turn sharing on */
  await a.locator("[data-a=setup]").tap();
  await shot(a, "04-setup");
  await sheet(a).getByRole("button", { name: "Turn on sharing" }).tap();
  await sheet(a).locator(".error", { hasText: "firebaseConfig" }).waitFor();
  await a.fill("#sheet [name=config]", 'const firebaseConfig = {\n apiKey: "fake-key",\n authDomain: "demo-cgem.firebaseapp.com",\n projectId: "demo-cgem",\n appId: "1:1:web:1"\n};');
  await a.fill("#sheet [name=email]", "sam@example.com");
  await a.fill("#sheet [name=password]", "secret-a1");
  await sheet(a).getByRole("button", { name: "Turn on sharing" }).tap();
  await a.locator(".status.synced").waitFor();
  await a.locator("[data-a=invite]").tap();
  await sheet(a).locator("[data-copy]").tap();
  const inviteText = await a.locator("#sheet .code").innerText();
  await a.goBack();
  ok("sharing turned on");

  /* partner joins from a second phone that already has something on it */
  const b = await phone("B", "dark");
  await b.fill("[name=name]", "Alex");
  await b.fill("[name=title]", "Co-CEO / CFO");
  await b.getByRole("button", { name: "Get started" }).tap();
  await b.locator("[data-new]").tap();
  await b.fill("#sheet [name=text]", "Open bank account");
  await sheet(b).getByRole("button", { name: "Add to-do" }).tap();
  await tab(b, "Team");
  await b.locator("[data-a=join]").tap();
  await b.fill("#sheet [name=code]", inviteText);
  await b.fill("#sheet [name=email]", "alex@example.com");
  await b.fill("#sheet [name=password]", "secret-b1");
  await sheet(b).getByRole("button", { name: "Join" }).tap();
  await b.locator(".status.synced").waitFor();
  await b.locator(".person", { hasText: "Sam" }).waitFor();
  await tab(b, "Today");
  await b.locator(".todo", { hasText: "Call about booth fees" }).waitFor();
  await tab(a, "Today");
  await a.locator(".todo", { hasText: "Open bank account" }).waitFor();
  ok("partner joined; both phones have both people's earlier work");

  /* live updates in both directions */
  await tab(a, "Guides");
  await a.locator('.guide[href="#guides/llc"]').tap();
  await tab(b, "Guides");
  await b.locator('.guide[href="#guides/llc"]').tap();
  await b.locator('[data-step=name].done').waitFor();
  await b.locator('[data-step=agent] .pad').tap();
  await a.locator('[data-step=agent] .title', { hasText: "Done by Alex" }).waitFor();
  ok("guide progress syncs live");

  await tab(a, "Chat");
  await a.fill(".chat textarea", "Found a supplier for USB-C cables, $1.10 each at 300");
  await a.getByRole("button", { name: "Send" }).tap();
  await b.locator("#toast", { hasText: "Sam: Found a supplier" }).waitFor();
  await b.locator("#tabs b", { hasText: "1" }).waitFor();
  await tab(b, "Chat");
  await b.fill(".chat textarea", "half typed");
  await a.fill(".chat textarea", "Samples ship Monday");
  await a.getByRole("button", { name: "Send" }).tap();
  await b.locator(".msg", { hasText: "Samples ship Monday" }).waitFor();
  assert.equal(await b.inputValue(".chat textarea"), "half typed");
  await b.fill(".chat textarea", "Great, let's order 100 first <img src=x onerror=alert(1)>");
  await b.getByRole("button", { name: "Send" }).tap();
  await a.locator(".msg", { hasText: "order 100 first <img" }).waitFor();
  await a.locator(".msg", { hasText: "Found a supplier" }).tap();
  await sheet(a).getByText("Pin to this topic").tap();
  await b.locator(".pins", { hasText: "1 pinned" }).waitFor();
  await a.locator("[data-newtopic]").tap();
  await a.fill("#sheet [name=name]", "Website");
  await sheet(a).getByRole("button", { name: "Create topic" }).tap();
  await b.locator(".topics button", { hasText: "Website" }).waitFor();
  await shot(b, "05-chat-dark");
  await b.locator(".msg", { hasText: "Samples ship" }).tap();
  await sheet(b).getByText("Put it on the whiteboard").tap();
  ok("chat, unread badge, pins, topics, drafts and message to whiteboard");

  /* whiteboard */
  await tab(a, "Board");
  await tab(b, "Board");
  await a.locator(".sticky", { hasText: "Samples ship Monday" }).waitFor();
  await a.locator("[data-t=note]").tap();
  await a.fill("#sheet [name=t]", "Night market checklist: lights, power, signs");
  await sheet(a).getByText("Turquoise").tap();
  await sheet(a).getByRole("button", { name: "Add note" }).tap();
  const bNote = b.locator(".sticky", { hasText: "Night market" });
  await bNote.waitFor();
  const before = await bNote.evaluate((n) => n.offsetTop);
  const box = await a.locator(".sticky", { hasText: "Night market" }).boundingBox();
  await a.mouse.move(box.x + 40, box.y + 40);
  await a.mouse.down();
  await a.mouse.move(box.x + 50, box.y + 190, { steps: 8 });
  await a.mouse.up();
  await b.waitForFunction((y) => [...document.querySelectorAll(".sticky")].some((n) => n.textContent.includes("Night market") && n.offsetTop > y + 100), before);
  await a.locator("[data-t=pen]").tap();
  await a.locator("[data-t=pen]").tap();
  await a.mouse.move(60, 160);
  await a.mouse.down();
  for (let i = 0; i <= 30; i++) await a.mouse.move(60 + i * 9, 160 + Math.sin(i / 3) * 26);
  await a.mouse.up();
  await b.locator(".world g path").first().waitFor({ state: "attached" });
  await a.locator("[data-t=fit]").tap();
  await shot(a, "06-board");
  await shot(b, "07-board-dark");
  await a.locator("[data-t=undo]").tap();
  await b.waitForFunction(() => !document.querySelector(".world g path"));
  ok("whiteboard notes, dragging, drawing and undo sync live");

  /* offline edit, then catch up */
  await b.context().setOffline(true);
  await b.locator("[data-t=note]").tap();
  await b.fill("#sheet [name=t]", "Written with no signal");
  await sheet(b).getByRole("button", { name: "Add note" }).tap();
  await b.locator(".sticky", { hasText: "no signal" }).waitFor();
  await tab(b, "Today");
  await b.locator(".status.offline").waitFor();
  await b.context().setOffline(false);
  await a.locator(".sticky", { hasText: "no signal" }).waitFor({ timeout: 40000 });
  ok("offline changes are kept and sent later");
  await tab(a, "Today");
  await shot(a, "08-today");
  await shot(b, "09-today-dark");

  /* restart in shared mode */
  await b.reload();
  await b.locator(".status.synced").waitFor({ timeout: 20000 });
  await b.locator(".todo", { hasText: "Open bank account" }).waitFor();
  ok("restart signs back in by itself");

  /* lock, stranger refused, member can return on a new phone, removal */
  await tab(a, "Team");
  await a.locator("[data-a=lock]").tap();
  await a.getByText("The team is locked").waitFor();
  await shot(a, "10-team");
  const c = await phone("C");
  await c.fill("[name=name]", "Stranger");
  await c.getByRole("button", { name: "I have an invite code" }).tap();
  await c.fill("#sheet [name=code]", inviteText);
  await c.fill("#sheet [name=email]", "stranger@example.com");
  await c.fill("#sheet [name=password]", "secret-c1");
  await sheet(c).getByRole("button", { name: "Join" }).tap();
  await sheet(c).locator(".error", { hasText: "refused" }).waitFor();
  ok("locked team refuses a stranger who has the code");
  await c.fill("#sheet [name=email]", "alex@example.com");
  await c.fill("#sheet [name=password]", "wrong-pass");
  await sheet(c).getByRole("button", { name: "Join" }).tap();
  await sheet(c).locator(".error", { hasText: "password doesn't match" }).waitFor();
  await c.fill("#sheet [name=password]", "secret-b1");
  await sheet(c).getByRole("button", { name: "Join" }).tap();
  await c.locator(".status.synced").waitFor();
  ok("a member can sign in on a replacement phone");
  await a.locator("[data-remove]").tap();
  await sheet(a).getByRole("button", { name: "Remove" }).tap();
  await b.locator(".status.removed").waitFor({ timeout: 20000 });
  ok("removed person loses access");

  /* direct database access as an outsider */
  const base = "http://127.0.0.1:8080/v1/projects/demo-cgem/databases/(default)/documents/shops";
  assert.equal((await fetch(base)).status, 403);
  const su = await (await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "out@example.com", password: "outsider", returnSecureToken: true }) })).json();
  const auth = { headers: { authorization: "Bearer " + su.idToken } };
  assert.equal((await fetch(base, auth)).status, 403);
  const shopId = JSON.parse(atob(inviteText.match(/CGEM1\.([\w-]+)/)[1].replace(/-/g, "+").replace(/_/g, "/")))[4];
  assert.equal((await fetch(`${base}/${shopId}/messages`, auth)).status, 403);
  ok("outsiders can't list teams or read messages");

  assert.deepEqual(errors, []);
  console.log("PASS");
} catch (err) {
  console.error(err, errors);
  process.exitCode = 1;
  if (SHOTS) { let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: join(SHOTS, `fail-${i++}.png`) }); }
} finally {
  await browser.close();
  server.close();
}
