/* =========================================================
 * 图鉴数据（同时也是管理界面的角色表）
 *
 * 展示时按元素逐位排序，同一位置的空白优先。
 * avatar 指向 assets/avatars/ 下的原生 51×57 像素图，
 * full   指向 assets/full/ 下的 420×420 全身图。
 * level 是初始等级；血量 / 攻击按等级走成长曲线，
 * 1 级基础值见 src/data/stats.js。
 * ========================================================= */
const GUIDE_PER_PAGE = 16;

/* 图鉴/管理/选人的展示顺序：按主元素优先级 */
const ELEMENT_RANK = ['ancient', 'overlord', 'holy', 'legend', 'primal', 'prism', 'fire', 'breeze', 'earth',
                      'water', 'grass', 'steel', 'light', 'dark', 'void'];

function rankOfEl(el) {
  if (el == null || el === '') return -1;
  var i = ELEMENT_RANK.indexOf(el);
  return i < 0 ? 99 : i;
}

/* 逐位比较：第一元素相同比第二，第二相同比第三 */
function elemKey(d) {
  var e = (d && d.elements) || [];
  return [rankOfEl(e[0]), rankOfEl(e[1]), rankOfEl(e[2])];
}

/* 可见角色列表：按元素逐位排序 */
function guideSort(list) {
  var arr = list.slice();
  arr.sort(function (a, b) {
    var ka = elemKey(a), kb = elemKey(b);
    for (var i = 0; i < 3; i++) {
      if (ka[i] !== kb[i]) return ka[i] - kb[i];
    }
    return 0;
  });
  return arr;
}

/* 昭晦龙解锁后固定排在「烈焰龙」前一位 */
function placeZhaohui(list) {
  var isUnlocked = function (key) {
    return (typeof PlayerState !== 'undefined' && PlayerState.isUnlocked)
      ? PlayerState.isUnlocked(key) : false;
  };
  if (!isUnlocked('zhaohui')) return list;
  var z = null;
  var rest = [];
  for (var i = 0; i < list.length; i++) {
    if (list[i].locked === 'zhaohui') z = list[i]; else rest.push(list[i]);
  }
  if (!z) return list;
  var at = -1;
  for (var k = 0; k < rest.length; k++) {
    if (rest[k].name === '烈焰龙') { at = k; break; }
  }
  if (at < 0) at = 0;
  rest.splice(at, 0, z);
  return rest;
}

/* 可见角色列表：未解锁的彩蛋角色被过滤，解锁后排到第一位 */
/* 含未解锁角色（图鉴用，暗沉显示） */
function GUIDE_LIST_ALL() {
  var isUnlocked = function (key) {
    return (typeof PlayerState !== 'undefined' && PlayerState.isUnlocked)
      ? PlayerState.isUnlocked(key) : false;
  };
  var list = guideSort(GUIDE_DEX.slice());
  var unlocked = list.filter(function (d) { return !d.locked || isUnlocked(d.locked); });
  var locked = list.filter(function (d) { return d.locked && !isUnlocked(d.locked); });
  return placeZhaohui(unlocked).concat(locked);
}

function GUIDE_LIST() {
  var isUnlocked = function (key) {
    return (typeof PlayerState !== 'undefined' && PlayerState.isUnlocked)
      ? PlayerState.isUnlocked(key) : false;
  };
  var list = GUIDE_DEX.filter(function (d) { return !d.locked || isUnlocked(d.locked); });
  list = guideSort(list);
  /* 昭晦龙插到烈焰龙前一位，其余按元素排序 */
  return placeZhaohui(list);
}

const GUIDE_DEX = [
  { name: '奥亚龙',       elements: ['ancient', 'holy', 'fire'],       avatar: 'assets/avatars/aoya.png',            full: 'assets/full/aoya.png',            level: 10 },
  { name: '巴哈吉尔龙',   elements: ['ancient', 'holy', 'water'],      avatar: 'assets/avatars/bahajier.png',        full: 'assets/full/bahajier.png',        level: 10 },
  { name: '博卡拉龙',     elements: ['ancient', 'earth', 'fire'],      avatar: 'assets/avatars/bokara.png',          full: 'assets/full/bokara.png',          level: 10 },
  { name: '城市守护龙',   elements: ['overlord', 'legend', 'earth'],     avatar: 'assets/avatars/city.png',            full: 'assets/full/city.png',            level: 10 },
  { name: '恩罗加龙',     elements: ['ancient', 'holy', 'earth'],      avatar: 'assets/avatars/enluojia.png',        full: 'assets/full/enluojia.png',        level: 10 },
  { name: '弗朗格罗斯龙', elements: ['overlord', 'void', 'fire'],      avatar: 'assets/avatars/fulanggeluosi.png',   full: 'assets/full/fulanggeluosi.png',   level: 10 },
  { name: '弗洛斯克龙',   elements: ['ancient', 'holy', 'grass'],      avatar: 'assets/avatars/fuluosike.png',       full: 'assets/full/fuluosike.png',       level: 10 },
  { name: '格洛姆龙',     elements: ['ancient', 'holy', 'dark'],       avatar: 'assets/avatars/geluomu.png',         full: 'assets/full/geluomu.png',         level: 10 },
  { name: '黄金流明龙',   elements: ['overlord', 'light', 'electric'], avatar: 'assets/avatars/huangjinliuming.png', full: 'assets/full/huangjinliuming.png', level: 10 },
  { name: '铠甲幻龙',     elements: ['overlord', 'light', 'breeze'],   avatar: 'assets/avatars/kaijiahuan.png',      full: 'assets/full/kaijiahuan.png',      level: 10 },
  { name: '酷斯龙',       elements: ['ancient', 'holy', 'steel'],      avatar: 'assets/avatars/kusu.png',            full: 'assets/full/kusu.png',            level: 10 },
  { name: '拉帝纳龙',     elements: ['overlord', 'fire', 'void'],      avatar: 'assets/avatars/ladina.png',          full: 'assets/full/ladina.png',          level: 10 },
  { name: '莱斯克龙',     elements: ['ancient', 'holy', 'light'],      avatar: 'assets/avatars/laiske.png',          full: 'assets/full/laiske.png',          level: 10 },
  { name: '棱镜龙',       elements: ['overlord', 'void', 'light'],     avatar: 'assets/avatars/prism.png',           full: 'assets/full/prism.png',           level: 10 },
  { name: '烈焰韦尼斯龙', elements: ['overlord', 'electric', 'fire'],  avatar: 'assets/avatars/lieyanweinisi.png',   full: 'assets/full/lieyanweinisi.png',   level: 10 },
  { name: '卢兹拉龙',     elements: ['ancient', 'light', 'dark'],      avatar: 'assets/avatars/luzila.png',          full: 'assets/full/luzila.png',          level: 10 },
  { name: '米格拉龙',     elements: ['overlord', 'water', 'electric'], avatar: 'assets/avatars/migela.png',          full: 'assets/full/migela.png',          level: 10 },
  { name: '尼尔龙',       elements: ['ancient', 'holy', 'void'],       avatar: 'assets/avatars/nier.png',            full: 'assets/full/nier.png',            level: 10 },
  { name: '索尔登龙',     elements: ['ancient', 'earth', 'light'],     avatar: 'assets/avatars/suoerdeng.png',       full: 'assets/full/suoerdeng.png',       level: 10 },
  { name: '文丘龙',       elements: ['ancient', 'holy', 'breeze'],     avatar: 'assets/avatars/wenqiu.png',          full: 'assets/full/wenqiu.png',          level: 10 },
  { name: '乌姆布拉龙',   elements: ['overlord', 'fire', 'electric'],  avatar: 'assets/avatars/wumubula.png',        full: 'assets/full/wumubula.png',        level: 10 },
  { name: '伊奥斯加龙',   elements: ['ancient', 'fire', 'grass'],      avatar: 'assets/avatars/yiao.png',            full: 'assets/full/yiao.png',            level: 10 },
  { name: '伊克斯龙',     elements: ['ancient', 'electric', 'fire'],   avatar: 'assets/avatars/yikesi.png',          full: 'assets/full/yikesi.png',          level: 10 },
  { name: '佐尔托龙',     elements: ['ancient', 'holy', 'electric'],   avatar: 'assets/avatars/zuoerto.png',         full: 'assets/full/zuoerto.png',         level: 10 },
  /* 彩蛋角色：未解锁时不出现在任何界面，也不进敌方池 */
  { name: '昭晦龙', elements: ['ancient', 'holy', 'overlord'],
    avatar: 'assets/avatars/zhaohui_yang.png', full: 'assets/full/zhaohui_yang.png',
    avatarYin: 'assets/avatars/zhaohui_yin.png', fullYin: 'assets/full/zhaohui_yin.png',
    level: 10, locked: 'zhaohui' },
  { name: '烈焰龙', elements: ['fire'], avatar: 'assets/avatars/lieyan.png', full: 'assets/full/lieyan.png', level: 10 },
  { name: '微风龙', elements: ['breeze'], avatar: 'assets/avatars/weifeng.png', full: 'assets/full/weifeng.png', level: 10 },
  { name: '烟雾龙', elements: ['breeze', 'fire'], avatar: 'assets/avatars/yanwu.png', full: 'assets/full/yanwu.png', level: 10, locked: 'yanwu' },
  { name: '莫莫图龙', elements: ['ancient', 'water', 'earth'], avatar: 'assets/avatars/momotu.png', full: 'assets/full/momotu.png', level: 10 },
  { name: '波维利龙', elements: ['ancient', 'earth', 'breeze'], avatar: 'assets/avatars/bowili.png', full: 'assets/full/bowili.png', level: 10 },
  { name: '法利萨龙', elements: ['ancient', 'fire', 'steel'], avatar: 'assets/avatars/falisa.png', full: 'assets/full/falisa.png', level: 10 },
  { name: '雾焰龙', elements: ['ancient', 'fire', 'breeze'], avatar: 'assets/avatars/wuyan.png', full: 'assets/full/wuyan.png', level: 10 },
  { name: '蜜蜂龙', elements: ['fire', 'breeze'], avatar: 'assets/avatars/mifeng.png', full: 'assets/full/mifeng.png', level: 10, locked: 'mifeng' },
  { name: '土灵龙', elements: ['earth'], avatar: 'assets/avatars/tuling.png', full: 'assets/full/tuling.png', level: 10 },
  { name: '火球龙', elements: ['fire', 'breeze'], avatar: 'assets/avatars/huoqiu.png', full: 'assets/full/huoqiu.png', level: 10, locked: 'huoqiu' },
  { name: '火蜥蜴龙', elements: ['fire', 'earth'], avatar: 'assets/avatars/huoxiyi.png', full: 'assets/full/huoxiyi.png', level: 10, locked: 'huoxiyi' },
  { name: '熔岩龙', elements: ['earth', 'fire'], avatar: 'assets/avatars/rongyan.png', full: 'assets/full/rongyan.png', level: 10, locked: 'rongyan' },
  { name: '暗影元尊龙', elements: ['primal', 'dark', 'breeze'], avatar: 'assets/avatars/anyingyuanzun.png', full: 'assets/full/anyingyuanzun.png', level: 10 },
  { name: '尘埃龙', elements: ['breeze', 'earth'], avatar: 'assets/avatars/chenai.png', full: 'assets/full/chenai.png', level: 10, locked: 'chenai' },
  { name: '僭主龙', elements: ['overlord', 'legend', 'light'], avatar: 'assets/avatars/jianzhu.png', full: 'assets/full/jianzhu.png', level: 10 },
  { name: '烈焰法伯尔龙', elements: ['overlord', 'legend', 'fire'], avatar: 'assets/avatars/lieyanfaboer.png', full: 'assets/full/lieyanfaboer.png', level: 10 },
  { name: '赛勒斯托尔龙', elements: ['ancient', 'holy', 'prism'], avatar: 'assets/avatars/sailesituoer.png', full: 'assets/full/sailesituoer.png', level: 10 }
];

const GUIDE_BLANK_AVATAR = 'assets/avatars/blank.png';
const GUIDE_BLANK_FULL = 'assets/full/blank.png';
