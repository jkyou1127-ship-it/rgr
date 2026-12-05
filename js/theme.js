/* BEATLOG 테마: 모드(다크 · 라이트 · 시스템) + 강조색. 이 기기에만 저장한다. */
const Theme = (() => {
  const KEY = 'beatlog.theme';
  const ACCENTS = [
    { id: 'yellow', name: '노랑', color: '#f2c200' },
    { id: 'white', name: '흰색', color: '#e9e6df' },
    { id: 'red', name: '빨강', color: '#eb5a46' },
    { id: 'blue', name: '파랑', color: '#4c9be8' },
    { id: 'green', name: '초록', color: '#3fb950' },
    { id: 'pink', name: '분홍', color: '#e5679c' },
  ];
  const MODES = [['dark', '다크'], ['light', '라이트'], ['system', '시스템 설정']];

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
    if (meta) meta.content = mode === 'light' ? '#efede8' : '#0f0f0e';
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
