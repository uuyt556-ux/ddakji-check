/* ============================================================
   딱지판독기 v1.0.0 — 효과음 (Web Audio API · 외부 음원 파일 0)
   · red    : 쾅!  (낮은 타격음 + 노이즈 )
   · green  : 딩동! (두 음 벨 )
   · yellow : 흠…  (흔들리는 두 음 )
   · 음소거 토글 가능 · 사용자 클릭(제스처) 안에서만 AudioContext 생성
   ============================================================ */
(function (global) {
  'use strict';

  var ctx = null;
  var enabled = true;

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; }
    return ctx;
  }

  function resume() {
    try { if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume(); } catch (e) { /* ignore */ }
  }

  function tone(ac, o) {
    var t0 = ac.currentTime + (o.at || 0);
    var osc = ac.createOscillator();
    var g = ac.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t0);
    if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + (o.glide || o.dur));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(o.gain || 0.3, t0 + (o.attack || 0.012));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.3));
    var node = osc;
    if (o.lp) {
      var f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = o.lp;
      osc.connect(f); node = f;
    }
    node.connect(g); g.connect(ac.destination);
    osc.start(t0); osc.stop(t0 + (o.dur || 0.3) + 0.06);
  }

  function noise(ac, o) {
    var dur = o.dur || 0.16;
    var len = Math.max(1, Math.floor(ac.sampleRate * dur));
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var src = ac.createBufferSource(); src.buffer = buf;
    var f = ac.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.value = o.freq || 900; f.Q.value = o.q || 0.8;
    var g = ac.createGain(); g.gain.value = o.gain || 0.25;
    src.connect(f); f.connect(g); g.connect(ac.destination);
    src.start(ac.currentTime + (o.at || 0));
  }

  function playRed(ac) {
    tone(ac, { f0: 150, f1: 42, type: 'sine', dur: 0.42, gain: 0.62, glide: 0.32, at: 0 });
    tone(ac, { f0: 92, f1: 60, type: 'triangle', dur: 0.22, gain: 0.28, at: 0.005 });
    noise(ac, { dur: 0.18, gain: 0.26, freq: 750, at: 0 });
    tone(ac, { f0: 660, f1: 520, type: 'square', dur: 0.07, gain: 0.05, lp: 1400, at: 0.03 });
  }

  function playGreen(ac) {
    tone(ac, { f0: 783.99, type: 'sine', dur: 0.32, gain: 0.3, at: 0 });
    tone(ac, { f0: 1567.98, type: 'sine', dur: 0.16, gain: 0.07, at: 0 });
    tone(ac, { f0: 1046.5, type: 'sine', dur: 0.78, gain: 0.32, at: 0.13 });
    tone(ac, { f0: 2093, type: 'sine', dur: 0.34, gain: 0.06, at: 0.13 });
  }

  function playYellow(ac) {
    tone(ac, { f0: 392, f1: 370, type: 'triangle', dur: 0.16, gain: 0.22, at: 0 });
    tone(ac, { f0: 440, f1: 415, type: 'triangle', dur: 0.16, gain: 0.2, at: 0.15 });
    tone(ac, { f0: 392, f1: 340, type: 'triangle', dur: 0.3, gain: 0.2, at: 0.3 });
    noise(ac, { dur: 0.07, gain: 0.06, freq: 1800, at: 0.3 });
  }

  function play(kind) {
    if (!enabled) return;
    try {
      var ac = ensureCtx();
      if (!ac) return;
      resume();
      if (kind === 'red') playRed(ac);
      else if (kind === 'green') playGreen(ac);
      else if (kind === 'yellow') playYellow(ac);
    } catch (e) { /* 소리 실패는 앱 흐름에 영향 없음 */ }
  }

  global.DDAKJI_SOUND = {
    play: play,
    unlock: function () { try { var ac = ensureCtx(); if (ac) resume(); } catch (e) {} },
    isEnabled: function () { return enabled; },
    setEnabled: function (v) { enabled = !!v; }
  };
})(typeof window !== 'undefined' ? window : this);
