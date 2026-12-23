/* =========================================================
 * 元素表
 *
 * 当前上场 16 个元素，包含传奇、原初与棱晶。
 * 克制关系见文件下方的 ELEMENT_STRONG / ELEMENT_WEAK（来自「元素克制表.txt」）：
 *   技能元素 打 目标主元素：
 *     目标是该技能的「有力元素」 → ×1.5
 *     目标是该技能的「无力元素」 → ×0.5
 *     其它                      → ×1
 * ========================================================= */
const ELEMENTS = {
  legend: {
    id: 'legend', name: '传奇', color: '#cc78ff', light: '#f5dbff', dark: '#70259e',
    desc: '标记敌人，迎击来袭者',
    icon: ['.########.','..#....#..','..##..##..','...####...','....##....','...####...','..##..##..','..#....#..','...#..#...','....##....'],
  },
  primal: {
    id: 'primal', name: '原初', color: '#70e8d8', light: '#d2fff7', dark: '#187866',
    desc: '提升友军伤害，受击时有机会眩晕敌人',
    icon: ['...####...','..######..','.##....##.','.#......#.','##.#..#.##','##.#..#.##','.#..##..#.','..#....#..','...####...','..........'],
  },
  prism: {
    id: 'prism', name: '棱晶', color: '#9caaff', light: '#e4ecff', dark: '#5049aa',
    desc: '碎片波及敌群，强化持续伤害',
    icon: ['...####...','..#....#..','.#..##..#.','#..#..#..#','#.#....#.#','#.#....#.#','#..#..#..#','.#..##..#.','..#....#..','...####...'],
  },
  holy: {
    id: 'holy', name: '神圣',
    color: '#ffe066', light: '#fffbe0', dark: '#7a5f10',
    desc: '治疗、护盾与审判之光',
    icon: [
      '..######..',
      '.#..##..#.',
      '#...##...#',
      '#...##...#',
      '#.######.#',
      '#...##...#',
      '#...##...#',
      '.#..##..#.',
      '..######..',
      '..........',
    ],
  },
  ancient: {
    id: 'ancient', name: '古代',
    color: '#c9a06a', light: '#f0d9b5', dark: '#5e4326',
    desc: '坚不可摧的远古造物',
    icon: [
      '....##....',
      '...####...',
      '..##..##..',
      '..##..##..',
      '.########.',
      '.##.##.##.',
      '##########',
      '#........#',
      '##########',
      '..........',
    ],
  },
  overlord: {
    id: 'overlord', name: '霸主',
    color: '#e2453a', light: '#ff9a8f', dark: '#671410',
    desc: '以威压统御战场',
    icon: [
      '#........#',
      '##..##..##',
      '###.##.###',
      '##########',
      '##########',
      '#.#.##.#.#',
      '##########',
      '#........#',
      '##########',
      '..........',
    ],
  },
  grass: {
    id: 'grass', name: '草',
    color: '#6ddc6a', light: '#c8ffc2', dark: '#1f5a1e',
    desc: '生生不息，毒与治愈',
    icon: [
      '......###.',
      '....#####.',
      '...######.',
      '..#######.',
      '.#######..',
      '.######...',
      '..####....',
      '.####.....',
      '###.......',
      '..........',
    ],
  },
  fire: {
    id: 'fire', name: '火',
    color: '#ff8a3d', light: '#ffd0a8', dark: '#6b2a08',
    desc: '灼烧一切的高温',
    icon: [
      '....##....',
      '...####...',
      '..#.##.#..',
      '.###..###.',
      '.########.',
      '##.####.##',
      '.########.',
      '.########.',
      '..######..',
      '...####...',
    ],
  },
  water: {
    id: 'water', name: '水',
    color: '#4fb8ff', light: '#c5ecff', dark: '#0d3f66',
    desc: '治愈之流与刺骨寒意',
    icon: [
      '....##....',
      '...####...',
      '...####...',
      '..######..',
      '##########',
      '##########',
      '##########',
      '.########.',
      '..######..',
      '..........',
    ],
  },
  electric: {
    id: 'electric', name: '电',
    color: '#ffe93b', light: '#fffdc0', dark: '#6b5c00',
    desc: '连锁的雷霆与麻痹',
    icon: [
      '.....###..',
      '....###...',
      '...###....',
      '..###.....',
      '.#######..',
      '...####...',
      '..###.....',
      '.###......',
      '##........',
      '..........',
    ],
  },
  dark: {
    id: 'dark', name: '暗',
    color: '#a76bff', light: '#dcc4ff', dark: '#3d1a6b',
    desc: '侵蚀、汲取与夜幕',
    icon: [
      '...####...',
      '..####....',
      '.####.....',
      '.###......',
      '.###......',
      '.###......',
      '.####.....',
      '..####....',
      '...####...',
      '..........',
    ],
  },
  light: {
    id: 'light', name: '光',
    color: '#9ff4ff', light: '#f0ffff', dark: '#1c5f70',
    desc: '贯穿战场的纯白光束',
    icon: [
      '....##....',
      '#...##...#',
      '##..##..##',
      '..######..',
      '##########',
      '..######..',
      '##..##..##',
      '#...##...#',
      '....##....',
      '..........',
    ],
  },
  void: {
    id: 'void', name: '虚空',
    color: '#8b7bff', light: '#d8d2ff', dark: '#241a52',
    desc: '吞噬规则的空洞',
    icon: [
      '..######..',
      '.##....##.',
      '##......##',
      '#..####..#',
      '#..#..#..#',
      '#..####..#',
      '##......##',
      '.##....##.',
      '..######..',
      '..........',
    ],
  },
  earth: {
    id: 'earth', name: '大地',
    color: '#b4855a', light: '#e8cfa8', dark: '#4a2f16',
    desc: '厚重的大地与岩层',
    icon: [
      '....##....',
      '...####...',
      '..##..##..',
      '..##..##..',
      '.########.',
      '.##.##.##.',
      '##########',
      '#........#',
      '##########',
      '..........',
    ],
  },
  breeze: {
    id: 'breeze', name: '微风',
    color: '#8fe3d0', light: '#e2fffa', dark: '#2c6b62',
    desc: '迅捷的顺风与护佑',
    icon: [
      '..........',
      '..######..',
      '.##....##.',
      '##..##..##',
      '##..###.##',
      '##...##..#',
      '.##....##.',
      '..######..',
      '..........',
      '..........',
    ],
  },
  steel: {
    id: 'steel', name: '钢铁',
    color: '#b8c4d4', light: '#f0f4ff', dark: '#4a5468',
    desc: '无坚不摧的钢铁之躯',
    icon: [
      '##########',
      '##########',
      '##.####.##',
      '##.####.##',
      '##########',
      '.########.',
      '.########.',
      '..######..',
      '...####...',
      '....##....',
    ],
  },
};

/* =========================================================
 * 元素图标（从「元素图标汇总.png」切出来的单图）
 * ========================================================= */
const ELEMENT_ICON_IMAGES = {
  holy: 'assets/icons/holy.png',
  ancient: 'assets/icons/ancient.png',
  overlord: 'assets/icons/overlord.png',
  legend: 'assets/icons/legend.png',
  primal: 'assets/icons/primal.png',
  prism: 'assets/icons/prism.png',
  grass: 'assets/icons/grass.png',
  fire: 'assets/icons/fire.png',
  water: 'assets/icons/water.png',
  electric: 'assets/icons/electric.png',
  dark: 'assets/icons/dark.png',
  light: 'assets/icons/light.png',
  void: 'assets/icons/void.png',
  breeze: 'assets/icons/breeze.png',
  steel: 'assets/icons/steel.png',
  earth: 'assets/icons/earth.png',
};

/* =========================================================
 * 技能卡面贴图（assets/cards/*.png）
 * ========================================================= */
const ELEMENT_CARD_IMAGES = {
  holy: 'assets/cards/holy.png',
  ancient: 'assets/cards/ancient.png',
  overlord: 'assets/cards/overlord.png',
  legend: 'assets/cards/legend.png',
  primal: 'assets/cards/primal.png',
  prism: 'assets/cards/prism.png',
  grass: 'assets/cards/grass.png',
  fire: 'assets/cards/fire.png?v=177',
  water: 'assets/cards/water.png?v=177',
  electric: 'assets/cards/electric.png?v=177',
  dark: 'assets/cards/dark.png',
  light: 'assets/cards/light.png',
  void: 'assets/cards/void.png',
  breeze: 'assets/cards/breeze.png',
  steel: 'assets/cards/steel.png?v=177',
  earth: 'assets/cards/earth.png?v=177',
};

Object.keys(ELEMENT_ICON_IMAGES).forEach((el) => {
  if (ELEMENTS[el]) ELEMENT_ICON_IMAGES[el] += '?v=178';
  if (ELEMENTS[el]) ELEMENTS[el].iconUrl = ELEMENT_ICON_IMAGES[el];
});
Object.keys(ELEMENT_CARD_IMAGES).forEach((el) => {
  if (ELEMENTS[el]) ELEMENTS[el].cardImage = ELEMENT_CARD_IMAGES[el];
});

/* 元素固定顺序（用于图鉴 / 调试） */
const ELEMENT_ORDER = [
  'holy', 'ancient', 'overlord', 'legend', 'primal', 'prism', 'grass', 'fire', 'water',
  'electric', 'dark', 'light', 'void', 'breeze', 'steel', 'earth',
];

/* =========================================================
 * 元素克制（严格按「元素克制表.txt」）
 *
 * ========================================================= */
const ELEMENT_STRONG = {
  fire: ['breeze', 'primal'],
  breeze: ['earth', 'primal'],
  earth: ['water', 'prism', 'primal'],
  water: ['fire', 'primal'],
  grass: ['void', 'primal'],
  steel: ['grass', 'prism', 'primal'],
  electric: ['steel', 'prism', 'primal'],
  void: ['electric', 'primal'],
  light: ['breeze', 'earth', 'electric', 'primal'],
  dark: ['fire', 'water', 'grass', 'primal'],
  ancient: ['breeze', 'grass', 'light', 'dark', 'primal'],
  holy: ['fire', 'earth', 'light', 'dark', 'primal'],
  overlord: ['primal'],
  legend: ['light', 'dark', 'primal', 'overlord'],
  primal: ['fire', 'breeze', 'earth', 'water', 'grass', 'steel', 'electric', 'void', 'dark', 'light', 'prism', 'legend', 'holy', 'ancient', 'overlord'],
  prism: ['fire', 'primal', 'holy', 'ancient'],
};

const ELEMENT_WEAK = {
  fire: ['fire', 'electric', 'ancient', 'prism'],
  breeze: ['breeze', 'void'],
  earth: ['earth', 'steel'],
  water: ['water', 'grass'],
  grass: ['grass', 'light'],
  steel: ['steel', 'dark', 'ancient'],
  electric: ['electric', 'dark'],
  void: ['void', 'breeze'],
  light: ['light', 'prism'],
  dark: ['dark', 'prism'],
  ancient: ['overlord', 'prism'],
  holy: ['overlord', 'prism'],
  overlord: [],
  legend: ['prism'],
  primal: ['primal'],
  prism: ['grass', 'light', 'dark', 'prism'],
};

function inList(list, v) {
  for (var i = 0; i < list.length; i++) if (list[i] === v) return true;
  return false;
}

/** 技能元素 打 目标主元素：1.5 / 1 / 0.5 */
function elementMatchup(atkElement, defElement) {
  if (!atkElement || !defElement) return 1;
  if (inList(ELEMENT_STRONG[atkElement] || [], defElement)) return 1.5;
  if (inList(ELEMENT_WEAK[atkElement] || [], defElement)) return 0.5;
  return 1;
}

function matchupLabel(m) {
  return m > 1 ? '克制' : m < 1 ? '被克' : '均势';
}

/** 给 tooltip 用 */
function elementBeats(el) {
  return (ELEMENT_STRONG[el] || []).slice();
}
function elementBeatenBy(el) {
  return (ELEMENT_WEAK[el] || []).slice();
}
function elementNames(list) {
  return list.map(function (e) { return ELEMENTS[e] ? ELEMENTS[e].name : e; }).join(' ');
}

/** 大数字缩写：20566463673 → 20.57b（单位 k/m/b/t/q） */
function fmtNum(n) {
  n = Math.round(n);
  var neg = n < 0;
  if (neg) n = -n;
  var UNITS = [[1e15, 'q'], [1e12, 't'], [1e9, 'b'], [1e6, 'm'], [1e3, 'k']];
  var out = String(n);
  for (var i = 0; i < UNITS.length; i++) {
    if (n < UNITS[i][0]) continue;
    var idx = i;
    var v = n / UNITS[idx][0];
    /* 999.6k 这种进位成 1m，避免出现 1000k */
    if (v >= 999.5 && idx > 0) { idx -= 1; v = n / UNITS[idx][0]; }
    var d = v >= 100 ? 0 : (v >= 10 ? 1 : 2);
    var txt = v.toFixed(d);
    if (txt.indexOf('.') >= 0) txt = txt.replace(/0+$/, '').replace(/\.$/, '');
    out = txt + UNITS[idx][1];
    break;
  }
  return neg ? '-' + out : out;
}
