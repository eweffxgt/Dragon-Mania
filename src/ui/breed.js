/* 繁育界面：父母选择、元素展示、结果列表、BREED 操作 */
const BreedUI = (function () {
  var leftPage = 0, rightPage = 0;
  var leftParent = null, rightParent = null;
  var resultPage = 0;
  var toastTimer = null;

  function roster() {
    return (typeof GUIDE_LIST === 'function' ? GUIDE_LIST() : []);
  }

  function elemIcon(key) {
    return '<img class="elem-ic" src="assets/icons/' + key + '.png" alt="">';
  }

  function slotHtml(d, cls, idx) {
    if (!d) return '<div class="breed-slot empty ' + cls + '"></div>';
    return '<button type="button" class="breed-slot ' + cls + '" data-idx="' + idx + '">' +
      '<canvas class="sprite-ava breed-ava" data-ava="' + spriteName(d.avatar) +
      '" width="144" height="160"></canvas></button>';
  }

  function renderColumn(side) {
    var box = document.getElementById(side === 'left' ? 'breedLeftCol' : 'breedRightCol');
    if (!box) return;
    var list = roster();
    var page = side === 'left' ? leftPage : rightPage;
    var size = BREED.LEFT_SLOTS;
    var total = Math.max(1, Math.ceil(list.length / size));
    if (page >= total) page = total - 1;
    if (page < 0) page = 0;
    if (side === 'left') leftPage = page; else rightPage = page;

    var cur = side === 'left' ? leftParent : rightParent;
    var html = '';
    for (var i = 0; i < size; i++) {
      var idx = page * size + i;
      var d = list[idx];
      var cls = (cur && d && cur.name === d.name) ? 'on' : '';
      html += slotHtml(d, cls, idx);
    }
    /* 上/下翻页按钮用绝对定位的透明热区，画面里已经有 ▲▼ */
    box.innerHTML = html;
    bindSlots(box, side);
    var up = document.getElementById(side === 'left' ? 'breedLeftUp' : 'breedRightUp');
    var dn = document.getElementById(side === 'left' ? 'breedLeftDown' : 'breedRightDown');
    if (up) up.disabled = page <= 0;
    if (dn) dn.disabled = page >= total - 1;
  }

  /* 每个头像格子单独绑定，避免层级/委托失效 */
  function bindSlots(box, side) {
    var slots = box.querySelectorAll('.breed-slot[data-idx]');
    for (var i = 0; i < slots.length; i++) {
      (function (btn) {
        btn.onclick = function (ev) {
          if (ev) { ev.preventDefault(); ev.stopPropagation(); }
          var idx = parseInt(btn.getAttribute('data-idx'), 10);
          pickFrom(side, idx);
          if (Sfx && Sfx.click) Sfx.click();
        };
      })(slots[i]);
    }
  }

  function renderParent(side) {
    var d = side === 'left' ? leftParent : rightParent;
    var box = document.getElementById(side === 'left' ? 'breedLeftParent' : 'breedRightParent');
    var el = document.getElementById(side === 'left' ? 'breedLeftElem' : 'breedRightElem');
    if (box) {
      box.innerHTML = d ? ('<canvas class="sprite-full breed-full" data-full="' +
        spriteName(d.full) + '" width="450" height="450"></canvas>') : '';
    }
    if (el) {
      el.innerHTML = d ? d.elements.map(elemIcon).join('') : '';
    }
  }

  function renderResults() {
    var box = document.getElementById('breedResults');
    if (!box) return;
    var list = BREED.candidates(leftParent, rightParent);
    var size = BREED.RESULT_SLOTS;
    var total = Math.max(1, Math.ceil(list.length / size));
    if (resultPage >= total) resultPage = total - 1;
    if (resultPage < 0) resultPage = 0;
    var html = '';
    for (var i = 0; i < size; i++) {
      var d = list[resultPage * size + i];
      html += d
        ? '<div class="breed-res"><canvas class="sprite-ava breed-res-ava" data-ava="' +
          spriteName(d.avatar) + '" width="144" height="160"></canvas></div>'
        : '<div class="breed-res empty"></div>';
    }
    box.innerHTML = html;
    var hint = document.getElementById('breedHint');
    if (hint) hint.textContent = list.length ? '' : '这组合无法繁育';
  }

  function renderChance() {
    var n = document.getElementById('breedChance');
    if (n && typeof PlayerState !== 'undefined') n.textContent = String(PlayerState.breedChance());
  }

  function toast(text) {
    var t = document.getElementById('breedToast');
    if (!t) return;
    t.textContent = text;
    t.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }

  function refreshAll() {
    renderColumn('left');
    renderColumn('right');
    renderParent('left');
    renderParent('right');
    renderResults();
    renderChance();
  }

  function pickFrom(side, idx) {
    var d = roster()[idx];
    if (!d) return;
    if (side === 'left') leftParent = d; else rightParent = d;
    resultPage = 0;
    refreshAll();
  }

  function bind() {
    ['Left', 'Right'].forEach(function (cap) {
      var side = cap.toLowerCase();
      var col = document.getElementById('breed' + cap + 'Col');
      if (col && !col.getAttribute('data-bound')) {
        col.setAttribute('data-bound', '1');
        col.addEventListener('click', function (ev) {
          var btn = ev.target.closest ? ev.target.closest('.breed-slot') : null;
          if (!btn || !btn.getAttribute('data-idx')) return;
          pickFrom(side, parseInt(btn.getAttribute('data-idx'), 10));
          if (Sfx && Sfx.click) Sfx.click();
        });
      }
      var up = document.getElementById('breed' + cap + 'Up');
      if (up && !up.getAttribute('data-bound')) {
        up.setAttribute('data-bound', '1');
        up.addEventListener('click', function () {
          if (side === 'left') leftPage = Math.max(0, leftPage - 1);
          else rightPage = Math.max(0, rightPage - 1);
          refreshAll();
        });
      }
      var dn = document.getElementById('breed' + cap + 'Down');
      if (dn && !dn.getAttribute('data-bound')) {
        dn.setAttribute('data-bound', '1');
        dn.addEventListener('click', function () {
          var list = roster();
          var max = Math.max(0, Math.ceil(list.length / BREED.LEFT_SLOTS) - 1);
          if (side === 'left') leftPage = Math.min(max, leftPage + 1);
          else rightPage = Math.min(max, rightPage + 1);
          refreshAll();
        });
      }
    });

    var go = document.getElementById('breedGo');
    if (go && !go.getAttribute('data-bound')) {
      go.setAttribute('data-bound', '1');
      go.addEventListener('click', function () {
        if (Sfx && Sfx.select) Sfx.select();
        if (!leftParent || !rightParent) { toast('请选择父母本'); return; }
        var list = BREED.candidates(leftParent, rightParent);
        if (!list.length) { toast('这组合无法繁育'); return; }
        if (!PlayerState.useBreedChance()) { toast('繁育机会不足'); return; }
        var got = BREED.roll(leftParent, rightParent);
        if (!got) { toast('这组合无法繁育'); return; }
        if (got.locked) PlayerState.setUnlocked(got.locked, true);
        PlayerState.save();
        toast('恭喜获得 ' + got.name);
        refreshAll();
      });
    }
  }

  return {
    open: function () {
      var scr = document.getElementById('breedScreen');
      if (!scr) return;
      var list = roster();
      if (!leftParent) leftParent = list[0] || null;
      if (!rightParent) rightParent = list[1] || list[0] || null;
      resultPage = 0;
      ['menuScreen', 'subScreen', 'selectScreen', 'manageScreen', 'levelScreen',
       'starScreen', 'skillScreen', 'runeScreen', 'guideScreen', 'modeScreen', 'growScreen',
       'trophyScreen', 'battleScreen'].forEach(function (id) {
        var n = document.getElementById(id);
        if (n) n.classList.add('hidden');
      });
      scr.classList.remove('hidden');
      bind();
      refreshAll();
    },
    close: function () {
      var scr = document.getElementById('breedScreen');
      if (scr) scr.classList.add('hidden');
    }
  };
})();
