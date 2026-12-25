/* 自动生成：精灵图行列顺序（运行时按名字算坐标，避免映射错位） */
const SPRITE = {
  AVATAR: { url: 'assets/avatar-sheet.png?v=181', cols: 7, rows: 7 },
  FULL: { url: 'assets/full-sheet.png?v=181', cols: 6, rows: 8 },
  AVATAR_ORDER: ["aoya", "bahajier", "blank", "bokara", "city", "enluojia", "fulanggeluosi", "fuluosike", "geluomu", "huangjinliuming", "kaijiahuan", "kusu", "ladina", "laiske", "lieyanweinisi", "luzila", "migela", "nier", "prism", "suoerdeng", "wenqiu", "wumubula", "yiao", "yikesi", "zhaohui_yang", "zhaohui_yin", "zuoerto", "lieyan", "weifeng", "yanwu", "momotu", "bowili", "falisa", "wuyan", "mifeng", "tuling", "huoqiu", "huoxiyi", "rongyan", "anyingyuanzun", "chenai", "jianzhu", "lieyanfaboer", "sailesituoer"],
  FULL_ORDER: ["aoya", "bahajier", "blank", "bokara", "city", "enluojia", "fulanggeluosi", "fuluosike", "geluomu", "huangjinliuming", "kaijiahuan", "kusu", "ladina", "laiske", "lieyanweinisi", "luzila", "migela", "nier", "prism", "suoerdeng", "wenqiu", "wumubula", "yiao", "yikesi", "zhaohui_yang", "zhaohui_yin", "zuoerto", "lieyan", "weifeng", "yanwu", "momotu", "bowili", "falisa", "wuyan", "mifeng", "tuling", "huoqiu", "huoxiyi", "rongyan", "anyingyuanzun", "chenai", "jianzhu", "lieyanfaboer", "sailesituoer"]
};

/* 名字 -> [列, 行] */
function spritePos(kind, name) {
  var order = kind === 'full' ? SPRITE.FULL_ORDER : SPRITE.AVATAR_ORDER;
  var cols = kind === 'full' ? SPRITE.FULL.cols : SPRITE.AVATAR.cols;
  var i = order.indexOf(name);
  if (i < 0) i = order.indexOf('blank');
  if (i < 0) return [0, 0];
  return [i % cols, Math.floor(i / cols)];
}

function spriteName(path) {
  if (!path) return 'blank';
  var m = String(path).match(/([^\/\\]+)\.png$/);
  return m ? m[1] : 'blank';
}

/* 全身：与头像同一套机制——从精灵图 1:1 裁到 canvas，CSS 缩放显示 */
function spriteTagFull(path, cls, extraStyle) {
  return '<canvas class="sprite-full ' + (cls || '') + '" data-full="' + spriteName(path) + '" ' +
    'width="450" height="450" style="' + (extraStyle || '') + '"></canvas>';
}

/* 头像：裁到 canvas（1:1），由 CSS 缩放，等同合并前的独立 img */
function spriteTag(kind, path, cls, extraStyle) {
  if (kind === 'full') return spriteTagFull(path, cls, extraStyle);
  return '<canvas class="sprite-ava ' + (cls || '') + '" data-ava="' + spriteName(path) + '" ' +
    'width="144" height="160" style="' + (extraStyle || '') + '"></canvas>';
}

(function initFullSheet() {
  var img = new Image(), ready = false;
  function paint() {
    if (!ready) return;
    var list = document.querySelectorAll('canvas.sprite-full[data-full]');
    for (var i = 0; i < list.length; i++) {
      var cv = list[i];
      if (cv.getAttribute('data-painted')) continue;
      var pos = spritePos('full', cv.getAttribute('data-full'));
      var ctx = cv.getContext('2d');
      if (!ctx) continue;
      ctx.drawImage(img, pos[0] * 450, pos[1] * 450, 450, 450, 0, 0, 450, 450);
      cv.setAttribute('data-painted', '1');
    }
  }
  img.onload = function () { ready = true; paint(); };
  img.src = SPRITE.FULL.url;
  if (window.MutationObserver) new MutationObserver(paint).observe(document.documentElement, { childList: true, subtree: true });
  else setInterval(paint, 300);
})();

(function initSheets() {
  var img = new Image(), ready = false;
  function paint() {
    if (!ready) return;
    var list = document.querySelectorAll('canvas.sprite-ava[data-ava]');
    for (var i = 0; i < list.length; i++) {
      var cv = list[i];
      if (cv.getAttribute('data-painted')) continue;
      var pos = spritePos('avatar', cv.getAttribute('data-ava'));
      var ctx = cv.getContext('2d');
      if (!ctx) continue;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, pos[0] * 144, pos[1] * 160, 144, 160, 0, 0, 144, 160);
      cv.setAttribute('data-painted', '1');
    }
  }
  img.onload = function () { ready = true; paint(); };
  img.src = SPRITE.AVATAR.url;
  if (window.MutationObserver) new MutationObserver(paint).observe(document.documentElement, { childList: true, subtree: true });
  else setInterval(paint, 300);
})();

