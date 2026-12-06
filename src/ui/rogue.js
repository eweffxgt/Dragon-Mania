/* =========================================================
 * 肉鸽模式 UI：顶部经验条 + 升级三选一
 *
 * 只负责显示，具体效果由 battle.js 调用 Rogue.applyCard 完成
 * ========================================================= */
const RogueUI = (function () {
  let barEl = null, fillEl = null, textEl = null, modalEl = null, listEl = null, tipEl = null;
  let resolver = null, pending = [];

  function el(id) { return document.getElementById(id); }

  function init() {
    barEl = el('rogueBar');
    fillEl = el('rogueFill');
    textEl = el('rogueText');
    modalEl = el('rogueModal');
    listEl = el('rogueCards');
    tipEl = el('rogueTip');
  }

  /* 显示/隐藏顶部经验条 */
  function showBar(on) {
    if (!barEl) init();
    if (barEl) barEl.classList.toggle('hidden', !on);
  }

  function setExp(exp, need, level) {
    if (!barEl) init();
    if (!barEl) return;
    const pct = Math.max(0, Math.min(100, (exp / need) * 100));
    if (fillEl) fillEl.style.width = pct + '%';
    if (textEl) textEl.textContent = 'Lv.' + level + '　经验 ' + exp + ' / ' + need;
  }

  /* 三选一：cards = [{type, title, desc, img}]，返回选中的下标 */
  function choose(cards) {
    if (!modalEl) init();
    if (!modalEl || !listEl) return Promise.resolve(0);
    listEl.innerHTML = '';
    if (tipEl) tipEl.textContent = '选择一张强化';
    cards.forEach(function (c, i) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rogue-card';
      b.innerHTML =
        '<span class="rc-img"><img src="assets/rogue-cards.png" alt="" style="transform:translateX(-' + (25 * (c.sprite || 0)) + '%)"></span>' +
        '<span class="rc-box-2"><b>' + c.title + '</b><i>' + c.desc + '</i><em>' + c.name + '</em></span>';
      b.addEventListener('click', function () {
        if (typeof Sfx !== 'undefined' && Sfx.select) Sfx.select();
        finish(i);
      });
      listEl.appendChild(b);
    });
    modalEl.classList.remove('hidden');
    return new Promise(function (res) { resolver = res; });
  }

  function finish(idx) {
    if (modalEl) modalEl.classList.add('hidden');
    const r = resolver;
    resolver = null;
    if (r) r(idx);
  }

  /* 需要指定目标角色时，把卡牌位置换成角色头像 */
  function chooseTarget(allies) {
    if (!modalEl || !listEl) init();
    if (!listEl) return Promise.resolve(null);
    listEl.innerHTML = '';
    if (tipEl) tipEl.textContent = '选择目标角色';
    allies.forEach(function (c) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rogue-target';
      b.innerHTML = spriteTag('avatar', c.avatarUrl, '', 'width:58px;height:65px') + '<span>' + c.name + '</span>' +
        '<em>Lv.' + c.level + '</em>';
      b.addEventListener('click', function () {
        if (typeof Sfx !== 'undefined' && Sfx.select) Sfx.select();
        finish(c.uid);
      });
      listEl.appendChild(b);
    });
    modalEl.classList.remove('hidden');
    return new Promise(function (res) { resolver = res; });
  }

  return {
    init: init,
    showBar: showBar,
    setExp: setExp,
    choose: choose,
    chooseTarget: chooseTarget
  };
})();
