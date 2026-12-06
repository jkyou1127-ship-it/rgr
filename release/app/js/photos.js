/* 성과 사진: 이 기기의 IndexedDB 에 줄여서 저장한다. 기록에는 사진 id 만 남는다.
   사진은 계정 동기화에 올리지 않는다 (용량 때문). */
const Photos = (() => {
  const DB = 'beatlog-photos';
  const STORE = 'photos';
  const MAX = 1600; // 긴 변 픽셀
  let dbp = null;
  const urls = new Map();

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

  /** 사진을 줄여서 JPEG 로 만든다. 읽지 못하면 원본을 그대로 쓴다. */
  async function shrink(file) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close && bmp.close();
      const out = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
      return out && out.size < file.size ? out : file;
    } catch (e) {
      return file;
    }
  }

  return {
    async put(file) {
      const id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const blob = await shrink(file);
      await tx('readwrite', (s) => s.put(blob, id));
      return id;
    },
    async url(id) {
      if (urls.has(id)) return urls.get(id);
      const blob = await tx('readonly', (s) => s.get(id));
      if (!blob) return '';
      const u = URL.createObjectURL(blob);
      urls.set(id, u);
      return u;
    },
    async del(id) {
      if (!id) return;
      if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
      try { await tx('readwrite', (s) => s.delete(id)); } catch (e) { /* 없으면 그만 */ }
    },
  };
})();
