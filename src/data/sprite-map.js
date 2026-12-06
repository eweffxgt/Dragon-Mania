/* 自动生成：精灵图映射（列, 行）。新增角色追加在末尾 */
const SPRITE = {
  FULL_COLS: 6, FULL_ROWS: 6, AVATAR_COLS: 7, AVATAR_ROWS: 5,
  full: {"aoya":[0,0],"bahajier":[1,0],"blank":[2,0],"bokara":[3,0],"city":[4,0],"enluojia":[5,0],"fulanggeluosi":[0,1],"fuluosike":[1,1],"geluomu":[2,1],"huangjinliuming":[3,1],"kaijiahuan":[4,1],"kusu":[5,1],"ladina":[0,2],"laiske":[1,2],"lieyanweinisi":[2,2],"luzila":[3,2],"migela":[4,2],"nier":[5,2],"prism":[0,3],"suoerdeng":[1,3],"wenqiu":[2,3],"wumubula":[3,3],"yiao":[4,3],"yikesi":[5,3],"zhaohui_yang":[0,4],"zhaohui_yin":[1,4],"zuoerto":[2,4],"lieyan":[3,4],"weifeng":[4,4],"yanwu":[5,4],"momotu":[0,5],"bowili":[1,5],"falisa":[2,5],"wuyan":[3,5]},
  avatar: {"aoya":[0,0],"bahajier":[1,0],"blank":[2,0],"bokara":[3,0],"city":[4,0],"enluojia":[5,0],"fulanggeluosi":[6,0],"fuluosike":[0,1],"geluomu":[1,1],"huangjinliuming":[2,1],"kaijiahuan":[3,1],"kusu":[4,1],"ladina":[5,1],"laiske":[6,1],"lieyanweinisi":[0,2],"luzila":[1,2],"migela":[2,2],"nier":[3,2],"prism":[4,2],"suoerdeng":[5,2],"wenqiu":[6,2],"wumubula":[0,3],"yiao":[1,3],"yikesi":[2,3],"zhaohui_yang":[3,3],"zhaohui_yin":[4,3],"zuoerto":[5,3],"lieyan":[6,3],"weifeng":[0,4],"yanwu":[1,4],"momotu":[2,4],"bowili":[3,4],"falisa":[4,4],"wuyan":[5,4]}
};
/* 生成精灵图裁切用的 HTML（外层裁切 + 内层位移，位移用 translate 更稳）
 * kind: 'full' | 'avatar'；name: 资源名（不含扩展名）；cls: 外层类名 */
function spriteHtml(kind, name, cls, extraStyle) {
  const map = kind === 'full' ? SPRITE.full : SPRITE.avatar;
  const cols = kind === 'full' ? SPRITE.FULL_COLS : SPRITE.AVATAR_COLS;
  const rows = kind === 'full' ? SPRITE.FULL_ROWS : SPRITE.AVATAR_ROWS;
  const sheet = kind === 'full' ? 'assets/full-sheet.png' : 'assets/avatar-sheet.png';
  const pos = map[name] || [0, 0];
  const tx = cols > 1 ? (100 * pos[0] / cols) : 0;
  const ty = rows > 1 ? (100 * pos[1] / rows) : 0;
  return '<span class="sprite ' + (cls || '') + '" style="' + (extraStyle || '') + '">' +
    '<img src="' + sheet + '" alt="" style="width:' + (cols * 100) + '%;height:' + (rows * 100) + '%;'
    + 'transform:translate(' + (-tx) + '%,' + (-ty) + '%)">' +
    '</span>';
}

function spriteName(path) {
  if (!path) return 'blank';
  var m = String(path).match(/([^\/\\]+)\.png$/);
  return m ? m[1] : 'blank';
}

function spriteTag(kind, path, cls, extraStyle) {
  return spriteHtml(kind, spriteName(path), cls, extraStyle);
}
