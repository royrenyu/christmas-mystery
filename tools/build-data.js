// 构建脚本：把 tools/data.source.js（明文内容）生成 js/data.js（敏感字段 base64 混淆）。
// 用法：node tools/build-data.js
const fs = require("fs");
const path = require("path");

const src = require("./data.source.js");

function b64(str) {
  return Buffer.from(str, "utf8").toString("base64");
}
const enc = (s) => b64(s);

const out = {
  HOST_PASSWORD: src.HOST_PASSWORD,
  ACTIVATION: src.ACTIVATION,
  ROLES: src.ROLES.map((r) => ({
    id: r.id,
    name: r.name,
    title: r.title,
    publicBio: r.publicBio,
    secret: enc(r.secret),
    task: enc(r.task),
    timeline: enc(r.timeline),
    publicClues: r.publicClues.map(enc),
    hiddenClue: enc(r.hiddenClue),
  })),
  PUBLIC_CLUES: src.PUBLIC_CLUES.map((c) => ({
    round: c.round,
    title: enc(c.title),
    text: enc(c.text),
  })),
  TRUTH: {
    culprit: enc(src.TRUTH.culprit),
    mastermind: enc(src.TRUTH.mastermind),
    twist: enc(src.TRUTH.twist),
    timeline: enc(src.TRUTH.timeline),
  },
  BACKSTORY: src.BACKSTORY,
};

const header = `// 本文件由 tools/build-data.js 自动生成，请勿手改。
// 改剧情/角色/线索请编辑 tools/data.source.js，然后运行：node tools/build-data.js
// 敏感字段已做 base64 混淆（君子协议：请勿主动去解别人的秘密/真相）。
(function (global) {
  "use strict";
  function __d(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }
  global.__d = __d;
  global.DATA = ${JSON.stringify(out, null, 2)};
})(typeof window !== "undefined" ? window : globalThis);
`;

const target = path.join(__dirname, "..", "js", "data.js");
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, header, "utf8");
console.log("已生成 js/data.js");
