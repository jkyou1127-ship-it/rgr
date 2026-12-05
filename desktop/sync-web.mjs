/* 저장소 루트의 웹 앱 파일을 desktop/web/ 으로 복사한다 (설치 파일에 넣을 것). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const out = path.join(here, 'web');
const entries = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons'];

fs.rmSync(out, { recursive: true, force: true });
for (const e of entries) fs.cpSync(path.join(root, e), path.join(out, e), { recursive: true });
console.log(`웹 앱 파일을 ${path.relative(root, out)}/ 로 복사했습니다`);
