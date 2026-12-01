/* =========================================================
 * 肉鸽模式：数值与卡池
 *
 * 规则（与策划确认）：
 *   初始 5 级、0 星、0 技能、0 魔符   局内成长不影响存档
 *   每杀 1 敌 +1 层经验，满 3 层升 1 级并三选一
 *   30 个敌人封顶
 *   敌人等级 5 起，每 4 个 +5，封顶 150
 *   敌人技能 min(6, floor(等级 / 20))
 *   金币 2 万 / 敌
 * ========================================================= */
const ROGUE = {
  START_LEVEL: 10,   /* 我方初始等级 */
  MAX_ENEMIES: 120,
  EXP_PER_LEVEL: 3,
  ENEMY_PER_STEP: 6,
  ENEMY_LEVEL_STEP: 3,
  ENEMY_CAP: 150,
  KILL_GOLD: 20000,

  /* 敌人等级：第 1~4 个 5 级，5~8 个 10 级 …… */
  /* 敌人等级：第 1~4 个 5 级，之后每 4 个 +5（与初始等级解耦） */
  ENEMY_START: 5,   /* 前 6 个 5 级，之后每 6 个 +3（8 / 11 / 14 …） */
  enemyLevelOf: function (index) {
    var n = Math.max(1, Math.floor(index));
    return Math.min(this.ENEMY_CAP, this.ENEMY_START + this.ENEMY_LEVEL_STEP * Math.floor((n - 1) / this.ENEMY_PER_STEP));
  },

  enemySkillLv: function (lv) {
    return Math.max(0, Math.min(6, Math.floor(lv / 20)));
  },

  /* 四种卡：强化型 / 魔符型 / 增益型 / 技能型
   * 每次从四种里去掉一种，剩下的三种各出一张 */
  TYPES: [
    { id: 'buff',  name: '强化型', img: 'assets/rogue-buff.png' },
    { id: 'rune',  name: '魔符型', img: 'assets/rogue-rune.png' },
    { id: 'boost', name: '增益型', img: 'assets/rogue-boost.png' },
    { id: 'skill', name: '技能型', img: 'assets/rogue-skill.png' }
  ],

  /* 三选一的抽取权重：三档 50 / 30 / 20 */
  TIERS: [50, 30, 20],
  /* 强化型：等级 +2/3/5 */
  UP_LEVEL: [2, 3, 5],
  /* 强化型：回复 20/50/100% */
  HEAL_PCT: [20, 50, 100],
  /* 技能型：+2/3/5 级 */
  SKILL_UP: [2, 3, 5],
  /* 增益型：持续 1/2/3 回合 */
  BUFF_TURNS: [1, 2, 3],
  /* 增益型可选技能（权重 10/40/40/10） */
  BUFF_SKILLS: [
    { element: 'holy',     name: '天降鸿福', weight: 10 },
    { element: 'earth',    name: '不破之石', weight: 40 },
    { element: 'steel',    name: '终极复仇', weight: 40 },
    { element: 'overlord', name: '坚韧不拔', weight: 10 }
  ],
  /* 魔符稀有度权重：传奇 2 / 史诗 8 / 稀有 20 / 优秀 30 / 普通 40 */
  RUNE_RARITY: [40, 30, 20, 8, 2],

  /* 按权重抽一个下标（weights 相加为 100） */
  rollTier: function () {
    var r = Math.random() * 100;
    var acc = 0;
    for (var i = 0; i < this.TIERS.length; i++) { acc += this.TIERS[i]; if (r < acc) return i; }
    return this.TIERS.length - 1;
  },

  rollBuffSkill: function () {
    var r = Math.random() * 100, acc = 0;
    for (var i = 0; i < this.BUFF_SKILLS.length; i++) {
      acc += this.BUFF_SKILLS[i].weight;
      if (r < acc) return this.BUFF_SKILLS[i];
    }
    return this.BUFF_SKILLS[1];
  },

  rollRuneRarity: function () {
    var r = Math.random() * 100, acc = 0;
    for (var i = 0; i < this.RUNE_RARITY.length; i++) {
      acc += this.RUNE_RARITY[i];
      if (r < acc) return i;
    }
    return 0;
  },

  /* 抽三种类型（排除一种），skill 型在技能全满时也排除 */
  drawTypes: function (skillAllMax) {
    var pool = this.TYPES.filter(function (t) { return !(t.id === 'skill' && skillAllMax); });
    if (pool.length <= 3) return pool.slice();
    /* 随机排除一种 */
    var drop = Math.floor(Math.random() * pool.length);
    return pool.filter(function (t, i) { return i !== drop; });
  }
};
