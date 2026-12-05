#!/usr/bin/env node
/* BEATLOG 배포 (ControlPad의 scripts/publish.sh와 같은 방식)
 *
 *   node scripts/publish.mjs "이번 버전에서 바뀐 점"          보통 빌드: 알파에 올리고, 알파에 있던 빌드는 최신으로 내려간다
 *   node scripts/publish.mjs --fix "고친 점"                 핫픽스: 이름을 HF년.월.일.시.분(한국 시간)으로 정하고 두 채널에 같이 올린다
 *
 * 보통 빌드 전에: js/version.js 의 VERSION_CODE 를 1 올리고, CODENAME(코드명) · BUILD(빌드 번호)를 정하고
 * (BEATLOG는 둘을 같게 하지 않는다), CHANGELOG 맨 위에 항목을 더한다.
 * 이 스크립트는 release/ 를 만들고 CHANGELOG.md 와 sw.js 의 sw-rev 를 맞춘다. 그다음 커밋 · 푸시한다.
 * 푸시하면 GitHub Actions(android.yml)가 채널의 웹 파일로 APK를 빌드해 release/<채널>/BEATLOG.apk · apk.json 을 올린다.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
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
  return new vm.Script(`${src}\n;({ VERSION_CODE, CODENAME, BUILD, CHANGELOG })`).runInNewContext({});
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
    .replace('const CHANGELOG = [\n', `const CHANGELOG = [\n  {\n    code: ${code},\n    version: '${hf.codename}',\n    build: '${hf.build}',\n    date: '${hf.date}',\n    notes: [\n      '핫픽스: ${notes.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ')}',\n    ],\n  },\n`);
  fs.writeFileSync(VERSION_FILE, src);
}

function copyApp(dest, files) {
  fs.rmSync(dest, { recursive: true, force: true });
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true });
    fs.copyFileSync(rel(f), path.join(dest, f));
  }
}

/** 알파 채널의 빌드(웹 파일 · version.json · APK)를 최신 채널로 옮긴다. */
function moveChannel(from, to) {
  fs.rmSync(path.join(to, 'app'), { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  fs.renameSync(path.join(from, 'app'), path.join(to, 'app'));
  for (const f of ['version.json', 'apk.json', 'BEATLOG.apk']) {
    if (fs.existsSync(path.join(from, f))) fs.renameSync(path.join(from, f), path.join(to, f));
    else fs.rmSync(path.join(to, f), { force: true });
  }
}

function writeChangelogMd(v) {
  const label = (c) => (c.build && c.build !== c.version ? `${c.build} (${c.version})` : c.version);
  const md = [
    '# BEATLOG 업데이트 내역',
    '',
    '`js/version.js`의 `CHANGELOG`에서 만들어지는 파일입니다(`scripts/publish.mjs`). 직접 고치지 말고 `js/version.js`를 고치세요.',
    '',
    '표시는 `빌드 번호 (코드명)`, 괄호 앞은 화면 표시용 빌드 번호, 괄호 안은 버전 확인용 코드명입니다.',
    '',
    ...v.CHANGELOG.flatMap((c) => [`## ${label(c)} — ${c.date || ''} · 코드 ${c.code}`, '', ...c.notes.map((n) => `- ${n}`), '']),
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

const alphaDir = rel('release/alpha');
const stableDir = rel('release');
const alphaJson = path.join(alphaDir, 'version.json');
const prev = fs.existsSync(alphaJson) ? JSON.parse(fs.readFileSync(alphaJson, 'utf8')) : null;
if (prev && prev.versionCode >= v.VERSION_CODE) {
  console.error(`알파에 이미 코드 ${prev.versionCode}(${prev.versionName})가 있습니다. VERSION_CODE 를 올리세요.`);
  process.exit(1);
}

bumpSwRev(v.VERSION_CODE);
writeChangelogMd(v);

const files = APP_FILES();
const info = { versionCode: v.VERSION_CODE, versionName: v.CODENAME, build: v.BUILD, notes, files };
const writeChannel = (dir) => {
  copyApp(path.join(dir, 'app'), files);
  fs.writeFileSync(path.join(dir, 'version.json'), `${JSON.stringify(info, null, 2)}\n`);
};

if (fix) {
  // 버그 수정은 기다리지 않고 두 채널에 같이 올린다.
  writeChannel(alphaDir);
  writeChannel(stableDir);
  console.log(`핫픽스 ${v.BUILD} (${v.CODENAME}) → 알파 · 최신`);
} else {
  if (prev) moveChannel(alphaDir, stableDir); // 알파에 있던 빌드가 최신으로 내려간다
  writeChannel(alphaDir);
  if (!prev) writeChannel(stableDir);          // 첫 배포는 두 채널 모두
  console.log(`${v.BUILD} (${v.CODENAME}) → 알파${prev ? ` · 최신은 ${prev.build} (${prev.versionName})` : ' · 최신 (첫 배포)'}`);
}
console.log('이제 커밋하고 푸시하세요.');
