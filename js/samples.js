/* ============================================================
   딱지판독기 v2.0.0 — 원클릭 예시 (유튜브 3종 · 스미싱 3종 · 광고/협찬 3종)
   · 유튜브: 실제 사례 1종 + 가상 예시 2종
   · 스미싱·사기 문자 / 광고·협찬 글: 전부 가상 예시 (simulated: true)
     실제 문자·기관·제품·브랜드와 무관한 시뮬레이션 데이터입니다.
   ============================================================ */
(function (global) {
  'use strict';

  var SAMPLES = [
    {
      id: 'QsotXRQel2I',
      mode: 'youtube',
      kind: 'real',
      tone: 'real',
      chip: '실제 영상으로 체험',
      short: '“돈 버는 방식이 바뀝니다” 쇼츠 자동화 부업',
      note: '실제 유튜브 영상 · 제목·채널명을 실시간 조회합니다',
      url: 'https://www.youtube.com/watch?v=QsotXRQel2I',
      prefillText: '',
      simulated: false
    },
    {
      id: 'sample-green',
      mode: 'youtube',
      kind: 'virtual',
      tone: 'green',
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
      mode: 'youtube',
      kind: 'virtual',
      tone: 'yellow',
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

  /* ───── 스미싱·사기 문자 가상 예시 3종 ───── */
  var SMISHING = [
    {
      id: 'smish-red',
      mode: 'smishing',
      kind: 'virtual',
      tone: 'red',
      chip: '스미싱 의심 예시 (가상)',
      short: '[국제발신] 택배 배송불가 + 단축URL (가상)',
      note: '가상의 예시 문자입니다 · 실제 기관·택배사와 무관해요',
      simulated: true,
      text: '[국제발신] 택배 배송불가 안내\n고객님의 물품이 통관보류 되었습니다. 24시간 내 주소 확인 및 수수료 납부가 필요합니다.\n미납 시 반송 조치됩니다.\n▶ 확인하기: http://bit.ly/3xYzAbC'
    },
    {
      id: 'smish-yellow',
      mode: 'smishing',
      kind: 'virtual',
      tone: 'yellow',
      chip: '확인 필요 예시 (가상)',
      short: '은행 본인확인 안내 + 의심 도메인 (가상)',
      note: '가상의 예시 문자입니다 · 실제 은행·기관과 무관해요',
      simulated: true,
      text: '[Web발신] ○○은행 안내\n본인인증이 만료되어 즉시 확인이 필요합니다. 확인하지 않으면 거래가 제한될 수 있습니다.\n아래 링크에서 확인하거나 고객센터(1588-0000)로 문의해 주세요.\nhttp://kb-bank-check.top/verify'
    },
    {
      id: 'smish-green',
      mode: 'smishing',
      kind: 'virtual',
      tone: 'green',
      chip: '안전 신호 예시 (가상)',
      short: '공식 기관 안내형 (가상)',
      note: '가상의 예시 문자입니다 · 실제 기관과 무관해요',
      simulated: true,
      text: '[국민건강보험공단] 안내\n고객님의 보험료 납부 내역이 정상 처리되었습니다. 개인정보를 요구하지 않으며 링크를 보내지 않습니다.\n자세한 내용은 공단 공식 앱 또는 대표번호 1577-1000에서 직접 확인해 주세요.'
    }
  ];

  /* ───── 광고·협찬 글 가상 예시 3종 ───── */
  var AD = [
    {
      id: 'ad-red',
      mode: 'ad',
      kind: 'virtual',
      tone: 'red',
      chip: '뒷광고·과장 의심 예시 (가상)',
      short: '‘내돈내산’ + 인생템·구매링크 다수 (가상)',
      note: '가상의 예시 글입니다 · 실제 제품·브랜드와 무관해요',
      simulated: true,
      text: '내돈내산 솔직 후기!\n인생템 발견! 안 쓰면 손해예요. 무조건 100% 효과 있고 부작용 없음!\n의사 추천 제품이라 기적의 하루 만에 완전 정복, 판매 1위 역대급!\n구매링크는 고정댓글 확인! 프로필 링크에 할인코드도 있어요. 선착순 마감임박!\nhttps://link.example/abc https://coupon.example/def'
    },
    {
      id: 'ad-yellow',
      mode: 'ad',
      kind: 'virtual',
      tone: 'yellow',
      chip: '협찬 표기·홍보성 반반 예시 (가상)',
      short: '협찬 표기 있음 + 과장·할인코드 (가상)',
      note: '가상의 예시 글입니다 · 실제 제품·브랜드와 무관해요',
      simulated: true,
      text: '브랜드로부터 제품을 제공받아 작성한 협찬 후기입니다.\n정말 인생템이고 무조건 써보셔야 해요. 100% 만족할 거예요! 의사 추천 제품이고 부작용 없음!\n판매 1위 역대급 상품이고 할인코드도 준비했어요. 프로필 링크와 고정댓글 확인! 선착순 마감임박!'
    },
    {
      id: 'ad-green',
      mode: 'ad',
      kind: 'virtual',
      tone: 'green',
      chip: '내돈내산·균형 리뷰 예시 (가상)',
      short: '내돈내산 + 단점·직접 비교 (가상)',
      note: '가상의 예시 글입니다 · 실제 제품·브랜드와 무관해요',
      simulated: true,
      text: '내돈내산 직접 구매 후기입니다. 영수증 첨부했어요.\n2주간 사용해 보니 장점은 가볍고 배터리가 오래갔어요. 단점은 충전이 조금 느린 점이에요.\n3개 제품과 직접 비교해 봤고, 가격 대비 만족도는 좋았습니다. 재구매 의사 있어요.'
    }
  ];

  var ALL = SAMPLES.concat(SMISHING).concat(AD);

  function find(id) {
    for (var i = 0; i < ALL.length; i++) if (ALL[i].id === id) return ALL[i];
    return null;
  }
  function byMode(mode) {
    if (mode === 'smishing') return SMISHING;
    if (mode === 'ad') return AD;
    return SAMPLES;
  }

  global.DDAKJI_SAMPLES = { list: SAMPLES, smishing: SMISHING, ad: AD, all: ALL, find: find, byMode: byMode };
})(typeof window !== 'undefined' ? window : this);
