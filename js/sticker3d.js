/* ============================================================
   딱지판독기 v1.0.0 — 인터랙티브 3D 딱지 (Three.js r159 · 로컬 벤더)
   ------------------------------------------------------------
   · 병뚜껑 모양 물결 가장자리(ExtrudeGeometry) + MeshPhysicalMaterial(광택 clearcoat)
   · 상단 면에 캔버스 텍스처(각인 글자+링) → map + bumpMap 으로 입체 엠보싱 느낌
   · 판정 색: red(강의팔이?) · green(정상·유익) · yellow(논란딱지 · 기울어짐)
   · 쾅! 찍히는 슬램 애니메이션 → 충돌 순간 onImpact(kind) 콜백
   · 마우스 드래그 · 터치 스와이프로 직접 돌리기(관성 + 유휴 시 자동 살랑)
   · WebGL 미지원/실패 시 init() 이 false → 앱은 CSS 딱지로 자동 대체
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

  var PAL = {
    red: {
      c1: '#ff9d8a', c2: '#dc1e33', c3: '#69070f', ink: '#ffffff', accent: '#ffe18c',
      kicker: '강의팔이 의심', main: '강의팔이?', sub: '주의 · 빨간딱지', bottom: '딱지판독기 · v1.0.0', rim: 0x8a0f1c
    },
    green: {
      c1: '#b9f8cf', c2: '#15a05a', c3: '#044a2a', ink: '#ffffff', accent: '#fff6b0',
      kicker: '정상 · 유익 신호', main: '정상·유익', sub: '인증 · 초록딱지', bottom: '딱지판독기 · v1.0.0', rim: 0x0a5a37
    },
    yellow: {
      c1: '#fff0ad', c2: '#ec9f19', c3: '#7a4700', ink: '#ffffff', accent: '#fffbe0',
      kicker: '반반 가능성', main: '논란딱지', sub: '반반 · 직접 확인', bottom: '딱지판독기 · v1.0.0', rim: 0x9a6006
    }
  };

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
  function drawFace(kind) {
    var P = PAL[kind] || PAL.yellow;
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
  function buildCapGeometry() {
    var R = 1.0, bumps = 32, N = bumps * 12;
    var shape = new THREE.Shape();
    for (var i = 0; i <= N; i++) {
      var a = i / N * Math.PI * 2;
      var r = R * (1 + 0.03 * Math.sin(a * bumps));
      var px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) shape.moveTo(px, py); else shape.lineTo(px, py);
    }
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 4, curveSegments: 1, steps: 1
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

  function makeMesh(kind) {
    var tex = new THREE.CanvasTexture(drawFace(kind));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    var P = PAL[kind] || PAL.yellow;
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
          if (currentKind) { currentMesh = makeMesh(currentKind); group.add(currentMesh); }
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

  function show(kind) {
    kind = PAL[kind] ? kind : 'yellow';
    currentKind = kind; /* 컨텍스트가 잠시 없어도 '원하는 딱지'는 기억 (복구 시 올바른 색으로 재생성) */
    if (!ready || !group) return false;
    disposeMesh(currentMesh);
    currentKind = kind;
    tiltZ = kind === 'yellow' ? -0.22 : 0;
    rot.x = 0; rot.y = 0; vel.x = 0; vel.y = 0; idleW = 0;
    try { currentMesh = makeMesh(kind); group.add(currentMesh); } catch (e) { return false; }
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
  function setImpactHandler(fn) { onImpact = fn; }
  /* 진단·QA용: 현재 회전값과 기울기 */
  function getRotation() { return { x: rot.x, y: rot.y, z: tiltZ, dragging: dragging, slam: slam.active }; }

  global.DDAKJI_STICKER = {
    init: init, show: show, restamp: restamp, snapshot: snapshot, resize: resize,
    setVisible: setVisible, isReady: isReady, getKind: getKind, setImpactHandler: setImpactHandler, getRotation: getRotation, PAL: PAL
  };
})(typeof window !== 'undefined' ? window : this);
