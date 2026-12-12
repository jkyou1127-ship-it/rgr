/* 로컬 저장소 (localStorage). 로그인하면 js/sync.js 가 계정으로 동기화한다. */
const STORE_KEY = 'beatlog.v1';

const DEFAULT_TAGS = [
  '막노트 실수', '점수 조건 미달', '체력 저하', '초견 억까',
  '게이지 부족', '손배치', '변속/BPM', '롱노트', '트릴/연타', '계단', '판정 밀림', '집중력', '노브 미스',
];

/* 미니게임 최고 기록 { [게임 id]: { score, ..., at } }. 반응 속도(react) · 글자 색(color)은 낮을수록 좋다. 계정으로 동기화된다. */
const MG_LOWER_IS_BETTER = { react: true, color: true };
const mgBetter = (id, x, y) => !y || (MG_LOWER_IS_BETTER[id] ? x.score < y.score : x.score > y.score);
function cleanMinigames(m) {
  const out = {};
  if (m && typeof m === 'object') for (const [k, r] of Object.entries(m)) if (/^[a-z]{2,12}$/.test(k) && r && Number.isFinite(r.score)) out[k] = r;
  return out;
}
/** 두 기기의 미니게임 기록: 게임마다 더 좋은 쪽 */
function mergeMinigames(a, b) {
  const out = cleanMinigames(a);
  for (const [k, r] of Object.entries(cleanMinigames(b))) if (mgBetter(k, r, out[k])) out[k] = r;
  return out;
}

function emptyData() {
  return {
    schema: 1,
    djmax: { ladder: [], missions: [], songs: [] },
    /* 사볼 · 집볼 공용. 기록마다 platform('arcade' | 'pc')으로 어디서 했는지 남긴다. */
    sdvx: { attempts: [], songs: [], current: '', currentBy: { arcade: '', usta: '', konaste: '' } },
    maimai: { songs: [] },
    customGames: [],
    customRecords: [],
    goals: [],
    arcades: [],
    prefs: { arcade: '', nick: '' },
    memos: [],
    fails: [],
    tags: DEFAULT_TAGS.slice(),
    minigames: {},
  };
}

const Store = {
  data: emptyData(),
  _listeners: [],

  /** 이 기기에서 기록이 바뀔 때마다 부른다 (동기화용) */
  onSave(fn) { this._listeners.push(fn); },

  load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) this.data = this.normalize(JSON.parse(raw));
      else this.data.prefs.nick = this.data.prefs.nick || localStorage.getItem('beatlog.nick') || '';
      this.migrateMinigames();
    } catch (e) {
      console.warn('데이터를 읽지 못했습니다', e);
    }
    return this.data;
  },

  /** 1.34 의 미니게임 기록(이 기기에만, beatlog.mg.<게임>)을 기록으로 옮긴다 */
  migrateMinigames() {
    const old = {};
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      const m = /^beatlog\.mg\.([a-z]+)$/.exec(k || '');
      if (!m) continue;
      try { old[m[1]] = JSON.parse(localStorage.getItem(k)); } catch (e) { /* 무시 */ }
      localStorage.removeItem(k);
    }
    if (!Object.keys(old).length) return;
    this.data.minigames = mergeMinigames(this.data.minigames, old);
    localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
  },

  /** 옛 데이터에 없는 칸을 채운다. */
  normalize(raw) {
    const base = emptyData();
    const d = Object.assign(base, raw);
    d.djmax = Object.assign({ ladder: [], missions: [], songs: [] }, d.djmax);
    d.sdvx = Object.assign({ attempts: [], songs: [], current: '' }, d.sdvx);
    /* platform: arcade(사볼) | usta(집볼 한섭) | konaste(집볼 일섭). 1.2 의 'pc' 는 USTA 로 본다 */
    const plat = (a) => { if (!a.platform) a.platform = 'arcade'; else if (a.platform === 'pc') a.platform = 'usta'; };
    d.sdvx.attempts.forEach(plat);
    d.sdvx.songs.forEach(plat);
    /* 지금 도전 중인 단은 사볼 · USTA · 코나스테 따로. current 는 옛 버전 앱을 위해 사볼 값을 같이 둔다 */
    d.sdvx.currentBy = Object.assign({ arcade: d.sdvx.current || '', usta: '', konaste: '' }, d.sdvx.currentBy);
    /* 예전 집볼(sdvxpc) 기록은 사볼 기록으로 옮긴다 */
    if (d.sdvxpc) {
      const ids = new Set(d.sdvx.attempts.map((a) => a.id));
      (d.sdvxpc.attempts || []).forEach((a) => { if (!ids.has(a.id)) d.sdvx.attempts.push(Object.assign({}, a, { platform: 'usta' })); });
      d.sdvx.currentBy.usta = d.sdvx.currentBy.usta || d.sdvxpc.current || '';
      delete d.sdvxpc;
    }
    d.maimai = Object.assign({ songs: [] }, d.maimai);
    d.minigames = cleanMinigames(d.minigames);
    d.prefs = Object.assign({ arcade: '', nick: '' }, d.prefs);
    // 닉네임은 계정 동기화되도록 기록(prefs.nick)에 둔다. 예전엔 이 기기에만(beatlog.nick) 있었다.
    if (!d.prefs.nick) { try { d.prefs.nick = localStorage.getItem('beatlog.nick') || ''; } catch (e) { /* 없음 */ } }
    return d;
  },

  save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
    this._listeners.forEach((fn) => { try { fn(); } catch (e) { console.warn(e); } });
  },

  /** 서버에서 받은 기록으로 바꾼다. 다시 올리지 않게 onSave 는 부르지 않는다.
   *  미니게임 최고 기록은 이 기기 것이 더 좋으면 남긴다: 그랬으면 true (서버에도 다시 올려야 함) */
  replaceFromSync(data) {
    const mine = this.data.minigames;
    this.data = this.normalize(data);
    const merged = mergeMinigames(this.data.minigames, mine);
    const kept = JSON.stringify(merged) !== JSON.stringify(this.data.minigames);
    this.data.minigames = merged;
    localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
    return kept;
  },

  /** 기록이 하나라도 있는지 */
  hasRecords(d = this.data) {
    return !!(d.djmax.ladder.length || d.djmax.missions.length || d.djmax.songs.length || d.sdvx.attempts.length || d.sdvx.songs.length
      || d.maimai.songs.length || d.customGames.length || d.customRecords.length || d.goals.length || d.memos.length
      || d.fails.length || d.arcades.length);
  },

  /** 두 기록 합치기: 같은 id 는 a(이 기기) 쪽을 남기고, 없는 건 b(서버)에서 더한다. */
  merge(a, b) {
    a = this.normalize(JSON.parse(JSON.stringify(a)));
    b = this.normalize(b);
    const byId = (x, y) => { const ids = new Set(x.map((i) => i.id)); return x.concat(y.filter((i) => !ids.has(i.id))); };
    const uniq = (x, y) => [...new Set(x.concat(y))];
    a.djmax.ladder = byId(a.djmax.ladder, b.djmax.ladder);
    a.djmax.missions = byId(a.djmax.missions, b.djmax.missions);
    a.djmax.songs = byId(a.djmax.songs, b.djmax.songs);
    a.sdvx.attempts = byId(a.sdvx.attempts, b.sdvx.attempts);
    a.sdvx.songs = byId(a.sdvx.songs, b.sdvx.songs);
    for (const k of Object.keys(b.sdvx.currentBy)) a.sdvx.currentBy[k] = a.sdvx.currentBy[k] || b.sdvx.currentBy[k];
    a.sdvx.current = a.sdvx.currentBy.arcade || '';
    a.maimai.songs = byId(a.maimai.songs, b.maimai.songs);
    for (const k of ['customGames', 'customRecords', 'goals', 'memos', 'fails']) a[k] = byId(a[k], b[k]);
    a.arcades = uniq(a.arcades, b.arcades);
    a.tags = uniq(a.tags, b.tags);
    a.minigames = mergeMinigames(a.minigames, b.minigames);
    a.prefs.arcade = a.prefs.arcade || b.prefs.arcade;
    a.prefs.nick = a.prefs.nick || b.prefs.nick || '';
    return a;
  },

  uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  },

  exportJSON() {
    return JSON.stringify({ app: APP_NAME, versionCode: VERSION_CODE, version: CODENAME, build: BUILD, exportedAt: new Date().toISOString(), data: this.data }, null, 2);
  },

  importJSON(text) {
    const parsed = JSON.parse(text);
    const data = parsed && parsed.data ? parsed.data : parsed;
    if (!data || typeof data !== 'object' || !data.djmax) throw new Error('BEATLOG 백업 파일이 아닙니다');
    this.data = this.normalize(data);
    this.save();
  },

  reset() {
    this.data = emptyData();
    this.save();
  },
};
