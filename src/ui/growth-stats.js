/* 升级 / 升星 / 技能 / 魔符 四个界面左下角的 生命值 与 攻击力 显示
   数值与战斗内一致：成长曲线 × 星级倍率 × 魔符百分比加成 */
const GrowthStats = (function () {
  var IDS = {
    level: ['lvHp', 'lvAtk'],
    star:  ['stHp', 'stAtk'],
    skill: ['skHp', 'skAtk'],
    rune:  ['rnHp', 'rnAtk']
  };

  /* 大数字压缩：12.34 亿 / 5678 万 / 8532 */
  function fmt(n) {
    n = Math.round(Number(n) || 0);
    if (n >= 1e12) return (n / 1e12).toFixed(2) + ' 万亿';
    if (n >= 1e8) return (n / 1e8).toFixed(2) + ' 亿';
    if (n >= 1e4) return (n / 1e4).toFixed(1) + ' 万';
    return String(n);
  }

  /* 已装备魔符的生命 / 攻击百分比之和 */
  function runeBonus(name) {
    var hp = 0, atk = 0;
    try {
      if (typeof PlayerState === 'undefined' || !PlayerState.equippedOf) return { hp: 0, atk: 0 };
      var list = PlayerState.equippedOf(name) || [];
      for (var i = 0; i < list.length; i++) {
        var rec = list[i];
        if (!rec) continue;
        if (typeof RUNE !== 'undefined' && RUNE.hpBonus) {
          hp += RUNE.hpBonus(rec.t, rec.r) || 0;
          atk += RUNE.atkBonus(rec.t, rec.r) || 0;
        }
      }
    } catch (e) { /* 忽略，返回已累计的值 */ }
    return { hp: hp, atk: atk };
  }

  function statsOf(name) {
    if (typeof CHAR_BASE === 'undefined') return null;
    var base = CHAR_BASE[name];
    if (!base) return null;
    var lv = 1, stars = 0;
    if (typeof PlayerState !== 'undefined') {
      if (PlayerState.levelOf) lv = PlayerState.levelOf(name) || 1;
      if (PlayerState.entry) {
        var e = PlayerState.entry(name, lv);
        stars = (e && e.stars) || 0;
      }
    }
    if (typeof curveStats !== 'function') return null;
    var cs = curveStats(lv, base.hp100, base.atk100);
    var starK = (typeof STAR !== 'undefined' && STAR.mult) ? STAR.mult(stars) : 1;
    var rb = runeBonus(name);
    return {
      hp: Math.round(cs.hp * starK * (1 + rb.hp / 100)),
      atk: Math.round(cs.atk * starK * (1 + rb.atk / 100)),
      stars: stars,
      runeHp: rb.hp,
      runeAtk: rb.atk
    };
  }

  function show(screen, name) {
    var ids = IDS[screen];
    if (!ids) return;
    var st = name ? statsOf(name) : null;
    var hpEl = document.getElementById(ids[0]);
    var atkEl = document.getElementById(ids[1]);
    if (hpEl) hpEl.textContent = st ? fmt(st.hp) : '--';
    if (atkEl) atkEl.textContent = st ? fmt(st.atk) : '--';
  }

  return { show: show, fmt: fmt, statsOf: statsOf };
})();
