/* 로컬 저장소 (localStorage). 모든 데이터는 기기 안에만 저장됩니다. */
const STORE_KEY = 'beatlog.v1';

const DEFAULT_TAGS = [
  '막노트 실수', '점수 조건 미달', '체력 저하', '초견 억까',
  '게이지 부족', '손배치', '변속/BPM', '롱노트', '트릴/연타', '계단', '판정 밀림', '집중력',
];

function emptyData() {
  return {
    schema: 1,
    djmax: { ladder: [], missions: [] },
    sdvx: { attempts: [], current: '' },
    sdvxpc: { attempts: [], current: '' },
    maimai: { songs: [] },
    customGames: [],
    customRecords: [],
    goals: [],
    arcades: [],
    prefs: { arcade: '' },
    memos: [],
    fails: [],
    tags: DEFAULT_TAGS.slice(),
  };
}

const Store = {
  data: emptyData(),

  load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) this.data = this.normalize(JSON.parse(raw));
    } catch (e) {
      console.warn('데이터를 읽지 못했습니다', e);
    }
    return this.data;
  },

  /** 옛 데이터에 없는 칸을 채운다. */
  normalize(raw) {
    const base = emptyData();
    const d = Object.assign(base, raw);
    d.djmax = Object.assign({ ladder: [], missions: [] }, d.djmax);
    d.sdvx = Object.assign({ attempts: [], current: '' }, d.sdvx);
    d.sdvxpc = Object.assign({ attempts: [], current: '' }, d.sdvxpc);
    d.maimai = Object.assign({ songs: [] }, d.maimai);
    d.prefs = Object.assign({ arcade: '' }, d.prefs);
    return d;
  },

  save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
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
