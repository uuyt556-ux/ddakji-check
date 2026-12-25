/* ============================================================
   딱지판독기 v1.0.0 — 원클릭 예시 샘플 3종
   · 실제 사례 1종: 대표님이 궁금해하신 실제 유튜브 영상 (oEmbed 실시간 조회)
   · 가상 예시 2종: 실제 영상·채널이 아닌 시뮬레이션 데이터입니다.
     (실존 채널·인물을 두고 판정하지 않기 위한 목적)
   ============================================================ */
(function (global) {
  'use strict';

  var SAMPLES = [
    {
      id: 'QsotXRQel2I',
      kind: 'real',
      chip: '실제 영상으로 체험',
      short: '“돈 버는 방식이 바뀝니다” 쇼츠 자동화 부업',
      note: '실제 유튜브 영상 · 제목·채널명을 실시간 조회합니다',
      url: 'https://www.youtube.com/watch?v=QsotXRQel2I',
      prefillText: '',
      simulated: false
    },
    {
      id: 'sample-green',
      kind: 'virtual',
      chip: '정상·유익 예시 (가상)',
      short: '엑셀 함수 기초 30분 정리 (가상 예시)',
      note: '가상의 예시 데이터입니다 · 실제 영상이 아니에요',
      url: 'https://www.youtube.com/watch?v=sample-green',
      simulated: true,
      meta: {
        title: '엑셀 함수 기초 30분 정리 | VLOOKUP·SUMIF 원리와 실습 예제 12개 (타임스탬프 포함)',
        channel: '생활실무 예시 채널(가상)',
        thumb: ''
      },
      prefillText: '00:00 오늘의 예제 소개 / 03:10 VLOOKUP 원리와 자주 나는 4가지 오류 / 11:20 SUMIF·SUMIFS 실습 예제 12개 / 22:40 실무에서 자주 틀리는 단점과 주의사항 / 28:05 정리와 요약. 출처: Microsoft 공식 문서, 사내 실측 데이터. 실패 사례도 함께 다룹니다. 광고·협찬 없음. 예제 파일은 영상 화면에서 하나씩 함께 보여 드립니다. 개인 차이가 있을 수 있습니다.'
    },
    {
      id: 'sample-yellow',
      kind: 'virtual',
      chip: '반반·논란 예시 (가상)',
      short: 'AI 쇼츠 자동화 3개월 · 월 수익 공개 (가상 예시)',
      note: '가상의 예시 데이터입니다 · 실제 영상이 아니에요',
      url: 'https://www.youtube.com/watch?v=sample-yellow',
      simulated: true,
      meta: {
        title: 'AI로 쇼츠 자동화 직접 3개월 해봤습니다 — 월 수익 공개와 솔직한 단점',
        channel: '1인 유튜버 실험실(가상)',
        thumb: ''
      },
      prefillText: '00:00 3개월 실험 결과 요약 / 02:15 쇼츠 자동화 파이프라인 소개 / 06:40 월 수익 공개와 실제 지출 / 10:30 실패한 시도와 단점 / 14:00 자동 업로드 템플릿 / 18:20 마무리. 자세한 세팅 방법과 템플릿은 오픈채팅방에서 무료로 공유하고 있어요. 다음 달 유료 강의 모집 예정입니다. 출처: 유튜브 공식 정책 문서, 실제 정산 내역 스크린샷 공개. 광고·협찬 없음.'
    }
  ];

  function find(id) {
    for (var i = 0; i < SAMPLES.length; i++) if (SAMPLES[i].id === id) return SAMPLES[i];
    return null;
  }

  global.DDAKJI_SAMPLES = { list: SAMPLES, find: find };
})(typeof window !== 'undefined' ? window : this);
