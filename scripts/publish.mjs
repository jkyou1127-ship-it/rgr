#!/usr/bin/env node
/* BEATLOG 배포 (ControlPad의 scripts/publish.sh와 같은 방식)
 *
 *   node scripts/publish.mjs "이번 버전에서 바뀐 점"          보통 빌드
 *   node scripts/publish.mjs --fix "고친 점"                 핫픽스: 이름을 HF년.월.일.시.분(한국 시간)으로 정해서 올린다
 *   node scripts/publish.mjs --rename "바뀐 점"              같은 코드로 이름만 고쳐 다시 올린다
 *
 * 채널은 release/ 하나다(알파 · 정식 구분 없음). 베타 기간(BEAT 13까지, 정식은 1.0부터)에는 js/version.js 의 BETA = true 였다. 2026-12-05 베타 종료.
 *
 * 보통 빌드 전에: js/version.js 의 VERSION_CODE 를 1 올리고, CODENAME(코드명) · BUILD(빌드 번호)를 정하고
 * (BEATLOG는 둘을 같게 하지 않는다), CHANGELOG 맨 위에 항목을 더한다.
 * 이 스크립트는 release/ 를 만들고 CHANGELOG.md 와 sw.js 의 sw-rev 를 맞춘다. 그다음 커밋 · 푸시한다.
 * 푸시하면 GitHub Actions가 APK(android.yml)와 Windows exe(windows.yml)를 빌드해 release/ 에 올린다.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (...p) => path.join(ROOT, ...p);
const VERSION_FILE = rel('js/version.js');

/** 앱에 들어가는 파일 (release/<채널>/app/ 에 복사되고 version.json 의 files 에 적힌다) */
const APP_FILES = () => [
  'index.html', 'manifest.webmanifest', 'css/style.css',
  ...fs.readdirSync(rel('js')).filter((f) => f.endsWith('.js')).sort().map((f) => `js/${f}`),
  ...fs.readdirSync(rel('icons')).sort().map((f) => `icons/${f}`),
];

function readVersion() {
  const src = fs.readFileSync(VERSION_FILE, 'utf8');
  return new vm.Script(`${src}\n;({ VERSION_CODE, CODENAME, BUILD, BETA, CHANGELOG })`).runInNewContext({});
}

/** 한국 시간 기준 핫픽스 이름: 빌드 번호 HF2026.12.05.21.39, 코드명 hf2612052139 (둘은 다르다) */
function hotfixNames(now = new Date()) {
  const k = new Date(now.getTime() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  const [Y, M, D, h, m] = [k.getUTCFullYear(), p(k.getUTCMonth() + 1), p(k.getUTCDate()), p(k.getUTCHours()), p(k.getUTCMinutes())];
  return { build: `HF${Y}.${M}.${D}.${h}.${m}`, codename: `hf${String(Y).slice(2)}${M}${D}${h}${m}`, date: `${Y}-${M}-${D}` };
}

function writeHotfixVersion(v, notes) {
  const hf = hotfixNames();
  const code = v.VERSION_CODE + 1;
  let src = fs.readFileSync(VERSION_FILE, 'utf8');
  src = src.replace(/const VERSION_CODE = \d+;/, `const VERSION_CODE = ${code};`)
    .replace(/const CODENAME = '[^']*';/, `const CODENAME = '${hf.codename}';`)
    .replace(/const BUILD = '[^']*';/, `const BUILD = '${hf.build}';`)
    .replace('const CHANGELOG = [\n', `const CHANGELOG = [\n  {\n    code: ${code},\n    version: '${hf.codename}',\n    build: '${hf.build}',\n    beta: ${!!v.BETA},\n    date: '${hf.date}',\n    notes: [\n      '핫픽스: ${notes.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ')}',\n    ],\n  },\n`);
  fs.writeFileSync(VERSION_FILE, src);
}

/**
 * PC 앱 본체(desktop/app-main.js · preload.js)를 release/desktop/ 에 둔다. PC 앱은 이것만 받아 본체를 바꾼다.
 * 본체가 바뀌었을 때만 번호(code)를 이번 VERSION_CODE 로 올린다. 받은 파일이 그 번호인지 확인하도록 app-main.js 안에도 적는다.
 */
function publishDesktop(dest, v) {
  const FILES = ['app-main.js', 'preload.js'];
  const MARK = /const BEATLOG_DESKTOP_FILE_CODE = \d+;/;
  const src = Object.fromEntries(FILES.map((f) => [f, fs.readFileSync(rel(`desktop/${f}`), 'utf8').replace(/\r\n/g, '\n')]));
  if (!MARK.test(src['app-main.js'])) throw new Error('desktop/app-main.js 에 BEATLOG_DESKTOP_FILE_CODE 줄이 없습니다');
  const hash = crypto.createHash('sha256').update(FILES.map((f) => src[f].replace(MARK, '')).join('\0')).digest('hex').slice(0, 16);
  const jp = path.join(dest, 'desktop.json');
  const prevD = fs.existsSync(jp) ? JSON.parse(fs.readFileSync(jp, 'utf8')) : null;
  if (prevD && prevD.hash === hash) return; // 본체 그대로
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  const code = v.VERSION_CODE;
  fs.writeFileSync(path.join(dest, 'app-main.js'), src['app-main.js'].replace(MARK, `const BEATLOG_DESKTOP_FILE_CODE = ${code};`));
  fs.writeFileSync(path.join(dest, 'preload.js'), src['preload.js']);
  fs.writeFileSync(jp, `${JSON.stringify({ code, hash, files: FILES, builtWith: `${v.BUILD} (${v.CODENAME})` }, null, 2)}\n`);
  console.log(`PC 앱 본체 ${code} → release/desktop/`);
}

/**
 * 라이트 버전 채널 release-lite/: 같은 파일에 js/edition.js 만 'lite' 로 바꾼다.
 * APK · exe 는 GitHub Actions 가 이 폴더로 따로 빌드한다 (패키지 · 이름이 달라서 일반 버전과 따로 설치된다).
 * PC 본체(desktop/)는 같은 파일을 쓴다. 본체는 exe 안 build.json 의 edition 을 보고 채널을 고른다.
 */
function publishLite(info) {
  const ld = rel('release-lite');
  fs.mkdirSync(ld, { recursive: true });
  copyApp(path.join(ld, 'app'), info.files);
  const ep = path.join(ld, 'app', 'js', 'edition.js');
  const src = fs.readFileSync(ep, 'utf8');
  if (!/const EDITION = 'full';/.test(src)) throw new Error("js/edition.js 에 const EDITION = 'full'; 줄이 없습니다");
  fs.writeFileSync(ep, src.replace("const EDITION = 'full';", "const EDITION = 'lite';"));
  fs.rmSync(path.join(ld, 'desktop'), { recursive: true, force: true });
  fs.cpSync(rel('release/desktop'), path.join(ld, 'desktop'), { recursive: true });
  fs.writeFileSync(path.join(ld, 'version.json'), `${JSON.stringify(info, null, 2)}\n`);
  console.log('라이트 버전 → release-lite/');
}

function copyApp(dest, files) {
  fs.rmSync(dest, { recursive: true, force: true });
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true });
    fs.copyFileSync(rel(f), path.join(dest, f));
  }
}

const PLATFORM_NAMES = { android: 'Android 앱', pc: 'PC 앱', ios: 'iOS', wedapp: '웹앱', web: '웹' };
function writeChangelogMd(v) {
  const label = (c) => `${c.build || c.version}${c.beta ? ' BETA' : ''}${c.build && c.build !== c.version ? ` (${c.version})` : ''}`;
  const md = [
    '# BEATLOG 업데이트 내역',
    '',
    '`js/version.js`의 `CHANGELOG`에서 만들어지는 파일입니다(`scripts/publish.mjs`). 직접 고치지 말고 `js/version.js`를 고치세요.',
    '',
    '표시는 `빌드 번호 (코드명)`, 괄호 앞은 화면 표시용 빌드 번호, 괄호 안은 버전 확인용 코드명입니다.',
    '',
    ...v.CHANGELOG.flatMap((c) => [`## ${label(c)} — ${c.date || ''} · 코드 ${c.code}${c.only && c.only.length ? ` · ${c.only.map((t) => PLATFORM_NAMES[t] || t).join(' · ')} 전용` : ''}`, '', ...c.notes.map((n) => `- ${n}`), '']),
  ].join('\n');
  fs.writeFileSync(rel('CHANGELOG.md'), md);
}

function bumpSwRev(code) {
  const p = rel('sw.js');
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/sw-rev: \d+/, `sw-rev: ${code}`));
}

/* ---------- 실행 ---------- */
const args = process.argv.slice(2);
const fix = args.includes('--fix');
// --rename: 같은 코드로 이름(빌드 번호 · 업데이트 내역)만 고쳐 다시 올린다
const rename = args.includes('--rename');
const notes = args.filter((a) => !a.startsWith('--')).join(' ').trim();
if (!notes) {
  console.error('사용법: node scripts/publish.mjs [--fix] "바뀐 점"');
  process.exit(1);
}

let v = readVersion();
if (fix) { writeHotfixVersion(v, notes); v = readVersion(); }

const top = v.CHANGELOG[0];
if (!top || top.version !== v.CODENAME || top.code !== v.VERSION_CODE) {
  console.error(`CHANGELOG 맨 위 항목(${top && top.version}, 코드 ${top && top.code})이 지금 버전(${v.CODENAME}, 코드 ${v.VERSION_CODE})과 다릅니다. js/version.js 를 먼저 고치세요.`);
  process.exit(1);
}
if (!fix && v.CODENAME === v.BUILD) {
  console.error('BEATLOG는 코드명과 빌드 번호를 같게 하지 않습니다. js/version.js 의 CODENAME / BUILD 를 고치세요.');
  process.exit(1);
}

const dir = rel('release');
const jsonPath = path.join(dir, 'version.json');
const prev = fs.existsSync(jsonPath) ? JSON.parse(fs.readFileSync(jsonPath, 'utf8')) : null;
if (prev && (prev.versionCode > v.VERSION_CODE || (prev.versionCode === v.VERSION_CODE && !rename))) {
  console.error(`이미 코드 ${prev.versionCode}(${prev.versionName})가 올라가 있습니다. VERSION_CODE 를 올리세요.`);
  process.exit(1);
}

bumpSwRev(v.VERSION_CODE);
writeChangelogMd(v);
execFileSync(process.execPath, [rel('scripts/build-help.mjs')], { stdio: 'inherit' }); // wiki/ → 앱 안 사용법

const files = APP_FILES();
// recent: 최근 버전들이 어느 플랫폼용인지(only). 앱은 자기 플랫폼에 해당하는 새 버전이 있을 때만 받는다.
const recent = v.CHANGELOG.slice(0, 30).map((c) => (c.only && c.only.length ? { code: c.code, only: c.only } : { code: c.code }));
const head = v.CHANGELOG[0];
const info = { versionCode: v.VERSION_CODE, versionName: v.CODENAME, build: v.BUILD, beta: !!v.BETA, notes, files, ...(head.only && head.only.length ? { only: head.only } : {}), recent };
copyApp(path.join(dir, 'app'), files);
publishDesktop(path.join(dir, 'desktop'), v);
fs.writeFileSync(jsonPath, `${JSON.stringify(info, null, 2)}\n`);
publishLite(info);
fs.rmSync(rel('release/alpha'), { recursive: true, force: true }); // 예전 알파 채널 폴더 정리
console.log(`${fix ? '핫픽스 ' : ''}${v.BUILD}${v.BETA ? ' BETA' : ''} (${v.CODENAME}) → release/${prev ? ` (이전 ${prev.build} (${prev.versionName}))` : ''}`);
console.log('이제 커밋하고 푸시하세요.');
