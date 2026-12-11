/* 奖杯系统：8 级（前 7 级有任务，王者为终点）
   每级 6 个任务：魔符 / 三技能等级 / 角色等级 / 角色星级 / 肉鸽击杀 / 地狱击杀
*/
const TROPHY = {
  TIERS: [
    { key: 'iron', name: '黑铁' },
    { key: 'bronze', name: '青铜' },
    { key: 'silver', name: '白银' },
    { key: 'gold', name: '黄金' },
    { key: 'platinum', name: '铂金' },
    { key: 'diamond', name: '钻石' },
    { key: 'star', name: '星耀' },
    { key: 'king', name: '王者' }
  ],

  /* 七级任务表（王者无任务） */
  TASKS: [
    [ { t: 'rune', rarity: 1, n: 3 }, { t: 'skill', n: 1, lv: 3 },
      { t: 'level', n: 1, lv: 30 }, { t: 'star', n: 1, lv: 2 },
      { t: 'rogue', n: 10 }, { t: 'hell', n: 10 } ],
    [ { t: 'rune', rarity: 1, n: 6 }, { t: 'skill', n: 1, lv: 4 },
      { t: 'level', n: 2, lv: 50 }, { t: 'star', n: 1, lv: 4 },
      { t: 'rogue', n: 20 }, { t: 'hell', n: 20 } ],
    [ { t: 'rune', rarity: 2, n: 3 }, { t: 'skill', n: 2, lv: 4 },
      { t: 'level', n: 3, lv: 70 }, { t: 'star', n: 2, lv: 4 },
      { t: 'rogue', n: 30 }, { t: 'hell', n: 30 } ],
    [ { t: 'rune', rarity: 2, n: 6 }, { t: 'skill', n: 2, lv: 5 },
      { t: 'level', n: 4, lv: 90 }, { t: 'star', n: 2, lv: 6 },
      { t: 'rogue', n: 40 }, { t: 'hell', n: 40 } ],
    [ { t: 'rune', rarity: 3, n: 3 }, { t: 'skill', n: 3, lv: 5 },
      { t: 'level', n: 6, lv: 110 }, { t: 'star', n: 3, lv: 8 },
      { t: 'rogue', n: 50 }, { t: 'hell', n: 50 } ],
    [ { t: 'rune', rarity: 3, n: 6 }, { t: 'skill', n: 3, lv: 6 },
      { t: 'level', n: 8, lv: 130 }, { t: 'star', n: 4, lv: 10 },
      { t: 'rogue', n: 60 }, { t: 'hell', n: 60 } ],
    [ { t: 'rune', rarity: 4, n: 3 }, { t: 'skill', n: 5, lv: 6 },
      { t: 'level', n: 10, lv: 150 }, { t: 'star', n: 6, lv: 12 },
      { t: 'rogue', n: 70 }, { t: 'hell', n: 70 } ]
  ],

  /* 等级 / 星级任务的角色数量上限：超过 3 的一律按 3 计 */
  COUNT_CAP: 3,

  RARITY_NAMES: ['普通', '优秀', '稀有', '史诗', '传奇'],

  /* 玩家拥有的、稀有度 >= rarity 的魔符数量 */
  runeCount: function (rarity) {
    try {
      var list = PlayerState.runeList() || [];
      var cnt = 0;
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (!r) continue;
        /* 存档结构：{ id, t: 魔符种类, r: 稀有度 0..4 } */
        var rk = (typeof r.r === 'number') ? r.r
               : (typeof r.rarity === 'number') ? r.rarity
               : TROPHY.rarityOf(r);
        if (rk >= rarity) cnt += 1;
      }
      return cnt;
    } catch (e) { return 0; }
  },

  rarityOf: function (r) {
    if (typeof r.rarity === 'string') {
      var i = TROPHY.RARITY_NAMES.indexOf(r.rarity);
      if (i >= 0) return i;
      var keys = ['normal', 'good', 'rare', 'epic', 'legend', 'legendary'];
      i = keys.indexOf(r.rarity);
      if (i >= 0) return Math.min(i, 4);
    }
    return 0;
  },

  /* 某项任务的当前进度 */
  progress: function (task) {
    var list = (typeof GUIDE_LIST === 'function') ? GUIDE_LIST() : [];
    var i;
    if (task.t === 'rune') return TROPHY.runeCount(task.rarity);
    if (task.t === 'rogue') return PlayerState.bestRogue ? PlayerState.bestRogue() : 0;
    if (task.t === 'hell') return PlayerState.bestHell ? PlayerState.bestHell() : 0;
    if (task.t === 'skill') {
      /* skillLevel(name, element)：第二个参数是元素名，不是序号 */
      var c = 0;
      for (i = 0; i < list.length; i++) {
        var els = list[i].elements || [];
        if (!els.length) continue;
        var ok = true;
        for (var s = 0; s < els.length; s++) {
          if (PlayerState.skillLevel(list[i].name, els[s]) < task.lv) { ok = false; break; }
        }
        if (ok) c += 1;
      }
      return c;
    }
    if (task.t === 'level') {
      var lc = 0;
      for (i = 0; i < list.length; i++) {
        if (PlayerState.levelOf(list[i].name) >= task.lv) lc += 1;
      }
      return lc;
    }
    if (task.t === 'star') {
      var sc = 0;
      for (i = 0; i < list.length; i++) {
        var e = PlayerState.entry(list[i].name);
        if (e && (e.stars || 0) >= task.lv) sc += 1;
      }
      return sc;
    }
    return 0;
  },

  target: function (task) {
    if (task.t === 'rune' || task.t === 'skill' || task.t === 'level' || task.t === 'star') return task.n;
    return task.n;
  },

  label: function (task) {
    if (task.t === 'rune') return '拥有 ' + task.n + ' 个' + TROPHY.RARITY_NAMES[task.rarity] + '魔符';
    if (task.t === 'skill') return '将 ' + task.n + ' 个角色的三个技能升到 ' + task.lv + ' 级';
    if (task.t === 'level') return '将 ' + task.n + ' 个角色等级升到 ' + task.lv + ' 级';
    if (task.t === 'star') return '将 ' + task.n + ' 个角色星级升到 ' + task.lv + ' 星';
    if (task.t === 'rogue') return '在肉鸽模式中达到 ' + task.n + ' 击杀';
    if (task.t === 'hell') return '在地狱模式中达到 ' + task.n + ' 击杀';
    return '';
  }
};

/* 等级 / 星级任务：角色数量多于 3 的统一改成 3 */
TROPHY.TASKS.forEach(function (row) {
  row.forEach(function (t) {
    if ((t.t === 'level' || t.t === 'star') && t.n > TROPHY.COUNT_CAP) {
      t.n = TROPHY.COUNT_CAP;
    }
  });
});
