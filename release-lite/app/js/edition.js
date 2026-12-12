/* BEATLOG 판 구분
 *   'full' — 일반 버전 (웹 · APK · exe)
 *   'lite' — 라이트 버전 (APK · exe 전용, 따로 설치). scripts/publish.mjs 가 release-lite/app/js/edition.js 를 'lite' 로 바꿔 만든다.
 *            기록 · 목표 · 실패 분석만 남긴다. 로그인 · 동기화 · 커뮤니티(서버 기능), 미니게임, 이스터에그, 테마 만들기, JSON 백업은 없다.
 *            업데이트는 release-lite/ 채널에서 받는다.
 */
const EDITION = 'lite';
const LITE = EDITION === 'lite';
