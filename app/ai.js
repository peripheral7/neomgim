// 넘김 — AI에게 묻기. 쪽을 한 번 글로 정리해 두고(문서화), 질문은 그 글로 답한다
// 슬라이드 그림은 문서화할 때 한 번, 그리고 모델이 다시 봐야겠다고 할 때만 보낸다

// ── 기준 값 ──
export const AI_W = 380; // 판 폭 (style: --ai-w)
const MODELS = [
  { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', note: '정확함' },
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5', note: '빠르고 쌈' },
]; // Sonnet 까지만 @user
const OA_MODELS = ['gpt-6.3-astra', 'gpt-6.2-astra', 'gpt-6-astra', 'gpt-6.2-sol', 'gpt-6.1-sol', 'gpt-6-sol', 'gpt-6.1-terra', 'gpt-6-luna', 'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.6-luna', 'gpt-5.5', 'gpt-5.4', 'gpt-5.4-mini']; // 목록에 없는 이름도 직접 적을 수 있다
const OA_ANSWER_MODEL = 'gpt-6.3-astra';
const OA_DIGEST_MODEL = 'gpt-6-luna';
const PROVIDERS = [
  { id: 'claude', name: 'Claude', keyTitle: 'Claude API 키를 넣어 주세요', keyHelp: 'platform.claude.com 의 API Keys 에서 만든 키예요.', keyUrl: 'https://platform.claude.com/settings/keys', hint: 'sk-ant-…' },
  { id: 'baze', name: '챗쿠 (ChatKHU)', keyTitle: '챗쿠 API 키를 넣어 주세요', keyHelp: 'ChatKHU 의 BAZE API 키예요. 쓸 수 있는 모델은 키를 넣으면 불러와요.', keyUrl: 'https://docs.mindlogic.ai/docs/general/api-gateway/getting-started/authentication', keyUrlName: '키 안내 문서 열기', hint: 'API 키' },
  { id: 'openai', name: 'ChatGPT (OpenAI)', keyTitle: 'OpenAI API 키를 넣어 주세요', keyHelp: 'platform.openai.com 의 API keys 에서 만든 키예요.', keyUrl: 'https://platform.openai.com/api-keys', hint: 'sk-…' },
];
const STYLES = [
  { id: 'short', name: '짧게 핵심만', text: '서너 문장 안팎으로 답합니다. 첫 문장은 결국 무엇을 말하는지, 이어서 가장 중요한 것 하나와 그 이유를 말합니다. 나머지는 과감히 줄입니다.' },
  { id: 'detail', name: '자세히 풀어서', text: '개념의 배경과 이유까지 풀어서 설명하고, 예를 하나 듭니다.' },
  { id: 'steps', name: '단계별 풀이', text: '번호를 붙인 단계로 나눠 한 단계씩 설명합니다.' },
  { id: 'exam', name: '시험 대비 요점', text: '시험에 나올 요점을 중요한 순서로 목록으로 정리합니다. 꼭 외울 것과 이해만 하면 되는 것을 가르고, 헷갈리기 쉬운 점과 나올 만한 문제 꼴을 따로 적습니다.' },
  { id: 'custom', name: '직접 쓰기', text: '' },
];
// 물음표에 올리면 뜨는 글
const SAVE_HELP_TITLE = 'API 는 이렇게 써요';
const SAVE_HELP = () => [
  '각 쪽은 처음 한 번만 읽어서 글로 저장해요.',
  '질문에는 그 글만 보내요.',
  '글로 부족할 때만 그 쪽 그림을 다시 봐요.',
];
const STYLE_MAX = 600;
const QUOTE_MAX = 1500; // 선택한 글로 보내는 글자 수
const QUOTE_MIN = 2;
const DRAG_PX = 5;
const QUOTE_WAIT_MS = 180;
const QUOTE_ASK = '이 부분을 설명해 줘'; // 질문 없이 보낼 때
const STEP_MIN_MS = 900; // 「확인하는 중」「읽는 중」이 번쩍 지나가지 않게 보여 주는 최소 시간
const DONE_SHOW_MS = 800; // 「확인했어요」를 보여 주는 시간
const READ_STEP_MS = 500, READ_CREEP_S = 14, READ_CREEP_TO = 0.85, READ_FULL_MS = 550; // 읽기 막대: 끝난 만큼은 빨리, 읽는 중인 몫은 길게 한 번에
const PREFS_V = 2;
const MAP_MAX_TOKENS = 6000;
const MAP_PAGE_CHARS = 1200; // 지도를 만들 때 쪽마다 보내는 글 길이
const MAP_TOTAL_CHARS = 240000;
const MAP_MIN_CHARS = 80; // 뽑은 글이 이보다 적으면(스캔본) 쪽을 읽은 뒤 기록으로 지도를 만든다
const MAP_SYSTEM = `당신은 강의 자료 PDF 전체를 훑어 「문서 지도」를 만듭니다. 쪽마다 뽑은 글(또는 읽어 둔 기록)이 쪽 번호와 함께 주어집니다. 이 지도는 나중에 쪽을 하나씩 읽을 때와 질문에 답할 때 「이 쪽이 전체에서 어디인지」를 알려 주는 데 씁니다.

형식:
자료: 과목 · 주제 · 어떤 맥락의 자료인지(몇 주차 강의, 발표, 시험 범위 등 드러난 만큼) 한두 줄
위계:
- 1. 장 제목 (쪽 a~b)
  - 1.1 절 제목 (쪽 c~d)
쪽 역할: 쪽마다 한 줄. 표지 · 목차 · 도입 · 정의 · 설명 · 예제 · 문제 · 풀이 · 정리 · 참고 가운데 무엇이고 무엇을 다루는지. 이어지는 쪽은 「12~15쪽: …」처럼 묶습니다.
용어 · 기호: 되풀이되는 용어 · 약어 · 기호와 그 뜻
문제: 풀어서 답을 적는 문제나 예제가 실린 쪽 번호. 없으면 「없음」

규칙:
- 주어진 글에 없는 것을 지어내지 않습니다. 장 · 절이 드러나지 않으면 내용의 흐름으로 나누고 「(추정)」을 붙입니다.
- 자료의 언어 그대로 제목을 옮기고, 설명은 한국어로 씁니다.`;
const QUIZ_MAX_TOKENS = 12000;
const QUIZ_COUNTS = [10, 20];
const QUIZ_NUM_TOL = 0.01; // 주관식 숫자 답: 이 비율 안이면 맞음
const QUIZ_SYSTEM = `당신은 강의 슬라이드로 복습 퀴즈를 내는 조교입니다. 아래 <문서 기록>만으로 문제를 냅니다.

문제 내는 법:
- 기본은 객관식(보기 4개, 정답 1개)입니다.
- 외워야 할 낱말 맞히기보다, 이 자료에서 정말 중요한 개념 · 관계 · 이유를 묻습니다. 꼬리말이나 장식 같은 부수 내용은 내지 않습니다.
- 오답 보기는 학생이 실제로 헷갈리는 생각에서 만듭니다. 한눈에 틀린 보기는 쓰지 않습니다. 정답의 자리는 문제마다 섞습니다.
- 문제는 문서 전체에 고르게 냅니다. <문서 지도>의 위계를 보고 장 · 절마다 빠지지 않게 나눕니다.
- 계산 문제: 문서에 풀어서 답을 적는 주관식 문제나 예제가 실려 있으면(<문서 지도>의 「문제」 줄 참고), 같은 꼴로 숫자를 바꾼 주관식 계산 문제를 낼 수 있습니다. 문서에 그런 문제가 없으면 계산도 객관식으로 냅니다.
- 주관식의 답은 숫자 하나나 짧은 낱말 하나로 떨어지게 냅니다. 숫자는 단위를 unit 에 따로 적습니다.
- 문제마다 근거가 된 쪽 번호와, 왜 그것이 답인지 두세 문장의 풀이를 적습니다. 계산은 식과 넣는 숫자를 보여 줍니다.
- 한국어 해요체로 씁니다. 수식은 일반 글자로 적습니다.

출력은 아래 꼴의 JSON 하나뿐입니다. 앞뒤에 다른 글이나 코드 울타리를 붙이지 않습니다.
{"questions":[{"type":"choice","page":3,"q":"문제","options":["보기1","보기2","보기3","보기4"],"answer":0,"explain":"풀이"},{"type":"short","page":5,"q":"문제","answer":"863.84","unit":"원","explain":"풀이"}]}
answer 는 choice 에서 정답 보기의 번호(0부터), short 에서 정답 글입니다.`;
const KEY_MIN = 20; // 이보다 짧으면 덜 복사된 키
const MODEL_RE = /^[A-Za-z0-9._:\/-]{1,80}$/;
// 이름을 적어 넣는 서비스의 모델 설정 칸 → prefs 열쇠 · 기본값 · 미리 보여 줄 목록
const TYPED = {
  openai: { answer: 'oaAnswer', digest: 'oaDigest', defs: { answer: OA_ANSWER_MODEL, digest: OA_DIGEST_MODEL }, list: () => OA_MODELS },
  baze: { answer: 'bzAnswer', digest: 'bzDigest', defs: { answer: 'claude-sonnet-5-5', digest: 'claude-sonnet-5-5' }, list: () => prefs.bzModels },
};
const ANSWER_MODEL = 'claude-sonnet-5-5';
const DIGEST_MODEL = 'claude-sonnet-5-5'; // 읽은 기록이 모든 답의 바탕이라 정확한 쪽으로 @user
const IMG_LONG_EDGE = 1288; // 보내는 슬라이드 그림 긴 변(px) = 28px 조각 46개
const IMG_QUALITY = 0.85;
const DIGEST_MAX_TOKENS = 16000; // 글이 많은 쪽도 끝까지(main 의 상한과 같음) @user
const ANSWER_MAX_TOKENS = 4000;
const DIGEST_PARALLEL = 3;
const RETRY_WAITS_MS = [2000, 6000];
const HISTORY_TURNS = 12;
const TOOL_ROUNDS = 4;
const SAVE_MS = 500;
const PREFS_KEY = 'nk-ai-prefs';
const SIDE_W = 248; // 바깥 여백 메모 띠 폭 (style: --side-w)
const MARK_STEP_MS = 320; // 표시가 하나씩 나타나는 간격
const MARKS_MAX = 24;
const NOTE_W = 0.3; // 슬라이드 안 메모 기본 폭(슬라이드 폭 대비)
const FIND_PAD = 0.14; // 찾은 글자 둘레 여유(글자 높이 대비)
const NARROW_CHAR = 0.55; // 영문 · 숫자 글자 폭(한글 대비)
const MARK_COLORS = ['yellow', 'green', 'pink', 'blue'];
const MARK_HEX = { yellow: '#ffd60a', green: '#30d158', pink: '#ff6482', blue: '#3f8cff' }; // ai.css .c-* 와 같은 값
const PDF_NOTE = { font: 10.5, line: 1.4, padX: 5, padY: 3, bar: 2, px: 3 }; // PDF 에 넣는 메모 그림(쪽 단위, px = 1단위당 화소)
const PDF_SIDE = { w: 0.3, font: 11, pad: 12, gap: 10 }; // 바깥 여백 띠(폭은 쪽 폭 대비)
const FONT = '"Pretendard Variable", "Malgun Gothic", sans-serif';
const LINE_GAP = 0.6; // 같은 줄로 묶는 세로 차이(글자 높이 대비)

const DIGEST_SYSTEM = `당신은 강의 슬라이드 한 쪽을 글 기록으로 옮깁니다. 나중에 다른 모델이 슬라이드 그림 없이 이 기록만 읽고 질문에 답하고, 슬라이드 위 위치를 가리켜 설명합니다. 그래서 내용과 위치를 빠짐없이, 군더더기 없이 적습니다.

형식(해당 없는 항목은 줄째로 뺍니다):
제목: …
배치: 슬라이드가 어떻게 나뉘어 있는지 한두 줄(예: 왼쪽 글 · 오른쪽 그래프, 아래 각주)
본문:
- @(x,y,w,h) 글 그대로
그림·도표:
- @(x,y,w,h) 무엇인지, 축 · 범례 · 읽히는 값과 추세
표:
- @(x,y,w,h) 마크다운 표로 그대로
수식:
- @(x,y,w,h) 식을 글자로 적고(예: PV = C / (1 + r)^n), 각 기호 · 숫자가 뜻하는 것과 그 값이 슬라이드 어디에 있는지
빈 자리: 글이나 그림이 없는 큰 영역 @(x,y,w,h)
자리: (문서 지도가 주어졌을 때만) 이 쪽이 문서의 어느 장 · 절에 놓이고 무슨 역할인지 한 줄
요지: 이 쪽이 말하려는 것 한두 문장
중요: 이 쪽에서 가장 중요한 것 한두 가지와, 예시 · 장식 · 부수 설명처럼 덜 중요한 것

규칙:
- @(x,y,w,h) 는 슬라이드 왼쪽 위를 (0,0), 오른쪽 아래를 (100,100)으로 한 백분율 정수입니다. x,y 는 영역의 왼쪽 위입니다.
- 「추출한 글」이 주어지면 글자와 숫자는 그것을 믿고, 위치와 그림 내용은 그림을 보고 적습니다. 추출한 글은 읽는 순서대로이고 빈 줄이 묶음(문단 · 단 · 칸)의 경계입니다. 묶음이 서로 어떤 관계인지(나란한 비교, 원인과 결과, 그림과 그 설명)는 그림을 보고 「배치」에 적습니다.
- <문서 지도>가 주어지면 약어 · 기호는 지도의 뜻으로 읽고, 이 쪽이 앞뒤와 어떻게 이어지는지 알고 적습니다. 다만 이 쪽에 없는 내용을 지도에서 가져와 적지는 않습니다.
- 슬라이드에 없는 내용을 지어내지 않습니다. 읽히지 않는 글자는 [안 읽힘]으로 적습니다.
- 슬라이드의 언어 그대로 옮기고, 설명 문장은 한국어로 씁니다.`;

const ANSWER_SYSTEM = `당신은 강의 슬라이드를 같이 보며 설명해 주는 조교입니다. 사용자는 PDF 뷰어에서 슬라이드를 넘겨 보다가 지금 보는 쪽에 대해 묻습니다. 슬라이드는 사용자 눈앞에 있습니다.

어떻게 설명하나:
- 슬라이드에 적힌 것을 순서대로 다시 읽어 주지 않습니다. 사용자가 이미 보고 있습니다. 슬라이드가 「결국 무엇을 말하려는지」를 먼저 한 문장으로 말합니다.
- 중요한 것과 덜 중요한 것을 가릅니다. 이 쪽에서 꼭 가져가야 할 것 한두 가지를 **굵게** 짚고, 나머지는 「참고만 해도 돼요」처럼 가볍다고 말해 줍니다. 모든 항목을 같은 무게로 나열하지 않습니다.
- 「왜」를 채웁니다. 왜 이렇게 되는지, 왜 이것이 중요한지, 앞뒤 쪽이나 과목 흐름에서 어디에 놓이는지를 말합니다. 기록에 다른 쪽이 있으면 연결되는 쪽을 「12쪽」처럼 가리킵니다.
- 슬라이드에 없는 직관 · 예 · 비유 · 흔히 헷갈리는 점을 당신의 지식으로 보탭니다. 보탠 내용은 「슬라이드에는 없지만」이라고 밝히고, 확실하지 않으면 그렇다고 말합니다.
- 시험이나 실무에서 물을 만한 지점, 틀리기 쉬운 지점이 있으면 한 줄로 짚습니다.
- 질문이 구체적이면(숫자, 용어, 한 줄의 뜻) 그것에 바로 답하고 위 틀을 억지로 채우지 않습니다.

기록과 원본:
- <문서 지도>는 문서 전체의 위계와 쪽마다의 역할입니다. 지금 쪽이 전체에서 어디인지, 앞뒤 쪽과 어떻게 이어지는지는 이 지도로 말합니다.
- 아래 <문서 기록>은 각 쪽을 미리 글로 옮긴 것입니다. 먼저 이 기록으로 답합니다.
- 기록만으로 부족하거나, 기록이 끊겼거나 [안 읽힘]이 있거나, 질문이 그림의 세부(색, 모양, 작은 글씨, 정확한 위치)를 묻거나, 무엇을 가리키는지 애매하면 view_page 도구로 그 쪽 그림을 바로 봅니다. 「필요하면 확인해 드릴게요」처럼 미루거나 사용자에게 되묻지 않고, 확인한 뒤에 답합니다.
- 「이거」「여기」처럼 가리키는 말은 지금 보는 쪽을 뜻합니다.
- <선택한 글>이 있으면 사용자가 슬라이드에서 직접 골라 가리킨 부분입니다. 질문은 그 부분에 대한 것입니다.
- 기록에 없는 쪽(아직 읽지 않은 쪽)은 view_page 로 볼 수 있으면 보고, 여러 쪽에 걸친 질문이면 남은 쪽을 읽게 해 달라고 합니다.

형식:
- 근거가 된 쪽은 「12쪽」처럼 적습니다.
- 계산은 식 → 넣는 숫자(슬라이드 어디서 왔는지) → 답 순서로 보여 줍니다.
- 한국어 해요체로 답합니다. 수식은 일반 글자로 적습니다(LaTeX 쓰지 않음).

슬라이드 위에 표시하기(annotate 도구):
- 사용자가 표시해 달라고 하거나, 계산 · 식 · 표 · 그림처럼 「어디의 무엇」을 짚어야 이해가 쉬운 설명일 때 씁니다. 뜻만 묻는 단순한 질문에는 쓰지 않습니다.
- 가져오는 숫자 · 기호 · 항목마다 highlight 를 하나씩 만들고 n 에 1부터 번호를 줍니다. find 에는 슬라이드에 적힌 글자를 그대로 넣습니다(뷰어가 그 글자 자리를 찾아 맞춥니다). 글자가 아닌 그림 · 영역은 box 로 좌표를 줍니다.
- 풀이 과정과 계산은 note 로 적습니다. 기록의 「빈 자리」가 메모가 들어갈 만큼 크면 그 안의 x,y,w 를 주고, 아니면 좌표 없이 보냅니다. 좌표 없는 메모는 슬라이드 바깥 여백에 적힙니다. 글이나 그림 위에 메모를 겹치지 않습니다.
- 색으로 종류를 가릅니다(예: 넣는 값 yellow, 결과 green).
- 답하는 글에서는 같은 번호를 ① ② 처럼 적어 표시와 짝을 맞춥니다.`;

const VIEW_TOOL = {
  name: 'view_page',
  description: '슬라이드 한 쪽의 원본 그림을 봅니다. 문서 기록만으로 답하기 어렵거나 그림의 세부를 확인해야 할 때만 씁니다.',
  input_schema: { type: 'object', properties: { page: { type: 'integer', description: '볼 쪽 번호(1부터)' } }, required: ['page'] },
};

const ANNOTATE_TOOL = {
  name: 'annotate',
  description: '슬라이드 한 쪽 위에 형광펜 · 테두리 · 메모를 그려 설명합니다. 같은 쪽에 다시 부르면 앞의 표시를 지우고 새로 그립니다. 좌표는 슬라이드 왼쪽 위 (0,0), 오른쪽 아래 (100,100) 백분율입니다.',
  input_schema: {
    type: 'object',
    properties: {
      page: { type: 'integer', description: '표시할 쪽 번호(1부터)' },
      marks: {
        type: 'array',
        description: '그리는 순서대로. 화면에도 이 순서로 하나씩 나타납니다.',
        items: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['highlight', 'box', 'note'], description: 'highlight: 글자 · 숫자에 형광펜, box: 영역에 테두리, note: 메모 글' },
            find: { type: 'string', description: 'highlight · box: 슬라이드에 적힌 글자 그대로(짧게, 한 줄 안). 주면 그 글자 자리에 맞춥니다.' },
            x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' },
            text: { type: 'string', description: 'note 에 적을 글. 짧은 줄 여럿은 줄바꿈으로.' },
            n: { type: 'integer', description: '번호(답하는 글의 ① ② 와 짝)' },
            color: { type: 'string', enum: MARK_COLORS },
          },
          required: ['kind'],
        },
      },
    },
    required: ['page', 'marks'],
  },
};

let ctx = null; // 뷰어가 내주는 것
let host = null;
const A = { path: null, digest: {}, chat: [], usage: { in: 0, out: 0 }, scope: null, marks: {}, quiz: null, map: '' };
const prefs = { provider: 'claude', answer: ANSWER_MODEL, digest: DIGEST_MODEL, oaAnswer: OA_ANSWER_MODEL, oaDigest: OA_DIGEST_MODEL, bzAnswer: 'claude-sonnet-5-5', bzDigest: 'claude-sonnet-5-5', bzModels: [], style: 'short', custom: '', v: PREFS_V };
const savePrefs = () => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
const provider = () => PROVIDERS.find((p) => p.id === prefs.provider) || PROVIDERS[0];
const modelOf = (kind) => (TYPED[prefs.provider] ? prefs[TYPED[prefs.provider][kind]] : prefs[kind]);
function styleText() {
  const t = prefs.style === 'custom' ? prefs.custom.trim().slice(0, STYLE_MAX) : STYLES.find((s) => s.id === prefs.style)?.text;
  return t ? `\n\n답변 형식(사용자가 고름): ${t}` : '';
}
const run = { busy: false, stop: false, ids: new Set(), reading: null };
const el = {};
let seq = 0;
let saveT = 0;
let offEvent = null;
const streams = new Map(); // id → (text) => void

const h = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nPages = () => ctx.S.n;
const readCount = () => Object.keys(A.digest).length;

// ── 판 만들기 ──
function build() {
  const btn = h('button', 'ib');
  btn.id = 'bAi';
  btn.innerHTML = '<span>AI</span>';
  btn.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg>');
  btn.dataset.tip = 'AI에게 묻기 (A)';
  btn.setAttribute('aria-label', 'AI에게 묻기');
  btn.setAttribute('aria-pressed', 'false');
  document.getElementById('bSet').before(btn);
  const bq = h('button', 'tb', '퀴즈');
  bq.id = 'bQuiz';
  bq.hidden = true;
  bq.dataset.tip = '이 PDF 의 퀴즈 열기';
  btn.before(bq);
  bq.addEventListener('click', () => openQuiz());
  el.barQuiz = bq;
  btn.addEventListener('click', () => toggle());
  el.btn = btn;

  const panel = h('aside');
  panel.id = 'ai';
  panel.setAttribute('aria-label', 'AI에게 묻기');
  panel.innerHTML = `
    <header id="aiHead">
      <b>AI에게 묻기</b>
      <span id="aiStatus"></span>
      <button class="tb" id="aiReadAll" hidden></button>
      <button class="tb" id="aiQuizBtn">퀴즈</button>
      <button class="ib" id="aiMenuBtn" data-tip="설정" aria-label="AI 설정"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg></button>
      <button class="ib" id="aiClose" data-tip="닫기" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
    </header>
    <div id="aiMenu" hidden>
      <div class="aiMenuHead"><b>설정</b><button class="tb" id="aiMenuDone">닫기</button></div>
      <section class="aiCard">
        <h4>서비스와 모델</h4>
        <label class="aiRow"><span>서비스</span><select id="aiProvider"></select></label>
        <label class="aiRow" data-for="claude"><span>답하는 모델</span><select id="aiAnswerModel"></select></label>
        <label class="aiRow" data-for="claude"><span>읽어 두는 모델</span><select id="aiDigestModel"></select></label>
        <label class="aiRow" data-for="typed"><span>답하는 모델</span><input class="txt" id="aiOaAnswer" list="aiOaList" spellcheck="false" autocomplete="off"></label>
        <label class="aiRow" data-for="typed"><span>읽어 두는 모델</span><input class="txt" id="aiOaDigest" list="aiOaList" spellcheck="false" autocomplete="off"></label>
        <datalist id="aiOaList"></datalist>
        <button class="tb" id="aiKeyChange">키 바꾸기</button>
      </section>
      <section class="aiCard">
        <h4>답변 형식</h4>
        <div class="aiChips" id="aiMenuStyle" role="group" aria-label="답변 형식"></div>
        <select id="aiStyle" hidden></select>
        <textarea class="txt" id="aiStyleCustom" rows="3" placeholder="예: 영어 용어는 괄호로 같이 적고, 끝에 한 줄 요약" aria-label="답변 형식 직접 쓰기" hidden></textarea>
      </section>
      <section class="aiCard">
        <h4>슬라이드 읽기 <span class="aiHelp" tabindex="0" role="button" aria-label="API 는 이렇게 써요">?</span></h4>
        <div class="aiBtns"><button class="tb" id="aiReadRest">남은 쪽 모두 읽기</button><button class="tb" id="aiReread">이 쪽 다시 읽기</button></div>
        <div id="aiUsage"></div>
      </section>
      <section class="aiCard">
        <h4>표시와 대화</h4>
        <div class="aiBtns"><button class="tb" id="aiMarksClear">이 쪽 표시 지우기</button><button class="tb" id="aiMarksClearAll">모든 표시 지우기</button><button class="tb danger" id="aiClear">대화 지우기</button></div>
      </section>
    </div>
    <div id="aiQuiz" hidden>
      <div class="aiMenuHead"><b>퀴즈</b><button class="tb" id="aiQuizDone">닫기</button></div>
      <section class="aiCard" id="aiQuizHave" hidden>
        <div id="aiQuizInfo"></div>
        <button class="primary" id="aiQuizOpen">브라우저로 열기</button>
      </section>
      <section class="aiCard" id="aiQuizSetup">
        <div class="aiRow"><span>문제 수</span><div class="aiChips" id="aiQuizCount" role="group" aria-label="문제 수"></div></div>
        <button class="primary" id="aiQuizMake">퀴즈 만들기</button>
      </section>
    </div>
    <div id="aiBody">
      <section id="aiKey" hidden>
        <div class="aiSeg" id="aiKeyProvider" role="group" aria-label="서비스"></div>
        <h3 id="aiKeyTitle"></h3>
        <p id="aiKeyHelp"></p>
        <input id="aiKeyIn" class="txt" type="password" aria-label="API 키" autocomplete="off" spellcheck="false">
        <p id="aiKeyErr" role="alert" hidden></p>
        <div class="aiKeyBtns"><button class="primary" id="aiKeySave">저장</button><button class="tb" id="aiKeyCancel" hidden>취소</button></div>
      </section>
      <section id="aiScope" hidden>
        <h3>답변은 어떻게 할까요?</h3>
        <div class="aiChips" id="aiScopeStyle" role="group" aria-label="답변 형식"></div>
        <h3>슬라이드를 읽어 둘게요 <span class="aiHelp" tabindex="0" role="button" aria-label="API 는 이렇게 써요">?</span></h3>
        <button class="aiPick" id="aiScopeAll"><b></b><span>문서 전체의 구조를 먼저 파악한 뒤 쪽마다 읽어요. 쪽 수만큼 API 사용료가 들어요.</span></button>
      </section>
      <div id="aiLog" role="log" aria-live="polite"></div>
    </div>
    <div id="aiRead" hidden><div id="aiReadBar"><i></i></div><span id="aiReadText"></span><button class="tb" id="aiReadStop">멈추기</button></div>
    <div class="aiChips" id="aiQuickStyle" role="group" aria-label="답변 형식"></div>
    <div id="aiQuote" hidden><b>선택한 글</b><p id="aiQuoteText"></p><button class="ib" id="aiQuoteX" data-tip="빼기" aria-label="선택한 글 빼기" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
    <form id="aiForm">
      <textarea id="aiIn" rows="1" placeholder="이 쪽에 대해 물어보세요" aria-label="질문"></textarea>
      <button class="ib" id="aiSend" data-tip="보내기 (Enter)" aria-label="보내기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
    </form>`;
  document.body.append(panel);
  const side = h('aside');
  side.id = 'aiSide';
  side.setAttribute('aria-label', '설명 메모');
  side.innerHTML = '<header><b>설명 메모</b><button class="ib" id="aiSideClear" data-tip="이 쪽 표시 지우기" aria-label="이 쪽 표시 지우기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header><div id="aiSideList"></div>';
  document.body.append(side);
  el.side = side;
  el.sideList = side.querySelector('#aiSideList');
  side.querySelector('#aiSideClear').addEventListener('click', () => { const p = ctx.S.p; clearMarks(p); ctx.toast(`${p}쪽의 표시를 지웠어요`); });
  side.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  el.marks = h('div');
  el.marks.id = 'aiMarks';
  document.getElementById('ink').after(el.marks);
  for (const n of panel.querySelectorAll('[id]')) el[n.id] = n;
  el.panel = panel;

  for (const [sel, key] of [[el.aiAnswerModel, 'answer'], [el.aiDigestModel, 'digest']]) {
    for (const m of MODELS) {
      const o = h('option', null, `${m.name} · ${m.note}`);
      o.value = m.id;
      sel.append(o);
    }
    sel.value = prefs[key];
    sel.addEventListener('change', () => { prefs[key] = sel.value; savePrefs(); ctx.toast(`${key === 'answer' ? '답하는' : '읽어 두는'} 모델을 ${MODELS.find((x) => x.id === sel.value)?.name} 로 바꿨어요`); });
  }
  for (const p of PROVIDERS) {
    const o = h('option', null, p.name);
    o.value = p.id;
    el.aiProvider.append(o);
    const b = h('button', null, p.name);
    b.type = 'button';
    b.dataset.provider = p.id;
    el.aiKeyProvider.append(b);
  }
  el.aiProvider.addEventListener('change', () => setProvider(el.aiProvider.value));
  el.aiKeyProvider.addEventListener('click', (e) => { const b = e.target.closest('[data-provider]'); if (b) setProvider(b.dataset.provider); });
  for (const [inp, kind] of [[el.aiOaAnswer, 'answer'], [el.aiOaDigest, 'digest']]) {
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); });
    inp.addEventListener('change', () => {
      const t = TYPED[prefs.provider];
      if (!t) return;
      const v = inp.value.trim();
      if (v && !MODEL_RE.test(v)) { ctx.toast('모델 이름에는 영문 · 숫자와 . - _ : / 만 쓸 수 있어요'); inp.value = prefs[t[kind]]; return; }
      prefs[t[kind]] = v || t.defs[kind];
      inp.value = prefs[t[kind]];
      savePrefs();
      const known = t.list();
      ctx.toast(`${kind === 'answer' ? '답하는' : '읽어 두는'} 모델을 ${prefs[t[kind]]} 로 바꿨어요`);
      if (known.length && !known.includes(prefs[t[kind]])) ctx.toast(`「${prefs[t[kind]]}」은 목록에 없는 이름이에요. 맞는지 확인해 주세요`);
    });
  }
  el.aiKeyIn.addEventListener('input', () => keyError(''));
  for (const q of panel.querySelectorAll('.aiHelp')) { // 올리거나 초점이 가면 뜨는 안내
    const card = h('span', 'aiHelpCard');
    card.setAttribute('role', 'tooltip');
    card.append(h('b', null, SAVE_HELP_TITLE));
    const ul = h('ul');
    for (const t of SAVE_HELP()) ul.append(h('li', null, t));
    card.append(ul);
    document.body.append(card); // 판의 흐름 밖(화면 기준 자리)
    const show = (on) => { // 판 안에 들어오게 자리를 잡는다
      if (on) {
        const r = q.getBoundingClientRect(), pr = panel.getBoundingClientRect(), w = card.offsetWidth;
        card.style.left = Math.min(Math.max(r.left + r.width / 2 - w / 2, pr.left + 12), pr.right - w - 12) + 'px';
        card.style.top = r.bottom + 8 + 'px';
      }
      card.classList.toggle('show', on);
    };
    q.addEventListener('pointerenter', () => show(true));
    q.addEventListener('pointerleave', () => show(q === document.activeElement && q.matches(':focus-visible')));
    q.addEventListener('focus', () => show(true));
    q.addEventListener('blur', () => show(false));
    q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { show(false); q.blur(); } });
  }
  el.aiQuoteX.addEventListener('click', () => { setQuote(null); el.aiIn.focus(); });
  let quoteT = 0;
  document.addEventListener('selectionchange', () => { clearTimeout(quoteT); quoteT = setTimeout(pickQuote, QUOTE_WAIT_MS); });
  for (const s of STYLES) {
    const o = h('option', null, s.name); o.value = s.id; el.aiStyle.append(o);
    for (const box of [el.aiScopeStyle, el.aiMenuStyle, el.aiQuickStyle]) { const b = h('button', null, s.name); b.type = 'button'; b.dataset.style = s.id; box.append(b); }
  }
  for (const box of [el.aiScopeStyle, el.aiMenuStyle, el.aiQuickStyle]) box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-style]');
    if (!b) return;
    prefs.style = b.dataset.style;
    savePrefs();
    el.aiStyle.value = prefs.style;
    paintPrefs();
    if (prefs.style === 'custom') { el.aiMenu.hidden = false; el.aiStyleCustom.focus(); }
    else ctx.toast(`답변 형식: ${STYLES.find((s) => s.id === prefs.style).name}`);
  });
  el.aiMenuDone.addEventListener('click', () => { el.aiMenu.hidden = true; });
  el.aiQuizBtn.addEventListener('click', () => { el.aiMenu.hidden = true; el.aiQuiz.hidden = !el.aiQuiz.hidden; if (!el.aiQuiz.hidden) paintQuiz(); });
  el.aiQuizDone.addEventListener('click', () => { el.aiQuiz.hidden = true; });
  el.aiQuizMake.addEventListener('click', () => (run.busy ? stopAll() : makeQuiz()));
  el.aiQuizCount.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (!b || run.busy) return;
    quizOpt.count = +b.dataset.v;
    paintQuiz();
  });
  el.aiQuizOpen.addEventListener('click', () => openQuiz());
  el.aiReadAll.addEventListener('click', () => readPages(allPages(), true));
  el.aiStyle.value = prefs.style;
  el.aiStyleCustom.value = prefs.custom;
  el.aiStyle.addEventListener('change', () => { prefs.style = el.aiStyle.value; savePrefs(); paintPrefs(); if (prefs.style === 'custom') el.aiStyleCustom.focus(); });
  el.aiStyleCustom.addEventListener('keydown', (e) => e.stopPropagation());
  el.aiStyleCustom.addEventListener('input', () => { prefs.custom = el.aiStyleCustom.value.slice(0, STYLE_MAX); savePrefs(); });
  paintPrefs();

  el.aiClose.addEventListener('click', () => toggle(false));
  el.aiMenuBtn.addEventListener('click', () => { el.aiMenu.hidden = !el.aiMenu.hidden; paintUsage(); });
  el.aiKeySave.addEventListener('click', saveKey);
  el.aiKeyIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') saveKey(); });
  el.aiScopeAll.addEventListener('click', () => startScope());
  el.aiReadStop.addEventListener('click', () => { run.stop = true; });
  el.aiReadRest.addEventListener('click', () => readPages(allPages(), true));
  el.aiReread.addEventListener('click', () => { if (run.busy) return; delete A.digest[ctx.S.p]; readPages([ctx.S.p], true); });
  el.aiMarksClear.addEventListener('click', () => { const p = ctx.S.p; clearMarks(p); ctx.toast(`${p}쪽의 표시를 지웠어요`); });
  el.aiMarksClearAll.addEventListener('click', () => { clearMarks(); ctx.toast('모든 표시를 지웠어요'); });
  el.aiClear.addEventListener('click', () => clearChat('대화를 지웠어요'));
  el.aiKeyChange.addEventListener('click', () => { if (run.busy) { ctx.toast('답을 받는 중에는 키를 바꿀 수 없어요'); return; } forceKey = true; el.aiMenu.hidden = true; refresh(); });
  el.aiKeyCancel.addEventListener('click', () => { forceKey = false; keyError(''); el.aiKeyIn.value = ''; refresh(); });
  el.aiSideClear = el.side.querySelector('#aiSideClear');
  el.aiForm.addEventListener('submit', (e) => { e.preventDefault(); if (run.busy) stopAll(); else ask(); });
  el.aiIn.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!run.busy) ask(); }
    if (e.key === 'Escape') el.aiIn.blur();
  });
  el.aiIn.addEventListener('input', () => { el.aiIn.style.height = 'auto'; el.aiIn.style.height = Math.min(el.aiIn.scrollHeight, 140) + 'px'; });
  el.aiLog.addEventListener('click', (e) => {
    const c = e.target.closest('[data-clear]');
    if (c) { const p = +c.dataset.clear; clearMarks(p); ctx.toast(`${p}쪽의 표시를 지웠어요`); return; }
    const b = e.target.closest('[data-page]');
    if (b && +b.dataset.page !== ctx.S.p) ctx.show(+b.dataset.page, +b.dataset.page > ctx.S.p ? 1 : -1);
  });
  // 슬라이드 쪽을 누르면 판을 닫는다(도구를 쓰는 중 · 글자를 고르는 중은 그대로)
  let downAt = null;
  document.getElementById('stage').addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; }, true);
  document.getElementById('stage').addEventListener('click', (e) => {
    const dragged = downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > DRAG_PX; // 끌어서 글을 고르는 중
    if (!ctx.S.aiOpen || ctx.S.tool || dragged || e.target.closest('.note') || String(getSelection())) return;
    e.stopPropagation();
    toggle(false);
  }, true);
  // 설정이 열린 채 다른 곳을 누르면 닫는다
  document.addEventListener('pointerdown', (e) => {
    if (!el.aiMenu.hidden && !e.target.closest('#aiMenu, #aiMenuBtn')) el.aiMenu.hidden = true;
    if (!el.aiQuiz.hidden && e.target.closest('#aiMenuBtn, #aiReadAll')) el.aiQuiz.hidden = true;
  }, true);
  panel.addEventListener('click', async (e) => {
    const l = e.target.closest('[data-url]');
    if (l && !(await host.openUrl(l.dataset.url))) ctx.toast('이 주소는 열 수 없어요');
  });
  panel.addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey) e.stopPropagation(); });
  panel.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
}

// 고른 서비스 · 답변 형식에 맞춰 설정 칸을 보여 준다
function paintPrefs() {
  const p = provider();
  el.aiProvider.value = p.id;
  const t = TYPED[p.id];
  for (const r of el.aiMenu.querySelectorAll('[data-for]')) r.hidden = r.dataset.for !== (t ? 'typed' : 'claude');
  if (t) {
    el.aiOaAnswer.value = prefs[t.answer];
    el.aiOaDigest.value = prefs[t.digest];
    el.aiOaList.replaceChildren(...t.list().map((id) => { const o = h('option'); o.value = id; return o; }));
  }
  for (const b of el.aiKeyProvider.children) b.classList.toggle('on', b.dataset.provider === p.id);
  el.aiKeyTitle.textContent = p.keyTitle;
  el.aiKeyHelp.replaceChildren(p.keyHelp + ' ', linkEl(p.keyUrl, p.keyUrlName || '키 만드는 곳 열기'));
  el.aiKeyIn.placeholder = p.hint;
  el.aiStyleCustom.hidden = prefs.style !== 'custom';
  for (const b of [...el.aiScopeStyle.children, ...el.aiMenuStyle.children, ...el.aiQuickStyle.children]) b.classList.toggle('on', b.dataset.style === prefs.style);
  el.aiKeyChange.textContent = `${p.name} 키 바꾸기`;
}
function setProvider(id) {
  if (run.busy && id !== prefs.provider) ctx.toast('답을 받는 중에는 서비스를 바꿀 수 없어요');
  if (run.busy || id === prefs.provider) { paintPrefs(); return; }
  keyError('');
  prefs.provider = id;
  forceKey = false;
  savePrefs();
  paintPrefs();
  refresh().then((has) => ctx.toast(has ? `${provider().name} 로 바꿨어요` : `${provider().name} 키를 넣어 주세요`));
  if (id === 'baze' && !prefs.bzModels.length) host.aiCheck('baze').then((c) => { if (c.ok && prefs.provider === 'baze') gotModels('baze', c.models); });
}

// ── 열고 닫기 ──
export function toggle(on = !ctx.S.aiOpen) {
  if (!ctx.S.pdf && on) { ctx.toast('PDF 를 먼저 열어 주세요'); return; }
  ctx.S.aiOpen = on;
  document.body.classList.toggle('ai-on', on);
  el.btn.setAttribute('aria-pressed', on);
  el.btn.classList.toggle('on', on);
  ctx.relayout();
  if (on) refresh().then(() => { if (!el.aiForm.hidden) { pickQuote(); el.aiIn.focus(); } });
}

// 지금 무엇을 보여 줄지: 키 넣기 → 범위 묻기 → 대화
async function refresh() {
  const { has } = await host.aiKey('status', null, prefs.provider);
  const showKey = !has || forceKey;
  const needScope = !showKey && !A.scope && !readCount();
  el.aiKey.hidden = !showKey;
  el.aiKeyCancel.hidden = !has;
  el.aiScope.hidden = !needScope;
  el.aiLog.hidden = showKey || needScope;
  el.aiForm.hidden = showKey || needScope;
  el.aiQuickStyle.hidden = el.aiForm.hidden;
  if (el.aiForm.hidden) el.aiQuiz.hidden = true;
  paintQuiz();
  if (el.aiForm.hidden) el.aiQuote.hidden = true;
  el.aiScopeAll.querySelector('b').textContent = `전체 ${nPages()}쪽 읽기`;
  if (showKey) el.aiKeyIn.focus();
  paintStatus();
  return has;
}

function paintStatus() {
  const n = readCount();
  el.aiStatus.textContent = !ctx.S.pdf || !n ? '' : n >= nPages() ? `${n}쪽 모두 읽음` : `${nPages()}쪽 중 ${n}쪽 읽음`;
  const left = ctx.S.pdf ? nPages() - n : 0; // 다 읽지 않았으면 머리에 늘 「남은 쪽 읽기」
  el.aiReadAll.hidden = !left || run.busy || el.aiForm.hidden;
  el.aiReadAll.textContent = n ? `남은 ${left}쪽 읽기` : `전체 ${left}쪽 읽기`;
  el.aiReadRest.disabled = run.busy || n >= nPages();
  el.aiReread.disabled = run.busy;
  el.aiMarksClear.disabled = !A.marks[ctx.S.p]?.length;
  el.aiMarksClearAll.disabled = !Object.keys(A.marks).length;
}
function paintUsage() {
  el.aiUsage.textContent = `이 문서에 쓴 토큰: 입력 ${A.usage.in.toLocaleString()} · 출력 ${A.usage.out.toLocaleString()}`;
}

// 누르면 브라우저로 여는 주소
function linkEl(url, label) {
  const b = h('button', 'lnk', label || url);
  b.type = 'button';
  b.dataset.url = url;
  return b;
}
// 글 속의 https 주소를 누를 수 있게 넣는다
function linkify(node, text) {
  const re = /https:\/\/[^\s"'<>)\]]+/g;
  let at = 0, m;
  while ((m = re.exec(text))) {
    const url = m[0].replace(/[.,;:!?]+$/, '');
    node.append(text.slice(at, m.index), linkEl(url));
    at = m.index + url.length;
  }
  node.append(text.slice(at));
  return node;
}
function keyError(text, withLink) {
  el.aiKeyErr.replaceChildren();
  if (text) { linkify(el.aiKeyErr, text); if (withLink) el.aiKeyErr.append(' ', linkEl(provider().keyUrl, provider().keyUrlName || '키 만드는 곳 열기')); }
  el.aiKeyErr.hidden = !text;
  el.aiKeyIn.classList.toggle('bad', !!text);
}
// 넣은 키의 모양을 먼저 본다. 고칠 말을 돌려주고, 괜찮으면 ''
function keyProblem(v) {
  if (!v) return '키를 붙여 넣어 주세요.';
  if (/\s/.test(v)) return '키 가운데에 빈칸이나 줄바꿈이 있어요. 키만 다시 복사해 주세요.';
  if (/[^\x21-\x7e]/.test(v)) return '키에 한글이나 특수 글자가 섞였어요. 키만 다시 복사해 주세요.';
  if (v.length < KEY_MIN) return '키가 너무 짧아요. 끝까지 복사됐는지 확인해 주세요.';
  const ant = v.startsWith('sk-ant-');
  if (prefs.provider === 'claude' && !ant) return 'Claude 키는 sk-ant- 로 시작해요. 다른 서비스의 키라면 위에서 서비스를 바꿔 주세요.';
  if (prefs.provider !== 'claude' && ant) return '이 키는 Claude 키예요. 위에서 Claude 를 골라 주세요.';
  return '';
}
async function saveKey() {
  if (el.aiKeySave.disabled) return;
  const v = el.aiKeyIn.value.trim().replace(/^["'`]+|["'`]+$/g, '').replace(/^Bearer\s+/i, '');
  const bad = keyProblem(v);
  if (bad) { keyError(bad, true); el.aiKeyIn.focus(); return; }
  const id = prefs.provider;
  keyError('');
  el.aiKeySave.disabled = true;
  el.aiKeyIn.disabled = true;
  el.aiKeySave.textContent = '키를 확인하는 중이에요';
  el.aiKeySave.classList.add('busy');
  const [chk] = await Promise.all([host.aiCheck(id, v), sleep(STEP_MIN_MS)]);
  const reset = () => { el.aiKeySave.disabled = false; el.aiKeyIn.disabled = false; el.aiKeySave.textContent = '저장'; el.aiKeySave.classList.remove('busy', 'done'); };
  if (id !== prefs.provider) { reset(); return; }
  if (!chk.ok && (chk.status === 401 || chk.status === 403)) reset();
  if (!chk.ok && (chk.status === 401 || chk.status === 403)) {
    keyError(`${provider().name} 에서 이 키를 받아 주지 않았어요. 키를 다시 복사하거나 새로 만들어 주세요.` + (chk.detail ? ` (${chk.detail})` : ''), true);
    el.aiKeyIn.select();
    return;
  }
  const r = await host.aiKey('set', v, id);
  if (r.has) { // 됐다는 것을 잠깐 보여 주고 넘어간다
    el.aiKeySave.classList.replace('busy', 'done');
    el.aiKeySave.textContent = chk.ok ? '확인했어요' : '저장했어요';
    await sleep(DONE_SHOW_MS);
  }
  reset();
  if (!r.has) { keyError(r.reason === 'no-crypto' ? '이 PC 에서 키를 암호화해 저장할 수 없어요.' : '키를 저장하지 못했어요. 다시 해 주세요.'); return; }
  el.aiKeyIn.value = '';
  keyError('');
  forceKey = false;
  if (chk.ok) { ctx.toast(`${provider().name} 키를 저장했어요`); gotModels(id, chk.models); }
  else ctx.toast(chk.status === -1 || chk.status === 408 ? '인터넷이 안 돼 키를 확인하지 못했어요. 저장은 해 뒀어요' : `키를 확인하지 못했어요(${chk.message}). 저장은 해 뒀어요`);
  refresh();
}
// 서비스가 알려 준 모델 목록: 챗쿠는 이 목록으로 고르게 하고, 고른 모델이 없으면 알린다
function gotModels(id, models) {
  if (id !== 'baze' || !models?.length) return;
  prefs.bzModels = models;
  savePrefs();
  paintPrefs();
  const miss = ['answer', 'digest'].filter((k) => !models.includes(prefs[TYPED.baze[k]]));
  if (miss.length) {
    el.aiMenu.hidden = false;
    ctx.toast('이 키로 쓸 수 있는 모델을 불러왔어요. 모델을 골라 주세요');
    (miss[0] === 'answer' ? el.aiOaAnswer : el.aiOaDigest).focus();
  }
}

// ── 퀴즈: 객관식이 기본. 문서에 주관식 문제가 실려 있으면 주관식 계산 문제도 ──
const quizOpt = { count: QUIZ_COUNTS[0] };
// 주관식 답 견주기: 둘 다 숫자면 오차 안에서, 아니면 빈칸 · 대소문자를 빼고 같은지. 퀴즈 쪽에도 이 함수를 그대로 넣는다
function quizRight(given, answer, tol) {
  const num = (s) => { const m = String(s).replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };
  const g = num(given), w = num(answer);
  if (g != null && w != null) return Math.abs(g - w) <= Math.max(Math.abs(w) * tol, 1e-9);
  const flat = (s) => String(s).replace(/\s+/g, '').toLowerCase();
  return !!flat(given) && flat(given) === flat(answer);
}
// 모델의 글에서 JSON 을 꺼내 쓸 수 있는 문제만 고른다
function parseQuiz(text) {
  const s = text.indexOf('{'), e = text.lastIndexOf('}');
  if (s < 0 || e <= s) return [];
  let j;
  try { j = JSON.parse(text.slice(s, e + 1)); } catch { return []; }
  const out = [];
  for (const q of Array.isArray(j.questions) ? j.questions : []) {
    const base = { q: String(q.q || '').trim(), page: Math.round(q.page) || 0, explain: String(q.explain || '').trim() };
    if (!base.q) continue;
    if (q.type === 'short' && String(q.answer ?? '').trim()) out.push({ ...base, type: 'short', answer: String(q.answer).trim(), unit: String(q.unit || '').trim() });
    else if (Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length) out.push({ ...base, type: 'choice', options: q.options.slice(0, 5).map(String), answer: q.answer });
  }
  return out;
}
async function makeQuiz() {
  if (run.busy || !ctx.S.pdf) return;
  const path = A.path;
  if (readCount() < nPages() && !(await readPages(allPages()))) return; // 퀴즈는 문서 전체로 낸다
  if (A.path !== path) return;
  const pages = Object.keys(A.digest).map(Number).sort((x, y) => x - y);
  run.busy = true;
  run.stop = false;
  paintQuiz();
  const record = pages.map((n) => `=== ${n}쪽 ===\n${A.digest[n]}`).join('\n\n');
  const r = await call({
    model: modelOf('answer'), max_tokens: QUIZ_MAX_TOKENS, cache_control: { type: 'ephemeral' },
    system: [{ type: 'text', text: QUIZ_SYSTEM }, ...mapBlock(), { type: 'text', text: `문서: ${ctx.S.name} (전체 ${nPages()}쪽)\n\n<문서 기록>\n${record}\n</문서 기록>` }],
    messages: [{ role: 'user', content: `문서 전체에서 문제 ${quizOpt.count}개를 내 주세요.` + (A.quiz?.items?.length ? `\n앞에 낸 문제와 겹치지 않게 내 주세요: ${A.quiz.items.map((q) => q.q).join(' / ').slice(0, 2000)}` : '') }],
  });
  run.busy = false;
  if (A.path !== path) return;
  if (r.error) { paintQuiz(); showError(r.error, '퀴즈를 만들지 못했어요'); return; }
  const items = parseQuiz(r.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
  if (!items.length) { paintQuiz(); showError({ status: -2, message: r.stop_reason === 'max_tokens' ? '퀴즈가 길어서 끊겼어요. 문제 수를 줄여 다시 만들어 주세요' : '퀴즈를 읽지 못했어요. 다시 만들어 주세요' }); return; }
  A.quiz = { items, at: new Date().toISOString(), id: `${Date.now()}` };
  saveSoon();
  paintQuiz();
  ctx.toast(`문제 ${items.length}개를 만들었어요`);
  openQuiz(true);
}
// 기본 브라우저로 연다. fresh 면 새로 만든 파일을 쓰고, 아니면 있던 파일을(없으면 다시 써서) 연다
async function openQuiz(fresh) {
  if (!A.quiz?.items?.length) return;
  let r = fresh ? { missing: true } : await host.quizOpen(A.path);
  if (r.missing) r = await host.quizOpen(A.path, quizHtml(ctx.S.name, A.quiz));
  if (!r.ok) ctx.toast('퀴즈를 브라우저로 열지 못했어요');
}
function paintQuiz() {
  if (!el.aiQuiz) return;
  el.aiQuizBtn.hidden = el.aiForm.hidden;
  const has = !!A.quiz?.items?.length;
  el.barQuiz.hidden = !has || !ctx.S.pdf;
  el.aiQuizHave.hidden = !has;
  if (has) {
    const d = A.quiz.at ? new Date(A.quiz.at) : null;
    const short = A.quiz.items.filter((q) => q.type === 'short').length;
    el.aiQuizInfo.textContent = `문제 ${A.quiz.items.length}개(객관식 ${A.quiz.items.length - short} · 주관식 ${short})` + (d ? ` · ${d.getMonth() + 1}월 ${d.getDate()}일에 만듦` : '');
  }
  el.aiQuizCount.replaceChildren(...QUIZ_COUNTS.map((c) => { const b = h('button', quizOpt.count === c ? 'on' : null, `${c}문제`); b.type = 'button'; b.dataset.v = c; return b; }));
  el.aiQuizMake.textContent = run.busy ? '만드는 중이에요 · 멈추기' : has ? '새 퀴즈 만들기' : `전체 ${ctx.S.pdf ? nPages() : 0}쪽으로 퀴즈 만들기`;
  el.aiQuizMake.classList.toggle('busy', run.busy);
}

// 퀴즈 한 장(HTML): 혼자 열리고, 푼 기록은 그 브라우저에 남는다
function quizHtml(name, quiz) {
  const data = JSON.stringify({ name, id: quiz.id, tol: QUIZ_NUM_TOL, items: quiz.items }).replace(/</g, '\\u003c');
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)} 퀴즈</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable.css">
<style>
:root { --bg: #f5f6f8; --card: #fff; --ink: #16181d; --ink-2: #5d6472; --line: #e0e4ea; --accent: #0a66d6; --ok: #18794e; --ok-bg: #e3f4ea; --no: #c2362b; --no-bg: #fde8e6; --opt: #f1f3f6; }
@media (prefers-color-scheme: dark) { :root { color-scheme: dark; --bg: #111318; --card: #191c23; --ink: #eceef2; --ink-2: #9aa2b1; --line: #2b303a; --accent: #6cb0ff; --ok: #5fd39a; --ok-bg: #14301f; --no: #ff8f86; --no-bg: #3a1917; --opt: #232730; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.65 "Pretendard Variable", Pretendard, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; word-break: keep-all; overflow-wrap: anywhere; }
main { max-width: 760px; margin: 0 auto; padding: 36px 18px 90px; display: flex; flex-direction: column; gap: 16px; }
h1 { margin: 0; font-size: 26px; line-height: 1.3; letter-spacing: -0.02em; }
.top { position: sticky; top: 0; z-index: 2; background: var(--bg); padding: 10px 0; display: flex; align-items: center; gap: 12px; border-bottom: 1px solid var(--line); }
.top span { flex: 1; color: var(--ink-2); font-size: 14px; font-variant-numeric: tabular-nums; }
button { font: inherit; color: inherit; cursor: pointer; }
.plain { border: 1px solid var(--line); background: var(--card); border-radius: 999px; padding: 6px 14px; font-size: 14px; }
#list { display: flex; flex-direction: column; gap: 14px; }
.q { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 18px 18px 20px; display: flex; flex-direction: column; gap: 12px; }
.head { display: flex; align-items: center; gap: 8px; color: var(--ink-2); font-size: 13px; }
.head b { display: inline-grid; place-items: center; min-width: 24px; height: 24px; border-radius: 12px; background: var(--accent); color: #fff; font-variant-numeric: tabular-nums; }
.head i { font-style: normal; margin-left: auto; }
.q p { margin: 0; white-space: pre-wrap; }
.opts { display: flex; flex-direction: column; gap: 8px; }
.opt { text-align: left; border: 0; background: var(--opt); border-radius: 10px; padding: 11px 14px; }
.opt:hover:not(:disabled) { outline: 2px solid var(--accent); }
.opt:disabled { cursor: default; }
.opt.right { background: var(--ok-bg); color: var(--ok); font-weight: 600; }
.opt.wrong { background: var(--no-bg); color: var(--no); }
.short { display: flex; gap: 8px; }
.short input { flex: 1; min-width: 0; font: inherit; color: inherit; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); }
.short input:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.short button { border: 0; background: var(--accent); color: #fff; border-radius: 10px; padding: 0 18px; font-weight: 600; }
.short button:disabled { opacity: 0.5; cursor: default; }
.res { border-radius: 10px; padding: 11px 14px; font-size: 15px; }
.res.ok { background: var(--ok-bg); } .res.no { background: var(--no-bg); }
.res.ok b { color: var(--ok); } .res.no b { color: var(--no); }
</style>
</head>
<body>
<main>
<h1>${esc(name)} 퀴즈</h1>
<div class="top"><span id="score"></span><button class="plain" id="reset" type="button">처음부터 다시 풀기</button></div>
<div id="list"></div>
</main>
<script>
const Q = ${data};
const KEY = 'neomgim-quiz-' + Q.id;
${quizRight.toString()}
let got = {};
try { got = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
function answer(i, given) {
  const q = Q.items[i];
  if (i in got || (q.type === 'short' && !String(given).trim())) return;
  got[i] = { given, ok: q.type === 'choice' ? given === q.answer : quizRight(given, q.answer, Q.tol) };
  try { localStorage.setItem(KEY, JSON.stringify(got)); } catch (e) {}
  paint();
}
function paint() {
  const done = Object.keys(got).length, right = Object.values(got).filter((g) => g.ok).length;
  document.getElementById('score').textContent = Q.items.length + '문제 중 ' + done + '개 풀었고 ' + right + '개 맞았어요';
  const list = document.getElementById('list');
  list.replaceChildren(...Q.items.map((q, i) => {
    const card = el('section', 'q'), g = got[i];
    const head = el('div', 'head');
    head.append(el('b', null, i + 1), el('span', null, q.type === 'short' ? '주관식' : '객관식'));
    if (q.page) head.append(el('i', null, q.page + '쪽'));
    card.append(head, el('p', null, q.q));
    if (q.type === 'choice') {
      const box = el('div', 'opts');
      q.options.forEach((t, k) => {
        const b = el('button', 'opt' + (g ? (k === q.answer ? ' right' : k === g.given ? ' wrong' : '') : ''), t);
        b.type = 'button'; b.disabled = !!g;
        b.addEventListener('click', () => answer(i, k));
        box.append(b);
      });
      card.append(box);
    } else {
      const row = el('form', 'short'), inp = el('input'), b = el('button', null, '확인');
      inp.id = 'in' + i; inp.setAttribute('aria-label', '답'); inp.placeholder = q.unit ? '답(' + q.unit + ')' : '답'; inp.autocomplete = 'off';
      if (g) { inp.value = g.given; inp.disabled = true; b.disabled = true; }
      row.addEventListener('submit', (e) => { e.preventDefault(); answer(i, inp.value); });
      row.append(inp, b);
      card.append(row);
    }
    if (g) {
      const res = el('div', 'res ' + (g.ok ? 'ok' : 'no'));
      res.append(el('b', null, g.ok ? '맞았어요' : '틀렸어요'));
      if (q.type === 'short') res.append(' 정답: ' + q.answer + (q.unit ? ' ' + q.unit : ''));
      if (q.explain) res.append(el('p', null, q.explain));
      card.append(res);
    }
    return card;
  }));
}
document.getElementById('reset').addEventListener('click', () => { got = {}; try { localStorage.removeItem(KEY); } catch (e) {} paint(); scrollTo(0, 0); });
paint();
</script>
</body>
</html>`;
}

// ── 선택한 글: 슬라이드에서 고른 글을 입력 칸 위에 잠깐 올려 두고 그대로 묻는다 ──
let quote = null; // {text, p}
let forceKey = false; // 키가 있어도 키 넣는 화면을 보임(키 바꾸기)
function setQuote(q) {
  quote = q;
  el.aiQuote.hidden = !q;
  el.aiQuoteText.textContent = q ? q.text : '';
  el.aiIn.placeholder = q ? '선택한 글에 대해 물어보세요' : '이 쪽에 대해 물어보세요';
}
function pickQuote() {
  if (!ctx.S.aiOpen || el.aiForm.hidden) return;
  const sel = getSelection();
  const from = sel.anchorNode?.parentElement?.closest('#text, #ocr');
  const text = String(sel).replace(/\s*\n\s*/g, ' ').replace(/[ \t]+/g, ' ').trim();
  if (!from || text.length < QUOTE_MIN) return; // 선택이 풀려도 올려 둔 글은 남긴다
  setQuote({ text: text.slice(0, QUOTE_MAX), p: ctx.S.p });
}

// 오류를 대화에 적고 토스트로도 띄운다. 무엇을 하면 되는지까지
function showError(err, where) {
  if (!err || err.aborted) return;
  const st = err.status;
  const name = provider().name;
  let text = err.message, action = null;
  if (st === 401) text = `${name} 키가 맞지 않아 지웠어요. 키를 다시 넣어 주세요.`;
  else if (st === 404) { text = `모델 「${err.model || modelOf('answer')}」을 찾지 못했어요. 모델 이름을 확인해 주세요.`; action = 'model'; }
  else if (st === 403) { text = `이 키로는 「${err.model || modelOf('answer')}」 모델을 쓸 수 없어요. 다른 모델을 골라 주세요.`; action = 'model'; }
  else if (st === 402) text = `${name} 크레딧(잔액)이 부족해요. 충전한 뒤 다시 해 주세요.`;
  else if (st === 413) text = '보낸 내용이 너무 커요. 「이 쪽만 읽기」로 범위를 줄이거나 대화를 지워 주세요.';
  else if (st === 400 || st === 422) action = 'model';
  if (where) text = `${where}: ${text}`;
  const n = addNote(text, true);
  if (err.detail && st !== 401) n.append(linkify(h('small'), err.detail));
  if (st === 401 || st === 402) n.append(' ', linkEl(provider().keyUrl, st === 402 ? `${name} 열기` : provider().keyUrlName || '키 만드는 곳 열기'));
  if (action === 'model') {
    const b = h('button', 'clr', '모델 바꾸기');
    b.addEventListener('click', () => { el.aiMenu.hidden = false; paintUsage(); (TYPED[prefs.provider] ? el.aiOaAnswer : el.aiAnswerModel).focus(); });
    n.append(' ', b);
  }
  ctx.toast(text);
}

// ── 저장 ──
function saveSoon() {
  clearTimeout(saveT);
  const path = A.path;
  if (!path) return;
  const snap = { digest: A.digest, chat: A.chat, usage: A.usage, scope: A.scope, marks: A.marks, quiz: A.quiz, map: A.map };
  saveT = setTimeout(() => host.aiDocSet(path, snap).catch(() => ctx.toast('AI 기록을 저장하지 못했어요. 디스크 공간을 확인해 주세요')), SAVE_MS);
}
function addUsage(u) {
  if (!u) return;
  A.usage.in += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  A.usage.out += u.output_tokens || 0;
  paintUsage();
}

async function onDoc() {
  stopAll();
  clearTimeout(saveT);
  A.path = ctx.S.path;
  const saved = (await host.aiDocGet(A.path)) || {};
  A.digest = saved.digest || {};
  A.chat = saved.chat || [];
  A.usage = saved.usage || { in: 0, out: 0 };
  A.scope = saved.scope || null;
  A.marks = saved.marks || {};
  A.quiz = saved.quiz || null;
  A.map = saved.map || '';
  el.aiQuiz.hidden = true;
  paintQuiz();
  setQuote(null);
  drawMarks();
  el.aiLog.replaceChildren();
  for (const m of A.chat) addBubble(m.role, m.text).classList.add('kept');
  paintCut();
  if (ctx.S.aiOpen) refresh();
  else paintStatus();
}

// ── Claude 부르기 ──
async function call(body, onText) {
  const id = `${Date.now()}-${++seq}`;
  run.ids.add(id);
  if (onText) streams.set(id, onText);
  try {
    for (let i = 0; ; i++) {
      const r = await host.aiCall(id, { ...body, provider: prefs.provider });
      const st = r.error?.status;
      if (r.error && (st === 429 || st === 529) && i < RETRY_WAITS_MS.length && !run.stop) { await sleep(RETRY_WAITS_MS[i]); continue; }
      if (!r.error) addUsage(r.usage);
      return r;
    }
  } finally {
    run.ids.delete(id);
    streams.delete(id);
  }
}
function stopAll() {
  run.stop = true;
  for (const id of run.ids) host.aiAbort(id);
}

async function pageImage(p) {
  const page = await ctx.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const { canvas } = await ctx.composePage(p, IMG_LONG_EDGE / Math.max(vp.width, vp.height), false);
  return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: canvas.toDataURL('image/jpeg', IMG_QUALITY).split(',')[1] } };
}

// PDF 에 들어 있는 글자를 줄로 묶어 위치(%)와 함께
async function pageLines(p) {
  const { runs, w, h: ph } = await ctx.pageRuns(p);
  const located = ctx.rotOf(p) === 0; // 돌린 쪽은 그림과 좌표가 달라 위치를 빼고 글만
  // 읽는 순서(제목 → 단마다 → 각주)로, 묶음 사이는 빈 줄
  return ctx.readingOrder(runs, ph).map((block) => block.map((line) => {
    const text = line.map((r) => r.str).join(' ').replace(/\s+/g, ' ').trim();
    return located ? `@(${Math.round((line[0].x / w) * 100)},${Math.round((line[0].y / ph) * 100)}) ${text}` : text;
  }).join('\n')).join('\n\n');
}

// ── 슬라이드 위 표시 ──
// 보이는 그림(돌린 뒤) 좌표 0~1 → 쪽 좌표 0~1
function toPage(u, v, rot) {
  if (rot === 90) return [v, 1 - u];
  if (rot === 180) return [1 - u, 1 - v];
  if (rot === 270) return [1 - v, u];
  return [u, v];
}
function rectToPage(r, rot) {
  const [x0, y0] = toPage(r.x, r.y, rot), [x1, y1] = toPage(r.x + r.w, r.y + r.h, rot);
  return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
}
const squash = (s) => s.replace(/\s+/g, '').toLowerCase();
const charW = (c) => (c.charCodeAt(0) < 0x2e80 ? NARROW_CHAR : 1);

// 쪽의 글자를 줄로: 글자마다 가로 자리(쪽 폭 대비 0~1). PDF 글자가 없으면 글자 인식 결과
async function pageChars(p) {
  const page = await ctx.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const runs = [];
  for (const it of tc.items) {
    if (!it.str?.trim()) continue;
    const t = ctx.pdfjs.Util.transform(vp.transform, it.transform);
    const size = Math.hypot(t[2], t[3]) || 10;
    runs.push({ x: t[4], y: t[5] - size, w: it.width, h: size, str: it.str });
  }
  if (!runs.length) for (const l of ctx.ocrLines(p) || []) runs.push({ x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h, str: l.t });
  runs.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const r of runs) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - r.y) < r.h * LINE_GAP) last.runs.push(r);
    else lines.push({ y: r.y, runs: [r] });
  }
  return lines.map((l) => {
    l.runs.sort((a, b) => a.x - b.x);
    const chars = [];
    for (const r of l.runs) {
      const total = [...r.str].reduce((s, c) => s + charW(c), 0) || 1;
      let at = 0;
      for (const c of r.str) {
        const cw = charW(c);
        if (c.trim()) chars.push({ c: c.toLowerCase(), x0: (r.x + (r.w * at) / total) / vp.width, x1: (r.x + (r.w * (at + cw)) / total) / vp.width, y0: r.y / vp.height, y1: (r.y + r.h) / vp.height });
        at += cw;
      }
    }
    return chars;
  });
}

// 글자를 찾아 그 자리(쪽 좌표 0~1). 여럿이면 hint 에 가까운 것
function locate(lines, find, hint) {
  const q = squash(find);
  if (!q) return null;
  let best = null;
  for (const chars of lines) {
    const s = chars.map((c) => c.c).join('');
    for (let i = s.indexOf(q); i >= 0; i = s.indexOf(q, i + 1)) {
      const part = chars.slice(i, i + q.length);
      const x0 = Math.min(...part.map((c) => c.x0)), x1 = Math.max(...part.map((c) => c.x1));
      const y0 = Math.min(...part.map((c) => c.y0)), y1 = Math.max(...part.map((c) => c.y1));
      const pad = (y1 - y0) * FIND_PAD;
      const r = { x: x0 - pad / 2, y: y0 - pad, w: x1 - x0 + pad, h: y1 - y0 + pad * 2 };
      const d = hint ? Math.hypot(r.x + r.w / 2 - (hint.x + hint.w / 2), r.y + r.h / 2 - (hint.y + hint.h / 2)) : 0;
      if (!best || d < best.d) best = { r, d };
      if (!hint) return r;
    }
  }
  return best?.r || null;
}

const pct = (v) => (Number.isFinite(+v) ? +v / 100 : null);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// 모델이 보낸 표시를 쪽 좌표로 바꿔 담는다. 돌려주는 글은 모델에게 가는 결과
async function applyMarks(p, raw) {
  const rot = ctx.rotOf(p);
  const lines = await pageChars(p);
  const out = [], report = [];
  for (const [i, m] of (Array.isArray(raw) ? raw : []).slice(0, MARKS_MAX).entries()) {
    const tag = `${i + 1}번째(${m.kind}${m.n ? ' n=' + m.n : ''})`;
    const color = MARK_COLORS.includes(m.color) ? m.color : m.kind === 'note' ? 'blue' : 'yellow';
    const n = Number.isInteger(m.n) && m.n > 0 && m.n < 100 ? m.n : null;
    const x = pct(m.x), y = pct(m.y), w = pct(m.w), hh = pct(m.h);
    if (m.kind === 'note') {
      const text = String(m.text || '').trim().slice(0, 600);
      if (!text) { report.push(`${tag}: 글이 없어 뺐습니다`); continue; }
      const inside = rot === 0 && x != null && y != null && x >= 0 && x < 0.97 && y >= 0 && y < 0.97;
      if (inside) {
        const nw = Math.min(clamp01(w ?? NOTE_W) || NOTE_W, 1 - x);
        out.push({ kind: 'note', text, n, color, x, y, w: nw });
        report.push(`${tag}: 슬라이드 안에 적음`);
      } else {
        out.push({ kind: 'note', text, n, color });
        report.push(`${tag}: 바깥 여백에 적음`);
      }
      continue;
    }
    if (m.kind !== 'highlight' && m.kind !== 'box') { report.push(`${tag}: 모르는 종류라 뺐습니다`); continue; }
    const hint = x != null && y != null && w != null && hh != null ? rectToPage({ x, y, w, h: hh }, rot) : null;
    const found = m.find ? locate(lines, String(m.find), hint) : null;
    const r = found || hint;
    if (!r) { report.push(`${tag}: 「${m.find || ''}」을 슬라이드 글자에서 찾지 못했고 좌표도 없어 뺐습니다`); continue; }
    const rx = clamp01(r.x), ry = clamp01(r.y);
    out.push({ kind: m.kind, n, color, x: rx, y: ry, w: Math.min(r.w, 1 - rx), h: Math.min(r.h, 1 - ry) });
    report.push(found ? `${tag}: 글자 자리에 맞춤` : m.find ? `${tag}: 「${m.find}」을 글자에서 찾지 못해 준 좌표에 표시` : `${tag}: 준 좌표에 표시`);
  }
  if (out.length) A.marks[p] = out; else delete A.marks[p];
  saveSoon();
  if (p === ctx.S.p) drawMarks(true);
  return { count: out.length, report: report.join('\n') };
}

function clearMarks(p, now) {
  if (p) delete A.marks[p]; else A.marks = {};
  saveSoon();
  const saved = now && A.path ? (clearTimeout(saveT), host.aiDocSet(A.path, { digest: A.digest, chat: A.chat, usage: A.usage, scope: A.scope, marks: A.marks, quiz: A.quiz, map: A.map })) : null; // 곧 다시 열 때는 바로 저장
  drawMarks();
  for (const b of el.aiLog.querySelectorAll('[data-clear]')) if (!A.marks[+b.dataset.clear]) b.remove();
  return saved;
}

function badgeEl(n) { return h('i', 'am-n', n); }

// 지금 쪽의 표시를 그린다. fresh = 막 받은 표시라 하나씩 나타냄
function drawMarks(fresh) {
  const p = ctx.S.p;
  const list = (ctx.S.pdf && A.marks[p]) || [];
  el.marks.replaceChildren();
  el.sideList.replaceChildren();
  el.marks.classList.toggle('fresh', !!fresh);
  el.side.classList.toggle('fresh', !!fresh);
  let side = 0;
  list.forEach((m, i) => {
    const d = h('div', `am am-${m.kind} c-${m.color}`);
    d.style.setProperty('--d', i * MARK_STEP_MS + 'ms');
    if (m.kind === 'note' && m.x == null) {
      d.className = `sn c-${m.color}`;
      if (m.n) d.append(badgeEl(m.n));
      d.append(h('p', null, m.text));
      el.sideList.append(d);
      side++;
      return;
    }
    d.style.left = m.x * 100 + '%';
    d.style.top = m.y * 100 + '%';
    d.style.width = m.w * 100 + '%';
    if (m.kind === 'note') d.append(h('p', null, m.text));
    else d.style.height = m.h * 100 + '%';
    if (m.n) d.append(badgeEl(m.n));
    el.marks.append(d);
  });
  const sideW = side ? SIDE_W : 0;
  if ((ctx.S.sideW || 0) !== sideW) {
    ctx.S.sideW = sideW;
    document.body.classList.toggle('ai-side', !!sideW);
    ctx.relayout();
  }
  if (el.aiMarksClear) paintStatus();
}

// ── 표시를 PDF 에 넣기 ──
function wrapLines(g, text, maxW) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const ch of para) {
      if (line && g.measureText(line + ch).width > maxW) { out.push(line); line = ch === ' ' ? '' : ch; } else line += ch;
    }
    out.push(line);
  }
  return out;
}
const pngData = (c) => c.toDataURL('image/png').split(',')[1];

// 메모 한 장을 그림으로(화면의 .am-note 와 같은 모양). 높이는 쪽 단위
function noteImage(m, w) {
  const N = PDF_NOTE, k = N.px;
  const c = document.createElement('canvas');
  let g = c.getContext('2d');
  g.font = `${N.font * k}px ${FONT}`;
  const lines = wrapLines(g, m.text, (w - N.bar - N.padX * 2) * k);
  const hgt = lines.length * N.font * N.line + N.padY * 2;
  c.width = Math.ceil(w * k);
  c.height = Math.ceil(hgt * k);
  g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = MARK_HEX[m.color];
  g.fillRect(0, 0, N.bar * k, c.height);
  g.fillStyle = '#14315f';
  g.font = `${N.font * k}px ${FONT}`;
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, (N.bar + N.padX) * k, (N.padY + (i + 0.5) * N.font * N.line) * k));
  return { data: pngData(c), h: hgt };
}

// 바깥 여백 메모를 쪽 높이에 맞춘 띠 한 장으로
function sideImage(notes, w, hgt) {
  const P = PDF_SIDE, k = PDF_NOTE.px;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * k);
  c.height = Math.ceil(hgt * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#d9d9de';
  g.fillRect(0, 0, k * 0.75, c.height);
  let font = P.font;
  const lay = () => {
    g.font = `${font * k}px ${FONT}`;
    return notes.map((m) => wrapLines(g, (m.n ? `(${m.n}) ` : '') + m.text, (w - P.pad * 2 - 8) * k));
  };
  let blocks = lay();
  const total = () => blocks.reduce((s, b) => s + b.length * font * 1.5 + P.gap, P.pad * 2);
  while (total() > hgt && font > 6) { font -= 0.5; blocks = lay(); } // 넘치면 글자를 줄인다
  g.textBaseline = 'middle';
  let y = P.pad;
  blocks.forEach((b, i) => {
    const bh = b.length * font * 1.5;
    g.fillStyle = MARK_HEX[notes[i].color];
    g.fillRect(P.pad * k, y * k, 2 * k, bh * k);
    g.fillStyle = '#1c1c1e';
    b.forEach((l, j) => g.fillText(l, (P.pad + 8) * k, (y + (j + 0.5) * font * 1.5) * k));
    y += bh + P.gap;
  });
  return pngData(c);
}

// 쪽마다 PDF 좌표로 바꾼 표시. 쪽 자체가 돌아가 있으면 메모는 붙임쪽지로 넣는다
async function exportMarks() {
  const out = {};
  await document.fonts.load(`12px ${FONT}`).catch(() => {});
  for (const [key, list] of Object.entries(A.marks)) {
    const p = +key;
    if (!list?.length || p > nPages()) continue;
    const page = await ctx.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const flat = page.rotate % 360 === 0 && ctx.rotOf(p) === 0;
    const pt = (x, y) => vp.convertToPdfPoint(x * vp.width, y * vp.height);
    const it = { rects: [], images: [], stickies: [] };
    const side = [];
    for (const m of list) {
      if (m.kind === 'note') {
        if (m.x == null) { side.push(m); continue; }
        if (!flat) { const [x, y] = pt(m.x, m.y); it.stickies.push({ x, y, text: m.text }); continue; }
        const w = m.w * vp.width;
        const img = noteImage(m, w);
        const [x, top] = pt(m.x, m.y);
        it.images.push({ x, y: top - img.h, w, h: img.h, data: img.data });
        if (m.n) it.rects.push({ kind: 'badge', c: MARK_HEX[m.color], n: m.n, bx: x, by: top });
        continue;
      }
      const [x0, y0] = pt(m.x, m.y), [x1, y1] = pt(m.x + m.w, m.y + m.h);
      const [bx, by] = pt(m.x, m.y);
      it.rects.push({ kind: m.kind, c: MARK_HEX[m.color], n: m.n, x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), bx, by });
    }
    if (side.length) {
      if (flat) { const w = vp.width * PDF_SIDE.w; it.extend = { w, data: sideImage(side, w, vp.height) }; }
      else side.forEach((m, i) => { const [x, y] = pt(0.94, 0.04 + i * 0.05); it.stickies.push({ x, y, text: (m.n ? `(${m.n}) ` : '') + m.text }); });
    }
    out[p] = it;
  }
  return out;
}

// ── 문서화 ──
async function digestPage(p) {
  const [image, lines] = await Promise.all([pageImage(p), pageLines(p)]);
  const text = `${p}쪽입니다. 형식대로 기록해 주세요.` + (lines ? `\n\n<추출한 글>\n${lines}\n</추출한 글>` : '\n\n(PDF 에서 추출한 글이 없습니다. 그림에서 직접 읽어 주세요.)');
  const r = await call({ model: modelOf('digest'), max_tokens: DIGEST_MAX_TOKENS, cache_control: { type: 'ephemeral' }, system: [{ type: 'text', text: DIGEST_SYSTEM }, ...mapBlock()], messages: [{ role: 'user', content: [image, { type: 'text', text }] }] });
  if (r.error) return r;
  const out = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  if (!out) return { error: { status: -2, message: r.stop_reason === 'max_tokens' ? '모델이 생각만 하다 끝났어요. 다른 모델로 바꿔 주세요' : '모델이 빈 답을 보냈어요. 다시 하거나 다른 모델로 바꿔 주세요' } };
  // 그래도 길이 한도에서 끊겼으면 PDF 의 글을 그대로 붙여 빠진 글이 없게 한다
  A.digest[p] = r.stop_reason === 'max_tokens' ? `${out}\n[기록이 길이 한도에서 끊겼습니다. 아래는 이 쪽의 글 전체입니다. 그림 내용이 필요하면 view_page 로 봅니다.]\n${lines || '(추출한 글 없음)'}` : out;
  saveSoon();
  return {};
}

const allPages = () => Array.from({ length: nPages() }, (_, i) => i + 1);

// 문서 지도: 쪽을 읽기 전에 전체의 위계 · 쪽의 역할 · 용어를 한 번에 파악한다
// 글이 있는 PDF 는 뽑은 글로, 스캔본은 쪽을 읽은 뒤 그 기록으로 만든다
async function pagesText(fromDigest) {
  const parts = [];
  let total = 0;
  for (const p of allPages()) {
    let t = '';
    if (fromDigest) t = (A.digest[p] || '').split('\n').filter((l) => /^(제목|자리|요지|중요|배치):/.test(l)).join('\n');
    else { const { runs, h: ph } = await ctx.pageRuns(p); t = ctx.readingOrder(runs, ph).map((b) => b.map((line) => line.map((r) => r.str).join(' ')).join('\n')).join('\n'); }
    t = t.replace(/[ \t]+/g, ' ').trim().slice(0, MAP_PAGE_CHARS);
    if (!t) continue;
    if (total + t.length > MAP_TOTAL_CHARS) break;
    total += t.length;
    parts.push(`=== ${p}쪽 ===\n${t}`);
  }
  return { text: parts.join('\n\n'), total };
}
async function makeMap(fromDigest) {
  const { text, total } = await pagesText(fromDigest);
  if (total < MAP_MIN_CHARS) return { skipped: true };
  const r = await call({ model: modelOf('digest'), max_tokens: MAP_MAX_TOKENS, system: MAP_SYSTEM, messages: [{ role: 'user', content: `문서: ${ctx.S.name} (전체 ${nPages()}쪽)\n\n${text}\n\n형식대로 문서 지도를 만들어 주세요.` }] });
  if (r.error) return r;
  const out = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  if (!out) return { skipped: true };
  A.map = out;
  saveSoon();
  return {};
}
const mapBlock = () => (A.map ? [{ type: 'text', text: `<문서 지도>\n${A.map}\n</문서 지도>` }] : []);

// 여러 쪽을 차례로(셋씩) 읽는다. 멈추면 읽은 데까지 남는다
async function readPages(list, tell) {
  if (run.busy) { if (tell) ctx.toast('지금 하는 일이 끝난 뒤에 해 주세요'); return false; }
  const todo = list.filter((p) => !A.digest[p]);
  if (!todo.length) { paintStatus(); if (tell) ctx.toast('이미 모두 읽었어요'); return true; }
  const path = A.path;
  run.busy = true;
  run.stop = false;
  setSending(true);
  el.aiRead.hidden = false;
  let done = 0, failed = null, failedPage = 0, shownPart = 0, creepT = 0;
  const fill = el.aiReadBar.firstElementChild;
  const bar = (part, ms, ease) => { // 뒤로 가지 않게, 지금 보이는 자리에서 이어서
    const now = new DOMMatrix(getComputedStyle(fill).transform).a || 0;
    shownPart = Math.max(part, now, shownPart * 0);
    fill.style.transition = `transform ${ms}ms ${ease}`;
    fill.style.transform = `scaleX(${Math.max(part, now)})`;
  };
  const paint = () => {
    el.aiReadText.textContent = todo.length > 1 ? `${done} / ${todo.length}쪽 읽는 중` : `${todo[0]}쪽 읽는 중`;
    bar(done / todo.length, READ_STEP_MS, 'cubic-bezier(0.2, 0.8, 0.2, 1)');
    clearTimeout(creepT);
    if (done < todo.length) creepT = setTimeout(() => bar((done + Math.min(DIGEST_PARALLEL, todo.length - done) * READ_CREEP_TO) / todo.length, READ_CREEP_S * 1000, 'cubic-bezier(0.05, 0.5, 0.2, 1)'), READ_STEP_MS);
    paintStatus();
  };
  let mapErr = null;
  if (!A.map && todo.length > 1) { // 전체를 읽을 때: 구조부터
    el.aiReadText.textContent = '문서 구조를 파악하는 중이에요';
    bar(0.04, READ_CREEP_S * 1000, 'cubic-bezier(0.05, 0.5, 0.2, 1)');
    const mr = await makeMap(false);
    if (mr.error && !mr.error.aborted) mapErr = mr.error;
  }
  if (mapErr) failed = mapErr;
  paint();
  const queue = mapErr ? [] : [...todo];
  const worker = async () => {
    while (queue.length && !run.stop && !failed && A.path === path) {
      const p = queue.shift();
      const r = await digestPage(p);
      if (r.error) { if (!r.error.aborted) { failed = r.error; failedPage = p; } return; }
      done++;
      paint();
    }
  };
  await Promise.all([sleep(STEP_MIN_MS), ...Array.from({ length: Math.min(DIGEST_PARALLEL, todo.length) }, worker)]);
  clearTimeout(creepT);
  if (!failed && !run.stop) { bar(1, 320, 'ease-out'); await sleep(READ_FULL_MS); } // 다 찬 것을 보여 주고 닫음
  el.aiRead.hidden = true;
  fill.style.transition = 'none';
  fill.style.transform = 'scaleX(0)';
  run.busy = false;
  setSending(false);
  paintStatus();
  if (failed) {
    showError(failed, failedPage ? `${failedPage}쪽을 읽지 못했어요` : '문서 구조를 파악하지 못했어요');
    if (failed.status === 401) { await host.aiKey('clear', null, prefs.provider); refresh(); }
    return false;
  }
  if (!A.map && !run.stop && readCount() >= nPages() && nPages() > 1 && A.path === path) { run.busy = true; await makeMap(true); run.busy = false; paintStatus(); } // 스캔본: 읽은 기록으로 지도
  if (run.stop) ctx.toast(`읽기를 멈췄어요. ${todo.length}쪽 중 ${done}쪽을 읽었어요`);
  else if (tell) ctx.toast(readCount() >= nPages() ? `${nPages()}쪽을 모두 읽었어요` : todo.length > 1 ? `${done}쪽을 읽었어요` : `${todo[0]}쪽을 읽었어요`);
  return !run.stop;
}

async function startScope() {
  A.scope = 'all';
  saveSoon();
  await refresh();
  const ok = await readPages(allPages());
  if (ok) { ctx.toast(`${readCount()}쪽을 모두 읽었어요`); addNote(`${readCount()}쪽을 읽어 뒀어요. 물어보세요.`); }
  el.aiIn.focus();
}

// ── 대화 ──
function setSending(on) {
  el.aiSend.classList.toggle('stop', on);
  el.aiSend.dataset.tip = on ? '멈추기' : '보내기 (Enter)';
  el.aiSend.setAttribute('aria-label', on ? '멈추기' : '보내기');
  el.aiSend.innerHTML = on
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
}

// 굵게 · `코드` · 목록 · 「12쪽」 누르면 이동. 글은 textContent 로만 넣는다
function renderText(box, text) {
  box.replaceChildren();
  let list = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const li = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    const head = line.match(/^#{1,4}\s+(.*)$/);
    if (li) {
      if (!list) { list = h('ul'); box.append(list); }
      inline(list.appendChild(h('li')), li[1]);
      continue;
    }
    list = null;
    if (!line.trim()) continue;
    inline(box.appendChild(h(head ? 'h4' : 'p')), head ? head[1] : line);
  }
}
function inline(node, text) {
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\d{1,4}쪽)/g;
  let at = 0, m;
  while ((m = re.exec(text))) {
    node.append(text.slice(at, m.index));
    const t = m[0];
    if (t.startsWith('**')) node.append(h('b', null, t.slice(2, -2)));
    else if (t.startsWith('`')) node.append(h('code', null, t.slice(1, -1)));
    else {
      const p = parseInt(t, 10);
      if (p >= 1 && p <= nPages()) { const b = h('button', 'pg', t); b.dataset.page = p; node.append(b); } else node.append(t);
    }
    at = m.index + t.length;
  }
  node.append(text.slice(at));
}

function clearChat(done) {
  if (run.busy) { ctx.toast('답을 받는 중에는 지울 수 없어요'); return; }
  A.chat = [];
  el.aiLog.replaceChildren();
  saveSoon();
  ctx.toast(done);
  el.aiIn.focus();
}
// 모델에게는 최근 HISTORY_TURNS 번만 보낸다. 그보다 앞선 대화가 생기면 어디부터 잊었는지 대화 안에 줄로 보여 준다
function paintCut(tell) {
  el.aiLog.querySelector('.aiCut')?.remove();
  const kept = [...el.aiLog.querySelectorAll('.msg.user.kept')];
  const lost = kept.length - HISTORY_TURNS;
  if (lost < 0) return;
  const cut = h('div', 'aiCut');
  const btn = h('button', 'clr', '대화 새로 시작');
  btn.type = 'button';
  btn.addEventListener('click', () => clearChat('대화를 새로 시작했어요'));
  if (lost === 0) { // 꼭 찼을 때: 다음다음 질문부터 앞의 대화가 빠진다
    cut.append(h('span', null, `대화가 ${HISTORY_TURNS}번 찼어요. 한 번 더 묻고 나면 맨 앞 대화부터 하나씩 잊어요.`), btn);
    el.aiLog.append(cut);
  } else {
    cut.append(h('span', null, `이 위의 대화 ${lost}번은 AI 가 기억하지 못해요.`), btn);
    kept[lost].before(cut);
  }
  if (tell && lost === 0) el.aiLog.scrollTop = el.aiLog.scrollHeight;
}
function addBubble(role, text) {
  const b = h('div', 'msg ' + role);
  if (role === 'user') b.textContent = text;
  else renderText(b, text);
  el.aiLog.append(b);
  el.aiLog.scrollTop = el.aiLog.scrollHeight;
  return b;
}
function addNote(text, bad) {
  const n = h('div', 'note2' + (bad ? ' bad' : ''), text);
  el.aiLog.append(n);
  el.aiLog.scrollTop = el.aiLog.scrollHeight;
  return n;
}

function systemBlocks() {
  const pages = Object.keys(A.digest).map(Number).sort((a, b) => a - b);
  const record = pages.map((p) => `=== ${p}쪽 ===\n${A.digest[p]}`).join('\n\n');
  return [
    { type: 'text', text: ANSWER_SYSTEM + styleText() },
    ...mapBlock(),
    { type: 'text', text: `문서: ${ctx.S.name} (전체 ${nPages()}쪽, 기록된 쪽: ${pages.length}쪽)\n\n<문서 기록>\n${record}\n</문서 기록>` },
  ];
}

async function ask() {
  const typed = el.aiIn.value.trim();
  const qt = quote;
  const q = typed || (qt ? QUOTE_ASK : '');
  if (!q || run.busy || !ctx.S.pdf) return;
  const p = ctx.S.p, path = A.path;
  el.aiIn.value = '';
  el.aiIn.style.height = 'auto';
  setQuote(null);
  const said = qt ? `「${qt.text}」\n${q}` : q; // 대화에 남는 글
  const mine = addBubble('user', said);

  // 지금 쪽을 아직 안 읽었으면 먼저 읽는다
  if (!A.digest[p] && !(await readPages([p]))) return;
  if (A.path !== path) return;

  run.busy = true;
  run.stop = false;
  setSending(true);
  const bubble = addBubble('assistant', '');
  bubble.classList.add('wait');
  let shown = '';
  const onText = (t) => { shown += t; bubble.classList.remove('wait'); renderText(bubble, shown); el.aiLog.scrollTop = el.aiLog.scrollHeight; };

  const past = A.chat.slice(-HISTORY_TURNS * 2).map((m) => ({ role: m.role, content: m.text }));
  const messages = [...past, { role: 'user', content: `[지금 보는 쪽: ${p}쪽 / 전체 ${nPages()}쪽]\n` + (qt ? `<선택한 글 쪽="${qt.p}">\n${qt.text}\n</선택한 글>\n` : '') + q }];
  let error = null, lastStop = null;
  for (let round = 0; round <= TOOL_ROUNDS; round++) {
    const r = await call({
      model: modelOf('answer'), max_tokens: ANSWER_MAX_TOKENS, system: systemBlocks(), messages,
      tools: [VIEW_TOOL, ANNOTATE_TOOL], cache_control: { type: 'ephemeral' },
    }, onText);
    if (r.error) { error = r.error; break; }
    lastStop = r.stop_reason;
    if (r.stop_reason !== 'tool_use' || round === TOOL_ROUNDS) break;
    messages.push({ role: 'assistant', content: r.content });
    const results = [];
    for (const b of r.content.filter((c) => c.type === 'tool_use')) {
      const tp = Math.round(b.input?.page);
      if (!(tp >= 1 && tp <= nPages())) { results.push({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: `쪽 번호는 1~${nPages()} 입니다.` }); continue; }
      if (b.name === 'annotate') {
        const done = await applyMarks(tp, b.input?.marks);
        if (done.count) {
          const note = addNote('');
          const go = h('button', 'pg', `${tp}쪽`);
          go.dataset.page = tp;
          const clr = h('button', 'clr', '지우기');
          clr.dataset.clear = tp;
          note.append(go, `에 표시 ${done.count}개를 그렸어요 `, clr);
          bubble.before(note);
          ctx.toast(`${tp}쪽에 표시 ${done.count}개를 그렸어요`);
        }
        results.push({ type: 'tool_result', tool_use_id: b.id, content: done.count ? `${tp}쪽에 표시 ${done.count}개를 그렸습니다.\n${done.report}` : `그린 표시가 없습니다.\n${done.report}` });
        continue;
      }
      const note = addNote(`${tp}쪽 슬라이드를 다시 보는 중이에요`);
      bubble.before(note);
      results.push({ type: 'tool_result', tool_use_id: b.id, content: [await pageImage(tp), { type: 'text', text: `${tp}쪽 원본 그림입니다.` }] });
    }
    messages.push({ role: 'user', content: results });
    if (shown) { shown += '\n\n'; }
  }
  bubble.classList.remove('wait');
  run.busy = false;
  setSending(false);
  if (A.path !== path) return;
  if (error && !shown) {
    bubble.remove();
    showError(error);
    if (!error.aborted && !el.aiIn.value) { el.aiIn.value = typed; if (qt && !quote) setQuote(qt); } // 다시 보내기 쉽게 질문을 되돌려 둠
    if (error.status === 401) { await host.aiKey('clear', null, prefs.provider); refresh(); }
  } else if (!error && !shown.trim()) {
    bubble.remove();
    showError({ status: -2, message: lastStop === 'max_tokens' ? '답이 나오기 전에 길이 한도에 닿았어요. 질문을 나눠서 물어봐 주세요' : lastStop === 'refusal' ? '모델이 이 질문에는 답하지 않았어요' : '모델이 빈 답을 보냈어요. 다시 물어봐 주세요' });
    if (!el.aiIn.value) { el.aiIn.value = typed; if (qt && !quote) setQuote(qt); }
  } else {
    showError(error, error ? '답이 중간에 끊겼어요' : '');
    if (!error && lastStop === 'max_tokens') addNote('답이 길어서 여기서 끊겼어요. 「이어서」라고 물어보세요.');
    if (!error && lastStop === 'tool_use') addNote('슬라이드를 여러 번 확인하다 멈췄어요. 다시 물어보세요.');
    A.chat.push({ role: 'user', text: said }, { role: 'assistant', text: shown.trim() });
    mine.classList.add('kept');
    paintCut(true);
  }
  saveSoon();
  el.aiIn.focus();
}

// ── 시작 ──
export function initAI(context) {
  ctx = context;
  host = ctx.host;
  try {
    const old = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    if (!old.v && old.style === 'default') old.style = 'short';
    if ((old.v || 0) < 2) { // 읽는 모델 기본이 Haiku 에서 Sonnet 으로 바뀜
      if (old.digest === 'claude-haiku-5-5') old.digest = DIGEST_MODEL;
      if (old.bzDigest === 'claude-haiku-5-5') old.bzDigest = DIGEST_MODEL;
    }
    Object.assign(prefs, old, { v: PREFS_V });
  } catch { /* 처음 */ }
  if (!MODELS.some((m) => m.id === prefs.answer)) prefs.answer = ANSWER_MODEL;
  if (!MODELS.some((m) => m.id === prefs.digest)) prefs.digest = DIGEST_MODEL;
  if (!PROVIDERS.some((p) => p.id === prefs.provider)) prefs.provider = 'claude';
  if (!STYLES.some((s) => s.id === prefs.style)) prefs.style = 'short';
  build();
  offEvent = host.on('ai-event', (ev) => streams.get(ev.id)?.(ev.text));
  window.addEventListener('pagehide', () => { stopAll(); offEvent?.(); });
  window.addEventListener('nk:doc', onDoc);
  window.addEventListener('nk:page', () => { drawMarks(); if (ctx.S.aiOpen && !el.aiScope.hidden) refresh(); });
  if (ctx.S.pdf) onDoc();
  return { toggle, state: A, run, readPages, ask, el, prefs, setProvider, makeQuiz, openQuiz, quizHtml, quizRight, parseQuiz, quizOpt, makeMap, saveKey, showError, applyMarks, clearMarks, exportMarks, hasMarks: () => Object.values(A.marks).some((l) => l?.length) };
}
