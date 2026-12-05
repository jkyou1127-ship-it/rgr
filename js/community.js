/* BEATLOG 커뮤니티 (Firebase: 익명 로그인 + Firestore)
 * 설정은 js/config.js, 접근 규칙은 firestore.rules.
 *
 * posts/{id}: uid, nick, category, game, title, body, attach?, createdAt, likes[uid], commentCount
 * posts/{id}/comments/{id}: uid, nick, text, createdAt
 */
const Community = (() => {
  const SDK = 'https://www.gstatic.com/firebasejs/11.0.2/';
  const CATEGORIES = [['tip', '공략'], ['ask', '질문'], ['brag', '기록 자랑'], ['free', '자유']];
  const PAGE = 50;

  let fb = null;          // 불러온 SDK 함수들
  let db = null;
  let unsub = null;
  const listeners = new Set();

  const C = {
    CATEGORIES,
    configured: typeof FIREBASE_CONFIG !== 'undefined' && !!FIREBASE_CONFIG,
    status: 'off',        // off | connecting | ready | error
    error: '',
    uid: '',
    posts: [],

    get nick() { return localStorage.getItem('beatlog.nick') || ''; },
    set nick(v) { localStorage.setItem('beatlog.nick', String(v).trim().slice(0, 20)); },

    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** 처음 커뮤니티 탭을 열 때 부른다. */
    async start() {
      // 한 번만 시도한다. 실패하면 retry() 로 다시.
      if (!C.configured || C.status !== 'off') return;
      C.status = 'connecting'; emit();
      try {
        const [app, auth, fs] = await Promise.all([
          import(`${SDK}firebase-app.js`), import(`${SDK}firebase-auth.js`), import(`${SDK}firebase-firestore.js`),
        ]);
        fb = { ...auth, ...fs };
        const fapp = app.initializeApp(FIREBASE_CONFIG);
        db = fs.getFirestore(fapp);
        const cred = await auth.signInAnonymously(auth.getAuth(fapp));
        C.uid = cred.user.uid;
        const q = fs.query(fs.collection(db, 'posts'), fs.orderBy('createdAt', 'desc'), fs.limit(PAGE));
        unsub = fs.onSnapshot(q, (snap) => {
          C.posts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          C.status = 'ready'; emit();
        }, (err) => fail(err));
      } catch (err) { fail(err); }
    },

    retry() { C.stop(); C.status = 'off'; C.error = ''; return C.start(); },

    stop() { if (unsub) unsub(); unsub = null; },

    async createPost({ category, game, title, body, attach }) {
      need();
      const doc = {
        uid: C.uid, nick: C.nick || '익명', category, game, title, body,
        createdAt: fb.serverTimestamp(), likes: [], commentCount: 0,
      };
      if (attach) doc.attach = attach.slice(0, 2000);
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
      await fb.addDoc(fb.collection(db, 'posts', postId, 'comments'), { uid: C.uid, nick: C.nick || '익명', text, createdAt: fb.serverTimestamp() });
      await fb.updateDoc(fb.doc(db, 'posts', postId), { commentCount: fb.increment(1) });
    },

    async removeComment(postId, commentId) {
      need();
      await fb.deleteDoc(fb.doc(db, 'posts', postId, 'comments', commentId));
      await fb.updateDoc(fb.doc(db, 'posts', postId), { commentCount: fb.increment(-1) });
    },
  };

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
