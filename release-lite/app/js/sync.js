/* BEATLOG 계정 동기화 (Firestore users/{uid})
 *
 * 이메일로 로그인하면 기록 전체를 계정에 올려 두고, 같은 계정으로 로그인한 웹 · PC 앱 · 모바일 앱이 같은 기록을 쓴다.
 * 문서 하나에 기록 전체(JSON)를 넣고 rev(올린 시각, ms)로 새것을 가린다.
 *   - 이 기기만 바뀜   → 올린다
 *   - 서버만 바뀜      → 받는다
 *   - 둘 다 바뀜       → 사용자에게 묻는다 (서버 것 / 이 기기 것 / 합치기)
 *
 * users/{uid}: json, rev, device, app, updatedAt
 */
const Sync = (() => {
  const KEY = 'beatlog.sync';
  const MAX = 900000; // Firestore 문서 한도(1MiB)보다 조금 작게
  let st = read();      // { uid, rev, dirty, lastAt, auto }
  let unsub = null;
  let watching = '';
  let pushingRev = 0;
  let timer = null;
  const listeners = new Set();

  const S = {
    status: 'off',      // off | idle | syncing | offline | error | conflict
    error: '',
    remote: null,       // 충돌일 때 서버 쪽 정보 { rev, device }
    deviceLabel: () => '',
    onApplied: null,    // 서버 기록을 받았을 때 (app.js 가 화면을 다시 그린다)
    onConflict: null,   // 둘 다 바뀌었을 때 (app.js 가 묻는다)

    get lastAt() { return st.lastAt || 0; },
    get auto() { return st.auto !== false; },
    set auto(v) { st.auto = !!v; write(); if (v) S.syncNow(); },
    get active() { return !!watching; },
    /** 동기화 중인 계정 uid (사진 동기화가 쓴다) */
    get uid() { return watching; },
    /** 이 기기에서 전에 로그인해 동기화하던 계정이 있는지 (켤 때 바로 연결할지) */
    get wasSignedIn() { return !!st.uid; },

    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** 로그인 상태가 바뀔 때 부른다 */
    authChanged(user) {
      const uid = user && !user.anon ? user.uid : '';
      if (uid === watching) return;
      stop();
      if (!uid) { S.status = 'off'; emit(); return; }
      if (st.uid !== uid) {
        // 이 기기에서 처음 이 계정으로: 기록이 있으면 "바뀐 것"으로 보고 서버와 비교한다
        st = { uid, rev: 0, dirty: Store.hasRecords(), lastAt: 0, auto: st.auto };
        write();
      }
      watch(uid);
    },

    /** 계정을 지웠을 때: 이 기기의 동기화 정보도 지운다 (기록은 남는다) */
    forget() { stop(); st = { auto: st.auto }; write(); S.status = 'off'; emit(); },

    /** 지금 동기화 (버튼) */
    async syncNow() {
      if (!watching) return;
      if (st.dirty) await push();
      else await pull();
    },

    /** 충돌 해결: 'remote' | 'local' | 'merge' */
    async resolve(choice) {
      const { fb, db } = Community._fs();
      const snap = await fb.getDoc(fb.doc(db, 'users', watching));
      const remote = snap.exists() ? snap.data() : null;
      if (choice === 'remote' && remote) { apply(remote); return; }
      if (choice === 'merge' && remote) Store.data = Store.merge(Store.data, JSON.parse(remote.json));
      if (remote) st.rev = remote.rev; // 서버 것을 봤으니 그 위에 올린다
      st.dirty = true; write();
      S.status = 'syncing'; S.remote = null;
      if (choice === 'merge') { localStorage.setItem(STORE_KEY, JSON.stringify(Store.data)); if (S.onApplied) S.onApplied(); }
      await push();
    },
  };

  Store.onSave(() => {
    if (!watching) return;
    st.dirty = true; write();
    if (S.auto) { clearTimeout(timer); timer = setTimeout(() => push(), 1500); }
    emit();
  });

  function watch(uid) {
    watching = uid;
    if (typeof Photos !== 'undefined') setTimeout(() => Photos.syncAll(), 3000);
    S.status = 'syncing'; emit();
    const { fb, db } = Community._fs();
    unsub = fb.onSnapshot(fb.doc(db, 'users', uid), (snap) => {
      if (!snap.exists()) {
        if (Store.hasRecords() || st.dirty) push(); else { S.status = 'idle'; emit(); }
        return;
      }
      const r = snap.data();
      if (r.rev === pushingRev || r.rev === st.rev) { if (S.status === 'syncing' && !pushingRev) { S.status = 'idle'; emit(); } return; }
      if (r.rev > st.rev) {
        if (!st.dirty) apply(r);
        else conflict(r);
      } else if (st.dirty && S.auto) push();
    }, (err) => fail(err));
  }

  function stop() {
    if (unsub) unsub();
    unsub = null; watching = ''; clearTimeout(timer);
  }

  async function pull() {
    const { fb, db } = Community._fs();
    S.status = 'syncing'; emit();
    try {
      const snap = await fb.getDoc(fb.doc(db, 'users', watching));
      if (snap.exists() && snap.data().rev > st.rev) apply(snap.data());
      else { S.status = 'idle'; emit(); }
    } catch (e) { fail(e); }
  }

  async function push() {
    if (!watching || S.status === 'conflict') return;
    clearTimeout(timer);
    const json = JSON.stringify(Store.data);
    if (json.length > MAX) { S.status = 'error'; S.error = '기록이 너무 커서 올릴 수 없습니다. 사진이 많은 기록을 줄여 주세요'; emit(); return; }
    const { fb, db } = Community._fs();
    const ref = fb.doc(db, 'users', watching);
    const rev = Date.now();
    pushingRev = rev;
    S.status = 'syncing'; emit();
    try {
      const clash = await fb.runTransaction(db, async (tx) => {
        const cur = await tx.get(ref);
        if (cur.exists() && cur.data().rev > st.rev) return cur.data(); // 그사이 다른 기기가 올렸다
        tx.set(ref, { json, rev, device: String(S.deviceLabel() || '').slice(0, 40), app: VERSION_CODE, updatedAt: fb.serverTimestamp() });
        return null;
      });
      if (clash) { pushingRev = 0; conflict(clash); return; }
      st.rev = rev; st.dirty = JSON.stringify(Store.data) !== json; st.lastAt = rev; write();
      pushingRev = 0;
      S.status = 'idle'; S.error = ''; emit();
      if (st.dirty && S.auto) timer = setTimeout(() => push(), 1500);
    } catch (e) { pushingRev = 0; fail(e); }
  }

  function apply(r) {
    let keptMine = false;
    try {
      keptMine = Store.replaceFromSync(JSON.parse(r.json));
    } catch (e) { fail(e); return; }
    st.rev = r.rev; st.dirty = false; st.lastAt = Date.now(); write();
    S.status = 'idle'; S.error = ''; S.remote = null; emit();
    if (S.onApplied) S.onApplied();
    // 이 기기의 미니게임 최고 기록이 더 좋았으면 서버에도 올린다
    if (keptMine) Store.save();
  }

  function conflict(r) {
    S.status = 'conflict'; S.remote = { rev: r.rev, device: r.device || '' }; emit();
    if (S.onConflict) S.onConflict(S.remote);
  }

  function fail(err) {
    console.warn('동기화', err);
    const off = !navigator.onLine || (err && (err.code === 'unavailable' || err.code === 'failed-precondition'));
    S.status = off ? 'offline' : 'error';
    S.error = off ? '인터넷에 연결되면 다시 올립니다'
      : err && err.code === 'permission-denied' ? '서버 규칙이 동기화를 막고 있습니다 (firestore.rules 의 users 규칙 확인)'
        : (err && err.message) || '동기화하지 못했습니다';
    emit();
  }

  function read() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  function write() { localStorage.setItem(KEY, JSON.stringify(st)); }
  function emit() { listeners.forEach((fn) => fn()); }

  window.addEventListener('online', () => { if (watching && st.dirty && S.status !== 'conflict') push(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && watching && S.status !== 'conflict') S.syncNow(); });

  return S;
})();
