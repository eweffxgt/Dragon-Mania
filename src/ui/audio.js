/* =========================================================
 * 8-bit 音效（WebAudio 振荡器，无需素材）
 * 浏览器要求先有用户交互才能出声，所以第一次点击时才会启动。
 * ========================================================= */
const Sfx = (function () {
  'use strict';
  let ctx = null;
  function enabled(key) {
    try { return localStorage.getItem(key) !== 'off'; } catch { return true; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, value ? 'on' : 'off'); } catch {}
  }
  let on = enabled('dragon.sfx');
  let activated = false;
  const musicVolume = 0.18;
  let volume = musicVolume;
  let buffer, source, gain, fallback;
  let loading = false, away = false, offset = 0, started = 0;
  let loopStart, loopEnd;

  // 原曲尾部与前奏相隔 1306047 个 32 kHz 采样。保留首次起音，
  // 在重复段 280–380 ms 交叉淡化，最后再留 10 ms 相同波形。
  function prepareLoop(decoded) {
    const rate = decoded.sampleRate;
    const period = Math.round(1306047 * rate / 32000);
    const begin = Math.round(0.28 * rate);
    const fade = Math.round(0.10 * rate);
    const first = Math.round(0.39 * rate);
    loopStart = first / rate;
    loopEnd = (period + first) / rate;
    for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
      const data = decoded.getChannelData(ch);
      for (let i = begin; i < first; i++) {
        const w = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, (i - begin) / fade));
        data[period + i] += w * (data[i] - data[period + i]);
      }
    }
    buffer = decoded;
    gain = ctx.createGain();
    gain.gain.value = volume;
    gain.connect(ctx.destination);
    syncMusic();
  }

  function pauseMusic() {
    if (fallback) fallback.pause();
    if (!source) return;
    offset += ctx.currentTime - started;
    if (offset >= loopEnd) offset = loopStart + (offset - loopStart) % (loopEnd - loopStart);
    source.stop();
    source.disconnect();
    source = null;
  }

  function useFallback() {
    fallback = new Audio(gameMusicURL);
    fallback.volume = volume;
    fallback.loop = true;
    syncMusic();
  }

  function syncMusic() {
    if (document.hidden) SkillAudio.stop();
    if (document.hidden || away) return pauseMusic();
    if (!activated || typeof gameMusicURL === 'undefined') return;
    if (fallback) {
      if (fallback.paused) fallback.play().catch(() => {});
      return;
    }
    if (!buffer) {
      if (loading) return;
      if (!ensure()) return useFallback();
      loading = true;
      const raw = atob(gameMusicURL.split(',')[1]);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      ctx.decodeAudioData(bytes.buffer).then(prepareLoop, useFallback);
      return;
    }
    if (ctx.state !== 'running') ensure();
    if (source) return;
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = loopStart;
    source.loopEnd = loopEnd;
    source.connect(gain);
    started = ctx.currentTime;
    source.start(started, offset);
  }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch { return null; }
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }

  function beep(freq, dur, type, vol, slideTo) {
    if (!on || document.hidden || !activated) return;
    const c = ctx || ensure();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), c.currentTime + dur);
    g.gain.setValueAtTime(vol == null ? 0.05 : vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  }

  function select() { beep(880, 0.065, 'square', 0.096, 1175); }
  function click() { beep(720, 0.045, 'square', 0.084, 540); }

  function bind() {
    const btn = document.getElementById('btnSound');
    function refresh() {
      btn.textContent = on ? '音效 开' : '音效 关';
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    refresh();
    btn.addEventListener('click', () => {
      on = !on;
      if (!on) SkillAudio.stop();
      if (on) { ensure(); click(); }
      save('dragon.sfx', on);
      refresh();
    });

    function activate() {
      activated = true;
      if (on) ensure();
      syncMusic();
    }
    // 在重绘界面前发声。滑动列表等到实际点击，避免滚动误响。
    function control(e) {
      const el = e.target.closest('button, .breed-slot[data-idx], .rn-cell[data-idx]');
      if (!el || el.matches(':disabled, .disabled, .used, .menu-dragon, .panel, #btnSound, [aria-disabled=true]')) return null;
      return el;
    }
    function play(el) {
      if (el.matches('.card, .mode-hot, #menuFight, .sel-cell, .rogue-card, .rogue-target, .px-btn.big, .sk-up, .lv-buy')) select();
      else click();
    }
    // 按下仅唤醒音频。小工具可能将触屏 click 的 detail 设为 0，统一在点击时发声。
    document.addEventListener('pointerdown', e => {
      if (e.button === 0 && e.isPrimary) activate();
    }, true);
    document.addEventListener('click', e => {
      activate();
      const el = control(e);
      if (el) play(el);
    }, true);
    document.addEventListener('keydown', activate, true);
    document.addEventListener('visibilitychange', syncMusic);
    window.addEventListener('pagehide', () => { away = true; pauseMusic(); });
    window.addEventListener('pageshow', () => { away = false; syncMusic(); });
  }

  return {
    bind, select,
    setBattleMusic(inBattle) {
      volume = inBattle ? musicVolume / 2 : musicVolume;
      if (gain) gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.025);
      if (fallback) fallback.volume = volume;
    },
    skill(key, card) {
      if (!on || document.hidden || !activated || !ctx || ctx.state !== 'running') return;
      SkillAudio.play(ctx, key, card);
    },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.14, 'square', 0.05), i * 110)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'square', 0.05), i * 140)); },
  };
})();
