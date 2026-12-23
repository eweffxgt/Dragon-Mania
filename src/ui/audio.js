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

  function ensure(resume = true) {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch { return null; }
    }
    if (resume && ctx.state !== 'running') ctx.resume().catch(() => {});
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
      if (on) ensure();
      save('dragon.sfx', on);
      refresh();
    });

    ensure(false);
    let prepared = false;
    function activate() {
      activated = true;
      const c = ensure();
      if (c && !prepared) {
        prepared = true;
        // 分批缓存，避免首击时同时解码全部技能。
        setTimeout(() => SkillAudio.prepare(c), 0);
      }
    }
    // Input only unlocks audio and starts music.
    function unlock() {
      activate();
      syncMusic();
    }
    const pointer = !!window.PointerEvent;
    document.addEventListener(pointer ? 'pointerdown' : 'touchstart', e => {
      if ((e.button === undefined || e.button === 0) && e.isPrimary !== false) unlock();
    }, true);
    document.addEventListener(pointer ? 'pointerup' : 'touchend', () => {
      if (ctx && ctx.state !== 'running') ensure();
    }, true);
    document.addEventListener('click', unlock, true);
    document.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', syncMusic);
    window.addEventListener('pagehide', () => { away = true; pauseMusic(); });
    window.addEventListener('pageshow', () => { away = false; syncMusic(); });
  }

  const soundFor = { legend: 'steel', primal: 'overlord', 'primal-support': 'overlord', prism: 'light' };
  return {
    bind,
    setBattleMusic(inBattle) {
      volume = inBattle ? musicVolume / 2 : musicVolume;
      if (gain) gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.025);
      if (fallback) fallback.volume = volume;
    },
    skillLeadMs(key) {
      if (!on || !ctx || ctx.state !== 'running' || document.hidden) return 0;
      const latency = (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
      const output = Math.round(latency * 1000 - 16);
      if (!document.documentElement.dataset.minitool) return Math.min(90, Math.max(0, output));
      // Embedded audio may report only the renderer's latency or zero.
      const lead = Math.min(140, Math.max(70, output) + SkillAudio.onsetMs(ctx, soundFor[key] || key));
      return key.endsWith('-support') ? lead : lead + 50;
    },
    skill(key, card) {
      if (!on || document.hidden || !activated || !ctx || ctx.state !== 'running') return;
      return SkillAudio.play(ctx, soundFor[key] || key, card);
    },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.14, 'square', 0.05), i * 110)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'square', 0.05), i * 140)); },
  };
})();
