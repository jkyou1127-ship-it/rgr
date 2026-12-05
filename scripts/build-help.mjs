#!/usr/bin/env node
/* wiki/*.md 를 앱 안 사용법(js/help.js)으로 만든다. 순서는 wiki/_Sidebar.md 를 따른다.
 * publish.mjs 가 배포할 때 부른다. 위키를 고치면 이것도 같이 바뀐다. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIKI = path.join(ROOT, 'wiki');
const slug = (t) => t.trim().replace(/ /g, '-');

const sidebar = fs.readFileSync(path.join(WIKI, '_Sidebar.md'), 'utf8');
const order = ['Home', ...[...sidebar.matchAll(/^- \[\[([^\]|]+)\]\]/gm)].map((m) => slug(m[1]))];
const pages = order
  .filter((s) => fs.existsSync(path.join(WIKI, `${s}.md`)))
  .map((s) => {
    const md = fs.readFileSync(path.join(WIKI, `${s}.md`), 'utf8');
    const title = (md.match(/^# (.+)$/m) || [, s])[1].trim();
    return { slug: s, title: s === 'Home' ? '처음' : title, md };
  });

const out = `/* 자동 생성 파일 — scripts/build-help.mjs 가 wiki/*.md 로 만든다. 직접 고치지 말고 wiki/ 를 고칠 것. */
const HELP_PAGES = ${JSON.stringify(pages, null, 2)};
`;
fs.writeFileSync(path.join(ROOT, 'js', 'help.js'), out);
console.log(`사용법 ${pages.length}쪽 → js/help.js`);
