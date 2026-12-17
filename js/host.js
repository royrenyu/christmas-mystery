// 主持人控制台：发卡核对、阶段控制、公共线索解锁、投票、真相揭晓。
(function (global) {
  "use strict";
  var DATA = global.DATA;
  var d = global.__d;
  var KEY = "cm.host.v1";

  var state = loadState();

  function loadState() {
    try {
      var s = JSON.parse(global.localStorage.getItem(KEY));
      return s && typeof s === "object" ? s : { unlocked: [], act: 1 };
    } catch (e) {
      return { unlocked: [], act: 1 };
    }
  }
  function saveState() {
    try { global.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  var ACTS = [
    { n: 1, name: "入戏", time: "约 10 分钟", desc: "发角色卡 → 玩家输码看秘密 → 投屏案件简报" },
    { n: 2, name: "取证", time: "约 30 分钟", desc: "按 3 轮解锁公共线索，玩家自由交谈交换线索" },
    { n: 3, name: "投票揭晓", time: "约 20 分钟", desc: "每人投票 → 揭晓真相" },
  ];

  /* ===== 密码门 ===== */
  function renderLock() {
    var root = $("#console");
    root.innerHTML = "";
    var card = el("div", "card");
    card.appendChild(el("h2", "", "🔐 主持人登录"));
    card.appendChild(el("p", "muted", "输入主持人密码进入控制台。"));

    var input = el("input", "");
    input.type = "password";
    input.placeholder = "主持人密码";
    card.appendChild(input);

    var btn = el("button", "btn", "进入控制台");
    btn.style.marginTop = "12px";
    card.appendChild(btn);

    var err = el("div", "err");
    err.style.display = "none";
    card.appendChild(err);

    function tryEnter() {
      if (input.value === DATA.HOST_PASSWORD) {
        renderConsole();
      } else {
        err.textContent = "密码不对。";
        err.style.display = "block";
      }
    }
    btn.addEventListener("click", tryEnter);
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") tryEnter(); });

    root.appendChild(card);
    input.focus();
  }

  /* ===== 主控制台 ===== */
  function renderConsole() {
    var root = $("#console");
    root.innerHTML = "";

    // 顶栏
    var header = el("div", "header");
    header.appendChild(el("div", "h1", "🎛️ 主持人控制台"));
    header.appendChild(el("p", "", "北极圣诞集团 · 礼物失窃案"));
    root.appendChild(header);

    var bar = el("div", "card");
    var btns = el("div", "tabs");
    var tabs = [
      { key: "codes", label: "发卡核对" },
      { key: "flow", label: "流程与线索" },
      { key: "vote", label: "投票" },
      { key: "truth", label: "揭晓" },
    ];
    tabs.forEach(function (t) {
      var b = el("div", "tab", t.label);
      b.addEventListener("click", function () { switchTab(t.key); });
      btns.appendChild(b);
    });
    bar.appendChild(btns);

    var boardBtn = el("button", "btn gold sm", "🖥 投屏模式");
    boardBtn.style.marginRight = "8px";
    boardBtn.addEventListener("click", function () { enterBoard(); });
    var exitBtn = el("button", "btn ghost sm", "退出登录");
    exitBtn.addEventListener("click", function () {
      state = { unlocked: [], act: 1 };
      saveState();
      renderLock();
    });
    bar.appendChild(boardBtn);
    bar.appendChild(exitBtn);
    root.appendChild(bar);

    // 面板容器
    ["codes", "flow", "vote", "truth"].forEach(function (k) {
      root.appendChild(el("div", "panel", ""));
    });

    root.querySelectorAll(".panel")[0].className = "panel active";
    switchTab("codes");
  }

  function switchTab(key) {
    var root = $("#console");
    var panels = root.querySelectorAll(".panel");
    var tabs = root.querySelectorAll(".tab");
    var order = ["codes", "flow", "vote", "truth"];
    var idx = order.indexOf(key);

    tabs.forEach(function (t, i) { t.className = i === idx ? "tab active" : "tab"; });
    panels.forEach(function (p, i) { p.className = i === idx ? "panel active" : "panel"; });

    var target = panels[idx];
    if (key === "codes") renderCodes(target);
    else if (key === "flow") renderFlow(target);
    else if (key === "vote") renderVote(target);
    else if (key === "truth") renderTruth(target);
  }

  /* 发卡核对 */
  function renderCodes(panel) {
    panel.innerHTML = "";
    panel.appendChild(el("h2", "", "📇 角色卡 · 激活码对照表"));
    panel.appendChild(el("p", "muted", "随机发放角色卡；玩家输码后即可在手机看到对应角色。下表仅供主持人核对。"));

    var table = el("table", "codes");
    var thead = el("thead");
    var trh = el("tr");
    ["激活码", "角色", "职位"].forEach(function (h) { trh.appendChild(el("th", "", h)); });
    thead.appendChild(trh);
    table.appendChild(thead);

    var tbody = el("tbody");
    var map = {};
    Object.keys(DATA.ACTIVATION).forEach(function (code) {
      map[DATA.ACTIVATION[code]] = code;
    });
    DATA.ROLES.forEach(function (r) {
      var tr = el("tr");
      tr.appendChild(el("td", "code", map[r.id]));
      tr.appendChild(el("td", "", r.name));
      tr.appendChild(el("td", "", r.title));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    panel.appendChild(table);
  }

  /* 流程与线索 */
  function renderFlow(panel) {
    panel.innerHTML = "";
    panel.appendChild(el("h2", "", "⏱ 三幕流程"));

    ACTS.forEach(function (a) {
      var row = el("div", "act-row");
      row.appendChild(el("div", "num", String(a.n)));
      var info = el("div", "info");
      info.appendChild(el("b", "", a.name + " · " + a.time));
      info.appendChild(el("span", "", a.desc));
      row.appendChild(info);

      var btn = el("button", "btn sm" + (state.act === a.n ? " gold" : " ghost"), state.act === a.n ? "当前幕" : "切到此幕");
      btn.addEventListener("click", function () {
        state.act = a.n;
        saveState();
        renderFlow(panel);
        renderBoard();
      });
      row.appendChild(btn);
      panel.appendChild(row);
    });

    panel.appendChild(el("h2", "", "🔎 公共线索（点击解锁/收起）"));
    panel.appendChild(el("p", "muted", "按轮次逐条解锁投屏；第 3 轮最后再放。"));

    DATA.PUBLIC_CLUES.forEach(function (c, i) {
      var revealed = state.unlocked.indexOf(i) >= 0;
      var card = el("div", "clue-card" + (revealed ? " revealed" : " locked"));
      card.appendChild(el("span", "round-tag", "第 " + c.round + " 轮"));
      var title = el("div", "clue-title", revealed ? d(c.title) : "线索 " + (i + 1));
      card.appendChild(title);
      if (revealed) {
        card.appendChild(el("div", "clue-text", d(c.text)));
      } else {
        card.appendChild(el("div", "lock-hint", "🔒 已隐藏（点击解锁并投屏）"));
      }
      card.style.cursor = "pointer";
      card.addEventListener("click", function () {
        var pos = state.unlocked.indexOf(i);
        if (pos >= 0) state.unlocked.splice(pos, 1);
        else state.unlocked.push(i);
        saveState();
        renderFlow(panel);
        renderBoard();
      });
      panel.appendChild(card);
    });
  }

  /* 投票 */
  function renderVote(panel) {
    panel.innerHTML = "";
    panel.appendChild(el("h2", "", "🗳 投票环节"));
    var ol = el("ol");
    [
      "进入第三幕，宣布：现在每人指认「谁偷走了礼物袋」并写下一个名字。",
      "投票方式任选：手机私信主持人 / 传纸条 / 举手计数，由主持人汇总。",
      "主持人公布得票最高者，再回到「揭晓」页公布真相。",
    ].forEach(function (t) { ol.appendChild(el("li", "", t)); });
    panel.appendChild(ol);
  }

  /* 揭晓 */
  function renderTruth(panel) {
    panel.innerHTML = "";
    panel.appendChild(el("h2", "", "🎭 真相揭晓（最后再打开）"));

    function row(title, text) {
      var box = el("div", "truth-box");
      box.appendChild(el("h3", "", title));
      box.appendChild(el("p", "", text));
      panel.appendChild(box);
    }

    row("谁偷了礼物袋？", "真凶（藏袋人）：" + d(DATA.TRUTH.culprit));
    row("幕后黑手", "幕后反派：" + d(DATA.TRUTH.mastermind));
    row("反转彩蛋", d(DATA.TRUTH.twist));
    row("真相时间线", d(DATA.TRUTH.timeline));
  }

  /* ===== 投屏模式 ===== */
  function enterBoard() {
    document.body.classList.add("board-mode");
    $("#console").style.display = "none";
    $("#boardWrap").style.display = "block";
    renderBoard();
  }

  function renderBoard() {
    var board = $("#board");
    board.innerHTML = "";

    var act = ACTS[state.act - 1];
    board.appendChild(el("h1", "", "北极圣诞集团 · 礼物失窃案"));

    var sub = el("p", "sub");
    sub.textContent = "第 " + act.n + " 幕 · " + act.name + "（" + act.time + "）";
    board.appendChild(sub);

    var banner = el("div", "act-banner", "🎬 " + act.name + " · " + act.desc);
    board.appendChild(banner);

    // 开场背景故事（常驻，主持人开场念）
    var story = el("div", "story");
    story.appendChild(el("div", "story-title", "🎄 开场背景"));
    story.appendChild(el("div", "story-text", DATA.BACKSTORY));
    board.appendChild(story);

    // 案件简报常驻
    var brief = el("div", "clue-card");
    brief.appendChild(el("span", "round-tag", "案件简报"));
    brief.appendChild(el("div", "clue-text", d(DATA.PUBLIC_CLUES[0].text)));
    board.appendChild(brief);

    var revealed = state.unlocked.map(function (i) { return DATA.PUBLIC_CLUES[i]; });
    if (revealed.length) {
      var grid = el("div", "clue-grid");
      revealed.forEach(function (c) {
        var card = el("div", "clue-card");
        card.appendChild(el("span", "round-tag", "第 " + c.round + " 轮"));
        card.appendChild(el("div", "clue-title", d(c.title)));
        card.appendChild(el("div", "clue-text", d(c.text)));
        grid.appendChild(card);
      });
      board.appendChild(grid);
    } else {
      board.appendChild(el("p", "muted", "主持人解锁公共线索后，会显示在这里。"));
    }

    var exit = el("div", "foot");
    var btn = el("button", "btn ghost sm", "退出投屏");
    btn.addEventListener("click", function () {
      document.body.classList.remove("board-mode");
      $("#boardWrap").style.display = "none";
      $("#console").style.display = "block";
    });
    exit.appendChild(btn);
    board.appendChild(exit);
  }

  function init() {
    renderLock();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
