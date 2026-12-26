/* ============================================================
   딱지판독기 v2.0.0 — 메인 컨트롤러 (3종 멀티 판독 모드)
   · ① 유튜브 강의팔이: 링크 파싱 → YouTube oEmbed(제목·채널·썸네일) → 패턴 분석 → 3D 딱지
   · ② 스미싱·사기 문자: 문자 본문·URL 붙여넣기 → 브라우저 내부 룰 엔진 (서버 전송 0)
   · ③ 광고·협찬 글: 글 본문 붙여넣기 → 브라우저 내부 룰 엔진 (서버 전송 0)
   · 설명란·고정댓글 붙여넣기 재판독 · PNG 카드 · 요약/링크 복사 · 최근 기록(localStorage, 모드 배지)
   · 어떤 오류에도 멈추지 않고 안내 메시지로 이어짐
   ============================================================ */
(function (global) {
  'use strict';

  var A = global.DDAKJI_ANALYZER;
  var AX = { smishing: global.DDAKJI_SMISHING, ad: global.DDAKJI_AD };
  var S = global.DDAKJI_SAMPLES;
  var STICKER = global.DDAKJI_STICKER;
  var SOUND = global.DDAKJI_SOUND;
  var CARD = global.DDAKJI_CARD;
  var INTRO = global.DDAKJI_INTRO;

  var HKEY = 'ddakji.history.v1';
  var SKEY = 'ddakji.sound.v1';
  var MAX_HISTORY = 12;

  var KEY_ORDER = ['youtube', 'smishing', 'ad'];
  var TAB_IDS = { youtube: 'tabYoutube', smishing: 'tabSmishing', ad: 'tabAd' };
  var PANEL_IDS = { youtube: 'panelYoutube', smishing: 'panelSmishing', ad: 'panelAd' };

  var MODES = {
    youtube: {
      key: 'youtube', badge: '📺 유튜브', tabLabel: '📺 유튜브 강의팔이', name: '유튜브 강의팔이', metaIcon: '🎬',
      scoreLabel: '강의팔이 의심 위험 점수',
      caps: { red: '강의팔이?', yellow: '논란딱지', green: '정상·유익' },
      mini: {
        red: { cap: '강의팔이?', desc: '강의팔이 의심' },
        yellow: { cap: '논란딱지', desc: '반반 · 애매' },
        green: { cap: '정상·유익', desc: '정상 · 유익' }
      },
      heroBadge: '🏷️ 유튜브 링크 하나로 3초 판독 · 무료 · 설치 없음',
      heroTitle: '이 영상, <span class="hl-red">강의팔이</span>일까?<br>딱지부터 <span class="hl-ink">찍어</span> 드립니다',
      heroSub: '유튜브 링크를 넣으면 제목·채널명(그리고 붙여넣은 설명란)의 표현 패턴을 분석해 <b>3D 빨간딱지 · 논란딱지 · 초록딱지</b>를 찍어 드려요. 왜 그렇게 봤는지 근거와 직접 확인할 체크리스트도 함께 나와요.',
      indicatorsTitle: '📊 6대 분석 지표',
      indicatorsDesc: '왼쪽 세 개(빨간 계열)는 <b>의심 신호</b>, 오른쪽 두 개(초록 계열)는 <b>신뢰 신호</b>예요. 값이 높을수록 그 신호가 강해요.',
      redTitle: '🔴 왜 강의팔이 의심인가요?',
      greenTitle: '🟢 왜 정상·유익일 수 있나요?',
      disclaimer: '※ 이 결과는 공개된 제목·채널명(과 직접 붙여넣은 글)의 <b>표현 패턴</b>만 본 참고용 분석이며, 특정 채널·인물·영상에 대한 <b>사실 또는 법적 판정이 아닙니다</b>. 점수가 높다고 강의팔이 영상이라고 단정할 수 없어요.'
    },
    smishing: {
      key: 'smishing', badge: '📩 스미싱', tabLabel: '📩 스미싱·사기 문자', name: '스미싱·사기 문자', metaIcon: '📩',
      scoreLabel: '스미싱 의심 위험 점수',
      caps: { red: '스미싱 의심', yellow: '확인 필요', green: '안전 신호' },
      mini: {
        red: { cap: '스미싱?', desc: '스미싱 의심' },
        yellow: { cap: '확인 필요', desc: '반반 · 확인 필요' },
        green: { cap: '안전 신호', desc: '안전 · 공식 안내' }
      },
      heroBadge: '🏷️ 문자·URL 하나로 3초 판독 · 무료 · 설치 없음',
      heroTitle: '이 문자, <span class="hl-red">스미싱</span>일까?<br>딱지부터 <span class="hl-ink">찍어</span> 드립니다',
      heroSub: '받은 문자·카톡 메시지나 의심 URL을 붙여넣으면 긴급·공포 유도, 금전·혜택 미끼, 위험 링크 패턴을 분석해 <b>3D 빨간딱지 · 논란딱지 · 초록딱지</b>를 찍어 드려요. 입력한 문자는 <b>서버로 전송되지 않고</b> 이 브라우저 안에서만 분석돼요.',
      indicatorsTitle: '📊 6대 분석 지표',
      indicatorsDesc: '빨간 계열 네 개는 <b>위험 신호</b>, 초록 계열 두 개는 <b>공식·안전 신호</b>예요. 값이 높을수록 그 신호가 강해요.',
      redTitle: '🔴 왜 스미싱 의심인가요?',
      greenTitle: '🟢 왜 안전 신호인가요?',
      disclaimer: '※ 이 결과는 붙여넣은 문자·메시지의 <b>표현 패턴</b>만 본 참고용 분석이며, 실제 사기 여부에 대한 <b>사실 또는 법적 판정이 아닙니다</b>. 링크는 누르지 말고 공식 앱·114/112·스미싱 차단 번호로 직접 확인하세요.'
    },
    ad: {
      key: 'ad', badge: '💰 광고', tabLabel: '💰 광고·협찬 글', name: '광고·협찬 글', metaIcon: '💰',
      scoreLabel: '뒷광고·과장 의심 위험 점수',
      caps: { red: '뒷광고 의심', yellow: '협찬·홍보성', green: '균형 리뷰' },
      mini: {
        red: { cap: '뒷광고?', desc: '뒷광고 의심' },
        yellow: { cap: '협찬·홍보성', desc: '반반 · 홍보성' },
        green: { cap: '균형 리뷰', desc: '내돈내산 · 균형' }
      },
      heroBadge: '🏷️ 글 본문 하나로 3초 판독 · 무료 · 설치 없음',
      heroTitle: '이 글, <span class="hl-red">광고·협찬</span>일까?<br>딱지부터 <span class="hl-ink">찍어</span> 드립니다',
      heroSub: '블로그·인스타·유튜브·커뮤니티 글 본문을 붙여넣으면 과장·단정 홍보, 구매·제휴 유입, 공정위 대가성 표기(또는 ‘내돈내산’ 모순)를 분석해 <b>3D 빨간딱지 · 논란딱지 · 초록딱지</b>를 찍어 드려요. 입력한 글은 <b>서버로 전송되지 않고</b> 이 브라우저 안에서만 분석돼요.',
      indicatorsTitle: '📊 6대 분석 지표',
      indicatorsDesc: '빨간 계열 세 개는 <b>의심 신호</b>, 초록 계열 세 개는 <b>표기·균형·근거 신호</b>예요. 값이 높을수록 그 신호가 강해요.',
      redTitle: '🔴 왜 뒷광고·과장 의심인가요?',
      greenTitle: '🟢 왜 균형 리뷰일 수 있나요?',
      disclaimer: '※ 이 결과는 붙여넣은 글의 <b>표현 패턴</b>만 본 참고용 분석이며, 특정 제품·브랜드·작성자에 대한 <b>사실 또는 법적 판정이 아닙니다</b>. 실제 대가 관계는 공정위 표기와 원문을 직접 확인하세요.'
    }
  };

  var state = {
    mode: 'youtube', res: null, results: { youtube: null, smishing: null, ad: null },
    textByMode: { youtube: '', smishing: '', ad: '' },
    text: '', sound: true, history: [], busy: false,
    cardUrl: null, cardCanvas: null, gallery: false, currentKey: '',
    burstCount: 0, impactKinds: []
  };

  function $(id) { return document.getElementById(id); }
  function now() { return Date.now(); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtTime(ts) {
    var d = new Date(ts), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function modeOf(res) { return (res && res.mode && MODES[res.mode]) ? res.mode : 'youtube'; }
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(36);
  }

  /* ───── 링크 파싱 ───── */
  function extractId(input) {
    var s = String(input || '').trim();
    if (!s) return null;
    var m;
    if ((m = s.match(/^[A-Za-z0-9_-]{11}$/))) return m[0];
    if (/youtu\.be\//i.test(s)) { m = s.match(/youtu\.be\/([A-Za-z0-9_-]{11})/); if (m) return m[1]; }
    if (/youtube(?:-nocookie)?\.com/i.test(s) || /^\/?(?:watch\?|shorts\/|live\/|embed\/|v\/)/i.test(s)) {
      if ((m = s.match(/[?&]v=([A-Za-z0-9_-]{11})/))) return m[1];
      if ((m = s.match(/\/(?:shorts|live|embed|v)\/([A-Za-z0-9_-]{11})/))) return m[1];
    }
    if ((m = s.match(/[?&]v=([A-Za-z0-9_-]{11})/))) return m[1];
    if ((m = s.match(/\/(?:shorts|live|embed|v)\/([A-Za-z0-9_-]{11})/))) return m[1];
    return null;
  }

  function pageLink(id) {
    var base = '';
    try { base = location.href.split('#')[0]; } catch (e) { base = ''; }
    return base + '#v=' + encodeURIComponent(id || '');
  }

  /* ───── YouTube oEmbed ───── */
  function fetchOEmbed(id) {
    return new Promise(function (resolve) {
      var done = false;
      function fin(r) { if (!done) { done = true; resolve(r); } }
      var ctrl = null, timer = null;
      try {
        if (typeof AbortController !== 'undefined') ctrl = new AbortController();
        timer = setTimeout(function () { try { if (ctrl) ctrl.abort(); } catch (e) {} fin({ ok: false, error: 'timeout' }); }, 9000);
        var url = 'https://www.youtube.com/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id) + '&format=json';
        var init = { method: 'GET', headers: { 'Accept': 'application/json' } };
        if (ctrl) init.signal = ctrl.signal;
        fetch(url, init).then(function (r) {
          if (!r.ok) throw new Error('http ' + r.status);
          return r.json();
        }).then(function (j) {
          clearTimeout(timer); fin({ ok: true, data: j });
        }).catch(function (e) {
          clearTimeout(timer); fin({ ok: false, error: String(e && e.message || e) });
        });
      } catch (e) { clearTimeout(timer); fin({ ok: false, error: String(e && e.message || e) }); }
    });
  }

  function ensureFonts() {
    try {
      if (document.fonts && document.fonts.load) {
        return Promise.all([
          document.fonts.load('400 100px "Black Han Sans"', '강의팔이?정상·유익논란딱지스미싱의심확인필요안전신호뒷광고협찬홍보성균형리뷰'),
          document.fonts.load('800 40px Pretendard', '딱지판독기'),
          document.fonts.load('800 40px "Noto Sans KR"', '딱지판독기')
        ]).then(function () { return document.fonts.ready; }).catch(function () { return null; });
      }
    } catch (e) { /* ignore */ }
    return Promise.resolve(null);
  }

  /* ───── 오류/토스트 ───── */
  var toastTimer = null;
  function toast(msg, isErr) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = 'toast' + (isErr ? ' err' : ''); }, 2600);
  }
  function showError(msg) {
    var e = $('urlError'); if (!e) return;
    e.textContent = msg; e.hidden = false;
  }
  function hideError() {
    var e = $('urlError'); if (e) { e.hidden = true; e.textContent = ''; }
    var u = $('urlInput'); if (u) u.classList.remove('is-error');
  }
  function showModeError(mode, msg) {
    var e = $(mode === 'smishing' ? 'smishError' : 'adError'); if (!e) return;
    e.textContent = msg; e.hidden = false;
  }
  function hideModeError(mode) {
    var e = $(mode === 'smishing' ? 'smishError' : 'adError');
    if (e) { e.hidden = true; e.textContent = ''; }
    var ta = $(mode === 'smishing' ? 'smishInput' : 'adInput');
    if (ta) ta.classList.remove('is-error');
  }

  /* ───── 모드 탭 ───── */
  function setMode(mode, opts) {
    if (!MODES[mode]) mode = 'youtube';
    opts = opts || {};
    var changed = state.mode !== mode;
    state.mode = mode;
    var M = MODES[mode];

    KEY_ORDER.forEach(function (k) {
      var tab = $(TAB_IDS[k]);
      if (tab) {
        var on = k === mode;
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
        tab.classList.toggle('is-active', on);
      }
      var panel = $(PANEL_IDS[k]);
      if (panel) panel.hidden = k !== mode;
    });
    var card = $('judgeCard'); if (card) card.setAttribute('data-mode', mode);
    try { document.body.setAttribute('data-mode', mode); } catch (e) {}

    if ($('heroBadge')) $('heroBadge').textContent = M.heroBadge;
    if ($('heroTitle')) $('heroTitle').innerHTML = M.heroTitle;
    if ($('heroSub')) $('heroSub').innerHTML = M.heroSub;
    if ($('miniCapRed')) $('miniCapRed').textContent = M.mini.red.cap;
    if ($('miniDescRed')) $('miniDescRed').textContent = M.mini.red.desc;
    if ($('miniCapYellow')) $('miniCapYellow').textContent = M.mini.yellow.cap;
    if ($('miniDescYellow')) $('miniDescYellow').textContent = M.mini.yellow.desc;
    if ($('miniCapGreen')) $('miniCapGreen').textContent = M.mini.green.cap;
    if ($('miniDescGreen')) $('miniDescGreen').textContent = M.mini.green.desc;

    if (opts.noRestore) return;
    /* 모드별 마지막 결과 복원 */
    var res = state.results[mode];
    if (res) {
      state.res = res;
      state.text = state.textByMode[mode] || '';
      fillResult(res);
      showResultSection();
      if (changed && !opts.noSticker) playSticker(res.verdict, mode);
    } else {
      state.res = null;
      state.text = state.textByMode[mode] || '';
      var sec = $('resultSection');
      if (sec) sec.hidden = true;
    }
  }

  /* ───── 예시 샘플 (3개 모드) ───── */
  function renderSamples() {
    if (!S) return;
    var groups = [['samplesBtns', S.list], ['samplesBtnsSmish', S.smishing], ['samplesBtnsAd', S.ad]];
    groups.forEach(function (grp) {
      var host = $(grp[0]); if (!host) return;
      host.innerHTML = '';
      (grp[1] || []).forEach(function (s) {
        var b = document.createElement('button');
        b.type = 'button';
        var tone = s.tone || (s.kind === 'real' ? 'real' : (s.id === 'sample-green' ? 'green' : 'yellow'));
        b.className = 'sample-chip s-' + tone;
        b.setAttribute('data-sample', s.id);
        b.setAttribute('data-mode', s.mode || 'youtube');
        b.innerHTML = '<span class="dot"></span>' + esc(s.chip) + '<small>' + (s.kind === 'real' ? '실제 영상' : '가상') + '</small>';
        b.title = s.note;
        b.addEventListener('click', function () { applySample(s); });
        host.appendChild(b);
      });
    });
  }

  function applySample(smp) {
    if (!smp) return;
    hideError(); hideModeError('smishing'); hideModeError('ad');
    var mode = smp.mode || 'youtube';
    if (mode === 'youtube') {
      if (state.mode !== 'youtube') setMode('youtube', { noRestore: true });
      $('urlInput').value = smp.url;
      var txt = smp.prefillText || '';
      $('textInput').value = txt;
      $('refineText').value = txt;
      updateTextCount();
      if (smp.simulated) {
        analyzeAndShow({
          id: smp.id, source: 'sample', title: smp.meta.title, channel: smp.meta.channel,
          thumb: '', text: txt, simulated: true
        }, { scroll: true });
      } else {
        judgeByUrl(smp.id, { scroll: true });
      }
      return;
    }
    if (state.mode !== mode) setMode(mode, { noRestore: true });
    var ta = $(mode === 'smishing' ? 'smishInput' : 'adInput');
    if (ta) ta.value = smp.text || '';
    updateModeCounts();
    analyzeTextMode(mode, { id: smp.id, source: 'sample', text: smp.text || '', simulated: true });
  }

  /* ───── 판독 흐름 (유튜브) ───── */
  function setBusy(b) {
    state.busy = !!b;
    var btn = $('btnJudge');
    if (!btn) return;
    btn.disabled = !!b;
    btn.textContent = b ? '🔎 판독 중…' : '딱지 찍기 🏷️';
  }

  function submitInput(raw) {
    hideError();
    var s = String(raw == null ? $('urlInput').value : raw).trim();
    if (!s) {
      showError('유튜브 링크를 넣어 주세요. 예) https://youtu.be/영상ID');
      $('urlInput').classList.add('is-error');
      try { $('urlInput').focus(); } catch (e) {}
      return;
    }
    var mS = s.match(/sample-(green|yellow)/i);
    if (mS) {
      var smp = S.find('sample-' + mS[1].toLowerCase());
      if (smp) { $('urlInput').value = smp.url; applySample(smp); return; }
    }
    var id = extractId(s);
    if (!id) {
      showError('유튜브 링크를 인식하지 못했어요. youtube.com/watch?v=… · youtu.be/… · youtube.com/shorts/… 형식으로 넣어 주세요.');
      $('urlInput').classList.add('is-error');
      try { $('urlInput').focus(); } catch (e) {}
      return;
    }
    judgeByUrl(id, { scroll: true });
  }

  function judgeByUrl(id, opts) {
    if (state.busy) return;
    opts = opts || {};
    setBusy(true);
    $('urlInput').value = 'https://www.youtube.com/watch?v=' + id;
    var textVal = $('textInput').value.trim();
    var manualTitle = ($('manualTitle') && $('manualTitle').value || '').trim();
    var manualChannel = ($('manualChannel') && $('manualChannel').value || '').trim();

    fetchOEmbed(id).then(function (r) {
      setBusy(false);
      if (r.ok && r.data && r.data.title) {
        analyzeAndShow({
          id: id, source: 'oembed', title: r.data.title, channel: r.data.author_name || '',
          thumb: r.data.thumbnail_url || '', text: textVal, simulated: false
        }, opts);
        return;
      }
      if (manualTitle) {
        analyzeAndShow({
          id: id, source: 'manual', title: manualTitle, channel: manualChannel,
          thumb: '', text: textVal, simulated: false
        }, opts);
        toast('영상 정보를 못 불러와 직접 입력한 제목으로 판독했어요');
        return;
      }
      /* 정보를 못 불러옴 → 안내하고 직접 입력 유도 (멈춤·에러 없음) */
      showError('영상 정보를 불러오지 못했어요. 비공개·삭제된 영상이거나 일시적인 네트워크 문제일 수 있어요. 아래 “설명란·고정댓글 붙여넣기”를 펼쳐 제목을 직접 입력하면 패턴 분석은 계속할 수 있어요.');
      var adv = $('advBox'); if (adv) adv.open = true;
      try { $('manualTitle').focus(); } catch (e) {}
      toast('영상 정보를 못 불러왔어요 — 제목을 직접 넣어 주세요', true);
    });
  }

  function analyzeAndShow(meta, opts) {
    opts = opts || {};
    var res;
    try {
      res = A.analyze({
        id: meta.id, source: meta.source, title: meta.title, channel: meta.channel,
        thumb: meta.thumb, text: meta.text, simulated: !!meta.simulated
      });
    } catch (e) {
      res = null;
    }
    if (!res) { toast('분석하지 못했어요. 잠시 후 다시 시도해 주세요.', true); return; }
    var mode = 'youtube';
    if (state.mode !== mode) setMode(mode, { noRestore: true });
    res.mode = mode;
    res.thumb = meta.thumb || '';
    res.url = 'https://www.youtube.com/watch?v=' + meta.id;
    res.pageUrl = pageLink(meta.id);
    state.text = meta.text || '';
    state.textByMode[mode] = state.text;
    state.currentKey = (meta.simulated ? 's:' : 'y:') + meta.id;
    state.results[mode] = res;
    state.res = res;

    fillResult(res);
    showResultSection();
    playSticker(res.verdict, mode);
    setHash(meta.id);
    addHistory(res, meta.text || '');
    if (opts.scroll) scrollToResult();
  }

  /* ───── 판독 흐름 (스미싱 · 광고/협찬 — 브라우저 내부 룰 엔진) ───── */
  function submitTextMode(mode) {
    var isS = mode === 'smishing';
    var ta = $(isS ? 'smishInput' : 'adInput');
    hideModeError(mode);
    var raw = ta ? String(ta.value || '').trim() : '';
    if (!raw) {
      showModeError(mode, isS
        ? '판독할 문자 내용을 붙여넣어 주세요. 예) [국제발신] 택배 배송불가 안내 …'
        : '판독할 글 본문을 붙여넣어 주세요. 예) 제품 후기 글 본문');
      if (ta) { ta.classList.add('is-error'); try { ta.focus(); } catch (e) {} }
      return;
    }
    analyzeTextMode(mode, { source: 'input', text: raw, simulated: false });
  }

  function analyzeTextMode(mode, meta) {
    var engine = AX[mode];
    if (!engine) { toast('분석 엔진을 불러오지 못했어요', true); return; }
    meta = meta || {};
    var text = String(meta.text == null ? '' : meta.text);
    var id = meta.id || ((mode === 'smishing' ? 'sms-' : 'ad-') + hashStr(text));
    var res = null;
    try {
      res = engine.analyze({ id: id, source: meta.source || 'input', text: text, simulated: !!meta.simulated });
    } catch (e) { res = null; }
    if (!res) { toast('분석하지 못했어요. 잠시 후 다시 시도해 주세요.', true); return; }

    res.mode = mode; res.url = ''; res.pageUrl = '';
    if (state.mode !== mode) setMode(mode, { noRestore: true });
    state.text = text;
    state.textByMode[mode] = text;
    state.results[mode] = res;
    state.res = res;
    state.currentKey = mode + ':' + (res.simulated ? 's:' : 'r:') + res.id;

    fillResult(res);
    showResultSection();
    playSticker(res.verdict, mode);
    addHistory(res, text);
    scrollToResult();
  }

  function setHash(id) {
    try { history.replaceState(null, '', '#v=' + encodeURIComponent(id)); }
    catch (e) { try { location.hash = 'v=' + encodeURIComponent(id); } catch (e2) {} }
  }

  function scrollToResult() {
    try {
      var sec = $('resultSection');
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { /* ignore */ }
  }

  /* ───── 결과 렌더 ───── */
  function showResultSection() {
    var sec = $('resultSection');
    if (!sec) return;
    sec.hidden = false;
    sec.classList.remove('is-in');
    void sec.offsetWidth;
    sec.classList.add('is-in');
  }

  function lerpColor(a, b, t) {
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }

  function fillResult(res) {
    var kind = res.verdict;
    var mode = modeOf(res);
    var M = MODES[mode];
    /* 판정 카드 */
    $('verdictCard').className = 'verdict-card kind-' + kind;
    $('verdictEmoji').textContent = res.emoji;
    $('verdictTitle').textContent = res.verdictTitle;
    $('verdictSub').textContent = res.verdictSub;
    $('verdictHeadline').textContent = res.headline;
    $('confBadge').textContent = res.confidence.label;
    $('confNote').textContent = res.confidence.note;
    $('verdictChip').className = 'verdict-chip k-' + kind;
    $('verdictChip').textContent = res.emoji + ' ' + res.verdictLabel;
    $('stageCard').className = 'stage-card kind-' + kind;

    /* 모드별 문구 */
    if ($('scoreLabel')) $('scoreLabel').textContent = M.scoreLabel;
    if ($('indicatorsTitle')) $('indicatorsTitle').textContent = M.indicatorsTitle;
    if ($('indicatorsDesc')) $('indicatorsDesc').innerHTML = M.indicatorsDesc;
    if ($('redTitle')) $('redTitle').textContent = M.redTitle;
    if ($('greenTitle')) $('greenTitle').textContent = M.greenTitle;
    if ($('disclaimerLine')) $('disclaimerLine').innerHTML = M.disclaimer;

    /* 점수 다이얼 + 카운트업 */
    var dial = $('scoreDial'), num = $('scoreNum');
    dial.style.setProperty('--p', 0);
    num.textContent = '0';
    setTimeout(function () { dial.style.setProperty('--p', res.score); }, 40);
    animateNumber(num, res.score, 700);

    /* 메타 */
    var img = $('metaThumb'), fb = $('metaThumbFallback'), link = $('metaLink');
    if (mode === 'youtube') {
      fb.textContent = '🎬';
      if (res.thumb) {
        img.onload = function () { img.hidden = false; fb.hidden = true; };
        img.onerror = function () { img.hidden = true; fb.hidden = false; };
        img.src = res.thumb; img.alt = res.title + ' 썸네일';
      } else { img.hidden = true; fb.hidden = false; img.removeAttribute('src'); }
      $('metaTitle').textContent = res.title || '(제목 없음)';
      $('metaChannel').textContent = res.channel ? ('채널 · ' + res.channel) : '채널 · (확인되지 않음)';
      if (res.simulated) { link.hidden = true; }
      else { link.hidden = false; link.href = res.url; }
    } else {
      img.hidden = true; img.removeAttribute('src');
      fb.hidden = false; fb.textContent = M.metaIcon;
      $('metaTitle').textContent = res.title || '(내용 없음)';
      $('metaChannel').textContent = (mode === 'smishing' ? '📩 붙여넣은 문자·메시지' : '💰 붙여넣은 글') + ' · ' + res.textLength + '자';
      link.hidden = true; link.removeAttribute('href');
    }
    $('metaThumbWrap').hidden = false;

    /* 정직한 배지 */
    var badges = [];
    badges.push('<span class="badge mode-badge md-' + mode + '">' + esc(M.tabLabel) + '</span>');
    if (mode === 'youtube') {
      if (res.simulated) badges.push('<span class="badge virtual">🧪 가상 예시 · 실제 영상 아님</span>');
      if (res.source === 'oembed') badges.push('<span class="badge ok">✓ 제목·채널명 확인 (YouTube oEmbed)</span>');
      else if (res.source === 'manual') badges.push('<span class="badge warn">제목 직접 입력 기준</span>');
      else if (res.source === 'sample') badges.push('<span class="badge virtual">가상 시뮬레이션 데이터</span>');
      if (res.hasText) badges.push('<span class="badge ok">✓ 설명란·댓글 입력됨 (' + res.textLength + '자)</span>');
      else badges.push('<span class="badge warn">설명란·고정댓글 — 미입력 (선택)</span>');
      badges.push('<span class="badge">패턴 분석 엔진 v' + res.version + '</span>');
    } else {
      if (res.simulated) {
        var vtext = mode === 'smishing' ? '🧪 가상 예시 · 실제 문자·기관과 무관' : '🧪 가상 예시 · 실제 제품·브랜드와 무관';
        badges.push('<span class="badge virtual">' + vtext + '</span>');
      }
      badges.push('<span class="badge ok">✓ 브라우저 내부 분석 · 서버 전송 없음</span>');
      badges.push('<span class="badge">입력 ' + res.textLength + '자</span>');
      badges.push('<span class="badge">패턴 분석 엔진 v' + res.version + '</span>');
    }
    $('metaBadges').innerHTML = badges.join('');

    renderGauges(res);
    renderReasons(res);
    renderChecklist(res);

    /* 모드별 UI 표시 (유튜브: 정밀 재판독 상자·결과 링크 / 문자·광고: 숨김) */
    var isYT = mode === 'youtube';
    var rc = $('refineCard'); if (rc) rc.hidden = !isYT;
    var lk = $('btnCopyLink'); if (lk) lk.hidden = !isYT;
    var rt = $('refineText');
    if (rt && document.activeElement !== rt) rt.value = state.textByMode.youtube || '';
    if ($('refineNote')) {
      $('refineNote').textContent = res.hasText
        ? ('현재 설명란 포함 정밀 분석 (' + res.textLength + '자 반영됨)')
        : '지금은 제목·채널 기준이에요 — 설명란을 넣으면 정밀도가 올라가요.';
    }
  }

  function animateNumber(el, target, dur) {
    try {
      var t0 = (global.performance && performance.now) ? performance.now() : Date.now();
      function step(t) {
        var p = Math.min(1, (t - t0) / dur);
        var v = Math.round(target * (1 - Math.pow(1 - p, 2)));
        el.textContent = String(v);
        if (p < 1) global.requestAnimationFrame(step); else el.textContent = String(target);
      }
      global.requestAnimationFrame(step);
      /* rAF가 멈춘 환경(백그라운드 탭 등)에서도 최종값은 반드시 들어가게 */
      setTimeout(function () { if (el.textContent !== String(target)) el.textContent = String(target); }, dur + 120);
    } catch (e) { el.textContent = String(target); }
  }

  function renderGauges(res) {
    var host = $('gaugeGrid'); if (!host) return;
    host.innerHTML = '';
    res.indicators.forEach(function (ind) {
      var v = Math.max(0, Math.min(100, ind.value));
      var isTrust = ind.group === 'trust';
      var color = isTrust ? lerpColor([95, 180, 140], [16, 124, 77], v / 100) : lerpColor([227, 154, 18], [215, 38, 61], v / 100);
      var el = document.createElement('div');
      el.className = 'gauge ' + (isTrust ? 'is-trust' : 'is-risk');
      el.setAttribute('data-key', ind.key);
      el.style.setProperty('--g', color);
      var tags = ind.tags && ind.tags.length
        ? ind.tags.map(function (t) { return '<span class="gauge-tag">' + esc(t) + '</span>'; }).join('')
        : '<span class="gauge-tag">' + esc(ind.note || '표현 없음') + '</span>';
      el.innerHTML =
        '<div class="gauge-head"><span class="gauge-ico" aria-hidden="true">' + ind.icon + '</span>' +
        '<span class="gauge-name">' + esc(ind.name) + '</span>' +
        '<span class="gauge-val">' + v + '<small>점</small></span></div>' +
        '<div class="gauge-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + v + '"><div class="gauge-fill"></div></div>' +
        '<p class="gauge-desc">' + esc(ind.desc) + '</p>' +
        '<div class="gauge-tags">' + tags + '</div>';
      host.appendChild(el);
      var fill = el.querySelector('.gauge-fill');
      global.requestAnimationFrame(function () {
        global.requestAnimationFrame(function () { fill.style.width = v + '%'; });
      });
      /* rAF가 멈춰도 폭은 반영 */
      setTimeout(function () { if (!fill.style.width || fill.style.width === '0%') fill.style.width = v + '%'; }, 450);
    });
  }

  function renderReasons(res) {
    var redList = $('redList'), greenList = $('greenList');
    var mode = modeOf(res);
    function item(o) {
      return '<li class="reason-item">' +
        '<div class="reason-tag-row"><span class="reason-tag">' + esc(o.fieldLabel) + '</span>' +
        '<span class="reason-label">' + esc(o.label) + '</span></div>' +
        '<code class="reason-kw">' + esc(o.matched) + '</code>' +
        '<p class="reason-hint">' + esc(o.hint) + '</p></li>';
    }
    if (res.red && res.red.length) {
      redList.innerHTML = res.red.map(item).join('');
      if (mode === 'youtube') {
        $('redSummary').textContent = '제목·채널' + (res.hasText ? '·설명란' : '') + '에서 의심 표현 ' + res.red.length + '개가 잡혔어요. 각 표현이 왜 신호인지 함께 봐 주세요.';
      } else if (mode === 'smishing') {
        $('redSummary').textContent = '입력한 문자·메시지에서 의심 표현 ' + res.red.length + '개가 잡혔어요. 각 표현이 왜 신호인지 함께 봐 주세요.';
      } else {
        $('redSummary').textContent = '입력한 글에서 과장·홍보성 표현 ' + res.red.length + '개가 잡혔어요. 각 표현이 왜 신호인지 함께 봐 주세요.';
      }
    } else {
      var emptyRed = mode === 'youtube'
        ? '제목·채널명에서는 뚜렷한 의심 표현이 잡히지 않았어요. 설명란·고정댓글을 붙여넣으면 유입 문구까지 확인할 수 있어요.'
        : (mode === 'smishing'
          ? '입력한 문자에서 뚜렷한 의심 표현이 잡히지 않았어요. 링크·발신번호는 직접 확인해 주세요.'
          : '입력한 글에서 뚜렷한 과장·홍보성 표현이 잡히지 않았어요.');
      redList.innerHTML = '<li class="empty-note">' + esc(emptyRed) + '</li>';
      $('redSummary').textContent = '아직 뚜렷한 의심 표현이 없어요.';
    }
    var combo = $('comboList');
    combo.innerHTML = (res.comboNotes || []).map(function (t) { return '<li class="combo-item">🧩 ' + esc(t) + '</li>'; }).join('');

    if (res.green && res.green.length) {
      greenList.innerHTML = res.green.map(item).join('');
      if (mode === 'youtube') $('greenSummary').textContent = '검증·학습 가치 신호 ' + res.green.length + '개가 확인됐어요.';
      else if (mode === 'smishing') $('greenSummary').textContent = '공식·안전 신호 ' + res.green.length + '개가 확인됐어요.';
      else $('greenSummary').textContent = '대가성 표기·균형·근거 신호 ' + res.green.length + '개가 확인됐어요.';
    } else {
      var emptyGreen = mode === 'youtube'
        ? '아직 뚜렷한 신뢰 신호는 보이지 않아요. 설명란·고정댓글을 붙여넣으면 더 정확히 볼 수 있어요.'
        : '아직 뚜렷한 신뢰 신호는 보이지 않아요.';
      greenList.innerHTML = '<li class="empty-note">' + esc(emptyGreen) + '</li>';
      $('greenSummary').textContent = '확인된 신뢰 신호가 없어요.';
    }
    $('greenNotes').innerHTML = (res.greenNotes || []).map(function (t) { return '<li>💡 ' + esc(t) + '</li>'; }).join('');
  }

  function renderChecklist(res) {
    var host = $('checkList'); if (!host) return;
    host.innerHTML = '';
    (res.checklist || []).forEach(function (text, i) {
      var li = document.createElement('li');
      li.setAttribute('data-i', i);
      li.innerHTML = '<span class="box" aria-hidden="true">✓</span><span>' + esc(text) + '</span>';
      li.addEventListener('click', function () { li.classList.toggle('done'); });
      host.appendChild(li);
    });
  }

  /* ───── 3D 딱지 + 연출 ───── */
  function applyCssFallback(kind, mode) {
    var fb = $('cssFallback'), cap = $('cssCap');
    if (!fb || !cap) return;
    var M = MODES[mode] || MODES.youtube;
    var txt = M.caps[kind] || '딱지';
    cap.textContent = txt;
    fb.className = 'css-fallback kind-' + kind;
  }

  function playSticker(kind, mode) {
    var m = (mode && MODES[mode]) ? mode : (state.mode || 'youtube');
    applyCssFallback(kind, m);
    var ok = false;
    try { ok = !!(STICKER && STICKER.isReady() && STICKER.show(kind, m)); } catch (e) { ok = false; }
    var fb = $('cssFallback');
    if (ok) {
      fb.hidden = true;
      $('stickerCanvas').style.visibility = 'visible';
      $('stageHint').textContent = '🖐️ 드래그해서 딱지를 돌려보세요';
    } else {
      fb.hidden = false;
      $('stickerCanvas').style.visibility = 'hidden';
      $('stageHint').textContent = '🏷️ 딱지가 완성됐어요';
      /* WebGL이 없어도 연출(흔들림·소리)은 그대로 */
      setTimeout(function () { handleImpact(kind); }, 330);
    }
  }

  function handleRestore(kind) {
    /* WebGL 컨텍스트가 돌아와 3D 딱지가 다시 그려지면 CSS 대체 딱지는 숨김 */
    if (!state.res || state.res.verdict !== kind) return;
    var fb = $('cssFallback');
    if (fb) fb.hidden = true;
    $('stickerCanvas').style.visibility = 'visible';
    $('stageHint').textContent = '🖐️ 드래그해서 딱지를 돌려보세요';
  }

  function spawnSparkles() {
    var host = $('sparkles'); if (!host) return;
    host.innerHTML = '';
    var colors = ['#18a85f', '#ffcf4a', '#ffffff', '#7be0a8', '#ff9d3c'];
    for (var i = 0; i < 16; i++) {
      var s = document.createElement('span');
      var ang = (Math.PI * 2 * i / 16) + (Math.random() - 0.5) * 0.5;
      var dist = 110 + Math.random() * 130;
      s.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      s.style.setProperty('--dy', Math.round(Math.sin(ang) * dist * 0.85) + 'px');
      s.style.setProperty('--sc', (0.7 + Math.random() * 1.1).toFixed(2));
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = (Math.random() * 0.12).toFixed(2) + 's';
      host.appendChild(s);
    }
    setTimeout(function () { host.innerHTML = ''; }, 1600);
  }

  function handleImpact(kind) {
    var burst = $('burst'), stageCard = $('stageCard');
    state.burstCount += 1;
    state.impactKinds.push(kind);
    var words = { red: '쾅!', green: '딩동!', yellow: '쿵…' };
    if (burst) {
      burst.className = 'burst b-' + kind;
      burst.textContent = words[kind] || '딱!';
      void burst.offsetWidth;
      burst.classList.add('go');
    }
    try { if (SOUND) SOUND.play(kind); } catch (e) {}
    if (kind === 'red') {
      document.body.classList.remove('fx-shake-red');
      void document.body.offsetWidth;
      document.body.classList.add('fx-shake-red');
      setTimeout(function () { document.body.classList.remove('fx-shake-red'); }, 720);
    } else if (kind === 'yellow') {
      stageCard.classList.remove('fx-wobble'); void stageCard.offsetWidth; stageCard.classList.add('fx-wobble');
      setTimeout(function () { stageCard.classList.remove('fx-wobble'); }, 1050);
    } else if (kind === 'green') {
      spawnSparkles();
      stageCard.classList.remove('fx-pop'); void stageCard.offsetWidth; stageCard.classList.add('fx-pop');
      setTimeout(function () { stageCard.classList.remove('fx-pop'); }, 720);
    }
  }

  /* ───── PNG 카드 ───── */
  function saveCard() {
    var res = state.res;
    if (!res || !CARD) { toast('먼저 판독을 해 주세요', true); return; }
    var snap = null;
    try { snap = (STICKER && STICKER.isReady()) ? STICKER.snapshot() : null; } catch (e) { snap = null; }
    var card;
    try { card = CARD.render(res, snap); } catch (e) { card = null; }
    if (!card) { toast('카드를 만들지 못했어요', true); return; }
    state.cardCanvas = card;
    CARD.toBlob(card).then(function (blob) {
      if (!blob) { toast('이미지를 만들지 못했어요', true); return; }
      var url = URL.createObjectURL(blob);
      if (state.cardUrl) { try { URL.revokeObjectURL(state.cardUrl); } catch (e) {} }
      state.cardUrl = url;
      downloadBlob(url, 'ddakji_' + res.verdict + '_' + (res.id || 'result') + '.png');
      var img = $('cardPreviewImg'); if (img) img.src = url;
      var modal = $('cardModal'); if (modal) modal.hidden = false;
      toast('딱지 카드 PNG를 저장했어요 🖼️');
    });
  }

  function downloadBlob(url, filename) {
    try {
      var a = document.createElement('a');
      a.href = url; a.download = filename; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { /* ignore */ }
  }

  /* ───── 복사 ───── */
  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) toast(okMsg); else toast('복사하지 못했어요. 길게 눌러 직접 복사해 주세요.', true);
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
      } else fallback();
    } catch (e) { fallback(); }
  }

  function copySummary() {
    var res = state.res; if (!res) { toast('먼저 판독을 해 주세요', true); return; }
    var tmp = {}; for (var k in res) tmp[k] = res[k];
    tmp.url = modeOf(res) === 'youtube' ? (res.pageUrl || pageLink(res.id)) : '';
    copyText(A.buildSummary(tmp), '결과 요약을 복사했어요 📋');
  }

  function copyLink() {
    var res = state.res; if (!res) { toast('먼저 판독을 해 주세요', true); return; }
    copyText(res.pageUrl || pageLink(res.id), '결과 링크를 복사했어요 🔗');
  }

  /* ───── 최근 판독 기록 ───── */
  function loadHistory() {
    try {
      var raw = localStorage.getItem(HKEY);
      var arr = raw ? JSON.parse(raw) : [];
      state.history = Array.isArray(arr) ? arr.filter(function (x) { return x && x.id; }).slice(0, MAX_HISTORY) : [];
    } catch (e) { state.history = []; }
  }
  function saveHistory() {
    try { localStorage.setItem(HKEY, JSON.stringify(state.history.slice(0, MAX_HISTORY))); } catch (e) { /* 저장 불가 환경 */ }
  }
  function keyOf(res) {
    var mode = modeOf(res);
    if (mode === 'youtube') return (res.simulated ? 's:' : 'y:') + res.id;
    return mode + ':' + (res.simulated ? 's:' : 'r:') + res.id;
  }
  function addHistory(res, text) {
    if (!res || !res.id) return;
    var mode = modeOf(res);
    var key = keyOf(res);
    var item = {
      key: key, id: res.id, mode: mode, title: res.title, channel: res.channel, thumb: res.thumb || '',
      verdict: res.verdict, verdictLabel: res.verdictLabel, verdictTitle: res.verdictTitle,
      score: res.score, confLabel: res.confidence.label, hasText: res.hasText,
      simulated: !!res.simulated, source: res.source,
      text: String(text || '').slice(0, mode === 'youtube' ? 1500 : 4000), createdAt: now()
    };
    state.history = state.history.filter(function (x) { return x.key !== key; });
    state.history.unshift(item);
    if (state.history.length > MAX_HISTORY) state.history = state.history.slice(0, MAX_HISTORY);
    saveHistory();
    renderHistory();
  }
  function historyModeBadge(mode) {
    if (mode === 'smishing') return '📩 스미싱';
    if (mode === 'ad') return '💰 광고';
    return '📺 유튜브';
  }
  function renderHistory() {
    var host = $('historyList'), empty = $('historyEmpty'), clearBtn = $('btnClearHistory');
    if (!host) return;
    if (!state.history.length) {
      host.innerHTML = '';
      if (empty) empty.hidden = false;
      if (clearBtn) clearBtn.disabled = true;
      return;
    }
    if (empty) empty.hidden = true;
    if (clearBtn) clearBtn.disabled = false;
    host.innerHTML = state.history.map(function (h) {
      var mode = MODES[h.mode] ? h.mode : 'youtube';
      return '<div class="history-item" data-key="' + esc(h.key) + '">' +
        '<span class="history-dot k-' + esc(h.verdict) + '" aria-hidden="true"></span>' +
        '<div class="history-main">' +
          '<p class="history-title"><span class="history-mode md-' + esc(mode) + '">' + esc(historyModeBadge(mode)) + '</span>' + esc(h.title || '(제목 없음)') + '</p>' +
          '<p class="history-sub">' + esc(h.channel || (mode === 'youtube' ? '채널 미확인' : '붙여넣은 내용')) + ' · ' + esc(h.verdictLabel) + (h.verdictTitle ? ' (' + esc(h.verdictTitle) + ')' : '') + ' · ' + fmtTime(h.createdAt) + (h.simulated ? ' · 가상 예시' : '') + '</p>' +
        '</div>' +
        '<span class="history-score k-' + esc(h.verdict) + '">' + esc(h.score) + '점</span>' +
        '<div class="history-btns">' +
          '<button type="button" class="history-btn" data-act="open">다시 보기</button>' +
          '<button type="button" class="history-btn del" data-act="del" aria-label="기록 삭제">✕</button>' +
        '</div></div>';
    }).join('');
  }
  function onHistoryClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    var row = btn.closest('.history-item'); if (!row) return;
    var key = row.getAttribute('data-key');
    var idx = -1;
    for (var i = 0; i < state.history.length; i++) if (state.history[i].key === key) { idx = i; break; }
    if (idx < 0) return;
    var h = state.history[idx];
    var act = btn.getAttribute('data-act');
    if (act === 'del') {
      state.history.splice(idx, 1); saveHistory(); renderHistory();
      toast('기록을 삭제했어요');
      return;
    }
    if (act === 'open') {
      var mode = MODES[h.mode] ? h.mode : 'youtube';
      if (mode === 'youtube') {
        if (state.mode !== 'youtube') setMode('youtube', { noRestore: true });
        $('urlInput').value = 'https://www.youtube.com/watch?v=' + h.id;
        $('textInput').value = h.text || '';
        $('refineText').value = h.text || '';
        updateTextCount();
        analyzeAndShow({
          id: h.id, source: h.simulated ? 'sample' : (h.source === 'manual' ? 'manual' : 'oembed'),
          title: h.title, channel: h.channel, thumb: h.thumb, text: h.text || '', simulated: !!h.simulated
        }, { scroll: true });
      } else {
        var ta = $(mode === 'smishing' ? 'smishInput' : 'adInput');
        if (ta) ta.value = h.text || '';
        updateModeCounts();
        analyzeTextMode(mode, { id: h.id, source: h.simulated ? 'sample' : 'input', text: h.text || '', simulated: !!h.simulated });
      }
    }
  }
  function clearHistory() {
    if (!state.history.length) return;
    state.history = []; saveHistory(); renderHistory();
    toast('최근 판독 기록을 모두 삭제했어요');
  }

  /* ───── 사운드 토글 ───── */
  function applySound() {
    if (SOUND) SOUND.setEnabled(state.sound);
    var b = $('btnSound');
    if (b) {
      b.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
      b.textContent = state.sound ? '🔊 효과음 ON' : '🔇 효과음 OFF';
    }
  }
  function toggleSound() {
    state.sound = !state.sound;
    applySound();
    try { localStorage.setItem(SKEY, state.sound ? '1' : '0'); } catch (e) {}
    if (state.sound && SOUND) { SOUND.unlock(); SOUND.play(state.res ? state.res.verdict : 'green'); }
    toast(state.sound ? '효과음을 켰어요 🔊' : '효과음을 껐어요 🔇');
  }

  /* ───── 텍스트 카운트 ───── */
  function updateTextCount() {
    var el = $('textCount'), ta = $('textInput');
    if (el && ta) el.textContent = (ta.value || '').length + '자';
  }
  function updateModeCounts() {
    var s = $('smishCount'), st = $('smishInput');
    if (s && st) s.textContent = (st.value || '').length + '자';
    var a = $('adCount'), at = $('adInput');
    if (a && at) a.textContent = (at.value || '').length + '자';
  }

  /* ───── 해시 딥링크 ───── */
  function hasDeepLinkHash() {
    try { return /^#v=.+/.test(String(location.hash || '')); } catch (e) { return false; }
  }
  function handleHash() {
    var m = '';
    try { m = String(location.hash || '').match(/^#v=(.+)$/); } catch (e) { m = null; }
    if (!m) return;
    var val = '';
    try { val = decodeURIComponent(m[1]); } catch (e) { val = m[1]; }
    if (!val) return;
    /* #v=… 로 바로 들어오면 3D 인트로가 결과를 가리지 않게 즉시 넘긴다 */
    if (INTRO && INTRO.isActive()) INTRO.skipNow();
    if (state.mode !== 'youtube') setMode('youtube', { noRestore: true });
    submitInput(val);
  }

  /* ───── 3D 인트로 ───── */
  function onIntroDone(st) {
    if (!st || st.skipped) return;
    try {
      if (global.matchMedia && global.matchMedia('(pointer: fine)').matches) {
        var u = $('urlInput'); if (u) u.focus({ preventScroll: true });
      }
    } catch (e) { /* ignore */ }
  }

  /* ───── 초기화 ───── */
  function init() {
    renderSamples();
    loadHistory();
    renderHistory();

    /* 사운드 설정 복원 */
    try { var sv = localStorage.getItem(SKEY); if (sv === '0') state.sound = false; } catch (e) {}
    applySound();

    /* 3D 스티커 초기화 */
    var canvas = $('stickerCanvas');
    var ok = false;
    try { ok = !!(STICKER && STICKER.init(canvas, { onImpact: handleImpact, onRestore: handleRestore })); } catch (e) { ok = false; }
    if (!ok) {
      if (canvas) canvas.style.visibility = 'hidden';
      $('cssFallback').hidden = false;
      applyCssFallback('red', 'youtube');
    }
    /* 보일 때만 렌더 (배터리 절약) */
    if (global.IntersectionObserver && canvas) {
      try {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (en) { if (STICKER) STICKER.setVisible(en.isIntersecting); });
        }, { threshold: 0.02 }).observe($('stickerStage'));
      } catch (e) {}
    }

    /* 모드 초기 상태 (유튜브 기본) */
    setMode('youtube', { noRestore: true });
    updateModeCounts();

    /* 이벤트 — 모드 탭 */
    KEY_ORDER.forEach(function (k) {
      var tab = $(TAB_IDS[k]);
      if (tab) tab.addEventListener('click', function () { setMode(k); });
    });
    var tablist = document.querySelector('.mode-tabs');
    if (tablist) {
      tablist.addEventListener('keydown', function (e) {
        var idx = KEY_ORDER.indexOf(state.mode);
        var next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % KEY_ORDER.length;
        else if (e.key === 'ArrowLeft') next = (idx + KEY_ORDER.length - 1) % KEY_ORDER.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = KEY_ORDER.length - 1;
        if (next >= 0) {
          e.preventDefault();
          setMode(KEY_ORDER[next]);
          var t = $(TAB_IDS[KEY_ORDER[next]]); if (t) t.focus();
        }
      });
    }

    /* 이벤트 — 유튜브 입력 */
    var form = $('judgeForm');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); submitInput(); });
    var urlEl = $('urlInput');
    if (urlEl) urlEl.addEventListener('input', function () { urlEl.classList.remove('is-error'); hideError(); });
    var ta = $('textInput');
    if (ta) ta.addEventListener('input', updateTextCount);

    /* 이벤트 — 스미싱 · 광고 입력 */
    var smForm = $('smishForm');
    if (smForm) smForm.addEventListener('submit', function (e) { e.preventDefault(); submitTextMode('smishing'); });
    var adForm = $('adForm');
    if (adForm) adForm.addEventListener('submit', function (e) { e.preventDefault(); submitTextMode('ad'); });
    var smTa = $('smishInput');
    if (smTa) smTa.addEventListener('input', function () { updateModeCounts(); hideModeError('smishing'); });
    var adTa = $('adInput');
    if (adTa) adTa.addEventListener('input', function () { updateModeCounts(); hideModeError('ad'); });

    var btnRef = $('btnRefine');
    if (btnRef) btnRef.addEventListener('click', onRefine);
    var btnRe = $('btnRestamp');
    if (btnRe) btnRe.addEventListener('click', function () {
      if (!state.res) return;
      var ok2 = false; try { ok2 = !!(STICKER && STICKER.isReady() && STICKER.restamp()); } catch (e) {}
      if (!ok2) { setTimeout(function () { handleImpact(state.res.verdict); }, 120); }
    });
    var btnPng = $('btnCardPng'); if (btnPng) btnPng.addEventListener('click', saveCard);
    var btnSum = $('btnCopySummary'); if (btnSum) btnSum.addEventListener('click', copySummary);
    var btnLink = $('btnCopyLink'); if (btnLink) btnLink.addEventListener('click', copyLink);
    var btnSound = $('btnSound'); if (btnSound) btnSound.addEventListener('click', toggleSound);
    var hl = $('historyList'); if (hl) hl.addEventListener('click', onHistoryClick);
    var hc = $('btnClearHistory'); if (hc) hc.addEventListener('click', clearHistory);
    var mClose = $('btnModalClose'); if (mClose) mClose.addEventListener('click', closeModal);
    var mClose2 = $('btnModalClose2'); if (mClose2) mClose2.addEventListener('click', closeModal);
    var mDl = $('btnModalDownload'); if (mDl) mDl.addEventListener('click', function () {
      if (state.cardUrl) downloadBlob(state.cardUrl, 'ddakji_' + (state.res ? state.res.verdict : 'card') + '_' + (state.res ? state.res.id : 'result') + '.png');
      toast('PNG를 다시 다운로드했어요');
    });
    var modal = $('cardModal');
    if (modal) modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

    /* 첫 사용자 제스처에서 오디오 잠금 해제 */
    document.addEventListener('pointerdown', function once() { try { if (SOUND) SOUND.unlock(); } catch (e) {} document.removeEventListener('pointerdown', once); });

    /* 폰트 준비되면 첫 텍스처를 다시 그릴 준비 (인트로 각인 텍스처도 웹폰트 준비 후 다시 그림) */
    ensureFonts();

    /* 3D 인트로 다시 보기 버튼 */
    var btnReplay = $('btnReplayIntro');
    if (btnReplay) btnReplay.addEventListener('click', function () {
      if (INTRO && !INTRO.isActive()) INTRO.start({ onDone: onIntroDone });
    });

    /* 3D 인트로: 일반 진입은 5초 인트로, #v=… 딥링크 진입은 건너뛰고 바로 결과로 */
    if (INTRO) {
      INTRO.init({ onDone: onIntroDone });
      if (hasDeepLinkHash()) {
        try { document.documentElement.classList.add('has-deeplink'); } catch (e) {}
        INTRO.skipNow();
      } else {
        INTRO.start({ onDone: onIntroDone });
      }
    } else {
      var ie = $('intro'); if (ie) ie.hidden = true;
      try { document.documentElement.classList.remove('intro-open'); } catch (e) {}
    }

    /* 해시 딥링크 */
    setTimeout(handleHash, 60);
    global.addEventListener('hashchange', handleHash);
  }

  function closeModal() { var m = $('cardModal'); if (m) m.hidden = true; }

  function onRefine() {
    var res = state.res;
    if (!res) { toast('먼저 판독을 해 주세요', true); return; }
    if (modeOf(res) !== 'youtube') { toast('설명란 재판독은 유튜브 모드에서만 쓸 수 있어요', true); return; }
    var t = ($('refineText').value || '').trim();
    if (!t) { toast('설명란·고정댓글을 붙여넣어 주세요', true); try { $('refineText').focus(); } catch (e) {} return; }
    $('textInput').value = t; updateTextCount();
    if (res.simulated) {
      var smp = S.find(res.id);
      if (smp) analyzeAndShow({ id: smp.id, source: 'sample', title: res.title, channel: res.channel, thumb: '', text: t, simulated: true }, { scroll: true });
    } else {
      analyzeAndShow({ id: res.id, source: res.source, title: res.title, channel: res.channel, thumb: res.thumb, text: t, simulated: false }, { scroll: true });
    }
    toast('설명란을 반영해 다시 판독했어요 🔄');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  global.DDAKJI_APP = {
    state: state, MODES: MODES, submitInput: submitInput, extractId: extractId, applySample: applySample,
    saveCard: saveCard, copySummary: copySummary, copyLink: copyLink, toggleSound: toggleSound,
    setMode: setMode, submitTextMode: submitTextMode, analyzeTextMode: analyzeTextMode,
    replayIntro: function (opts) { if (INTRO && !INTRO.isActive()) INTRO.start(Object.assign({ onDone: onIntroDone }, opts || {})); }
  };
})(typeof window !== 'undefined' ? window : this);
