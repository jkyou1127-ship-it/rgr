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

  /* 테마 10종. base = 밝은지 어두운지(나머지 색은 그쪽 기본값을 쓴다). 고르면 모드 · 강조색 대신 테마 색을 쓴다. */
  const SKINS = [
    { id: 'arcade', name: '오락실 밤', base: 'dark', accent: '#27e1ff', bg: '#0b0e1a', surface: '#11162a', surface2: '#19203a', line: '#2a3358', text: '#e6ecff', text2: '#8590b8' },
    { id: 'blueprint', name: '설계도', base: 'dark', accent: '#ffffff', bg: '#123a7a', surface: '#164489', surface2: '#1c4f9c', line: '#5b86c9', text: '#f2f6ff', text2: '#b4c8ec' },
    { id: 'chalk', name: '칠판', base: 'dark', accent: '#f5e663', bg: '#1f3a2e', surface: '#244236', surface2: '#2b4d3f', line: '#4d6e5f', text: '#eef2ea', text2: '#a9bcae' },
    { id: 'terminal', name: '터미널', base: 'dark', accent: '#39ff6a', bg: '#050805', surface: '#0a100a', surface2: '#101a10', line: '#1f3a22', text: '#b8ffc4', text2: '#5fae6d' },
    { id: 'sunset', name: '노을', base: 'dark', accent: '#ff8a3d', bg: '#1d1226', surface: '#261831', surface2: '#311f3f', line: '#4a3258', text: '#f6e9f2', text2: '#b49ab9' },
    { id: 'coffee', name: '커피', base: 'dark', accent: '#e0a458', bg: '#1b1410', surface: '#231a15', surface2: '#2d221b', line: '#46362b', text: '#f1e6da', text2: '#a8968a' },
    { id: 'soda', name: '크림 소다', base: 'light', accent: '#e8453c', bg: '#e9f6ef', surface: '#f6fbf8', surface2: '#d6eee1', line: '#a9d3bd', text: '#16302a', text2: '#557568' },
    { id: 'news', name: '신문', base: 'light', accent: '#111111', bg: '#ecebe6', surface: '#f6f5f1', surface2: '#dddbd3', line: '#a9a69c', text: '#141414', text2: '#5e5c55' },
    { id: 'sakura', name: '벚꽃', base: 'light', accent: '#d63c78', bg: '#fbeff3', surface: '#fff8fa', surface2: '#f5dde6', line: '#e5b6c7', text: '#3a1d29', text2: '#8a6474' },
    { id: 'sea', name: '바다', base: 'light', accent: '#00838f', bg: '#e8f3f8', surface: '#f5fafc', surface2: '#d3e7f0', line: '#a5c9d8', text: '#0f2a36', text2: '#4f7282' },
  ];
  const VARS = { bg: '--bg', surface: '--surface', surface2: '--surface-2', line: '--line', text: '--text', text2: '--text-2' };

  /* skinAccent: 테마를 쓸 때 형광펜 색. '' 이면 테마 색, 아니면 ACCENTS id 또는 'custom'.
     mine: 내가 만든(또는 받은) 테마 목록. id 는 'm_' 로 시작. */
  let cur = { mode: 'dark', accent: 'yellow', custom: '#f2c200', skin: '', skinAccent: '', mine: [] };
  try { cur = Object.assign(cur, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 기본값 */ }

  const mq = window.matchMedia('(prefers-color-scheme: light)');

  function resolvedMode() {
    return cur.mode === 'system' ? (mq.matches ? 'light' : 'dark') : cur.mode;
  }

  function accentColor() {
    if (cur.accent === 'custom') return cur.custom;
    return (ACCENTS.find((a) => a.id === cur.accent) || ACCENTS[0]).color;
  }

  const all = () => SKINS.concat(cur.mine || []);
  const skinOf = () => all().find((s) => s.id === cur.skin) || null;
  const HEX = /^#[0-9a-f]{6}$/i;
  /** 테마 값 검사 (만들기 · 받기 공용). 틀리면 null */
  function clean(t) {
    if (!t || typeof t !== 'object') return null;
    const out = { name: String(t.name || '내 테마').trim().slice(0, 20) || '내 테마', base: t.base === 'light' ? 'light' : 'dark' };
    for (const k of ['accent', 'bg', 'surface', 'surface2', 'line', 'text', 'text2']) {
      if (!HEX.test(String(t[k] || ''))) return null;
      out[k] = String(t[k]).toLowerCase();
    }
    const adv = cleanAdv(t.adv);
    if (adv) out.adv = adv;
    return out;
  }

  /* S-에디터(세부 설정). 테마에 adv 로 붙고, 공유할 때도 같이 간다. 없는 칸은 기본값. */
  const ADV_COLORS = { ok: '--ok', ng: '--ng', track: '--track', djmax: '--djmax', sdvx: '--sdvx', maimai: '--maimai', custom: '--custom' };
  const ADV_CHOICES = {
    rule: ['dashed', 'solid', 'none'],
    shadow: ['none', 'soft', 'strong'],
    font: ['default', 'mono', 'serif'],
    mark: ['thin', 'thick'],
    pattern: ['none', 'dots', 'grid', 'lines'],
    /* ML-에디터 (레이아웃) */
    nav: ['auto', 'top', 'bottom', 'side'],     // 메뉴 위치
    navLabel: ['text', 'icon', 'both'],         // 메뉴 글자 · 아이콘
    width: ['normal', 'narrow', 'wide', 'full'], // 내용 폭
    density: ['normal', 'compact', 'roomy'],    // 간격
    topbar: ['sticky', 'static'],               // 위쪽 바 고정
  };
  /* 레이아웃 키 (기본값이면 칠하지 않는다). S-에디터로 고쳐도 남겨 둔다 */
  const LAYOUT_KEYS = ['nav', 'navLabel', 'width', 'density', 'topbar', 'fontScale'];
  const LAYOUT_DEFAULT = { nav: 'auto', navLabel: 'text', width: 'normal', density: 'normal', topbar: 'sticky' };
  function cleanAdv(a) {
    if (!a || typeof a !== 'object') return null;
    const out = {};
    for (const k of Object.keys(ADV_COLORS)) if (HEX.test(String(a[k] || ''))) out[k] = String(a[k]).toLowerCase();
    for (const [k, list] of Object.entries(ADV_CHOICES)) if (list.includes(a[k])) out[k] = a[k];
    const r = Number(a.radius); if (Number.isFinite(r) && r >= 0 && r <= 20) out.radius = Math.round(r);
    const m = Number(a.markAlpha); if (Number.isFinite(m) && m >= 10 && m <= 100) out.markAlpha = Math.round(m);
    const fs = Number(a.fontScale); if (Number.isFinite(fs) && fs >= 80 && fs <= 130 && Math.round(fs) !== 100) out.fontScale = Math.round(fs);
    for (const [k, d] of Object.entries(LAYOUT_DEFAULT)) if (out[k] === d) delete out[k];
    return Object.keys(out).length ? out : null;
  }
  const SHADOWS = { none: 'none', soft: '0 2px 8px rgba(0,0,0,.18)', strong: '0 6px 18px rgba(0,0,0,.38)' };
  /** 세부 설정 칠하기 (없으면 모두 기본으로) */
  function paintAdv(adv) {
    const root = document.documentElement;
    const a = adv || {};
    for (const [k, v] of Object.entries(ADV_COLORS)) { if (a[k]) root.style.setProperty(v, a[k]); else root.style.removeProperty(v); }
    if (a.radius != null) root.style.setProperty('--radius', `${a.radius}px`); else root.style.removeProperty('--radius');
    if (a.rule) root.style.setProperty('--rule', a.rule === 'none' ? '0 none' : `1px ${a.rule} var(--line)`); else root.style.removeProperty('--rule');
    if (a.shadow && a.shadow !== 'none') { root.style.setProperty('--shadow', SHADOWS[a.shadow]); root.dataset.shadow = a.shadow; }
    else { root.style.removeProperty('--shadow'); delete root.dataset.shadow; }
    if (a.mark === 'thick') { root.style.setProperty('--hl-top', '48%'); root.style.setProperty('--hl-bottom', '96%'); }
    else if (a.mark === 'thin') { root.style.setProperty('--hl-top', '80%'); root.style.setProperty('--hl-bottom', '94%'); }
    else { root.style.removeProperty('--hl-top'); root.style.removeProperty('--hl-bottom'); }
    if (a.markAlpha != null) root.style.setProperty('--mark', `color-mix(in srgb, var(--accent) ${a.markAlpha}%, transparent)`); else root.style.removeProperty('--mark');
    if (a.font && a.font !== 'default') root.dataset.font = a.font; else delete root.dataset.font;
    if (a.pattern && a.pattern !== 'none') root.dataset.pattern = a.pattern; else delete root.dataset.pattern;
    // 레이아웃 (ML-에디터): data-l-nav · data-l-navlabel · data-l-width · data-l-density · data-l-topbar, 글자 크기
    for (const [k, d] of Object.entries(LAYOUT_DEFAULT)) {
      const attr = `l${k[0].toUpperCase()}${k.slice(1).toLowerCase()}`;
      if (a[k] && a[k] !== d) root.dataset[attr] = a[k]; else delete root.dataset[attr];
    }
    if (a.fontScale && a.fontScale !== 100) root.style.fontSize = `${a.fontScale}%`; else root.style.removeProperty('font-size');
  }
  /** 공유용 글자: 'BEATLOG-THEME:' + JSON */
  const MARK = 'BEATLOG-THEME:';
  function encode(t) { const c = clean(t); return c ? MARK + JSON.stringify(c) : ''; }
  function decode(text) {
    const s = String(text || '');
    if (!s.startsWith(MARK)) return null;
    try { return clean(JSON.parse(s.slice(MARK.length))); } catch (e) { return null; }
  }

  function apply() { paint(skinOf()); }

  /** S-에디터 미리 보기: 저장하지 않고 화면에만 칠한다 (취소하면 apply() 로 되돌린다) */
  function preview(t) { const c = clean(t); if (c) paint(c, c.accent); }

  function paint(skin, forceAccent) {
    const root = document.documentElement;
    const mode = skin ? skin.base : resolvedMode();
    root.dataset.theme = mode;
    if (skin) root.dataset.skin = skin.id; else delete root.dataset.skin;
    for (const [k, v] of Object.entries(VARS)) {
      if (skin) root.style.setProperty(v, skin[k]); else root.style.removeProperty(v);
    }
    paintAdv(skin && skin.adv);
    const c = forceAccent || skin && !cur.skinAccent ? (forceAccent || skin.accent) : skin ? (cur.skinAccent === 'custom' ? cur.custom : (ACCENTS.find((a) => a.id === cur.skinAccent) || ACCENTS[0]).color) : accentColor();
    root.style.setProperty('--accent', c);
    // 밝은 강조색 위에는 검은 글자, 어두운 강조색 위에는 흰 글자
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
    root.style.setProperty('--on-accent', 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#111' : '#fff');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = skin ? skin.bg : mode === 'light' ? '#f3f0e6' : '#0f0f0e';
  }

  function set(patch) {
    cur = Object.assign(cur, patch);
    localStorage.setItem(KEY, JSON.stringify(cur));
    apply();
  }

  mq.addEventListener('change', () => cur.mode === 'system' && apply());
  apply();

  /** 내 테마 저장 (id 가 있으면 고친다). 저장한 테마를 바로 쓴다. */
  function saveMine(t, id) {
    const c = clean(t);
    if (!c) throw new Error('색 값이 올바르지 않아요');
    const mine = (cur.mine || []).slice();
    const i = id ? mine.findIndex((m) => m.id === id) : -1;
    const item = { ...c, id: i >= 0 ? id : 'm_' + Date.now().toString(36) };
    if (i >= 0) mine[i] = item; else mine.push(item);
    set({ mine: mine.slice(-30), skin: item.id });
    return item;
  }
  function removeMine(id) {
    set({ mine: (cur.mine || []).filter((m) => m.id !== id), skin: cur.skin === id ? '' : cur.skin });
  }
  /** 지금 화면 색을 테마 값으로 (만들기 시작값) */
  function snapshot() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => { const x = cs.getPropertyValue(n).trim(); return HEX.test(x) ? x : '#808080'; };
    const sk = skinOf();
    return { name: sk ? `${sk.name} 변형` : '내 테마', base: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
      accent: v('--accent'), bg: v('--bg'), surface: v('--surface'), surface2: v('--surface-2'), line: v('--line'), text: v('--text'), text2: v('--text-2'),
      adv: { ...(sk && sk.adv), ...Object.fromEntries(Object.entries(ADV_COLORS).map(([k, n]) => [k, (sk && sk.adv && sk.adv[k]) || v(n)])) } };
  }

  return { ACCENTS, MODES, SKINS, ADV_CHOICES, all, clean, encode, decode, saveMine, removeMine, snapshot, preview, get current() { return { ...cur }; }, set, apply };
})();
