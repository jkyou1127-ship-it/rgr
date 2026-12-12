/* BEATLOG 판 구분
 *   'full' — 일반 버전 (웹 · APK · exe)
 *   'lite' — 라이트 버전 (APK · exe 전용, 따로 설치). scripts/publish.mjs 가 release-lite/app/js/edition.js 를 'lite' 로 바꿔 만든다.
 *            기록 · 목표 · 실패 분석 + 로그인 · 동기화 · 테마 받기(커뮤니티 테마 게시판에서 받기만).
 *            커뮤니티 화면 · 글쓰기 · 테마 공유, 미니게임, 이스터에그, 테마 만들기는 없다. (JSON 백업은 1.43 부터 일반 버전에서도 없앴다) 자동 업데이트는 일반 버전과 같다.
 *            업데이트는 release-lite/ 채널에서 받는다.
 */
const EDITION = 'full';
const LITE = EDITION === 'lite';
