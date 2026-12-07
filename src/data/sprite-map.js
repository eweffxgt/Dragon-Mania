/* 自动生成：头像 51x57 原样 1:1；全身 300px 百分比裁切 */
const SPRITE = {
  AVATAR: { url: 'assets/avatar-sheet.png', cols: 7, rows: 5, cw: 51, ch: 57 },
  FULL: { url: 'assets/full-sheet.png', cols: 6, rows: 6 },
  avatar: {"aoya":[0,0],"bahajier":[1,0],"blank":[2,0],"bokara":[3,0],"city":[4,0],"enluojia":[5,0],"fulanggeluosi":[6,0],"fuluosike":[0,1],"geluomu":[1,1],"huangjinliuming":[2,1],"kaijiahuan":[3,1],"kusu":[4,1],"ladina":[5,1],"laiske":[6,1],"lieyanweinisi":[0,2],"luzila":[1,2],"migela":[2,2],"nier":[3,2],"prism":[4,2],"suoerdeng":[5,2],"wenqiu":[6,2],"wumubula":[0,3],"yiao":[1,3],"yikesi":[2,3],"zhaohui_yang":[3,3],"zhaohui_yin":[4,3],"zuoerto":[5,3],"lieyan":[6,3],"weifeng":[0,4],"yanwu":[1,4],"momotu":[2,4],"bowili":[3,4],"falisa":[4,4],"wuyan":[5,4]},
  full: {"aoya":[0,0],"bahajier":[1,0],"blank":[2,0],"bokara":[3,0],"city":[4,0],"enluojia":[5,0],"fulanggeluosi":[0,1],"fuluosike":[1,1],"geluomu":[2,1],"huangjinliuming":[3,1],"kaijiahuan":[4,1],"kusu":[5,1],"ladina":[0,2],"laiske":[1,2],"lieyanweinisi":[2,2],"luzila":[3,2],"migela":[4,2],"nier":[5,2],"prism":[0,3],"suoerdeng":[1,3],"wenqiu":[2,3],"wumubula":[3,3],"yiao":[4,3],"yikesi":[5,3],"zhaohui_yang":[0,4],"zhaohui_yin":[1,4],"zuoerto":[2,4],"lieyan":[3,4],"weifeng":[4,4],"yanwu":[5,4],"momotu":[0,5],"bowili":[1,5],"falisa":[2,5],"wuyan":[3,5]}
};

function spriteName(path) {
  if (!path) return 'blank';
  var m = String(path).match(/([^\/\\]+)\.png$/);
  return m ? m[1] : 'blank';
}

/* 全身：百分比裁切（300px 格子，显示尺寸远小于格子，看不出差别） */
function spriteTagFull(path, cls, extraStyle) {
  var name = spriteName(path), f = SPRITE.FULL, pos = SPRITE.full[name] || [0, 0];
  return '<span class="sprite ' + (cls || '') + '" style="' +
    'background-image:url(' + f.url + ');' +
    'background-size:' + (f.cols * 100) + '% ' + (f.rows * 100) + '%;' +
    'background-position:' + (-pos[0] * 100 / f.cols) + '% ' + (-pos[1] * 100 / f.rows) + '%;' +
    (extraStyle || '') + '"></span>';
}

/* 头像：外层裁切 + 内层整图按格子数放大，浏览器只做一次缩放（和合并前一致） */
function spriteTag(kind, path, cls, extraStyle) {
  if (kind === 'full') return spriteTagFull(path, cls, extraStyle);
  var a = SPRITE.AVATAR, name = spriteName(path), pos = SPRITE.avatar[name] || SPRITE.avatar.blank || [0, 0];
  var tx = pos[0] * 100 / a.cols, ty = pos[1] * 100 / a.rows;
  return '<span class="sprite ' + (cls || '') + '" style="' +
    (extraStyle || '') + '">' +
    '<img src="' + a.url + '" alt="" style="width:' + a.cols * 100 + '%;height:' + a.rows * 100 +
    '%;transform:translate(-' + tx + '%,-' + ty + '%)">' +
    '</span>';
}
