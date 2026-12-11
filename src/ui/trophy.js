/* 奖杯界面：等级、品质、肉鸽最高击杀、六项任务进度 */
const TrophyUI = (function () {
  function tierIndex() {
    var t = PlayerState.trophyTier ? PlayerState.trophyTier() : 0;
    if (t < 0) t = 0;
    if (t > TROPHY.TIERS.length - 1) t = TROPHY.TIERS.length - 1;
    return t;
  }

  function tierKey(i) { return TROPHY.TIERS[i].key; }

  function render() {
    var idx = tierIndex();
    var isKing = idx >= TROPHY.TIERS.length - 1;

    var img = document.getElementById('trophyImg');
    if (img) img.src = 'assets/trophy/' + tierKey(idx) + '.png';

    var q = document.getElementById('trophyQuality');
    if (q) q.textContent = TROPHY.TIERS[idx].name;

    var rg = document.getElementById('trophyRogue');
    if (rg) rg.textContent = '肉鸽最高 ' + (PlayerState.bestRogue ? PlayerState.bestRogue() : 0);

    var box = document.getElementById('trophyTasks');
    if (!box) return;

    if (isKing) {
      box.innerHTML = '<div class="trophy-done">已达最高等级 · 王者</div>';
      return;
    }

    var tasks = TROPHY.TASKS[idx] || [];
    var html = '';
    for (var i = 0; i < tasks.length; i++) {
      var t = tasks[i];
      var cur = TROPHY.progress(t);
      var need = TROPHY.target(t);
      var done = cur >= need;
      var shown = Math.min(cur, need);
      html += '<div class="trophy-row' + (done ? ' done' : '') + '">' +
        '<span class="trophy-text">' + TROPHY.label(t) +
        '<em>' + shown + '/' + need + '</em></span>' +
        '<span class="trophy-check">' + (done ? '✓' : '') + '</span>' +
        '</div>';
    }
    box.innerHTML = html;
  }

  /* 六项任务是否全部完成 → 升级 */
  function tryPromote() {
    var idx = tierIndex();
    if (idx >= TROPHY.TIERS.length - 1) return;
    var tasks = TROPHY.TASKS[idx] || [];
    for (var i = 0; i < tasks.length; i++) {
      if (TROPHY.progress(tasks[i]) < TROPHY.target(tasks[i])) return;
    }
    PlayerState.setTrophyTier(idx + 1);
    PlayerState.save();
    render();
  }

  return {
    open: function () {
      var scr = document.getElementById('trophyScreen');
      if (!scr) return;
      ['menuScreen', 'subScreen', 'selectScreen', 'manageScreen', 'levelScreen',
       'starScreen', 'skillScreen', 'runeScreen', 'guideScreen', 'modeScreen',
       'growScreen', 'breedScreen', 'battleScreen'].forEach(function (id) {
        var n = document.getElementById(id);
        if (n) n.classList.add('hidden');
      });
      scr.classList.remove('hidden');
      tryPromote();
      render();
    },
    close: function () {
      var scr = document.getElementById('trophyScreen');
      if (scr) scr.classList.add('hidden');
    },
    refresh: function () { tryPromote(); render(); }
  };
})();
