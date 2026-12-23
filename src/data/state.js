/* =========================================================
 * 玩家状态（带存档 + 版本迁移）
 *
 * 存档结构（v2）：
 *   {
 *     v: 2,
 *     ts: 1732531200000,              // 最后保存时间，多端合并时用
 *     wallet: { gold, fruit },
 *     chars: {
 *       "酷斯龙": {
 *         level: 27, feed: 1,         // 等级 / 喂养档位 0-2
 *         stars: 0,                   // 升星
 *         runes: [],                  // 魔符（id 字符串数组）
 *         skills: {}                  // 技能等级 { "holy": 3 }
 *       }
 *     }
 *   }
 *
 * 三条规则，改存档前必须守住：
 *   1. **不要改 SaveStorage.KEY**（key 里的 v1 是历史命名，真版本看 data.v）
 *   2. **不要改角色名字** —— 存档按名字索引，改名 = 丢该角色进度
 *   3. 加字段时：SAVE_VERSION +1，并在 migrate() 里补一条补丁，
 *      同时给 hydrate 的默认值，缺字段的老档才能平滑升级
 * ========================================================= */
const PlayerState = (function () {
  var SAVE_VERSION = 9;
  var DEFAULT_GOLD = 1000000;    /* 初始金币 100 万（只对第一次玩的新档生效） */
  var DEFAULT_FRUIT = 100000;    /* 初始果实 10 万 */
  var DEFAULT_LEVEL = 10;        /* 所有角色初始等级 */
  var MAX_STARS = (typeof STAR !== 'undefined' && STAR.MAX) ? STAR.MAX : 16;   /* 升星上限以 stars.js 为准 */
  var MAX_RUNES = 6;

  var entries = {};              /* name -> { level, feed, stars, runes, skills } */
  var wallet = { gold: DEFAULT_GOLD, fruit: DEFAULT_FRUIT };
  var breedChances = 0;   /* 繁育机会 */
  var trophyTier = 0;     /* 奖杯等级 0..7 */
  var bestRogue = 0;      /* 肉鸽最高击杀 */
  var bestHell = 0;       /* 地狱最高击杀 */
  var flags = {};                /* 彩蛋解锁等开关 */
  var dirty = false;             /* 本次会话是否已经改过/存过数据 */
  var crystals = {};             /* 元素 id -> 水晶数量 */
  var runes = [];                /* 魔符库存 [{id, t, r}] */
  var nextRuneId = 1;            /* 递增 id，装备时要按 id 扣库存 */
  var equipped = {};             /* 角色名 -> [{t,r}|null, {t,r}|null] */
  var savedAt = 0;

  function clampLevel(v) {
    var n = Math.floor(Number(v) || 0);
    if (n < 1) n = 1;
    if (n > 170) n = 170;
    return n;
  }

  function clampFeed(v) {
    var n = Math.floor(Number(v) || 0);
    return n < 0 ? 0 : (n > 2 ? 2 : n);
  }

  function clampStars(v) {
    var n = Math.floor(Number(v) || 0);
    return n < 0 ? 0 : (n > MAX_STARS ? MAX_STARS : n);
  }

  function clampRunes(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (x) { return typeof x === 'string' && x; }).slice(0, MAX_RUNES);
  }

  function clampSkills(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach(function (k) {
      var v = Math.floor(Number(obj[k]) || 0);
      if (v > 0) out[k] = v > 99 ? 99 : v;
    });
    return out;
  }

  /* 一条角色记录的标准形状（新档 / 老档补字段都用它） */
  function blankChar(baseLevel) {
    return {
      level: clampLevel(baseLevel == null ? DEFAULT_LEVEL : baseLevel),
      feed: 0,
      stars: 0,
      runes: [],
      skills: {}
    };
  }

  /* 把任意来源的记录规整成标准形状（缺字段给默认值，坏数据被夹紧） */
  function normalizeChar(src, baseLevel) {
    var rec = blankChar(baseLevel);
    if (!src || typeof src !== 'object') return rec;
    rec.level = clampLevel(src.level == null ? rec.level : src.level);
    rec.feed = clampFeed(src.feed);
    rec.stars = clampStars(src.stars);
    rec.runes = clampRunes(src.runes);
    rec.skills = clampSkills(src.skills);
    return rec;
  }

  /* 取（必要时创建）某个角色的状态，返回的是活对象，可直接改 */
  function entry(name, baseLevel) {
    if (!name) return blankChar(baseLevel);
    var e = entries[name];
    if (!e) {
      e = blankChar(baseLevel);
      entries[name] = e;
    }
    return e;
  }

  /* ---------- 水晶（升星材料，按元素分） ---------- */
  /* ---------- 解锁标记（彩蛋角色等） ---------- */
  function isUnlocked(key) { return !!flags[key]; }
  function setUnlocked(key, on) {
    if (!key) return false;
    flags[key] = !!on;
    return flags[key];
  }

  /* ---------- 技能等级（element -> 0..6） ---------- */
  function skillLevel(name, element) {
    var e = name ? entries[name] : null;
    if (!e || !e.skills) return 0;
    var v = Math.floor(Number(e.skills[element]) || 0);
    return v > 0 ? v : 0;
  }

  function setSkillLevel(name, element, level) {
    if (!name || !element) return 0;
    var e = entry(name);
    var v = Math.floor(Number(level) || 0);
    if (v < 0) v = 0;
    if (v > 6) v = 6;
    e.skills[element] = v;
    return v;
  }

  function crystalOf(element) {
    if (!element) return 0;
    return crystals[element] || 0;
  }

  function addCrystal(element, n) {
    if (!element || !n) return 0;
    crystals[element] = Math.max(0, (crystals[element] || 0) + Math.floor(n));
    return crystals[element];
  }

  function spendCrystal(element, n) {
    if (!element || !n) return false;
    var have = crystals[element] || 0;
    if (have < n) return false;
    crystals[element] = have - n;
    return true;
  }

  function crystalMap() {
    var out = {};
    Object.keys(crystals).forEach(function (k) { out[k] = crystals[k]; });
    return out;
  }

  /* ---------- 魔符 ---------- */
  function runeList() { return runes; }

  function addRune(t, r) {
    var rec = {
      id: nextRuneId++,
      t: Math.max(0, Math.floor(t || 0)),
      r: Math.max(0, Math.min(4, Math.floor(r || 0)))
    };
    runes.push(rec);
    return rec;
  }

  function runeById(id) {
    for (var i = 0; i < runes.length; i++) if (runes[i].id === id) return runes[i];
    return null;
  }

  function removeRune(rec) {
    var i = runes.indexOf(rec);
    if (i >= 0) runes.splice(i, 1);
  }

  /* 五个同种同级的合成一个高一级；返回合成后的 {t, r} 或 null */
  function combineRune(t, r) {
    var need = (typeof RUNE !== 'undefined') ? RUNE.COMBINE_NEED : 5;
    if (r >= 4) return null;
    var same = runes.filter(function (x) { return x.t === t && x.r === r; });
    if (same.length < need) return null;
    for (var i = 0; i < need; i++) removeRune(same[i]);
    return addRune(t, r + 1);
  }

  function equippedOf(name) {
    var e = equipped[name];
    if (!e) { e = [null, null]; equipped[name] = e; }
    return e;
  }

  /* 装备：把库存里的这个魔符移到角色身上；两个位都满返回 'full' */
  function equipRune(name, rec) {
    if (!name || !rec) return 'no';
    var e = equippedOf(name);
    var slot = e[0] ? (e[1] ? -1 : 1) : 0;
    if (slot < 0) return 'full';
    var idx = runes.indexOf(rec);
    if (idx < 0) return 'no';
    runes.splice(idx, 1);
    e[slot] = rec;
    return 'ok';
  }

  /* 卸下：把魔符还回库存 */
  function unequipRune(name, slot) {
    var e = equippedOf(name);
    var i = Math.floor(slot);
    if (i < 0 || i > 1 || !e[i]) return null;
    var rec = e[i];
    e[i] = null;
    runes.push(rec);
    return rec;
  }

  function levelOf(name, fallback) {
    var e = entries[name];
    return e ? e.level : clampLevel(fallback == null ? DEFAULT_LEVEL : fallback);
  }

  /* ---------- 存档 ---------- */
  function snapshot() {
    var chars = {};
    Object.keys(entries).forEach(function (k) {
      var e = entries[k];
      chars[k] = {
        level: e.level,
        feed: e.feed,
        stars: e.stars,
        runes: e.runes.slice(),
        skills: Object.assign({}, e.skills)
      };
    });
    return {
      v: SAVE_VERSION,
      ts: Date.now(),
      chars: chars,
      crystals: crystalMap(),
      flags: Object.assign({}, flags),
      breed: breedChances,
      trophy: trophyTier,
      bestRogue: bestRogue,
      bestHell: bestHell,
      runes: runes.map(function (x) { return { id: x.id, t: x.t, r: x.r }; }),
      nextRuneId: nextRuneId,
      equipped: (function () {
        var out = {};
        Object.keys(equipped).forEach(function (k) {
          out[k] = equipped[k].map(function (x) { return x ? { id: x.id, t: x.t, r: x.r } : null; });
        });
        return out;
      })(),
      wallet: { gold: wallet.gold, fruit: wallet.fruit }
    };
  }

  /* 老档升级：每个版本加一段，逐级往后推 */
  function migrate(data) {
    if (!data || typeof data !== 'object') return null;
    var v = Math.floor(Number(data.v) || 1);

    if (v < 2) {
      /* v1 -> v2：补上升星 / 魔符 / 技能三个字段 */
      data.chars = data.chars || {};
      Object.keys(data.chars).forEach(function (k) {
        var c = data.chars[k] || {};
        if (c.stars == null) c.stars = 0;
        if (!Array.isArray(c.runes)) c.runes = [];
        if (!c.skills || typeof c.skills !== 'object') c.skills = {};
        data.chars[k] = c;
      });
      v = 2;
    }

    if (v < 3) {
      /* v2 -> v3：加水晶（升星材料） */
      if (!data.crystals || typeof data.crystals !== 'object') data.crystals = {};
      v = 3;
    }

    if (v < 4) {
      /* v3 -> v4：技能等级系统上线，老档所有角色的技能一律归 0 */
      data.chars = data.chars || {};
      Object.keys(data.chars).forEach(function (k) {
        data.chars[k] = data.chars[k] || {};
        data.chars[k].skills = {};
      });
      v = 4;
    }

    if (v < 9) {
      if (typeof data.trophy !== 'number') data.trophy = 0;
      if (typeof data.bestRogue !== 'number') data.bestRogue = 0;
      if (typeof data.bestHell !== 'number') data.bestHell = 0;
      v = 9;
    }
    if (v < 8) {
      if (typeof data.breed !== 'number') data.breed = 0;
      v = 8;
    }
    if (v < 7) {
      if (!data.flags || typeof data.flags !== 'object') data.flags = {};
      v = 7;
    }
    if (v < 5) {
      /* v4 -> v5：加魔符库存与装备位 */
      if (!Array.isArray(data.runes)) data.runes = [];
      if (!data.equipped || typeof data.equipped !== 'object') data.equipped = {};
      v = 5;
    }

    if (v < 6) {
      /* v5 -> v6：魔符改为「装备即从库存扣掉」，需要唯一 id */
      data.runes = Array.isArray(data.runes) ? data.runes : [];
      var nid = Number(data.nextRuneId) || 1;
      data.runes.forEach(function (x) {
        if (x && !x.id) x.id = nid++;
      });
      data.equipped = data.equipped && typeof data.equipped === 'object' ? data.equipped : {};
      Object.keys(data.equipped).forEach(function (k) {
        var arr = data.equipped[k];
        if (!Array.isArray(arr)) { data.equipped[k] = [null, null]; return; }
        data.equipped[k] = [0, 1].map(function (i) {
          var x = arr[i];
          if (!x || typeof x.t !== 'number') return null;
          if (!x.id) x.id = nid++;
          return { id: x.id, t: Math.floor(x.t), r: Math.floor(x.r || 0) };
        });
      });
      data.nextRuneId = nid;
      v = 6;
    }

    /* 留给下个版本：
     * if (v < 7) { ...; v = 7; }
     */

    data.v = v;
    return data;
  }

  function hydrate(raw) {
    var data = migrate(raw);
    if (!data) return false;
    var changed = false;

    if (data.chars && typeof data.chars === 'object') {
      Object.keys(data.chars).forEach(function (k) {
        entries[k] = normalizeChar(data.chars[k]);
        if (k === '城市守护龙') {
          const levels = entries[k].skills;
          if (levels.dark && !levels.legend) levels.legend = levels.dark;
        }
        changed = true;
      });
    }
    if (data.wallet && typeof data.wallet === 'object') {
      if (typeof data.wallet.gold === 'number' && isFinite(data.wallet.gold)) {
        wallet.gold = Math.max(0, Math.round(data.wallet.gold));
        changed = true;
      }
      if (typeof data.wallet.fruit === 'number' && isFinite(data.wallet.fruit)) {
        wallet.fruit = Math.max(0, Math.round(data.wallet.fruit));
        changed = true;
      }
    }
    if (data.crystals && typeof data.crystals === 'object') {
      Object.keys(data.crystals).forEach(function (k) {
        var n = Math.floor(Number(data.crystals[k]) || 0);
        crystals[k] = n > 0 ? n : 0;
        changed = true;
      });
    }
    if (Array.isArray(data.runes)) {
      runes = data.runes
        .filter(function (x) { return x && typeof x.t === 'number'; })
        .map(function (x) {
          return {
            id: Math.floor(Number(x.id) || 0) || nextRuneId++,
            t: Math.max(0, Math.floor(x.t)),
            r: Math.max(0, Math.min(4, Math.floor(x.r || 0)))
          };
        });
      runes.forEach(function (x) { if (x.id >= nextRuneId) nextRuneId = x.id + 1; });
      changed = true;
    }
    if (typeof data.trophy === 'number') { trophyTier = data.trophy; changed = true; }
    if (typeof data.bestRogue === 'number') { bestRogue = data.bestRogue; changed = true; }
    if (typeof data.bestHell === 'number') { bestHell = data.bestHell; changed = true; }
    if (typeof data.breed === 'number' && data.breed > 0) {
      breedChances = data.breed;
      changed = true;
    }
    if (data.flags && typeof data.flags === 'object') {
      Object.keys(data.flags).forEach(function (k) { if (data.flags[k]) flags[k] = true; });
      changed = true;
    }
    if (typeof data.nextRuneId === 'number' && data.nextRuneId > nextRuneId) {
      nextRuneId = Math.floor(data.nextRuneId);
    }
    if (data.equipped && typeof data.equipped === 'object') {
      Object.keys(data.equipped).forEach(function (k) {
        var arr = data.equipped[k];
        if (!Array.isArray(arr)) return;
        equipped[k] = [0, 1].map(function (i) {
          var x = arr[i];
          if (!x || typeof x.t !== 'number') return null;
          return {
            id: Math.floor(Number(x.id) || 0) || nextRuneId++,
            t: Math.max(0, Math.floor(x.t)),
            r: Math.max(0, Math.min(4, Math.floor(x.r || 0)))
          };
        });
      });
      changed = true;
    }
    if (typeof data.ts === 'number') savedAt = data.ts;
    return changed;
  }

  function save() {
    if (typeof SaveStorage === 'undefined') return false;
    dirty = true;                /* 改过数据后，本次会话不再接受远端覆盖 */
    savedAt = Date.now();
    return SaveStorage.write(snapshot());
  }

  /* 启动时调用：先读本地，再异步尝试小工具 Storage */
  function load() {
    if (typeof SaveStorage === 'undefined') return Promise.resolve(false);
    var local = SaveStorage.read();
    if (local) hydrate(local);

    return SaveStorage.pull().then(function (remote) {
      if (!remote) return false;

      /* 闸门一：本次会话已经改过数据，说明内存比远端新，绝不能被覆盖 */
      if (dirty) return false;

      /* 闸门二：远端必须比本地更新才采用（ts 由 snapshot/save 维护） */
      var remoteTs = Number(remote.ts) || 0;
      if (savedAt && remoteTs <= savedAt) return false;
      if (!remoteTs && local) return false;   /* 远端没时间戳且本地有档 → 保守起见不用 */

      hydrate(remote);
      return true;
    });
  }

  function reset(keepWallet) {
    entries = {};
    crystals = {};
    runes = [];
    equipped = {};
    flags = {};
    breedChances = 0;
    trophyTier = 0;
    bestRogue = 0;
    bestHell = 0;
    nextRuneId = 1;
    if (!keepWallet) {
      wallet.gold = DEFAULT_GOLD;
      wallet.fruit = DEFAULT_FRUIT;
    }
    save();
  }

  return {
    entry: entry,
    levelOf: levelOf,
    crystalOf: crystalOf,
    runeList: runeList,
    addRune: addRune,
    runeById: runeById,
    isUnlocked: isUnlocked,
    setUnlocked: setUnlocked,
    addBreedChance: function (n) { breedChances = Math.max(0, breedChances + (n || 0)); return breedChances; },
    breedChance: function () { return breedChances; },
    trophyTier: function () { return trophyTier; },
    setTrophyTier: function (n) { trophyTier = Math.max(0, n || 0); },
    bestRogue: function () { return bestRogue; },
    bestHell: function () { return bestHell; },
    recordKills: function (mode, kills) {
      if (mode === 'rogue' && kills > bestRogue) bestRogue = kills;
      if (mode === 'hell' && kills > bestHell) bestHell = kills;
    },
    useBreedChance: function () {
      if (breedChances <= 0) return false;
      breedChances -= 1;
      return true;
    },
    removeRune: removeRune,
    combineRune: combineRune,
    equippedOf: equippedOf,
    equipRune: equipRune,
    unequipRune: unequipRune,
    skillLevel: skillLevel,
    setSkillLevel: setSkillLevel,
    addCrystal: addCrystal,
    spendCrystal: spendCrystal,
    crystalMap: crystalMap,
    crystals: crystals,
    snapshot: snapshot,
    hydrate: hydrate,
    migrate: migrate,
    save: save,
    load: load,
    reset: reset,
    wallet: wallet,
    savedAt: function () { return savedAt; },
    DEFAULT_LEVEL: DEFAULT_LEVEL,
    DEFAULT_GOLD: DEFAULT_GOLD,
    DEFAULT_FRUIT: DEFAULT_FRUIT,
    MAX_STARS: MAX_STARS,
    MAX_RUNES: MAX_RUNES,
    SAVE_VERSION: SAVE_VERSION
  };
})();
