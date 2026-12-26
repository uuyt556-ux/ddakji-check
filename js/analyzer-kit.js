/* ============================================================
   딱지판독기 v2.0.0 — 추가 판독 엔진 공용 키트 (스미싱 · 광고/협찬)
   ------------------------------------------------------------
   · 외부 API 0 · 100% 브라우저 내부 룰 엔진 (입력 글 서버 전송 없음)
   · youtube 엔진(analyzer.js)과 같은 결과 객체 계약을 돌려준다:
     { mode, verdict, verdictLabel, verdictTitle, verdictSub, emoji, score,
       indicators[6], red[], green[], comboNotes[], greenNotes[], checklist[],
       headline, confidence, title, channel, textLength, hasText ... }
   ============================================================ */
(function (global) {
  'use strict';

  function clamp(n, lo, hi) { n = Number(n); if (!isFinite(n)) n = 0; return Math.max(lo, Math.min(hi, n)); }
  function round(n) { return Math.round(n); }
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  function snippetOf(text, m) {
    var s = text.slice(Math.max(0, m.index - 8), Math.min(text.length, m.index + m[0].length + 8));
    s = clean(s);
    return s.length > 36 ? '…' + s.slice(0, 35) + '…' : s;
  }

  function firstLine(raw) {
    var s = String(raw == null ? '' : raw).replace(/\r/g, '');
    var parts = s.split('\n');
    for (var i = 0; i < parts.length; i++) {
      var t = parts[i].replace(/\s+/g, ' ').trim();
      if (t) return t.length > 60 ? t.slice(0, 59) + '…' : t;
    }
    return '';
  }

  /* 텍스트에서 규칙별 첫 매칭을 모은다 (규칙당 1회) */
  function matchRules(text, rules, fieldLabel) {
    var out = [];
    if (!text) return out;
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      r.re.lastIndex = 0;
      var m = r.re.exec(text);
      if (!m) continue;
      out.push({
        g: r.g, id: r.id, label: r.label, w: r.w, field: 'text', fieldLabel: fieldLabel,
        matched: clean(m[0]).slice(0, 40), snippet: snippetOf(text, m), hint: r.hint, weighted: r.w
      });
    }
    return out;
  }

  function countUrl(text) {
    var m = String(text || '').match(/https?:\/\/[^\s]+/gi);
    return m ? m.length : 0;
  }

  /* ───── 공용 룰 엔진 생성기 ───── */
  function createEngine(cfg) {
    var VERSION = cfg.version || '2.0.0';
    var THRESH = cfg.thresholds || { red: 55, yellow: 32 };
    var RELIEF = (cfg.relief == null) ? 0.35 : cfg.relief;
    var FIELD_LABEL = cfg.fieldLabel || '본문';

    function matchAll(text) {
      return matchRules(clean(text), cfg.rules, FIELD_LABEL);
    }

    function analyze(input) {
      input = input || {};
      var raw = String(input.text == null ? '' : input.text);
      var text = clean(raw);
      var len = text.length;
      var hasText = len >= 8;
      var logger = console;

      try {
        var matches = matchAll(text);
        var sum = {};
        var byGroup = {};
        cfg.indicators.forEach(function (ind) { sum[ind.key] = 0; byGroup[ind.key] = []; });
        for (var i = 0; i < matches.length; i++) {
          var m = matches[i];
          if (!(m.g in sum)) { sum[m.g] = 0; byGroup[m.g] = []; }
          sum[m.g] += m.weighted;
          byGroup[m.g].push(m);
        }

        var ctx = {
          rawText: raw, text: text, len: len, matches: matches, sum: sum, byGroup: byGroup,
          urlCount: countUrl(text), scores: {}, verdictKey: '', score: 0,
          sc: function (k) { return clamp(round(sum[k] || 0), 0, 100); }
        };
        var tags = [], notes = [], greenNotes = [];
        if (typeof cfg.postCompute === 'function') {
          var pc = cfg.postCompute(ctx) || {};
          (pc.tags || []).forEach(function (t) { tags.push(t); });
          (pc.notes || []).forEach(function (t) { notes.push(t); });
          (pc.greenNotes || []).forEach(function (t) { greenNotes.push(t); });
        }

        var scores = {};
        for (var si = 0; si < cfg.indicators.length; si++) {
          var key = cfg.indicators[si].key;
          scores[key] = clamp(round(sum[key] || 0), 0, 100);
        }
        ctx.scores = scores;

        /* 위험·신뢰 가중 평균 */
        var risk = 0, rw = 0, trust = 0, tw = 0;
        cfg.indicators.forEach(function (ind) {
          var w = (cfg.weights && cfg.weights[ind.key]) || 0;
          if (ind.group === 'risk') { risk += scores[ind.key] * w; rw += w; }
          else { trust += scores[ind.key] * w; tw += w; }
        });
        risk = rw ? risk / rw : 0;
        trust = tw ? trust / tw : 0;
        var rawScore = risk * (1 - RELIEF * trust / 100);
        var score = clamp(round(rawScore), 2, 98);
        var verdictKey = score >= THRESH.red ? 'red' : (score >= THRESH.yellow ? 'yellow' : 'green');
        ctx.verdictKey = verdictKey; ctx.score = score;
        var V = cfg.verdicts[verdictKey];

        /* 지표 카드 */
        var indicators = [];
        for (var j = 0; j < cfg.indicators.length; j++) {
          var ind = cfg.indicators[j];
          var twos = [];
          var list = byGroup[ind.key] || [];
          for (var t = 0; t < list.length && twos.length < 4; t++) {
            if (twos.indexOf(list[t].label) === -1) twos.push(list[t].label);
          }
          for (var c = 0; c < tags.length && twos.length < 4; c++) {
            if (tags[c].g === ind.key && twos.indexOf(tags[c].label) === -1) twos.push(tags[c].label);
          }
          var note = '';
          if (!list.length && ind.group === 'risk') note = '눈에 띄는 표현 없음';
          else if (!list.length && ind.group === 'trust') note = '확인된 신호 없음';
          if (cfg.emptyNotes && cfg.emptyNotes[ind.key]) note = cfg.emptyNotes[ind.key];
          indicators.push({
            key: ind.key, group: ind.group, icon: ind.icon, name: ind.name, desc: ind.desc,
            value: scores[ind.key], tags: twos, note: note
          });
        }

        /* 의심 근거 (위험 그룹 매칭 상위 6) */
        var riskMatches = matches.filter(function (x) { return byGroup[x.g] && (cfg.riskGroups || []).indexOf(x.g) !== -1; });
        riskMatches.sort(function (a, b) { return b.weighted - a.weighted; });
        var red = riskMatches.slice(0, 6).map(function (x) {
          return { field: x.field, fieldLabel: x.fieldLabel, group: x.g, label: x.label, matched: x.matched, snippet: x.snippet, hint: x.hint };
        });

        /* 신뢰 근거 (신뢰 그룹 매칭 상위 6) */
        var trustMatches = matches.filter(function (x) { return byGroup[x.g] && (cfg.trustGroups || []).indexOf(x.g) !== -1; });
        trustMatches.sort(function (a, b) { return b.weighted - a.weighted; });
        var green = trustMatches.slice(0, 6).map(function (x) {
          return { field: x.field, fieldLabel: x.fieldLabel, group: x.g, label: x.label, matched: x.matched, snippet: x.snippet, hint: x.hint };
        });

        if (!green.length) greenNotes.push('아직 뚜렷한 신뢰 신호는 보이지 않아요. 입력한 글 전체를 다시 확인해 주세요.');

        /* 체크리스트 */
        var checklist = [];
        if (typeof cfg.checklist === 'function') checklist = cfg.checklist(ctx) || [];
        for (var ci = 0; ci < (cfg.defaultChecklist || []).length && checklist.length < 4; ci++) {
          if (checklist.indexOf(cfg.defaultChecklist[ci]) === -1) checklist.push(cfg.defaultChecklist[ci]);
        }
        checklist = checklist.slice(0, 6);

        /* 신뢰도 (입력 분량 기준) */
        var confidence;
        if (len < 20) {
          confidence = { level: 'partial', label: '짧은 입력 기준', note: '입력이 ' + len + '자로 짧아요. 문자·글 전체를 붙여넣으면 더 정밀해져요.' };
        } else {
          confidence = { level: 'precise', label: '입력 문구 전체 분석', note: '붙여넣은 텍스트 ' + len + '자를 브라우저 안에서 분석했어요 · 서버 전송 없음.' };
        }

        var headline = (cfg.headline && (typeof cfg.headline === 'function' ? cfg.headline(ctx) : cfg.headline[verdictKey])) || '';

        return {
          ok: true, version: VERSION, mode: cfg.mode,
          id: input.id || '', url: '', pageUrl: '', source: input.source || 'input',
          title: firstLine(raw), channel: cfg.channelLabel || '붙여넣은 글',
          thumb: '', simulated: !!input.simulated,
          textLength: len, hasText: hasText,
          score: score, risk: Math.round(risk), trust: Math.round(trust), rawScore: Math.round(rawScore),
          verdict: verdictKey, verdictLabel: V.label, verdictTitle: V.title, verdictSub: V.sub, emoji: V.emoji,
          headline: headline, confidence: confidence,
          indicators: indicators,
          red: red, comboNotes: notes, green: green, greenNotes: greenNotes, checklist: checklist,
          matchedCount: matches.length,
          thresholds: { red: THRESH.red, yellow: THRESH.yellow }
        };
      } catch (err) {
        try { logger.warn('extra analyzer fallback', err); } catch (e) {}
        var fb = cfg.verdicts.yellow;
        return {
          ok: false, version: VERSION, mode: cfg.mode,
          id: input.id || '', url: '', pageUrl: '', source: input.source || 'input',
          title: firstLine(raw), channel: cfg.channelLabel || '붙여넣은 글',
          thumb: '', simulated: !!input.simulated,
          textLength: len, hasText: hasText,
          score: 40, risk: 40, trust: 0, verdict: 'yellow',
          verdictLabel: fb.label, verdictTitle: fb.title, verdictSub: fb.sub, emoji: fb.emoji,
          headline: '분석 중 일부 내용을 읽지 못해 보수적으로 “확인 필요”로 표시했어요. 다시 시도해 주세요.',
          confidence: { level: 'partial', label: '짧은 입력 기준', note: '일부 입력을 해석하지 못했어요.' },
          indicators: cfg.indicators.map(function (ind) {
            return { key: ind.key, group: ind.group, icon: ind.icon, name: ind.name, desc: ind.desc, value: 0, tags: [], note: '' };
          }),
          red: [], comboNotes: [], green: [], greenNotes: [], checklist: (cfg.defaultChecklist || []).slice(0, 4),
          matchedCount: 0, thresholds: { red: THRESH.red, yellow: THRESH.yellow },
          error: String(err && err.message || err)
        };
      }
    }

    return {
      VERSION: VERSION, THRESH: THRESH, MODE: cfg.mode, RULES: cfg.rules, INDICATORS: cfg.indicators, VERDICT: cfg.verdicts,
      analyze: analyze, matchAll: matchAll
    };
  }

  global.DDAKJI_ENGINE_KIT = { clamp: clamp, round: round, clean: clean, snippetOf: snippetOf, firstLine: firstLine, createEngine: createEngine };
})(typeof window !== 'undefined' ? window : this);
