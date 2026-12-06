/* BEATLOG 버전 정보 & 업데이트 내역
 *
 * ControlPad(control)와 같은 방식:
 *   VERSION_CODE — 정수. 업데이트 비교에 쓴다(클수록 새 버전).
 *   CODENAME     — 코드명(versionName). 버전을 확인할 때 쓴다.
 *   BUILD        — 빌드 번호. 화면에 보여 줄 때 쓴다. 'BEAT 01 (op01)' 처럼 표시.
 * BEATLOG에서는 코드명과 빌드 번호를 같게 하지 않는다.
 * 핫픽스(scripts/publish.sh --fix)는 코드명 · 빌드 번호 모두 HF년.월.일.시.분(한국 시간)으로 한다.
 *
 * 새 버전을 낼 때: VERSION_CODE를 1 올리고 CODENAME · BUILD를 정한 뒤 CHANGELOG 맨 위에 항목을 하나 더한다
 * (맨 위 항목의 version은 CODENAME과 같아야 한다). 그다음 scripts/publish.sh "바뀐 점".
 */
const APP_NAME = 'BEATLOG';
const VERSION_CODE = 15;
const CODENAME = 'op15';
const BUILD = 'BEAT 15';
/**
 * 베타 기간 표시. 베타 동안 true 로 두고 빌드 이름에 BETA 를 붙였다(예: BEAT 03 BETA (op03)).
 * 2026-12-05 10:26 (KST) 베타 종료 선언 → BEAT 13 (op13) 부터 false. 비교에는 쓰지 않는다(VERSION_CODE 로 비교).
 */
const BETA = false;

/** 화면에 보여 줄 이름: '빌드 번호 BETA (코드명)' */
const versionLabel = (build, codename, beta) => {
  const b = `${build || ''}${beta ? ' BETA' : ''}`.trim();
  return b && build !== codename ? `${b} (${codename})` : `${codename}${beta ? ' BETA' : ''}`;
};
const APP_VERSION_LABEL = versionLabel(BUILD, CODENAME, BETA);

/** 버전별로 바뀐 점. code = VERSION_CODE, version = 코드명, build = 빌드 번호, date = 낸 날(한국 시간). */
const CHANGELOG = [
  {
    code: 15,
    version: 'op15',
    build: 'BEAT 15',
    beta: false,
    date: '2026-12-06',
    notes: [
      '웹은 업데이트 기능 없이 열 때마다 알아서 최신 버전으로 열림 (인터넷이 없으면 마지막 버전)',
      '앱 안 업데이트는 Android 앱(APK) · PC 앱(exe)에서만',
    ],
  },
  {
    code: 14,
    version: 'op14',
    build: 'BEAT 14',
    beta: false,
    date: '2026-12-06',
    notes: [
      '웹앱 업데이트 때 무한 로딩 고침: 받은 파일이 새 버전인지 확인하고, 같은 버전 자동 설치는 10분에 두 번까지만',
      '앱(APK · exe)에서 보낸 이메일 링크: 브라우저에서 열리면 "앱에서 열기 · 링크 복사 · 이 브라우저에서 로그인" 중에서 고름',
      'APK · PC 앱이 beatlog:// 링크로 로그인 링크를 넘겨받음 (PC 앱은 exe를 새로 받아야 함)',
      '커뮤니티 빨라짐: 지난번 글을 바로 보여 주고, 로그인 기다리지 않고 글을 받고, 앱을 켤 때 미리 연결',
      '글이 서버에 저장되지 않으면 15초 안에 알려 줌 (새로고침하면 글이 사라지던 문제의 원인 표시)',
      '관리자 표시는 닉네임에 cupompu가 있을 때만. 관리자 기능은 닉네임과 상관없이 그대로',
      'cupompu가 들어간 닉네임은 관리자만',
    ],
  },
  {
    code: 13,
    version: 'op13',
    build: 'BEAT 13',
    beta: false,
    date: '2026-12-05',
    notes: [
      '베타 종료 (2026-12-05 10:26 KST). 이번 빌드부터 이름에 BETA가 붙지 않음',
      '그동안 베타에 함께해 주셔서 고마워요',
    ],
  },
  {
    code: 12,
    version: 'op12',
    build: 'BEAT 12',
    beta: true,
    date: '2026-12-05',
    notes: [
      '이메일 링크 로그인 고침: 이미 가입된 이메일이면 링크가 먼저 소모돼 로그인이 실패하던 문제',
      '링크 로그인이 실패하면 이유와 오류 코드를 창으로 보여 줌',
    ],
  },
  {
    code: 11,
    version: 'op11',
    build: 'BEAT 11',
    beta: true,
    date: '2026-12-05',
    notes: [
      '사용법(위키) 말투를 편하게 바꿈',
      '사용법에 "메일이 안 와요", PC 전체화면(F11) 안내 추가, 자주 묻는 질문에 동기화 내용 반영',
    ],
  },
  {
    code: 10,
    version: 'op10',
    build: 'BEAT 10',
    beta: true,
    date: '2026-12-05',
    notes: [
      '메일(인증 · 로그인 링크 · 비밀번호 재설정)을 보내면 보낸 주소를 알려 줌: rdcmsg (noreply@rdcmsg.firebaseapp.com)',
      '가입 · 링크 로그인 · 인증 안내에도 같은 안내 추가',
    ],
  },
  {
    code: 9,
    version: 'op09',
    build: 'BEAT 09',
    beta: true,
    date: '2026-12-05',
    notes: [
      '관리자 추가: 관리자 계정은 모든 글 · 댓글 삭제, 공지 쓰기',
      '커뮤니티 "공지" 분류 (목록 맨 위), 관리자 글 · 댓글에 관리자 표시',
      '닉네임 cupompu는 운영자 전용',
    ],
  },
  {
    code: 8,
    version: 'op08',
    build: 'BEAT 08',
    beta: true,
    date: '2026-12-05',
    notes: [
      '계정 동기화: 이메일로 로그인하면 기록이 계정에 저장되고 웹 · PC 앱 · 모바일 앱이 같은 기록을 씀',
      '처음 로그인한 기기에 기록이 있으면 합치기 / 계정 기록 쓰기 / 이 기기 기록 쓰기 중에서 고름',
      '설정 > 계정: 지금 동기화, 자동 동기화 켜고 끄기',
      '메일 인증 고침: 인증 메일을 못 보냈을 때 알려 주고 다시 보내기, 인증 링크 누른 뒤 "인증 확인"',
      '개인정보 처리방침: 동기화 내용 추가, 문의 항목 삭제',
    ],
  },
  {
    code: 7,
    version: 'op07',
    build: 'BEAT 07',
    beta: true,
    date: '2026-12-05',
    notes: [
      '테마 새로 그림: 연습 노트 느낌. 제목 · 고른 탭에 형광펜, 칸 대신 점선, 모서리 각지게',
      '라이트 모드는 "종이" — 모눈 노트 배경. 다크 모드는 "밤"',
      '강조색은 형광펜 색으로: 형광 노랑 · 형광 분홍 · 형광 연두 · 하늘 · 빨간 펜 · 흰 분필 · 직접',
      '주 버튼은 강조색 대신 먹색, 연습 메모는 포스트잇처럼',
    ],
  },
  {
    code: 6,
    version: 'op06',
    build: 'BEAT 06',
    beta: true,
    date: '2026-12-05',
    notes: [
      '로그인 추가: 이메일 + 비밀번호, 이메일 링크(비밀번호 없이). 설정 > 계정',
      '앱(APK · exe)에서는 메일의 로그인 링크를 복사해 "받은 링크 붙여 넣기"로 로그인',
      '익명으로 쓴 글은 가입하거나 링크로 처음 로그인하면 그 계정으로 옮겨짐',
      '로그아웃, 비밀번호 재설정, 계정 삭제',
      '개인정보 처리방침 추가 (설정 > 계정, 사용법)',
      '전체화면으로 바꿀 때 앱이 강제 종료되던 문제 수정 (Android, PC). PC는 F11로 전체화면',
    ],
  },
  {
    code: 5,
    version: 'op05',
    build: 'BEAT 05',
    beta: true,
    date: '2026-12-05',
    notes: [
      '앱 안 사용법 추가. 위쪽 "사용법" 또는 설정 > 사용법 (위키와 같은 내용)',
    ],
  },
  {
    code: 4,
    version: 'op04',
    build: 'BEAT 04',
    beta: true,
    date: '2026-12-05',
    notes: [
      '베타 표시. 베타 종료 전까지 빌드 이름 뒤에 BETA가 붙음 (예: BEAT 04 BETA)',
    ],
  },
  {
    code: 3,
    version: 'op03',
    build: 'BEAT 03',
    beta: true,
    date: '2026-12-05',
    notes: [
      '알파 · 정식 채널 없앰. 업데이트는 한 곳에서만 받음',
      'Windows 앱(BEATLOG.exe) 추가. 설치 없이 바로 실행, 켤 때 알아서 업데이트',
      '설정 > 앱 정보에 Windows 앱 받는 링크',
    ],
  },
  {
    code: 2,
    version: 'op02',
    build: 'BEAT 02',
    beta: true,
    date: '2026-12-05',
    notes: [
      '화면 디자인 새로 함. 어두운 배경에 노란색 하나, 각진 모서리, 숫자는 고정폭 글꼴',
      '강조색: 노랑(기본), 흰색, 빨강, 파랑, 초록, 분홍 + 직접 고르기',
      '앱 아이콘 단색으로 바꿈',
      '화면 아래에 made by cupompu',
      '문구 정리 (이모지, 감탄사 뺌)',
      '저장소 이름이 rgr로 바뀌어서 업데이트 받는 주소도 바꿈',
      'Android 앱에 Firebase 설정(google-services.json) 추가',
    ],
  },
  {
    code: 1,
    version: 'op01',
    build: 'BEAT 01',
    beta: true,
    date: '2026-12-05',
    notes: [
      '첫 빌드. 앱 이름은 BEATLOG(비트로그)',
      '게임별 성과 기록을 아케이드 · PC · 모바일로 나눔, 플랫폼마다 게임을 직접 추가해 곡별 기록',
      'DJMAX RESPECT V(PC): 시즌 번호 · 배치 결과 · 현재 티어(예: 시즌 21 브론즈 2), DLC별 · 스테이지별 미션 진행도(+/−)',
      'SOUND VOLTEX(아케이드): 지금 도전 중인 단, 스킬 애널라이저 도전마다 합격 여부 · 달성률, 단별 클리어율 자동 계산',
      'maimai(아케이드): 목표 곡별 달성률 · 랭크(SSS+ ~ D) 자동 판정 · 목표 랭크까지 남은 차이 · 풀콤보 여부 · 메모',
      '오락실 체크리스트: 방문 예정 오락실을 고르고 오늘 깰 목표 곡을 등록, 현장에서 완료 체크, 지난 미완료 목표를 오늘로 가져오기',
      '집에서 연습할 패턴 메모: 구간 · 우선순위 · 연습 중/완료',
      '실패 원인 태그 기록(막노트 실수 · 점수 조건 미달 · 체력 저하 · 초견 억까 등 + 내 태그) → 연습 메모로 바로 만들기',
      '약점 분석: 원인 태그 빈도, 자주 실패하는 곡, 게임별 실패 수 (기간 · 게임 필터)',
      '커뮤니티(Firebase): 공략 · 질문 · 기록 자랑 · 자유 글, 내 기록 요약 첨부, 좋아요 · 댓글, 내 글 · 댓글 지우기',
      '테마: 다크 · 라이트 · 시스템 설정, 강조색 6가지 + 직접 고르기',
      'JSON 백업 내보내기 · 가져오기',
      '업데이트: 알파 · 최신 두 채널, 앱을 켤 때 새 버전 확인 후 자동 업데이트(설정에서 끄면 먼저 물음)',
      '업데이트 내역: 설정 > 업데이트 내역, 업데이트 뒤 처음 켜면 이번 버전에서 바뀐 점을 한 번 보여 줌',
      '지원 환경: 웹(PC 화면 · 모바일 화면), iOS(웹 전용 · 홈 화면에 추가), Android(Chrome 웹 앱 설치 또는 APK — 패키지 com.beatlog.app), PC(웹 앱 설치 또는 데스크톱 앱), 오프라인 동작',
      'Android APK: 앱 안에서 ControlPad와 같은 방식으로 새 APK를 받아 설치, 백업 파일 저장 · 불러오기',
      '게임 목록을 플랫폼별로 나눔 — 아케이드: maimai · 츄니즘 · 사볼 · 유비트 · 기타도라 · DDR · 펌프 / PC: 투온 · 디맥 · 집볼 · 식스타게이트 / 모바일: 프세카',
    ],
  },
];
