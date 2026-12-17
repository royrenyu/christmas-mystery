// 截图脚本：真实浏览器截取关键界面（含 390px 手机断点验证）。
// 用法：node tools/shot.js
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PORT = 9334;
const UDD = path.join(__dirname, ".shot-profile");
const OUT = path.join(__dirname, "..", "_shots");
const BASE = "file:///" + ROOT.replace(/\\/g, "/") + "/";

const CHROME_CANDIDATES = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
];
const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJSON(u) { return (await fetch(u)).json(); }

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = {};
    ws.addEventListener("message", (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
      } else if (m.method) (this.listeners[m.method] || []).forEach((f) => f(m.params));
    });
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id; this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(m, f) { (this.listeners[m] = this.listeners[m] || []).push(f); }
  off(m, f) { this.listeners[m] = (this.listeners[m] || []).filter((x) => x !== f); }
  once(m) { return new Promise((res) => { const f = (p) => { this.off(m, f); res(p); }; this.on(m, f); }); }
}

async function evalJS(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  return r.result.value;
}
async function nav(cdp, url) {
  const l = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await l; await sleep(250);
}
async function shot(cdp, file) {
  const r = await cdp.send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(OUT, file), Buffer.from(r.data, "base64"));
  console.log("已保存 " + file);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.rmSync(UDD, { recursive: true, force: true });
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", `--remote-debugging-port=${PORT}`, `--user-data-dir=${UDD}`, "about:blank"], { stdio: "ignore" });
  try {
    for (let i = 0; i < 60; i++) { try { await getJSON(`http://127.0.0.1:${PORT}/json/version`); break; } catch (e) { await sleep(300); } }
    const targets = await getJSON(`http://127.0.0.1:${PORT}/json/list`);
    const cdp = new CDP(new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl));
    await new Promise((r) => cdp.ws.addEventListener("open", r));
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    // 手机断点 390px
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });

    await nav(cdp, BASE + "index.html");
    await shot(cdp, "01_玩家锁定页_390.png");

    await evalJS(cdp, `(function(){var i=document.querySelector('#app input'); i.value='X9K2'; document.querySelector('#app .btn').click();})()`);
    await sleep(100);
    await shot(cdp, "02_角色页_圣诞老人_390.png");

    // 桌面宽度
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await nav(cdp, BASE + "host.html");
    await evalJS(cdp, `(function(){var i=document.querySelector('#console input'); i.value='hohoho'; document.querySelector('#console .btn').click();})()`);
    await sleep(150);
    await shot(cdp, "03_主持人控制台.png");

    await evalJS(cdp, `(function(){document.querySelector('#console .btn.gold').click();})()`);
    await sleep(150);
    await shot(cdp, "04_投屏模式.png");

    await cdp.send("Browser.close").catch(() => {});
  } finally { try { chrome.kill(); } catch (e) {} }
}
main().catch((e) => { console.error(e); process.exit(1); });
