// 端到端测试：用 headless Chrome（CDP）真实驱动浏览器跑完整流程。
// 用法：node tools/e2e.js
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PORT = 9333;
const UDD = path.join(__dirname, ".e2e-profile");
const BASE = "file:///" + ROOT.replace(/\\/g, "/") + "/";

const CHROME_CANDIDATES = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  process.env.LOCALAPPDATA + "/Google/Chrome/Application/chrome.exe",
];
const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("未找到 Chrome");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url) {
  const res = await fetch(url);
  return res.json();
}

async function waitForChrome() {
  for (let i = 0; i < 60; i++) {
    try {
      await getJSON(`http://127.0.0.1:${PORT}/json/version`);
      return;
    } catch (e) {
      await sleep(300);
    }
  }
  throw new Error("Chrome 未就绪");
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = {};
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
      } else if (msg.method) {
        (this.listeners[msg.method] || []).forEach((fn) => fn(msg.params));
      }
    });
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, fn) {
    (this.listeners[method] = this.listeners[method] || []).push(fn);
  }
  off(method, fn) {
    this.listeners[method] = (this.listeners[method] || []).filter((f) => f !== fn);
  }
  once(method) {
    return new Promise((res) => {
      const fn = (p) => {
        this.off(method, fn);
        res(p);
      };
      this.on(method, fn);
    });
  }
}

async function evalJS(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails) {
    throw new Error("eval 异常: " + (r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)));
  }
  return r.result.value;
}

async function navigate(cdp, url) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(250);
}

async function main() {
  fs.rmSync(UDD, { recursive: true, force: true }); // 每次运行用全新 profile，避免 localStorage/缓存残留
  const chrome = spawn(
    CHROME,
    ["--headless=new", "--disable-gpu", "--no-sandbox", `--remote-debugging-port=${PORT}`, `--user-data-dir=${UDD}`, "about:blank"],
    { stdio: "ignore" }
  );

  try {
    await waitForChrome();
    const targets = await getJSON(`http://127.0.0.1:${PORT}/json/list`);
    const page = targets.find((t) => t.type === "page");
    const cdp = new CDP(new WebSocket(page.webSocketDebuggerUrl));
    await new Promise((res) => cdp.ws.addEventListener("open", res));
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    const results = [];
    const ok = (name, cond) => results.push({ name, pass: !!cond });

    // 1) 玩家锁定页
    await navigate(cdp, BASE + "index.html");
    let txt = await evalJS(cdp, `document.querySelector('#app').innerText`);
    ok("玩家锁定页渲染（含激活码提示）", txt.includes("激活码"));

    // 2) 20 个角色逐一解锁并验证解码后的秘密出现在页面
    let allRolesOk = true;
    for (let id = 1; id <= 20; id++) {
      await evalJS(cdp, `localStorage.removeItem('cm.v1')`);
      await navigate(cdp, BASE + "index.html?r=" + id);
      const code = await evalJS(cdp, `Object.keys(DATA.ACTIVATION).find(k => DATA.ACTIVATION[k] === ${id})`);
      await evalJS(cdp, `(function(){var i=document.querySelector('#app input'); i.value=${JSON.stringify(code)}; document.querySelector('#app .btn').click();})()`);
      await sleep(60);
      const roleText = await evalJS(cdp, `document.querySelector('#app').innerText`);
      const secret = await evalJS(cdp, `__d(DATA.ROLES[${id - 1}].secret).slice(0, 8)`);
      if (!roleText.includes(secret)) {
        allRolesOk = false;
        ok("角色 " + id + "（" + code + "）解锁渲染", false);
      }
    }
    ok("20 个角色逐一解锁渲染（base64 解码正常）", allRolesOk);

    // 3) 主持人登录
    await navigate(cdp, BASE + "host.html");
    await evalJS(cdp, `(function(){var i=document.querySelector('#console input'); i.value='hohoho'; document.querySelector('#console .btn').click();})()`);
    await sleep(120);
    let hostTxt = await evalJS(cdp, `document.querySelector('#console').innerText`);
    ok("主持人密码登录进入控制台", hostTxt.includes("发卡核对") && hostTxt.includes("流程与线索"));

    // 非高亮页签（索引 1 = 流程与线索）文字颜色必须非白，防止白底白字导致不可见
    const tabColor = await evalJS(cdp, `getComputedStyle(document.querySelectorAll('#console .tab')[1]).color`);
    ok("主持人页签文字可见（非白字）", tabColor !== "rgb(255, 255, 255)");

    // 4) 发卡核对页显示 20 个激活码
    let codesTxt = await evalJS(cdp, `document.querySelector('#console .panel.active').innerText`);
    ok("发卡核对页含激活码表", codesTxt.includes("X9K2") && codesTxt.includes("A7UE"));

    // 5) 流程页：解锁一条公共线索
    await evalJS(cdp, `document.querySelectorAll('#console .tab')[1].click()`);
    await sleep(80);
    await evalJS(cdp, `document.querySelectorAll('#console .clue-card')[1].click()`);
    await sleep(80);
    let flowTxt = await evalJS(cdp, `document.querySelector('#console .panel.active').innerText`);
    ok("流程页解锁公共线索（门禁记录）", flowTxt.includes("门禁记录"));

    // 6) 投票页
    await evalJS(cdp, `document.querySelectorAll('#console .tab')[2].click()`);
    await sleep(80);
    let voteTxt = await evalJS(cdp, `document.querySelector('#console .panel.active').innerText`);
    ok("投票页渲染", voteTxt.includes("投票"));

    // 7) 揭晓页显示真相与反转
    await evalJS(cdp, `document.querySelectorAll('#console .tab')[3].click()`);
    await sleep(80);
    let truthTxt = await evalJS(cdp, `document.querySelector('#console .panel.active').innerText`);
    ok("揭晓页显示真凶", truthTxt.includes("礼物袋管理员"));
    ok("揭晓页显示幕后反派", truthTxt.includes("CFO"));

    // 8) 打印页
    for (const p of ["print/roles.html", "print/host.html", "print/clues.html"]) {
      await navigate(cdp, BASE + p);
      const n = await evalJS(cdp, `document.querySelectorAll('.print-card, .role-line, .truth').length`);
      ok(p + " 渲染出内容", n > 0);
    }

    await cdp.send("Browser.close").catch(() => {});
    console.log(JSON.stringify(results, null, 2));
    const failed = results.filter((r) => !r.pass);
    if (failed.length) {
      console.error("❌ 失败: " + failed.map((f) => f.name).join("、"));
      process.exit(1);
    }
    console.log("✅ 端到端全部通过（" + results.length + " 项）");
  } finally {
    try { chrome.kill(); } catch (e) {}
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
