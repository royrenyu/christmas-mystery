// 冒烟测试：用最小 DOM 桩在 Node 里加载 JS，验证：
//   1) 未输码时渲染锁定页；
//   2) 20 个角色逐一解锁后都能渲染出角色页，且 base64 解码后的秘密文本确实出现在页面里。
// （headless Chrome 在本沙箱因命名管道被禁无法运行，故用此桩做运行时验证。）
// 用法：node tools/smoke.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const FILES = ["js/data.js", "js/store.js", "js/app.js", "js/host.js"];

function makeElement() {
  return {
    children: [],
    style: {},
    className: "",
    textContent: "",
    innerHTML: "",
    type: "",
    placeholder: "",
    value: "",
    maxLength: 0,
    appendChild(c) { this.children.push(c); return c; },
    addEventListener() {},
    setAttribute() {},
    focus() {},
    classList: { add() {}, remove() {} },
    querySelectorAll() { return []; },
  };
}

function collectText(node, out) {
  out = out || [];
  if (node && typeof node.textContent === "string" && node.textContent) out.push(node.textContent);
  if (node && node.children) node.children.forEach((c) => collectText(c, out));
  return out;
}

// 运行一个场景，返回 { getEl, collect }
function runScenario(roleId) {
  const bySelector = {};
  const getEl = (sel) => {
    if (!bySelector[sel]) bySelector[sel] = makeElement();
    return bySelector[sel];
  };
  const documentMock = {
    readyState: "complete",
    createElement() { return makeElement(); },
    querySelector(sel) { return getEl(sel); },
    addEventListener() {},
    body: makeElement(),
  };
  const localStorageMock = {
    getItem(key) {
      return roleId ? JSON.stringify({ roleId: roleId }) : null;
    },
    setItem() {},
    removeItem() {},
  };
  const windowMock = {
    localStorage: localStorageMock,
    document: documentMock,
    atob: atob,
    TextDecoder: TextDecoder,
    Uint8Array: Uint8Array,
    JSON: JSON,
  };
  const ctx = vm.createContext(windowMock);
  ctx.window = ctx;
  ctx.globalThis = ctx;
  FILES.forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  });
  return { getEl, ctx, collect: (sel) => collectText(getEl(sel)) };
}

// 场景 1：未输码 → 锁定页
{
  const s = runScenario(null);
  if (!s.getEl("#app").children.length) throw new Error("玩家端未渲染锁定页");
  if (!s.getEl("#console").children.length) throw new Error("主持人端未渲染密码页");
  const txt = s.collect("#app").join("");
  if (!txt.includes("激活码")) throw new Error("锁定页缺少激活码提示");
}

// 场景 2：20 个角色逐一解锁 → 角色页渲染 + 解码文本出现
for (let id = 1; id <= 20; id++) {
  const s = runScenario(id);
  if (!s.getEl("#app").children.length) throw new Error("角色 " + id + " 未渲染角色页");
  const role = s.ctx.DATA.ROLES[id - 1];
  const secret = s.ctx.__d(role.secret);
  const collected = s.collect("#app").join("");
  if (!collected.includes(secret.slice(0, 8))) {
    throw new Error("角色 " + id + " 的秘密文本未正确渲染");
  }
}

console.log("✅ 4 个 JS 加载无异常");
console.log("✅ 玩家端锁定页渲染通过");
console.log("✅ 主持人端密码页渲染通过");
console.log("✅ 20 个角色逐一解锁渲染通过（base64 解码正常）");
