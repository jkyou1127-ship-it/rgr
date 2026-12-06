/* BEATLOG 게임 목록 — 플랫폼별로 나눠 둔다.
 *
 * 게임을 더할 때는 해당 플랫폼 목록에 한 줄을 더한다.
 *   id     : 기록이 이 값으로 묶이므로 한 번 정하면 바꾸지 않는다.
 *   name   : 정식 이름 (기록 화면 제목)
 *   short  : 줄임 이름 (탭 · 배지)
 *   kind   : 전용 기록 화면 — 'djmax' | 'sdvx' | 'maimai'. 없으면 곡별 기록(점수 · 결과 · 목표 · 메모).
 *   color  : 배지 색 — 'djmax' | 'sdvx' | 'maimai'. 없으면 기본색.
 * 목록에 없는 게임은 앱의 '+ 게임 추가'로 사용자가 직접 넣을 수 있다.
 */

/** 아케이드 */
const ARCADE_GAMES = [
  { id: 'maimai', name: 'maimai', short: 'maimai', kind: 'maimai', color: 'maimai' },
  { id: 'chunithm', name: 'CHUNITHM', short: '츄니즘' },
  { id: 'sdvx', name: 'SOUND VOLTEX', short: '사볼', kind: 'sdvx', color: 'sdvx' },
  { id: 'jubeat', name: 'jubeat', short: '유비트' },
  // 기타도라는 기타와 드럼이 따로 (예전 'gitadora' 기록은 기타로 남는다)
  { id: 'gitadora', name: 'GITADORA GuitarFreaks', short: '기타프릭스' },
  { id: 'gitadora_dm', name: 'GITADORA DrumMania', short: '드럼매니아' },
  { id: 'ddr', name: 'DanceDanceRevolution', short: 'DDR' },
  { id: 'pump', name: 'PUMP IT UP', short: '펌프' },
  // 차후 추가 예정
];

/** PC */
const PC_GAMES = [
  { id: 'ez2on', name: 'EZ2ON REBOOT : R', short: '투온' },
  { id: 'djmax', name: 'DJMAX RESPECT V', short: '디맥', kind: 'djmax', color: 'djmax' },
  { id: 'sdvxpc', name: 'SOUND VOLTEX (PC판)', short: '집볼', kind: 'sdvx', color: 'sdvx' },
  { id: 'sixtar', name: 'Sixtar Gate', short: '식스타게이트' },
  // 차후 추가 예정
];

/** 모바일 */
const MOBILE_GAMES = [
  { id: 'prsk', name: '프로젝트 세카이', short: '프세카' },
  // 차후 추가 예정
];

const PLATFORMS = [
  ['arcade', '아케이드', ARCADE_GAMES],
  ['pc', 'PC', PC_GAMES],
  ['mobile', '모바일', MOBILE_GAMES],
];

/** 모든 기본 게임 (platform 이 붙음) */
const GAME_LIST = PLATFORMS.flatMap(([platform, , games]) => games.map((g) => ({ ...g, platform })));
