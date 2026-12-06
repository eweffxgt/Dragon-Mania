/* 自动生成：头像 71x79（= 成品框尺寸）1:1；全身沿用百分比 */
const SPRITE = {
  AVATAR: { url: 'assets/avatar-sheet.png', cols: 7, rows: 5, cw: 71, ch: 79 },
  avatar: {"aoya":[0,0],"bahajier":[1,0],"blank":[2,0],"bokara":[3,0],"city":[4,0],"enluojia":[5,0],"fulanggeluosi":[6,0],"fuluosike":[0,1],"geluomu":[1,1],"huangjinliuming":[2,1],"kaijiahuan":[3,1],"kusu":[4,1],"ladina":[5,1],"laiske":[6,1],"lieyanweinisi":[0,2],"luzila":[1,2],"migela":[2,2],"nier":[3,2],"prism":[4,2],"suoerdeng":[5,2],"wenqiu":[6,2],"wumubula":[0,3],"yiao":[1,3],"yikesi":[2,3],"zhaohui_yang":[3,3],"zhaohui_yin":[4,3],"zuoerto":[5,3],"lieyan":[6,3],"weifeng":[0,4],"yanwu":[1,4],"momotu":[2,4],"bowili":[3,4],"falisa":[4,4],"wuyan":[5,4]}
};

function spriteName(path) {
  if (!path) return 'blank';
  var m = String(path).match(/([^\/\\]+)\.png$/);
  return m ? m[1] : 'blank';
}

/* 全身：沿用原来的百分比裁切 */
function spriteTagFull(path, cls, extraStyle) {
  var name = spriteName(path);
  var map = SPRITE.full || {}, pos = map[name] || [0, 0];
  var cols = SPRITE.FULL_COLS || 6, rows = SPRITE.FULL_ROWS || 6;
  return '<span class="sprite ' + (cls || '') + '" style="' +
    'background-image:url(assets/full-sheet.png);' +
    'background-size:' + (cols * 100) + '% ' + (rows * 100) + '%;' +
    'background-position:' + (-pos[0] * 100 / cols) + '% ' + (-pos[1] * 100 / rows) + '%;' +
    (extraStyle || '') + '"></span>';
}

/* 头像：格子 = 成品框尺寸，像素坐标定位，1:1 铺满 */
function spriteTag(kind, path, cls, extraStyle) {
  if (kind === 'full') return spriteTagFull(path, cls, extraStyle);
  var a = SPRITE.AVATAR, name = spriteName(path);
  var ap = SPRITE.avatar[name] || SPRITE.avatar.blank || [0, 0];
  return '<span class="sprite ' + (cls || '') + '" style="' +
    'width:' + a.cw + 'px;height:' + a.ch + 'px;' +
    'background-image:url(' + a.url + ');' +
    'background-size:' + (a.cols * a.cw) + 'px ' + (a.rows * a.ch) + 'px;' +
    'background-position:' + (-ap[0] * a.cw) + 'px ' + (-ap[1] * a.ch) + 'px;' +
    (extraStyle || '') + '"></span>';
}
