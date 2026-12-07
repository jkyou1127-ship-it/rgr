/* 성과 사진
 *
 * 이 기기의 IndexedDB 에 줄여서 저장하고, 기록에는 사진 id 만 남긴다.
 * 이메일로 로그인해 동기화 중이면 계정(Firestore users/{uid}/photos/{id})에도 올린다.
 * 다른 기기에서 붙인 사진은 처음 볼 때 계정에서 받아 이 기기에 저장한다.
 */
const Photos = (() => {
  const DB = 'beatlog-photos';
  const STORE = 'photos';
  const UP_KEY = 'beatlog.photosUp'; // { uid: [올린 사진 id] }
  const LIMIT = 700000;              // 사진 한 장 최대 바이트 (base64 로 바꿔도 Firestore 문서 1MB 안)
  const POST_LIMIT = 450000;         // 커뮤니티 글 사진 최대 바이트 (모두가 받아 보니 더 작게)
  const KEEP_MS = 864e5;             // 기록에서 빠진 사진을 계정에서 지우기 전 기다리는 시간 (다른 기기가 막 올린 것 보호)
  let dbp = null;
  const urls = new Map();
  const fetching = new Map();

  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }

  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  }

  const getLocal = (id) => tx('readonly', (s) => s.get(id));
  const putLocal = (id, blob) => tx('readwrite', (s) => s.put(blob, id));
  const localIds = () => tx('readonly', (s) => s.getAllKeys());

  /** 사진을 줄여서 JPEG 로 만든다. LIMIT 를 넘으면 화질 · 크기를 더 줄인다. */
  async function shrink(file, limit = LIMIT, start = 1600) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { return file; }
    let side = start;
    let out = file;
    for (let step = 0; step < 6; step++) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const q = step % 2 ? 0.7 : 0.85;
      out = (await new Promise((res) => c.toBlob(res, 'image/jpeg', q))) || file;
      if (out.size <= limit) break;
      if (step % 2) side = Math.round(side * 0.75);
    }
    if (bmp.close) bmp.close();
    return out;
  }

  /* ---------- 계정 ---------- */
  const uid = () => (typeof Sync !== 'undefined' && Sync.uid) || '';
  function fs() { try { return Community._fs(); } catch (e) { return null; } }
  function upRead() { try { return JSON.parse(localStorage.getItem(UP_KEY) || '{}'); } catch (e) { return {}; } }
  function upMark(u, id, on) {
    const m = upRead();
    const set = new Set(m[u] || []);
    if (on) set.add(id); else set.delete(id);
    m[u] = [...set];
    localStorage.setItem(UP_KEY, JSON.stringify(m));
  }
  const isUp = (u, id) => (upRead()[u] || []).includes(id);

  function toB64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  }
  function fromB64(b64, type) {
    const bin = atob(b64);
    const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: type || 'image/jpeg' });
  }

  async function upload(id, blob) {
    const u = uid(); const f = fs();
    if (!u || !f || isUp(u, id)) return;
    if (blob.size > LIMIT) return; // 줄이지 못한 사진은 이 기기에만
    const data = await toB64(blob);
    await f.fb.setDoc(f.fb.doc(f.db, 'users', u, 'photos', id), { data, type: blob.type || 'image/jpeg', createdAt: Date.now() });
    upMark(u, id, true);
  }

  async function download(id) {
    const u = uid(); const f = fs();
    if (!u || !f) return null;
    const snap = await f.fb.getDoc(f.fb.doc(f.db, 'users', u, 'photos', id));
    if (!snap.exists()) return null;
    const d = snap.data();
    const blob = fromB64(d.data, d.type);
    await putLocal(id, blob);
    upMark(u, id, true);
    return blob;
  }

  /** 기록에 붙은 사진 id 전부 */
  function referenced() {
    const ids = new Set();
    const walk = (x) => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === 'object') { if (typeof x.photo === 'string' && x.photo) ids.add(x.photo); Object.values(x).forEach(walk); }
    };
    walk(Store.data);
    return ids;
  }

  const P = {
    async put(file) {
      const id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const blob = await shrink(file);
      await putLocal(id, blob);
      upload(id, blob).catch((e) => console.warn('사진 올리기', e)); // 실패하면 다음 syncAll 때 다시
      return id;
    },

    /**
     * 커뮤니티 글에 붙일 사진: 이 기기(없으면 계정)에서 꺼내 더 작게 줄인 base64.
     * 글 사진은 모두가 받아 보므로 POST_LIMIT 아래로 줄인다.
     */
    async forPost(id) {
      let blob = await getLocal(id);
      if (!blob) blob = await download(id).catch(() => null);
      if (!blob) return null;
      if (blob.size > POST_LIMIT) blob = await shrink(blob, POST_LIMIT, 1280);
      if (blob.size > POST_LIMIT) return null;
      return { data: await toB64(blob), type: blob.type || 'image/jpeg' };
    },
    /** 글에 직접 고른 사진: 기기에 저장하지 않고 줄여서 base64 로 */
    async fromFile(file) {
      let blob = await shrink(file, POST_LIMIT, 1280);
      if (blob.size > POST_LIMIT) return null;
      return { data: await toB64(blob), type: blob.type || 'image/jpeg' };
    },
    fromB64,

    async url(id) {
      if (urls.has(id)) return urls.get(id);
      let blob = await getLocal(id);
      if (!blob) {
        if (!fetching.has(id)) fetching.set(id, download(id).catch(() => null).finally(() => fetching.delete(id)));
        blob = await fetching.get(id);
      }
      if (!blob) return '';
      const u = URL.createObjectURL(blob);
      urls.set(id, u);
      return u;
    },

    async del(id) {
      if (!id) return;
      if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
      try { await tx('readwrite', (s) => s.delete(id)); } catch (e) { /* 없으면 그만 */ }
      const u = uid(); const f = fs();
      if (u && f) {
        f.fb.deleteDoc(f.fb.doc(f.db, 'users', u, 'photos', id)).then(() => upMark(u, id, false)).catch(() => {});
      }
    },

    /**
     * 동기화를 시작할 때: 아직 안 올린 사진을 올리고, 어느 기록에도 없는 지 오래된 사진은 계정에서 지운다.
     * 다른 기기 사진은 볼 때 받는다.
     */
    async syncAll() {
      const u = uid(); const f = fs();
      if (!u || !f) return;
      try {
        const refs = referenced();
        for (const id of await localIds()) {
          if (!refs.has(id) || isUp(u, id)) continue;
          const blob = await getLocal(id);
          if (blob) await upload(id, blob);
        }
        const remote = await f.fb.getDocs(f.fb.collection(f.db, 'users', u, 'photos'));
        const now = Date.now();
        for (const d of remote.docs) {
          if (!refs.has(d.id) && now - (d.data().createdAt || 0) > KEEP_MS) {
            await f.fb.deleteDoc(d.ref).catch(() => {});
            upMark(u, d.id, false);
          }
        }
      } catch (e) {
        console.warn('사진 동기화', e);
      }
    },
  };
  return P;
})();
