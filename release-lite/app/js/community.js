/* BEATLOG 계정 · 커뮤니티 (Firebase Auth + Firestore)
 * 설정은 js/config.js, 접근 규칙은 firestore.rules.
 *
 * 로그인: 처음엔 익명. 이메일+비밀번호 가입 / 로그인, 이메일 링크 로그인.
 * 익명 상태에서 가입하거나 링크로 로그인하면 같은 계정(uid)에 이메일을 붙여서 지금까지 쓴 글이 그대로 내 글로 남는다.
 *
 * posts/{id}: uid, nick, main?, category, game, title, body, attach?, photo?, createdAt, likes[uid], commentCount
 *   main: 닉네임 옆 배지 = 최근 30일 가장 많이 한 게임 이름 (글 쓸 때 정해진다)
 * postPhotos/{글 id}: uid, data(base64 JPEG), type, createdAt — 글에 붙인 성과 사진. 누구나 읽는다
 * posts/{id}/comments/{id}: uid, nick, main?, text, createdAt
 */
const Community = (() => {
  const SDK = 'https://www.gstatic.com/firebasejs/11.0.2/';
  const CATEGORIES = [['notice', '공지'], ['tip', '공략'], ['ask', '질문'], ['brag', '기록 자랑'], ['theme', '테마'], ['free', '자유']];
  // 관리자: 인증된 이 이메일로 로그인한 계정 (이메일 자체는 앱에 넣지 않고 SHA-256 만 둔다).
  // 서버에서는 firestore.rules 의 isAdmin() 이 같은 걸 검사한다.
  const ADMIN_HASH = 'c6afec76c663b9bd88d682558545d5379d76314772e18818f871876d04c49009';
  const RESERVED_NICKS = ['cupompu']; // 이 글자가 들어간 닉네임은 관리자만
  const PAGE = 50;

  const LINK_EMAIL = 'beatlog.linkEmail';
  const CONTINUE_URL = 'https://jkyou1127-ship-it.github.io/rgr/';

  let fb = null;          // 불러온 SDK 함수들
  const photoUrls = new Map(); // 글 사진 id → Promise<주소>
  let db = null;
  let auth = null;
  let unsub = null;
  let ready = null;       // ensure() 가 한 번만 돌게
  let booted = null;      // boot() 가 한 번만 돌게
  const CACHE = 'beatlog.postsCache';
  const listeners = new Set();

  const C = {
    CATEGORIES,
    configured: typeof FIREBASE_CONFIG !== 'undefined' && !!FIREBASE_CONFIG,
    status: 'off',        // off | connecting | ready | error
    error: '',
    uid: '',
    isAdmin: false,
    user: null,           // { uid, email, anon, verified }
    authReady: false,
    posts: loadCache(),   // 지난번에 본 글 (서버에서 새로 받기 전까지 바로 보여 준다)
    fromCache: true,
    serverOk: false,      // 서버에서 글을 한 번이라도 받았는지
    warn: '',
    /** 서버 점검 상태 { maintenance, message, at } (관리자가 켜고 끈다) */
    maint: loadMaint(),
    get maintOn() { return !!(C.maint && C.maint.maintenance); },

    /** 닉네임: 기록(prefs.nick)에 있어서 이메일 로그인하면 기기끼리 동기화된다 */
    get nick() {
      const p = typeof Store !== 'undefined' && Store.data && Store.data.prefs;
      return (p && p.nick) || localStorage.getItem('beatlog.nick') || '';
    },
    /** 관리자 전용 닉네임(cupompu)은 관리자만 */
    nickAllowed(n) { const v = String(n || '').toLowerCase(); return C.isAdmin || !RESERVED_NICKS.some((r) => v.includes(r)); },
    /** 관리자 표시: 관리자 계정이고 닉네임에 cupompu 가 들어갈 때만. 표시가 없어도 관리자 기능은 그대로 쓴다. */
    get showAdminBadge() { const v = C.nick.toLowerCase(); return C.isAdmin && RESERVED_NICKS.some((r) => v.includes(r)); },
    set nick(v) {
      const n = String(v).trim().slice(0, 20);
      localStorage.setItem('beatlog.nick', n);
      if (typeof Store !== 'undefined' && Store.data && Store.data.prefs && Store.data.prefs.nick !== n) { Store.data.prefs.nick = n; Store.save(); }
    },

    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** 동기화(js/sync.js)가 쓰는 SDK · DB */
    _fs() { if (!db) throw new Error('서버에 연결되지 않았습니다'); return { fb, db }; },

    /** Firebase 를 불러오고 로그인 상태를 잡는다(없으면 익명 로그인). 여러 번 불러도 한 번만 돈다. */
    /** Firebase SDK 를 불러오고 앱 · DB 만 준비한다(로그인 없음). 앱을 켤 때 미리 불러 둔다. */
    boot() {
      if (!C.configured) return Promise.reject(new Error('서버 설정이 없습니다'));
      if (!booted) {
        booted = (async () => {
          const [app, a, fs] = await Promise.all([
            import(`${SDK}firebase-app.js`), import(`${SDK}firebase-auth.js`), import(`${SDK}firebase-firestore.js`),
          ]);
          fb = { ...a, ...fs };
          const fapp = app.getApps().length ? app.getApp() : app.initializeApp(FIREBASE_CONFIG);
          // 한 번 받은 글은 기기에 저장해 두고 다음엔 바로 보여 준다(되면). 안 되는 환경이면 기본값으로.
          try {
            db = fs.initializeFirestore(fapp, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) }, FIRESTORE_DB);
          } catch (e) { db = fs.getFirestore(fapp, FIRESTORE_DB); }
          auth = a.getAuth(fapp);
          a.useDeviceLanguage(auth);
          watchMaint();
        })();
        booted.catch(() => { booted = null; });
      }
      return booted;
    },

    /** 로그인 상태까지 잡는다(없으면 익명 로그인). 여러 번 불러도 한 번만 돈다. */
    ensure() {
      if (!C.configured) return Promise.reject(new Error('서버 설정이 없습니다'));
      if (!ready) {
        ready = (async () => {
          await C.boot();
          await new Promise((res) => {
            let first = true;
            fb.onAuthStateChanged(auth, (u) => {
              setUser(u);
              if (first) { first = false; res(); }
            });
          });
          if (!auth.currentUser) setUser((await fb.signInAnonymously(auth)).user);
        })();
        ready.catch(() => { ready = null; });
      }
      return ready;
    },

    /** 처음 커뮤니티 탭을 열 때 부른다. 글은 로그인을 기다리지 않고 바로 받는다(누구나 읽을 수 있다). */
    async start() {
      // 한 번만 시도한다. 실패하면 retry() 로 다시.
      if (!C.configured || C.status !== 'off') return;
      C.status = 'connecting'; emit();
      try {
        await C.boot();
        const q = fb.query(fb.collection(db, 'posts'), fb.orderBy('createdAt', 'desc'), fb.limit(PAGE));
        // 서버에서 한 번도 못 받으면(데이터베이스가 없거나 막힘) 알려 준다. 기기에 남은 것만 보이면 다른 사람 글이 안 보인다.
        const warnTimer = setTimeout(() => { if (!C.serverOk) { C.warn = '서버에서 글을 받지 못하고 있어요. 지금 보이는 건 이 기기에 남아 있던 글이에요.'; emit(); } }, 12000);
        unsub = fb.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
          C.posts = snap.docs.map((d) => ({ id: d.id, ...d.data(), pending: d.metadata.hasPendingWrites }));
          if (!snap.metadata.fromCache) { C.serverOk = true; C.warn = ''; clearTimeout(warnTimer); C.fromCache = false; saveCache(C.posts.filter((p) => !p.pending)); }
          if (C.uid) C.status = 'ready';
          emit();
        }, (err) => { clearTimeout(warnTimer); fail(err); });
        await C.ensure(); // 글쓰기 · 좋아요에 필요
        C.status = 'ready'; emit();
      } catch (err) { fail(err); }
    },

    /* ----- 계정 ----- */

    /** 이메일 + 비밀번호로 가입. 익명 상태면 그 계정에 이메일을 붙인다. */
    async signUp(email, password) {
      await C.ensure();
      const cur = auth.currentUser;
      let user;
      try {
        if (cur && cur.isAnonymous) user = (await fb.linkWithCredential(cur, fb.EmailAuthProvider.credential(email, password))).user;
        else user = (await fb.createUserWithEmailAndPassword(auth, email, password)).user;
      } catch (e) { throw authError(e); }
      setUser(user);
      // 인증 메일은 실패해도 가입은 됐다. 실패하면 설정 > 계정에서 다시 보낼 수 있다.
      try { await C.sendVerification(); } catch (e) { console.warn('인증 메일', e); C.verifyError = e.message; emit(); }
    },

    verifyError: '',

    /** 인증 메일 (다시) 보내기. 돌아올 주소가 Firebase 승인된 도메인에 없으면 주소 없이 한 번 더 보낸다. */
    async sendVerification() {
      await C.ensure();
      const u = auth.currentUser;
      if (!u || u.isAnonymous) throw new Error('로그인한 계정이 없습니다');
      try {
        await fb.sendEmailVerification(u, { url: CONTINUE_URL });
      } catch (e) {
        if (e && (e.code === 'auth/unauthorized-continue-uri' || e.code === 'auth/invalid-continue-uri')) {
          try { await fb.sendEmailVerification(u); } catch (e2) { throw authError(e2); }
        } else throw authError(e);
      }
      C.verifyError = '';
    },

    /** 메일에서 인증 링크를 누른 뒤 상태 새로 받기 */
    async refreshUser() {
      await C.ensure();
      const u = auth.currentUser;
      if (!u) return;
      await u.reload();
      if (u.emailVerified) await u.getIdToken(true);
      setUser(auth.currentUser);
    },

    async signIn(email, password) {
      await C.ensure();
      try { setUser((await fb.signInWithEmailAndPassword(auth, email, password)).user); } catch (e) { throw authError(e); }
    },

    async resetPassword(email) {
      await C.ensure();
      try { await fb.sendPasswordResetEmail(auth, email, { url: CONTINUE_URL }); } catch (e) { throw authError(e); }
    },

    /** 로그인 링크를 메일로 보낸다. 메일의 링크를 누르면(또는 앱에 붙여 넣으면) 로그인된다. */
    async sendLink(email) {
      await C.ensure();
      try {
        // 앱(APK · exe)에서 보낸 링크는 브라우저에서 열려도 앱으로 넘겨주도록 표시해 둔다 (js/app.js handleLinkOnStart)
        const from = window.beatlogAndroid ? 'android' : window.beatlogDesktop ? 'desktop' : '';
        await fb.sendSignInLinkToEmail(auth, email, { url: from ? `${CONTINUE_URL}?from=${from}` : CONTINUE_URL, handleCodeInApp: true });
      } catch (e) { throw authError(e); }
      localStorage.setItem(LINK_EMAIL, email);
    },

    /** 주소가 로그인 링크인지. Firebase 를 불러오기 전에도 쓸 수 있게 간단히 본다. */
    isLink(url) { return /[?&]mode=signIn\b/.test(url) && /[?&]oobCode=/.test(url); },

    /** 링크 메일을 보낸 이메일 (같은 기기에서 열면 다시 묻지 않는다) */
    get linkEmail() { return localStorage.getItem(LINK_EMAIL) || ''; },

    async completeLink(url, email) {
      await C.ensure();
      if (!fb.isSignInWithEmailLink(auth, url)) throw new Error('로그인 링크가 아닙니다. 메일에 있는 링크 주소 전체를 붙여 넣어 주세요');
      // 링크(oobCode)는 한 번만 쓸 수 있다. 익명 계정에 붙이기를 먼저 시도하면 이미 가입된 이메일일 때
      // 그 시도에서 링크가 소모되어 로그인까지 실패할 수 있어서, 항상 바로 로그인한다.
      let user;
      try { user = (await fb.signInWithEmailLink(auth, email.trim(), url.trim())).user; } catch (e) { throw authError(e); }
      localStorage.removeItem(LINK_EMAIL);
      setUser(user);
    },

    async signOut() {
      await C.ensure();
      await fb.signOut(auth);
      // 커뮤니티는 계속 읽고 쓸 수 있게 다시 익명으로
      setUser((await fb.signInAnonymously(auth)).user);
    },

    /** 계정 삭제: 내가 쓴 글을 지우고 계정을 없앤다. 오래전에 로그인했으면 다시 로그인하라고 한다. */
    async deleteAccount() {
      await C.ensure();
      const u = auth.currentUser;
      if (!u || u.isAnonymous) throw new Error('로그인한 계정이 없습니다');
      const mine = await fb.getDocs(fb.query(fb.collection(db, 'posts'), fb.where('uid', '==', u.uid), fb.limit(500)));
      for (const d of mine.docs) {
        const cs = await fb.getDocs(fb.collection(db, 'posts', d.id, 'comments'));
        for (const c of cs.docs) { if (c.data().uid === u.uid) await fb.deleteDoc(c.ref).catch(() => {}); }
        if (d.data().photo) await fb.deleteDoc(fb.doc(db, 'postPhotos', d.id)).catch(() => {});
        await fb.deleteDoc(d.ref);
      }
      // 동기화를 멈추고 계정에 올린 기록을 지운 뒤 계정을 없앤다(계정이 먼저 없어지면 규칙상 문서를 못 지운다).
      // 계정 삭제가 실패하면 동기화를 다시 켜서 기록을 다시 올린다.
      if (typeof Sync !== 'undefined') Sync.authChanged(null);
      const photos = await fb.getDocs(fb.collection(db, 'users', u.uid, 'photos')).catch(() => null);
      if (photos) for (const p of photos.docs) await fb.deleteDoc(p.ref).catch(() => {});
      await fb.deleteDoc(fb.doc(db, 'users', u.uid)).catch(() => {});
      try {
        await fb.deleteUser(u);
      } catch (e) {
        if (typeof Sync !== 'undefined') Sync.authChanged(C.user);
        throw authError(e);
      }
      localStorage.removeItem('beatlog.nick');
      if (typeof Store !== 'undefined' && Store.data && Store.data.prefs) { Store.data.prefs.nick = ''; Store.save(); }
      if (typeof Sync !== 'undefined') Sync.forget();
      setUser((await fb.signInAnonymously(auth)).user);
    },

    retry() { C.stop(); C.status = 'off'; C.error = ''; C.warn = ''; return C.start(); },

    stop() { if (unsub) unsub(); unsub = null; },

    /** 닉네임 옆 '주로 하는 게임' 배지 (app.js 가 정해 준다). 서버 규칙이 아직 옛것이면 하루 동안 빼고 쓴다 */
    mainBadge: null,
    _withMain(obj) {
      const until = Number(localStorage.getItem('beatlog.noMain') || 0);
      const m = C.mainBadge && Date.now() > until ? String(C.mainBadge() || '').slice(0, 20) : '';
      if (m) obj.main = m;
      return obj;
    },
    async _retryNoMain(obj, write) {
      try { return await write(); } catch (e) {
        if (!obj.main || !(e.code === 'permission-denied' || /서버에 저장되지 않았습니다/.test(e.message || ''))) throw e;
        localStorage.setItem('beatlog.noMain', String(Date.now() + 86400000));
        delete obj.main;
        return write();
      }
    },

    async createPost({ category, game, title, body, attach, photo }) {
      need();
      if (C.maintOn && !C.isAdmin) throw new Error('서버 점검 중이라 지금은 글을 쓸 수 없어요');
      if (!C.nickAllowed(C.nick)) throw new Error('운영자 닉네임은 쓸 수 없습니다. 설정에서 닉네임을 바꿔 주세요');
      if (category === 'notice' && !C.showAdminBadge) throw new Error('공지는 관리자 표시가 있을 때(닉네임에 cupompu)만 쓸 수 있습니다');
      const doc = C._withMain({
        uid: C.uid, nick: C.nick || '익명', category, game, title, body,
        createdAt: fb.serverTimestamp(), likes: [], commentCount: 0,
      });
      if (attach) doc.attach = attach.slice(0, 2000);
      if (C.showAdminBadge) doc.admin = true;
      // 서버가 받지 않으면 SDK 는 오류 없이 계속 기다린다. 15초 안에 저장 확인이 없으면 실패로 알린다.
      if (!photo) {
        await C._retryNoMain(doc, async () => {
          const ref = fb.doc(fb.collection(db, 'posts'));
          try { await withTimeout(fb.setDoc(ref, doc), 15000); } catch (e) { fb.deleteDoc(ref).catch(() => {}); throw e; }
        });
        return;
      }
      // 사진이 있으면 글과 사진(postPhotos/{글 id})을 한 번에 쓴다. 둘 중 하나만 올라가는 일이 없다.
      doc.photo = true;
      await C._retryNoMain(doc, async () => {
        const ref = fb.doc(fb.collection(db, 'posts'));
        const pref = fb.doc(db, 'postPhotos', ref.id);
        const batch = fb.writeBatch(db);
        batch.set(ref, doc);
        batch.set(pref, { uid: C.uid, data: photo.data, type: photo.type, createdAt: fb.serverTimestamp() });
        try { await withTimeout(batch.commit(), 30000); } catch (e) { fb.deleteDoc(pref).catch(() => {}); fb.deleteDoc(ref).catch(() => {}); throw e; }
      });
    },

    /** 글에 붙은 사진 (한 번 받으면 기억해 둔다) → 화면에 띄울 주소 */
    async postPhoto(id) {
      if (photoUrls.has(id)) return photoUrls.get(id);
      const job = (async () => {
        await C.ensure();
        const snap = await fb.getDoc(fb.doc(db, 'postPhotos', id));
        if (!snap.exists()) return '';
        const d = snap.data();
        return URL.createObjectURL(Photos.fromB64(d.data, d.type));
      })().catch(() => { photoUrls.delete(id); return ''; });
      photoUrls.set(id, job);
      return job;
    },

    async removePost(id) {
      need();
      await fb.deleteDoc(fb.doc(db, 'postPhotos', id)).catch(() => {}); // 사진이 없거나 남의 글이면 그냥 넘어간다
      await fb.deleteDoc(fb.doc(db, 'posts', id));
    },

    async toggleLike(post) {
      need();
      const liked = (post.likes || []).includes(C.uid);
      await fb.updateDoc(fb.doc(db, 'posts', post.id), { likes: liked ? fb.arrayRemove(C.uid) : fb.arrayUnion(C.uid) });
    },

    async comments(postId) {
      await C.boot();
      const q = fb.query(fb.collection(db, 'posts', postId, 'comments'), fb.orderBy('createdAt', 'asc'), fb.limit(200));
      return (await fb.getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async addComment(postId, text) {
      need();
      if (C.maintOn && !C.isAdmin) throw new Error('서버 점검 중이라 지금은 댓글을 쓸 수 없어요');
      if (!C.nickAllowed(C.nick)) throw new Error('운영자 닉네임은 쓸 수 없습니다. 설정에서 닉네임을 바꿔 주세요');
      const c = C._withMain({ uid: C.uid, nick: C.nick || '익명', text, createdAt: fb.serverTimestamp() });
      if (C.showAdminBadge) c.admin = true;
      await C._retryNoMain(c, () => withTimeout(fb.addDoc(fb.collection(db, 'posts', postId, 'comments'), c), 15000));
      await fb.updateDoc(fb.doc(db, 'posts', postId), { commentCount: fb.increment(1) });
    },

    /* ---------- 모두의 오락실 ---------- */
    /* 테마 게시판 글만 (라이트 버전 '테마 받기'). 정렬은 받아서 한다 (색인 없이 되게) */
    themes: [],
    themesStatus: 'off', // off | loading | ready | error
    async loadThemes() {
      C.themesStatus = 'loading'; emit();
      try {
        await C.boot();
        const snap = await fb.getDocs(fb.query(fb.collection(db, 'posts'), fb.where('category', '==', 'theme'), fb.limit(200)));
        C.themes = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0));
        C.themesStatus = 'ready';
      } catch (e) { C.themesStatus = 'error'; C.themesError = e.message; }
      emit();
      return C.themes;
    },

    arcades: loadArcades(),   // [{ id, name }]
    arcadesLoaded: false,
    async loadArcades() {
      if (C.arcadesLoaded) return C.arcades;
      await C.boot();
      const snap = await fb.getDocs(fb.query(fb.collection(db, 'arcades'), fb.limit(1000)));
      C.arcades = snap.docs.map((d) => ({ id: d.id, name: d.data().name })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      C.arcadesLoaded = true;
      try { localStorage.setItem('beatlog.arcadesCache', JSON.stringify(C.arcades)); } catch (e) { /* 괜찮다 */ }
      emit();
      return C.arcades;
    },
    arcadeId: (name) => encodeURIComponent(String(name).toLowerCase().replace(/\s+/g, '')).replace(/\./g, '%2E').slice(0, 300) || 'x',
    /** 모두의 오락실에 올린다. 이미 있으면 그대로 둔다. */
    async shareArcade(name) {
      name = String(name).trim().slice(0, 40);
      if (!name) return;
      await C.ensure();
      if (C.maintOn && !C.isAdmin) throw new Error('서버 점검 중이라 지금은 올릴 수 없어요');
      const id = C.arcadeId(name);
      if (C.arcades.some((a) => a.id === id)) return;
      const ref = fb.doc(db, 'arcades', id);
      const cur = await fb.getDoc(ref);
      if (!cur.exists()) await withTimeout(fb.setDoc(ref, { name, uid: C.uid, createdAt: fb.serverTimestamp() }), 15000);
      if (!C.arcades.some((a) => a.id === id)) C.arcades = [...C.arcades, { id, name: cur.exists() ? cur.data().name : name }].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      emit();
    },
    /** 관리자: 모두의 오락실에서 지운다 (각자 저장한 목록은 그대로) */
    async removeArcade(id) {
      await C.ensure();
      if (!C.isAdmin) throw new Error('관리자만 지울 수 있습니다');
      await withTimeout(fb.deleteDoc(fb.doc(db, 'arcades', id)), 15000);
      C.arcades = C.arcades.filter((a) => a.id !== id);
      emit();
    },

    /* ---------- 게임 신청 · 승인 ---------- */
    games: loadJson('beatlog.gamesCache', []),   // 승인된 게임 [{ id, name, platform }]
    gamesLoaded: false,
    pending: [],                                  // 관리자: 승인 기다리는 신청
    gameDocId: (platform, name) => `${platform}_${C.arcadeId(name)}`,
    async loadGames() {
      await C.boot();
      const snap = await fb.getDocs(fb.query(fb.collection(db, 'games'), fb.where('status', '==', 'approved'), fb.limit(500)));
      C.games = snap.docs.map((d) => ({ id: d.id, name: d.data().name, platform: d.data().platform }));
      C.gamesLoaded = true;
      try { localStorage.setItem('beatlog.gamesCache', JSON.stringify(C.games)); } catch (e) { /* 괜찮다 */ }
      emit();
      return C.games;
    },
    /** 정식 게임으로 신청. 결과: 'sent' | 'pending'(이미 신청됨) | 'approved'(이미 정식) */
    async requestGame(name, platform) {
      name = String(name).trim().slice(0, 40);
      await C.ensure();
      if (C.maintOn && !C.isAdmin) throw new Error('서버 점검 중이라 지금은 신청할 수 없어요');
      const ref = fb.doc(db, 'games', C.gameDocId(platform, name));
      const cur = await fb.getDoc(ref);
      if (cur.exists()) return cur.data().status === 'approved' ? 'approved' : 'pending';
      await withTimeout(fb.setDoc(ref, { name, platform, uid: C.uid, status: 'pending', createdAt: fb.serverTimestamp() }), 15000);
      return 'sent';
    },
    async loadPending() {
      if (!C.isAdmin) return [];
      await C.boot();
      const snap = await fb.getDocs(fb.query(fb.collection(db, 'games'), fb.where('status', '==', 'pending'), fb.limit(200)));
      C.pending = snap.docs.map((d) => ({ id: d.id, name: d.data().name, platform: d.data().platform }));
      emit();
      return C.pending;
    },
    async approveGame(id, name) {
      if (!C.isAdmin) throw new Error('관리자만 승인할 수 있습니다');
      await withTimeout(fb.updateDoc(fb.doc(db, 'games', id), { status: 'approved', name: String(name).trim().slice(0, 40) }), 15000);
      C.pending = C.pending.filter((g) => g.id !== id);
      await C.loadGames();
    },
    async rejectGame(id) {
      if (!C.isAdmin) throw new Error('관리자만 거절할 수 있습니다');
      await withTimeout(fb.deleteDoc(fb.doc(db, 'games', id)), 15000);
      C.pending = C.pending.filter((g) => g.id !== id);
      emit();
    },

    /** 관리자: 서버 점검 켜기 · 끄기 */
    async setMaint(on, message = '') {
      await C.ensure();
      if (!C.isAdmin) throw new Error('관리자만 바꿀 수 있습니다');
      await withTimeout(fb.setDoc(fb.doc(db, 'config', 'status'), { maintenance: !!on, message: String(message).slice(0, 200), updatedAt: fb.serverTimestamp() }), 15000);
    },

    async removeComment(postId, commentId) {
      need();
      await fb.deleteDoc(fb.doc(db, 'posts', postId, 'comments', commentId));
      await fb.updateDoc(fb.doc(db, 'posts', postId), { commentCount: fb.increment(-1) });
    },
  };

  /** 서버 점검 상태를 지켜본다. 마지막 값은 기기에 남겨 두고 켤 때 바로 보여 준다. */
  function watchMaint() {
    try {
      fb.onSnapshot(fb.doc(db, 'config', 'status'), (snap) => {
        const d = snap.exists() ? snap.data() : null;
        C.maint = d ? { maintenance: !!d.maintenance, message: d.message || '', at: d.updatedAt && d.updatedAt.toMillis ? d.updatedAt.toMillis() : Date.now() } : null;
        try { localStorage.setItem('beatlog.maint', JSON.stringify(C.maint)); } catch (e) { /* 괜찮다 */ }
        emit();
      }, () => { /* 못 읽어도 앱은 그대로 */ });
    } catch (e) { /* 무시 */ }
  }
  function loadJson(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
  function loadArcades() { try { return JSON.parse(localStorage.getItem('beatlog.arcadesCache') || '[]'); } catch (e) { return []; } }
  function loadMaint() { try { return JSON.parse(localStorage.getItem('beatlog.maint') || 'null'); } catch (e) { return null; } }

  /** 지난번 글 목록을 기기에 저장해 두었다가 바로 보여 준다 (createdAt 은 ms 로) */
  function saveCache(posts) {
    try {
      localStorage.setItem(CACHE, JSON.stringify(posts.slice(0, PAGE).map((p) => ({ ...p, createdAt: p.createdAt && p.createdAt.toMillis ? p.createdAt.toMillis() : null }))));
    } catch (e) { /* 저장 못 해도 괜찮다 */ }
  }
  function loadCache() {
    try {
      return JSON.parse(localStorage.getItem(CACHE) || '[]').map((p) => ({ ...p, createdAt: p.createdAt ? { toDate: () => new Date(p.createdAt), toMillis: () => p.createdAt } : null }));
    } catch (e) { return []; }
  }

  function setUser(u) {
    C.user = u ? { uid: u.uid, email: u.email || '', anon: u.isAnonymous, verified: !!u.emailVerified } : null;
    C.uid = u ? u.uid : '';
    C.authReady = true;
    C.isAdmin = false;
    checkAdmin(u);
    if (typeof Sync !== 'undefined') Sync.authChanged(C.user);
    emit();
  }

  async function checkAdmin(u) {
    if (!u || u.isAnonymous || !u.emailVerified || !u.email || !(window.crypto && crypto.subtle)) return;
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(u.email.trim().toLowerCase()));
    const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (hex === ADMIN_HASH && auth.currentUser && auth.currentUser.uid === u.uid) { C.isAdmin = true; emit(); }
  }

  const AUTH_MSG = {
    'auth/invalid-email': '이메일 주소 형식이 맞지 않습니다',
    'auth/missing-email': '이메일을 입력해 주세요',
    'auth/email-already-in-use': '이미 가입된 이메일입니다. 로그인해 주세요',
    'auth/credential-already-in-use': '이미 다른 계정에 쓰인 이메일입니다',
    'auth/weak-password': '비밀번호는 6자 이상으로 해 주세요',
    'auth/missing-password': '비밀번호를 입력해 주세요',
    'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않습니다',
    'auth/wrong-password': '이메일 또는 비밀번호가 맞지 않습니다',
    'auth/user-not-found': '이메일 또는 비밀번호가 맞지 않습니다',
    'auth/user-disabled': '사용이 정지된 계정입니다',
    'auth/too-many-requests': '시도가 너무 많습니다. 잠시 뒤에 다시 해 주세요',
    'auth/invalid-action-code': '링크가 만료됐거나 이미 쓴 링크입니다. 다시 보내 주세요',
    'auth/expired-action-code': '링크가 만료됐습니다. 다시 보내 주세요',
    'auth/requires-recent-login': '보안을 위해 로그아웃 후 다시 로그인한 다음 해 주세요',
    'auth/operation-not-allowed': 'Firebase 콘솔에서 이 로그인 방법이 꺼져 있습니다',
    'auth/unauthorized-continue-uri': 'Firebase 콘솔의 승인된 도메인에 웹 앱 주소가 없습니다',
    'auth/network-request-failed': '인터넷에 연결되지 않았습니다',
  };
  function authError(e) {
    const err = new Error((e && AUTH_MSG[e.code]) || (e && e.message) || '실패했습니다');
    err.code = e && e.code;
    return err;
  }

  function withTimeout(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('서버에 저장되지 않았습니다. 인터넷 연결을 확인해 주세요. 계속 이러면 운영자에게 알려 주세요(서버 데이터베이스 문제일 수 있어요)')), ms))]);
  }

  function need() { if (C.status !== 'ready' || !db) throw new Error('커뮤니티 서버에 연결되지 않았습니다'); }
  function emit() { listeners.forEach((fn) => fn()); }
  function fail(err) {
    console.warn('커뮤니티', err);
    C.status = 'error';
    C.error = err && err.code === 'auth/operation-not-allowed'
      ? 'Firebase 콘솔에서 익명 로그인을 켜 주세요'
      : (err && err.message) || '연결하지 못했습니다';
    emit();
  }

  return C;
})();
