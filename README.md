# BEATLOG (비트로그)

리듬게임 통합 성과 · 미션 트래커.

- 웹: https://jkyou1127-ship-it.github.io/rgr/
- 사용법: 저장소 Wiki (원본은 `wiki/` 폴더, 푸시하면 Actions가 위키로 복사) 여러 리듬게임 기록을 한곳에 모으고, 오락실 가기 전 목표 곡 리스트, 집에서 연습할 패턴 메모, 실패 원인 태그로 약점을 분석합니다.

## 지원 환경

| 환경 | 방법 |
|---|---|
| 웹 (PC 화면 · 모바일 화면) | 브라우저에서 바로. 화면 폭에 맞춰 레이아웃이 바뀝니다 |
| iOS | **웹 전용**. Safari → 공유 → 홈 화면에 추가 |
| Android | Chrome에서 웹 앱 설치, 또는 APK 다운로드(`release/BEATLOG.apk`, 패키지 `com.beatlog.app`) |
| PC | Chrome · Edge의 앱 설치, 또는 Windows 앱 `release/BEATLOG.exe`(설치 없이 실행) |

모든 기록은 기기 안(localStorage)에 저장되고, `설정 > 데이터 백업`의 JSON 파일로 기기 사이를 옮깁니다. 커뮤니티만 서버(Firebase)를 씁니다.

## 기능

- **게임별 성과 기록** — 아케이드 · PC · 모바일로 나눔. 게임 목록은 `js/games.js`(플랫폼별 목록)
  - 아케이드: maimai · 츄니즘 · 사볼 · 유비트 · 기타도라 · DDR · 펌프
  - PC: 투온 · 디맥 · 집볼(사볼 PC판) · 식스타게이트
  - 모바일: 프세카
  - DJMAX RESPECT V: 시즌 번호 · 배치 결과 · 현재 티어(예: 시즌 21 브론즈 2), DLC별 · 스테이지별 미션 진행도
  - SOUND VOLTEX(사볼 · 집볼 따로): 지금 도전 중인 단, 스킬 애널라이저 도전마다 합격 여부 · 달성률, 단별 클리어율
  - maimai: 목표 곡별 달성률 · 랭크 자동 판정 · 목표 랭크까지 남은 차이 · 풀콤보 · 메모
  - 그 밖의 게임: 곡별 점수 · 결과 · 목표 · 메모. 목록에 없는 게임은 앱에서 `+ 게임 추가`
- **오락실 체크리스트** — 방문 예정 오락실을 고르고 오늘 깰 목표 곡 등록, 현장에서 완료 체크, 지난 미완료 목표를 오늘로 가져오기
- **연습 메모** — 곡 · 구간 · 우선순위 · 연습 중/완료
- **실패 원인 태그 · 약점 분석** — `막노트 실수` · `점수 조건 미달` · `체력 저하` · `초견 억까` 등(태그 추가 가능), 태그 빈도 · 자주 실패하는 곡 · 게임별 실패 수
- **커뮤니티** — 공략 · 질문 · 기록 자랑 · 자유 글, 내 기록 요약 첨부, 좋아요 · 댓글
- **테마** — 다크 · 라이트 · 시스템, 강조색 6가지 + 직접 고르기

## 실행

빌드 과정이 없는 정적 웹 앱입니다.

```bash
python3 -m http.server 8080
```

브라우저에서 `http://localhost:8080`. 아무 정적 호스팅(GitHub Pages, Firebase Hosting 등)에 올려도 됩니다.

## 커뮤니티 서버 (Firebase)

설정은 `js/config.js`에 있습니다(웹 앱용 공개 식별자라 저장소에 둬도 됩니다). Firebase 콘솔에서 한 번 해 둘 일:

1. **Authentication > 로그인 방법 > 익명** 사용 설정
2. **Firestore Database** 만들기 → **규칙** 탭에 `firestore.rules` 내용을 붙여 넣고 게시

규칙: 누구나 읽고, 로그인(익명)한 사람만 쓰며, 자기 글 · 댓글만 지울 수 있습니다. 다른 사람은 좋아요(자기 것 하나)와 댓글 수만 바꿀 수 있습니다.

## 업데이트 (ControlPad와 같은 방식)

**채널**: `release/` 하나입니다(알파 · 정식 구분 없음).

**베타**: 2026-12-05 10:26 (KST) 베타 종료. BEAT 12까지는 `js/version.js`의 `BETA = true`로 빌드 이름에 `BETA`가 붙었고(예: `BEAT 04 BETA (op04)`), BEAT 13부터 `BETA = false`입니다.

**버전 이름**: `js/version.js`에 셋을 둡니다.

| 값 | 예 | 쓰임 |
|---|---|---|
| `VERSION_CODE` | `1` | 업데이트 비교(클수록 새 버전) |
| `CODENAME` | `op01` | 코드명. 버전을 확인할 때 |
| `BUILD` | `BEAT 01` | 빌드 번호. 화면에 보여 줄 때 — `BEAT 01 (op01)` |

BEATLOG에서는 **코드명과 빌드 번호를 같게 하지 않습니다**(배포 스크립트가 막음). 핫픽스는 빌드 번호 `HF년.월.일.시.분`, 코드명 `hf년월일시분`(한국 시간)으로 자동으로 정합니다.

앱을 켤 때와 화면이 다시 보일 때(10분에 한 번까지) 새 버전을 확인하고, 있으면 묻지 않고 바로 받아 설치합니다(`설정 > 자동 업데이트`, 기본 켜짐). 끄면 먼저 묻습니다. `설정 > 업데이트 확인`으로 직접 확인할 수도 있습니다.
- 웹 · 모바일 · iOS: 새 파일을 받아 오프라인 캐시(서비스 워커)에 넣고 새로고침
- 데스크톱 앱: 새 파일을 받아 저장하고 다시 시작
- Android 앱(APK): 채널의 `apk.json`을 보고 `BEATLOG.apk`를 받아 설치(ControlPad와 같음). 안드로이드 12 이상은 두 번째 업데이트부터 확인 창 없이 설치

**업데이트 내역**: `설정 > 업데이트 내역`(또는 위쪽 빌드 번호 배지). 업데이트한 뒤 처음 켜면 이번 버전에서 바뀐 점이 한 번 보입니다. 같은 내용이 `CHANGELOG.md`에도 만들어집니다.

### 새 버전 내기

1. `js/version.js`: `VERSION_CODE`를 1 올리고, `CODENAME` · `BUILD`를 정하고, `CHANGELOG` 맨 위에 항목을 하나 더합니다.
2. 배포:

```bash
scripts/publish.sh "이번 버전에서 바뀐 점"
```

급하게 고친 버전(핫픽스)은:

```bash
scripts/publish.sh --fix "고친 점"
```

3. 커밋 · 푸시. 앱은 `js/updater.js`의 `BASE`(현재 `jkyou1127-ship-it/rgr` 저장소 `claude/upbeat-babbage-b0j4uy` 브랜치의 `release/`)에서 받아 옵니다.

## Android 앱 (APK)

`android/`에 있는 WebView 앱입니다. 웹 앱 파일을 그대로 넣고, 버전(`versionCode` · `versionName`=코드명)은 `js/version.js`에서 읽습니다.

APK는 **GitHub Actions**(`.github/workflows/android.yml`)가 빌드합니다. `publish.sh`로 배포하고 푸시하면, Actions가 `release/app`의 웹 파일로 APK를 만들어 `release/BEATLOG.apk`와 `apk.json`을 커밋합니다. 직접 빌드하려면 Android SDK가 있는 곳에서:

```bash
cd android
./gradlew assembleRelease
```

서명 키(`android/app/beatlog.keystore`, 비밀번호 `beatlog`)는 어디서 빌드해도 업데이트 설치가 되도록 저장소에 넣어 둔 공개 키입니다.

## 데스크톱 앱

```bash
cd desktop
npm install
npm start
```

Windows exe는 GitHub Actions(`.github/workflows/windows.yml`)가 빌드해 `release/BEATLOG.exe`로 올립니다(`desktop/`이 바뀔 때만 다시 빌드, 웹 화면은 앱 안 업데이트로 최신이 됨). 직접 만들려면 Windows에서 `npm run dist:win`.

## 게임 더하기

`js/games.js`의 해당 플랫폼 목록(`ARCADE_GAMES` · `PC_GAMES` · `MOBILE_GAMES`)에 한 줄을 더합니다. `id`는 기록이 묶이는 값이라 한 번 정하면 바꾸지 않습니다.
