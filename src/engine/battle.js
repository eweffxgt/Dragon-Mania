/* =========================================================
 * 战斗引擎
 *
 * 出招顺序固定：我1 → 敌1 → 我2 → 敌2 → 我3 → 敌3，循环，阵亡的角色跳过。
 *
 * 伤害 = 施法者攻击力(DAS) × 技能倍率 × 元素倍率 × 各种增减 × 暴击
 *   - 不再计算防御，技能自身也没有「威力」数值
 *   - 元素倍率：技能元素 打 目标主元素，有力 ×1.5 / 无力 ×0.5 / 其它 ×1
 * ========================================================= */
/* 战斗节奏常量：最长回合数与白热化递增 */
var MAX_ROUND = 80;        /* 回合上限 */
var ESCALATE = 0.08;       /* 白热化后每回合伤害递增 */
var ESCALATE_FROM = 10;    /* 从第几回合开始白热化 */
var CLEAR_KILLS = { classic: 120, hell: 120 };   /* 经典/地狱的通关击杀数 */
const Battle = (function () {
  'use strict';

  const ORDER = ['p0', 'e0', 'p1', 'e1', 'p2', 'e2'];

  /* ---------- 可播种随机数（?seed= 用，保证同种子同一场战斗） ---------- */
  let rngState = 0;
  let rngOn = false;
  function rnd() {
    if (!rngOn) return Math.random();
    rngState = (rngState + 0x6D2B79F5) | 0;
    var t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function setSeed(seed) {
    var n = Number(seed);
    if (!isFinite(n) || n === 0) { rngOn = false; return; }
    rngState = n >>> 0 || 1;
    rngOn = true;
  }

  /* 平衡开关：默认 1 = 完全按「数值对照表.txt」结算。
   * 敌方阵容的输出牌比我们多，AI 对 AI 我方胜率偏低；
   * 想让对局更好打，把 enemyOutgoing 调小（例如 0.8），不影响任何数值表。 */
  const BALANCE = { enemyOutgoing: 1 };

  /* 对手龙（敌方）的通用规则：
   *   startFullHp           每局开局固定 100% 生命，不继承上一局
   *   missChance            打出的攻击有 20% 概率落空（不造成伤害、不附加效果）
   *   skipDefensiveChance   60% 概率不选择防御类技能（护盾 / 治疗 / 免疫 / 净化 / 生命上限） */
  const ENEMY_RULES = {
    startFullHp: true,
    missChance: 0.2,
    skipDefensiveChance: 0.6,
  };

  /* 判断一个技能是不是「防御类」：护盾 / 治疗 / 免疫 / 净化 / 生命上限 */
  function isDefensive(sk) {
    var ops = flattenOps(sk.ops);
    return ops.some(function (o) {
      return o.op === 'heal' || o.op === 'dispel' ||
        o.id === 'shield' || o.id === 'guard' || o.id === 'regen' || o.id === 'immune' || o.id === 'maxhp_up';
    });
  }

  let TS = 1;                                   // 时间缩放（模拟器里设为 0）
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * TS));
  const rand = (a, b) => a + rnd() * (b - a);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  let S = null;
  let token = 0;
  let resolver = null;
  let autoPlay = false;

  /* ================= 基础工具 ================= */
  function nameHtml(c) {
    return '<b style="color:' + ELEMENTS[c.element].color + '">' + c.name + '</b>';
  }
  function sideTag(c) {
    return c.side === 'ally'
      ? '<span class="tg tg-ally">我方</span>'
      : '<span class="tg tg-enemy">敌方</span>';
  }
  function aliveOf(st, side) {
    return st.chars.filter((c) => c.side === side && c.alive);
  }
  function other(side) {
    return side === 'ally' ? 'enemy' : 'ally';
  }
  function statusOf(c, id) {
    return c.statuses.find((s) => s.id === id);
  }
  function removeStatus(c, id) {
    c.statuses = c.statuses.filter((s) => s.id !== id);
  }

  /* ================= 状态 ================= */
  // Keep the original caster even if a new opponent takes the same slot.
  const origin = new WeakMap();
  function applyStatus(char, def) {
    if (!char.alive) return null;

    /* 反伤光环的间接减伤：技能表里写的是系数（0.30 = 攻击力 30%），这里换算成绝对值 */
    if (def.id === 'retaliate' && def.indirect > 0 && def.indirect < 1) {
      const cs0 = (S && S.byUid && def.casterUid) ? S.byUid[def.casterUid] : null;
      const atkRef = cs0 ? (cs0.atk || 0) : 0;
      def = Object.assign({}, def, { indirect: Math.round(atkRef * def.indirect) });
    }

    /* 魔符：按施法者 / 承受者调整效果强度 */
    if (typeof RuneFx !== 'undefined' && (def.value || 0) > 0) {
      const meta0 = STATUSES[def.id];
      const positive = meta0 && meta0.kind === 'buff';
      const caster0 = (S && S.byUid && def.casterUid) ? S.byUid[def.casterUid] : null;
      let v = def.value;
      if (positive) {
        if (caster0) v *= RuneFx.positiveOut(caster0);
        v *= RuneFx.positiveIn(char);
      } else {
        if (caster0) v *= RuneFx.negativeOut(caster0);
        v *= RuneFx.negativeIn(char);
      }
      def = Object.assign({}, def, { value: Math.round(v * 10) / 10 });
    }
    const meta = STATUSES[def.id];
    if (meta && meta.kind === 'debuff' && statusOf(char, 'immune')) {
      UI.log('　' + nameHtml(char) + ' 处于【负面免疫】，抵抗了【' + meta.name + '】', 'log-status');
      return null;
    }
    let s = statusOf(char, def.id);
    if (def.id === 'fragment') {
      const layers = char.statuses.filter(x => x.id === 'fragment');
      if (layers.length >= 2) {
        const oldest = layers[0].turns <= layers[1].turns ? layers[0] : layers[1];
        char.statuses.splice(char.statuses.indexOf(oldest), 1);
      }
      s = null;
    }
    const isNew = !s;
    if (s) {
      /* 控制类（封印 / 麻痹）不刷新持续时间，避免被无限控住 */
      if (def.id === 'seal' || def.id === 'paralyze' || def.id === 'stun') return null;
      s.turns = Math.max(s.turns, def.turns);
      /* 谁最后施加的，倒计时就跟谁走 */
      if (def.casterUid) s.casterUid = def.casterUid;
      if (def.id === 'guard' || def.id === 'retaliate') {
        /* 减伤 / 反伤光环：额度不叠加，取更高的一档 */
        s.value = Math.max(s.value || 0, def.value || 0);
        s.indirect = Math.max(s.indirect || 0, def.indirect || 0);
      } else if ((def.value || 0) > 0) {
        s.value = def.id === 'shield' ? s.value + def.value : Math.max(s.value, def.value);
      }
    } else {
      s = {
        id: def.id,
        turns: def.turns,
        value: def.value || 0,
        indirect: def.indirect || 0,
        casterUid: def.casterUid || '',
        element: def.element || '',
      };
      char.statuses.push(s);
    }
    if (['deathMark', 'bloodlust', 'fragment'].includes(def.id)) {
      s.value = def.value;
      s.indirect = def.indirect || 0;
      s.stunChance = def.stunChance || 0;
      s.amplify = !!def.amplify;
      origin.set(s, S.byUid[def.casterUid]);
    }
    /* 生命上限只在【首次获得】时加上去；刷新只延长时间，不再叠倍 */
    if (def.id === 'maxhp_up' && isNew) {
      const add = Math.round(char.maxHp * ((def.value || 0) / 100));
      s.hpAdd = (s.hpAdd || 0) + add;
      char.maxHp += add;
      char.hp += add;
    }

    /* 魔符「魔镜」：把落在自己身上的负面效果复制给施放者 */
    if (typeof RuneFx !== 'undefined' && !def.noMirror) {
      const meta2 = STATUSES[def.id];
      if (meta2 && meta2.kind === 'debuff' && def.casterUid && def.casterUid !== char.uid) {
        const mv = RuneFx.val(char, 'mirror');
        const caster2 = (S && S.byUid) ? S.byUid[def.casterUid] : null;
        if (mv > 0 && caster2 && caster2.alive && rnd() * 100 < mv) {
          UI.log('　' + nameHtml(char) + ' 的【魔镜】把' + meta2.name + '反射给了 ' + nameHtml(caster2), 'log-status');
          applyStatus(caster2, {
            id: def.id, turns: def.turns, value: def.value, indirect: def.indirect, amplify: def.amplify,
            casterUid: char.uid, element: def.element, noMirror: true,
          });
        }
      }
    }
    return s;
  }

  /* 重算血量上限：基础曲线 × 星级 × 魔符 + 所有 maxhp_up 的加成
     避免「先扣上限、后又重算」导致上限被扣成个位数 */
  function recalcMaxHp(char) {
    if (!char) return;
    const b = (typeof CHAR_BASE !== 'undefined') ? CHAR_BASE[char.name] : null;
    if (!b) return;
    const base = (char.form === 'yin' && b.yin) ? b.yin : b;
    const cs = (typeof curveStats === 'function') ? curveStats(char.level, base.hp100, base.atk100) : null;
    if (!cs) return;
    const starK = (typeof starMult === 'function') ? starMult(char.stars || 0) : 1;
    /* 魔符加成 = 局外魔符百分比 × 肉鸽里吃到的魔符卡累积倍率 */
    const hpK = (1 + (((char.runeFx && char.runeFx.hpPct) || 0) / 100)) * (char.runeMulHp || 1);
    let maxHp = Math.round(cs.hp * starK * hpK);
    (char.statuses || []).forEach(function (st) { if (st && st.hpAdd) maxHp += st.hpAdd; });
    char.maxHp = Math.max(1, maxHp);
    if (char.hp > char.maxHp) char.hp = char.maxHp;
  }

  /* 状态倒计时。
   * filter 为空 = 全部状态 -1；传函数 = 只结算匹配的状态。
   * 到期时要把 maxhp_up 加的上限扣回去。 */
  function tickStatuses(char, filter) {
    const removed = [];
    char.statuses.forEach((s) => {
      if (s.id === 'stun' || (filter && !filter(s))) return;
      s.turns -= 1;
      if (s.turns <= 0) removed.push(s);
    });
    char.statuses = char.statuses.filter((s) => s.turns > 0);
    let needRecalc = false;
    removed.forEach((s) => {
      if (s.id === 'maxhp_up' && s.hpAdd) needRecalc = true;
    });
    /* 到期后按「基础值 + 剩余 hpAdd」重算，避免叠加时被重复扣减 */
    if (needRecalc) recalcMaxHp(char);
    return removed.length;
  }

  /* 施法者回合开始：把它施加的所有状态推进一回合
   * 这样「2 回合」= 施法者从这次行动到下次行动，和站位无关 */
  function tickCasterStatuses(st, caster) {
    if (!caster) return;
    let n = 0;
    st.chars.forEach((c) => {
      if (!c.alive) return;
      n += tickStatuses(c, (s) => s.casterUid === caster.uid);
    });
    if (n) UI.refresh(st);
  }

  /* 兜底：施法者已阵亡 / 找不到时，这类状态改在回合边界统一 -1 */
  function tickOrphanStatuses(st) {
    let n = 0;
    st.chars.forEach((c) => {
      if (!c.alive) return;
      n += tickStatuses(c, (s) => {
        const o = s.casterUid ? st.byUid[s.casterUid] : null;
        return !o || !o.alive;
      });
    });
    if (n) UI.refresh(st);
  }

  function mods(c) {
    const m = { atkPct: 0, critAdd: 0, takenPct: 0, dealtPct: 0 };
    c.statuses.forEach((s) => {
      switch (s.id) {
        case 'atk_up': m.atkPct += s.value; break;
        case 'atk_down': m.atkPct -= s.value; break;
        case 'crit_up': m.critAdd += s.value; break;
        case 'vuln': m.takenPct += s.value; break;
        case 'def_down': m.takenPct += s.value; break;
        case 'weaken': m.dealtPct -= s.value; break;
        case 'burn': m.dealtPct -= 15; break;
        default: break;
      }
    });
    return m;
  }

  /* ================= 伤害计算 ================= */
  function calcDamage(user, target, element, k) {
    const um = mods(user);
    const tm = mods(target);
    const atk = user.atk * (1 + um.atkPct / 100);

    let dmg = atk * (k == null ? 1 : k);
    if (user.side === 'enemy') dmg *= BALANCE.enemyOutgoing;
    dmg *= (1 + um.dealtPct / 100) * (1 + tm.takenPct / 100);

    /* 元素克制：技能元素 vs 目标主元素 → ×1.5 / ×1 / ×0.5 */
    let mult = elementMatchup(element, target.element);
    /* 昭晦龙·阴形态：己方全体伤害至少按克制算 */
    if (mult < 1.5 && sideHasYin(user.side)) mult = 1.5;
    dmg *= mult;

    /* 魔符：狂战 / 纯净 / 蛮勇 的直接伤害加成 */
    if (typeof RuneFx !== 'undefined') dmg *= 1 + RuneFx.directBonus(user);

    const crit = rnd() * 100 < (user.crit + um.critAdd);
    if (crit) dmg *= 1.6;

    /* 魔符「残酷」：50% 概率额外暴击加伤 */
    if (typeof RuneFx !== 'undefined') {
      const cruel = RuneFx.val(user, 'cruel');
      if (cruel > 0 && rnd() < 0.5) dmg *= 1 + cruel / 100;
    }
    dmg *= rand(0.94, 1.06);

    /* 第 10 回合起「白热化」：伤害逐回合放大，避免互相治疗拖成僵局 */
    if (S && S.round > ESCALATE_FROM) dmg *= 1 + (S.round - ESCALATE_FROM) * ESCALATE;

    return { dmg: Math.max(1, Math.round(dmg)), crit, mult };
  }

  /* 某一方是否有存活的阴形态昭晦龙（决定该方伤害下限） */
  function sideHasYin(side) {
    if (!S || !S.chars) return false;
    for (var i = 0; i < S.chars.length; i++) {
      var c = S.chars[i];
      if (c.alive && c.side === side && c.form === 'yin') return true;
    }
    return false;
  }

  /* ================= 结算动作 ================= */
  async function damage(st, target, amount, opts) {
  /* 同阵营不结算伤害：辅助卡指向队友时只附加效果，不再打那一下 */
  if (!opts || !opts.allowFriendly) {
    const src = opts && opts.source;
    if (src && target && src.side === target.side && src.uid !== target.uid) {
      return 0;
    }
  }
    opts = opts || {};
    const direct = !opts.dot && !opts.reflect && opts.source && opts.source !== target;
    const mark = direct && statusOf(target, 'deathMark');
    const exposed = direct && statusOf(target, 'bloodlust');
    if (direct) {
      const rage = statusOf(opts.source, 'bloodlust');
      amount += (rage ? rage.value : 0) + (mark ? mark.value : 0) + (exposed ? exposed.indirect : 0);
    }
    let dmg = Math.max(1, Math.round(amount));
    let absorbed = 0;
    let guarded = 0;

    /* 石之守护：每次伤害按 direct / indirect 分别封顶，额度本身不消耗 */
    const gd = statusOf(target, 'guard');
    if (gd && dmg > 0 && !opts.noGuard) {
      const cap = opts.dot ? (gd.indirect || 0) : (gd.value || 0);
      guarded = Math.min(cap, dmg);
      dmg -= guarded;
    }

    /* 复仇反击光环：对间接伤害（中毒/灼烧）按 40% 攻击封顶减免，同样不消耗 */
    let rtCut = 0;
    const rtS = statusOf(target, 'retaliate');
    if (rtS && opts.dot && dmg > 0 && (rtS.indirect || 0) > 0) {
      rtCut = Math.min(rtS.indirect, dmg);
      dmg -= rtCut;
    }

    /* 魔符「闪避」：直接伤害有概率只吃 10% */
    let dodged = false;
    if (!opts.dot && dmg > 0 && typeof RuneFx !== 'undefined') {
      const dv = RuneFx.val(target, 'dodge');
      if (dv > 0 && rnd() * 100 < dv) {
        dodged = true;
        dmg = Math.max(1, Math.round(dmg * 0.1));
      }
    }

    /* 魔符：神龟（受群体减伤）/ 浩劫（群体增伤） */
    if (opts.dot && dmg > 0 && typeof RuneFx !== 'undefined') {
      const tin = RuneFx.aoeIn(target);
      if (tin > 0) dmg = Math.max(1, Math.round(dmg * (1 - tin)));
      if (opts.source) {
        const hout = RuneFx.aoeOut(opts.source);
        if (hout > 0) dmg = Math.round(dmg * (1 + hout));
      }
    }

    const sh = statusOf(target, 'shield');
    if (sh && dmg > 0) {
      absorbed = Math.min(sh.value, dmg);
      sh.value -= absorbed;
      dmg -= absorbed;
      if (sh.value <= 0) removeStatus(target, 'shield');
    }
    if (dmg > 0) target.hp = Math.max(0, target.hp - dmg);
    if (opts.source && st.stats) {
      st.stats[opts.source.side].dmg += dmg + absorbed;
      st.stats.byUid[opts.source.uid] = (st.stats.byUid[opts.source.uid] || 0) + dmg + absorbed;
    }

    if (!opts.wave) UI.refresh(st);

    if (dodged) UI.floatText(target.uid, '闪避', 'shield');
    if (guarded > 0) UI.floatText(target.uid, '减伤 -' + fmtNum(guarded), 'shield');
    if (rtCut > 0) UI.floatText(target.uid, '光环 -' + fmtNum(rtCut), 'shield');
    if (absorbed > 0) UI.floatText(target.uid, '盾 -' + fmtNum(absorbed), 'shield');
    if (dmg > 0) {
      const multTxt = opts.mult > 1 ? '×1.5 ' : (opts.mult < 1 ? '×½ ' : '');
      UI.floatText(
        target.uid,
        (opts.crit ? '暴击 ' : '') + multTxt + fmtNum(dmg),
        opts.crit ? 'crit' : (opts.dot ? 'dot' : (opts.mult > 1 ? 'eff' : 'dmg'))
      );
      UI.shake(target.uid);
    }

    if (opts.dot) {
      const d = STATUSES[opts.dot];
      if (dmg > 0) {
        UI.log('　' + nameHtml(target) + ' 受到【' + d.name + '】侵蚀 <b class="num">' + fmtNum(dmg) + '</b> 点伤害'
          + (rtCut > 0 ? '（反伤光环减免 ' + fmtNum(rtCut) + '）' : ''), 'log-dmg');
      } else {
        UI.log('　' + nameHtml(target) + ' 的【' + d.name + '】伤害被完全吸收'
          + (guarded > 0 ? '（石之守护 ' + fmtNum(guarded) + '）' : '')
          + (rtCut > 0 ? '（反伤光环 ' + fmtNum(rtCut) + '）' : ''), 'log-status');
      }
    } else if (dmg > 0) {
      UI.log(
        '　' + nameHtml(opts.source) + ' 对 ' + nameHtml(target) + ' 造成 <b class="num">' + fmtNum(dmg) + '</b> 点伤害' +
        (opts.crit ? ' <span class="crit">暴击！</span>' : '') +
        (opts.mult > 1 ? ' <span class="eff-up">有力 ×1.5</span>' : '') +
        (opts.mult > 0 && opts.mult < 1 ? ' <span class="eff-down">无力 ×0.5</span>' : '') +
        (guarded > 0 ? '（减伤 ' + fmtNum(guarded) + '）' : '') +
        (absorbed > 0 ? '（护盾吸收 ' + fmtNum(absorbed) + '）' : ''),
        'log-dmg'
      );
    } else {
      UI.log('　' + nameHtml(opts.source) + ' 的攻击被 ' + nameHtml(target) + ' 完全挡下'
        + (guarded > 0 ? '（石之守护 ' + fmtNum(guarded) + '）' : '')
        + (absorbed > 0 ? '（护盾 ' + fmtNum(absorbed) + '）' : ''), 'log-status');
    }

    /* 魔符「征服」：直接命中主目标时概率封印其魔符 1 回合 */
    if (!opts.dot && opts.source && opts.source !== target && target.alive &&
        typeof RuneFx !== 'undefined') {
      const cv = RuneFx.val(opts.source, 'conquer');
      if (cv > 0 && rnd() * 100 < cv) {
        applyStatus(target, { id: 'runeMute', turns: 1, casterUid: opts.source.uid });
        UI.log('　' + nameHtml(opts.source) + ' 的【征服】封印了 ' + nameHtml(target) + ' 的魔符', 'log-status');
      }
    }

    /* 复仇反击：被直接命中时把伤害反弹给攻击者（DoT / 反弹本身不再触发） */
    if (!opts.dot && !opts.reflect && opts.source && opts.source.uid !== target.uid) {
      if (exposed && exposed.stunChance && opts.source.alive && rnd() < exposed.stunChance) {
        const stun = applyStatus(opts.source, { id: 'stun', turns: 1, casterUid: target.uid, element: 'primal' });
        if (stun) logStatusApplied(opts.source, stun);
      }
      const challenge = statusOf(opts.source, 'deathMark');
      if (challenge && challenge.indirect && origin.get(challenge) === target && opts.source.alive) {
        const attacker = opts.source;
        const counter = async () => {
          if (!attacker.alive || st.byUid[attacker.uid] !== attacker || st.over) return;
          UI.log('　' + nameHtml(target) + ' 触发【英勇对决】反击！', 'log-status');
          await damage(st, attacker, challenge.indirect, { reflect: true, source: target, mult: 1 });
        };
        if (opts.wave) opts.wave.after.push(counter);
        else await counter();
      }
      const rt = statusOf(target, 'retaliate');
      if (rt && target.alive && opts.source.alive && rt.value > 0) {
        const reflect = async () => {
          if (!opts.source.alive || st.byUid[opts.source.uid] !== opts.source) return;
          UI.log('　' + nameHtml(target) + ' 的【复仇反击】将伤害弹回给 ' + nameHtml(opts.source), 'log-status');
          await damage(st, opts.source, rt.value, { reflect: true, source: target, mult: 1 });
        };
        if (opts.wave) opts.wave.after.push(reflect);
        else await reflect();
      }
    }

    if (target.hp <= 0 && target.alive) {
      /* 昭晦龙·阳形态被击败 → 变身阴形态满血复活（与「重生」同一套写法） */
      if (target.form === 'yang' && target.yinBase && !target.reborn) {
        const yb = target.yinBase.yin || target.yinBase;
        const ycs = (typeof curveStats === 'function')
          ? curveStats(target.level, yb.hp100, yb.atk100) : null;
        target.reborn = true;
        target.form = 'yin';
        target.avatarUrl = 'assets/avatars/zhaohui_yin.png';
        if (ycs) {
          /* 变身后仍保留星级 / 魔符（含肉鸽累积倍率），只换基础曲线 */
          const starKy = (typeof starMult === 'function') ? starMult(target.stars || 0) : 1;
          const atkKy = (1 + (((target.runeFx && target.runeFx.atkPct) || 0) / 100)) * (target.runeMulAtk || 1);
          target.atk = Math.round(ycs.atk * starKy * atkKy);
        }
        recalcMaxHp(target);          /* form 已切到 yin，按阴形态基础值重算 */
        target.hp = target.maxHp;
        target.alive = true;
        if (typeof UI.rebuildChar === 'function') UI.rebuildChar(st, target);   /* 参数是 (st, char) */
        if (!opts.wave) UI.refresh(st);
        UI.floatText(target.uid, '阴形态', 'heal');
        UI.log('　' + nameHtml(target) + ' 化为【阴形态】！此后己方伤害全部按克制结算', 'log-status');
        if (opts.wave) { opts.wave.delay = Math.max(opts.wave.delay, 360); return dmg; }
        await sleep(360);
        checkEnd(st);
        return dmg;
      }

      /* 魔符「重生」：阵亡时以 X% 生命复活一次 */
      if (typeof RuneFx !== 'undefined' && !target.reborn) {
        const rb = RuneFx.val(target, 'rebirth');
        if (rb > 0) {
          target.reborn = true;
          target.hp = Math.max(1, Math.round(target.maxHp * rb / 100));
          if (!opts.wave) UI.refresh(st);
          UI.floatText(target.uid, '重生', 'heal');
          UI.log('　' + nameHtml(target) + ' 的【重生】生效，以 ' + fmtNum(target.hp) + ' 点生命回到战场', 'log-heal');
          if (opts.wave) { opts.wave.delay = Math.max(opts.wave.delay, 360); return dmg; }
          await sleep(360);
          checkEnd(st);
          return dmg;
        }
      }

      target.alive = false;
      target.hp = 0;
      const revenge = statusOf(target, 'vengeance');
      target.statuses = [];
      /* 清空状态后把 maxhp_up 的临时上限一并收回，避免死亡后上限虚高 */
      recalcMaxHp(target);
      target.hp = 0;             /* 重算会把 hp 抬到 0 以上，这里再压回去 */
      if (!opts.wave) UI.refresh(st);
      UI.log(nameHtml(target) + ' 倒下了！', 'log-ko');
      if (opts.wave) {
        opts.wave.delay = 500;
        opts.wave.after.push(() => settleKO(st, target, revenge));
        return dmg;
      }
      await sleep(420);
      await settleKO(st, target, revenge);
    }

    if (!opts.wave) {
      checkEnd(st);
      await sleep(opts.dot ? 320 : 260);
    }
    return dmg;
  }

  async function settleKO(st, target, revenge) {
    if (st.token !== token) return;
    if (revenge && st.token === token) await triggerVengeance(st, target, revenge);

    /* 魔符「汲取」：其他龙阵亡时给自己回血 */
    if (typeof RuneFx !== 'undefined' && st.token === token && !st.over) {
      const others = st.chars.filter(function (c) { return c.alive && c.uid !== target.uid; });
      for (let i = 0; i < others.length; i++) {
        const ab = RuneFx.val(others[i], 'absorb');
        if (ab > 0) await heal(st, others[i], others[i].maxHp * ab / 100, '汲取');
      }
    }

    /* 击杀掉落魔符（只有敌方阵亡时掉；五个同级自动合成一个高一级） */
    if (target.side === 'enemy' && typeof RUNE !== 'undefined' && typeof PlayerState !== 'undefined') {
      const drop = RUNE.rollDrop();
      st.runeDrops = st.runeDrops || [];
      st.runeDrops.push(drop);
      PlayerState.addRune(drop.t, drop.r);
      /* 存档统一在结算时落盘，避免每次击杀都写一次 */
    }

    /* 车轮战：敌人倒下立刻有人顶上来 */
    if (target.side === 'enemy' && !st.over && st.token === token) {
      await respawn(st, target);
    }
  }

  // 所有命中在同一轮事件中完成；反伤、击杀奖励、选卡和补位依次处理。
  function skillLead(element, support) {
    if (TS <= 0 || !UI.primeSkillFx || !Sfx.skillLeadMs) return 0;
    const ms = Sfx.skillLeadMs(element + (support ? '-support' : ''));
    return Math.min(ms > 140 ? 190 : 140, ms / TS);
  }

  async function hitWave(st, actor, element, hits, skill, sound = { skill }) {
    if (!hits.length || st.over || st.token !== token) return;
    // Follow-up waves have no lunge of their own.
    const lead = sound.played ? 0 : skillLead(element, false);
    if (lead) {
      UI.primeSkillFx(hits[0].target.uid, element, false, sound);
      if (sound.played) await sleep(lead);
      if (st.over || st.token !== token) return;
    }
    const wave = { delay: 260, after: [] };
    const pending = hits.map(({target, k}) => {
      if (UI.skillFx) UI.skillFx(target.uid, element, false, sound);
      const res = calcDamage(actor, target, element, k);
      return damage(st, target, res.dmg, { crit: res.crit, mult: res.mult, source: actor, wave });
    });
    await Promise.all(pending);
    UI.refresh(st);
    await sleep(wave.delay);
    for (const followUp of wave.after) {
      if (st.over || st.token !== token) return;
      await followUp();
    }
    if (!st.over && st.token === token) checkEnd(st);
  }

  async function triggerVengeance(st, dead, s) {
    const caster = st.byUid[s.casterUid] || dead;
    const foes = aliveOf(st, other(dead.side));
    if (!foes.length) return;
    UI.log('　【复仇印记】爆发！' + nameHtml(caster) + ' 的力量倾泻在敌方全体身上', 'log-status');
    await hitWave(st, caster, s.element || 'steel',
      foes.map(target => ({ target, k: s.value || 0.8 })));
  }

  async function heal(st, target, amount, label) {
    if (!target.alive || amount <= 0) return;
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + Math.round(amount));
    const real = target.hp - before;
    UI.refresh(st);
    if (real > 0) UI.floatText(target.uid, '+' + fmtNum(real), 'heal');
    UI.log(
      '　' + nameHtml(target) + ' 恢复 <b class="num-heal">' + fmtNum(real) + '</b> 点生命' +
      (label ? '（' + label + '）' : ''),
      'log-heal'
    );
    await sleep(220);
  }

  function logStatusApplied(target, s) {
    const d = STATUSES[s.id];
    if (!d) return;
    UI.log(
      '　' + nameHtml(target) + (d.kind === 'buff' ? ' 获得' : ' 陷入') +
      '【' + d.name + '】' + (s.value ? ' ' + fmtVal(s.id, s.value) : '') + '（' + s.turns + ' 回合）',
      'log-status'
    );
  }

  /* 状态值显示：护盾/中毒这类是点数，其它是百分比 */
  function fmtVal(id, v) {
    if (id === 'shield' || id === 'poison' || id === 'regen' || id === 'burn') return fmtNum(v);
    if (['guard','retaliate','fragment','deathMark','bloodlust'].includes(id)) return fmtNum(v);
    if (id === 'vengeance') return Math.round(v * 100) + '%';
    return v + '%';
  }

  /* ================= 效果执行 ================= */
  function targetsOf(st, actor, ctx, to) {
    const foeSide = other(actor.side);
    const t = ctx.target;
    switch (to) {
      case 'otherEnemies': return aliveOf(st, foeSide).filter((c) => c !== t);
      case 'snapshot': {
        /* 只打「施放瞬间就在场」的那几个敌人：
         * 车轮战补位会复用 uid，所以必须比对象本身，不能比 uid */
        return (ctx.snapshotFoes || []).filter((c) => c && c.alive && st.byUid[c.uid] === c);
      }
      case 'enemies': return aliveOf(st, foeSide);
      case 'allies': return aliveOf(st, actor.side);
      case 'otherAllies': return aliveOf(st, actor.side).filter((c) => c !== t);
      case 'caster': return actor.alive ? [actor] : [];
      case 'randomOther': {
        const pool = aliveOf(st, foeSide).filter((c) => c !== t && (ctx.hit || []).indexOf(c.uid) < 0);
        if (!pool.length) return [];
        const one = pool[Math.floor(rnd() * pool.length)];
        return [one];
      }
      default: return t && t.alive ? [t] : [];
    }
  }

  function opValue(actor, op) {
    return op.k != null ? Math.round(op.k * actor.atk) : (op.value || 0);
  }

  // 同一招的伤害与附加状态共用一次动画。按角色对象去重，补位会复用 uid。
  function showSkillFx(st, ctx, t) {
    if (ctx.groupAttack || !UI.skillFx || !t.alive || st.byUid[t.uid] !== t ||
        t.side !== ctx.target.side || ctx.shownFx.has(t)) return;
    ctx.shownFx.add(t);
    UI.skillFx(t.uid, ctx.skill.element, ctx.support, ctx.sound);
  }

  async function runOp(st, actor, ctx, op) {
    if (st.over || st.token !== token) return;
    const skill = ctx.skill;

    /* ---- 伤害 ---- */
    if (op.op === 'damage') {
      const list = targetsOf(st, actor, ctx, op.to);
      if (op.to === 'snapshot') {
        await hitWave(st, actor, skill.element, list.map(target => ({ target, k: op.k })), skill);
        return;
      }
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (!t.alive || st.over) continue;
        showSkillFx(st, ctx, t);
        const res = calcDamage(actor, t, skill.element, op.k);
        const hpBefore = t.hp;
        await damage(st, t, res.dmg, { crit: res.crit, mult: res.mult, source: actor });
        /* 吸血：按实际打掉的生命回复施法者 */
        if (op.drain) {
          const dealt = Math.max(0, hpBefore - t.hp);
          if (dealt > 0) await heal(st, actor, dealt, '汲取');
        }
        ctx.hit = ctx.hit || [];
        if (ctx.hit.indexOf(t.uid) < 0) ctx.hit.push(t.uid);
        if (t === ctx.target && !t.alive) ctx.targetDied = true;
      }
      return;
    }

    /* ---- 治疗 ---- */
    if (op.op === 'heal') {
      const list = targetsOf(st, actor, ctx, op.to);
      for (let i = 0; i < list.length; i++) {
        if (st.over) return;
        let amount = opValue(actor, op);
        /* 吸血类：治疗量不超过目标当前生命 */
        if (op.capByTarget && ctx.target) {
          amount = Math.min(amount, Math.max(0, ctx.hpBefore != null ? ctx.hpBefore : ctx.target.hp));
        }
        showSkillFx(st, ctx, list[i]);
        await heal(st, list[i], amount, op.capByTarget ? '汲取' : skill.name);
      }
      return;
    }

    /* ---- 上状态 ---- */
    if (op.op === 'status') {
      const list = targetsOf(st, actor, ctx, op.to);
      if (!list.length) return;
      UI.cast(list[0].uid);
      list.forEach((t) => {
        showSkillFx(st, ctx, t);
        const s = applyStatus(t, {
          id: op.id,
          turns: op.turns,
          value: opValue(actor, op),
          indirect: op.ik != null ? Math.round(op.ik * actor.atk) : 0,
          stunChance: op.stunChance, amplify: op.amplify,
          casterUid: actor.uid,
          element: skill.element,
        });
        if (s) logStatusApplied(t, s);
      });
      UI.refresh(st);
      await sleep(170);
      return;
    }

    /* ---- 驱散 ---- */
    if (op.op === 'dispel') {
      const list = targetsOf(st, actor, ctx, op.to);
      if (!list.length) return;
      list.forEach((t) => {
        showSkillFx(st, ctx, t);
        const before = t.statuses.length;
        t.statuses = t.statuses.filter((s) => {
          const d = STATUSES[s.id];
          return !(d && d.kind === op.kind);
        });
        const n = before - t.statuses.length;
        if (n > 0) {
          UI.log('　' + nameHtml(t) + ' 的 ' + n + ' 个' + (op.kind === 'buff' ? '正面' : '负面') + '状态被清除', 'log-status');
        } else {
          UI.log('　' + nameHtml(t) + ' 没有可以清除的状态', 'log-status');
        }
      });
      UI.refresh(st);
      await sleep(170);
      return;
    }

    /* ---- 偷取正面状态 ---- */
    if (op.op === 'steal') {
      const t = ctx.target;
      if (!t || !t.alive) return;
      const buffs = t.statuses.filter((s) => STATUSES[s.id] && STATUSES[s.id].kind === 'buff');
      if (!buffs.length) {
        UI.log('　' + nameHtml(t) + ' 身上没有可夺取的正面状态', 'log-status');
        return;
      }
      buffs.forEach((s) => {
        const turns = Math.min(s.turns, op.maxTurns || 2);
        const copy = { id: s.id, turns: turns, value: s.value, casterUid: actor.uid, element: s.element };
        if (s.id === 'bloodlust') Object.assign(copy, { indirect: s.indirect, stunChance: s.stunChance });
        applyStatus(actor, copy);
        UI.log('　' + nameHtml(actor) + ' 夺取了 ' + nameHtml(t) + ' 的【' + STATUSES[s.id].name + '】（' + turns + ' 回合）', 'log-status');
      });
      t.statuses = t.statuses.filter((s) => !(STATUSES[s.id] && STATUSES[s.id].kind === 'buff'));
      UI.refresh(st);
      await sleep(200);
      return;
    }

    /* ---- 概率触发 ---- */
    if (op.op === 'chance') {
      if (rnd() < (op.p == null ? 0.5 : op.p)) {
        for (let i = 0; i < op.ops.length; i++) await runOp(st, actor, ctx, op.ops[i]);
      } else if (op.failText) {
        UI.log('　' + op.failText, 'log-status');
      }
      return;
    }


    /* ---- 击杀触发 ---- */
    if (op.op === 'onKill') {
      if (!ctx.targetDied) return;
      if (op.ifStatus && ctx.before.indexOf(op.ifStatus) < 0) return;
      UI.log('　【' + skill.name + '】连锁触发！', 'log-status');
      for (let i = 0; i < op.ops.length; i++) await runOp(st, actor, ctx, op.ops[i]);
    }
  }

  // 收集紧随普攻的群伤和随机跳电。击杀触发的追加波次仍由 runOp 判定。
  function isSplash(op) {
    return op && op.op === 'damage' && (op.to === 'otherEnemies' || op.to === 'randomOther');
  }

  function collectHits(st, actor, ctx) {
    const hits = [{ target: ctx.target, k: 1 }];
    ctx.hit = [];
    for (const op of ctx.skill.ops) {
      let extra = op;
      if (op.op === 'chance' && op.ops.length === 1 && isSplash(op.ops[0])) {
        extra = op.ops[0];
        if (rnd() >= op.p) { ctx.nextOp++; continue; }
      } else if (!isSplash(op)) break;
      ctx.nextOp++;
      for (const target of targetsOf(st, actor, ctx, extra.to)) {
        hits.push({ target, k: extra.k });
        ctx.hit.push(target.uid);
      }
    }
    return hits;
  }

  /* ================= 出招 =================
   * 统一规则：任何技能打在「对手」身上，都先结算一次 100% 攻击力的伤害，
   * 再结算技能自己的附加效果。辅助技能打敌方就只有这一下（等于普通攻击）。 */
  async function perform(st, actor, skill, target) {
    const toFoe = target.side !== actor.side;

    const cls = actor.side === 'ally' ? 'log-ally' : 'log-enemy';
    UI.log(
      '　' + sideTag(actor) + nameHtml(actor) + ' → ' + nameHtml(target) +
      ' 使用 <b class="skname">' + skill.name + '</b>' +
      (toFoe && skill.side === 'ally' ? '（普通攻击）' : ''),
      cls
    );

    UI.lunge(actor.uid);
    // Use the lunge first. Only extend it when the sound needs more than 140 ms.
    const lead = skillLead(skill.element, !toFoe);
    const started = lead ? performance.now() : 0;
    if (lead < 140) await sleep(140 - lead);
    if (st.over || st.token !== token) return;

    /* 对手龙的攻击有 20% 概率落空 */
    const missed = actor.side === 'enemy' && toFoe && rnd() < ENEMY_RULES.missChance;
    const sound = { skill };
    if (lead) {
      if (!missed) UI.primeSkillFx(target.uid, skill.element, !toFoe, sound);
      const deadline = started + Math.max(140, sound.played ? lead : 0) * TS;
      await sleep(Math.max(0, deadline - performance.now()) / TS);
      if (st.over || st.token !== token) return;
    }
    if (missed) {
      UI.floatText(target.uid, 'MISS', 'status');
      UI.log('　' + nameHtml(actor) + ' 的攻击落空了，没有命中 ' + nameHtml(target) + '！', 'log-status');
      await sleep(420);
      return;
    }

    /* 施放瞬间的「其他敌人」快照：击杀连锁只打这批，不会波及车轮战补位上来的新敌人 */
    const foeSideSnap = other(actor.side);
    const snapshotFoes = aliveOf(st, foeSideSnap)
      .filter((c) => c !== target)
      .slice();

    const ctx = {
      skill,
      target,
      support: !toFoe,
      sound,
      shownFx: new Set(),
      groupAttack: toFoe && isSplash(skill.ops[0]),
      nextOp: 0,
      before: target.statuses.map((s) => s.id),
      hpBefore: target.hp,
      targetDied: false,
      snapshotFoes: snapshotFoes,
    };
    showSkillFx(st, ctx, target);

    /* ---- 第一步：对敌方先打一次 100% 攻击 ----
     * 少数技能（如闪电「燃烧殆尽」）在伤害前还有前置效果，写在 preOps 里。 */
    if (toFoe) {
      const pre = skill.preOps || [];
      for (let i = 0; i < pre.length; i++) {
        await runOp(st, actor, ctx, pre[i]);
        if (st.over || st.token !== token) return;
      }
      if (target.alive) {
        if (ctx.groupAttack) {
          await hitWave(st, actor, skill.element, collectHits(st, actor, ctx), skill, sound);
        } else {
          const res = calcDamage(actor, target, skill.element, 1.0);
          await damage(st, target, res.dmg, { crit: res.crit, mult: res.mult, source: actor });
        }
        if (!target.alive) ctx.targetDied = true;
        if (st.over || st.token !== token) return;
      }
      /* 辅助技能指向敌方：到此为止，没有任何附加效果 */
      if (skill.side === 'ally') {
        /* 阳形态：辅助卡打敌人也要回血（这里原本直接 return，回血被跳过） */
        if (actor.form === 'yang' && !st.over && st.token === token) {
          try {
            const mates = st.chars.filter((c) => c.side === actor.side && c.alive);
            for (let i = 0; i < mates.length; i++) {
              const amt = Number(mates[i].maxHp) * 0.1;
              if (!isFinite(amt) || amt <= 0) continue;
              await heal(st, mates[i], amt, '阳形态');
            }
          } catch (err) {
            if (window.console) console.warn('阳形态回血异常', err);
          }
        }
        await sleep(160);
        return;
      }
    }

    /* ---- 第二步：技能自己的附加效果 ---- */
    for (let i = ctx.nextOp; i < skill.ops.length; i++) {
      await runOp(st, actor, ctx, skill.ops[i]);
      if (st.over || st.token !== token) return;
    }

    /* 昭晦龙·阳形态：每次施放技能后，自身与全体友军回复 10% 生命上限
     * 用 try/catch 包住：这里出任何错都不能把整个回合循环打断 */
    if (actor.form === 'yang' && !st.over && st.token === token) {
      try {
        const mates = st.chars.filter((c) => c.side === actor.side && c.alive);
        for (let i = 0; i < mates.length; i++) {
          const amt = Number(mates[i].maxHp) * 0.1;
          if (!isFinite(amt) || amt <= 0) continue;
          await heal(st, mates[i], amt, '阳形态');
        }
      } catch (err) {
        if (window.console) console.warn('阳形态回血异常', err);
      }
    }

    await sleep(160);
  }

  /* ================= 回合流程 ================= */
  /* 车轮战：敌方永不停歇，只有我方全灭才会结束 */
  function checkEnd(st) {
    /* 地狱/肉鸽：敌方全灭也算结束 */
    const allyAlive = aliveOf(st, 'ally').length > 0;
    if (allyAlive) return false;
    st.over = true;
    st.phase = 'over';
    st.result = 'lose';
    return true;
  }

  function nextIndex(st, from) {
    for (let i = 1; i <= st.order.length; i++) {
      const idx = (from + i) % st.order.length;
      const c = st.byUid[st.order[idx]];
      if (c && c.alive) return idx;
    }
    return -1;
  }

  async function takeTurn(st, actor) {
    st.phase = 'turnStart';
    st.pendingCard = null;
    UI.clearTargets();
    UI.refresh(st);
    UI.renderCards(actor, false);
    UI.setHint(actor.side === 'ally' ? '你的回合' : '敌方行动中…', actor.side === 'ally');
    UI.log('<span class="tag-turn">R' + st.round + '</span> ' + sideTag(actor) + ' ' + nameHtml(actor) + ' 的回合', 'log-sys');
    await sleep(280);
    if (st.token !== token) return;

    /* 施法者回合开始：把自己施加的状态推进一回合（buff 倒计时） */
    tickCasterStatuses(st, actor);

    if (statusOf(actor, 'stun')) {
      removeStatus(actor, 'stun');
      UI.floatText(actor.uid, '眩晕!', 'status');
      UI.log('　' + nameHtml(actor) + ' 因眩晕跳过行动', 'log-status');
      await sleep(620);
      await endOfTurn(st, actor);
      return;
    }

    /* 封印 */
    if (statusOf(actor, 'seal')) {
      UI.floatText(actor.uid, '封印!', 'status');
      UI.log('　' + nameHtml(actor) + ' 被【封印】，无法使用任何技能！', 'log-status');
      await sleep(620);
      await endOfTurn(st, actor);
      return;
    }

    /* 麻痹 */
    if (statusOf(actor, 'paralyze') && rnd() < 0.35) {
      UI.floatText(actor.uid, '麻痹!', 'status');
      UI.log('　' + nameHtml(actor) + ' 被【麻痹】，无法行动！', 'log-status');
      await sleep(620);
      await endOfTurn(st, actor);
      return;
    }

    /* 行动 */
    if (actor.side === 'ally' && !autoPlay) {
      st.phase = 'awaiting';
      UI.renderCards(actor, true);
      UI.setHint('你的回合　·　选择一张技能卡（按 1 / 2 / 3）', true);
      const action = await new Promise((res) => { resolver = res; });
      if (st.token !== token) return;
      st.phase = 'resolving';
      st.pendingCard = null;
      UI.clearTargets();
      UI.renderCards(actor, false);
      await perform(st, actor, action.skill, action.target);
    } else {
      st.phase = 'resolving';
      await sleep(actor.side === 'ally' ? 180 : 560);
      if (st.token !== token) return;
      const action = autoChoose(st, actor);
      await perform(st, actor, action.skill, action.target);
    }

    if (st.over || st.token !== token) return;
    await endOfTurn(st, actor);
  }

  async function endOfTurn(st, actor) {
    if (st.token !== token) return;
    UI.refresh(st);
    await sleep(110);
  }

  /* ================= 大回合结算 =================
   * 一个「大回合」= 场上所有角色各行动一次。
   * 持续伤害和状态倒计时都放在这里统一结算，
   * 这样「2 回合」的增益 = 完整覆盖 2 个大回合。 */
  async function endOfRound(st) {
    if (st.token !== token || st.over) return;
    const chars = st.chars.slice();

    /* 1) 持续伤害（中毒 / 灼烧） */
    const dots = ['poison', 'burn', 'fragment'];
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (!c.alive || st.over || st.token !== token) continue;
      const countBuffs = unit => unit && unit.alive
        ? unit.statuses.filter(x => STATUSES[x.id] && STATUSES[x.id].kind === 'buff').length : 0;
      let factor = 1;
      for (const layer of c.statuses) {
        if (layer.id !== 'fragment' || !layer.amplify) continue;
        const buffs = countBuffs(c) + countBuffs(origin.get(layer));
        factor = Math.max(factor, 1.35 + 0.20 * Math.min(3, buffs));
      }
      for (const s of dots.flatMap(id => c.statuses.filter(x => x.id === id))) {
        if (!c.statuses.includes(s)) continue;
        await damage(st, c, s.value * factor, { dot: s.id });
        if (st.over || st.token !== token) return;
        if (!c.alive) break;
      }
    }

    /* 2) 回春 */
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (!c.alive || st.over) continue;
      const regen = statusOf(c, 'regen');
      if (regen) await heal(st, c, regen.value, '回春');
    }

    /* 3) 兜底：施法者已阵亡的状态在回合边界推进 */
    tickOrphanStatuses(st);
    UI.refresh(st);
    await sleep(140);
  }

  /* ================= 自动出招（敌方 AI / 自动战斗） ================= */
  /* 把技能的效果树摊平，方便 AI 判断这个技能干什么用 */
  function flattenOps(ops, out) {
    out = out || [];
    (ops || []).forEach(function (o) {
      out.push(o);
      if (o.ops) flattenOps(o.ops, out);
    });
    return out;
  }

  /* 把技能效果折算成「相当于多少次普通攻击」（1.0 = 一次 100% 攻击） */
  function opWeight(actor, skill, op, allyCount) {
    const cnt = op.to === 'allies' || op.to === 'enemies' ? allyCount
      : (op.to === 'otherAllies' || op.to === 'otherEnemies') ? Math.max(1, allyCount - 1) : 1;
    if (op.op === 'damage') return (op.k || 1);
    if (op.op === 'heal') return (op.k || 0) * cnt * 0.6;
    if (op.op === 'dispel') return 0.55;
    if (op.op === 'steal') return 0.6;
    if (op.op !== 'status') return 0;
    const pct = op.value != null ? op.value / 100 : 0;
    const turns = op.turns || 1;
    switch (op.id) {
      case 'atk_up': return pct * turns * cnt * 0.7;
      case 'maxhp_up': return pct * cnt * 1.0;
      case 'shield': return (op.k || 0) * cnt * 0.6;
      case 'guard': return (op.k || 0) * cnt * 1.1;
      case 'retaliate': return (op.k || 0) * turns * cnt * 0.8;
      case 'bloodlust': return (op.k - 0.1) * turns;
      case 'deathMark': return op.k * turns + (op.ik || 0) * 0.5;
      case 'fragment':
      case 'poison': return (op.k || 0) * turns * 0.55 * cnt;
      case 'seal': return 0.85;
      case 'paralyze': return 0.5;
      case 'immune': return 0.45;
      case 'vengeance': return 0.6;
      case 'weaken': return pct * turns * cnt * 0.5;
      case 'vuln': return pct * turns * cnt * 0.5;
      default: return 0.25;
    }
  }

  /* 地狱模式固定出招表：按位置 + 回合数决定用哪个元素的技能
   *   1 号位：神圣 / 古代 交替（第 1 回合神圣）
   *   2 号位：大地 / 古代 交替（第 1 回合大地）
   *   3 号位：永远霸主 */
  const HELL_AI = {
    0: ['holy', 'ancient'],
    1: ['earth', 'ancient'],
    2: ['overlord']
  };

  function hellPick(st, actor) {
    const seq = HELL_AI[actor.slot];
    if (!seq) return null;
    const el = seq[(Math.max(1, st.round) - 1) % seq.length];
    const foes = tauntedFoes(st, actor) || aliveOf(st, other(actor.side));
    const allies = aliveOf(st, actor.side);
    if (!foes.length) return null;

    const sk = (actor.skills || []).filter((x) => x.element === el)[0];
    if (!sk) return null;

    if (sk.side === 'enemy') {
      /* 攻击型：挑伤害期望最高的目标 */
      let best = foes[0], bestScore = -1;
      foes.forEach((f) => {
        const sc = elementMatchup(sk.element, f.element) * (2 - f.hp / f.maxHp);
        if (sc > bestScore) { bestScore = sc; best = f; }
      });
      return { skill: sk, target: best };
    }
    /* 辅助型：血最少的友军 */
    const weakest = allies.reduce((a, b) => (a.hp / a.maxHp < b.hp / b.maxHp ? a : b));
    return { skill: sk, target: weakest };
  }

  function autoChoose(st, actor) {
    /* 地狱已改为与经典同一套 AI，不再强制出招 */
    const allies = aliveOf(st, actor.side);
    const foes = tauntedFoes(st, actor) || aliveOf(st, other(actor.side));
    if (!foes.length) return { skill: actor.skills[0], target: actor };

    const weakest = allies.reduce((a, b) => (a.hp / a.maxHp < b.hp / b.maxHp ? a : b));
    const ratio = weakest.hp / weakest.maxHp;
    const buffed = allies.every((a) => a.statuses.some((s) => s.id === 'atk_up'));
    const skipDefensive = actor.side === 'enemy' && rnd() < ENEMY_RULES.skipDefensiveChance;

    const cand = [];

    actor.skills.forEach((sk) => {
      const ops = flattenOps(sk.ops);

      if (sk.side === 'enemy') {
        foes.forEach((foe) => {
          const mult = elementMatchup(sk.element, foe.element);
          /* 统一规则：打敌方先算一次 100% 攻击，再叠加技能效果 */
          let score = 1.0 * mult;
          ops.forEach((o) => { score += opWeight(actor, sk, o, allies.length) * mult; });
          score *= 1 + 0.6 * (1 - foe.hp / foe.maxHp);   // 集中火力：越残血越优先
          cand.push({ skill: sk, target: foe, score });
        });
        return;
      }

      /* 辅助技能的两种用法：
       *   A. 打友方 → 正常结算辅助/削弱效果
       *   B. 打敌方 → 只当作一次普通攻击
       * 对手龙 60% 概率「不出防御类技能」时，只保留 B 这种攻击用法。 */
      const skipped = skipDefensive && isDefensive(sk);

      if (!skipped) {
        let score = 0;
        ops.forEach((o) => { score += opWeight(actor, sk, o, allies.length); });
        if (buffed && ops.some((o) => o.id === 'atk_up')) score *= 0.15;
        if (ratio > 0.95) {
          const onlyDefensive = ops.every((o) => o.id === 'shield' || o.op === 'heal' || o.id === 'immune' || o.id === 'regen');
          if (onlyDefensive) score *= 0.35;
        }
        cand.push({ skill: sk, target: weakest, score });
      }

      /* 普通攻击用法：1.0 × 元素克制 */
      foes.forEach((foe) => {
        const mult = elementMatchup(sk.element, foe.element);
        let score = 1.0 * mult;
        score *= 1 + 0.6 * (1 - foe.hp / foe.maxHp);
        cand.push({ skill: sk, target: foe, score });
      });
    });

    if (!cand.length) return { skill: actor.skills[0], target: actor };
    cand.sort((a, b) => b.score - a.score);
    if (rnd() < 0.82 || cand.length === 1) return cand[0];
    return cand[Math.min(cand.length - 1, 1 + Math.floor(rnd() * 2))];
  }

  /* ================= 主循环 ================= */
  async function run(st) {
    UI.log('<span class="tag-turn">◆</span> 战斗开始！出招顺序：我1 → 敌1 → 我2 → 敌2 → 我3 → 敌3，循环往复。', 'log-sys');
    await sleep(400);

    while (!st.over && st.token === token) {
      const idx = nextIndex(st, st.turnIndex);
      if (idx < 0) break;
      if (st.turnIndex >= 0 && idx <= st.turnIndex) {
        await endOfRound(st);
        if (st.over || st.token !== token) break;
        st.round += 1;
      }
      if (st.round === ESCALATE_FROM + 1) {
        UI.log('<span class="tag-turn">◆</span> 战场进入白热化：此后每回合全场伤害提升 8%！', 'log-sys');
      }
      if (st.round > MAX_ROUND) {
        st.over = true;
        st.result = 'lose';
        UI.log('<span class="tag-turn">◆</span> 撑满 ' + MAX_ROUND + ' 回合，战斗结束', 'log-sys');
        break;
      }
      st.turnIndex = idx;
      st.activeUid = st.order[idx];
      try {
        await takeTurn(st, st.byUid[st.activeUid]);
      } catch (err) {
        /* 某一次行动内部报错时，记一笔并继续推进，避免整局卡死 */
        if (window.console) console.error('行动异常', err);
        UI.log('　[异常] 这次行动被跳过', 'log-status');
        await sleep(300);
      }
    }

    if (st.token !== token) return;
    checkEnd(st);
    await settleBattle(st);
  }

  function recordBestKills() {
    if (typeof PlayerState === 'undefined' || !PlayerState.recordKills) return;
    PlayerState.recordKills(battleMode, kills);
  }

  /* 结算：击杀奖励 + 战果弹窗（自然结束和中途离开共用） */
  async function settleBattle(st) {
    try { recordBestKills(); } catch (e) {}
    if (!st || st.settled) return;
    st.settled = true;
    st.phase = 'over';
    st.kills = kills;
    if (battleMode === 'hell') {
      /* 有补位就没有「全灭敌方」，奖励改为按击杀数结算：每个 5 万 */
      st.reward = kills * 50000;
    } else if (battleMode === 'rogue') {
      st.reward = kills * 20000;
    } else {
      st.reward = kills * KILL_REWARD;
    }
    if (typeof PlayerState !== 'undefined' && st.reward > 0) {
      PlayerState.wallet.gold += st.reward;
    }
    /* 结算时统一落盘：金币、击杀记录、掉落的魔符 */
    if (typeof PlayerState !== 'undefined' && PlayerState.save) PlayerState.save();
    UI.setHint('战斗结束', false);
    UI.clearTargets();
    await sleep(400);
    UI.gameOver(st.result, st);
    if (st.result === 'win') Sfx.win(); else Sfx.lose();
  }

  /* 中途离开战斗：作废当前回合循环，直接按已击杀数结算 */
  function quit() {
    const st = S;
    if (!st || st.over) return;
    token += 1;                 /* 让正在跑的循环失效 */
    st.over = true;
    st.result = 'lose';
    settleBattle(st);
  }

  /* ================= 构造战斗 ================= */
  /* 按角色的技能等级生成三张技能卡
   *   我方：读 PlayerState 里买的等级（默认 0）
   *   敌方：按自身等级推算，Lv5 = 0 级，Lv90 以上 = 满级 6 */
  /* 我方读 PlayerState 里装备的魔符；敌方不装备 */
  function buildRuneFx(side, name, recs) {
    if (typeof RuneFx === 'undefined') return {};
    if (recs) return RuneFx.build(recs);          /* 地狱模式：敌方按我方配置带魔符 */
    if (side !== 'ally' || typeof PlayerState === 'undefined') return {};
    if (battleMode === 'rogue') return {};   /* 肉鸽不带局外魔符 */
    return RuneFx.build(PlayerState.equippedOf(name));
  }

  function buildSkillCards(elements, side, lv, name, rogueLv) {
    if (typeof skillsOfLevels === 'function' && rogueLv != null) {
      return skillsOfLevels(elements, null, Math.max(0, Math.min(6, rogueLv)));
    }
    if (typeof skillsOfLevels !== 'function') return skillsOfElements(elements);
    if (side === 'ally' && typeof PlayerState !== 'undefined') {
      var lvMap = PlayerState.entry(name, lv).skills || {};
      return skillsOfLevels(elements, lvMap, 0);
    }
    var auto = (lv < 0) ? 6 : Math.max(0, Math.min(6, Math.floor(lv / 15)));
    return skillsOfLevels(elements, null, auto);
  }

  function makeChar(tpl, side, slot) {
    const elements = (tpl.elements || [tpl.element]).slice();
    /* 等级决定属性：血量 / 攻击都走成长曲线（src/data/curve.js） */
    /* 我方等级来自玩家数据；敌人等级由车轮战决定，不能和我方共用 */
    const lv = (side === 'ally' && battleMode === 'rogue')
      ? (tpl.level || ROGUE.START_LEVEL)                       /* 肉鸽用局内等级，不读存档 */
      : ((side === 'ally' && typeof PlayerState !== 'undefined')
        ? PlayerState.entry(tpl.name, tpl.level).level
        : (tpl.level || 1));
    let base = (typeof CHAR_BASE !== 'undefined') ? CHAR_BASE[tpl.name] : null;
    /* 昭晦龙：默认阳形态，变身后走阴形态数值 */
    const isZhaohui = (tpl.name === '昭晦龙');
    const form = (side === 'ally' && isZhaohui) ? 'yang' : '';
    if (form === 'yin' && base && base.yin) base = base.yin;
    const cs = (typeof curveStats === 'function')
      ? curveStats(lv, base && base.hp100, base && base.atk100)
      : null;
    /* 升星倍率：只作用于我方角色（攻击和生命上限同乘） */
    const stars = tpl.forceStars != null
      ? tpl.forceStars
      : ((side === 'ally' && typeof PlayerState !== 'undefined')
        ? (PlayerState.entry(tpl.name, tpl.level).stars || 0)
        : 0);
    const starK = (typeof starMult === 'function') ? starMult(stars) : 1;
    /* 魔符装备增益：生命 / 攻击各自按百分比加成（在星级之后乘） */
    const runeFxTmp = buildRuneFx(side, tpl.name, tpl.runeRecs);
    const runeHpK = 1 + (runeFxTmp.hpPct || 0) / 100;
    const runeAtkK = 1 + (runeFxTmp.atkPct || 0) / 100;
    return {
      uid: (side === 'ally' ? 'p' : 'e') + slot,
      side,
      slot,
      name: tpl.name,
      title: tpl.title,
      level: lv,
      elements,                 // [主元素, 副元素, 副元素]
      element: elements[0],     // 主元素 = 属性，决定被什么克制
      avatarUrl: tpl.avatarUrl || '',
      /* 每局重建角色，对手龙固定 100% 生命开局，不继承上一局的损耗 */
      stars: stars,
      maxHp: cs ? Math.round(cs.hp * starK * runeHpK) : tpl.hp,
      hp: cs ? Math.round(cs.hp * starK * runeHpK) : tpl.hp,
      atk: cs ? Math.round(cs.atk * starK * runeAtkK) : tpl.atk,
      crit: tpl.crit == null ? 10 : tpl.crit,
      skills: buildSkillCards(elements, side, tpl.forceSkillLv != null ? -1 : lv, tpl.name, tpl.rogueSkillLv),
      runeFx: runeFxTmp,
      runeMute: false,
      form: form,                  /* 昭晦龙：yang / yin */
      yinBase: (isZhaohui && base) ? base : null,
      statuses: [],
      alive: true,
    };
  }

  /* ================= 车轮战 =================
   * 敌人一死立刻有新的补位：角色随机，等级按「第 N 个上场的敌人」算：
   *   等级 = min(100, 10 × ceil(N / 6))
   * 也就是前 6 个 10 级、7~12 个 20 级……到 100 级封顶。 */
  const WAVE_STEP = 6;          /* 每 6 个敌人涨一档 */
  const WAVE_LEVEL = 5;         /* 每档 +5 级：5 / 10 / 15 … 200 封顶 */
  const KILL_REWARD = 10000;
  const BREED_DROP = 0.10;   /* 每杀一个敌人 10% 得一次繁育机会 */    /* 每击杀一个敌人奖励的金币 */

  function enemyLevelOf(index) {
    var lv = WAVE_LEVEL * Math.ceil(index / WAVE_STEP);
    return Math.min(200, Math.max(1, lv));
  }

  /* ================= 肉鸽模式 ================= */
  /* 击杀后：加经验 → 满层升级三选一 → 30 个封顶 */
  async function rogueOnKill(st) {
    try {
      await rogueOnKillInner(st);
    } catch (err) {
      if (window.console) console.error('肉鸽结算异常', err);
      UI.log('　[肉鸽异常] ' + (err && err.message ? err.message : err), 'log-status');
    }
  }

  async function rogueOnKillInner(st) {
    if (battleMode !== 'rogue' || st.over) return;
    rogueExp += 1;
    if (typeof RogueUI !== 'undefined') RogueUI.setExp(rogueExp % ROGUE.EXP_PER_LEVEL, ROGUE.EXP_PER_LEVEL, rogueLevel);
    if (st.kills >= ROGUE.MAX_ENEMIES) {
      st.over = true;
      st.phase = 'over';
      st.result = 'win';
      UI.log('　<span class="tag-turn">◆</span> 打通 ' + ROGUE.MAX_ENEMIES + ' 个敌人，肉鸽通关！', 'log-sys');
      return;
    }
    if (rogueExp >= ROGUE.EXP_PER_LEVEL) {
      rogueExp = 0;
      rogueLevel += 1;
      await rogueLevelUp(st);
      if (typeof RogueUI !== 'undefined') RogueUI.setExp(0, ROGUE.EXP_PER_LEVEL, rogueLevel);
    }
  }

  /* 三选一 */
  async function rogueLevelUp(st) {
    if (typeof RogueUI === 'undefined' || !RogueUI.choose) return;
    const allies = st.chars.filter((c) => c.side === 'ally' && c.alive);
    if (!allies.length) return;
    /* 本次三选一里出现过的最高魔符稀有度：只记录、不回落，
       这样即使中间刷出全是其它类型的卡，之后再刷也不会掉档 */
    let bestRune = -1;
    const drawCards = function (prev) {
      const live = st.chars.filter((c) => c.side === 'ally' && c.alive);
      const allMaxNow = live.length > 0 && live.every((c) => (c.rogueSkillLv || 0) >= 6);
      const typesNow = ROGUE.drawTypes(allMaxNow);
      /* 先把上一批里的魔符稀有度并入下限 */
      (prev || []).forEach(function (c) {
        if (c && c.type === 'rune' && typeof c.rarity === 'number' && c.rarity > bestRune) bestRune = c.rarity;
      });
      const out = typesNow.map(function (t) {
        return makeRogueCard(t, live.length ? live : allies, bestRune);
      });
      /* 本批新刷出的魔符卡再抬高下限，供下一次重置使用 */
      out.forEach(function (c) {
        if (c && c.type === 'rune' && typeof c.rarity === 'number' && c.rarity > bestRune) bestRune = c.rarity;
      });
      return out;
    };
    const rerollOn = (typeof PlayerState !== 'undefined' && PlayerState.isUnlocked)
      ? PlayerState.isUnlocked('reroll') : false;
    const card = await RogueUI.choose(drawCards(), { unlocked: rerollOn, onReroll: drawCards });
    if (!card || typeof card !== 'object') return;

    let target = null;
    if (card.needTarget) {
      const uid = await RogueUI.chooseTarget(allies);
      target = allies.filter((c) => c.uid === uid)[0] || allies[0];
    }
    applyRogueCard(st, card, target || allies[0], allies);
    UI.log('　<span class="tag-turn">★</span> 肉鸽强化：' + card.name + ' — ' + card.title, 'log-sys');
  }

  function makeRogueCard(t, allies, minRarity) {
    const tier = ROGUE.rollTier();
    if (t.id === 'buff') {
      if (rnd() < 0.5) {
        const up = ROGUE.UP_LEVEL[tier];
        return { type: 'buff', name: t.name, sprite: t.sprite, needTarget: true, kind: 'level', value: up,
          title: '等级 +' + up, desc: '目标等级 +' + up };
      }
      const pct = ROGUE.HEAL_PCT[tier];
      return { type: 'buff', name: t.name, sprite: t.sprite, needTarget: false, kind: 'healAll', value: pct,
        title: '全体回复 ' + pct + '%', desc: '全队回复 ' + pct + '%' };
    }
    if (t.id === 'rune') {
      /* 重置卡牌时稀有度只升不降：低于上限的一律抬到上限 */
      let r = ROGUE.rollRuneRarity();
      if (typeof minRarity === 'number' && r < minRarity) r = minRarity;
      const idx = Math.floor(rnd() * RUNE.DEFS.length) % RUNE.DEFS.length;
      const def = RUNE.DEFS[idx];
      return { type: 'rune', name: t.name, sprite: t.sprite, needTarget: true, kind: 'rune', rarity: r, runeIdx: idx,
        title: RUNE.RARITY[r] + '·' + def.name, desc: '生命 +' + RUNE.hpBonus(idx, r) + '%' };
    }
    if (t.id === 'boost') {
      const sk = ROGUE.rollBuffSkill();
      const turns = ROGUE.BUFF_TURNS[tier];
      return { type: 'boost', name: t.name, sprite: t.sprite, needTarget: false, kind: 'buffAll', element: sk.element, turns,
        title: sk.name, desc: '全体 ' + turns + ' 回合' };
    }
    const up = ROGUE.SKILL_UP[tier];
    return { type: 'skill', name: t.name, sprite: t.sprite, needTarget: true, kind: 'skill', value: up,
      title: '技能 +' + up, desc: '三技能 +' + up };
  }

  function applyRogueCard(st, card, target, allies) {
    try {
      applyRogueCardInner(st, card, target, allies);
    } catch (err) {
      if (window.console) console.error('卡牌效果异常', err);
      UI.log('　[卡牌异常] ' + (card.name + '：') + (err && err.message ? err.message : err), 'log-status');
    }
  }

  function applyRogueCardInner(st, card, target, allies) {
    if (card.kind === 'level') {
      target.level = Math.min(200, target.level + card.value);
      const b = (typeof CHAR_BASE !== 'undefined') ? CHAR_BASE[target.name] : null;
      const cs = (typeof curveStats === 'function') ? curveStats(target.level, b && b.hp100, b && b.atk100) : null;
      if (cs) {
        /* 升级必须保留星级与魔符加成，否则抽一张等级卡反而掉血上限 */
        const ratio = target.maxHp > 0 ? target.hp / target.maxHp : 1;
        const atkK2 = (1 + (((target.runeFx && target.runeFx.atkPct) || 0) / 100)) * (target.runeMulAtk || 1);
        const starK2 = (typeof starMult === 'function') ? starMult(target.stars || 0) : 1;
        target.atk = Math.round(cs.atk * starK2 * atkK2);
        recalcMaxHp(target);                 /* 重算上限并保留 maxhp_up 加成 */
        target.hp = Math.round(target.maxHp * ratio);
      }
      if (typeof UI.rebuildChar === 'function') UI.rebuildChar(st, target);
    } else if (card.kind === 'healAll') {
      allies.forEach((c) => {
        c.hp = Math.min(c.maxHp, c.hp + Math.round(c.maxHp * card.value / 100));
      });
      UI.refresh(st);
    } else if (card.kind === 'rune') {
      const hpK = 1 + RUNE.hpBonus(card.runeIdx, card.rarity) / 100;
      const atkK = 1 + RUNE.atkBonus(card.runeIdx, card.rarity) / 100;
      target.maxHp = Math.round(target.maxHp * hpK);
      target.hp = Math.round(target.hp * hpK);
      target.atk = Math.round(target.atk * atkK);
      /* 记进累积倍率：之后抽等级卡重算上限时不会把这次加成丢掉 */
      target.runeMulHp = (target.runeMulHp || 1) * hpK;
      target.runeMulAtk = (target.runeMulAtk || 1) * atkK;
      UI.refresh(st);
    } else if (card.kind === 'buffAll') {
      const lv = 6;   /* 固定按 6 级强度 */
      const sk = skillsOfLevels([card.element], null, lv)[0];
      if (sk && sk.ops) {
        /* 参照角色：我方血量最高的那个（护盾按它的攻击算，上限按它的生命算） */
        const ref = allies.reduce((a, b) => (b.maxHp > a.maxHp ? b : a), allies[0]);
        allies.forEach((c) => {
          sk.ops.forEach((op) => {
            if (op.op !== 'status') return;
            if (op.id === 'taunt') return;   /* 坚韧不拔去掉嘲讽 */
            const def = Object.assign({}, op);
            def.turns = card.turns;
            def.casterUid = ref.uid;
            /* 显式算出数值，别再依赖内部按施法者攻击推算（肉鸽里会算成 0） */
            const base = (op.unit === 'hp' || op.id === 'maxhp_up' || op.id === 'regen')
              ? ref.maxHp : ref.atk;
            const k = (op.k == null ? 0 : op.k);
            const v = Math.max(1, Math.round(base * k));
            if (op.id === 'shield' || op.id === 'guard' || op.id === 'regen' ||
                op.id === 'maxhp_up' || op.id === 'poison' || op.id === 'burn' ||
                op.id === 'retaliate' || op.id === 'vengeance') {
              def.value = v;
            }
            if (op.id === 'maxhp_up') def.hpAdd = v;
            applyStatus(c, def);
          });
        });
        UI.refresh(st);
      }
    } else if (card.kind === 'skill') {
      target.rogueSkillLv = Math.min(6, (target.rogueSkillLv || 0) + card.value);
      target.skills = buildSkillCards(target.elements, target.side, target.level, target.name, target.rogueSkillLv);
      if (typeof UI.renderCards === 'function') UI.renderCards(target, true);
    }
  }

  /* 地狱模式：三号位固定元素，等级 = 我方最高等级，技能满级、0 星、无魔符 */
  function hellEnemyTpls(allies) {
    const dex = (typeof GUIDE_DEX !== 'undefined') ? GUIDE_DEX.filter(d => !d.locked) : [];
    let maxLv = 1;
    allies.forEach(a => { if (a.side === 'ally' && a.level > maxLv) maxLv = a.level; });
    const pick = (pred, fb) => {
      const list = dex.filter(pred);
      const src = list.length ? list : [dex[fb % dex.length]];
      return src[Math.floor(rnd() * src.length) % src.length] || dex[0];
    };
    const a = pick(d => d.elements[0] === 'ancient' && d.elements[1] === 'holy', 0);
    const b = pick(d => d.elements[0] === 'ancient' && d.elements[1] === 'earth', 1);
    const c = pick(d => d.elements[0] === 'overlord', 2);
    const allyList = (allies || []).filter(x => x.side === 'ally');
    const myStars = allyList.reduce((m, x) => Math.max(m, x.stars || 0), 0);
    const recOf = (i) => {
      if (typeof PlayerState === 'undefined' || !PlayerState.equippedOf) return null;
      const a = allyList[i];
      if (!a) return null;
      const recs = PlayerState.equippedOf(a.name).filter(Boolean);
      return recs.length ? recs : null;
    };
    return [a, b, c].map((d, i) => ({
      name: d.name, title: '', level: maxLv, forceSkillLv: 6, forceStars: myStars,
      runeRecs: recOf(i),                       /* 与我方同位置的魔符配置一致 */
      elements: d.elements.slice(), crit: 10, avatarUrl: d.avatar
    }));
  }

  function randomEnemyTpl(index) {
    var dex = (typeof GUIDE_DEX !== 'undefined' && GUIDE_DEX.length)
      ? GUIDE_DEX.filter(function (d) { return !d.locked; })   /* 彩蛋角色不进敌方池 */
      : null;
    if (!dex) return null;
    var pick = dex[Math.floor(rnd() * dex.length) % dex.length];
    var rlv = ROGUE.enemyLevelOf(index);
    var isRogue = battleMode === 'rogue';
    var isHell = battleMode === 'hell';
    return {
      name: pick.name,
      title: '',
      level: isRogue ? rlv : (isHell ? hellLevel : enemyLevelOf(index)),
      forceStars: (isRogue || isHell) ? 0 : undefined,
      forceSkillLv: isHell ? 6 : undefined,
      runeRecs: null,
      rogueSkillLv: isRogue ? ROGUE.enemySkillLv(rlv) : undefined,
      elements: pick.elements.slice(),
      crit: 10,
      avatarUrl: pick.avatar
    };
  }

  /* 车轮战计数器：spawned = 已上场过的敌人总数，kills = 已击杀数 */
  let spawned = 3;
  let kills = 0;

  /* 补位：同一个槽位换成新的敌人，返回新角色 */
  async function respawn(st, dead) {
    if (st.over || st.token !== token) return;
    spawned += 1;
    kills += 1;
    st.kills = kills;
    /* 繁育机会：三种模式通用，每个敌人 10% */
    if (typeof PlayerState !== 'undefined' && PlayerState.addBreedChance && rnd() < BREED_DROP) {
      const left = PlayerState.addBreedChance(1);
      PlayerState.save();
      UI.log('　<span class="tag-turn">★</span> 获得 <b>1</b> 次繁育机会（共 ' + left + ' 次）', 'log-sys');
    }                                               /* 先记账，肉鸽/地狱也要算击杀 */
   /* 经典 / 地狱：达到击杀目标即通关 */
   const clearNeed = CLEAR_KILLS[battleMode];
   if (clearNeed && kills >= clearNeed) {
     st.over = true;
     st.phase = 'over';
     st.result = 'win';
     UI.log('　<span class="tag-turn">◆</span> 击破 ' + kills + ' 个敌人，通关！', 'log-sys');
     return;
   }

    /* 地狱也有补位，规则与经典一致 */
    if (battleMode === 'rogue') {
      await rogueOnKill(st);                                          /* 肉鸽：加经验、可能升级 */
      if (st.over || st.token !== token) return;                      /* 打通 30 个就结束，否则继续补位 */
    }
    /* 经典与肉鸽都会补位，继续往下走 */
    const tpl = randomEnemyTpl(spawned);
    if (!tpl) return;
    const fresh = makeChar(tpl, 'enemy', dead.slot);
    fresh.uid = dead.uid;                    /* 复用槽位 uid */

    const idx = st.chars.indexOf(dead);
    if (idx >= 0) st.chars[idx] = fresh;
    st.byUid[fresh.uid] = fresh;

    UI.rebuildChar(st, fresh);
    UI.log('　<span class="tag-turn">援军</span> ' + nameHtml(fresh) +
      ' 顶了上来（Lv.' + fresh.level + '）　·　已击杀 ' + kills, 'log-sys');
    await sleep(220);
  }

  /* 玩家当前阵容（由角色选择界面传入，不传就沿用上一次 / 默认队伍） */
  let teamTpls = null;
  let battleMode = 'classic';
  let hellLevel = 1;
  let rogueExp = 0;
  let rogueLevel = 5;

  function init(team, mode) {
    token += 1;
    battleMode = mode || 'classic';
    resolver = null;

    if (team && team.length) {
      teamTpls = team.map((c) => ({
        name: c.name,
        title: c.title || '',
        level: battleMode === 'rogue' ? ROGUE.START_LEVEL : (c.level || 100),
        forceStars: battleMode === 'rogue' ? 0 : undefined,
        rogueSkillLv: battleMode === 'rogue' ? 0 : undefined,
        elements: (c.elements || []).slice(),
        crit: 10,
        avatarUrl: c.avatarUrl || c.avatar || ''
      }));
    }

    const chars = [];
    const playerSrc = teamTpls || PLAYER_TEAM;
    playerSrc.forEach((t, i) => chars.push(makeChar(t, 'ally', i)));

    /* 敌方开局 3 个都是 10 级（第 1~3 个上场的敌人） */
    spawned = 3;
    kills = 0;
    if (battleMode === 'hell') {
      /* 地狱 = 经典规则 + 敌人等级始终等于我方平均等级、技能满级、0 星无魔符 */
      const allies = chars.filter((c) => c.side === 'ally');
      const sum = allies.reduce((a, c) => a + (c.level || 1), 0);
      hellLevel = Math.max(1, Math.round(sum / Math.max(1, allies.length)));
      for (let i = 0; i < 3; i++) chars.push(makeChar(randomEnemyTpl(i + 1), 'enemy', i));
    } else {
      for (let i = 0; i < 3; i++) {
        chars.push(makeChar(randomEnemyTpl(i + 1), 'enemy', i));
      }
    }

    const byUid = {};
    chars.forEach((c) => { byUid[c.uid] = c; });

    S = {
      chars,
      byUid,
      order: ORDER.slice(),
      turnIndex: -1,
      round: 1,
      activeUid: null,
      phase: 'idle',
      over: false,
      result: null,
      pendingCard: null,
      auto: autoPlay,
      stats: { ally: { dmg: 0 }, enemy: { dmg: 0 }, byUid: {} },
      kills,
      reward: 0,
      token,
    };

    if (battleMode === 'rogue') {
      rogueExp = 0;
      rogueLevel = ROGUE.START_LEVEL;
      if (typeof RogueUI !== 'undefined') { RogueUI.init(); RogueUI.showBar(true); RogueUI.setExp(0, ROGUE.EXP_PER_LEVEL, rogueLevel); }
    } else if (typeof RogueUI !== 'undefined') {
      RogueUI.showBar(false);
    }

    UI.build(S);
    run(S);
  }

  /* ================= 玩家输入接口 ================= */
  /* 有嘲讽时，敌方技能只能选带嘲讽的目标 */
  function tauntedFoes(st, actor) {
    const foes = aliveOf(st, other(actor.side));
    const t = foes.filter((f) => statusOf(f, 'taunt'));
    return t.length ? t : null;
  }

  function validTargets(actor, skill) {
    const foes = tauntedFoes(S, actor) || aliveOf(S, other(actor.side));
    if (skill.side === 'enemy') return foes;
    /* 辅助技能：友方 = 正常强化；敌方 = 只当普通攻击 */
    return aliveOf(S, actor.side).concat(foes);
  }

  function commit(skill, target) {
    const res = resolver;
    resolver = null;
    if (!S) return;
    S.pendingCard = null;
    UI.clearTargets();
    if (res) res({ skill, target });
  }

  function chooseCard(index) {
    if (!S || S.phase !== 'awaiting') return;

    /* 再次点击同一张卡 = 取消 */
    if (S.pendingCard === index) { cancelCard(); return; }

    const actor = S.byUid[S.activeUid];
    if (!actor) return;
    const skill = actor.skills[index];
    if (!skill) return;

    const targets = validTargets(actor, skill);
    if (!targets.length) return;
    if (targets.length === 1) {
      S.pendingCard = null;
      commit(skill, targets[0]);
      return;
    }

    S.pendingCard = index;
    UI.showTargets(actor, skill, targets);
  }

  function chooseTarget(uid) {
    if (!S || S.phase !== 'awaiting' || S.pendingCard === null) return;
    const actor = S.byUid[S.activeUid];
    const skill = actor && actor.skills[S.pendingCard];
    const target = S.byUid[uid];
    if (!skill || !target) return;
    if (validTargets(actor, skill).indexOf(target) < 0) return;
    commit(skill, target);
  }

  function cancelCard() {
    if (!S || S.pendingCard === null) return;
    S.pendingCard = null;
    UI.clearTargets();
    UI.setHint('你的回合　·　选择一张技能卡（按 1 / 2 / 3）', true);
  }

  function setAuto(v) {
    autoPlay = !!v;
    if (S) {
      S.auto = autoPlay;
      if (autoPlay && S.phase === 'awaiting' && S.pendingCard !== null) cancelCard();
    }
    return autoPlay;
  }

  return {
    init,
    chooseCard,
    chooseTarget,
    cancelCard,
    setAuto,
    isAuto: () => autoPlay,
    setTimeScale: (v) => { TS = v; },
    setSeed: setSeed,
    quit: quit,
    getState: () => S,
  };
})();
