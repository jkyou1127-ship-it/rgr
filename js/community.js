/* BEATLOG 계정 · 커뮤니티 (Firebase Auth + Firestore)
 * 설정은 js/config.js, 접근 규칙은 firestore.rules.
 *
 * 로그인: 처음엔 익명. 이메일+비밀번호 가입 / 로그인, 이메일 링크 로그인.
 * 익명 상태에서 가입하거나 링크로 로그인하면 같은 계정(uid)에 이메일을 붙여서 지금까지 쓴 글이 그대로 내 글로 남는다.
 *
 * posts/{id}: uid, nick, category, game, title, body, attach?, createdAt, likes[uid], commentCount
 * posts/{id}/comments/{id}: uid, nick, text, createdAt
 */
const Community = (() => {
  const SDK = 'https://www.gstatic.com/firebasejs/11.0.2/';
  const CATEGORIES = [['notice', '공지'], ['tip', '공략'], ['ask', '질문'], ['brag', '기록 자랑'], ['free', '자유']];
  // 관리자: 인증된 이 이메일로 로그인한 계정 (이메일 자체는 앱에 넣지 않고 SHA-256 만 둔다).
  // 서버에서는 firestore.rules 의 isAdmin() 이 같은 걸 검사한다.
  const ADMIN_HASH = 'c6afec76c663b9bd88d682558545d5379d76314772e18818f871876d04c49009';
  const RESERVED_NICKS = ['cupompu']; // 관리자만 쓸 수 있는 닉네임
  const PAGE = 50;

  const LINK_EMAIL = 'beatlog.linkEmail';
  const CONTINUE_URL = 'https://jkyou1127-ship-it.github.io/rgr/';

  let fb = null;          // 불러온 SDK 함수들
  let db = null;
  let auth = null;
  let unsub = null;
  let ready = null;       // ensure() 가 한 번만 돌게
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
    posts: [],

    get nick() { return localStorage.getItem('beatlog.nick') || ''; },
    /** 관리자 전용 닉네임(cupompu)은 관리자만 */
    nickAllowed(n) { return C.isAdmin || !RESERVED_NICKS.includes(String(n || '').trim().toLowerCase()); },
    set nick(v) { localStorage.setItem('beatlog.nick', String(v).trim().slice(0, 20)); },

    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** 동기화(js/sync.js)가 쓰는 SDK · DB */
    _fs() { if (!db) throw new Error('서버에 연결되지 않았습니다'); return { fb, db }; },

    /** Firebase 를 불러오고 로그인 상태를 잡는다(없으면 익명 로그인). 여러 번 불러도 한 번만 돈다. */
    ensure() {
      if (!C.configured) return Promise.reject(new Error('서버 설정이 없습니다'));
      if (!ready) {
        ready = (async () => {
          const [app, a, fs] = await Promise.all([
            import(`${SDK}firebase-app.js`), import(`${SDK}firebase-auth.js`), import(`${SDK}firebase-firestore.js`),
          ]);
          fb = { ...a, ...fs };
          const fapp = app.getApps().length ? app.getApp() : app.initializeApp(FIREBASE_CONFIG);
          db = fs.getFirestore(fapp);
          auth = a.getAuth(fapp);
          a.useDeviceLanguage(auth);
          await new Promise((res) => {
            let first = true;
            a.onAuthStateChanged(auth, (u) => {
              setUser(u);
              if (first) { first = false; res(); }
            });
          });
          if (!auth.currentUser) setUser((await a.signInAnonymously(auth)).user);
        })();
        ready.catch(() => { ready = null; });
      }
      return ready;
    },

    /** 처음 커뮤니티 탭을 열 때 부른다. */
    async start() {
      // 한 번만 시도한다. 실패하면 retry() 로 다시.
      if (!C.configured || C.status !== 'off') return;
      C.status = 'connecting'; emit();
      try {
        await C.ensure();
        const q = fb.query(fb.collection(db, 'posts'), fb.orderBy('createdAt', 'desc'), fb.limit(PAGE));
        unsub = fb.onSnapshot(q, (snap) => {
          C.posts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          C.status = 'ready'; emit();
        }, (err) => fail(err));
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
        await fb.sendSignInLinkToEmail(auth, email, { url: CONTINUE_URL, handleCodeInApp: true });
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
      const cur = auth.currentUser;
      let user;
      try {
        if (cur && cur.isAnonymous) {
          try {
            user = (await fb.linkWithCredential(cur, fb.EmailAuthProvider.credentialWithLink(email, url))).user;
          } catch (e) {
            // 이미 가입된 이메일이면 그 계정으로 로그인한다
            if (e && (e.code === 'auth/email-already-in-use' || e.code === 'auth/credential-already-in-use' || e.code === 'auth/provider-already-linked')) {
              user = (await fb.signInWithEmailLink(auth, email, url)).user;
            } else throw e;
          }
        } else user = (await fb.signInWithEmailLink(auth, email, url)).user;
      } catch (e) { throw authError(e); }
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
        await fb.deleteDoc(d.ref);
      }
      // 동기화를 멈추고 계정에 올린 기록을 지운 뒤 계정을 없앤다(계정이 먼저 없어지면 규칙상 문서를 못 지운다).
      // 계정 삭제가 실패하면 동기화를 다시 켜서 기록을 다시 올린다.
      if (typeof Sync !== 'undefined') Sync.authChanged(null);
      await fb.deleteDoc(fb.doc(db, 'users', u.uid)).catch(() => {});
      try {
        await fb.deleteUser(u);
      } catch (e) {
        if (typeof Sync !== 'undefined') Sync.authChanged(C.user);
        throw authError(e);
      }
      localStorage.removeItem('beatlog.nick');
      if (typeof Sync !== 'undefined') Sync.forget();
      setUser((await fb.signInAnonymously(auth)).user);
    },

    retry() { C.stop(); C.status = 'off'; C.error = ''; return C.start(); },

    stop() { if (unsub) unsub(); unsub = null; },

    async createPost({ category, game, title, body, attach }) {
      need();
      if (!C.nickAllowed(C.nick)) throw new Error('운영자 닉네임은 쓸 수 없습니다. 설정에서 닉네임을 바꿔 주세요');
      if (category === 'notice' && !C.isAdmin) throw new Error('공지는 관리자만 쓸 수 있습니다');
      const doc = {
        uid: C.uid, nick: C.nick || '익명', category, game, title, body,
        createdAt: fb.serverTimestamp(), likes: [], commentCount: 0,
      };
      if (attach) doc.attach = attach.slice(0, 2000);
      if (C.isAdmin) doc.admin = true;
      await fb.addDoc(fb.collection(db, 'posts'), doc);
    },

    async removePost(id) { need(); await fb.deleteDoc(fb.doc(db, 'posts', id)); },

    async toggleLike(post) {
      need();
      const liked = (post.likes || []).includes(C.uid);
      await fb.updateDoc(fb.doc(db, 'posts', post.id), { likes: liked ? fb.arrayRemove(C.uid) : fb.arrayUnion(C.uid) });
    },

    async comments(postId) {
      need();
      const q = fb.query(fb.collection(db, 'posts', postId, 'comments'), fb.orderBy('createdAt', 'asc'), fb.limit(200));
      return (await fb.getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async addComment(postId, text) {
      need();
      if (!C.nickAllowed(C.nick)) throw new Error('운영자 닉네임은 쓸 수 없습니다. 설정에서 닉네임을 바꿔 주세요');
      const c = { uid: C.uid, nick: C.nick || '익명', text, createdAt: fb.serverTimestamp() };
      if (C.isAdmin) c.admin = true;
      await fb.addDoc(fb.collection(db, 'posts', postId, 'comments'), c);
      await fb.updateDoc(fb.doc(db, 'posts', postId), { commentCount: fb.increment(1) });
    },

    async removeComment(postId, commentId) {
      need();
      await fb.deleteDoc(fb.doc(db, 'posts', postId, 'comments', commentId));
      await fb.updateDoc(fb.doc(db, 'posts', postId), { commentCount: fb.increment(-1) });
    },
  };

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
