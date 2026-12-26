/* ============================================================
   딱지판독기 v2.0.0 — 결과 딱지 카드 PNG 렌더 (Canvas 2D · 1080×1350)
   · 3D 딱지 스냅샷(있으면) 또는 2D 딱지 그림을 넣어 바이럴 공유용 카드 생성
   · 모드별 문구·모드명·고지 문구를 카드에 명확히 표기
   · 외부 라이브러리 0 · 폰트는 페이지 폰트(Pretendard / Black Han Sans) 사용
   ============================================================ */
(function (global) {
  'use strict';

  var W = 1080, H = 1350;
  var VERSION = '2.0.0';
  var DISCLAIMER = '공개 정보·패턴 기반 참고용 분석 — 사실·법적 판정 아님';
  var MODE_LABELS = { youtube: '유튜브 강의팔이', smishing: '스미싱·사기 문자', ad: '광고·협찬 글' };
  var MODE_ICONS = { youtube: '📺', smishing: '📩', ad: '💰' };
  var SCORE_LABELS = { youtube: '강의팔이 의심 위험 점수', smishing: '스미싱 의심 위험 점수', ad: '뒷광고·과장 의심 위험 점수' };

  var KIND = {
    red: { main: '#d7263d', deep: '#8c1022', soft: '#fde8ea', line: '#f0a9b3', c1: '#ff9d8a', c2: '#dc1e33', c3: '#69070f' },
    yellow: { main: '#e39a12', deep: '#7a4700', soft: '#fff3d6', line: '#ecc67a', c1: '#fff0ad', c2: '#ec9f19', c3: '#7a4700' },
    green: { main: '#13915c', deep: '#0a5a37', soft: '#e3f7ec', line: '#98d2b5', c1: '#b9f8cf', c2: '#15a05a', c3: '#044a2a' }
  };
  /* 3D 딱지와 같은 모드별 문구 (2D 대체 딱지용) */
  var MODE_TEXT = {
    youtube: {
      red: { mainText: '강의팔이?', kicker: '강의팔이 의심' },
      yellow: { mainText: '논란딱지', kicker: '반반 가능성' },
      green: { mainText: '정상·유익', kicker: '정상 · 유익 신호' }
    },
    smishing: {
      red: { mainText: '스미싱 의심', kicker: '스미싱·피싱 의심' },
      yellow: { mainText: '확인 필요', kicker: '반반 · 확인 필요' },
      green: { mainText: '안전 신호', kicker: '공식·안전 신호' }
    },
    ad: {
      red: { mainText: '뒷광고 의심', kicker: '뒷광고·과장 의심' },
      yellow: { mainText: '협찬·홍보성', kicker: '협찬 표기·홍보성' },
      green: { mainText: '균형 리뷰', kicker: '내돈내산·균형 리뷰' }
    }
  };
  var SHORT_NAMES = {
    youtube: { hook: '후킹·과장', money: '수익·금액', funnel: '유입·퍼널', verify: '검증·구체성', auto: '양산·자동화', value: '학습 가치' },
    smishing: { urgency: '긴급·공포', lure: '금전·혜택', link: '위험 링크', sender: '발신·위험', official: '공식·기관', safe: '안전 안내' },
    ad: { hype: '과장·단정', push: '구매·제휴', hidden: '대가성 미표기', disclosure: '대가성 표기', balance: '균형·단점', evidence: '실측·근거' }
  };
  var FONT = 'Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  var DISPLAY = '"Black Han Sans", "Jua", ' + FONT;

  var lastDrawn = null;

  function rr(x, rx, ry, w, h, r) {
    x.beginPath();
    x.moveTo(rx + r, ry); x.lineTo(rx + w - r, ry); x.arcTo(rx + w, ry, rx + w, ry + r, r);
    x.lineTo(rx + w, ry + h - r); x.arcTo(rx + w, ry + h, rx + w - r, ry + h, r);
    x.lineTo(rx + r, ry + h); x.arcTo(rx, ry + h, rx, ry + h - r, r);
    x.lineTo(rx, ry + r); x.arcTo(rx, ry, rx + r, ry, r); x.closePath();
  }
  function fit(x, text, maxW) {
    text = String(text || '');
    if (x.measureText(text).width <= maxW) return text;
    var t = text;
    while (t.length > 1 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }
  function wrap(x, text, maxW, maxLines) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    var lines = [], cur = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (x.measureText(cur + ch).width > maxW) {
        lines.push(cur); cur = ch;
        if (lines.length === maxLines) break;
      } else cur += ch;
    }
    if (lines.length < maxLines && cur) lines.push(cur);
    if (lines.length === maxLines && (cur.length < text.length - (lines.join('').length - cur.length))) {
      var consumed = lines.join('').length;
      if (consumed < text.length) lines[maxLines - 1] = fit(x, lines[maxLines - 1] + '…', maxW);
    }
    return lines.length ? lines : [''];
  }
  function softBlob(x, bx, by, r, color, alpha) {
    var g = x.createRadialGradient(bx, by, 4, bx, by, r);
    g.addColorStop(0, 'rgba(' + color + ',' + alpha + ')');
    g.addColorStop(1, 'rgba(' + color + ',0)');
    x.fillStyle = g; x.fillRect(bx - r, by - r, r * 2, r * 2);
  }

  /* 3D 스냅샷이 없을 때(WebGL 미지원) 카드에 그릴 2D 딱지 */
  function drawFlatCap(x, cx, cy, R, k, txt) {
    x.save();
    x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.closePath();
    var g = x.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 1.05);
    g.addColorStop(0, k.c1); g.addColorStop(0.55, k.c2); g.addColorStop(1, k.c3);
    x.fillStyle = g; x.fill();
    x.lineWidth = 16; x.strokeStyle = 'rgba(255,255,255,.95)'; x.stroke();
    x.beginPath(); x.arc(cx, cy, R * 0.84, 0, Math.PI * 2); x.setLineDash([14, 11]); x.lineWidth = 7; x.strokeStyle = 'rgba(255,255,255,.72)'; x.stroke(); x.setLineDash([]);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '800 ' + Math.round(R * 0.15) + 'px ' + FONT; x.fillStyle = 'rgba(0,0,0,.3)';
    x.fillText(txt.kicker, cx, cy - R * 0.58);
    x.fillStyle = '#fff'; x.fillText(txt.kicker, cx, cy - R * 0.585);
    var mainFont = Math.round(R * 0.56);
    x.font = '400 ' + mainFont + 'px ' + DISPLAY;
    var mw = x.measureText(txt.mainText).width;
    if (mw > R * 1.62) { mainFont = Math.max(28, Math.floor(mainFont * (R * 1.62) / mw)); x.font = '400 ' + mainFont + 'px ' + DISPLAY; }
    x.shadowColor = 'rgba(0,0,0,.38)'; x.shadowBlur = 0; x.shadowOffsetY = 8;
    x.fillStyle = '#fff'; x.fillText(txt.mainText, cx, cy + 4);
    x.shadowColor = 'transparent'; x.shadowOffsetY = 10;
    x.font = '800 ' + Math.round(R * 0.115) + 'px ' + FONT; x.fillStyle = 'rgba(0,0,0,.32)';
    x.fillText('딱지판독기 · v' + VERSION, cx, cy + R * 0.66);
    x.restore();
  }

  function render(res, stickerCanvas) {
    var mode = MODE_LABELS[res.mode] ? res.mode : 'youtube';
    var kind = KIND[res.verdict] ? res.verdict : 'yellow';
    var k = KIND[kind];
    var txt = MODE_TEXT[mode][kind];
    var shortNames = SHORT_NAMES[mode];
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    if (!x) return c;

    /* 배경 */
    x.fillStyle = '#f7f1e6'; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(120,90,40,.08)';
    for (var gy = 14; gy < H; gy += 28) for (var gx = 14; gx < W; gx += 28) { x.beginPath(); x.arc(gx, gy, 1.7, 0, Math.PI * 2); x.fill(); }
    softBlob(x, 880, 140, 420, '255,255,255', 0.9);
    softBlob(x, 950, 520, 460, kind === 'green' ? '150,230,190' : kind === 'red' ? '255,180,170' : '255,225,150', 0.55);
    softBlob(x, 90, 1200, 420, '255,244,215', 0.8);

    /* 헤더 */
    x.save();
    var bg = x.createRadialGradient(54, 56, 4, 64, 66, 32);
    bg.addColorStop(0, k.c1); bg.addColorStop(0.58, k.c2); bg.addColorStop(1, k.c3);
    x.beginPath(); x.arc(64, 66, 30, 0, Math.PI * 2); x.fillStyle = bg; x.fill();
    x.lineWidth = 4; x.strokeStyle = 'rgba(255,255,255,.92)'; x.setLineDash([6, 5]); x.stroke(); x.setLineDash([]);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 27px ' + FONT; x.fillStyle = '#fff'; x.fillText('딱', 64, 68);
    x.textAlign = 'left';
    x.font = '900 44px ' + FONT; x.fillStyle = '#211b14'; x.fillText('딱지판독기', 112, 68);
    x.textAlign = 'right';
    var headerText = '모드 · ' + MODE_ICONS[mode] + ' ' + MODE_LABELS[mode];
    x.font = '800 27px ' + FONT; x.fillStyle = '#8a8071'; x.fillText(headerText, W - 72, 68);
    x.restore();

    /* 모드 배지 (왼쪽 헤더 아래) */
    x.save();
    x.textAlign = 'left'; x.textBaseline = 'middle';
    x.font = '800 24px ' + FONT;
    var modeTag = MODE_ICONS[mode] + ' ' + MODE_LABELS[mode] + ' 판독';
    var mtw = x.measureText(modeTag).width + 44;
    rr(x, 72, 104, mtw, 48, 24); x.fillStyle = k.soft; x.fill();
    x.lineWidth = 2.5; x.strokeStyle = k.main; x.stroke();
    x.fillStyle = k.deep; x.fillText(modeTag, 72 + 22, 129);
    x.restore();

    /* 딱지 */
    var cx = W / 2, cy = 442, size = 502;
    x.save();
    var sg = x.createRadialGradient(cx, cy + size * 0.4, 10, cx, cy + size * 0.4, size * 0.42);
    sg.addColorStop(0, 'rgba(40,25,5,.28)'); sg.addColorStop(1, 'rgba(40,25,5,0)');
    x.fillStyle = sg;
    x.beginPath(); x.ellipse(cx, cy + size * 0.405, size * 0.4, size * 0.075, 0, 0, Math.PI * 2); x.fill();
    x.restore();
    var drewSticker = false;
    if (stickerCanvas && stickerCanvas.width > 0) {
      try { x.drawImage(stickerCanvas, cx - size / 2, cy - size / 2, size, size); drewSticker = true; } catch (e) { drewSticker = false; }
    }
    if (!drewSticker) drawFlatCap(x, cx, cy, size * 0.44, k, txt);

    /* 판정 알약 */
    x.save();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 48px ' + FONT;
    var pillText = res.verdictLabel + ' · ' + res.verdictTitle;
    var tw = x.measureText(pillText).width;
    var pw = tw + 108, ph = 86, px = cx - pw / 2, py = 720;
    rr(x, px, py, pw, ph, 43); x.fillStyle = k.main; x.fill();
    x.lineWidth = 4; x.strokeStyle = '#211b14'; x.stroke();
    x.shadowColor = 'rgba(33,27,20,.9)'; x.shadowOffsetX = 5; x.shadowOffsetY = 5; x.shadowBlur = 0;
    rr(x, px, py, pw, ph, 43); x.fillStyle = k.main; x.fill();
    x.shadowColor = 'transparent'; x.shadowOffsetX = 0; x.shadowOffsetY = 0;
    x.fillStyle = (kind === 'yellow') ? '#2b1a00' : '#ffffff';
    x.fillText(pillText, cx, py + ph / 2 + 3);
    x.restore();

    /* 위험 점수 */
    x.save();
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.font = '800 30px ' + FONT; x.fillStyle = '#5f5648';
    var scoreLabel = SCORE_LABELS[mode];
    x.fillText(scoreLabel, 76, 858);
    x.font = '400 116px ' + DISPLAY; x.fillStyle = k.main;
    x.fillText(String(res.score), 72, 970);
    var sw2 = x.measureText(String(res.score)).width;
    x.font = '800 36px ' + FONT; x.fillStyle = '#8a8071';
    x.fillText('/100', 78 + sw2 + 10, 968);
    /* 신뢰도 배지 (오른쪽) */
    x.textAlign = 'right';
    x.font = '800 28px ' + FONT;
    var confText = '근거 · ' + res.confidence.label;
    var cw = x.measureText(confText).width + 44;
    rr(x, W - 76 - cw, 890, cw, 58, 29); x.fillStyle = k.soft; x.fill();
    x.lineWidth = 3; x.strokeStyle = k.main; x.stroke();
    x.fillStyle = k.deep; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(confText, W - 76 - cw / 2, 920);
    x.restore();

    /* 제목 · 채널 */
    x.save();
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.font = '800 32px ' + FONT; x.fillStyle = '#211b14';
    var lines = wrap(x, res.title || '(내용 없음)', 930, 2);
    for (var li = 0; li < lines.length; li++) x.fillText(lines[li], 76, 1018 + li * 42);
    var afterTitle = 1018 + lines.length * 42;
    x.font = '700 27px ' + FONT; x.fillStyle = '#8a8071';
    var channelLine;
    if (mode === 'youtube') channelLine = '📺 ' + (res.channel || '(채널명 없음)');
    else channelLine = (mode === 'smishing' ? '📩 ' : '💰 ') + (res.channel || '붙여넣은 글') + ' · ' + (res.textLength || 0) + '자';
    x.fillText(fit(x, channelLine, 930), 76, afterTitle + 4);
    x.restore();

    /* 6대 지표 미니 게이지 */
    x.save();
    var baseY = Math.max(1142, afterTitle + 44), colW = 316, rowH = 56;
    for (var i = 0; i < res.indicators.length && i < 6; i++) {
      var ind = res.indicators[i];
      var col = i % 3, row = Math.floor(i / 3);
      var bx = 76 + col * colW, by = baseY + row * rowH;
      var isTrust = ind.group === 'trust';
      x.textAlign = 'left'; x.textBaseline = 'middle';
      x.font = '800 23px ' + FONT; x.fillStyle = '#211b14';
      x.fillText(shortNames[ind.key] || ind.name, bx, by);
      x.font = '800 22px ' + FONT; x.fillStyle = isTrust ? '#0a5a37' : k.main; x.textAlign = 'right';
      x.fillText(String(ind.value), bx + 286, by);
      x.fillStyle = isTrust ? '#dcefe4' : '#eee2cf';
      rr(x, bx, by + 18, 286, 11, 6); x.fill();
      var val = Math.max(0, Math.min(100, ind.value));
      if (val > 0) {
        x.fillStyle = isTrust ? '#13915c' : k.main;
        rr(x, bx, by + 18, Math.max(11, 286 * val / 100), 11, 6); x.fill();
      }
    }
    x.restore();

    /* 푸터 (고지 문구 · 모드명 · 버전) */
    x.save();
    x.strokeStyle = 'rgba(33,27,20,.14)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(76, 1254); x.lineTo(W - 76, 1254); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.font = '800 22px ' + FONT; x.fillStyle = '#5f5648';
    x.fillText(DISCLAIMER, W / 2, 1292);
    x.font = '700 20px ' + FONT; x.fillStyle = '#8a8071';
    x.fillText('© 2026 원철프로그램연구소 · 딱지판독기 v' + VERSION + ' · ' + MODE_ICONS[mode] + ' ' + MODE_LABELS[mode], W / 2, 1328);
    x.restore();

    lastDrawn = {
      mode: mode, modeLabel: MODE_LABELS[mode], headerText: headerText, modeTag: modeTag,
      scoreLabel: scoreLabel, disclaimer: DISCLAIMER, title: res.title || '', channelLine: channelLine,
      version: VERSION, width: W, height: H
    };
    return c;
  }

  function toBlob(canvas) {
    return new Promise(function (resolve) {
      if (!canvas) { resolve(null); return; }
      if (canvas.toBlob) {
        canvas.toBlob(function (b) { resolve(b); }, 'image/png');
      } else { resolve(null); }
    });
  }

  global.DDAKJI_CARD = {
    W: W, H: H, VERSION: VERSION, DISCLAIMER: DISCLAIMER, MODE_LABELS: MODE_LABELS,
    render: render, toBlob: toBlob, lastDrawn: function () { return lastDrawn; }
  };
})(typeof window !== 'undefined' ? window : this);
