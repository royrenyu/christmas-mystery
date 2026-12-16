// 自检脚本：校验 data.js 的数据完整性（激活码唯一、角色字段齐全、base64 可解码）。
// 用法：node tools/verify.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const code = fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8");
const sandbox = {
  atob: atob,
  TextDecoder: TextDecoder,
  Uint8Array: Uint8Array,
  JSON: JSON,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(code, sandbox);

const DATA = sandbox.DATA;
const d = sandbox.__d;

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const codes = Object.keys(DATA.ACTIVATION);
assert(codes.length === 20, "激活码数量 != 20");
const ids = Object.values(DATA.ACTIVATION);
assert(new Set(ids).size === 20, "激活码映射的 id 有重复");
for (let i = 1; i <= 20; i++) assert(ids.includes(i), "缺少角色 id " + i);

assert(DATA.ROLES.length === 20, "角色数量 != 20");
DATA.ROLES.forEach((r) => {
  ["secret", "task", "timeline", "hiddenClue"].forEach((k) => {
    assert(d(r[k]) && d(r[k]).length > 0, "角色 " + r.id + " 的 " + k + " 为空");
  });
  assert(r.publicClues.length >= 1, "角色 " + r.id + " 没有可公开线索");
  r.publicClues.forEach((c) => assert(d(c).length > 0, "角色 " + r.id + " 有空线索"));
});

assert(DATA.PUBLIC_CLUES.length === 8, "公共线索数量 != 8");
DATA.PUBLIC_CLUES.forEach((c) => {
  assert(d(c.title).length > 0 && d(c.text).length > 0, "有空公共线索");
});

["culprit", "mastermind", "twist", "timeline"].forEach((k) => {
  assert(d(DATA.TRUTH[k]).length > 0, "真相字段 " + k + " 为空");
});

console.log("✅ 20 个激活码唯一、映射角色 1-20 完整");
console.log("✅ 20 个角色字段齐全、base64 解码正常");
console.log("✅ 8 条公共线索 + 真相解码正常");
console.log("✅ 自检通过");
