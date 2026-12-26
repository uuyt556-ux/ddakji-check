/* ============================================================
   딱지판독기 v2.0.0 — 인터랙티브 3D 딱지 (Three.js r159 · 로컬 벤더)
   ------------------------------------------------------------
   · 병뚜껑 모양 물결 가장자리(ExtrudeGeometry) + MeshPhysicalMaterial(광택 clearcoat)
   · 상단 면에 캔버스 텍스처(각인 글자+링) → map + bumpMap 으로 입체 엠보싱 느낌
   · 판정 색: red · green · yellow (기울어짐)
   · v2.0.0: 모드별 각인 문구 팔레트(PAL_MODES) —
       youtube  강의팔이? / 논란딱지 / 정상·유익
       smishing 스미싱 의심 / 확인 필요 / 안전 신호
       ad       뒷광고 의심 / 협찬·홍보성 / 균형 리뷰
   · 쾅! 찍히는 슬램 애니메이션 → 충돌 순간 onImpact(kind) 콜백
   · 마우스 드래그 · 터치 스와이프로 직접 돌리기(관성 + 유휴 시 자동 살랑)
   · v1.1.0: 5초 스플래시용 3D 인트로 스테이지(initIntro 등) — 빨간·논란·초록 딱지 3개가
     같은 지오메트리·각인 텍스처로 등장·부유·회전하는 별도 캔버스 (종료 시 disposeIntro)
   · WebGL 미지원/실패 시 init()·initIntro() 가 false → 앱은 CSS 딱지로 자동 대체
   ============================================================ */
import * as THREE from './vendor/three.module.min.js';

(function (global) {
  'use strict';

  var canvas = null, stageEl = null, renderer = null, scene = null, camera = null, group = null;
  var capGeo = null, currentMesh = null, currentKind = null, onImpact = null, onRestore = null;
  var rot = { x: 0, y: 0 }, vel = { x: 0, y: 0 };
  var dragging = false, lastPt = { x: 0, y: 0 }, lastDragEnd = 0, idleW = 0;
  var tiltZ = 0;
  var slam = { active: false, t0: 0, impacted: false };
  var ready = false, looping = false, isVisible = true, maxAniso = 8, needRebuild = false;

  var CAP_COLORS = {
    red:    { c1: '#ff9d8a', c2: '#dc1e33', c3: '#69070f', rim: 0x8a0f1c },
    green:  { c1: '#b9f8cf', c2: '#15a05a', c3: '#044a2a', rim: 0x0a5a37 },
    yellow: { c1: '#fff0ad', c2: '#ec9f19', c3: '#7a4700', rim: 0x9a6006 }
  };
  var BOTTOM = '딱지판독기 · v2.0.0';
  var PAL_MODES = {
    youtube: {
      red: {
        c1: '#ff9d8a', c2: '#dc1e33', c3: '#69070f', ink: '#ffffff', accent: '#ffe18c',
        kicker: '강의팔이 의심', main: '강의팔이?', sub: '주의 · 빨간딱지', bottom: BOTTOM, rim: 0x8a0f1c
      },
      green: {
        c1: '#b9f8cf', c2: '#15a05a', c3: '#044a2a', ink: '#ffffff', accent: '#fff6b0',
        kicker: '정상 · 유익 신호', main: '정상·유익', sub: '인증 · 초록딱지', bottom: BOTTOM, rim: 0x0a5a37
      },
      yellow: {
        c1: '#fff0ad', c2: '#ec9f19', c3: '#7a4700', ink: '#ffffff', accent: '#fffbe0',
        kicker: '반반 가능성', main: '논란딱지', sub: '반반 · 직접 확인', bottom: BOTTOM, rim: 0x9a6006
      }
    },
    smishing: {
      red: {
        c1: '#ff9d8a', c2: '#dc1e33', c3: '#69070f', ink: '#ffffff', accent: '#ffe18c',
        kicker: '스미싱·피싱 의심', main: '스미싱 의심', sub: '주의 · 빨간딱지', bottom: BOTTOM, rim: 0x8a0f1c
      },
      yellow: {
        c1: '#fff0ad', c2: '#ec9f19', c3: '#7a4700', ink: '#ffffff', accent: '#fffbe0',
        kicker: '반반 · 확인 필요', main: '확인 필요', sub: '반반 · 직접 확인', bottom: BOTTOM, rim: 0x9a6006
      },
      green: {
        c1: '#b9f8cf', c2: '#15a05a', c3: '#044a2a', ink: '#ffffff', accent: '#fff6b0',
        kicker: '공식·안전 신호', main: '안전 신호', sub: '안심 · 초록딱지', bottom: BOTTOM, rim: 0x0a5a37
      }
    },
    ad: {
      red: {
        c1: '#ff9d8a', c2: '#dc1e33', c3: '#69070f', ink: '#ffffff', accent: '#ffe18c',
        kicker: '뒷광고·과장 의심', main: '뒷광고 의심', sub: '주의 · 빨간딱지', bottom: BOTTOM, rim: 0x8a0f1c
      },
      yellow: {
        c1: '#fff0ad', c2: '#ec9f19', c3: '#7a4700', ink: '#ffffff', accent: '#fffbe0',
        kicker: '협찬 표기·홍보성', main: '협찬·홍보성', sub: '반반 · 직접 확인', bottom: BOTTOM, rim: 0x9a6006
      },
      green: {
        c1: '#b9f8cf', c2: '#15a05a', c3: '#044a2a', ink: '#ffffff', accent: '#fff6b0',
        kicker: '내돈내산·균형 리뷰', main: '균형 리뷰', sub: '안심 · 초록딱지', bottom: BOTTOM, rim: 0x0a5a37
      }
    }
  };
  var PAL = PAL_MODES.youtube;
  var currentMode = 'youtube';
  function palOf(kind, mode) {
    var m = PAL_MODES[mode] || PAL_MODES.youtube;
    return m[kind] || m.yellow;
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function nowMs() { return (global.performance && performance.now) ? performance.now() : Date.now(); }

  /* ───── 텍스처 그리기 도우미 ───── */
  function ring(x, cx, cy, r, lw, color) {
    x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.lineWidth = lw; x.strokeStyle = color; x.stroke();
  }
  function dashedRing(x, cx, cy, r, lw, color, dash) {
    x.save(); x.setLineDash(dash); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.lineWidth = lw; x.strokeStyle = color; x.stroke(); x.restore();
  }
  function roundRect(x, rx, ry, w, h, r) {
    x.beginPath();
    x.moveTo(rx + r, ry); x.lineTo(rx + w - r, ry); x.arcTo(rx + w, ry, rx + w, ry + r, r);
    x.lineTo(rx + w, ry + h - r); x.arcTo(rx + w, ry + h, rx + w - r, ry + h, r);
    x.lineTo(rx + r, ry + h); x.arcTo(rx, ry + h, rx, ry + h - r, r);
    x.lineTo(rx, ry + r); x.arcTo(rx, ry, rx + r, ry, r); x.closePath();
  }
  function star(x, cx, cy, spikes, outer, inner, fill) {
    var rot0 = -Math.PI / 2, step = Math.PI / spikes;
    x.beginPath();
    for (var i = 0; i < spikes * 2; i++) {
      var r = (i % 2 === 0) ? outer : inner;
      var a = rot0 + i * step;
      var px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath(); x.fillStyle = fill; x.fill();
  }
  /* 원호를 따라 글자를 하나씩 배치 */
  function arcText(x, text, cx, cy, radius, centerAngle, font, fill, spacing, flip, shadow) {
    x.save();
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fill;
    if (shadow) { x.shadowColor = shadow; x.shadowOffsetY = 5; x.shadowBlur = 2; }
    var chars = String(text).split('');
    var widths = [], total = 0, i;
    for (i = 0; i < chars.length; i++) { var w = x.measureText(chars[i]).width + spacing; widths.push(w); total += w; }
    var span = total / radius;
    var dir = flip ? -1 : 1;
    var a = centerAngle - dir * span / 2;
    for (i = 0; i < chars.length; i++) {
      var half = (widths[i] / 2) / radius;
      var ang = a + dir * half;
      x.save();
      x.translate(cx + radius * Math.cos(ang), cy + radius * Math.sin(ang));
      x.rotate(ang + (flip ? -Math.PI / 2 : Math.PI / 2));
      x.fillText(chars[i], 0, 0);
      x.restore();
      a += dir * widths[i] / radius;
    }
    x.restore();
  }

  /* 딱지 윗면 텍스처 (1024×1024) */
  function drawFace(kind, mode) {
    var P = palOf(kind, mode);
    var S = 1024, c = document.createElement('canvas'); c.width = S; c.height = S;
    var x = c.getContext('2d'), cx = S / 2, cy = S / 2;

    var g = x.createRadialGradient(S * 0.38, S * 0.33, 30, cx, cy, S * 0.57);
    g.addColorStop(0, P.c1); g.addColorStop(0.52, P.c2); g.addColorStop(1, P.c3);
    x.fillStyle = g; x.fillRect(0, 0, S, S);

    var gl = x.createLinearGradient(0, 0, S, S);
    gl.addColorStop(0, 'rgba(255,255,255,.22)'); gl.addColorStop(0.34, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(0,0,0,.14)');
    x.fillStyle = gl; x.fillRect(0, 0, S, S);

    ring(x, cx, cy, 462, 26, 'rgba(255,255,255,.95)');
    ring(x, cx, cy, 494, 9, 'rgba(0,0,0,.22)');
    dashedRing(x, cx, cy, 398, 12, 'rgba(255,255,255,.72)', [26, 20]);
    ring(x, cx, cy, 376, 4, 'rgba(255,255,255,.34)');

    arcText(x, P.kicker, cx, cy, 330, -Math.PI / 2, '800 54px Pretendard, "Noto Sans KR", sans-serif', P.ink, 6, false, 'rgba(0,0,0,.3)');

    /* 가운데 큰 글자 */
    var mainFont = 188;
    var mainFontCss = function (px) { return '400 ' + px + 'px "Black Han Sans", "Jua", Pretendard, "Noto Sans KR", sans-serif'; };
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = mainFontCss(mainFont);
    var mw = x.measureText(P.main).width;
    if (mw > 730) { mainFont = Math.max(96, Math.floor(mainFont * 730 / mw)); x.font = mainFontCss(mainFont); }
    x.lineJoin = 'round';
    x.shadowColor = 'rgba(0,0,0,.38)'; x.shadowBlur = 0; x.shadowOffsetY = 11;
    x.lineWidth = 16; x.strokeStyle = 'rgba(0,0,0,.26)';
    x.strokeText(P.main, cx, 560);
    x.fillStyle = P.ink;
    x.fillText(P.main, cx, 560);
    x.shadowColor = 'transparent'; x.shadowOffsetY = 0;

    /* 아래 작은 문구 (알약) */
    x.font = '800 50px Pretendard, "Noto Sans KR", sans-serif';
    var sw = x.measureText(P.sub).width, pw = sw + 92, ph = 86, py = 722;
    roundRect(x, cx - pw / 2, py - ph / 2, pw, ph, 43);
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fill();
    x.lineWidth = 4; x.strokeStyle = 'rgba(255,255,255,.55)'; x.stroke();
    x.fillStyle = P.ink; x.fillText(P.sub, cx, py + 2);

    /* 아래쪽 원호 문구 */
    arcText(x, P.bottom, cx, cy, 340, Math.PI / 2, '800 44px Pretendard, "Noto Sans KR", sans-serif', 'rgba(255,255,255,.94)', 4, true, 'rgba(0,0,0,.28)');

    /* 별 장식 */
    star(x, 176, 800, 5, 40, 17, P.accent);
    star(x, 848, 800, 5, 40, 17, P.accent);
    star(x, 150, 470, 5, 24, 10, 'rgba(255,255,255,.75)');
    star(x, 874, 470, 5, 24, 10, 'rgba(255,255,255,.75)');
    return c;
  }

  /* 스튜디오 느낌의 환경맵 (등장형 equirect 캔버스 → PMREM) */
  function makeEnvTexture() {
    var c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#585652'); g.addColorStop(0.45, '#9a948a'); g.addColorStop(0.55, '#4c4740'); g.addColorStop(1, '#1f1c18');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    function blob(bx, by, r, color, alpha) {
      var rg = x.createRadialGradient(bx, by, 4, bx, by, r);
      rg.addColorStop(0, 'rgba(' + color + ',' + alpha + ')');
      rg.addColorStop(1, 'rgba(' + color + ',0)');
      x.fillStyle = rg; x.fillRect(bx - r, by - r, r * 2, r * 2);
    }
    blob(190, 120, 210, '255,255,255', 0.98);
    blob(760, 96, 170, '255,226,186', 0.86);
    blob(520, 300, 320, '255,255,255', 0.42);
    blob(960, 330, 220, '255,255,255', 0.5);
    blob(60, 420, 170, '255,214,170', 0.35);
    blob(512, 505, 420, '255,255,255', 0.5);
    return c;
  }

  /* 병뚜껑 물결 가장자리 판 모양 */
  function buildCapGeometry(bumps, bevelSeg) {
    bumps = bumps || 32; bevelSeg = bevelSeg || 4;
    var R = 1.0, N = bumps * 12;
    var shape = new THREE.Shape();
    for (var i = 0; i <= N; i++) {
      var a = i / N * Math.PI * 2;
      var r = R * (1 + 0.03 * Math.sin(a * bumps));
      var px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) shape.moveTo(px, py); else shape.lineTo(px, py);
    }
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: bevelSeg, curveSegments: 1, steps: 1
    });
    geo.translate(0, 0, -0.11);
    var pos = geo.attributes.position, uv = geo.attributes.uv;
    for (var k = 0; k < pos.count; k++) {
      uv.setXY(k, (pos.getX(k) + R) / (2 * R), (pos.getY(k) + R) / (2 * R));
    }
    uv.needsUpdate = true;
    return geo;
  }

  function disposeMesh(m) {
    if (!m) return;
    try {
      group.remove(m);
      var mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach(function (mat) {
        if (mat.map && mat.map.dispose) mat.map.dispose();
        if (mat.dispose) mat.dispose();
      });
    } catch (e) { /* ignore */ }
  }

  function makeMesh(kind, anisoOpt, mode) {
    var tex = new THREE.CanvasTexture(drawFace(kind, mode));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisoOpt || maxAniso;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    var P = palOf(kind, mode);
    var face = new THREE.MeshPhysicalMaterial({
      map: tex, bumpMap: tex, bumpScale: 0.028,
      metalness: 0.36, roughness: 0.3, clearcoat: 1.0, clearcoatRoughness: 0.13, envMapIntensity: 1.1
    });
    var rim = new THREE.MeshPhysicalMaterial({
      color: P.rim, metalness: 0.86, roughness: 0.33, clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 1.2
    });
    return new THREE.Mesh(capGeo, [face, rim]);
  }

  function resize() {
    if (!renderer || !canvas) return;
    var w = canvas.clientWidth || canvas.parentElement && canvas.parentElement.clientWidth || 300;
    var h = canvas.clientHeight || w;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /* ───── 렌더 루프 ───── */
  function update(now) {
    if (!group) return;

    if (slam.active) {
      var t = clamp((now - slam.t0) / 680, 0, 1);
      var p = 1 - Math.pow(1 - t, 3);
      var s = 2.9 + (1 - 2.9) * p;
      group.scale.setScalar(s);
      group.rotation.x = -1.25 * (1 - p);
      group.rotation.y = 0.95 * (1 - p);
      group.rotation.z = tiltZ + (-0.95) * (1 - p);
      group.position.y = 0.38 * (1 - p);
      if (!slam.impacted && t >= 0.78) {
        slam.impacted = true;
        if (typeof onImpact === 'function') { try { onImpact(currentKind); } catch (e) { /* ignore */ } }
      }
      if (t >= 1) {
        slam.active = false;
        lastDragEnd = now - 3000;
        idleW = 1;
      }
      return;
    }

    if (!dragging) {
      rot.y += vel.y; rot.x += vel.x;
      vel.x *= 0.93; vel.y *= 0.93;
      if (Math.abs(vel.x) < 0.0005) vel.x = 0;
      if (Math.abs(vel.y) < 0.0005) vel.y = 0;
      rot.x = clamp(rot.x, -1.2, 1.2);
    }
    var idleTarget = (dragging || (now - lastDragEnd) < 1100 || Math.abs(vel.y) > 0.005) ? 0 : 1;
    idleW += (idleTarget - idleW) * 0.055;

    var swayY = Math.sin(now * 0.00065) * 0.17 * idleW;
    var swayX = Math.sin(now * 0.00048 + 1.1) * 0.055 * idleW;
    var wob = currentKind === 'yellow' ? Math.sin(now * 0.0024) * 0.055 : Math.sin(now * 0.0009) * 0.014;

    group.rotation.x = rot.x + swayX;
    group.rotation.y = rot.y + swayY;
    group.rotation.z = tiltZ + wob * idleW;
    group.scale.setScalar(1);
    group.position.y = Math.sin(now * 0.0011) * 0.03 * idleW;
  }

  function frame(now) {
    if (!looping) return;
    global.requestAnimationFrame(frame);
    if (!ready || document.hidden) return;
    try {
      /* 화면 밖에 있어도 슬램 타이밍·충돌 콜백은 진행 (렌더만 건너뜀) */
      if (needRebuild && ready && group) {
        needRebuild = false;
        try {
          disposeMesh(currentMesh); currentMesh = null;
          if (currentKind) { currentMesh = makeMesh(currentKind, null, currentMode); group.add(currentMesh); }
          if (typeof onRestore === 'function') { try { onRestore(currentKind); } catch (e) { /* ignore */ } }
        } catch (e) { /* 다음 기회에 다시 시도 */ }
      }
      update(now);
      if (isVisible) renderer.render(scene, camera);
    } catch (e) { /* 렌더 오류가 앱을 멈추지 않게 */ }
  }

  /* ───── 포인터(드래그/스와이프) ───── */
  function onDown(e) {
    if (!ready || slam.active) return;
    dragging = true;
    lastPt.x = e.clientX; lastPt.y = e.clientY;
    vel.x = 0; vel.y = 0;
    idleW *= 0.25;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (stageEl) stageEl.classList.add('dragging');
  }
  function onMove(e) {
    if (!dragging) return;
    var dx = e.clientX - lastPt.x, dy = e.clientY - lastPt.y;
    lastPt.x = e.clientX; lastPt.y = e.clientY;
    var k = 0.0092;
    rot.y += dx * k; rot.x += dy * k;
    rot.x = clamp(rot.x, -1.2, 1.2);
    vel.y = dx * k * 0.92; vel.x = dy * k * 0.92;
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    lastDragEnd = nowMs();
    if (stageEl) stageEl.classList.remove('dragging');
    try { if (e && e.pointerId != null) canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }

  /* ───── 공개 API ───── */
  function init(canvasEl, opts) {
    opts = opts || {};
    canvas = canvasEl;
    stageEl = canvas ? canvas.parentElement : null;
    onImpact = opts.onImpact || null;
    onRestore = opts.onRestore || null;
    if (!canvas) return false;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    } catch (e) { renderer = null; return false; }
    try {
      renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
      /* SwiftShader 등 일부 소프트웨어 GL에서 VALIDATE_STATUS 오탐 로그가 나와 검사 로그를 끔(성능 이점도 있음) */
      if (renderer.debug) renderer.debug.checkShaderErrors = false;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);
      maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 8;

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
      camera.position.set(0, 0, 5.35);
      camera.lookAt(0, 0, 0);

      var envSrc = makeEnvTexture();
      var envTex = new THREE.CanvasTexture(envSrc);
      envTex.mapping = THREE.EquirectangularReflectionMapping;
      envTex.colorSpace = THREE.SRGBColorSpace;
      var pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      var envRT = pmrem.fromEquirectangular(envTex);
      scene.environment = envRT.texture;
      envTex.dispose();

      scene.add(new THREE.AmbientLight(0xffffff, 0.5));
      var key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(3.2, 4.4, 5.6); scene.add(key);
      var fill = new THREE.DirectionalLight(0xfff0db, 1.2); fill.position.set(-4.6, -2.4, 3.4); scene.add(fill);
      var rimL = new THREE.DirectionalLight(0xffffff, 1.5); rimL.position.set(-2, 3.6, -4); scene.add(rimL);

      group = new THREE.Group();
      scene.add(group);
      capGeo = buildCapGeometry();

      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      canvas.addEventListener('lostpointercapture', function () { if (dragging) { dragging = false; lastDragEnd = nowMs(); if (stageEl) stageEl.classList.remove('dragging'); } });
      /* GPU 컨텍스트를 잃었다가 돌아오면: 다음 프레임에 현재 딱지를 다시 준비 */
      canvas.addEventListener('webglcontextlost', function (ev) { ev.preventDefault(); ready = false; });
      canvas.addEventListener('webglcontextrestored', function () {
        try { ready = true; needRebuild = true; } catch (e) { ready = false; }
      });

      if (global.ResizeObserver) {
        try { new ResizeObserver(function () { resize(); }).observe(canvas); } catch (e) { /* ignore */ }
      }
      global.addEventListener('resize', resize);

      resize();
      ready = true;
      if (!looping) { looping = true; global.requestAnimationFrame(frame); }
      return true;
    } catch (e) {
      renderer = null; ready = false; return false;
    }
  }

  function show(kind, mode) {
    kind = (kind === 'red' || kind === 'green' || kind === 'yellow') ? kind : 'yellow';
    currentMode = PAL_MODES[mode] ? mode : 'youtube';
    currentKind = kind; /* 컨텍스트가 잠시 없어도 '원하는 딱지'는 기억 (복구 시 올바른 색·문구로 재생성) */
    if (!ready || !group) return false;
    disposeMesh(currentMesh);
    currentKind = kind;
    tiltZ = kind === 'yellow' ? -0.22 : 0;
    rot.x = 0; rot.y = 0; vel.x = 0; vel.y = 0; idleW = 0;
    try { currentMesh = makeMesh(kind, null, currentMode); group.add(currentMesh); } catch (e) { return false; }
    slam.active = true; slam.t0 = nowMs(); slam.impacted = false;
    return true;
  }

  function restamp() {
    if (!ready || !currentMesh) return false;
    rot.x = 0; rot.y = 0; vel.x = 0; vel.y = 0; idleW = 0;
    slam.active = true; slam.t0 = nowMs(); slam.impacted = false;
    return true;
  }

  /* 공유 카드용 스냅샷 (현재 딱지를 살짝 비스듬한 정면 각도로 렌더해 복사) */
  function snapshot() {
    if (!ready || !renderer || !currentMesh) return null;
    try {
      var sv = { rx: group.rotation.x, ry: group.rotation.y, rz: group.rotation.z, py: group.position.y, sc: group.scale.x };
      group.rotation.set(-0.2, -0.42, tiltZ);
      group.position.y = 0; group.scale.setScalar(1);
      renderer.render(scene, camera);
      var w = canvas.width, h = canvas.height;
      var out = document.createElement('canvas'); out.width = w; out.height = h;
      out.getContext('2d').drawImage(canvas, 0, 0);
      group.rotation.set(sv.rx, sv.ry, sv.rz); group.position.y = sv.py; group.scale.setScalar(sv.sc);
      renderer.render(scene, camera);
      return out;
    } catch (e) { return null; }
  }

  function setVisible(v) { isVisible = !!v; }
  function isReady() { return !!(ready && renderer); }
  function getKind() { return currentKind; }
  function getMode() { return currentMode; }
  function setImpactHandler(fn) { onImpact = fn; }
  /* 진단·QA용: 현재 회전값과 기울기 */
  function getRotation() { return { x: rot.x, y: rot.y, z: tiltZ, dragging: dragging, slam: slam.active }; }

  /* ============================================================
     3D 인트로(스플래시) 스테이지 — 빨간·논란·초록 딱지 3개 (v1.1.0)
     ------------------------------------------------------------
     · 결과 화면 딱지와 별도의 WebGL 캔버스/씬을 쓴다. 인트로가 끝나면 disposeIntro()로 정리.
     · 같은 병뚜껑 지오메트리·각인 텍스처(drawFace)·광택 재질(makeMesh)을 재사용한다.
     · 원근감 있는 밝은 스튜디오 환경맵 + 회전하는 포인트 라이트로 빛 반사가 흐른다.
     · t=0 기준 5초 타임라인: 뒤에서 날아와 회전하며 등장 → 부유·회전 → (앱이 페이드 아웃)
     ============================================================ */
  var intro = {
    canvas: null, renderer: null, scene: null, camera: null, group: null,
    caps: [], shadows: [], sparkles: [], shadowTex: null, sparkTex: null, sweep: null,
    ready: false, looping: false, disposed: true, t0: 0, raf: 0, aniso: 8,
    ro: null, onResize: null, onLost: null, placements: null, scale: 1, midY: 0,
    soft: false, lastDraw: 0, geo: null
  };
  var INTRO_ORDER = ['red', 'yellow', 'green'];
  var INTRO_LAND = {
    red:    { x: -2.02, y: 0.1,  z: 0.0,  s: 0.96, rx: 0.06,  ry: -0.32, rz: 0.15,  phase: 0.0, delay: 0 },
    yellow: { x: 0.0,   y: 0.42, z: 0.62, s: 1.08, rx: -0.05, ry: 0.0,   rz: -0.18, phase: 1.7, delay: 130 },
    green:  { x: 2.02,  y: 0.06, z: 0.0,  s: 0.96, rx: 0.05,  ry: 0.32,  rz: -0.13, phase: 3.1, delay: 260 }
  };
  var INTRO_PORT = {
    red:    { x: -1.08, y: -0.7,  z: 0.1,  s: 0.8,  rx: 0.06,  ry: -0.32, rz: 0.15,  phase: 0.0, delay: 0 },
    yellow: { x: 0.0,   y: 0.82,  z: 0.5,  s: 0.95, rx: -0.05, ry: 0.0,   rz: -0.18, phase: 1.7, delay: 130 },
    green:  { x: 1.08,  y: -0.7,  z: 0.1,  s: 0.8,  rx: 0.05,  ry: 0.32,  rz: -0.13, phase: 3.1, delay: 260 }
  };

  function easeOutBack(x) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }
  function easeInOutCubic(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  /* 소프트웨어 GL(SwiftShader 등) 감지 → 인트로를 가볍게(해상도·안티앨리어스·프레임 상한) */
  function detectSoftwareGL() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      var dbg = gl.getExtension('WEBGL_debug_renderer_info');
      var name = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : (gl.getParameter(gl.RENDERER) || '');
      try { var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); } catch (e2) {}
      return /swiftshader|llvmpipe|software|basic render/i.test(String(name));
    } catch (e) { return false; }
  }

  /* 밝은 프리미엄 스튜디오 환경맵 */
  function makeIntroEnvTexture() {
    var c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.42, '#fbf1df'); g.addColorStop(0.56, '#d9c4a2'); g.addColorStop(1, '#8f7757');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    function blob(bx, by, r, color, alpha) {
      var rg = x.createRadialGradient(bx, by, 4, bx, by, r);
      rg.addColorStop(0, 'rgba(' + color + ',' + alpha + ')');
      rg.addColorStop(1, 'rgba(' + color + ',0)');
      x.fillStyle = rg; x.fillRect(bx - r, by - r, r * 2, r * 2);
    }
    blob(180, 96, 230, '255,255,255', 1);
    blob(560, 70, 180, '255,244,214', 0.95);
    blob(850, 120, 200, '255,226,190', 0.9);
    blob(330, 300, 260, '255,255,255', 0.55);
    blob(740, 310, 260, '255,250,235', 0.55);
    blob(512, 470, 460, '255,236,206', 0.5);
    blob(60, 250, 150, '255,212,170', 0.4);
    return c;
  }

  /* 반짝이 별가루 텍스처 */
  function makeSparkTexture() {
    var S = 96, c = document.createElement('canvas'); c.width = c.height = S;
    var x = c.getContext('2d'); var cx = S / 2, cy = S / 2;
    var rg = x.createRadialGradient(cx, cy, 0, cx, cy, S * 0.5);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.22, 'rgba(255,255,255,.82)');
    rg.addColorStop(0.58, 'rgba(255,255,255,.16)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = rg; x.fillRect(0, 0, S, S);
    x.globalCompositeOperation = 'lighter';
    x.translate(cx, cy);
    x.fillStyle = 'rgba(255,255,255,.95)';
    var L = S * 0.47, W = S * 0.055;
    for (var k = 0; k < 2; k++) {
      x.beginPath();
      x.moveTo(0, -L); x.quadraticCurveTo(W, -W, L, 0); x.quadraticCurveTo(W, W, 0, L);
      x.quadraticCurveTo(-W, W, -L, 0); x.quadraticCurveTo(-W, -W, 0, -L);
      x.fill(); x.rotate(Math.PI / 2);
    }
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* 부드러운 바닥 그림자 텍스처 */
  function makeShadowTexture() {
    var S = 256, c = document.createElement('canvas'); c.width = S; c.height = S;
    var x = c.getContext('2d');
    var rg = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    rg.addColorStop(0, 'rgba(74,48,20,.62)'); rg.addColorStop(0.42, 'rgba(74,48,20,.36)'); rg.addColorStop(1, 'rgba(74,48,20,0)');
    x.fillStyle = rg; x.fillRect(0, 0, S, S);
    return new THREE.CanvasTexture(c);
  }

  function disposeIntroMesh(m) {
    if (!m) return;
    try {
      if (m.parent) m.parent.remove(m);
      var mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach(function (mat) {
        if (mat.map && mat.map.dispose) mat.map.dispose();
        if (mat.dispose) mat.dispose();
      });
    } catch (e) { /* ignore */ }
  }

  /* 화면 비율에 맞춰 카메라 거리·그룹 크기·바닥 중심을 계산 (가로 3열 / 세로 삼각 배치) */
  function layoutIntro() {
    if (!intro.camera || !intro.canvas) return;
    var w = intro.canvas.clientWidth, h = intro.canvas.clientHeight;
    if (!w || !h) return;
    try { if (intro.renderer) intro.renderer.setSize(w, h, false); } catch (e) {}
    var aspect = w / h;
    var cam = intro.camera;
    cam.aspect = aspect;
    var t = Math.tan(cam.fov * Math.PI / 360);
    var portrait = aspect < 0.95;
    var base = portrait ? INTRO_PORT : INTRO_LAND;
    intro.placements = base;
    var top = Math.max(base.red.y + base.red.s, base.yellow.y + base.yellow.s, base.green.y + base.green.s);
    var bot = Math.min(base.red.y - base.red.s, base.yellow.y - base.yellow.s, base.green.y - base.green.s);
    var midY = (top + bot) / 2;
    var wNeed = portrait ? 4.3 : 6.55;
    var hNeed = (top - bot) + 0.8;
    var z = Math.max(wNeed / (2 * t * aspect), hNeed / (2 * t));
    z = clamp(z, 4.2, 12.5);
    var visW = 2 * z * t * aspect, visH = 2 * z * t;
    var sc = Math.min(1, visW / wNeed, visH / hNeed);
    intro.scale = sc; intro.midY = midY * sc;
    if (intro.group) intro.group.scale.setScalar(sc);
    cam.position.set(0, midY * sc + z * 0.055, z);
    cam.lookAt(0, midY * sc, 0);
    cam.updateProjectionMatrix();
  }

  function introUpdate(now) {
    if (!intro.group || !intro.placements) return;
    var t = Math.max(0, now - intro.t0);
    var B = intro.placements;
    for (var i = 0; i < intro.caps.length; i++) {
      var m = intro.caps[i];
      var kind = m.userData.kind;
      var b = B[kind];
      var tt = Math.max(0, t - b.delay);
      var p = clamp(tt / 900, 0, 1);
      var e = 1 - Math.pow(1 - p, 3);
      var bk = easeOutBack(p);
      var bob = Math.sin(tt * 0.0017 + b.phase) * 0.08;
      var drift = Math.sin(tt * 0.0011 + b.phase * 1.3) * 0.045;
      m.position.set(b.x + drift * 0.5, b.y + bob + (1 - e) * -0.5, b.z + (1 - e) * -6.5);
      m.scale.setScalar(b.s * (0.28 + 0.72 * bk) * (0.5 + 0.5 * e));
      if (kind === 'yellow') {
        /* 가운데 논란딱지: 등장 뒤 1.15~3.05초에 한 바퀴 크게 돌고 정면으로 돌아와 살랑 */
        var spinT = clamp((t - 1150) / 1900, 0, 1);
        var spin = easeInOutCubic(spinT) * Math.PI * 2;
        m.rotation.y = b.ry + (1 - e) * 1.9 + spin + Math.sin(tt * 0.0013 + 0.4) * 0.2;
      } else {
        var dir = kind === 'red' ? 1 : -1;
        m.rotation.y = b.ry + (1 - e) * dir * 1.25 + Math.sin(tt * 0.0011 + b.phase) * 0.3;
      }
      m.rotation.x = b.rx + (1 - e) * 0.7 + Math.sin(tt * 0.00135 + b.phase) * 0.06;
      m.rotation.z = b.rz + (1 - e) * 0.35 + Math.sin(tt * 0.0019 + b.phase * 0.7) * 0.05;
      var sh = intro.shadows[i];
      if (sh) {
        var gy = b.y - b.s * 0.92 - 0.2;
        sh.position.set(b.x + drift * 0.5, gy, b.z * 0.6);
        var ss = b.s * e;
        sh.scale.set(2.5 * ss, 0.62 * ss, 1);
        sh.material.opacity = clamp(0.36 - bob * 1.1, 0.16, 0.42) * e;
      }
    }
    for (var k = 0; k < intro.sparkles.length; k++) {
      var sp = intro.sparkles[k];
      sp.rotation.y = t * sp.userData.ry + sp.userData.ph;
      sp.rotation.z = Math.sin(t * 0.0004 + sp.userData.ph) * 0.22;
      sp.position.y = Math.sin(t * 0.0011 + sp.userData.ph) * 0.1;
      sp.material.opacity = sp.userData.op * (0.55 + 0.45 * Math.sin(t * 0.0032 + sp.userData.ph));
      sp.scale.setScalar(0.85 + 0.3 * Math.sin(t * 0.004 + sp.userData.ph));
    }
    if (intro.sweep) {
      intro.sweep.position.set(Math.cos(t * 0.0016) * 4.4, 2.6 + Math.sin(t * 0.0021) * 1.2, 2.8 + Math.sin(t * 0.0012) * 1.4);
    }
  }

  function introFrame(now) {
    if (!intro.looping) return;
    intro.raf = global.requestAnimationFrame(introFrame);
    if (!intro.ready || document.hidden) return;
    /* 소프트웨어 GL은 약 24fps로 제한해 메인 스레드(카운트다운·타이머)가 막히지 않게 */
    if (intro.soft && now - intro.lastDraw < 40) return;
    intro.lastDraw = now;
    try {
      introUpdate(now);
      intro.renderer.render(intro.scene, intro.camera);
    } catch (e) { /* 렌더 오류가 인트로를 멈추지 않게 */ }
  }

  function disposeIntro() {
    intro.looping = false; intro.ready = false;
    if (intro.raf) { try { global.cancelAnimationFrame(intro.raf); } catch (e) {} intro.raf = 0; }
    if (intro.ro) { try { intro.ro.disconnect(); } catch (e) {} intro.ro = null; }
    if (intro.onResize) { try { global.removeEventListener('resize', intro.onResize); } catch (e) {} intro.onResize = null; }
    if (intro.canvas && intro.onLost) { try { intro.canvas.removeEventListener('webglcontextlost', intro.onLost); } catch (e) {} }
    intro.onLost = null;
    (intro.caps || []).forEach(function (m) { disposeIntroMesh(m); });
    (intro.shadows || []).forEach(function (s) {
      try { if (s.parent) s.parent.remove(s); if (s.material) s.material.dispose(); } catch (e) {}
    });
    (intro.sparkles || []).forEach(function (p) {
      try { if (p.parent) p.parent.remove(p); if (p.geometry) p.geometry.dispose(); if (p.material) p.material.dispose(); } catch (e) {}
    });
    if (intro.shadowTex) { try { intro.shadowTex.dispose(); } catch (e) {} }
    if (intro.sparkTex) { try { intro.sparkTex.dispose(); } catch (e) {} }
    if (intro.geo) { try { intro.geo.dispose(); } catch (e) {} intro.geo = null; }
    if (intro.scene && intro.scene.environment) { try { intro.scene.environment.dispose(); } catch (e) {} }
    var r = intro.renderer;
    intro.renderer = null; intro.scene = null; intro.camera = null; intro.group = null;
    intro.caps = []; intro.shadows = []; intro.sparkles = []; intro.sweep = null;
    intro.shadowTex = null; intro.sparkTex = null; intro.placements = null;
    intro.canvas = null; intro.disposed = true;
    if (r) { try { r.dispose(); } catch (e) {} try { if (r.forceContextLoss) r.forceContextLoss(); } catch (e) {} }
  }

  function initIntro(canvasEl) {
    disposeIntro();
    if (!canvasEl) return false;
    intro.canvas = canvasEl;
    var soft = detectSoftwareGL();
    intro.soft = soft;
    var r;
    try {
      r = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: !soft, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      intro.renderer = null; intro.canvas = null; return false;
    }
    intro.renderer = r;
    try {
      r.setPixelRatio(soft ? 1 : Math.min(global.devicePixelRatio || 1, 2));
      if (r.debug) r.debug.checkShaderErrors = false;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.08;
      if ('outputColorSpace' in r) r.outputColorSpace = THREE.SRGBColorSpace;
      r.setClearColor(0x000000, 0);
      intro.aniso = r.capabilities.getMaxAnisotropy ? r.capabilities.getMaxAnisotropy() : 8;

      var scene = new THREE.Scene();
      intro.scene = scene;
      intro.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
      intro.camera.position.set(0, 0.4, 6);

      var envTex = new THREE.CanvasTexture(makeIntroEnvTexture());
      envTex.mapping = THREE.EquirectangularReflectionMapping;
      envTex.colorSpace = THREE.SRGBColorSpace;
      var pmrem = new THREE.PMREMGenerator(r);
      pmrem.compileEquirectangularShader();
      var envRT = pmrem.fromEquirectangular(envTex);
      scene.environment = envRT.texture;
      envTex.dispose(); pmrem.dispose();

      scene.add(new THREE.AmbientLight(0xffffff, 0.5));
      var key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(3.4, 4.6, 5.8); scene.add(key);
      var fill = new THREE.DirectionalLight(0xffe7c8, 1.1); fill.position.set(-5, -1.6, 4); scene.add(fill);
      var rimL = new THREE.DirectionalLight(0xffffff, 1.8); rimL.position.set(-2.4, 3.8, -4); scene.add(rimL);
      intro.sweep = new THREE.PointLight(0xfff1cf, 45, 30, 1.6);
      intro.sweep.position.set(0, 2.4, 4);
      scene.add(intro.sweep);

      if (!capGeo) capGeo = buildCapGeometry();
      /* 인트로는 뚜껑 3개를 동시에 그리므로 살짝 가벼운 지오메트리 */
      var introGeo = buildCapGeometry(soft ? 22 : 28, soft ? 2 : 3);
      intro.geo = introGeo;
      var g = new THREE.Group();
      intro.group = g; scene.add(g);

      intro.shadowTex = makeShadowTexture();
      intro.caps = []; intro.shadows = [];
      INTRO_ORDER.forEach(function (kind, idx) {
        var mesh = makeMesh(kind, intro.aniso, 'youtube');
        mesh.geometry = introGeo;
        mesh.userData = { kind: kind, idx: idx };
        mesh.frustumCulled = false;
        g.add(mesh);
        intro.caps.push(mesh);
        var sh = new THREE.Sprite(new THREE.SpriteMaterial({ map: intro.shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
        g.add(sh);
        intro.shadows.push(sh);
      });

      intro.sparkTex = makeSparkTexture();
      intro.sparkles = [];
      var seed = 20261226;
      function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      var specs = [
        { n: 26, sz: 0.085, ry: 0.00022, ph: 0.3, op: 0.95 },
        { n: 26, sz: 0.135, ry: -0.00018, ph: 2.1, op: 0.9 },
        { n: 16, sz: 0.21, ry: 0.00013, ph: 4.0, op: 0.85 }
      ];
      var PALETTE = [[1, 0.86, 0.42], [1, 1, 1], [1, 0.62, 0.52], [0.55, 0.92, 0.68], [1, 0.76, 0.3]];
      specs.forEach(function (sp) {
        var pos = new Float32Array(sp.n * 3), col = new Float32Array(sp.n * 3);
        for (var i = 0; i < sp.n; i++) {
          pos[i * 3] = (rnd() * 2 - 1) * 3.6;
          pos[i * 3 + 1] = 0.35 + (rnd() * 2 - 1) * 1.9;
          pos[i * 3 + 2] = (rnd() * 2 - 1) * 1.4 + 0.3;
          var c = PALETTE[Math.floor(rnd() * PALETTE.length)];
          col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
        }
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        var pm = new THREE.PointsMaterial({
          size: sp.sz, map: intro.sparkTex, transparent: true, depthWrite: false, vertexColors: true,
          blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: sp.op
        });
        var pts = new THREE.Points(geo, pm);
        pts.userData = { sz: sp.sz, ry: sp.ry, ph: sp.ph, op: sp.op };
        pts.frustumCulled = false;
        g.add(pts);
        intro.sparkles.push(pts);
      });

      layoutIntro();

      intro.onResize = function () { layoutIntro(); };
      if (global.ResizeObserver) {
        try { intro.ro = new ResizeObserver(function () { layoutIntro(); }); intro.ro.observe(canvasEl); } catch (e) { intro.ro = null; }
      }
      global.addEventListener('resize', intro.onResize);
      intro.onLost = function (ev) { try { ev.preventDefault(); } catch (e) {} intro.ready = false; };
      canvasEl.addEventListener('webglcontextlost', intro.onLost);

      /* 웹폰트가 준비되면 각인 텍스처를 새 폰트로 다시 그린다 */
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
          if (!intro.ready || intro.disposed) return;
          intro.caps.forEach(function (m) {
            try {
              var face = m.material && m.material[0];
              if (!face || !face.map) return;
              var old = face.map;
              var nt = new THREE.CanvasTexture(drawFace(m.userData.kind, 'youtube'));
              nt.colorSpace = THREE.SRGBColorSpace; nt.anisotropy = intro.aniso;
              nt.wrapS = nt.wrapT = THREE.ClampToEdgeWrapping; nt.needsUpdate = true;
              face.map = nt; face.bumpMap = nt; face.needsUpdate = true;
              if (old && old.dispose) old.dispose();
            } catch (e) { /* ignore */ }
          });
        }).catch(function () {});
      }

      intro.disposed = false;
      intro.ready = true;
      intro.looping = true;
      intro.t0 = nowMs();
      introUpdate(intro.t0);
      try { r.render(scene, intro.camera); } catch (e) { /* ignore */ }
      intro.raf = global.requestAnimationFrame(introFrame);
      return true;
    } catch (e) {
      try { r.dispose(); } catch (e2) {}
      intro.renderer = null; intro.canvas = null; intro.ready = false;
      return false;
    }
  }

  global.DDAKJI_STICKER = {
    init: init, show: show, restamp: restamp, snapshot: snapshot, resize: resize,
    setVisible: setVisible, isReady: isReady, getKind: getKind, getMode: getMode, setImpactHandler: setImpactHandler, getRotation: getRotation, PAL: PAL, PAL_MODES: PAL_MODES,
    initIntro: initIntro, disposeIntro: disposeIntro, isIntroReady: isIntroReady, getIntroInfo: getIntroInfo,
    startIntro: function (t0) { intro.t0 = (typeof t0 === 'number' ? t0 : nowMs()); }
  };
  function isIntroReady() { return !!(intro.ready && intro.renderer); }
  /* 진단·QA용: 인트로 경과 시간과 딱지 3개의 현재 회전·위치 */
  function getIntroInfo() {
    return {
      ready: !!(intro.ready && intro.renderer), soft: intro.soft, t0: intro.t0,
      caps: intro.caps.map(function (m) {
        return {
          kind: m.userData.kind,
          rx: +m.rotation.x.toFixed(3), ry: +m.rotation.y.toFixed(3), rz: +m.rotation.z.toFixed(3),
          x: +m.position.x.toFixed(3), y: +m.position.y.toFixed(3), z: +m.position.z.toFixed(3),
          s: +m.scale.x.toFixed(3)
        };
      })
    };
  }
})(typeof window !== 'undefined' ? window : this);
