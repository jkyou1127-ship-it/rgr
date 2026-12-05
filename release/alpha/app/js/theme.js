/* BEATLOG 테마: 모드(다크 · 라이트 · 시스템) + 강조색. 이 기기에만 저장한다. */
const Theme = (() => {
  const KEY = 'beatlog.theme';
  const ACCENTS = [
    { id: 'blue', name: '네온 블루', color: '#338ced' },
    { id: 'violet', name: '바이올렛', color: '#9887ef' },
    { id: 'pink', name: '핫핑크', color: '#e24d8b' },
    { id: 'orange', name: '선셋 오렌지', color: '#e76624' },
    { id: 'mint', name: '민트', color: '#00a888' },
    { id: 'lime', name: '라임', color: '#0aac23' },
  ];
  const MODES = [['dark', '다크'], ['light', '라이트'], ['system', '시스템 설정']];

  let cur = { mode: 'dark', accent: 'blue', custom: '#338ced' };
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
    root.style.setProperty('--accent', accentColor());
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = mode === 'light' ? '#f6f7fb' : '#12131a';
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
