// 专项测试：验证「取证幕」第二、三轮公共线索解锁后如何出现在投屏大屏上。
// 用法：node tools/test_rounds.js
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PORT = 9335;
const UDD = path.join(__dirname, ".rounds-profile");
const OUT = path.join(__dirname, "..", "_shots");
const BASE = "file:///" + ROOT.replace(/\\/g, "/") + "/";
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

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
  send(method, params = {}) { return new Promise((resolve, reject) => { const id = ++this.id; this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  on(m, f) { (this.listeners[m] = this.listeners[m] || []).push(f); }
  off(m, f) { this.listeners[m] = (this.listeners[m] || []).filter((x) => x !== f); }
  once(m) { return new Promise((res) => { const f = (p) => { this.off(m, f); res(p); }; this.on(m, f); }); }
}
async function evalJS(cdp, expression) { const r = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.result.value; }
async function nav(cdp, url) { const l = cdp.once("Page.loadEventFired"); await cdp.send("Page.navigate", { url }); await l; await sleep(250); }
async function shot(cdp, file) { const r = await cdp.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(OUT, file), Buffer.from(r.data, "base64")); console.log("已保存 " + file); }

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.rmSync(UDD, { recursive: true, force: true });
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", `--remote-debugging-port=${PORT}`, `--user-data-dir=${UDD}`, "about:blank"], { stdio: "ignore" });
  try {
    for (let i = 0; i < 60; i++) { try { await getJSON(`http://127.0.0.1:${PORT}/json/version`); break; } catch (e) { await sleep(300); } }
    const targets = await getJSON(`http://127.0.0.1:${PORT}/json/list`);
    const cdp = new CDP(new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl));
    await new Promise((r) => cdp.ws.addEventListener("open", r));
    await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

    await nav(cdp, BASE + "host.html");
    await evalJS(cdp, `(function(){var i=document.querySelector('#console input'); i.value='hohoho'; document.querySelector('#console .btn').click();})()`);
    await sleep(150);

    // 进入「流程与线索」页签
    await evalJS(cdp, `document.querySelectorAll('#console .tab')[1].click()`);
    await sleep(80);

    // 切到第二幕「取证」
    await evalJS(cdp, `document.querySelectorAll('#console .act-row button')[1].click()`);
    await sleep(80);

    // 解锁第二轮（线索4/5/6，索引3/4/5）和第三轮（线索7/8，索引6/7）
    await evalJS(cdp, `[3,4,5,6,7].forEach(function(i){ document.querySelectorAll('#console .clue-card')[i].click(); })`);
    await sleep(120);

    // 进入投屏模式
    await evalJS(cdp, `(function(){document.querySelector('#console .btn.gold').click();})()`);
    await sleep(150);

    const boardTxt = await evalJS(cdp, `document.querySelector('#board').innerText`);
    await shot(cdp, "05_投屏_第二三轮线索.png");

    console.log("=== 投屏大屏内容 ===");
    console.log(boardTxt);

    // 校验关键线索都出现在大屏上
    const expect = ["第 2 轮", "第 3 轮", "监控录像", "冷库痕迹", "财务异常", "关键物证", "调包清单"];
    const missing = expect.filter((e) => !boardTxt.includes(e));
    console.log("=== 校验 ===");
    console.log(missing.length ? "❌ 缺失: " + missing.join("、") : "✅ 第二、三轮线索均已出现在投屏大屏");

    await cdp.send("Browser.close").catch(() => {});
  } finally { try { chrome.kill(); } catch (e) {} }
}
main().catch((e) => { console.error(e); process.exit(1); });
