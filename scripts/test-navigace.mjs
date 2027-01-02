import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";

const [url, tempDirectory] = process.argv.slice(2);
const profile = join(tempDirectory, "chromium");
const sandboxFlags = process.env.TEST_CHROMIUM_NO_SANDBOX === "1" ? ["--no-sandbox"] : [];
const chrome = spawn(process.env.CHROMIUM_BIN || "chromium", ["--headless", ...sandboxFlags, "--disable-dev-shm-usage",
  "--disable-background-networking", "--no-first-run", "--remote-debugging-port=0",
  "--user-data-dir=" + profile, "about:blank"], {stdio: "ignore"});
const closed = once(chrome, "close").then(() => true, () => true);
let ws;
let closing;
function stopBrowser() {
  closing ??= (async () => {
    ws?.close();
    chrome.kill("SIGTERM");
    if (await Promise.race([closed, pause(1500, false, {ref: false})])) return;
    chrome.kill("SIGKILL");
    await Promise.race([closed, pause(1500, false, {ref: false})]);
  })();
  return closing;
}
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]]) {
  process.once(signal, () => {
    void stopBrowser().finally(() => process.exit(code));
  });
}
async function until(fn, label, timeout = 10000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const found = await fn();
    if (found) return found;
    await pause(40);
  }
  throw Error(label);
}
try {
  const port = await until(async () => (await readFile(profile + "/DevToolsActivePort", "utf8").catch(() => "")).split("\n")[0], "Chromium nenaběhl");
  const [tab] = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
  ws = new WebSocket(tab.webSocketDebuggerUrl);
  await once(ws, "open");
  let next = 0;
  const requests = new Map();
  ws.addEventListener("message", ({data}) => {
    const {id, result, error} = JSON.parse(data);
    if (!requests.has(id)) return;
    const {resolve, reject} = requests.get(id);
    requests.delete(id);
    if (error) reject(Error(error.message));
    else resolve(result);
  });
  const call = (method, params) => new Promise((resolve, reject) => {
    const id = ++next;
    requests.set(id, {resolve, reject});
    ws.send(JSON.stringify({id, method, params}));
  });
  const evaluate = async (expression) => {
    const {result, exceptionDetails} = await call("Runtime.evaluate", {expression, returnByValue: true});
    if (exceptionDetails) throw Error(result.description ?? exceptionDetails.text);
    return result.value;
  };
  const button = (label) => `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === ${JSON.stringify(label)} && button.getClientRects().length)`;
  const click = (label) => evaluate(`${button(label)}.click()`);
  const press = async (key, windowsVirtualKeyCode, modifiers = 0) => {
    for (const type of ["rawKeyDown", "keyUp"]) {
      await call("Input.dispatchKeyEvent", {type, key, windowsVirtualKeyCode, modifiers});
    }
  };
  const resize = (width) => call("Emulation.setDeviceMetricsOverride", {width, height: 680, deviceScaleFactor: 1, mobile: false});
  await resize(390);
  await call("Page.navigate", {url});
  await until(() => evaluate(`Boolean(${button("Otevřít obsah")})`), "Chybí testovací stránka");
  await until(async () => {
    await click("Otevřít obsah");
    return evaluate("Boolean(document.querySelector('aside[role=dialog]'))");
  }, "Obsah se neotevřel");
  const close = "document.querySelector('[aria-label=\"Zavřít obsah\"]')";
  const alphabet = "document.querySelector('[aria-label=\"Recepty na B\"]')";
  await until(() => evaluate(`document.activeElement === ${close}`), "Výchozí fokus v obsahu");
  const failures = [];
  const check = (cond, msg) => {
    console.log((cond ? "OK " : "FAIL ") + msg);
    if (!cond) failures.push(msg);
  };
  const trailingLetter = "document.querySelector('aside[role=dialog]').querySelector('[aria-label=\"Na Z není žádný recept\"]')";
  assert(await evaluate(`${trailingLetter}.disabled`));
  await press("Tab", 9, 8);
  check(await evaluate(`document.activeElement === ${alphabet}`), "Shift+Tab ze Zavřít přeskočí zakázaná písmena");
  await evaluate(`${alphabet}.focus()`);
  await press("Tab", 9);
  check(await evaluate(`document.activeElement === ${close}`), "Tab z posledního dostupného písmene vrátí fokus na Zavřít");
  await press("Escape", 27);
  assert(await evaluate("!document.querySelector('aside[role=dialog]')"));
  const scroller = "document.querySelector('[data-vareni]')";
  const step = (idx) => `document.querySelector('[data-cooking-step="${idx}"][aria-current="step"]')`;
  await evaluate(`window.cookingScrolls = []; const scroll = Element.prototype.scrollTo;
    Element.prototype.scrollTo = function(...args) {
      if (this.hasAttribute("data-vareni")) window.cookingScrolls.push(args);
      return scroll.apply(this, args);
    };`);
  await click("Otevřít postup");
  await until(() => evaluate(`Boolean(${step(0)})`), "Vaření se neotevřelo");
  check(await evaluate(`${scroller}.scrollTop === 0`), "Telefon se otevře nahoře na prvním kroku");
  check(await evaluate("window.cookingScrolls.length === 0"), "Při otevření prvního kroku se scroll nevyvolá");
  await click("Další krok");
  await until(() => evaluate(`Boolean(${step(1)})`), "Druhý krok se neotevřel");
  assert(await evaluate(`getComputedStyle(${scroller}).overflowY === "auto" && ${scroller}.scrollHeight > ${scroller}.clientHeight`));
  await evaluate(`${scroller}.scrollTop = 500`);
  assert(await evaluate(`${scroller}.scrollTop === 500 && window.scrollY === 0`), "Skutečně roluje data-vareni, ne okno");
  await click("Předchozí krok");
  await until(() => evaluate(`Boolean(${step(0)})`), "První krok se neotevřel");
  await pause(100);
  const returnedTop = await evaluate(`${scroller}.scrollTop`);
  check(returnedTop === 0, "Telefon se vrátí nahoru na první krok (scrollTop=" + returnedTop + ")");
  for (const [width, block] of [[800, "center"], [1200, "nearest"]]) {
    await resize(width);
    await evaluate(`window.scrollCalls = []; if (!window.originalIntoView) {
      window.originalIntoView = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function(options) {
        if (this.hasAttribute("data-cooking-step")) window.scrollCalls.push([this.dataset.cookingStep, options]);
        return window.originalIntoView.call(this, options);
      };
    }`);
    await click("Další krok");
    await until(() => evaluate(`Boolean(${step(1)}) && window.scrollCalls.length === 1`), "Chybí posun na druhý krok");
    assert.equal(await evaluate("window.scrollCalls[0][1].block"), block);
    await click("Předchozí krok");
    await until(
      () => evaluate(`Boolean(${step(0)}) && window.scrollCalls.length === ${width === 800 ? 1 : 2}`),
      "Chybí očekávaný posun při návratu na první krok"
    );
    const calls = await evaluate("window.scrollCalls.map(([step, options]) => [step, options.block])");
    assert.deepEqual(calls, width === 800 ? [["1", block]] : [["1", block], ["0", block]]);
    console.log("OK " + width + " px: zachovaný posun při změně kroku");
  }
  // Uložený filtr štítku v přehledu: zaniklý štítek se zruší, platný přežije obnovení stránky.
  const cards = `document.querySelectorAll('a[aria-label^="Otevřít recept"]').length`;
  const storedTag = `JSON.parse(sessionStorage.getItem("recepty_list_filters"))?.selectedTag`;
  const reloadWithTag = async (tag) => {
    await evaluate(`sessionStorage.setItem("recepty_list_filters", JSON.stringify({searchQuery: "", selectedTag: "${tag}", onlyFavorites: false}))`);
    await call("Page.reload");
  };
  await call("Page.navigate", {url: url + "/prehled"});
  await until(() => evaluate(`location.pathname.endsWith("/prehled") && ${storedTag} === null`), "Přehled nenaběhl", 30000);
  await reloadWithTag("smazany");
  await until(() => evaluate(`${storedTag} === null && ${cards} === 2`), "Zaniklý štítek zůstal jako filtr a přehled je prázdný");
  console.log("OK zaniklý štítek ve filtru se zruší");
  await reloadWithTag("vanoce");
  await until(() => evaluate(`${cards} === 1`), "Platný štítek se po obnovení stránky neobnovil");
  await pause(200);
  assert(await evaluate(`${storedTag} === "vanoce" && ${cards} === 1`), "Platný filtr se po obnovení stránky zrušil");
  console.log("OK platný štítek ve filtru zůstane");
  if (failures.length) process.exitCode = 1;
} finally {
  await stopBrowser();
}
