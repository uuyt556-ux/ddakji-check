/* ============================================================
   딱지판독기 v2.0.0 — 강의팔이 패턴 분석 엔진 (유튜브 모드 · 클라이언트 전용, 외부 API 0)
   ------------------------------------------------------------
   · 입력: 제목 · 채널명 (+ 선택: 사용자가 붙여넣은 설명란/고정댓글/자막 일부)
   · 출력: 6대 지표(0~100) · 위험 점수(0~100) · 판정(빨간/논란/초록) ·
           의심 근거 · 신뢰 근거 · 확인 체크리스트
   · 원칙: 공개된 '표현 패턴'만 봅니다. 특정 채널·인물·영상 내용의
           사실 여부나 의도를 판정하지 않는 참고용 분석입니다.
   · 어떤 입력이 들어와도 예외 없이 결과 객체를 돌려줍니다.
   · v2.0.0: 분석 로직·점수·문구는 v1.0.0 그대로 유지(회귀 없음).
             결과에 mode:'youtube'를 추가하고, 요약문에 모드명·고지 문구를 반영.
   ============================================================ */
(function (global) {
  'use strict';

  var VERSION = '2.0.0';
  var THRESH = { red: 55, yellow: 32 };

  /* ───── 신호 사전 ─────────────────────────────────────────
     g: hook(후킹) · money(수익) · funnel(유입·퍼널) · auto(양산·자동화)
        verify(검증 가능성) · value(학습 가치)
     w: 가중치(제목 기준) · hint: 왜 그런 신호인지 쉬운 설명 */
  var RULES = [
    /* ---------- 후킹·과장 ---------- */
    { g: 'hook', id: 'hook-quote', w: 14, label: '따옴표로 감싼 선언형 문구',
      re: /[“"「][^”"」\n]{4,50}(바뀐|된다|합니다|입니다|버는|버세요|됩니다|성공|부자|가능|방식|비밀)[^”"」\n]{0,20}[”"」]/,
      hint: '따옴표로 감싼 단정형 문장은 “이것만 보면 된다”는 인상을 주는 대표적인 후킹 장치예요.' },
    { g: 'hook', id: 'hook-change', w: 20, label: '“방식이 바뀝니다” 변화 예고',
      re: /(방식|판|세상|게임|규칙|흐름|시장|트렌드|구도)[이은가]?\s*(?:완전히\s*)?(바뀐|바뀝|바꿔|변한|변합|뒤집)/,
      hint: '“앞으로 판이 바뀐다”는 변화 예고형 제목은 클릭을 부르는 대표적인 후킹 문구예요.' },
    { g: 'hook', id: 'hook-secret', w: 18, label: '“비밀·숨겨진” 미공개 강조',
      re: /(비밀|비법|숨겨진|아무도\s*모르는|몰래\s*(?:버는|하는|쓰는)|꿀팁\s*아닌\s*비밀)/,
      hint: '“비밀·비법”은 정보를 특별해 보이게 만드는 강조 표현이에요. 실제로 검증된 내용인지 확인이 필요해요.' },
    { g: 'hook', id: 'hook-shock', w: 18, label: '충격·대박 감탄 표현',
      re: /(충격|대박|역대급|미쳤다|미칩니다|난리|소름|발칵|경악|상상\s*초월|레전드|역사상)/,
      hint: '감탄·충격 표현은 내용과 무관하게 시선을 끄는 장치로 자주 쓰여요.' },
    { g: 'hook', id: 'hook-shortcut', w: 14, label: '“하루 만에” 단기 성공 약속',
      re: /(하루\s*\d+\s*분|하루\s*만에|단\s*\d+\s*(?:일|주|분|시간)|며칠\s*만에|\d+\s*분\s*(?:만에|안에|이면)|\d+\s*일\s*(?:만에|안에)|초간단|한\s*방에|눈\s*감고\s*따라)/,
      hint: '짧은 시간 안에 결과가 난다고 약속하는 표현은 기대를 크게 부풀리는 신호예요.' },
    { g: 'hook', id: 'hook-follow', w: 12, label: '“따라만 하세요” 따라하기 강조',
      re: /(따라\s*(?:만\s*)?하(?:세요|시면|면)|그대로\s*만\s*하|보고\s*따라\s*(?:하|만)|따라하기\s*만)/,
      hint: '“따라만 하세요”는 생각 없이 따라 하면 결과가 난다는 인상을 주는 표현이에요.' },
    { g: 'hook', id: 'hook-everyone', w: 12, label: '“누구나·초보도” 진입장벽 제거',
      re: /(누구나|초보도|왕초보도|노베이스|아무나|문과도|노력\s*없이|머리\s*없이|돈\s*없이|배경\s*없이)/,
      hint: '“누구나 할 수 있다”는 표현은 조건을 지워 진입 장벽을 낮춰 보이게 하는 수법이에요.' },
    { g: 'hook', id: 'hook-loss', w: 14, label: '“모르면 손해” 불안 자극',
      re: /(모르면\s*손해|안\s*보면\s*손해|알고\s*보면|지금\s*안\s*하면|늦기\s*전에|후회\s*(?:합니다|할|없게)|평생\s*(?:손해|가는|간다))/,
      hint: '손해·후회를 먼저 말해 불안을 자극하는 문구는 시선을 붙잡는 데 자주 쓰여요.' },
    { g: 'hook', id: 'hook-inevitable', w: 12, label: '“무조건·100%” 단정',
      re: /(무조건\s*(?:성공|된다|됩니다|오릅니다|먹)|100\s*%\s*(?:성공|가능|보장)|틀림없이|보장\s*(?:합니다|드립니다|한다)|확정\s*수익)/,
      hint: '결과를 “무조건·100%”로 단정하는 표현은 과장일 가능성을 함께 봐야 해요.' },
    { g: 'hook', id: 'hook-unique', w: 12, label: '“아무도 모르는·유일한” 희소성',
      re: /(아무도\s*(?:안|못|모르|알려주지)|유일한|단\s*하나뿐|여기서만\s*(?:알|공개))/,
      hint: '희소성을 강조하는 표현은 정보의 가치를 부풀려 보이게 할 수 있어요.' },
    { g: 'hook', id: 'hook-list', w: 8, label: '“N가지 방법” 목록형 후킹',
      re: /\d+\s*(?:가지|개)\s*(?:방법|비밀|이유|원칙|꿀팁|비법|공식|규칙)/,
      hint: '숫자로 약속하는 목록형 제목은 기대치를 높이는 전형적인 구성이에요.' },
    { g: 'hook', id: 'hook-story', w: 12, label: '성공 사례·인물 스토리 포맷',
      re: /(성공\s*사례|(?:남자|여자|20대|30대|40대|50대|직장인|주부|대학생)의\s*.{0,14}(?:부업|프로젝트|성공|수익|연봉|비밀|방법)|(?:부업|수익)\s*.{0,10}프로젝트)/,
      hint: '특정 인물의 성공담 형식은 공감을 부르지만, 사례 하나가 일반적인 결과인지 따로 확인해야 해요.' },
    { g: 'hook', id: 'hook-bang', w: 4, label: '느낌표 강조',
      re: /[!！]{2,}|[!！]/,
      hint: '느낌표가 많으면 감정을 앞세운 제목일 가능성이 있어요.' },
    { g: 'hook', id: 'hook-future', w: 10, label: '“앞으로·곧” 미래 예고',
      re: /(앞으로|이제부터|곧|다음\s*달부터|2027|내년).{0,22}(?:바뀐|온다|옵니다|시작|열린|도래|대세)/,
      hint: '“곧 바뀐다”는 미래 예고는 지금 알아야 한다는 조급함을 만드는 문구예요.' },

    /* ---------- 수익·금액 강조 ---------- */
    { g: 'money', id: 'money-earn', w: 34, label: '“돈 버는·수익 내는” 직접 약속',
      re: /(돈\s*(?:버는|벌|되는|된다|이\s*되는)|수익\s*(?:내는|만드는|올리는)|수입\s*만드는|현금\s*만드는|돈\s*복사)/,
      hint: '제목에서 “돈 버는”을 직접 말하는 경우, 수익을 가장 앞세운 영상으로 볼 여지가 커요.' },
    { g: 'money', id: 'money-amount', w: 30, label: '구체적 금액·수익 숫자 언급',
      re: /(?:\d[\d,\.]*\s*(?:만|억|천|백)\s*원|\d[\d,\.]*\s*원\s*(?:벌|버|수익|매출)|\d+\s*(?:만|억)\s*원대|월\s*\d+\s*(?:만|억)|\b\d+\s*억)/,
      hint: '금액이 제목·설명에 들어가면 수익을 앞세운 영상일 가능성이 있어요. 기간·비용·스크린샷 같은 근거가 함께 있는지 확인하세요.' },
    { g: 'money', id: 'money-keyword', w: 16, label: '수익·매출 단어',
      re: /(수익|매출|수익률|월급|연봉|부수입|짭짤|고수익|자동수익|현금흐름|수익\s*공개|정산\s*내역)/,
      hint: '수익·매출 단어는 관심을 끄는 만큼 실제 근거가 있는지 확인이 필요한 신호예요.' },
    { g: 'money', id: 'money-sidejob', w: 16, label: '부업·경제적 자유 담론',
      re: /(부업|투잡|N\s*잡|경제적\s*자유|파이어\s*족|월급\s*탈출|퇴사\s*(?:준비|각)|직장\s*다니며\s*가능)/i,
      hint: '부업·경제적 자유는 강의·전자책 판매 영상에서 가장 자주 쓰이는 주제어예요.' },
    { g: 'money', id: 'money-nocapital', w: 12, label: '“무자본·0원” 투자 강조',
      re: /(무자본|소자본|0\s*원\s*(?:으로|부터|투자)|돈\s*한\s*푼\s*없이|초기\s*비용\s*0|노\s*투자)/,
      hint: '“돈 한 푼 없이” 같은 표현은 시작이 쉽다는 인상을 주는 수법이에요.' },
    { g: 'money', id: 'money-channel', w: 12, label: '채널명에 돈·재테크 단어',
      re: /(머니|money|재테크|부자|경제|주식|코인|투자|월급|연금|부동산|자산)/i,
      hint: '채널명에 돈·재테크 단어가 있으면 수익 관련 콘텐츠를 꾸준히 다루는 채널일 수 있어요.' },

    /* ---------- 유입·퍼널 신호 ---------- */
    { g: 'funnel', id: 'funnel-free-class', w: 26, label: '무료 특강·무료 강의 언급',
      re: /(무료\s*(?:특강|강의|세미나|웨비나|클래스|설명회|라이브|교육|강좌|멤버십|체험)|무료로\s*(?:알려|가르쳐|해\s*드|공유|나눠|제공|드림|배포)|무료\s*(?:자료|PDF|전자책|체크리스트|템플릿|자료집))/i,
      hint: '“무료 특강·무료 자료”는 다음 단계(채팅방·강의)로 데려가기 위한 미끼로 자주 쓰여요.' },
    { g: 'funnel', id: 'funnel-chat', w: 28, label: '오픈채팅·카톡·텔레그램 유도',
      re: /(오픈\s*채팅|오픈\s*카톡|오픈톡|카카오톡|카톡\s*(?:방|으로|주|해)|텔레그램|디스코드|밴드\s*초대|인스타\s*DM|DM\s*주|디엠\s*주)/i,
      hint: '오픈채팅·카톡 등 외부 대화방으로 유도하는 문구는 유료 강의·전자책 판매로 이어지는 대표적인 유입 구조 신호예요.' },
    { g: 'funnel', id: 'funnel-comment', w: 18, label: '댓글·고정댓글 유도',
      re: /(고정\s*댓글|댓글\s*(?:에|로|에\s*링크|을\s*확인|보고|남겨|달아|주시면|주세요|확인해)|댓글로\s*(?:남|알려|링크|공유|공개))/,
      hint: '“고정댓글·댓글 확인”은 링크를 댓글로 우회해 노출시키는 방식이에요. 고정댓글에 링크가 있는지 확인해 보세요.' },
    { g: 'funnel', id: 'funnel-link', w: 20, label: '프로필·설명란 링크 유도',
      re: /(프로필\s*(?:링크|에|참고|확인|눌러)|바이오\s*링크|링크\s*(?:클릭|첨부|타고|들어오|확인)|설명란\s*(?:링크|참고|확인)|고정\s*댓글\s*링크)/,
      hint: '프로필·설명란 링크로 보내는 문구가 있으면, 링크가 어디로 연결되는지(강의·채팅방·판매 페이지) 확인해 보세요.' },
    { g: 'funnel', id: 'funnel-materials', w: 18, label: '전자책·PDF·체크리스트 제공',
      re: /(전자책|PDF\s*(?:자료|판매|제공|드림|배포|무료)?|체크리스트\s*(?:제공|드림|배포|공유|무료)|자료집|가이드북\s*(?:판매|제공|드림|배포)|노션\s*템플릿\s*(?:제공|공유|판매))/i,
      hint: '전자책·PDF·체크리스트는 “무료로 주는 자료” 뒤에 유료 상품이 붙는 경우가 많은 유입 흐름이에요.' },
    { g: 'funnel', id: 'funnel-scarcity', w: 16, label: '선착순·마감 임박 조바심',
      re: /(선착순|마감\s*임박|곧\s*마감|오늘\s*마감|한정\s*수량|한정판|조기\s*마감|얼리버드|곧\s*닫|이번\s*주\s*까지만)/,
      hint: '마감·선착순은 결정을 서두르게 만드는 판매 문구예요. 실제로 그런지 근거를 확인하세요.' },
    { g: 'funnel', id: 'funnel-recruit', w: 14, label: '수강생 모집·신청 유도',
      re: /(수강생|수강\s*신청|수강료|모집\s*(?:합니다|중|시작|중이|예정|오픈)|(?:강의|클래스|과정|부트캠프|스터디|멤버십|커뮤니티)\s*(?:모집|신청|오픈|판매|공개)|신청\s*(?:하세요|받습니다|폼|링크)|등록\s*(?:하세요|하면))/,
      hint: '모집·신청 문구가 있으면 영상이 판매 페이지로 이어지는 입구 역할을 할 수 있어요.' },
    { g: 'funnel', id: 'funnel-consult', w: 22, label: '1:1 컨설팅·코칭·멘토링',
      re: /(1\s*:\s*1\s*(?:컨설팅|상담|코칭)?|컨설팅|멘토링|코칭\s*(?:신청|받|모집|프로그램)|부트캠프|아카데미\s*모집)/,
      hint: '컨설팅·코칭·멘토링은 고가 유료 서비스로 이어지는 대표적인 유입 신호예요.' },
    { g: 'funnel', id: 'funnel-paid', w: 14, label: '유료 강의·결제 언급',
      re: /(유료\s*(?:강의|클래스|과정|멤버십|구독|채널)|유료로\s*(?:공개|판매|제공|전환)|강의\s*(?:판매|구입|결제)|결제\s*(?:후|하면|링크)|교재\s*(?:판매|제공)|환불\s*(?:보장|가능|불가))/,
      hint: '유료 강의·결제라는 단어는 판매가 목적일 가능성을 보여 주는 신호예요.' },
    { g: 'funnel', id: 'funnel-affiliate', w: 12, label: '제휴·쿠폰 코드',
      re: /(할인\s*코드|쿠폰\s*코드|프로모션\s*코드|제휴\s*링크|어필리에이트|수수료\s*받|추천인\s*코드)/,
      hint: '할인·제휴 코드는 영상이 판매·제휴 수익과 연결돼 있을 수 있다는 신호예요.' },
    { g: 'funnel', id: 'funnel-courseword', w: 8, label: '강의·클래스·수업 언급',
      re: /(강의|클래스|강좌|수업|강연|세미나|특강)/,
      hint: '강의·클래스라는 단어 자체는 흔하지만, 구매·모집 문구와 함께 나오면 판매 목적이 뚜렷해져요.' },
    { g: 'funnel', id: 'funnel-ask', w: 8, label: '질문·상담 받기 문구',
      re: /(질문\s*(?:은|은\s*댓글|을\s*남|주시면|받)|궁금한\s*(?:점|것).{0,10}(?:댓글|DM|오픈)|상담\s*(?:신청|환영|받))/,
      hint: '질문·상담을 받는다는 문구는 대화방으로 이어지는 입구가 될 수 있어요.' },

    /* ---------- 재사용·양산 자동화 위험도 ---------- */
    { g: 'auto', id: 'auto-automation', w: 30, label: '“자동화” 키워드',
      re: /(자동화|자동으로|자동\s*(?:업로드|생성|편집|발행|송출|수집|번역|제작|수익)|풀\s*오토|무인\s*(?:운영|자동|채널)|오토파일럿)/,
      hint: '“자동화”를 전면에 내세운 영상은 대량·반복 생산을 내세우는 경우가 많아요. 수익화보다 정책 위험을 먼저 봐야 해요.' },
    { g: 'auto', id: 'auto-ai', w: 12, label: 'AI·GPT 도구 강조',
      re: /(^|[^A-Za-z])(AI|GPT|챗\s*GPT|ChatGPT|클로드|Claude|미드저니|제미나이|Gemini|코파일럿|Copilot)([^A-Za-z]|$)/i,
      hint: 'AI 도구는 실제로 쓸 수 있지만, “AI로 돈 번다”는 문맥이면 툴 구독·강의 판매와 함께 오는 경우가 많아요.' },
    { g: 'auto', id: 'auto-bulk', w: 14, label: '대량·복제·재가공 표현',
      re: /(대량\s*(?:업로드|생산|제작|발행|계정)|하루\s*\d+\s*(?:개|편)|1\s*분에\s*\d+|무한\s*(?:생성|양산)|양산|복제|복붙|복사\s*붙여넣기|재업로드|재가공|재편집)/,
      hint: '대량·복제·재가공 표현은 유튜브의 “재사용된 콘텐츠” 정책에서 불이익을 받을 수 있는 구조예요.' },
    { g: 'auto', id: 'auto-template', w: 8, label: '템플릿·예약 업로드·매크로',
      re: /(템플릿\s*(?:으로|을\s*쓰|제공|판매|복사|하나로)|매크로|봇\s*계정|스케줄러|예약\s*업로드|크론|cron)/i,
      hint: '템플릿·예약 업로드는 운영을 자동화하는 도구예요. 어떤 방식으로 돈이 되는지 근거가 있는지 확인하세요.' },
    { g: 'auto', id: 'auto-pipeline', w: 12, label: '수집→편집→업로드 파이프라인',
      re: /(분석부터\s*편집|수집부터|기획부터\s*(?:편집|업로드)|대본부터|한\s*번에\s*끝|파이프라인)/,
      hint: '기획→편집→업로드를 한 줄로 잇는 “파이프라인” 강조는 양산형 콘텐츠 구조를 보여 주는 신호일 수 있어요.' },
    { g: 'auto', id: 'auto-upload-excl', w: 20, label: '“업로드까지 자동화”',
      re: /(업로드|편집|생성|제작|발행)까지\s*자동화/,
      hint: '“업로드까지 자동화”는 사람 손이 거의 닿지 않는 대량 채널을 연상시키는 표현이에요.' },
    { g: 'auto', id: 'auto-shorts-combo', w: 18, label: '쇼츠·숏폼 + 자동화 결합',
      re: /(쇼츠|숏폼|릴스|reels|shorts)[^\n]{0,24}(자동화|자동)|(자동화|자동)[^\n]{0,24}(쇼츠|숏폼|릴스|reels|shorts)/i,
      hint: '쇼츠·숏폼과 자동화가 함께 나오면 “대량 숏폼 양산”을 내세우는 영상일 가능성이 있어요.' },
    { g: 'auto', id: 'auto-shorts', w: 4, label: '쇼츠·숏폼 언급',
      re: /(쇼츠|숏폼|릴스|reels|shorts)/i,
      hint: '쇼츠·숏폼은 짧고 빠르게 양산하기 쉬운 형식이라 자동화 주제와 자주 붙어 다녀요.' },
    { g: 'auto', id: 'auto-monetize', w: 14, label: '수익화·현금 자판기 표현',
      re: /(수익화|돈\s*복사기|현금\s*자판기|자동\s*수익|돈\s*프린터|머니\s*머신|수익\s*파이프라인)/,
      hint: '“현금 자판기·돈 복사기” 같은 표현은 손쉬운 수익을 강하게 암시하는 과장 문구예요.' },
    { g: 'auto', id: 'auto-scale', w: 10, label: '다계정·채널 여러 개 운영',
      re: /(계정\s*\d+\s*개|채널\s*\d+\s*개|여러\s*계정|다계정|계정\s*돌리)/,
      hint: '여러 계정 운영을 내세우는 경우, 정책 위반·계정 정지 위험을 함께 확인해야 해요.' },

    /* ---------- 검증 가능성·구체성 (신뢰 신호) ---------- */
    { g: 'verify', id: 'verify-source', w: 12, label: '출처·공식 문서 언급',
      re: /(출처|근거\s*자료|참고\s*문헌|논문|리포트\s*원문|공식\s*(?:문서|자료|발표|가이드|정책|사이트|채널)|원문\s*링크|정부\s*(?:자료|발표)|통계청|한국은행|보고서)/,
      hint: '출처·공식 문서를 밝히면 내용을 직접 확인해 볼 수 있어요.' },
    { g: 'verify', id: 'verify-stats', w: 8, label: '통계·실측 데이터',
      re: /(통계|데이터|실측|표본|설문|조사\s*결과|\d+(?:\.\d+)?\s*%)/,
      hint: '수치·데이터가 제시되면 근거의 강도가 올라가요.' },
    { g: 'verify', id: 'verify-timestamp', w: 12, label: '타임스탬프(구간 안내)',
      re: /\b\d{1,2}:\d{2}\b/,
      hint: '타임스탬프가 있으면 내용을 미리 확인하고 원하는 부분을 바로 볼 수 있어요.' },
    { g: 'verify', id: 'verify-chapter', w: 10, label: '챕터·목차 표기',
      re: /(타임스탬프|챕터|구간\s*안내|목차|바로가기)/,
      hint: '목차·챕터 안내는 정리된 강의·설명 영상의 특징이에요.' },
    { g: 'verify', id: 'verify-hands-on', w: 10, label: '직접 해본 실습·실험',
      re: /(직접\s*(?:\S+\s*){0,2}(?:해\s*봤|해보니|해본|만들어\s*봤|테스트|사용)|실습|실험\s*(?:해\s*봤|결과|했)|재현|데모|시연|화면\s*직접)/,
      hint: '직접 해 보거나 실습·데모를 보여 주면 내용을 검증하기 쉬워요.' },
    { g: 'verify', id: 'verify-limits', w: 12, label: '단점·한계·실패 사례 공개',
      re: /(단점|한계|부족한\s*점|아쉬운\s*점|실패|안\s*되는\s*이유|주의\s*사항|디스클레이머|면책|오류\s*가능성|솔직한\s*(?:단점|후기|평가))/,
      hint: '단점·한계·실패 사례를 먼저 밝히는 영상은 보통 과장이 적어요.' },
    { g: 'verify', id: 'verify-disclosure', w: 12, label: '광고·협찬 여부 표기',
      re: /(광고\s*(?:아님|없음|아닙니다|미포함)|협찬\s*(?:아님|없음|아닙니다)|내\s*돈\s*내\s*산|소정의\s*(?:광고|수수료)|제휴\s*관계\s*있음)/,
      hint: '광고·협찬 여부를 밝히면 이해관계를 가늠할 수 있어요.' },
    { g: 'verify', id: 'verify-evidence', w: 8, label: '사례·증빙 공개',
      re: /(수익\s*인증|스크린샷\s*공개|정산\s*내역|증빙|실제\s*사례|사례\s*\d+\s*건|관련\s*법령|판례|약관)/,
      hint: '사례·증빙이 공개되면 주장을 확인할 재료가 생겨요.' },
    { g: 'verify', id: 'verify-example', w: 8, label: '예제·실습 파일 제공',
      re: /(예제|샘플\s*파일|실습\s*파일|연습\s*문제|문제\s*\d+\s*개|예시\s*\d+\s*개)/,
      hint: '예제·실습 파일은 “배울 거리”가 실제로 있는지 보여 주는 근거예요.' },
    { g: 'verify', id: 'verify-honest', w: 6, label: '개인 차이·한계 고지',
      re: /(개인\s*차이|차이\s*있을\s*수|보장하지|오해\s*없길|과장\s*없이)/,
      hint: '결과가 사람마다 다를 수 있다고 밝히는 표현은 신뢰 신호예요.' },

    /* ---------- 실속·학습 가치 신호 (신뢰 신호) ---------- */
    { g: 'value', id: 'value-basics', w: 12, label: '기초·원리·개념 설명',
      re: /(기초|입문|왕초보|원리|개념|정석|이론|첫\s*걸음|기본기|초급)/,
      hint: '기초·원리를 다루는 영상은 배울 거리가 분명한 편이에요.' },
    { g: 'value', id: 'value-tutorial', w: 10, label: '강좌·설명·정리 형식',
      re: /(튜토리얼|가이드|강좌|설명|해설|정리|총정리|요약|따라\s*하기|따라\s*해)/,
      hint: '설명·정리 중심의 제목은 강의 자료처럼 활용할 수 있는 영상일 가능성을 보여 줘요.' },
    { g: 'value', id: 'value-steps', w: 8, label: '단계별·순서 안내',
      re: /(단계별|순서|스텝\s*바이\s*스텝|STEP\s*\d+|1단계|2단계|차근차근|하나씩|순차)/i,
      hint: '단계별 설명은 따라 하기 쉬운 실속 있는 구성이에요.' },
    { g: 'value', id: 'value-compare', w: 8, label: '비교·리뷰·분석',
      re: /(비교|리뷰|사용기|후기|체험기|장단점|직접\s*써본)/,
      hint: '비교·분석·후기 형식은 여러 선택지를 판단하는 데 도움이 돼요.' },
    { g: 'value', id: 'value-practical', w: 6, label: '실무·활용 팁',
      re: /(실무|업무|적용|활용|사용법|노하우|업그레이드|자동화\s*없이)/,
      hint: '실무에 바로 쓰는 내용은 실속 있는 영상의 신호예요.' },
    { g: 'value', id: 'value-edu-channel', w: 14, label: '교육·공공·언론 계열 채널명',
      re: /(뉴스|다큐|KBS|MBC|SBS|JTBC|YTN|연합뉴스|교육|아카데미|대학교|연구원|연구소|도서관|백과|위키|공식|스터디|아카이브|교양|클래스\s*101)/i,
      hint: '교육·공공·언론 계열 이름의 채널은 정보성 콘텐츠 비중이 높을 수 있어요.' }
  ];

  var FIELD_LABEL = { title: '제목', channel: '채널명', text: '설명란·댓글' };
  var FIELD_MULT = { title: 1, channel: 0.6, text: 0.85 };

  var INDICATORS = [
    { key: 'hook', group: 'risk', icon: '🪝', name: '후킹·과장 제목 지수', desc: '클릭을 부르는 단정·선언·궁금증 유발 표현의 강도' },
    { key: 'money', group: 'risk', icon: '💰', name: '수익·금액 강조 지수', desc: '금액·수익·부업 단어를 앞세운 정도' },
    { key: 'funnel', group: 'risk', icon: '🎯', name: '유입·퍼널 신호', desc: '무료 특강·오픈채팅·전자책·댓글 유도 등 다음 행동으로 보내는 신호' },
    { key: 'verify', group: 'trust', icon: '🔍', name: '검증 가능성·구체성', desc: '출처·타임스탬프·실측·한계 공개처럼 확인할 수 있는 근거' },
    { key: 'auto', group: 'risk', icon: '🤖', name: '재사용·양산 자동화 위험도', desc: '자동 생성·복제·대량 업로드 등 반복 콘텐츠 신호' },
    { key: 'value', group: 'trust', icon: '📚', name: '실속·학습 가치 신호', desc: '원리·실습·단계별 설명처럼 배울 거리가 있는 구성' }
  ];

  var VERDICT = {
    red: { key: 'red', label: '빨간딱지', title: '강의팔이 의심', sub: '의심 신호가 강해요', emoji: '🔴' },
    yellow: { key: 'yellow', label: '논란딱지', title: '반반 · 애매한 영상', sub: '신호가 엇갈려요', emoji: '🟡' },
    green: { key: 'green', label: '초록딱지', title: '정상·유익 영상', sub: '믿고 봐도 좋은 신호', emoji: '🟢' }
  };

  function clamp(n, lo, hi) { n = Number(n); if (!isFinite(n)) n = 0; return Math.max(lo, Math.min(hi, n)); }
  function round(n) { return Math.round(n); }
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  function snippetOf(text, m) {
    var s = text.slice(Math.max(0, m.index - 8), Math.min(text.length, m.index + m[0].length + 8));
    s = clean(s);
    return s.length > 36 ? '…' + s.slice(0, 35) + '…' : s;
  }

  /* 한 필드에서 규칙 매칭 */
  function matchField(text, field, out) {
    if (!text) return;
    for (var i = 0; i < RULES.length; i++) {
      var r = RULES[i];
      r.re.lastIndex = 0;
      var m = r.re.exec(text);
      if (!m) continue;
      out.push({
        g: r.g, id: r.id, label: r.label, w: r.w, field: field,
        matched: clean(m[0]).slice(0, 40), snippet: snippetOf(text, m),
        hint: r.hint, weighted: r.w * (FIELD_MULT[field] || 1)
      });
    }
  }

  function countTimestamps(text) {
    var m = String(text || '').match(/\b\d{1,2}:\d{2}\b/g);
    return m ? m.length : 0;
  }

  /* ───── 메인 분석 ───── */
  function analyze(input) {
    input = input || {};
    var title = clean(input.title);
    var channel = clean(input.channel);
    var text = clean(input.text);
    var hasText = text.length >= 25;
    var logger = console;

    try {
      var matches = [];
      matchField(title, 'title', matches);
      matchField(channel, 'channel', matches);
      matchField(text, 'text', matches);

      /* 지표별 합산 */
      var sum = { hook: 0, money: 0, funnel: 0, auto: 0, verify: 0, value: 0 };
      var byGroup = { hook: [], money: [], funnel: [], auto: [], verify: [], value: [] };
      for (var i = 0; i < matches.length; i++) {
        var m = matches[i];
        sum[m.g] += m.weighted;
        byGroup[m.g].push(m);
      }

      /* 구조 보너스 (표현들이 함께 있을 때만) */
      var combos = [];
      if (sum.hook >= 40 && sum.money >= 30) { sum.hook += 6; combos.push({ g: 'hook', label: '후킹 제목 + 수익 단어 결합' }); }
      if (sum.money >= 30 && sum.auto >= 40) { sum.auto += 8; combos.push({ g: 'auto', label: '수익 + 자동화 결합' }); }
      if (sum.funnel >= 40 && (sum.money >= 25 || sum.auto >= 35)) { sum.funnel += 6; combos.push({ g: 'funnel', label: '유입 구조 + 수익·자동화 결합' }); }
      if (sum.auto >= 50 && sum.money >= 20) { sum.money += 4; combos.push({ g: 'money', label: '자동화 주제 + 수익 강조' }); }

      /* 텍스트 분량·챕터 보너스 (신뢰 신호) */
      var tsCount = countTimestamps(text);
      if (hasText) {
        if (tsCount >= 3) { sum.verify += 8; combos.push({ g: 'verify', label: '타임스탬프 ' + tsCount + '개' }); }
        if (text.length >= 700) { sum.verify += 6; sum.value += 8; combos.push({ g: 'verify', label: '긴 설명글(' + text.length + '자)' }); }
        else if (text.length >= 250) { sum.verify += 4; combos.push({ g: 'verify', label: '설명글 ' + text.length + '자' }); }
      } else {
        /* 설명란이 없으면 '학습 가치'는 제목·채널에서만 보수적으로 */
        sum.value = sum.value * 0.85;
      }
      if (title.length >= 32) { sum.value += 3; }

      var scores = {};
      for (var k in sum) scores[k] = clamp(round(sum[k]), 0, 100);

      /* 종합 위험 점수 */
      var risk, wsum;
      if (hasText) {
        risk = 0.30 * scores.hook + 0.22 * scores.money + 0.30 * scores.funnel + 0.18 * scores.auto;
        wsum = 1;
      } else {
        var denom = 0.43 + 0.31 + 0.26;
        risk = (0.43 * scores.hook + 0.31 * scores.money + 0.26 * scores.auto) / denom * denom;
        wsum = 1;
      }
      var trust = 0.55 * scores.verify + 0.45 * scores.value;
      /* 검증·학습 가치 신호가 위험 점수를 완화한다 (곱셈 완화: 신뢰가 강할수록 더 많이 깎임) */
      var rawScore = risk * (1 - 0.35 * trust / 100);
      var score = clamp(round(rawScore), 2, 98);

      var verdictKey = score >= THRESH.red ? 'red' : (score >= THRESH.yellow ? 'yellow' : 'green');
      var verdict = VERDICT[verdictKey];

      /* 지표 카드 */
      var indicators = [];
      for (var j = 0; j < INDICATORS.length; j++) {
        var ind = INDICATORS[j];
        var tags = [];
        var list = byGroup[ind.key] || [];
        for (var t = 0; t < list.length && tags.length < 4; t++) {
          var lbl = list[t].label;
          if (tags.indexOf(lbl) === -1) tags.push(lbl);
        }
        for (var c = 0; c < combos.length && tags.length < 4; c++) {
          if (combos[c].g === ind.key && tags.indexOf(combos[c].label) === -1) tags.push(combos[c].label);
        }
        var note = '';
        if (!list.length && ind.group === 'risk') note = '눈에 띄는 표현 없음';
        else if (!list.length && ind.group === 'trust') note = '확인된 근거 없음 — 선택 입력으로 보강 가능';
        indicators.push({
          key: ind.key, group: ind.group, icon: ind.icon, name: ind.name, desc: ind.desc,
          value: scores[ind.key], tags: tags, note: note
        });
      }

      /* 🔴/🟡 의심 근거 */
      var riskMatches = matches.filter(function (x) { return x.g === 'hook' || x.g === 'money' || x.g === 'funnel' || x.g === 'auto'; });
      riskMatches.sort(function (a, b) { return b.weighted - a.weighted; });
      var red = riskMatches.slice(0, 6).map(function (x) {
        return { field: x.field, fieldLabel: FIELD_LABEL[x.field], group: x.g, label: x.label, matched: x.matched, snippet: x.snippet, hint: x.hint };
      });
      /* 조합 근거 문장 */
      var comboNotes = [];
      if (sum.hook >= 40 && sum.money >= 30) comboNotes.push('후킹 제목과 수익 단어가 함께 있어 수익을 앞세운 클릭 유도 구조로 보여요.');
      if (sum.money >= 30 && sum.auto >= 40) comboNotes.push('수익 강조와 “자동화”가 겹쳐, 자동 수익 시스템을 내세우는 주제일 가능성이 있어요.');
      if (sum.funnel >= 40) comboNotes.push('설명란·댓글에서 외부 대화방·자료·강의로 유입을 유도하는 문구가 감지됐어요. 실제 링크가 무엇을 팔고 있는지 확인해 보세요.');

      /* 🟢 정상·유익 근거 */
      var trustMatches = matches.filter(function (x) { return x.g === 'verify' || x.g === 'value'; });
      trustMatches.sort(function (a, b) { return b.weighted - a.weighted; });
      var green = trustMatches.slice(0, 6).map(function (x) {
        return { field: x.field, fieldLabel: FIELD_LABEL[x.field], group: x.g, label: x.label, matched: x.matched, snippet: x.snippet, hint: x.hint };
      });
      var greenNotes = [];
      if (tsCount >= 3) greenNotes.push('설명란에 타임스탬프(구간 안내)가 ' + tsCount + '개 있어 내용을 미리 확인할 수 있어요.');
      if (scores.hook < 25 && scores.money < 25) greenNotes.push('제목에 자극적인 수익·과장 표현이 뚜렷하지 않아요.');
      if (trust >= 50) greenNotes.push('검증·학습 가치 신호가 여러 개 잡혀 상대적으로 정보성 영상으로 볼 여지가 있어요.');
      if (!green.length) greenNotes.push('아직 뚜렷한 신뢰 신호는 보이지 않아요. 설명란·고정댓글을 붙여넣으면 더 정확히 볼 수 있어요.');

      /* 🟡 체크리스트 */
      var checklist = [];
      if (scores.funnel < 40) checklist.push('설명란·고정댓글에 오픈채팅·무료 특강·전자책·프로필 링크로 이어지는 유입 문구가 있는지 확인하기');
      if (scores.money >= 25) checklist.push('제목의 금액·수익이 기간·비용·스크린샷 같은 근거와 함께 제시되는지 확인하기');
      if (scores.auto >= 35) checklist.push('자동 생성·대량 업로드가 유튜브의 “재사용된 콘텐츠” 정책에 걸릴 위험은 없는지 확인하기');
      if (scores.hook >= 45) checklist.push('“바뀝니다·비밀” 같은 단정 표현이 실제 영상 내용과 맞는지 끝까지 보고 확인하기');
      if (scores.verify < 40) checklist.push('출처·타임스탬프·실패 사례 같은 검증 가능한 근거가 영상에 있는지 확인하기');
      checklist.push('영상 중간·후반에 유료 강의·툴·멤버십 판매로 이어지는지 확인하기');
      checklist.push('채널의 다른 영상 제목과 수익 인증이 실제(기간·세금·환불 포함)인지 교차 확인하기');
      /* 결과가 어느 쪽이든 최소 4개는 확인 항목을 드린다 */
      var extraCheck = [
        '설명란에 외부 링크·연락처·오픈채팅 주소가 있는지 확인하기',
        '채널의 운영 기간과 다른 영상들의 제목 패턴도 함께 살펴보기',
        '영상 속 수익·성과 주장이 기간·비용·표본 같은 근거와 함께 나오는지 확인하기',
        '광고·협찬·제휴가 있다면 영상에 표기가 되어 있는지 확인하기'
      ];
      for (var ci = 0; ci < extraCheck.length && checklist.length < 4; ci++) {
        if (checklist.indexOf(extraCheck[ci]) === -1) checklist.push(extraCheck[ci]);
      }
      checklist = checklist.slice(0, 6);

      /* 신뢰도 */
      var confidence;
      if (!hasText) {
        confidence = { level: 'basic', label: '제목·채널 기준', note: '설명란·고정댓글 미입력 — 제목과 채널명만으로 본 참고 수준 분석이에요.' };
      } else if (text.length < 60) {
        confidence = { level: 'partial', label: '제목·채널 + 짧은 텍스트', note: '입력 텍스트가 ' + text.length + '자로 짧아요. 설명란 전체나 고정댓글을 붙여넣으면 더 정밀해져요.' };
      } else {
        confidence = { level: 'precise', label: '설명란 포함 정밀 분석', note: '붙여넣은 텍스트 ' + text.length + '자를 함께 분석했어요.' };
      }

      var headline;
      if (verdictKey === 'red') {
        headline = '제목' + (hasText ? '·설명란' : '') + '에서 강의팔이 영상에 자주 보이는 과장·유입·자동화 패턴이 여러 개 감지됐어요. 단정이 아니라 “의심 신호” 기준이에요.';
      } else if (verdictKey === 'yellow') {
        headline = '신뢰 신호와 의심 신호가 함께 보여요. 어느 쪽으로도 단정하기 어려운 반반 상태예요. 설명란을 붙여넣으면 더 분명해져요.';
      } else {
        headline = '과장·유입 신호가 적고 검증·학습 가치 신호가 상대적으로 많아요. 그래도 영상 속 주장의 사실 여부는 직접 확인해 주세요.';
      }

      return {
        ok: true, version: VERSION, mode: 'youtube',
        id: input.id || '', url: input.url || '', source: input.source || 'manual',
        title: title, channel: channel, thumb: input.thumb || '', simulated: !!input.simulated,
        textLength: text.length, hasText: hasText,
        score: score, risk: Math.round(risk), trust: Math.round(trust), rawScore: Math.round(rawScore),
        verdict: verdictKey, verdictLabel: verdict.label, verdictTitle: verdict.title, verdictSub: verdict.sub, emoji: verdict.emoji,
        headline: headline, confidence: confidence,
        indicators: indicators,
        red: red, comboNotes: comboNotes, green: green, greenNotes: greenNotes, checklist: checklist,
        timestamps: tsCount,
        matchedCount: matches.length,
        thresholds: { red: THRESH.red, yellow: THRESH.yellow }
      };
    } catch (err) {
      /* 어떤 경우에도 결과를 돌려준다 */
      try { logger.warn('analyzer fallback', err); } catch (e) {}
      var fbVerdict = VERDICT.yellow;
      return {
        ok: false, version: VERSION, mode: 'youtube',
        id: input.id || '', url: input.url || '', source: input.source || 'manual',
        title: title, channel: channel, thumb: input.thumb || '', simulated: !!input.simulated,
        textLength: text.length, hasText: hasText,
        score: 40, risk: 40, trust: 0, verdict: 'yellow', verdictLabel: fbVerdict.label, verdictTitle: fbVerdict.title, verdictSub: fbVerdict.sub, emoji: fbVerdict.emoji,
        headline: '분석 중 일부 정보를 읽지 못해 보수적으로 “반반”으로 표시했어요. 설명란을 붙여넣고 다시 시도해 주세요.',
        confidence: { level: 'basic', label: '제목·채널 기준', note: '일부 입력을 해석하지 못했어요.' },
        indicators: INDICATORS.map(function (ind) { return { key: ind.key, group: ind.group, icon: ind.icon, name: ind.name, desc: ind.desc, value: 0, tags: [], note: '' }; }),
        red: [], comboNotes: [], green: [], greenNotes: [], checklist: ['설명란·고정댓글에 외부 링크가 있는지 직접 확인하기'], timestamps: 0, matchedCount: 0,
        thresholds: { red: THRESH.red, yellow: THRESH.yellow }, error: String(err && err.message || err)
      };
    }
  }

  /* ───── 결과 요약 텍스트 (복사용) ───── */
  var MODE_LABELS = { youtube: '📺 유튜브 강의팔이', smishing: '📩 스미싱·사기 문자', ad: '💰 광고·협찬 글' };
  var DISCLAIMER = '※ 공개 정보·패턴 기반 참고용 분석 — 사실·법적 판정 아님';

  function buildSummary(res) {
    if (!res) return '';
    var mode = res.mode || 'youtube';
    var lines = [];
    lines.push('🏷️ 딱지판독기 판독 결과 — ' + res.emoji + ' ' + res.verdictLabel + ' (' + res.verdictTitle + ')');
    lines.push('모드: ' + (MODE_LABELS[mode] || mode));
    if (mode === 'youtube') {
      if (res.title) lines.push('제목: ' + res.title);
      if (res.channel) lines.push('채널: ' + res.channel);
    } else {
      if (res.title) lines.push('내용: ' + res.title);
      lines.push('분석 대상: 붙여넣은 ' + (mode === 'smishing' ? '문자·메시지' : '글 본문') + ' ' + (res.textLength || 0) + '자 (브라우저 내부 분석 · 서버 전송 없음)');
    }
    lines.push('점수: ' + res.score + '/100 · 근거: ' + res.confidence.label);
    if (res.red && res.red.length) {
      lines.push('의심 신호: ' + res.red.slice(0, 3).map(function (r) { return r.fieldLabel + ' “' + r.matched + '”'; }).join(', '));
    }
    if (res.green && res.green.length) {
      lines.push((mode === 'youtube' ? '신뢰 신호: ' : '안전·신뢰 신호: ') + res.green.slice(0, 3).map(function (r) { return r.fieldLabel + ' “' + r.matched + '”'; }).join(', '));
    }
    lines.push(DISCLAIMER);
    if (mode === 'youtube' && res.url && res.id) lines.push(res.url);
    return lines.join('\n');
  }

  global.DDAKJI_ANALYZER = {
    VERSION: VERSION, THRESH: THRESH, RULES: RULES, INDICATORS: INDICATORS, VERDICT: VERDICT,
    MODE_LABELS: MODE_LABELS, DISCLAIMER: DISCLAIMER,
    analyze: analyze, buildSummary: buildSummary, countTimestamps: countTimestamps
  };
})(typeof window !== 'undefined' ? window : this);
