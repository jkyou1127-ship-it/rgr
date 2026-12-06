/* 커뮤니티 서버(Firebase) 설정.
 *
 * 1. https://console.firebase.google.com 에서 프로젝트를 만든다.
 * 2. Authentication > 로그인 방법 > '익명' 사용 설정.
 * 3. Firestore Database 만들기 → 규칙 탭에 저장소의 firestore.rules 내용을 붙여 넣고 게시.
 * 4. 프로젝트 설정 > 내 앱 > 웹 앱 추가 → 나오는 firebaseConfig 값을 아래에 붙여 넣는다.
 *
 * 이 값은 웹 앱용 공개 식별자라 저장소에 넣어도 된다(접근 제어는 firestore.rules 가 한다).
 * 값을 null 로 두면 커뮤니티 탭에 '서버 설정 필요'가 보이고, 나머지 기능은 그대로 쓸 수 있다.
 */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAlKrPz1111JGf4Yp4u9k-M36xw37yEea4',
  authDomain: 'rdcmsg.firebaseapp.com',
  projectId: 'rdcmsg',
  storageBucket: 'rdcmsg.firebasestorage.app',
  messagingSenderId: '128434586042',
  appId: '1:128434586042:web:71dbb8d9f5ddebad669d83',
};
/** Firestore 데이터베이스 ID. 콘솔에서 만든 DB 의 ID 가 'default'(괄호 없음)라서 그 이름을 쓴다. '(default)' DB 로 옮기면 '(default)' 로. */
const FIRESTORE_DB = 'default';
