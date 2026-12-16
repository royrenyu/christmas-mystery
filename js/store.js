// localStorage 持久化：记住玩家已解锁的角色，避免重复输码。
(function (global) {
  "use strict";
  var KEY = "cm.v1";

  function get() {
    try {
      return JSON.parse(global.localStorage.getItem(KEY)) || {};
    } catch (e) {
      return {};
    }
  }

  function save(obj) {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(obj));
    } catch (e) {
      // 隐私模式或配额满时静默失败，不影响游戏
    }
  }

  global.Store = {
    getRoleId: function () {
      var s = get();
      return s.roleId || null;
    },
    setRoleId: function (id) {
      var s = get();
      s.roleId = id;
      save(s);
    },
    clear: function () {
      try {
        global.localStorage.removeItem(KEY);
      } catch (e) { /* ignore */ }
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
