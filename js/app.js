// 玩家端逻辑：输激活码 → 解锁并渲染自己的角色页。
(function (global) {
  "use strict";
  var DATA = global.DATA;
  var d = global.__d;

  var EMOJI = {
    1: "🎅", 2: "🤶", 3: "🧝", 4: "🔍", 5: "🎀", 6: "🐣", 7: "🤖",
    8: "🦌", 9: "🦌", 10: "🛷", 11: "🏠", 12: "💻", 13: "💰", 14: "📋",
    15: "☎️", 16: "🍭", 17: "🎄", 18: "⛄", 19: "🍪", 20: "📦",
  };

  function $(sel) { return document.querySelector(sel); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function findRole(id) {
    for (var i = 0; i < DATA.ROLES.length; i++) {
      if (DATA.ROLES[i].id === id) return DATA.ROLES[i];
    }
    return null;
  }

  function renderLock() {
    var root = $("#app");
    root.innerHTML = "";

    var card = el("div", "card");
    card.appendChild(el("h2", "", "🎁 输入你的角色激活码"));
    card.appendChild(el("p", "muted", "激活码印在你拿到的那张角色卡上，不区分大小写。"));

    var input = el("input", "");
    input.type = "text";
    input.placeholder = "例如 X9K2";
    input.maxLength = 8;
    input.autocomplete = "off";
    card.appendChild(input);

    var btn = el("button", "btn", "解锁我的角色");
    btn.style.marginTop = "12px";
    card.appendChild(btn);

    var err = el("div", "err");
    err.style.display = "none";
    card.appendChild(err);

    function tryUnlock() {
      var code = (input.value || "").trim().toUpperCase();
      if (!code) { showErr("请输入激活码"); return; }
      var roleId = DATA.ACTIVATION[code];
      if (!roleId) { showErr("激活码不对，再核对一下卡片上的码试试。"); return; }
      Store.setRoleId(roleId);
      renderRole(roleId);
    }
    function showErr(msg) {
      err.textContent = msg;
      err.style.display = "block";
    }

    btn.addEventListener("click", tryUnlock);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") tryUnlock();
    });

    root.appendChild(card);
    input.focus();
  }

  function renderRole(roleId) {
    var role = findRole(roleId);
    if (!role) { Store.clear(); renderLock(); return; }

    var root = $("#app");
    root.innerHTML = "";

    var card = el("div", "card");

    // 头部
    var head = el("div", "role-head");
    head.appendChild(el("span", "emoji", EMOJI[role.id] || "🎄"));
    head.appendChild(el("div", "name", role.name));
    head.appendChild(el("div", "title", role.title));
    head.appendChild(el("div", "bio", role.publicBio));
    card.appendChild(head);

    // 身份说明
    card.appendChild(section("你的身份", role.publicBio, null));

    // 秘密
    card.appendChild(section("㊙️ 你的秘密（别让人知道）", d(role.secret), "secret"));

    // 个人任务
    card.appendChild(section("🎯 你的秘密任务", d(role.task), "secret"));

    // 时间线
    card.appendChild(section("🕐 你的行踪时间线", d(role.timeline), null));

    // 可公开线索
    var pub = el("div", "section clue");
    pub.appendChild(el("div", "label", "📎 可公开线索（可以主动分享）"));
    var pubBody = el("div", "body");
    var ul = el("ul");
    role.publicClues.forEach(function (c) {
      ul.appendChild(el("li", "", d(c)));
    });
    pubBody.appendChild(ul);
    pub.appendChild(pubBody);
    card.appendChild(pub);

    // 隐藏线索
    var hid = el("div", "section hidden");
    hid.appendChild(el("div", "label", "🔒 隐藏线索（被指认/必要时才透露）"));
    hid.appendChild(el("div", "body", d(role.hiddenClue)));
    card.appendChild(hid);

    root.appendChild(card);

    // 退出
    var foot = el("div", "foot");
    var exitBtn = el("button", "btn ghost sm", "退出 / 换码");
    exitBtn.addEventListener("click", function () {
      Store.clear();
      renderLock();
    });
    foot.appendChild(exitBtn);
    root.appendChild(foot);
  }

  function section(label, body, cls) {
    var s = el("div", "section" + (cls ? " " + cls : ""));
    s.appendChild(el("div", "label", label));
    s.appendChild(el("div", "body", body));
    return s;
  }

  function init() {
    var saved = Store.getRoleId();
    if (saved) renderRole(saved);
    else renderLock();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
