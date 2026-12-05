/* BEATLOG 테마: 모드(다크 · 라이트 · 시스템) + 강조색. 이 기기에만 저장한다. */
const Theme = (() => {
  const KEY = 'beatlog.theme';
  // 강조색 = 형광펜 색. 제목 · 고른 탭 · 태그를 이 색으로 칠한다.
  const ACCENTS = [
    { id: 'yellow', name: '형광 노랑', color: '#f2c200' },
    { id: 'pink', name: '형광 분홍', color: '#ff5fa2' },
    { id: 'green', name: '형광 연두', color: '#8bd400' },
    { id: 'blue', name: '하늘', color: '#3fa7ff' },
    { id: 'red', name: '빨간 펜', color: '#eb5a46' },
    { id: 'white', name: '흰 분필', color: '#e9e6df' },
  ];
  const MODES = [['dark', '밤 (다크)'], ['light', '종이 (라이트)'], ['system', '기기 설정 따라']];

  let cur = { mode: 'dark', accent: 'yellow', custom: '#f2c200' };
  try { cur = Object.assign(cur, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 기본값 */ }

  const mq = window.matchMedia('(prefers-color-scheme: light)');

  function resolvedMode() {
    return cur.mode === 'system' ? (mq.matches ? 'light' : 'dark') : cur.mode;
  }

  function accentColor() {
    if (cur.accent === 'custom') return cur.custom;
    return (ACCENTS.find((a) => a.id === cur.accent) || ACCENTS[0]).color;
  }

  function apply() {
    const root = document.documentElement;
    const mode = resolvedMode();
    root.dataset.theme = mode;
    const c = accentColor();
    root.style.setProperty('--accent', c);
    // 밝은 강조색 위에는 검은 글자, 어두운 강조색 위에는 흰 글자
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
    root.style.setProperty('--on-accent', 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#111' : '#fff');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = mode === 'light' ? '#f3f0e6' : '#0f0f0e';
  }

  function set(patch) {
    cur = Object.assign(cur, patch);
    localStorage.setItem(KEY, JSON.stringify(cur));
    apply();
  }

  mq.addEventListener('change', () => cur.mode === 'system' && apply());
  apply();

  return { ACCENTS, MODES, get current() { return { ...cur }; }, set, apply };
})();
