// 用 GitHub API（走 api.github.com，绕开 github.com:443 的网络抖动）把本地 HEAD 推上去。
// 用法：node tools/push_api.js
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const REPO = "royrenyu/christmas-mystery";
const ROOT = path.join(__dirname, "..");

function api(args, input) {
  const r = execFileSync("gh", ["api", ...args], { cwd: ROOT, input, encoding: "utf8" });
  return r ? JSON.parse(r) : null;
}

async function main() {
  const localMsg = execFileSync("git", ["log", "-1", "--pretty=%B"], { cwd: ROOT, encoding: "utf8" }).trim();

  // 远端当前 main
  const ref = api(["repos/" + REPO + "/git/ref/heads/main"]);
  const baseCommit = ref.object.sha;
  const baseCommitObj = api(["repos/" + REPO + "/git/commits/" + baseCommit]);
  const baseTree = baseCommitObj.tree.sha;

  // 本地相对远端的改动文件
  const changed = execFileSync("git", ["diff", "--name-only", baseCommit, "HEAD"], { cwd: ROOT, encoding: "utf8" })
    .trim().split("\n").filter(Boolean);

  // 逐个文件建 blob
  const tree = [];
  for (const f of changed) {
    const content = fs.readFileSync(path.join(ROOT, f));
    const blob = api(
      ["repos/" + REPO + "/git/blobs", "--method", "POST", "--input", "-"],
      JSON.stringify({ content: content.toString("base64"), encoding: "base64" })
    );
    tree.push({ path: f.replace(/\\/g, "/"), mode: "100644", type: "blob", sha: blob.sha });
  }

  // 新 tree
  const newTree = api(
    ["repos/" + REPO + "/git/trees", "--method", "POST", "--input", "-"],
    JSON.stringify({ base_tree: baseTree, tree })
  );

  // 新 commit
  const commit = api(
    ["repos/" + REPO + "/git/commits", "--method", "POST", "--input", "-"],
    JSON.stringify({ message: localMsg, tree: newTree.sha, parents: [baseCommit] })
  );

  // 更新 main ref
  api(
    ["repos/" + REPO + "/git/refs/heads/main", "--method", "PATCH", "--input", "-"],
    JSON.stringify({ sha: commit.sha, force: false })
  );

  // 同步本地 remote-tracking ref，避免再次 fetch 走 github.com:443
  execFileSync("git", ["update-ref", "refs/remotes/origin/main", commit.sha], { cwd: ROOT });

  console.log("✅ 已通过 API 推送 " + changed.length + " 个文件，新提交 " + commit.sha.slice(0, 7));
}

main().catch((e) => {
  console.error("推送失败: " + (e.message || e));
  process.exit(1);
});
