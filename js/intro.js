/* ============================================================
   딱지판독기 v1.1.0 — 3D 인트로(스플래시) 컨트롤러
   ------------------------------------------------------------
   · 첫 진입: 풀스크린 3D 인트로 → 정확히 5.0초 뒤 페이드/스케일 아웃 → 입력 화면
   · 카운트다운("5초 후 시작" → 4 → 3 → 2 → 1) + 프로그레스 바
   · "바로 시작하기 (건너뛰기)" 버튼 · #v=… 딥링크는 인트로 없이 바로 결과로
   · WebGL 불가/손실 시 CSS 3D 딱지 3개로 같은 5초 인트로
   ============================================================ */
(function (global) {
  'use strict';

  var HOLD_MS = 5000, FADE_MS = 560, SKIP_FADE_MS = 160;

  var el = null, canvas = null, countEl = null, fillEl = null, barEl = null, skipBtn = null;
  var state = {
    active: false, phase: 'idle', startedAt: 0, leavingAt: 0, endedAt: 0,
    holdActual: null, totalActual: null, skipActual: null,
    skipped: false, deeplink: false, css: false, count: 0, plays: 0, holdMs: HOLD_MS
  };
  var onDoneCb = null;
  var timers = { leave: 0, hide: 0 };
  var cdTimers = [];
  var raf = 0;

  function now() { return (global.performance && performance.now) ? performance.now() : Date.now(); }
  function $(id) { return document.getElementById(id); }

  function clearTimers() {
    if (timers.leave) { clearTimeout(timers.leave); timers.leave = 0; }
    if (timers.hide) { clearTimeout(timers.hide); timers.hide = 0; }
    while (cdTimers.length) { try { clearTimeout(cdTimers.pop()); } catch (e) {} }
    if (raf) { try { global.cancelAnimationFrame(raf); } catch (e) {} raf = 0; }
  }

  function init(opts) {
    opts = opts || {};
    el = $('intro'); countEl = $('introCountdown');
    fillEl = $('introProgressFill'); barEl = $('introProgress'); skipBtn = $('btnIntroSkip');
    if (opts.onDone) onDoneCb = opts.onDone;
    if (!el) return false;
    if (skipBtn) skipBtn.addEventListener('click', function () { skip(); });
    return true;
  }

  /* 한 번 WebGL 컨텍스트를 잃은 캔버스는 다시 쓸 수 없으므로, 실행할 때마다 새 캔버스로 교체 */
  function freshCanvas() {
    var old = document.getElementById('introCanvas');
    if (!old || !old.parentNode) return old;
    var c = document.createElement('canvas');
    c.id = 'introCanvas';
    var al = old.getAttribute('aria-label');
    if (al) c.setAttribute('aria-label', al);
    old.parentNode.replaceChild(c, old);
    c.addEventListener('webglcontextlost', function (ev) {
      /* 인트로가 도는 중에 GL 컨텍스트를 잃으면 CSS 3D 딱지로 즉시 대체 (종료 후 dispose 에코는 무시) */
      if (!state.active) return;
      try { ev.preventDefault(); } catch (e) {}
      useCss();
    });
    return c;
  }

  function useCss() {
    state.css = true;
    if (el) el.classList.add('use-css');
  }

  function setCountdown(n) {
    if (!countEl) return;
    n = Math.max(1, n);
    if (n >= 5) countEl.innerHTML = '<b>' + n + '</b>초 후 시작';
    else countEl.innerHTML = '<b>' + n + '</b>';
  }

  /* 남은 초 표시를 앞으로만 진행(같은 프레임이 늦게 도착해도 숫자가 거꾸로 가지 않게) */
  function advanceCountdown(rem) {
    if (!countEl) return;
    rem = Math.max(1, rem);
    var cur = +(countEl.getAttribute('data-rem') || 99);
    if (rem < cur) {
      countEl.setAttribute('data-rem', String(rem));
      setCountdown(rem);
    }
  }

  function tick() {
    if (!state.active || state.phase !== 'playing') return;
    var t = now() - state.startedAt;
    var p = Math.max(0, Math.min(1, t / state.holdMs));
    if (fillEl) fillEl.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    if (barEl) barEl.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    var rem = Math.ceil((state.holdMs - t) / 1000);
    if (rem <= 0) rem = 1;
    advanceCountdown(rem);
    raf = global.requestAnimationFrame(tick);
  }

  function start(opts) {
    if (!el) return false;
    opts = opts || {};
    if (opts.onDone) onDoneCb = opts.onDone;
    if (state.active) return false;
    clearTimers();
    state.count += 1;
    var token = state.count;
    state.active = true; state.phase = 'playing';
    state.skipped = false; state.deeplink = false; state.css = false;
    state.startedAt = 0; state.leavingAt = 0; state.endedAt = 0;
    state.holdActual = null; state.totalActual = null; state.skipActual = null;
    state.plays += 1;
    state.holdMs = (opts && typeof opts.holdMs === 'number' && opts.holdMs > 0) ? opts.holdMs : HOLD_MS;

    try {
      document.documentElement.classList.remove('has-deeplink');
      document.documentElement.classList.add('intro-open');
    } catch (e) {}

    el.hidden = false;
    el.classList.remove('is-leaving', 'is-fast', 'use-css', 'is-playing');
    void el.offsetWidth;

    /* 3D 인트로 렌더러 (WebGL 불가·오류 시 CSS 3D 딱지 폴백) — 매번 새 캔버스 */
    canvas = freshCanvas();
    var ok = false;
    try { ok = !!(global.DDAKJI_STICKER && global.DDAKJI_STICKER.initIntro(canvas)); } catch (e) { ok = false; }
    if (!ok) useCss();
    if (fillEl) fillEl.style.transform = 'scaleX(0)';
    if (barEl) barEl.setAttribute('aria-valuenow', '0');
    if (countEl) { countEl.setAttribute('data-rem', '5'); setCountdown(Math.max(1, Math.ceil(state.holdMs / 1000))); }

    /* 5.0초 카운트다운은 인트로가 실제로 화면에 페인트된 뒤(두 번째 프레임)부터 시작.
       느린 기기에서 첫 페인틴 중 프레임이 밀려도 숫자가 건너뛰거나 시간이 어긋나지 않게. */
    var begun = false;
    function begin() {
      if (begun) return;
      begun = true;
      if (state.count !== token || state.phase !== 'playing') return;
      state.startedAt = now();
      if (ok) {
        try { global.DDAKJI_STICKER.startIntro(state.startedAt); } catch (e) {}
      }
      el.classList.add('is-playing');
      var startSec = Math.max(1, Math.ceil(state.holdMs / 1000));
      if (countEl) { countEl.setAttribute('data-rem', String(startSec)); setCountdown(startSec); }
      /* rAF가 잠시 멈춰도 초 표시가 빠지지 않도록 초 경계마다 타이머로도 갱신 */
      for (var sec = 1; sec < startSec; sec++) {
        (function (s, tkn) {
          cdTimers.push(setTimeout(function () {
            if (!state.active || state.phase !== 'playing' || state.count !== tkn) return;
            advanceCountdown(startSec - s);
          }, s * 1000));
        })(sec, token);
      }
      tick();
      timers.leave = setTimeout(function () { leave(token); }, state.holdMs);
    }
    var armTimer = setTimeout(function () { begin(); }, 900);
    try {
      global.requestAnimationFrame(function () {
        global.requestAnimationFrame(function () { clearTimeout(armTimer); begin(); });
      });
    } catch (e) { clearTimeout(armTimer); begin(); }
    return true;
  }

  function leave(token) {
    if (!state.active || state.phase !== 'playing' || token !== state.count) return;
    state.phase = 'leaving';
    state.leavingAt = now();
    state.holdActual = state.leavingAt - state.startedAt;
    if (raf) { try { global.cancelAnimationFrame(raf); } catch (e) {} raf = 0; }
    if (fillEl) fillEl.style.transform = 'scaleX(1)';
    if (barEl) barEl.setAttribute('aria-valuenow', '100');
    if (el) { el.classList.remove('is-playing'); el.classList.add('is-leaving'); }
    timers.hide = setTimeout(function () { finish(token); }, FADE_MS + 20);
  }

  function finish(token) {
    if (token !== state.count) return;
    state.endedAt = now();
    state.totalActual = state.endedAt - state.startedAt;
    state.phase = 'done'; state.active = false;
    if (el) { el.hidden = true; el.classList.remove('is-leaving', 'is-fast', 'is-playing'); }
    try { document.documentElement.classList.remove('intro-open'); } catch (e) {}
    try { if (global.DDAKJI_STICKER && global.DDAKJI_STICKER.disposeIntro) global.DDAKJI_STICKER.disposeIntro(); } catch (e) {}
    state.css = false;
    if (typeof onDoneCb === 'function') { try { onDoneCb(state); } catch (e) {} }
  }

  /* 바로 시작하기(건너뛰기): 아주 짧은 페이드로 사실상 즉시 닫는다 */
  function skip() {
    if (!el || !state.active || state.phase !== 'playing') return false;
    state.skipped = true;
    state.phase = 'leaving';
    state.leavingAt = now();
    if (!state.startedAt) state.startedAt = state.leavingAt;
    state.holdActual = state.leavingAt - state.startedAt;
    clearTimers();
    if (el) { el.classList.remove('is-playing'); el.classList.add('is-leaving', 'is-fast'); }
    var token = state.count;
    timers.hide = setTimeout(function () { finish(token); }, SKIP_FADE_MS);
    return true;
  }

  /* 딥링크(#v=…)·해시 변경: 페이드 없이 즉시 닫는다 */
  function skipNow() {
    if (!el) return false;
    try { document.documentElement.classList.add('has-deeplink'); } catch (e) {}
    if (!state.active) {
      /* 아직 시작 전(첫 진입 딥링크) */
      clearTimers();
      el.hidden = true;
      try { document.documentElement.classList.remove('intro-open'); } catch (e) {}
      state.phase = 'deeplink'; state.deeplink = true; state.skipped = true;
      return true;
    }
    if (state.phase === 'done') return false;
    state.skipped = true; state.deeplink = true;
    state.phase = 'leaving';
    state.leavingAt = now();
    if (!state.startedAt) state.startedAt = state.leavingAt;
    state.holdActual = state.leavingAt - state.startedAt;
    clearTimers();
    if (el) { el.classList.remove('is-playing'); el.classList.add('is-leaving', 'is-fast'); }
    var token = state.count;
    timers.hide = setTimeout(function () { finish(token); }, 0);
    return true;
  }

  function isActive() { return !!(state.active && (state.phase === 'playing' || state.phase === 'leaving')); }

  global.DDAKJI_INTRO = {
    init: init, start: start, skip: skip, skipNow: skipNow, isActive: isActive,
    state: state, HOLD_MS: HOLD_MS, FADE_MS: FADE_MS, SKIP_FADE_MS: SKIP_FADE_MS
  };
})(typeof window !== 'undefined' ? window : this);
