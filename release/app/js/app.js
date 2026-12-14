/* BEATLOG — 리듬게임 통합 성과·미션 트래커 */
(function () {
  'use strict';

  /* ---------- 상수 ---------- */
  // 게임 목록은 js/games.js (아케이드 · PC · 모바일로 나눔)
  const GAME_SHORT = Object.fromEntries(GAME_LIST.map((g) => [g.id, g.short]).concat([['etc', '기타']]));
  const gameInfo = (id) => GAME_LIST.find((g) => g.id === id);
  /** 기본 게임이 놓이는 플랫폼 */
  const CUSTOM_RESULTS = [['', '-'], ['clear', '클리어'], ['fc', '풀콤보'], ['ap', '올퍼펙트'], ['fail', '실패']];
  const SDVX_LEVELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '∞'];
  const MAI_CHARTS = ['BASIC', 'ADVANCED', 'EXPERT', 'MASTER', 'Re:MASTER'];
  const MAI_FC = [['-', '없음'], ['FC', 'FC (풀콤보)'], ['FC+', 'FC+'], ['AP', 'AP (올퍼펙트)'], ['AP+', 'AP+']];
  /* 디맥 곡별 기록: 버튼 · 난이도 · 결과 */
  const DJ_MODES = ['4B', '5B', '6B', '8B'];
  const DJ_CHARTS = ['NM', 'HD', 'MX', 'SC'];
  const DJ_RESULTS = [['', '-'], ['fail', '실패'], ['clear', '클리어'], ['maxcombo', '맥스 콤보'], ['perfect', '퍼펙트 플레이']];
  const DJ_CLEARED = ['clear', 'maxcombo', 'perfect'];
  const djMet = (x) => x.goal != null && (x.rate || 0) >= x.goal;
  const DJ_DLC = ['TECHNIKA', 'TECHNIKA 2', 'TECHNIKA 3', 'TECHNIKA TUNE & Q', '기타'];
  const DJ_TIER_HINTS = ['아이언', '브론즈', '실버', '골드', '플래티넘', '다이아몬드', '마스터', '그랜드마스터']
    .flatMap((t) => [1, 2, 3].map((n) => `${t} ${n}`));
  const MAI_RANKS = [
    [100.5, 'SSS+'], [100, 'SSS'], [99.5, 'SS+'], [99, 'SS'], [98, 'S+'], [97, 'S'],
    [94, 'AAA'], [90, 'AA'], [80, 'A'], [75, 'BBB'], [70, 'BB'], [60, 'B'], [50, 'C'], [0, 'D'],
  ];

  const NAV = [
    { id: 'home', label: '홈', icon: '◉' },
    { id: 'goals', label: '오늘 목표', icon: '✓' },
    { id: 'records', label: '기록', icon: '▤' },
    { id: 'memos', label: '연습 메모', icon: '✎' },
    { id: 'weak', label: '약점 분석', icon: '◭' },
    { id: 'community', label: '커뮤니티', icon: '☰' },
    { id: 'minigames', label: '미니게임', icon: '♪' },
    { id: 'settings', label: '설정', icon: '⚙' },
  ];

  const state = { mgCat: 'all', view: 'home', platform: 'arcade', recordsTab: '', weakTab: 'log', period: '30', gameFilter: 'all', tagFilter: '', dashRange: 'd14' };
  let D = Store.load();

  /* ---------- 유틸 ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const fmtLevel = (l) => (l === '∞' ? '∞단(개전)' : `${l}단`);
  const rankMin = (r) => (MAI_RANKS.find(([, n]) => n === r) || [0])[0];
  const maiMet = (s) => (s.achievement || 0) >= rankMin(s.goalRank);
  const maiRank = (a) => (MAI_RANKS.find(([min]) => a >= min) || [0, 'D'])[1];
  const gameName = (id) => GAME_SHORT[id] || ((D.customGames || []).find((g) => g.id === id) || {}).name || '기타';
  const gameOptions = (withAll) => (withAll ? [['all', '전체 게임']] : [])
    .concat(Object.entries(GAME_SHORT).filter(([k]) => k !== 'etc'))
    .concat((D.customGames || []).map((g) => [g.id, g.name]))
    .concat([['etc', '기타']]);
  const badgeClass = (id) => ((gameInfo(id) || {}).color || 'custom');
  const bySeasonDesc = (a, b) => (Number(b.season) || 0) - (Number(a.season) || 0);
  const daysAgo = (dateStr) => (new Date(today()) - new Date(dateStr)) / 86400000;

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 1800);
  }

  function commit(msg) {
    Store.data = D;
    Store.save();
    render();
    if (msg) toast(msg);
  }

  /* ---------- 공통 폼 모달 ---------- */
  function field(f, val) {
    const id = `f_${f.name}`;
    const req = f.required ? 'required' : '';
    const v = val ?? f.default ?? '';
    let input;
    switch (f.type) {
      case 'select':
        input = `<select id="${id}" name="${f.name}" ${req}>${f.options
          .map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`)
          .join('')}</select>`;
        break;
      case 'textarea':
        input = `<textarea id="${id}" name="${f.name}" rows="4" ${req} placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
        break;
      case 'checkbox':
        input = `<label class="check"><input type="checkbox" id="${id}" name="${f.name}" ${v ? 'checked' : ''}> ${esc(f.checkLabel || '')}</label>`;
        break;
      case 'tags': {
        const sel = new Set(v || []);
        input = `<div class="tagpick" data-name="${f.name}">${D.tags
          .map((t) => `<label class="tag ${sel.has(t) ? 'on' : ''}"><input type="checkbox" value="${esc(t)}" ${sel.has(t) ? 'checked' : ''}>${esc(t)}</label>`)
          .join('')}</div>
          <input type="text" class="newtag" placeholder="새 태그 추가 (쉼표로 여러 개)">`;
        break;
      }
      case 'photo':
        input = `<div class="photo-field" data-name="${f.name}" data-old="${esc(v)}">
          ${v ? `<img class="photo-prev" data-photo="${esc(v)}" alt="첨부한 사진">` : ''}
          <input type="file" id="${id}" accept="image/*">
          ${v ? `<label class="check"><input type="checkbox" class="photo-clear"> 사진 빼기</label>` : ''}</div>`;
        break;
      case 'section': // 칸이 아니라 묶음 제목
        return `<h4 class="field-section">${esc(f.label)}</h4>`;
      case 'image': // 한 번 쓰는 사진 고르기 (기기에 저장하지 않음): 글 사진 등
        input = `<div class="photo-field image-pick"><input type="file" id="${id}" name="${f.name}" accept="image/*"><img class="photo-prev" alt="고른 사진" hidden></div>`;
        break;
      default: {
        const list = f.list ? `list="${id}_list"` : '';
        const dl = f.list ? `<datalist id="${id}_list">${f.list.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : '';
        const attrs = ['min', 'max', 'step'].filter((k) => f[k] !== undefined).map((k) => `${k}="${f[k]}"`).join(' ');
        input = `<input type="${f.type || 'text'}" id="${id}" name="${f.name}" value="${esc(v)}" ${attrs} ${list} ${req} placeholder="${esc(f.placeholder || '')}" inputmode="${f.type === 'number' ? 'decimal' : 'text'}">${dl}`;
      }
    }
    if (f.type === 'checkbox') return `<div class="field">${input}</div>`;
    if (f.type === 'range') return `<div class="field ${f.half ? 'half' : ''}"><label for="${id}">${esc(f.label)} <output class="range-out" for="${id}">${esc(v)}${esc(f.unit || '')}</output></label>${input}</div>`;
    return `<div class="field ${f.half ? 'half' : ''}"><label for="${id}">${esc(f.label)}</label>${input}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</div>`;
  }

  function openForm(title, fields, initial, onSave, okLabel = '저장') {
    const modal = $('#modal');
    const form = $('#modalForm');
    $('#modalTitle').textContent = title;
    $('#modalOk').textContent = okLabel;
    delete modal.dataset.enterSubmit;
    delete modal.dataset.stamp;
    $('#modalBody').innerHTML = `<div class="fields">${fields.map((f) => field(f, initial ? initial[f.name] : undefined)).join('')}</div>`;
    $('#modalBody').querySelectorAll('.tagpick input').forEach((cb) =>
      cb.addEventListener('change', () => cb.parentElement.classList.toggle('on', cb.checked)));
    fillPhotos($('#modalBody'));
    $('#modalBody').querySelectorAll('input[type=range]').forEach((inp) => inp.addEventListener('input', () => {
      const o = inp.closest('.field').querySelector('.range-out');
      const f = fields.find((x) => x.name === inp.name);
      if (o) o.textContent = inp.value + ((f && f.unit) || '');
    }));
    $('#modalBody').querySelectorAll('.image-pick input[type=file]').forEach((inp) => inp.addEventListener('change', () => {
      const img = inp.nextElementSibling;
      if (img.src) URL.revokeObjectURL(img.src);
      const f = inp.files[0];
      img.hidden = !f;
      if (f) img.src = URL.createObjectURL(f); else img.removeAttribute('src');
    }));

    form.onsubmit = (ev) => {
      if (ev.submitter && ev.submitter.value === 'cancel') return;
      const out = {};
      const photoJobs = [];
      for (const f of fields) {
        if (f.type === 'section') continue;
        if (f.type === 'checkbox') out[f.name] = form.elements[f.name].checked;
        else if (f.type === 'tags') {
          const wrap = form.querySelector(`.tagpick[data-name="${f.name}"]`);
          const picked = [...wrap.querySelectorAll('input:checked')].map((i) => i.value);
          const extra = form.querySelector('.newtag').value.split(',').map((s) => s.trim()).filter(Boolean);
          extra.forEach((t) => { if (!D.tags.includes(t)) D.tags.push(t); });
          out[f.name] = [...new Set(picked.concat(extra))];
        } else if (f.type === 'photo') {
          const wrap = form.querySelector(`.photo-field[data-name="${f.name}"]`);
          const file = wrap.querySelector('input[type=file]').files[0];
          const old = wrap.dataset.old || '';
          const clear = wrap.querySelector('.photo-clear');
          out[f.name] = clear && clear.checked ? '' : old;
          if (file) photoJobs.push(Photos.put(file).then((pid) => { out[f.name] = pid; if (old) Photos.del(old); }));
          else if (old && !out[f.name]) Photos.del(old);
        } else if (f.type === 'image') {
          out[f.name] = form.elements[f.name].files[0] || null;
        } else if (f.type === 'number') {
          const raw = form.elements[f.name].value;
          out[f.name] = raw === '' ? null : Number(raw);
        } else out[f.name] = form.elements[f.name].value.trim();
      }
      if (!photoJobs.length) { onSave(out); return; }
      /* 사진을 줄여서 저장하는 동안 창을 열어 둔다 */
      ev.preventDefault();
      $('#modalOk').disabled = true;
      Promise.all(photoJobs).then(() => { modal.close(); onSave(out); })
        .catch((e) => toast('사진을 저장하지 못했어요: ' + ((e && e.message) || e)))
        .finally(() => { $('#modalOk').disabled = false; });
    };
    modal.showModal();
  }

  /** 확인 창 (브라우저 confirm 대신): 확인 → true. PC 앱에서 confirm() 을 쓰면 그 뒤 글 칸에 입력이 안 되는 일이 있다. */
  function ask(msg, okLabel = '확인') {
    const dlg = $('#askDlg');
    if (dlg.open) dlg.close('no');
    $('#askMsg').textContent = msg;
    $('#askOk').textContent = okLabel;
    dlg.returnValue = '';
    return new Promise((done) => {
      dlg.addEventListener('close', () => done(dlg.returnValue === 'yes'), { once: true });
      dlg.showModal();
      $('#askOk').focus();
    });
  }

  function confirmDelete(label, fn) {
    ask(`"${label}" 항목을 삭제할까요?`, '삭제').then((ok) => { if (ok) fn(); });
  }

  /* ---------- 차트 (단일 계열 가로 막대) ---------- */
  function barChart(rows, { unit = '', max, empty = '데이터가 없습니다', caption = '' } = {}) {
    if (!rows.length) return `<p class="empty">${esc(empty)}</p>`;
    const top = max ?? Math.max(...rows.map((r) => r.value), 1);
    return `<figure class="bars">${caption ? `<figcaption>${esc(caption)}</figcaption>` : ''}
      ${rows.map((r) => `
        <div class="bar-row" title="${esc(r.label)}: ${r.value}${unit}${r.sub ? ' · ' + esc(r.sub) : ''}">
          <span class="bar-label">${esc(r.label)}</span>
          <span class="bar-track"><span class="bar-fill" style="width:${Math.max(0, Math.min(100, (r.value / top) * 100))}%"></span></span>
          <span class="bar-value">${r.value}${unit}${r.sub ? `<small> ${esc(r.sub)}</small>` : ''}</span>
        </div>`).join('')}
    </figure>`;
  }

  /** 사진이 있는 기록에 붙는 📷 버튼 */
  const photoBtn = (r) => (r && r.photo ? `<button class="icon photo-btn" data-act="photo-view" data-photo="${esc(r.photo)}" aria-label="사진 보기" title="사진 보기">📷</button>` : '');
  const photoField = () => ({ name: 'photo', label: '성과 사진', type: 'photo', hint: '결과 화면 사진을 붙여 두세요. 로그인해 두면 계정에도 올라가서 다른 기기에서도 보여요.' });
  function fillPhotos(root) {
    root.querySelectorAll('img[data-photo]').forEach((img) => Photos.url(img.dataset.photo).then((u) => {
      if (u) img.src = u;
      else img.replaceWith(Object.assign(document.createElement('p'), { className: 'muted small', textContent: '사진을 불러오지 못했어요. 다른 기기에서 붙인 사진이면, 같은 계정으로 로그인하고 인터넷에 연결된 상태로 다시 열어 보세요.' }));
    }).catch(() => {}));
  }
  /** 커뮤니티 글 사진 채우기 (서버에서 받아 온다) */
  function fillPostPhotos(root) {
    root.querySelectorAll('img[data-post-photo]').forEach((img) => Community.postPhoto(img.dataset.postPhoto).then((u) => {
      const note = img.nextElementSibling;
      if (u) { img.src = u; if (note) note.remove(); } else if (note) note.textContent = '사진을 불러오지 못했어요';
    }));
  }
  function viewPhoto(pid) {
    infoModal('성과 사진', `<img class="photo-full" data-photo="${esc(pid)}" alt="성과 사진">`);
    fillPhotos($('#modalBody'));
  }

  const progress = (done, total) => `<div class="progress" title="${done}/${total}"><span style="width:${pct(done, total)}%"></span></div>`;

  /* ---------- 집계 ---------- */
  /** 사볼 · 집볼은 기록을 같이 쓴다. 기록마다 platform('arcade' | 'pc')이 붙는다. */
  const sv = () => D.sdvx;
  /* 스킬 애널라이저는 사볼 · 집볼 USTA(한섭) · 집볼 코나스테(일섭) 따로, 곡별 성과는 같이 쌓는다 */
  const SV_PLATS = [['arcade', '사볼 (아케이드)'], ['usta', '집볼 USTA (한섭)'], ['konaste', '집볼 코나스테 (일섭)']];
  const SV_SHORT = { arcade: '사볼', usta: '집볼 USTA', konaste: '집볼 코나스테' };
  const svPlat = () => (state.recordsTab === 'sdvxpc' ? (D.prefs.svServer === 'konaste' ? 'konaste' : 'usta') : 'arcade');
  const platChip = (p) => `<span class="chip">${esc(SV_SHORT[p] || '사볼')}</span>`;
  const svCur = (p = svPlat()) => (D.sdvx.currentBy || {})[p] || '';
  function setSvCur(p, v) { D.sdvx.currentBy[p] = v; if (p === 'arcade') D.sdvx.current = v; }
  const SV_CHARTS = ['NOV', 'ADV', 'EXH', 'MXM', 'INF', 'GRV', 'HVN', 'VVD', 'XCD', 'ULT'];
  const SV_MARKS = [['', '-'], ['crash', '실패'], ['comp', '클리어'], ['ex', '하드 클리어'], ['uc', 'UC'], ['puc', 'PUC']];
  const SV_GRADES = [[9900000, 'S'], [9800000, 'AAA+'], [9700000, 'AAA'], [9500000, 'AA+'], [9300000, 'AA'], [9000000, 'A+'], [8700000, 'A'], [7500000, 'B'], [6500000, 'C'], [0, 'D']];
  const svGrade = (score) => (score == null ? '-' : SV_GRADES.find(([m]) => score >= m)[1]);

  function sdvxStats(p = svPlat()) {
    return SDVX_LEVELS.map((lv) => {
      const at = sv().attempts.filter((a) => a.platform === p && a.level === lv);
      const clears = at.filter((a) => a.cleared).length;
      return { level: lv, tries: at.length, clears, rate: pct(clears, at.length) };
    }).filter((s) => s.tries > 0);
  }

  function filteredFails() {
    return D.fails.filter((f) =>
      (state.gameFilter === 'all' || f.game === state.gameFilter) &&
      (state.period === 'all' || daysAgo(f.date) < Number(state.period)) &&
      (!state.tagFilter || (f.tags || []).includes(state.tagFilter)));
  }

  function countBy(items, keyFn) {
    const m = new Map();
    items.forEach((it) => [].concat(keyFn(it)).forEach((k) => k && m.set(k, (m.get(k) || 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }

  /* ---------- 뷰: 홈 ---------- */
  /* ---------- 대시보드: 실패 태그 Top 3 · 오늘의 추천 연습곡 ---------- */
  /* 실패 태그 집계 범위: 최근 2주 · 최근 20회 · 전체 */
  const DASH_RANGES = [['d14', '최근 2주'], ['n20', '최근 20회'], ['all', '전체']];
  function failsInRange(range = state.dashRange) {
    if (range === 'd14') return D.fails.filter((f) => daysAgo(f.date) < 14);
    if (range === 'n20') return [...D.fails].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 20);
    return D.fails;
  }
  /** 실패 태그 비율 (그 범위에서 단 태그 전체 개수 중 몇 %) */
  function tagTop(n = 3) {
    const rows = countBy(failsInRange(), (f) => f.tags);
    const total = rows.reduce((t, [, c]) => t + c, 0);
    return { total, top: rows.slice(0, n).map(([tag, c]) => ({ tag, count: c, pct: Math.round((c / total) * 100) })) };
  }

  /*
   * 목표달성 임박 곡 (아직 못 깬 곡만, 격차가 작은 순):
   *  - maimai: 목표 랭크까지 1% 이내
   *  - 사볼 · 집볼: 다음 등급 점수 컷의 98% 이상
   *  - 직접 추가 게임: 점수와 목표가 둘 다 % 일 때 1% 이내
   *  - 모든 게임(디맥 포함): '막노트 실수' 태그가 1회 이상 달린 곡 중 아직 못 깬 곡 (완주 직전)
   * gap: 목표 대비 남은 비율(%). 막노트 곡은 수치가 없으니 뒤로.
   */
  const LAST_NOTE = '막노트 실수';
  const norm = (x) => String(x || '').toLowerCase().replace(/\s+/g, '');
  function nearGoals(limit = 5) {
    const out = [];
    const seen = new Set();
    const push = (o) => { const k = `${o.game}|${norm(o.song)}`; if (seen.has(k)) return; seen.add(k); out.push(o); };
    for (const m of D.maimai.songs) {
      if (!m.goalRank || maiMet(m)) continue;
      const gap = rankMin(m.goalRank) - (m.achievement || 0);
      if (gap > 0 && gap <= 1) push({ game: 'maimai', song: m.title, chart: m.chart, target: m.goalRank, now: `${(m.achievement || 0).toFixed(4)}%`, gap, gapText: `−${gap.toFixed(4)}%` });
    }
    for (const x of sv().songs) {
      if (x.score == null) continue;
      const next = [...SV_GRADES].reverse().find(([min]) => min > x.score);
      if (!next || x.score / next[0] < 0.98) continue;
      const gap = ((next[0] - x.score) / next[0]) * 100;
      push({ game: x.platform === 'arcade' ? 'sdvx' : 'sdvxpc', song: x.song, chart: `${x.chart}${x.level ? ' ' + x.level : ''}`, target: next[1], now: x.score.toLocaleString(), gap, gapText: `−${(next[0] - x.score).toLocaleString()}점 (${(100 - gap).toFixed(1)}%)` });
    }
    for (const x of D.djmax.songs) {
      if (x.goal == null || djMet(x) || x.rate == null || x.rate / x.goal < 0.98) continue;
      const gap = x.goal - x.rate;
      push({ game: 'djmax', song: x.song, chart: `${x.mode || ''} ${x.chart || ''}${x.level ? ' ' + x.level : ''}`.trim(), target: `${x.goal}%`, now: `${x.rate.toFixed(2)}%`, gap, gapText: `−${gap.toFixed(2)}%` });
    }
    const num = (t) => { const m = String(t || '').replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*%/); return m ? Number(m[1]) : null; };
    for (const r of D.customRecords) {
      if (['clear', 'fc', 'ap'].includes(r.result)) continue;
      const a = num(r.score); const g = num(r.goal);
      if (a == null || g == null) continue;
      const gap = g - a;
      if (gap > 0 && gap <= 1) push({ game: r.game, song: r.song, chart: r.chart, target: r.goal, now: r.score, gap, gapText: `−${gap.toFixed(2)}%` });
    }
    // 막노트 실수로 떨어진 곡: 그 뒤에 깬 기록(오늘 목표 완료 · 클리어 결과)이 없으면 완주 직전으로 본다
    const cleared = (game, song, after) => D.goals.some((g) => g.done && g.game === game && norm(g.song) === norm(song) && String(g.date) >= after)
      || D.customRecords.some((r) => r.game === game && norm(r.song) === norm(song) && ['clear', 'fc', 'ap'].includes(r.result) && String(r.date || '') >= after)
      || (game === 'djmax' && D.djmax.songs.some((x) => norm(x.song) === norm(song) && (DJ_CLEARED.includes(x.result) || djMet(x)) && String(x.date || '') >= after));
    const lastNote = new Map();
    D.fails.filter((f) => (f.tags || []).includes(LAST_NOTE)).forEach((f) => {
      const k = `${f.game}|${norm(f.song)}`;
      const v = lastNote.get(k) || { f, n: 0, last: '' };
      v.n++; if (String(f.date) > v.last) { v.last = String(f.date); v.f = f; }
      lastNote.set(k, v);
    });
    const tail = [...lastNote.values()].filter((v) => !cleared(v.f.game, v.f.song, v.last)).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
    out.sort((a, b) => a.gap - b.gap); // 수치가 있는 곡을 먼저, 격차 작은 순
    for (const v of tail) push({ game: v.f.game, song: v.f.song, chart: v.f.chart, target: '클리어', now: v.f.result || '', gap: 99, gapText: `${LAST_NOTE} ${v.n}회 · 완주 직전`, tagOnly: true });
    return out.slice(0, limit);
  }

  function dashTop() {
    const tt = tagTop();
    const near = nearGoals();
    return `<section class="dash">
      <div class="dash-box">
        <div class="dash-head"><h3>실패 원인 Top 3</h3>
          <div class="seg mini">${DASH_RANGES.map(([k, l]) => `<button class="${state.dashRange === k ? 'on' : ''}" data-act="dash-range" data-range="${k}">${l}</button>`).join('')}</div></div>
        ${tt.top.length ? `<ol class="tag-top">${tt.top.map((t) => `<li><button class="tt-name link" data-act="tag-filter" data-tag="${esc(t.tag)}" title="이 원인으로 실패한 곡 보기">${esc(t.tag)}</button><span class="tt-bar"><i style="width:${t.pct}%"></i></span><b class="num">${t.pct}%</b></li>`).join('')}</ol>
          <p class="muted small">태그 ${tt.total}개 기준 · 태그를 누르면 그 원인으로 실패한 곡만 모아 봐요</p>`
          : '<p class="muted small">이 범위에 실패 기록이 없어요. 실패할 때 태그를 달아 두면 여기에 모여요.</p>'}
      </div>
      <div class="dash-box">
        <h3>목표달성 임박 · 오늘 각 잡으면 목표 달성 할 곡</h3>
        ${near.length ? `<ul class="near">${near.map((n, i) => `<li>
            <span class="badge ${badgeClass(n.game)}">${esc(gameName(n.game))}</span>
            <span class="near-main"><b>${esc(n.song)}</b> ${n.chart ? `<span class="muted">${esc(n.chart)}</span>` : ''}<br><span class="small">${n.tagOnly ? `${n.now ? esc(n.now) + ' · ' : ''}<b>${esc(n.gapText)}</b>` : `${esc(n.now)} → ${esc(n.target)} <b class="${n.gap <= 0.5 ? 'ng' : ''}">${esc(n.gapText)}</b>${n.gap <= 0.5 ? ' 🔥' : ''}`}</span></span>
            <button class="btn sm" data-act="near-goal" data-i="${i}" title="오늘 목표에 넣기">+ 오늘 목표</button>
          </li>`).join('')}</ul>
          <p class="muted small">못 깬 곡 중 목표와 가까운 순 · maimai 1% 이내 · 사볼 컷의 98% 이상 · 막노트 실수로 떨어진 곡. 🔥 는 0.5% 이내.</p>`
          : '<p class="muted small">아직 목표달성 임박 곡이 없어요. maimai 목표 랭크, 사볼 · 집볼 점수를 기록하거나, 실패 기록에 "막노트 실수" 태그를 달면 여기에 떠요.</p>'}
      </div>
    </section>`;
  }

  function viewHome() {
    const lastLadder = [...D.djmax.ladder].sort(bySeasonDesc)[0];
    const mDone = D.djmax.missions.reduce((s, m) => s + (m.done || 0), 0);
    const mTotal = D.djmax.missions.reduce((s, m) => s + (m.total || 0), 0);
    const svStats = sdvxStats('arcade');
    const bestClear = [...SDVX_LEVELS].reverse().find((lv) => sv().attempts.some((a) => a.platform === 'arcade' && a.level === lv && a.cleared));
    const mai = D.maimai.songs;
    const maiAvg = mai.length ? (mai.reduce((s, x) => s + (x.achievement || 0), 0) / mai.length).toFixed(4) : null;
    const sssp = mai.filter((x) => x.achievement >= 100.5).length;
    const todays = D.goals.filter((g) => g.date === today());
    const tDone = todays.filter((g) => g.done).length;
    const topTag = countBy(D.fails.filter((f) => daysAgo(f.date) < 30), (f) => f.tags)[0];

    return `
      <section class="today">
        <div class="today-main">
          <span class="label">${today()}</span>
          <span class="today-count num">${tDone}<small>/${todays.length}</small></span>
          <span class="label">오늘 목표</span>
        </div>
        <div class="today-actions">
          <button class="btn primary" data-act="goal-add">목표 곡 추가</button>
          <button class="btn" data-act="fail-add">실패 기록</button>
        </div>
      </section>
      ${dashTop()}
      ${isAndroidWeb() && !isStandalone() && !localStorage.getItem('beatlog.hideAndroidBox') ? `<div class="notice">Android 앱으로도 쓸 수 있습니다 <span class="row" style="margin:0"><button class="btn sm primary" data-act="pwa-install">웹 앱 설치</button><a class="btn sm" href="${Updater.apkUrl()}" download>APK 받기</a><button class="btn sm ghost" data-act="hide-android-box">닫기</button></span></div>` : ''}
      <div class="cards">
        <article class="card game-djmax" data-nav="records" data-tab="djmax">
          <h3><i class="dot"></i>디맥 · 래더</h3>
          <div class="stat">${lastLadder ? `S${esc(lastLadder.season)} ${esc(lastLadder.tier || '')}` : '-'}</div>
          <p>${lastLadder ? `배치 결과 ${esc(lastLadder.placement || '-')}${lastLadder.placementScore != null ? ` · ${lastLadder.placementScore}점` : ''}` : '래더 기록 없음'}</p>
          <p>테크니카 미션 ${mDone}/${mTotal}</p>${mTotal ? progress(mDone, mTotal) : ''}
        </article>
        <article class="card game-sdvx" data-nav="records" data-tab="sdvx">
          <h3><i class="dot"></i>사볼 · 스킬 애널라이저</h3>
          <div class="stat">${svCur('arcade') ? `${fmtLevel(svCur('arcade'))} 도전 중` : bestClear ? fmtLevel(bestClear) : '-'}</div>
          <p>${bestClear ? `최고 합격 ${fmtLevel(bestClear)}` : '합격 기록 없음'}</p>
          <p>${svStats.length ? svStats.slice(-1).map((s) => `${fmtLevel(s.level)} 클리어율 ${s.rate}%`)[0] : '도전 기록 없음'}</p>
        </article>
        <article class="card game-maimai" data-nav="records" data-tab="maimai">
          <h3><i class="dot"></i>maimai · 달성률</h3>
          <div class="stat num">${maiAvg ? maiAvg + '%' : '-'}</div>
          <p>${mai.length ? `평균 달성률 · ${mai.length}곡` : '곡 기록 없음'}</p>
          <p>SSS+ ${sssp}곡 · 목표 달성 ${mai.filter((x) => x.goalRank && maiMet(x)).length}/${mai.filter((x) => x.goalRank).length}</p>
        </article>
        <article class="card" data-nav="weak">
          <h3><i class="dot"></i>최근 30일 실패 원인</h3>
          <div class="stat">${topTag ? esc(topTag[0]) : '-'}</div>
          <p>${topTag ? `${topTag[1]}회` : '아직 기록 없음'}</p>
        </article>
      </div>
      ${todays.length ? `<h2 class="section-title">오늘 목표</h2>${goalList(todays)}` : ''}`;
  }

  /* ---------- 뷰: 오늘 목표 ---------- */
  function goalList(list) {
    if (!list.length) return '<p class="empty">목표 곡 없음</p>';
    return `<ul class="list">${list.map((g) => `
      <li class="item ${g.done ? 'done' : ''}">
        <label class="check big"><input type="checkbox" data-act="goal-toggle" data-id="${g.id}" ${g.done ? 'checked' : ''}></label>
        <div class="item-main">
          <div class="item-title"><span class="badge ${badgeClass(g.game)}">${esc(gameName(g.game))}</span> ${esc(g.song)} ${g.chart ? `<span class="muted">${esc(g.chart)}</span>` : ''}</div>
          ${g.target || g.arcade ? `<div class="item-sub">${g.target ? `목표: ${esc(g.target)}` : ''}${g.target && g.arcade ? ' · ' : ''}${g.arcade ? esc(g.arcade) : ''}</div>` : ''}
        </div>
        <div class="item-actions">
          ${!g.done ? `<button class="btn sm" data-act="fail-from-goal" data-id="${g.id}" title="실패 원인 기록">실패</button>` : ''}
          <button class="icon" data-act="goal-edit" data-id="${g.id}" aria-label="수정">✎</button>
          <button class="icon" data-act="goal-del" data-id="${g.id}" aria-label="삭제">✕</button>
        </div>
      </li>`).join('')}</ul>`;
  }

  function viewGoals() {
    const t = today();
    const arc = D.prefs.arcade;
    const inArc = (g) => !arc || g.arcade === arc;
    const todays = D.goals.filter((g) => g.date === t && inArc(g));
    const pending = D.goals.filter((g) => g.date < t && !g.done);
    const upcoming = D.goals.filter((g) => g.date > t).sort((a, b) => a.date.localeCompare(b.date));
    const done = todays.filter((g) => g.done).length;
    return `
      <div class="view-head">
        <h1>오락실 체크리스트</h1>
        <button class="btn primary" data-act="goal-add">+ 목표 곡</button>
      </div>
      <div class="current-box">
        <label for="arcadeSel">방문 예정 오락실</label>
        <select id="arcadeSel" data-act="arcade-pick"><option value="">전체 (오락실 구분 없음)</option>${arcadeNames().map((a) => `<option ${a === arc ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>
        <button class="btn sm" data-act="arcade-add">+ 오락실</button>
      </div>
      <p class="muted">${t}${arc ? ` · ${esc(arc)}` : ''} · ${done}/${todays.length} 달성</p>
      ${todays.length ? progress(done, todays.length) : ''}
      ${goalList(todays)}
      ${pending.length ? `<div class="notice">지난 미완료 목표 ${pending.length}개 <button class="btn sm" data-act="goal-carry">오늘로 가져오기</button></div>` : ''}
      ${upcoming.length ? `<h2 class="section-title">예정된 목표</h2>${upcoming.map((g) => `<div class="muted small">${esc(g.date)}</div>${goalList([g])}`).join('')}` : ''}`;
  }

  function goalForm(g) {
    openForm(g ? '목표 수정' : '목표 곡 추가', [
      { name: 'game', label: '게임', type: 'select', options: gameOptions(), half: true },
      { name: 'date', label: '날짜', type: 'date', default: today(), half: true, required: true },
      { name: 'arcade', label: '오락실', list: arcadeNames(), default: D.prefs.arcade, placeholder: '집 · 비워 두면 구분 없음' },
      { name: 'song', label: '곡 이름', required: true },
      { name: 'chart', label: '난이도/패턴', placeholder: '예: 6B SC 13, EXH 18, MASTER 13+' },
      { name: 'target', label: '목표', placeholder: '예: 클리어, SSS, FC, 4단 합격' },
    ], g, (v) => {
      if (v.arcade) addArcade(v.arcade);
      if (g) Object.assign(g, v); else D.goals.push({ id: Store.uid(), done: false, ...v });
      commit(g ? '수정했습니다' : '목표를 추가했습니다');
    });
  }

  /* ---------- 뷰: 기록 ---------- */
  const platformOf = (id) => (gameInfo(id) || (D.customGames || []).find((g) => g.id === id) || {}).platform;
  const gamesOn = (p) => PLATFORMS.find(([k]) => k === p)[2].map((g) => [g.id, g.short])
    .concat(D.customGames.filter((g) => g.platform === p).map((g) => [g.id, g.name]));

  function viewRecords() {
    const games = gamesOn(state.platform);
    if (!games.some(([k]) => k === state.recordsTab)) state.recordsTab = games.length ? games[0][0] : '';
    const kinds = { djmax: recDjmax, sdvx: recSdvx, maimai: recMaimai };
    const body = !state.recordsTab
      ? '<p class="empty">이 플랫폼의 게임을 추가해 기록을 남겨 보세요.</p>'
      : (kinds[(gameInfo(state.recordsTab) || {}).kind] || recCustom)();
    return `
      <div class="view-head"><h1>게임별 성과 기록</h1></div>
      <div class="seg platform" role="tablist">${PLATFORMS.map(([k, l]) => `<button role="tab" class="${state.platform === k ? 'on' : ''}" data-act="plat-tab" data-tab="${k}">${l}</button>`).join('')}</div>
      <div class="seg games" role="tablist">${games.map(([k, l]) => `<button role="tab" class="${state.recordsTab === k ? 'on' : ''}" data-act="rec-tab" data-tab="${k}">${esc(l)}</button>`).join('')}
        <button class="add" data-act="cgame-add">+ 게임 추가</button></div>
      ${body}`;
  }

  /* 직접 추가한 게임: 곡별 기록 */
  function recCustom() {
    const builtin = gameInfo(state.recordsTab);
    const g = builtin || D.customGames.find((x) => x.id === state.recordsTab);
    const recs = D.customRecords.filter((r) => r.game === g.id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const resLabel = Object.fromEntries(CUSTOM_RESULTS);
    const cleared = recs.filter((r) => ['clear', 'fc', 'ap'].includes(r.result)).length;
    return `
      <div class="sub-head"><h2>${esc(g.name)}</h2>
        <span><button class="btn sm primary" data-act="crec-add">+ 곡 기록</button>
        ${builtin ? '' : `${Community.configured ? `<button class="btn sm" data-act="cgame-request" data-id="${g.id}">정식 신청</button>` : ''}<button class="icon" data-act="cgame-edit" data-id="${g.id}" aria-label="게임 수정">✎</button>
        <button class="icon" data-act="cgame-del" data-id="${g.id}" aria-label="게임 삭제">✕</button>`}</span></div>
      ${recs.length ? `<p class="muted">${recs.length}곡 · 클리어 이상 ${cleared}곡</p><div class="table-wrap"><table>
        <thead><tr><th>곡</th><th>난이도</th><th>점수/달성률</th><th>결과</th><th>목표</th><th>메모</th><th>날짜</th><th></th></tr></thead>
        <tbody>${recs.map((r) => `<tr>
          <td>${esc(r.song)}</td><td>${esc(r.chart)}</td><td><b>${esc(r.score)}</b></td><td>${esc(resLabel[r.result] || '-')}</td>
          <td>${esc(r.goal)}</td><td class="muted">${esc(r.memo)}</td><td class="muted small">${esc(r.date)}</td>
          <td class="actions">${photoBtn(r)}<button class="icon" data-act="crec-edit" data-id="${r.id}" aria-label="수정">✎</button><button class="icon" data-act="crec-del" data-id="${r.id}" aria-label="삭제">✕</button></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="empty">기록 없음</p>'}`;
  }

  function cgameForm(g) {
    openForm(g ? '게임 수정' : '게임 추가', [
      { name: 'name', label: '게임 이름', required: true, placeholder: '목록에 없는 게임' },
      { name: 'platform', label: '플랫폼', type: 'select', options: PLATFORMS.map(([k, l]) => [k, l]), default: state.platform },
      ...(!g && Community.configured ? [{ name: 'request', label: '', type: 'checkbox', checkLabel: '정식 게임으로 신청 (관리자가 승인하면 모두에게 추가돼요)', default: true }] : []),
    ], g, (v) => {
      const req = v.request; delete v.request;
      if (g) Object.assign(g, v);
      else { const id = 'g_' + Store.uid(); D.customGames.push({ id, ...v }); state.platform = v.platform; state.recordsTab = id; }
      commit(g ? '수정했습니다' : '게임을 추가했습니다');
      if (req) requestGame(v.name, v.platform);
    });
  }

  /* ---------- 정식 게임 (관리자가 승인한 게임) ----------
   * 서버 games 에서 승인된 게임을 기본 게임 목록에 끼워 넣는다. id 는 'x_' + 문서 id.
   * 내가 직접 추가했던 같은 이름 · 플랫폼 게임이 있으면 기록을 정식 게임으로 옮기고 직접 추가 게임은 지운다.
   */
  const installed = new Set();
  function installGames() {
    let changed = false;
    for (const sg of Community.games) {
      const id = 'x_' + sg.id;
      if (installed.has(id) || GAME_LIST.some((x) => x.id === id)) { installed.add(id); continue; }
      const plat = PLATFORMS.find(([k]) => k === sg.platform);
      if (!plat) continue;
      const info = { id, name: sg.name, short: sg.name, official: true };
      plat[2].push(info);
      GAME_LIST.push({ ...info, platform: sg.platform });
      GAME_SHORT[id] = sg.name;
      COMM_GAMES.splice(COMM_GAMES.length - 1, 0, [id, sg.name]);
      installed.add(id);
      const norm = (n) => String(n).toLowerCase().replace(/\s+/g, '');
      const mine = D.customGames.filter((c) => c.platform === sg.platform && norm(c.name) === norm(sg.name));
      for (const c of mine) {
        const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x.game === c.id) x.game = id; Object.values(x).forEach(walk); } };
        walk([D.customRecords, D.goals, D.memos, D.fails]);
        D.customGames = D.customGames.filter((y) => y.id !== c.id);
        if (state.recordsTab === c.id) state.recordsTab = id;
        changed = true;
      }
    }
    if (changed) { Store.data = D; Store.save(); }
    return changed;
  }
  function requestGame(name, platform) {
    Community.requestGame(name, platform).then((r) => {
      if (r === 'approved') { toast('이미 정식 게임이에요. 기록을 정식 게임으로 옮길게요'); Community.loadGames().catch(() => {}); }
      else toast(r === 'pending' ? '이미 누군가 신청했어요. 관리자 승인을 기다리는 중이에요' : '정식 게임으로 신청했어요. 관리자가 승인하면 모두에게 추가돼요');
    }).catch((e) => toast(`신청하지 못했어요: ${e.message}`));
  }
  function pendingPanel() {
    if (!Community.isAdmin) return '';
    return `<section class="panel">
      <h3>게임 신청 (관리자)</h3>
      ${Community.pending.length ? `<ul class="list">${Community.pending.map((g) => `<li class="item"><div class="item-main"><div class="item-title">${esc(g.name)}</div><div class="item-sub">${esc((PLATFORMS.find(([k]) => k === g.platform) || [0, g.platform])[1])}</div></div>
        <div class="item-actions"><button class="btn sm primary" data-act="game-approve" data-id="${esc(g.id)}" data-name="${esc(g.name)}">승인</button><button class="btn sm" data-act="game-reject" data-id="${esc(g.id)}" data-name="${esc(g.name)}">거절</button></div></li>`).join('')}</ul>` : '<p class="muted small">기다리는 신청이 없어요.</p>'}
      <div class="row"><button class="btn sm" data-act="game-pending-load">새로 고침</button></div>
      <p class="muted small">승인하면 바로 모두의 게임 목록에 정식으로 추가돼요. 이름은 승인할 때 고칠 수 있어요.</p>
    </section>`;
  }

  function crecForm(r) {
    openForm(r ? '기록 수정' : '곡 기록', [
      { name: 'song', label: '곡 이름', required: true },
      { name: 'chart', label: '난이도/패턴', half: true },
      { name: 'date', label: '날짜', type: 'date', default: today(), half: true },
      { name: 'score', label: '점수/달성률', placeholder: '예: 9,850,000 · 98.5%', half: true },
      { name: 'result', label: '결과', type: 'select', options: CUSTOM_RESULTS, half: true },
      { name: 'goal', label: '목표', placeholder: '예: EX 이상, 풀콤보' },
      { name: 'memo', label: '메모', type: 'textarea' },
      photoField(),
    ], r, (v) => {
      v.updated = today(); if (r) Object.assign(r, v); else D.customRecords.push({ id: Store.uid(), game: state.recordsTab, ...v });
      commit('기록을 저장했습니다');
    });
  }

  function djSongs() {
    const songs = [...D.djmax.songs].sort((a, b) => (b.rate || 0) - (a.rate || 0));
    const resLabel = Object.fromEntries(DJ_RESULTS);
    const withGoal = songs.filter((x) => x.goal != null);
    const byMode = DJ_MODES.map((m) => { const it = songs.filter((x) => x.mode === m); return { label: m, value: it.length ? Math.round((it.reduce((t, x) => t + (x.rate || 0), 0) / it.length) * 100) / 100 : 0, sub: `${it.length}곡` }; }).filter((r) => r.sub !== '0곡');
    return `<div class="sub-head"><h2>곡별 기록</h2><button class="btn sm primary" data-act="djs-add">+ 곡 기록</button></div>
      ${songs.length ? `<p class="muted">${songs.length}곡 · 맥스 콤보 이상 ${songs.filter((x) => ['maxcombo', 'perfect'].includes(x.result)).length}곡${withGoal.length ? ` · 목표 달성 ${withGoal.filter(djMet).length}/${withGoal.length}` : ''}</p>
      ${barChart(byMode, { unit: '%', max: 100, caption: '버튼별 평균 정확도' })}
      <div class="table-wrap"><table>
        <thead><tr><th>곡</th><th>패턴</th><th>정확도</th><th>목표</th><th>결과</th><th>메모</th><th>날짜</th><th></th></tr></thead>
        <tbody>${songs.map((x) => `<tr>
          <td>${esc(x.song)}</td><td>${esc(x.mode || '')} ${esc(x.chart || '')}${x.level ? ` ${esc(x.level)}` : ''}</td>
          <td><b>${x.rate != null ? x.rate.toFixed(2) + '%' : '-'}</b></td>
          <td>${x.goal != null ? (djMet(x) ? `<span class="ok">✔ ${x.goal}%</span>` : `${x.goal}% <span class="muted small">−${(x.goal - (x.rate || 0)).toFixed(2)}%</span>`) : '-'}</td>
          <td>${esc(resLabel[x.result] || '-')}</td><td class="muted">${esc(x.memo)}</td><td class="muted small">${esc(x.date)}</td>
          <td class="actions">${photoBtn(x)}<button class="icon" data-act="djs-edit" data-id="${x.id}" aria-label="수정">✎</button><button class="icon" data-act="djs-del" data-id="${x.id}" aria-label="삭제">✕</button></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="empty">곡마다 정확도와 목표 정확도를 기록하면, 목표의 98% 이상인 곡은 홈의 목표달성 임박에 떠요.</p>'}`;
  }

  function djSongForm(x) {
    openForm(x ? '곡 기록 수정' : '디맥 곡 기록', [
      { name: 'song', label: '곡 이름', required: true },
      { name: 'mode', label: '버튼', type: 'select', options: DJ_MODES.map((m) => [m, m]), default: '4B', half: true },
      { name: 'chart', label: '난이도', type: 'select', options: DJ_CHARTS.map((m) => [m, m]), default: 'MX', half: true },
      { name: 'level', label: '레벨', type: 'number', min: 1, max: 15, half: true, placeholder: '예: 12' },
      { name: 'rate', label: '정확도(%)', type: 'number', min: 0, max: 100, step: '0.01', required: true, half: true, placeholder: '예: 98.75' },
      { name: 'goal', label: '목표 정확도(%)', type: 'number', min: 0, max: 100, step: '0.01', half: true, placeholder: '예: 99.5' },
      { name: 'result', label: '결과', type: 'select', options: DJ_RESULTS, half: true },
      { name: 'date', label: '날짜', type: 'date', default: today(), half: true },
      { name: 'memo', label: '메모', type: 'textarea', placeholder: '막히는 구간, 배속 등' },
      photoField(),
    ], x, (v) => {
      v.updated = today(); if (x) Object.assign(x, v); else D.djmax.songs.push({ id: Store.uid(), ...v });
      commit(v.goal != null && v.rate >= v.goal ? '목표 달성!' : '기록을 저장했습니다');
    });
  }

  function recDjmax() {
    const ladder = [...D.djmax.ladder].sort(bySeasonDesc);
    const stageKey = (m) => String(m.stage || '');
    const byDlc = DJ_DLC.map((dlc) => ({ dlc, items: D.djmax.missions.filter((m) => m.dlc === dlc)
      .sort((a, b) => stageKey(a).localeCompare(stageKey(b), 'ko', { numeric: true })) })).filter((g) => g.items.length);
    return `
      <div class="sub-head"><h2>시즌별 래더</h2><button class="btn sm primary" data-act="ladder-add">+ 시즌 기록</button></div>
      ${ladder.length ? `<div class="table-wrap"><table>
        <thead><tr><th>시즌</th><th>배치 결과</th><th>배치 점수</th><th>현재 티어</th><th>메모</th><th></th></tr></thead>
        <tbody>${ladder.map((l) => `<tr>
          <td>시즌 ${esc(l.season)}</td><td>${esc(l.placement || '-')}</td><td>${l.placementScore ?? '-'}</td><td><b>${esc(l.tier || '-')}</b></td><td class="muted">${esc(l.note)}</td>
          <td class="actions">${photoBtn(l)}<button class="icon" data-act="ladder-edit" data-id="${l.id}" aria-label="수정">✎</button><button class="icon" data-act="ladder-del" data-id="${l.id}" aria-label="삭제">✕</button></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="empty">시즌 번호, 배치 결과, 현재 티어(예: 시즌 21 브론즈 2)를 기록하세요.</p>'}

      <div class="sub-head"><h2>DLC 미션 (스테이지별)</h2><button class="btn sm primary" data-act="mission-add">+ 미션</button></div>
      ${byDlc.length ? byDlc.map((g) => {
        const d = g.items.reduce((s, m) => s + (m.done || 0), 0);
        const t = g.items.reduce((s, m) => s + (m.total || 0), 0);
        const stages = countBy(g.items, stageKey).map(([k]) => k);
        const stageRows = stages.map((st) => { const it = g.items.filter((m) => stageKey(m) === st); const sd = it.reduce((s, m) => s + (m.done || 0), 0); const stt = it.reduce((s, m) => s + (m.total || 0), 0); return { label: st || '스테이지 없음', value: pct(sd, stt), sub: `${sd}/${stt}`, order: st }; })
          .sort((a, b) => a.order.localeCompare(b.order, 'ko', { numeric: true }));
        return `<div class="group"><div class="group-head"><b>${esc(g.dlc)}</b><span class="muted">${d}/${t} (${pct(d, t)}%)</span></div>${progress(d, t)}
          ${stageRows.length > 1 ? barChart(stageRows, { unit: '%', max: 100, caption: '스테이지별 진행도' }) : ''}
          <ul class="list">${g.items.map((m) => `<li class="item ${m.done >= m.total ? 'done' : ''}">
            <div class="item-main"><div class="item-title">${m.stage ? `<span class="chip">${esc(m.stage)}</span> ` : ''}${esc(m.name)}</div>
              <div class="item-sub">${m.done}/${m.total}${m.note ? ' · ' + esc(m.note) : ''}</div>${progress(m.done, m.total)}</div>
            <div class="item-actions">${photoBtn(m)}
              <button class="icon" data-act="mission-step" data-id="${m.id}" data-d="-1" aria-label="진행도 -1">−</button>
              <button class="icon" data-act="mission-step" data-id="${m.id}" data-d="1" aria-label="진행도 +1">+</button>
              <button class="icon" data-act="mission-edit" data-id="${m.id}" aria-label="수정">✎</button>
              <button class="icon" data-act="mission-del" data-id="${m.id}" aria-label="삭제">✕</button>
            </div></li>`).join('')}</ul></div>`;
      }).join('') : '<p class="empty">테크니카 DLC 미션을 스테이지별로 추가하고 진행도를 +/−로 관리하세요.</p>'}

      ${djSongs()}`;
  }

  function recSdvx() {
    const S = sv();
    const P = svPlat();
    const cur = svCur(P);
    const stats = sdvxStats(P);
    const mine = S.attempts.filter((a) => a.platform === P);
    const recent = [...mine].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 30);
    const songs = [...S.songs].sort((a, b) => (b.score || 0) - (a.score || 0));
    const markLabel = Object.fromEntries(SV_MARKS);
    const gradeRows = SV_GRADES.map(([, g]) => ({ label: g, value: songs.filter((x) => svGrade(x.score) === g).length })).filter((r) => r.value);
    return `
      ${state.recordsTab === 'sdvxpc' ? `<div class="seg sv-server" role="tablist">${[['usta', 'USTA (한섭)'], ['konaste', '코나스테 (일섭)']].map(([k, l]) => `<button role="tab" class="${P === k ? 'on' : ''}" data-act="sv-server" data-tab="${k}">${l}</button>`).join('')}</div>` : ''}
      <h2 class="sv-title">${esc(SV_SHORT[P])} 스킬 애널라이저</h2>
      <div class="current-box">
        <label for="sdvxCurrent">지금 도전 중인 단</label>
        <select id="sdvxCurrent" data-act="sdvx-current"><option value="">선택 안 함</option>${SDVX_LEVELS.map((l) => `<option value="${l}" ${cur === l ? 'selected' : ''}>${fmtLevel(l)}</option>`).join('')}</select>
        ${cur ? (() => { const st = stats.find((x) => x.level === cur); const best = Math.max(0, ...mine.filter((a) => a.level === cur).map((a) => a.rate || 0)); return `<span class="muted">${st ? `${st.tries}회 도전 · ${st.clears}회 합격 · 최고 달성률 ${best}%` : '아직 도전 기록 없음'}</span>`; })() : ''}
      </div>
      <div class="sub-head"><h2>단별 클리어율</h2><button class="btn sm primary" data-act="sdvx-add">+ 도전 기록</button></div>
      ${barChart(stats.map((x) => ({ label: fmtLevel(x.level), value: x.rate, sub: `${x.clears}/${x.tries}` })), { unit: '%', max: 100, empty: `${SV_SHORT[P]} 도전 기록을 추가하면 단별 클리어율이 계산됩니다.` })}
      ${recent.length ? `<h3 class="section-title">최근 도전</h3><div class="table-wrap"><table>
        <thead><tr><th>날짜</th><th>단</th><th>결과</th><th>달성률</th><th>도달</th><th>메모</th><th></th></tr></thead>
        <tbody>${recent.map((a) => `<tr>
          <td>${esc(a.date)}</td><td>${fmtLevel(a.level)}</td>
          <td>${a.cleared ? '<span class="ok">✔ 합격</span>' : '<span class="ng">✕ 불합격</span>'}</td>
          <td>${a.rate != null ? a.rate + '%' : '-'}</td><td>${a.cleared ? '-' : `${a.reached || '-'}곡째`}</td><td class="muted">${esc(a.note)}</td>
          <td class="actions">${photoBtn(a)}<button class="icon" data-act="sdvx-edit" data-id="${a.id}" aria-label="수정">✎</button><button class="icon" data-act="sdvx-del" data-id="${a.id}" aria-label="삭제">✕</button></td>
        </tr>`).join('')}</tbody></table></div>` : ''}

      <p class="muted small sv-note">곡별 성과는 사볼 · 집볼(USTA · 코나스테) 기록이 같이 쌓이고, 기록마다 어디서 했는지 표시돼요.</p>
      <div class="sub-head"><h2>곡별 성과</h2><button class="btn sm primary" data-act="svs-add">+ 곡 기록</button></div>
      ${songs.length ? `${barChart(gradeRows, { unit: '곡', caption: '등급 분포' })}
      <div class="table-wrap"><table>
        <thead><tr><th>곡</th><th>난이도</th><th>점수</th><th>등급</th><th>마크</th><th>어디서</th><th>메모</th><th>날짜</th><th></th></tr></thead>
        <tbody>${songs.map((x) => `<tr>
          <td>${esc(x.song)}</td><td>${esc(x.chart)}${x.level ? ` ${esc(x.level)}` : ''}</td>
          <td><b>${(x.score ?? 0).toLocaleString()}</b></td><td>${svGrade(x.score)}</td>
          <td>${x.mark ? esc(markLabel[x.mark] || x.mark) : '-'}</td><td>${platChip(x.platform)}</td>
          <td class="muted">${esc(x.memo)}</td><td class="muted small">${esc(x.date)}</td>
          <td class="actions">${photoBtn(x)}<button class="icon" data-act="svs-edit" data-id="${x.id}" aria-label="수정">✎</button><button class="icon" data-act="svs-del" data-id="${x.id}" aria-label="삭제">✕</button></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="empty">곡 점수를 기록하면 등급(S, AAA+ …)이 자동으로 계산돼요.</p>'}`;
  }

  function recMaimai() {
    const songs = [...D.maimai.songs].sort((a, b) => (b.achievement || 0) - (a.achievement || 0));
    const rankRows = countBy(songs, (s) => maiRank(s.achievement || 0));
    const order = MAI_RANKS.map((r) => r[1]);
    rankRows.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
    return `
      <div class="sub-head"><h2>목표 곡별 달성률</h2><button class="btn sm primary" data-act="mai-add">+ 곡 기록</button></div>
      ${songs.length ? `${barChart(rankRows.map(([k, v]) => ({ label: k, value: v })), { unit: '곡', caption: '랭크 분포' })}
      <div class="table-wrap"><table>
        <thead><tr><th>곡</th><th>난이도</th><th>Lv</th><th>달성률</th><th>랭크</th><th>목표</th><th>FC/AP</th><th>메모</th><th></th></tr></thead>
        <tbody>${songs.map((s) => `<tr>
          <td>${esc(s.title)}</td><td>${esc(s.chart)}</td><td>${esc(s.level)}</td>
          <td><b>${(s.achievement ?? 0).toFixed(4)}%</b></td>
          <td>${maiRank(s.achievement || 0)}</td>
          <td>${s.goalRank ? (maiMet(s) ? `<span class="ok">✔ ${esc(s.goalRank)}</span>` : `${esc(s.goalRank)} <span class="muted small">−${(rankMin(s.goalRank) - (s.achievement || 0)).toFixed(4)}%</span>`) : '-'}</td>
          <td>${s.fc && s.fc !== '-' ? `<b>${esc(s.fc)}</b>` : '-'}</td><td class="muted">${esc(s.memo)}</td>
          <td class="actions">${photoBtn(s)}<button class="icon" data-act="mai-edit" data-id="${s.id}" aria-label="수정">✎</button><button class="icon" data-act="mai-del" data-id="${s.id}" aria-label="삭제">✕</button></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="empty">곡별 달성률을 기록하면 랭크가 자동으로 계산됩니다.</p>'}`;
  }

  /* ---------- 뷰: 연습 메모 ---------- */
  function viewMemos() {
    const pri = { high: 0, mid: 1, low: 2 };
    const list = [...D.memos].sort((a, b) => (a.status === 'done') - (b.status === 'done') || pri[a.priority] - pri[b.priority]);
    const priLabel = { high: '높음', mid: '보통', low: '낮음' };
    return `
      <div class="view-head"><h1>집에서 연습할 패턴</h1><button class="btn primary" data-act="memo-add">+ 메모</button></div>
      ${list.length ? `<div class="memo-grid">${list.map((m) => `
        <article class="memo ${m.status === 'done' ? 'done' : ''} pri-${m.priority}">
          <header><span class="badge ${badgeClass(m.game)}">${esc(gameName(m.game))}</span> <b>${esc(m.song)}</b> <span class="muted">${esc(m.chart)}</span></header>
          ${m.section ? `<div class="item-sub">구간: ${esc(m.section)}</div>` : ''}
          <p>${esc(m.memo).replace(/\n/g, '<br>')}</p>
          <footer>
            <span class="muted small">우선순위 ${priLabel[m.priority]} · ${m.status === 'done' ? '완료' : '연습 중'}</span>
            <span>
              <button class="btn sm" data-act="memo-toggle" data-id="${m.id}">${m.status === 'done' ? '다시 연습' : '완료'}</button>
              <button class="icon" data-act="memo-edit" data-id="${m.id}" aria-label="수정">✎</button>
              <button class="icon" data-act="memo-del" data-id="${m.id}" aria-label="삭제">✕</button>
            </span>
          </footer>
        </article>`).join('')}</div>` : '<p class="empty">메모 없음</p>'}`;
  }

  function memoForm(m, prefill) {
    openForm(m ? '연습 메모 수정' : '연습 메모 추가', [
      { name: 'game', label: '게임', type: 'select', options: gameOptions(), half: true },
      { name: 'priority', label: '우선순위', type: 'select', options: [['high', '높음'], ['mid', '보통'], ['low', '낮음']], default: 'mid', half: true },
      { name: 'song', label: '곡 이름', required: true },
      { name: 'chart', label: '난이도/패턴' },
      { name: 'section', label: '구간', placeholder: '예: 후반 트릴, 1:20~ 변속' },
      { name: 'memo', label: '연습 메모', type: 'textarea', required: true, placeholder: '손배치, 연습 방법, 체크 포인트…' },
    ], m || prefill, (v) => {
      if (m) Object.assign(m, v); else D.memos.push({ id: Store.uid(), status: 'todo', created: today(), ...v });
      commit('메모를 저장했습니다');
    });
  }

  /* ---------- 뷰: 약점 분석 ---------- */
  function viewWeak() {
    const tabs = [['log', '실패 로그'], ['analysis', '분석']];
    return `
      <div class="view-head"><h1>약점 분석</h1><button class="btn primary" data-act="fail-add">+ 실패 기록</button></div>
      <div class="filters">
        <div class="seg">${tabs.map(([k, l]) => `<button class="${state.weakTab === k ? 'on' : ''}" data-act="weak-tab" data-tab="${k}">${l}</button>`).join('')}</div>
        <select data-act="filter-game" aria-label="게임">${gameOptions(true).map(([k, l]) => `<option value="${k}" ${state.gameFilter === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select data-act="filter-period" aria-label="기간">${[['7', '최근 7일'], ['14', '최근 2주'], ['30', '최근 30일'], ['90', '최근 90일'], ['all', '전체 기간']].map(([k, l]) => `<option value="${k}" ${state.period === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      ${state.weakTab === 'log' ? failLog() : failAnalysis()}`;
  }

  function failLog() {
    const list = filteredFails().sort((a, b) => b.date.localeCompare(a.date));
    let head = '';
    if (state.tagFilter) {
      // 이 원인으로 실패한 곡 모아 보기 (복습용)
      const bySong = new Map();
      list.forEach((f) => { const k = `${f.game}|${f.song}|${f.chart || ''}`; const v = bySong.get(k) || { f, n: 0 }; v.n++; bySong.set(k, v); });
      const songs = [...bySong.values()].sort((a, b) => b.n - a.n);
      head = `<div class="tag-filter"><span>실패 원인 <span class="tag on">${esc(state.tagFilter)}</span> 으로 실패한 곡 <b>${songs.length}곡</b></span><button class="btn sm" data-act="tag-filter" data-tag="">✕ 태그 필터 끄기</button></div>
        ${songs.length ? `<ul class="review">${songs.map(({ f, n }) => `<li><span class="badge ${badgeClass(f.game)}">${esc(gameName(f.game))}</span> <b>${esc(f.song)}</b> <span class="muted">${esc(f.chart || '')}</span> <span class="num">${n}회</span> <span class="muted small">마지막 ${esc(f.date)}</span></li>`).join('')}</ul>` : ''}
        <h3 class="section-title">실패 기록</h3>`;
    }
    if (!list.length) return head + '<p class="empty">이 기간에 실패 기록 없음</p>';
    return head + `<ul class="list">${list.map((f) => `
      <li class="item">
        <div class="item-main">
          <div class="item-title"><span class="badge ${badgeClass(f.game)}">${esc(gameName(f.game))}</span> ${esc(f.song)} <span class="muted">${esc(f.chart)}</span></div>
          <div class="item-sub">${esc(f.date)}${f.result ? ' · ' + esc(f.result) : ''}</div>
          <div class="tags">${(f.tags || []).map((t) => `<button class="tag on" data-act="tag-filter" data-tag="${esc(t)}" title="이 원인으로 실패한 곡만 보기">${esc(t)}</button>`).join('')}</div>
          ${f.note ? `<div class="item-sub">${esc(f.note)}</div>` : ''}
        </div>
        <div class="item-actions">
          <button class="btn sm" data-act="memo-from-fail" data-id="${f.id}" title="연습 메모로 만들기">메모화</button>
          <button class="icon" data-act="fail-edit" data-id="${f.id}" aria-label="수정">✎</button>
          <button class="icon" data-act="fail-del" data-id="${f.id}" aria-label="삭제">✕</button>
        </div>
      </li>`).join('')}</ul>`;
  }

  function failAnalysis() {
    const list = filteredFails();
    if (!list.length) return '<p class="empty">분석할 실패 기록이 없습니다.</p>';
    const tags = countBy(list, (f) => f.tags).slice(0, 10);
    const songs = countBy(list, (f) => `${f.song}${f.chart ? ' · ' + f.chart : ''}`).slice(0, 8);
    const games = countBy(list, (f) => gameName(f.game));
    const top = tags[0];
    const share = top ? Math.round((top[1] / list.length) * 100) : 0;
    const topSongTags = top ? countBy(list.filter((f) => (f.tags || []).includes(top[0])), (f) => f.song).slice(0, 3).map((x) => x[0]) : [];
    return `
      <div class="insight">
        <div class="stat">${list.length}<small>회 실패</small></div>
        ${top ? `<p><b>${esc(top[0])}</b> ${top[1]}회 (${share}%)${topSongTags.length ? ` · ${topSongTags.map((s) => esc(s)).join(', ')}` : ''}</p>` : ''}
      </div>
      <div class="grid2">
        <section class="panel"><h3>실패 원인 태그 빈도</h3>${barChart(tags.map(([k, v]) => ({ label: k, value: v })), { unit: '회' })}</section>
        <section class="panel"><h3>자주 실패하는 곡</h3>${barChart(songs.map(([k, v]) => ({ label: k, value: v })), { unit: '회' })}</section>
        ${state.gameFilter === 'all' ? `<section class="panel"><h3>게임별 실패 수</h3>${barChart(games.map(([k, v]) => ({ label: k, value: v })), { unit: '회' })}</section>` : ''}
      </div>`;
  }

  function failForm(f, prefill) {
    openForm(f ? '실패 기록 수정' : '실패 원인 기록', [
      { name: 'game', label: '게임', type: 'select', options: gameOptions(), half: true },
      { name: 'date', label: '날짜', type: 'date', default: today(), half: true, required: true },
      { name: 'song', label: '곡 이름', required: true },
      { name: 'chart', label: '난이도/패턴' },
      { name: 'result', label: '결과', placeholder: '예: 97.8%, 게이지 62%, 3곡째 낙' },
      { name: 'tags', label: '실패 원인 태그', type: 'tags' },
      { name: 'note', label: '메모', type: 'textarea', placeholder: '어디서 왜 무너졌는지' },
    ], f || prefill, (v) => {
      if (f) Object.assign(f, v); else D.fails.push({ id: Store.uid(), ...v });
      commit('실패 원인을 기록했습니다');
    });
  }

  /* ---------- 뷰: 설정 / 버전 기록 ---------- */
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (state.view === 'settings') render(); });
  const isAndroidWeb = () => /Android/.test(navigator.userAgent) && !window.beatlogAndroid;
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  /** Android 웹: Chrome 웹 앱 설치 + APK 다운로드 */
  function androidInstallBox() {
    return `<div class="android-box">
      <b>Android 앱</b>
      <div class="row">
        ${!isStandalone() ? `<button class="btn primary" data-act="pwa-install">Chrome 웹 앱 설치</button>` : ''}
        <a class="btn" href="${Updater.apkUrl()}" download>APK 다운로드</a>
      </div>
      <p class="muted small">APK는 처음 설치할 때 "출처를 알 수 없는 앱 설치 허용"이 필요합니다. 설치한 뒤에는 앱 안에서 자동으로 업데이트됩니다.</p>
    </div>`;
  }

  function platformLabel() {
    const ua = navigator.userAgent;
    if (window.beatlogAndroid) return 'Android 앱 (APK)';
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (window.beatlogDesktop) return 'PC 데스크톱 앱';
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return standalone ? 'iOS 웹 앱 (홈 화면)' : 'iOS 웹 (Safari)';
    if (/Android/.test(ua)) return standalone ? 'Android 설치된 웹 앱' : 'Android 웹';
    return standalone ? 'PC 설치된 웹 앱' : (matchMedia('(max-width: 760px)').matches ? '웹 (모바일 화면)' : '웹 (PC 화면)');
  }

  function viewSettings() {
    const counts = `래더 ${D.djmax.ladder.length} · 미션 ${D.djmax.missions.length} · 디맥 곡 ${D.djmax.songs.length} · 사볼/집볼 단 도전 ${sv().attempts.length} · 곡 ${sv().songs.length} · maimai ${D.maimai.songs.length} · 직접 추가 게임 ${D.customGames.length}(기록 ${D.customRecords.length}) · 목표 ${D.goals.length} · 메모 ${D.memos.length} · 실패 ${D.fails.length}`;
    const th = Theme.current;
    return `
      <div class="view-head"><h1>설정</h1><button class="btn" data-act="help-page" data-page="Home">사용법</button></div>

      <section class="panel">
        <h3>테마</h3>
        <div class="skins">
          <button class="skin ${!th.skin ? 'on' : ''}" data-act="theme-skin" data-skin="" style="--sb:#0f0f0e;--ss:#1e1e1c;--sa:${th.accent === 'custom' ? th.custom : (Theme.ACCENTS.find((a) => a.id === th.accent) || Theme.ACCENTS[0]).color};--st:#e9e6df"><i></i>기본 (노트)</button>
          ${Theme.all().map((s) => `<button class="skin ${th.skin === s.id ? 'on' : ''}" data-act="theme-skin" data-skin="${esc(s.id)}" style="--sb:${s.bg};--ss:${s.surface2};--sa:${s.accent};--st:${s.text}"><i></i>${esc(s.name)}${s.id.startsWith('m_') ? ' <small class="muted">내 테마</small>' : ''}</button>`).join('')}
        </div>
        ${!th.skin ? `<div class="seg">${Theme.MODES.map(([k, l]) => `<button class="${th.mode === k ? 'on' : ''}" data-act="theme-mode" data-mode="${k}">${l}</button>`).join('')}</div>` : ''}
        <h4 class="sub">형광펜 색</h4>
        <div class="swatches">
          ${th.skin ? `<button class="swatch ${!th.skinAccent ? 'on' : ''}" style="--c:${(Theme.all().find((x) => x.id === th.skin) || {}).accent}" data-act="theme-accent" data-accent=""><span></span>테마 기본</button>` : ''}
          ${Theme.ACCENTS.map((a) => `<button class="swatch ${(th.skin ? th.skinAccent : th.accent) === a.id ? 'on' : ''}" style="--c:${a.color}" data-act="theme-accent" data-accent="${a.id}" title="${a.name}"><span></span>${a.name}</button>`).join('')}
          <label class="swatch ${(th.skin ? th.skinAccent : th.accent) === 'custom' ? 'on' : ''}" title="직접 고르기"><input type="color" value="${th.custom}" data-act="theme-custom">직접</label>
        </div>
        <h4 class="sub">테마 만들기</h4>
        <div class="row">
          <button class="btn sm primary" data-act="theme-make">+ 새 테마 만들기</button>
          <button class="btn sm" data-act="theme-make" data-s="1">S-에디터</button>
          <button class="btn sm" data-act="theme-make" data-s="2">ML-에디터</button>
          <button class="btn sm" data-act="theme-import">테마 가져오기</button>
          ${th.skin && th.skin.startsWith('m_') ? `<button class="btn sm" data-act="theme-make" data-id="${esc(th.skin)}">지금 테마 고치기</button>
          <button class="btn sm" data-act="theme-make" data-id="${esc(th.skin)}" data-s="1">S-에디터로 고치기</button>
          <button class="btn sm" data-act="theme-make" data-id="${esc(th.skin)}" data-s="2">ML-에디터로 고치기</button>
          <button class="btn sm" data-act="theme-share" data-id="${esc(th.skin)}">커뮤니티에 공유</button>
          <button class="btn sm" data-act="theme-export" data-id="${esc(th.skin)}">내보내기</button>
          <button class="btn sm ghost" data-act="theme-del" data-id="${esc(th.skin)}">지우기</button>` : ''}
        </div>
        <p class="muted small">지금 보이는 색에서 시작해서 바탕 · 글자 · 형광펜 색을 골라 나만의 테마를 만들 수 있어요. <b>S-에디터</b>에서는 합격 · 실패 · 게임 색, 모서리 둥글기, 구분선, 그림자, 글꼴, 형광펜 굵기, 바탕 무늬까지 세세하게 바꿀 수 있어요. <b>ML-에디터</b>는 S-에디터에 더해 메뉴 위치 · 메뉴 표시 · 내용 폭 · 간격 · 위쪽 바 · 글자 크기 같은 <b>레이아웃</b>까지 바꿔요. 만든 테마는 커뮤니티 <b>테마</b> 게시판에 올려 다른 사람과 나눌 수 있어요.</p>
      </section>

      ${Updater.isWeb() ? `<section class="panel">
        <h3>버전</h3>
        <p>지금 빌드 <b>${esc(APP_VERSION_LABEL)}</b> <span class="muted small">· 코드 ${VERSION_CODE}</span></p>
        <p class="muted small">웹은 열 때마다 알아서 최신 버전으로 열려요. 따로 업데이트할 필요 없어요.</p>
        <div class="row"><a class="btn" href="#changelog" data-nav="changelog">업데이트 내역</a></div>
      </section>` : `<section class="panel">
        <h3>업데이트</h3>
        <p>지금 빌드 <b>${esc(APP_VERSION_LABEL)}</b> <span class="muted small">· 코드 ${VERSION_CODE}</span></p>
        <div class="row">
          <button class="btn primary" data-act="update-check">업데이트 확인</button>
          <a class="btn" href="#changelog" data-nav="changelog">업데이트 내역</a>
        </div>
        <label class="check"><input type="checkbox" data-act="update-auto" ${Updater.auto ? 'checked' : ''}> 자동 업데이트 <span class="muted small">(켜면 앱을 켤 때 묻지 않고 바로 설치)</span></label>
        <p class="muted small" id="channels">서버 버전 확인 중…</p>
      </section>`}

      <section class="panel">
        <h3>오락실</h3>
        ${arcadePanel()}
        <button class="btn sm" data-act="arcade-add">+ 오락실 추가</button>
      </section>

      <section class="panel">
        <h3>실패 원인 태그</h3>
        <div class="tags">${D.tags.map((t) => `<span class="tag on">${esc(t)} <button class="x" data-act="tag-del" data-tag="${esc(t)}" aria-label="${esc(t)} 삭제">×</button></span>`).join('')}</div>
        <div class="row"><input type="text" id="newTag" placeholder="새 태그"><button class="btn" data-act="tag-add">추가</button></div>
      </section>

      ${pendingPanel()}

      ${accountPanel()}

      <section class="panel">
        <h3>커뮤니티 닉네임</h3>
        <div class="row"><input type="text" id="nickInput" maxlength="20" value="${esc(Community.nick)}" placeholder="닉네임 (최대 20자)"><button class="btn" data-act="nick-save">저장</button></div>
        <p class="muted small">닉네임 옆 배지: ${(() => { const g = Community.mainBadge(); return g ? `${g.split('|').map(mainBadgeHtml).join(' ')} (최근 30일 가장 많이 한 게임${g.includes('|') ? ' · 기록 수가 같아서 같이 붙어요' : ''}, 글 · 댓글 쓸 때 붙어요)` : '최근 30일 기록이 없어서 아직 안 붙어요 (기록을 남기면 가장 많이 한 게임이 붙어요)'; })()}</p>
      </section>

      <section class="panel">
        <h3>내 기록</h3>
        <p class="muted">${Sync.active ? '로그인해 있어서 기록이 계정에도 저장돼요. 같은 계정으로 로그인한 기기끼리 이어져요.' : '로그인하지 않으면 기록은 이 기기 안에만 저장돼요. 기기를 옮기거나 기록을 지키려면 로그인하세요.'}</p>
        <p class="small">${counts}</p>
      </section>

      <section class="panel">
        <h3>앱 정보</h3>
        <p>${APP_NAME} ${esc(APP_VERSION_LABEL)}</p>
        <img class="madeby-img" src="icons/madeby.png" alt="made by cupompu" width="204" height="48">
        <p class="small">지금 실행 환경: <b>${esc(platformLabel())}</b></p>
        <ul class="small install-help">
          <li><b>웹</b> 브라우저에서 바로. 폭이 좁으면 모바일 화면으로 바뀜</li>
          <li><b>iOS</b> 웹만 지원. Safari 공유 버튼 → 홈 화면에 추가</li>
          <li><b>Android</b> Chrome에서 웹 앱 설치, 또는 APK</li>
          <li><b>PC</b> Chrome/Edge 주소창의 설치 버튼, 또는 <a href="${Updater.exeUrl()}" download>Windows 앱(exe)</a></li>
        </ul>
        ${window.beatlogAndroid ? '' : androidInstallBox()}
      </section>

      <section class="panel danger">
        <h3>초기화</h3>
        <button class="btn danger" data-act="reset">모든 데이터 삭제</button>
      </section>`;
  }

  /* ---------- 계정 (이메일 로그인 · 이메일 링크 로그인) ---------- */
  function accountPanel() {
    if (!Community.configured) return '';
    const u = Community.user;
    const policy = `<p class="muted small">로그인하면 이메일 주소가 Firebase(Google)에 저장됩니다. <a href="#privacy" data-act="help-page" data-page="${PRIV}">개인정보 처리방침</a></p>`;
    if (!Community.authReady) {
      Community.ensure().catch(() => {});
      return `<section class="panel"><h3>계정</h3><p class="muted">로그인 상태 확인 중…</p>${policy}</section>`;
    }
    if (!u || u.anon) {
      return `<section class="panel"><h3>계정</h3>
        <p>로그인하지 않음 <span class="muted small">(익명으로 커뮤니티 이용 중)</span></p>
        <div class="row">
          <button class="btn primary" data-act="auth-login">이메일 로그인</button>
          <button class="btn" data-act="auth-signup">가입</button>
          <button class="btn" data-act="auth-link">이메일 링크로 로그인</button>
        </div>
        <div class="row"><button class="btn sm" data-act="auth-paste">받은 링크 붙여 넣기</button></div>
        <p class="muted small">이메일로 로그인하면 기록이 계정에 올라가 웹 · PC 앱 · 모바일 앱에서 같이 쓸 수 있습니다. GAME BOX 와 같은 계정(통합회원)으로 로그인돼요. 지금 익명으로 쓴 글은 이 기기에서 이메일 + 비밀번호로 가입하면 그 계정으로 옮겨집니다.</p>
        ${policy}</section>`;
    }
    return `<section class="panel"><h3>계정</h3>
      <p><b>${esc(u.email)}</b> ${u.verified ? '<span class="badge">인증됨</span>' : '<span class="muted small">(메일 인증 전)</span>'}${Community.isAdmin ? ` <span class="badge admin">관리자</span>${Community.showAdminBadge ? '' : ' <span class="muted small">(닉네임에 cupompu가 없어서 글에는 관리자 표시가 안 붙어요)</span>'}` : ''}</p>
      ${u.verified ? '' : `<div class="notice"><span>받은 메일의 인증 링크를 누른 뒤 "인증 확인"을 누르세요. ${MAIL_NOTE}${Community.verifyError ? `<br><span class="ng small">보내지 못했습니다: ${esc(Community.verifyError)}</span>` : ''}</span>
        <span class="row" style="margin:0"><button class="btn sm primary" data-act="auth-verify-check">인증 확인</button><button class="btn sm" data-act="auth-verify-send">인증 메일 다시 보내기</button></span></div>`}
      <div class="row">
        <button class="btn" data-act="auth-logout">로그아웃</button>
        <button class="btn" data-act="auth-reset-me">비밀번호 변경 메일</button>
        <button class="btn danger" data-act="auth-delete">계정 삭제</button>
      </div>
      <h4 class="sub">기기 간 동기화</h4>
      <p class="small">이 계정으로 로그인한 웹 · PC 앱 · 모바일 앱이 같은 기록을 씁니다. 바꾸면 바로 계정에 올라가고, 다른 기기는 켜거나 화면으로 돌아올 때 받습니다.</p>
      <p class="small" id="syncStatus">${esc(syncText())}</p>
      <div class="row">
        <button class="btn primary" data-act="sync-now">지금 동기화</button>
        ${Sync.status === 'conflict' ? '<button class="btn" data-act="sync-resolve">어느 기록을 쓸지 고르기</button>' : ''}
      </div>
      <label class="check"><input type="checkbox" data-act="sync-auto" ${Sync.auto ? 'checked' : ''}> 자동 동기화 <span class="muted small">(끄면 "지금 동기화"를 누를 때만)</span></label>
      ${policy}</section>`;
  }

  function syncText() {
    const t = Sync.lastAt ? new Date(Sync.lastAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    switch (Sync.status) {
      case 'syncing': return '동기화 중…';
      case 'idle': return t ? `동기화됨 · 마지막 ${t}` : '동기화됨';
      case 'offline': return `오프라인 · ${Sync.error}`;
      case 'error': return `동기화 실패 · ${Sync.error}`;
      case 'conflict': return '이 기기와 다른 기기에서 둘 다 기록이 바뀌었습니다. 어느 기록을 쓸지 골라 주세요';
      default: return '연결 중…';
    }
  }

  /** 이 기기와 서버 둘 다 바뀌었을 때 고르게 한다 */
  function conflictModal(remote) {
    const when = remote && remote.rev ? new Date(remote.rev).toLocaleString('ko-KR') : '';
    $('#modalTitle').textContent = '어느 기록을 쓸까요?';
    $('#modalBody').innerHTML = `<div class="info-body">
      <p>계정에 있는 기록과 이 기기의 기록이 서로 다릅니다.</p>
      <p class="small muted">계정 쪽: ${esc(remote && remote.device ? remote.device : '다른 기기')}${when ? ` · ${esc(when)}` : ''}</p>
      <div class="choice">
        <button type="button" class="btn primary" data-sync="merge">합치기 <small>둘 다 남김 (추천)</small></button>
        <button type="button" class="btn" data-sync="remote">계정 기록 쓰기 <small>이 기기 기록은 버림</small></button>
        <button type="button" class="btn" data-sync="local">이 기기 기록 쓰기 <small>계정 기록을 덮어씀</small></button>
      </div>
</div>`;
    $('#modalOk').style.display = 'none';
    $('#modalBody').querySelectorAll('[data-sync]').forEach((b) => b.addEventListener('click', async () => {
      const c = b.dataset.sync;
      if (c === 'remote' && !(await ask('이 기기 기록을 버리고 계정 기록으로 바꿀까요?'))) return;
      if (c === 'local' && !(await ask('계정 기록을 이 기기 기록으로 덮어쓸까요?'))) return;
      $('#modal').close();
      Sync.resolve(c).then(() => toast('동기화했습니다')).catch((e) => toast(e.message));
    }));
    $('#modal').addEventListener('close', () => { $('#modalOk').style.display = ''; }, { once: true });
    $('#modal').showModal();
  }

  const emailField = (v) => ({ name: 'email', label: '이메일', type: 'email', required: true, placeholder: 'you@example.com' });
  // 인증 · 로그인 메일은 Firebase 프로젝트(rdcmsg) 이름으로 간다
  const MAIL_FROM = 'noreply@rdcmsg.firebaseapp.com';
  const MAIL_NOTE = `메일은 <b>rdcmsg</b> (${MAIL_FROM}) 에서 갑니다. 안 보이면 스팸함도 확인하세요.`;

  /** 메일을 보낸 뒤 보낸 주소를 알려 준다 */
  const mailDo = (p, to, what) => p.then(() => {
    render();
    if (what === '가입 인증' && Community.verifyError) { toast(`가입했지만 인증 메일을 보내지 못했습니다: ${Community.verifyError}`); return; }
    if ($('#modal').open) $('#modal').close();
    infoModal('메일을 보냈습니다', `<p><b>${esc(to)}</b> 로 ${esc(what)} 메일을 보냈습니다.</p><p>${MAIL_NOTE}</p>`);
  }).catch((e) => toast(e.message));

  const authDo = (p, ok) => p.then(() => { if (ok) toast(ok); render(); }).catch((e) => toast(e.message));

  function loginForm() {
    openForm('이메일 로그인', [emailField(), { name: 'password', label: '비밀번호', type: 'password', required: true }], null, (v) => {
      authDo(Community.signIn(v.email, v.password), '로그인했습니다');
    }, '로그인');
    const box = $('#modalBody');
    box.insertAdjacentHTML('beforeend', '<p class="small"><button type="button" class="btn sm" id="forgotPw">비밀번호를 잊었어요</button></p>');
    $('#forgotPw').onclick = () => {
      const email = $('#modalForm').elements.email.value.trim();
      if (!email) { toast('이메일을 먼저 입력해 주세요'); return; }
      mailDo(Community.resetPassword(email), email, '비밀번호 재설정');
    };
  }

  function signupForm() {
    openForm('가입', [
      emailField(),
      { name: 'password', label: '비밀번호 (6자 이상)', type: 'password', required: true },
      { name: 'password2', label: '비밀번호 확인', type: 'password', required: true },
      { name: 'agree', type: 'checkbox', checkLabel: '개인정보 처리방침에 동의합니다' },
    ], null, (v) => {
      if (v.password !== v.password2) { toast('비밀번호가 서로 다릅니다'); return; }
      if (!v.agree) { toast('개인정보 처리방침에 동의해야 가입할 수 있습니다'); return; }
      mailDo(Community.signUp(v.email, v.password), v.email, '가입 인증');
    }, '가입');
    $('#modalBody').insertAdjacentHTML('beforeend', `<p class="muted small">가입하면 인증 메일이 갑니다. ${MAIL_NOTE}</p><p class="small"><a href="#privacy" data-act="help-page" data-page="${PRIV}">개인정보 처리방침 보기</a></p>`);
  }

  function linkForm() {
    openForm('이메일 링크로 로그인', [emailField()], null, (v) => {
      mailDo(Community.sendLink(v.email), v.email, '로그인 링크');
    }, '링크 보내기');
    const app = window.beatlogAndroid || window.beatlogDesktop;
    $('#modalBody').insertAdjacentHTML('beforeend', `<p class="muted small">비밀번호 없이 메일의 링크를 누르면 로그인됩니다. 처음이면 그대로 가입됩니다. ${MAIL_NOTE}${app ? ' 링크는 브라우저로 열리니, 이 앱에서 로그인하려면 링크 주소를 복사해 설정 → 계정 → 받은 링크 붙여 넣기에 넣으세요.' : ''}</p>`);
  }

  function pasteLinkForm() {
    openForm('받은 링크 붙여 넣기', [
      { name: 'url', label: '메일의 로그인 링크 주소', type: 'textarea', required: true, placeholder: '메일의 "로그인" 링크 주소 전체' },
      { name: 'email', label: '링크를 받은 이메일', type: 'email', required: true },
    ], { email: Community.linkEmail }, (v) => finishLink(v.url, v.email), '로그인');
  }

  function finishLink(url, email) {
    Community.completeLink(url, email).then(() => { render(); toast('로그인했습니다'); }).catch((e) => {
      render();
      if ($('#modal').open) $('#modal').close();
      infoModal('링크로 로그인하지 못했습니다', `<p class="ng">${esc(e.message)}</p>
        <p class="small muted">${e.code ? `오류 코드: ${esc(e.code)}<br>` : ''}링크는 한 번만 쓸 수 있고, 시간이 지나면 만료됩니다. 메일 보안 검사가 링크를 미리 열어 버리는 경우도 있어요. 그럴 때는 링크를 새로 받거나 이메일 + 비밀번호로 로그인해 주세요.</p>`);
    });
  }

  /** 링크와 이메일로 로그인 (이메일을 모르면 묻는다) */
  function loginWithLink(url) {
    const email = Community.linkEmail;
    if (email) { finishLink(url, email); return; }
    if ($('#modal').open) $('#modal').close();
    openForm('이메일 확인', [emailField()], null, (v) => finishLink(url, v.email), '로그인');
    $('#modalBody').insertAdjacentHTML('beforeend', '<p class="muted small">링크를 받은 이메일을 한 번 더 입력해 주세요.</p>');
  }

  /** APK · exe 가 브라우저에서 넘겨받은 로그인 링크 (android MainActivity · desktop main.js 가 부른다) */
  window.__beatlogSignInLink = (url) => {
    if (!Community.configured || !Community.isLink(String(url))) { toast('로그인 링크가 아닙니다'); return; }
    if (state.view !== 'settings') go('settings');
    loginWithLink(String(url));
  };

  /** 앱에서 보낸 링크가 브라우저에서 열렸을 때: 링크를 여기서 쓰지 않고(한 번만 쓸 수 있다) 앱으로 넘긴다 */
  function handoffToApp(url, from) {
    const enc = encodeURIComponent(url);
    const appHref = from === 'android'
      ? `intent://signin?link=${enc}#Intent;scheme=beatlog;package=com.beatlog.app;end`
      : `beatlog://signin?link=${enc}`;
    const appName = from === 'android' ? 'Android 앱' : 'PC 앱';
    $('#modalTitle').textContent = `${appName}에서 로그인하기`;
    $('#modalBody').innerHTML = `<div class="info-body">
      <p>${appName}에서 보낸 로그인 링크예요. 아래 버튼을 누르면 ${appName}이 열리면서 로그인돼요.</p>
      <div class="choice">
        <a class="btn primary" href="${esc(appHref)}" id="handoffOpen">BEATLOG ${appName}에서 열기 <small>추천</small></a>
        <button type="button" class="btn" id="handoffCopy">링크 복사 <small>앱의 "받은 링크 붙여 넣기"에 넣기</small></button>
        <button type="button" class="btn" id="handoffHere">이 브라우저에서 로그인 <small>앱 말고 여기서</small></button>
      </div>
      <textarea id="handoffText" rows="3" readonly hidden></textarea>
      <p class="small muted">링크는 한 번만 쓸 수 있어요. 한쪽에서만 로그인해 주세요.</p></div>`;
    $('#modalOk').style.display = 'none';
    $('#handoffCopy').onclick = async () => {
      const ta = $('#handoffText');
      ta.value = url; ta.hidden = false; ta.select();
      try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요. 앱의 설정 > 계정 > 받은 링크 붙여 넣기에 넣어 주세요'); }
      catch (e) { try { document.execCommand('copy'); toast('링크를 복사했어요'); } catch (e2) { toast('위 칸의 주소를 길게 눌러 복사해 주세요'); } }
    };
    $('#handoffHere').onclick = () => { $('#modal').close(); loginWithLink(url); };
    $('#modal').addEventListener('close', () => { $('#modalOk').style.display = ''; }, { once: true });
    $('#modal').showModal();
  }

  /** 메일의 로그인 링크로 웹 앱이 열렸을 때 */
  function handleLinkOnStart() {
    if (!Community.configured || !Community.isLink(location.href)) return;
    const url = location.href;
    const from = new URLSearchParams(location.search).get('from');
    history.replaceState(null, '', location.pathname + '#settings');
    state.view = 'settings';
    if ((from === 'android' || from === 'desktop') && !window.beatlogAndroid && !window.beatlogDesktop) { render(); handoffToApp(url, from); return; }
    const email = Community.linkEmail;
    if (email) finishLink(url, email);
    else {
      openForm('이메일 확인', [emailField()], null, (v) => finishLink(url, v.email), '로그인');
      $('#modalBody').insertAdjacentHTML('beforeend', '<p class="muted small">다른 기기에서 링크를 열었습니다. 링크를 받은 이메일을 한 번 더 입력해 주세요.</p>');
    }
  }

  async function fillChannels() {
    if (!$('#channels')) return;
    const info = await Updater.latest();
    const el = $('#channels');
    if (!el) return;
    el.textContent = info ? `서버 버전 ${info.label}${info.code > VERSION_CODE ? ' · 새 버전 있음' : ''}` : '서버 버전을 확인하지 못했습니다';
  }

  function viewChangelog() {
    return `
      <div class="view-head"><h1>업데이트 내역</h1></div>
      <p class="muted">지금 빌드 ${esc(APP_VERSION_LABEL)}</p>
      ${CHANGELOG.filter((c) => Updater.PLATFORM.matches(c.only)).map((c) => `
        <section class="panel changelog">
          <h3>${esc(versionLabel(c.build, c.version, c.beta))} <span class="muted small">${esc(c.date || '')}</span>${c.version === CODENAME ? ' <span class="badge new">지금 빌드</span>' : ''}${onlyChip(c)}</h3>
          <ul>${c.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </section>`).join('')}`;
  }

  /** 특정 플랫폼 전용 패치 표시 */
  const onlyChip = (c) => (c.only && c.only.length ? ` <span class="badge">${esc(c.only.map((t) => Updater.PLATFORM.NAMES[t] || t).join(' · '))} 전용</span>` : '');

  /** 업데이트한 뒤 처음 켜면 이번 버전에서 바뀐 점을 한 번 보여 준다. */
  function showWhatsNew() {
    const seen = Number(localStorage.getItem('beatlog.seenCode') || 0);
    localStorage.setItem('beatlog.seenCode', VERSION_CODE);
    if (!seen || seen >= VERSION_CODE) return;
    const fresh = CHANGELOG.filter((c) => c.code > seen && Updater.PLATFORM.matches(c.only)).slice(0, 5);
    if (!fresh.length) return; // 다른 플랫폼 전용 패치뿐
    infoModal(`${APP_VERSION_LABEL}(으)로 업데이트했습니다`, fresh.map((c) => `
      <h4>${esc(versionLabel(c.build, c.version, c.beta))}${onlyChip(c)}</h4><ul>${c.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`).join(''));
  }

  // 자동 업데이트가 없는 예전 exe: 화면은 새로 받았으니, 새 exe 를 한 번만 직접 받으라고 알린다 (켤 때마다 한 번)
  if (window.beatlogDesktop && !window.beatlogDesktop.onExeReady && navigator.userAgent.includes('Windows')) {
    // 서버의 exe 가 자동 업데이트가 들어간 빌드(op31 이상)일 때만 알린다
    fetch(`${Updater.exeUrl().replace(/BEATLOG\.exe$/, 'exe.json')}?t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).then((x) => {
      if (Number((String(x.builtWith || '').match(/\(op(\d+)\)/) || [])[1]) < 31) return;
      infoModal('새 PC 앱을 받아 주세요',
      '<p>이제 PC 앱(exe)도 알아서 업데이트돼요. 그런데 지금 쓰는 exe는 이 기능이 생기기 전 버전이라 <b>한 번만</b> 새로 받아야 해요.</p><p class="muted small">받은 BEATLOG.exe 로 지금 exe를 바꾸면 돼요. 기록은 그대로 남아요.</p>',
      '새 exe 받기', () => { window.open(Updater.exeUrl(), '_blank'); $('#modal').close(); });
    }).catch(() => {});
  }
  // PC 앱(exe)이 새 exe 를 받아 두면 앱 화면 안에서 알린다
  if (window.beatlogDesktop && window.beatlogDesktop.onExeReady) {
    window.beatlogDesktop.onExeReady((info) => {
      // 자동 업데이트가 켜져 있으면 받자마자 알아서 다시 시작한다 (잠깐 알리고 3초 뒤)
      if (Updater.auto) {
        toast('PC 앱 새 버전을 받았어요. 3초 뒤 자동으로 다시 시작해요');
        setTimeout(() => { window.beatlogDesktop.restartExe(); }, 3000);
        return;
      }
      infoModal('PC 앱 새 버전을 받았어요',
      `<p>${info && info.builtWith ? `<b>${esc(info.builtWith)}</b> 빌드예요. ` : ''}다시 시작하면 바로 적용돼요.</p><p class="muted small">닫으면 다음에 PC 앱을 켤 때 새 버전으로 열려요.</p>`,
      '지금 다시 시작', () => { window.beatlogDesktop.restartExe(); });
    });
  }

  function infoModal(title, html, okLabel = '확인', onOk) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = `<div class="info-body">${html}</div>`;
    $('#modalOk').textContent = okLabel;
    $('#modalForm').onsubmit = (ev) => { if (ev.submitter && ev.submitter.value === 'ok' && onOk) { ev.preventDefault(); onOk(); } };
    $('#modal').showModal();
  }

  const updateUi = {
    toast,
    prompt(info) {
      infoModal(`새 버전 ${info.label}`, `
        <p class="muted small">지금 빌드 ${esc(APP_VERSION_LABEL)}</p>
        ${info.notes ? `<p>${esc(info.notes)}</p>` : ''}
        <div class="progress" id="updProg" hidden><span style="width:0%"></span></div>`, '업데이트', () => {
        $('#modalOk').disabled = true;
        $('#updProg').hidden = false;
        Updater.install(info, (p) => { $('#updProg span').style.width = `${p}%`; })
          .catch((e) => { $('#modalOk').disabled = false; toast(`업데이트에 실패했습니다: ${e.message}`); });
      });
    },
  };

  /* ---------- 뷰: 커뮤니티 ---------- */
  const commState = { cat: 'all', game: 'all', open: null, comments: [], loading: false };
  const catName = (k) => (Community.CATEGORIES.find(([c]) => c === k) || [0, '자유'])[1];
  const fmtTime = (ts) => { if (!ts || !ts.toDate) return '방금'; const d = ts.toDate(); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const COMM_GAMES = GAME_LIST.map((g) => [g.id, g.short]).concat([['etc', '기타']]);

  function viewCommunity() {
    const canWrite = Community.status === 'ready' && (!Community.maintOn || Community.isAdmin);
    const head = `<div class="view-head"><h1>커뮤니티</h1><span class="row" style="margin:0">${Community.isAdmin ? `<button class="btn" data-act="maint-edit">${Community.maintOn ? '점검 끝내기' : '서버 점검'}</button>` : ''}${canWrite ? '<button class="btn primary" data-act="post-add">+ 글쓰기</button>' : ''}</span></div>`;
    if (!Community.configured) {
      return `${head}<section class="panel"><h3>서버 설정이 필요합니다</h3>
        <p>커뮤니티는 Firebase(익명 로그인 + Firestore)로 동작합니다. <code>js/config.js</code>에 Firebase 웹 앱 설정을 넣고, <code>firestore.rules</code>를 게시하면 열립니다.</p>
        <p class="muted small">기록 · 목표 · 분석 같은 나머지 기능은 서버 없이 그대로 쓸 수 있어요.</p></section>`;
    }
    Community.start();
    if ((Community.status === 'connecting' || Community.status === 'off') && !Community.posts.length) return `${head}<p class="empty">커뮤니티에 연결하는 중…</p>`;
    if (Community.status === 'error' && !Community.posts.length) return `${head}<section class="panel danger"><h3>연결하지 못했습니다</h3><p>${esc(Community.error)}</p><button class="btn" data-act="comm-retry">다시 연결</button></section>`;

    if (commState.open) return head + postDetail();
    const posts = Community.posts.filter((p) => (commState.cat === 'all' || p.category === commState.cat) && (commState.game === 'all' || p.game === commState.game))
      .sort((a, b) => (b.category === 'notice') - (a.category === 'notice')); // 공지는 위로
    return `${head}
      ${Community.warn || Community.status === 'error' ? `<div class="notice"><span class="ng">${esc(Community.status === 'error' ? `연결하지 못했어요: ${Community.error}` : Community.warn)}</span> <button class="btn sm" data-act="comm-retry">다시 연결</button></div>` : ''}
      ${Community.fromCache && !Community.warn && Community.status !== 'error' ? '<p class="muted small">새 글 불러오는 중…</p>' : ''}
      ${Community.user && Community.user.anon ? '<div class="notice">익명으로 이용 중입니다. 기기를 바꿔도 내 글을 지우려면 로그인하세요. <button class="btn sm" data-nav="settings">로그인</button></div>' : ''}
      ${!Community.nick ? '<div class="notice">닉네임이 없으면 "익명"으로 올라갑니다. <button class="btn sm" data-nav="settings">닉네임 정하기</button></div>' : ''}
      <div class="filters">
        <div class="seg">${[['all', '전체']].concat(Community.CATEGORIES).map(([k, l]) => `<button class="${commState.cat === k ? 'on' : ''}" data-act="comm-cat" data-cat="${k}">${l}</button>`).join('')}</div>
        <select data-act="comm-game" aria-label="게임">${[['all', '전체 게임']].concat(COMM_GAMES).map(([k, l]) => `<option value="${k}" ${commState.game === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      ${posts.length ? `<ul class="list">${posts.map((p) => `
        <li class="item post ${p.category === 'notice' ? 'notice-post' : ''}" data-act="post-open" data-id="${p.id}">
          <div class="item-main">
            <div class="item-title"><span class="chip">${esc(catName(p.category))}</span> ${postBadge(p)} ${esc(p.title)}</div>
            <div class="item-sub">${nickHtml(p)}${p.uid === Community.uid ? ' (나)' : ''}${p.pending ? ' · <span class="ng">서버에 올리는 중</span>' : ''} · ${fmtTime(p.createdAt)} · 좋아요 ${(p.likes || []).length} · 댓글 ${p.commentCount || 0}</div>
          </div>
        </li>`).join('')}</ul>` : '<p class="empty">글 없음</p>'}`;
  }

  function postDetail() {
    const p = Community.posts.find((x) => x.id === commState.open);
    if (!p) { commState.open = null; return '<p class="empty">지워진 글입니다.</p>'; }
    const liked = (p.likes || []).includes(Community.uid);
    return `
      <button class="btn sm ghost" data-act="post-close">← 목록</button>
      <article class="panel post-detail">
        <div class="item-sub"><span class="chip">${esc(catName(p.category))}</span> ${postBadge(p)}</div>
        <h2>${esc(p.title)}</h2>
        <p class="muted small">${nickHtml(p)} · ${fmtTime(p.createdAt)}</p>
        <div class="post-body">${esc(p.body).replace(/\n/g, '<br>')}</div>
        ${p.attach ? (() => { const t = Theme.decode(p.attach); return t ? themeCard(t, p.id) : `<pre class="attach">${esc(p.attach)}</pre>`; })() : ''}
        ${p.photo ? `<button class="post-photo" data-act="post-photo" data-id="${esc(p.id)}" aria-label="사진 크게 보기"><img data-post-photo="${esc(p.id)}" alt="성과 사진"><span class="muted small">사진 불러오는 중…</span></button>` : ''}
        <div class="row">
          <button class="btn ${liked ? 'primary' : ''}" data-act="post-like">좋아요 ${(p.likes || []).length}</button>
          ${p.uid === Community.uid || Community.isAdmin ? `<button class="btn danger" data-act="post-del">글 지우기${p.uid !== Community.uid ? ' (관리자)' : ''}</button>` : ''}
        </div>
      </article>
      <section class="panel">
        <h3>댓글 ${p.commentCount || 0}</h3>
        ${commState.loading ? '<p class="muted">불러오는 중…</p>' : commState.comments.map((c) => `
          <div class="comment"><b>${nickHtml(c)}</b> <span class="muted small">${fmtTime(c.createdAt)}</span>
            ${c.uid === Community.uid || Community.isAdmin ? `<button class="icon" data-act="comment-del" data-id="${c.id}" aria-label="댓글 삭제">✕</button>` : ''}
            <div>${esc(c.text)}</div></div>`).join('') || '<p class="muted small">댓글 없음</p>'}
        <div class="row"><input type="text" id="commentInput" maxlength="1000" placeholder="댓글"><button class="btn" data-act="comment-add">등록</button></div>
      </section>`;
  }

  async function loadComments() {
    commState.loading = true; render();
    try { commState.comments = await Community.comments(commState.open); } catch (e) { toast(e.message); commState.comments = []; }
    commState.loading = false; render();
  }

  /** 커뮤니티 글에 붙일 내 기록 요약 */
  function recordSummary(kind) {
    if (kind === 'djmax') {
      const l = [...D.djmax.ladder].sort(bySeasonDesc)[0];
      const lines = [l ? `래더 시즌 ${l.season}: ${l.tier || '-'} (배치 ${l.placement || '-'}${l.placementScore != null ? `, ${l.placementScore}점` : ''})` : '래더 기록 없음'];
      DJ_DLC.forEach((dlc) => { const it = D.djmax.missions.filter((m) => m.dlc === dlc); if (it.length) { const d = it.reduce((s, m) => s + (m.done || 0), 0); const t = it.reduce((s, m) => s + (m.total || 0), 0); lines.push(`${dlc} 미션 ${d}/${t} (${pct(d, t)}%)`); } });
      const ds = [...(D.djmax.songs || [])].sort((a, b) => (b.rate || 0) - (a.rate || 0)).slice(0, 5);
      if (ds.length) lines.push('[곡별 기록]', ...ds.map((x) => `${x.song} ${x.mode || ''} ${x.chart || ''}${x.level ? ` ${x.level}` : ''}: ${(x.rate || 0).toFixed(2)}%`));
      return `[DJMAX RESPECT V]\n${lines.join('\n')}`;
    }
    if (kind === 'sdvx' || kind === 'sdvxpc') {
      const top = [...sv().songs].sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 5);
      const sa = SV_PLATS.map(([p]) => { const st = sdvxStats(p); return st.length || svCur(p) ? `[${SV_SHORT[p]} 스킬 애널라이저]\n${svCur(p) ? `${fmtLevel(svCur(p))} 도전 중\n` : ''}${st.map((s) => `${fmtLevel(s.level)}: ${s.clears}/${s.tries} 합격 (${s.rate}%)`).join('\n')}` : ''; }).filter(Boolean).join('\n');
      return `${sa || '[스킬 애널라이저] 도전 기록 없음'}${top.length ? `\n[곡 성과 TOP ${top.length}]\n${top.map((t) => `${t.song} ${t.chart} ${t.level || ''} ${(t.score ?? 0).toLocaleString()} (${svGrade(t.score)})`).join('\n')}` : ''}`;
    }
    if (kind === 'maimai') return `[maimai 목표 곡]\n${[...D.maimai.songs].sort((a, b) => (b.achievement || 0) - (a.achievement || 0)).slice(0, 15).map((s) => `${s.title} ${s.chart} ${(s.achievement || 0).toFixed(4)}% ${maiRank(s.achievement || 0)}${s.fc && s.fc !== '-' ? ' ' + s.fc : ''}`).join('\n') || '곡 기록 없음'}`;
    if (kind === 'weak') return `[최근 30일 약점 TOP 5]\n${countBy(D.fails.filter((f) => daysAgo(f.date) < 30), (f) => f.tags).slice(0, 5).map(([k, v], i) => `${i + 1}. ${k} ${v}회`).join('\n') || '실패 기록 없음'}`;
    return '';
  }

  /** 골라 올릴 기록(값 'djs:id' 등)에 붙은 성과 사진 id */
  function photoOfPick(key) {
    const [k, id] = String(key || '').split(':');
    const src = { djs: D.djmax.songs, djl: D.djmax.ladder, svs: sv().songs, sva: sv().attempts, mai: D.maimai.songs, cr: D.customRecords }[k];
    const r = src && src.find((x) => x.id === id);
    return (r && r.photo) || '';
  }

  /** 하나씩 골라 올릴 수 있는 내 기록: [그룹, [[값, 고를 때 보이는 이름, 게임, 올라갈 글]]] */
  function pickableRecords() {
    const byDate = (a, b) => String(b.date || '').localeCompare(String(a.date || ''));
    const res = (list, k) => (Object.fromEntries(list)[k] || '');
    const L = (...xs) => xs.filter(Boolean).join('\n');
    const groups = [];
    const djs = [...(D.djmax.songs || [])].sort(byDate).map((x) => {
      const pat = `${x.mode || ''} ${x.chart || ''}${x.level ? ` ${x.level}` : ''}`.trim();
      const r = `${(x.rate || 0).toFixed(2)}%`;
      return [`djs:${x.id}`, `${x.song} ${pat} · ${r}`, 'djmax', L('[DJMAX 곡 기록]', `${x.song} ${pat}`, `정확도 ${r}${x.goal != null ? ` (목표 ${x.goal}%)` : ''}`, res(DJ_RESULTS, x.result) && `결과: ${res(DJ_RESULTS, x.result)}`, x.date, x.memo)];
    });
    const djl = [...D.djmax.ladder].sort(bySeasonDesc).map((x) => [`djl:${x.id}`, `래더 시즌 ${x.season} · ${x.tier || '-'}`, 'djmax',
      L(`[DJMAX 래더 시즌 ${x.season}]`, `현재 티어: ${x.tier || '-'}`, `배치: ${x.placement || '-'}${x.placementScore != null ? ` (${x.placementScore}점)` : ''}`, x.note)]);
    if (djs.length || djl.length) groups.push(['디맥', djs.concat(djl)]);
    const svs = [...sv().songs].sort(byDate).map((x) => {
      const where = SV_SHORT[x.platform] || '사볼';
      const sc = `${(x.score ?? 0).toLocaleString()} (${svGrade(x.score)})`;
      return [`svs:${x.id}`, `${where} · ${x.song} ${x.chart} ${x.level || ''} · ${sc}`, x.platform === 'arcade' || !x.platform ? 'sdvx' : 'sdvxpc', L(`[${where} 곡 기록]`, `${x.song} ${x.chart}${x.level ? ` ${x.level}` : ''}`, `점수 ${sc}${res(SV_MARKS, x.mark) && x.mark ? ` · ${res(SV_MARKS, x.mark)}` : ''}`, x.date, x.memo)];
    });
    const sva = [...sv().attempts].sort(byDate).map((x) => {
      const where = SV_SHORT[x.platform] || '사볼';
      const ok = x.cleared ? '합격' : `불합격${x.reached ? ` (${x.reached}곡째)` : ''}`;
      return [`sva:${x.id}`, `${where} 스킬 애널라이저 · ${fmtLevel(x.level)} ${ok} · ${x.date || ''}`, x.platform === 'arcade' || !x.platform ? 'sdvx' : 'sdvxpc', L(`[${where} 스킬 애널라이저]`, `${fmtLevel(x.level)} ${ok}${x.rate != null ? ` · 달성률 ${x.rate}%` : ''}`, x.date, x.note)];
    });
    if (svs.length || sva.length) groups.push(['사볼 · 집볼', svs.concat(sva)]);
    const mai = [...D.maimai.songs].sort((a, b) => (b.achievement || 0) - (a.achievement || 0)).map((x) => {
      const a = `${(x.achievement || 0).toFixed(4)}% ${maiRank(x.achievement || 0)}${x.fc && x.fc !== '-' ? ` ${x.fc}` : ''}`;
      return [`mai:${x.id}`, `${x.title} ${x.chart} · ${a}`, 'maimai', L('[maimai 곡 기록]', `${x.title} ${x.chart}${x.level ? ` ${x.level}` : ''}`, `달성률 ${a}${x.goalRank ? ` (목표 ${x.goalRank})` : ''}`, x.memo)];
    });
    if (mai.length) groups.push(['maimai', mai]);
    const byGame = new Map();
    [...D.customRecords].sort(byDate).forEach((x) => {
      const g = gameName(x.game);
      if (!byGame.has(g)) byGame.set(g, []);
      byGame.get(g).push([`cr:${x.id}`, `${x.song}${x.chart ? ` ${x.chart}` : ''}${x.score ? ` · ${x.score}` : ''}`, x.game,
        L(`[${g} 곡 기록]`, `${x.song}${x.chart ? ` ${x.chart}` : ''}`, [x.score && `점수 ${x.score}`, res(CUSTOM_RESULTS, x.result)].filter(Boolean).join(' · '), x.goal && `목표: ${x.goal}`, x.date, x.memo)]);
    });
    byGame.forEach((items, g) => groups.push([g, items]));
    return groups;
  }

  /** 닉네임 + 관리자 표시 (admin 은 서버 규칙이 관리자만 넣게 막는다) */
  const nickHtml = (x) => `${esc(x.nick)}${x.main ? String(x.main).split('|').filter(Boolean).map((m) => ` ${mainBadgeHtml(m)}`).join('') : ''}${x.admin ? ' <span class="badge admin">관리자</span>' : ''}`;
  /** 주로 하는 게임 배지: 게임 이름(짧은 이름)으로 색을 찾는다. 없으면 기본 색 */
  const mainBadgeHtml = (name) => {
    const g = GAME_LIST.find((x) => x.short === name);
    return `<span class="badge main-game ${g ? badgeClass(g.id) : 'custom'}" title="최근 30일 가장 많이 한 게임">${esc(name)}</span>`;
  };
  /** 기록을 마지막으로 한 날: 날짜 칸 · 마지막 저장(updated) · 만든 때(id 앞부분 = 만든 시각) 중 가장 늦은 날.
   * 곡별 기록은 같은 기록을 고쳐 가며 쓰고, maimai 곡 기록은 날짜 칸이 없어서 이렇게 본다. */
  const idDate = (id) => {
    const t = parseInt(String(id || '').slice(0, 8), 36);
    return t > 1.5e12 && t < 4e12 ? new Date(t + 9 * 3600e3).toISOString().slice(0, 10) : '';
  };
  const lastDay = (x) => [x.date, x.updated, x.created, idDate(x.id)].filter((d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d/.test(d)).map((d) => d.slice(0, 10)).sort().pop() || '';
  /** 최근 30일 동안 기록이 가장 많은 게임 (곡별 기록 · 단/래더 기록 · 실패 기록 · 연습 메모). 같으면 더 최근에 한 쪽 */
  function mainGame() {
    const cnt = new Map();
    const add = (game, date) => {
      if (!game || game === 'etc' || !date || daysAgo(date) >= 30 || daysAgo(date) < 0) return;
      const c = cnt.get(game) || { n: 0, last: '' };
      c.n++; if (date > c.last) c.last = date;
      cnt.set(game, c);
    };
    const dj = D.djmax || {};
    [...(dj.ladder || []), ...(dj.missions || []), ...(dj.songs || [])].forEach((x) => add('djmax', lastDay(x)));
    const sv = D.sdvx || {};
    [...(sv.attempts || []), ...(sv.songs || [])].forEach((x) => add(x.platform && x.platform !== 'arcade' ? 'sdvxpc' : 'sdvx', lastDay(x)));
    ((D.maimai || {}).songs || []).forEach((x) => add('maimai', lastDay(x)));
    (D.customRecords || []).forEach((x) => add(x.game, lastDay(x)));
    (D.fails || []).forEach((x) => add(x.game, lastDay(x)));
    (D.memos || []).forEach((x) => add(x.game, lastDay(x)));
    // 가장 많이 한 게임. 개수가 같으면 모두 (더 최근에 한 순서로, 최대 3개)
    let top = 0; cnt.forEach((c) => { if (c.n > top) top = c.n; });
    return [...cnt].filter(([, c]) => c.n === top).sort((a, b) => (a[1].last < b[1].last ? 1 : -1)).slice(0, 3).map(([g]) => g);
  }
  /** 서버에는 '게임|게임' 한 줄로 저장 (20자 안에 들어가게) */
  Community.mainBadge = () => { let names = mainGame().map(gameName); while (names.join('|').length > 20 && names.length > 1) names.pop(); return names.join('|'); };

  /** 테마 만들기 · 고치기. 색을 고르는 동안 화면에 바로 미리 보여 준다. */
  /** detailed: 0 기본 에디터, 1 S-에디터(세부 색 · 모양), 2 ML-에디터(S-에디터 + 레이아웃) */
  function themeForm(id, detailed) {
    const ml = detailed === 2;
    const before = Theme.current;
    const base = id ? Theme.all().find((x) => x.id === id) : Theme.snapshot();
    const adv0 = { ...Theme.snapshot().adv, ...(base && base.adv) };
    const C = (name, label) => ({ name, label, type: 'color', half: true });
    const S = (name, label, opts) => ({ name, label, type: 'select', half: true, options: opts });
    const fields = [
      { name: 'name', label: '테마 이름', required: true, placeholder: '예: 새벽 오락실' },
      { name: 'base', label: '밝기', type: 'select', options: [['dark', '어두운 테마'], ['light', '밝은 테마']], half: true },
      C('accent', '형광펜 (강조)'), C('bg', '바탕'), C('surface', '칸 바탕'), C('surface2', '버튼 · 막대 바탕'),
      C('line', '선'), C('text', '글자'), C('text2', '흐린 글자'),
    ];
    const ADV = detailed ? [
      { type: 'section', name: '_s1', label: '상태 색' },
      C('a_ok', '합격 · 클리어'), C('a_ng', '실패'), C('a_track', '막대 빈 칸'),
      { type: 'section', name: '_s2', label: '게임 색' },
      C('a_djmax', 'DJMAX'), C('a_sdvx', 'SDVX'), C('a_maimai', 'maimai'), C('a_custom', '그 밖의 게임'),
      { type: 'section', name: '_s3', label: '모양' },
      { name: 'a_radius', label: '모서리 둥글기', type: 'range', min: 0, max: 20, step: 1, unit: 'px', half: true },
      S('a_rule', '구분선', [['dashed', '점선'], ['solid', '실선'], ['none', '없음']]),
      S('a_shadow', '그림자', [['none', '없음'], ['soft', '살짝'], ['strong', '진하게']]),
      S('a_pattern', '바탕 무늬', [['none', '없음'], ['dots', '점'], ['grid', '모눈'], ['lines', '줄']]),
      { type: 'section', name: '_s4', label: '글자 · 형광펜' },
      S('a_font', '글꼴', [['default', '기본'], ['mono', '고정폭'], ['serif', '명조']]),
      S('a_mark', '형광펜 굵기', [['default', '기본'], ['thin', '얇게'], ['thick', '굵게']]),
      { name: 'a_markAlpha', label: '형광펜 진하기', type: 'range', min: 10, max: 100, step: 5, unit: '%', half: true },
      ...(ml ? [
        { type: 'section', name: '_s5', label: '레이아웃 (ML)' },
        S('a_nav', '메뉴 위치', [['auto', '자동 (PC 위 · 폰 아래)'], ['top', '항상 위'], ['bottom', '항상 아래'], ['side', '왼쪽 옆 (PC)']]),
        S('a_navLabel', '메뉴 표시', [['text', '글자'], ['icon', '아이콘'], ['both', '아이콘 + 글자']]),
        S('a_width', '내용 폭 (PC)', [['normal', '보통'], ['narrow', '좁게'], ['wide', '넓게'], ['full', '화면 가득']]),
        S('a_density', '간격', [['normal', '보통'], ['compact', '촘촘하게'], ['roomy', '넉넉하게']]),
        S('a_topbar', '위쪽 바', [['sticky', '위에 고정'], ['static', '같이 스크롤']]),
        { name: 'a_fontScale', label: '글자 크기', type: 'range', min: 80, max: 130, step: 5, unit: '%', half: true },
      ] : []),
    ] : [];
    const LAYOUT = ['nav', 'navLabel', 'width', 'density', 'topbar', 'fontScale'];
    const init = { ...base };
    if (detailed) {
      for (const k of ['ok', 'ng', 'track', 'djmax', 'sdvx', 'maimai', 'custom']) init['a_' + k] = adv0[k] || '#808080';
      init.a_radius = adv0.radius ?? 0; init.a_rule = adv0.rule || 'dashed'; init.a_shadow = adv0.shadow || 'none';
      init.a_pattern = adv0.pattern || 'none'; init.a_font = adv0.font || 'default'; init.a_mark = adv0.mark || 'default';
      init.a_markAlpha = adv0.markAlpha ?? 100;
      if (ml) {
        init.a_nav = adv0.nav || 'auto'; init.a_navLabel = adv0.navLabel || 'text'; init.a_width = adv0.width || 'normal';
        init.a_density = adv0.density || 'normal'; init.a_topbar = adv0.topbar || 'sticky'; init.a_fontScale = adv0.fontScale ?? 100;
      }
    }
    /* 폼 값 → 테마 (S-에디터가 아니면 원래 있던 세부 설정을 그대로 둔다) */
    const toTheme = (v) => {
      const t = { name: v.name, base: v.base };
      for (const k of ['accent', 'bg', 'surface', 'surface2', 'line', 'text', 'text2']) t[k] = v[k];
      if (!detailed) { if (base && base.adv) t.adv = base.adv; return t; }
      const a = {};
      for (const [k, x] of Object.entries(v)) if (k.startsWith('a_')) a[k.slice(2)] = x;
      if (a.mark === 'default') delete a.mark;
      a.radius = Number(a.radius); a.markAlpha = Number(a.markAlpha);
      if (a.markAlpha === 100) delete a.markAlpha;
      if (ml) a.fontScale = Number(a.fontScale);
      // S-에디터로 고치면 레이아웃(ML-에디터에서 정한 것)은 그대로 둔다
      else if (base && base.adv) for (const k of LAYOUT) if (base.adv[k] != null) a[k] = base.adv[k];
      t.adv = a;
      return t;
    };
    const all = fields.concat(ADV);
    const edName = ml ? 'ML-에디터' : 'S-에디터';
    openForm(detailed ? (id ? `${edName} · 테마 고치기` : `${edName} · 새 테마`) : id ? '테마 고치기' : '새 테마 만들기', all, init, (v) => {
      try { Theme.saveMine(toTheme(v), id); Theme.set({ skinAccent: '' }); render(); toast('테마를 저장했어요'); } catch (e) { toast(e.message); }
    });
    // 미리 보기: 고르는 값을 바로 화면에 칠한다. 취소하면 되돌린다.
    const form = $('#modalForm');
    const show = () => {
      const v = {};
      for (const f of all) if (f.type !== 'section' && form.elements[f.name]) v[f.name] = form.elements[f.name].value;
      Theme.preview(toTheme({ ...v, name: v.name || '미리 보기' }));
    };
    form.addEventListener('input', show);
    form.addEventListener('change', show);
    $('#modal').addEventListener('close', () => {
      form.removeEventListener('input', show); form.removeEventListener('change', show);
      if (JSON.stringify(Theme.current) === JSON.stringify(before)) Theme.apply();
    }, { once: true });
  }

  /* 분류에 따라 게임 칸: 공지는 '공지'로 고정, 테마는 게임 없음, 자유는 기본 '기타' */
  const postGameFor = (cat) => (cat === 'notice' ? [['notice', '공지']].concat(COMM_GAMES) : cat === 'theme' ? [['theme', '게임 없음']] : COMM_GAMES);
  const postBadge = (p) => (p.category === 'theme' || p.game === 'theme' || p.game === 'notice' ? ''
      : `<span class="badge ${badgeClass(p.game)}">${esc(gameName(p.game))}</span>`);

  /** 공유된 테마 미리 보기 + 받기 */
  function themeCard(t, postId) {
    return `<div class="theme-card" style="--tb:${t.bg};--ts:${t.surface};--ts2:${t.surface2};--tl:${t.line};--tt:${t.text};--tt2:${t.text2};--ta:${t.accent}">
      <div class="tc-preview"><b>${esc(t.name)}</b><span class="tc-hl">형광펜</span><span class="tc-muted">흐린 글자</span><span class="tc-bar"><i></i></span></div>
      <div class="row"><button class="btn primary" data-act="theme-get" data-id="${esc(postId)}">이 테마 받기</button><span class="muted small">${t.base === 'light' ? '밝은' : '어두운'} 테마 · 받으면 내 테마에 저장되고 바로 적용돼요</span></div>
    </div>`;
  }

  function postForm(pre = {}) {
    if (!Community.nickAllowed(Community.nick)) { toast('운영자 닉네임은 쓸 수 없습니다. 설정에서 닉네임을 바꿔 주세요'); return; }
    if (Community.status === 'off') Community.start();
    let themeText = pre.theme ? Theme.encode(pre.theme) : '';
    openForm(pre.theme ? '테마 공유하기' : '글쓰기', [
      { name: 'category', label: '분류', type: 'select', options: Community.CATEGORIES.filter(([k]) => k !== 'notice' || Community.showAdminBadge), half: true },
      { name: 'game', label: '게임', type: 'select', options: postGameFor(pre.category || 'free'), half: true },
      { name: 'title', label: '제목', required: true },
      { name: 'body', label: '내용', type: 'textarea', required: true, placeholder: pre.theme ? '어떤 테마인지 한마디 (예: 밤에 눈 안 아픈 색)' : '', hint: '엔터 = 올리기 · Shift+엔터 = 줄바꿈' },
      ...(pre.theme ? [] : [
        { name: 'themePick', label: '올릴 테마', type: 'select', options: themeChoices(), hint: '받은 사람은 글에서 바로 이 테마를 받을 수 있어요' },
        { name: 'image', label: '사진', type: 'image', hint: '글 아래에 보여요. 올릴 때 작게 줄여서 올라가요' },
        { name: 'attach', label: '내 기록 첨부', type: 'select', options: [['', '첨부 안 함']], hint: '게임을 먼저 고르면 그 게임 기록만 나와요' },
        { name: 'pick', label: '올릴 기록', type: 'select', options: [['', '-']] },
        { name: 'withPhoto', label: '', type: 'checkbox', checkLabel: '📷 이 기록의 성과 사진도 같이 올리기', default: true },
      ]),
    ], { category: pre.category || 'free', game: 'etc', title: pre.title || '', attach: pre.pick ? 'one' : '', themePick: Theme.current.skin || '__now' }, async (v) => {
      if (v.category === 'notice' || v.category === 'theme') v.attach = ''; // 공지 · 테마에는 기록을 붙이지 않는다
      if (v.category === 'theme') { // 테마 글: 고른 테마를 붙인다 (기록 · 사진 없음)
        const t = pre.theme || themeOfChoice(v.themePick);
        if (!t || !Theme.encode(t)) { toast('올릴 테마를 골라 주세요'); return; }
        v.image = null; v.attach = ''; v.pick = '';
        themeText = Theme.encode(t);
      } else themeText = '';
      delete v.themePick;
      const picked = v.attach === 'one' ? picks.find(([k]) => k === v.pick) : null;
      if (v.attach === 'one' && !picked) { toast('올릴 기록을 골라 주세요'); return; }
      const attach = themeText || (picked ? picked[3] : recordSummary(v.attach));
      const photoId = picked && v.withPhoto ? photoOfPick(picked[0]) : '';
      const image = v.image; // 직접 고른 사진 (있으면 기록 사진 대신)
      delete v.pick; delete v.withPhoto; delete v.image;
      try {
        let photo = null;
        if (image) { // 직접 고른 사진이 먼저
          toast('사진을 준비하는 중…');
          photo = await Photos.fromFile(image);
          if (!photo) toast('사진이 너무 커서 글만 올려요');
        } else if (photoId) {
          toast('사진을 준비하는 중…');
          photo = await Photos.forPost(photoId);
          if (!photo) toast('사진을 찾지 못해 글만 올려요');
        }
        await Community.createPost({ ...v, title: v.title.slice(0, 80), body: v.body.slice(0, 4000), attach: attach.slice(0, 2000), photo });
        toast(photo ? '사진과 함께 글을 올렸습니다' : '글을 올렸습니다');
      } catch (e) { toast(`올리지 못했습니다: ${e.message}`); }
    }, '올리기');
    $('#modal').dataset.enterSubmit = '1'; // 내용 칸에서 엔터 = 올리기, Shift+엔터 = 줄바꿈
    // 분류를 바꾸면 게임 칸도 바꾼다
    const cat = $('#f_category'); const game = $('#f_game');
    const sync = () => {
      const opts = postGameFor(cat.value);
      const keep = cat.value === 'notice' && game.dataset.cat !== 'notice' ? 'notice' // 공지로 바꾸면 기본은 '공지'
        : opts.some(([k]) => k === game.value) ? game.value : (opts.some(([k]) => k === 'etc') ? 'etc' : opts[0][0]);
      game.dataset.cat = cat.value;
      game.innerHTML = opts.map(([k, l]) => `<option value="${esc(k)}" ${k === keep ? 'selected' : ''}>${esc(l)}</option>`).join('');
      game.disabled = opts.length === 1;
      game.closest('.field').hidden = cat.value === 'theme';
    };
    cat.addEventListener('change', () => { if (cat.value === 'free') game.value = 'etc'; sync(); });
    // 공지일 때만 F3 안내
    const bodyHint = $('#f_body') && $('#f_body').parentElement.querySelector('small');
    const hintSync = () => { if (bodyHint) bodyHint.textContent = `엔터 = 올리기 · Shift+엔터 = 줄바꿈${cat.value === 'notice' ? ' · F3 = 지금 시각 넣기' : ''}`; };
    cat.addEventListener('change', hintSync); hintSync();
    sync();
    // 내 기록 첨부: 고른 게임의 기록 · 요약만 보여 준다 (기타 · 공지는 전부)
    const att = $('#f_attach'); const pick = $('#f_pick');
    if (!att || !pick) return;
    const groups = pickableRecords();
    picks = groups.flatMap(([, items]) => items);
    const SUMMARY = { djmax: ['djmax', 'DJMAX 래더 · 미션 · 곡 요약'], sdvx: ['sdvx', '사볼 · 집볼 기록 요약'], sdvxpc: ['sdvx', '사볼 · 집볼 기록 요약'], maimai: ['maimai', 'maimai 목표 곡 요약'] };
    const isAll = (g) => !g || g === 'etc' || g === 'notice' || g === 'theme';
    const fillAttach = () => {
      const g = game.value;
      const all = isAll(g);
      const mine = groups.map(([label, items]) => [label, all ? items : items.filter((it) => it[2] === g)]).filter(([, items]) => items.length);
      const count = mine.reduce((n, [, items]) => n + items.length, 0);
      const sums = all ? Object.values(SUMMARY).filter((x, i, arr) => arr.findIndex((y) => y[0] === x[0]) === i) : SUMMARY[g] ? [SUMMARY[g]] : [];
      const opts = [['', '첨부 안 함'], ...(count ? [['one', `기록 하나 골라 올리기 (${count}개)`]] : []), ...sums, ['weak', '내 약점 TOP 5']];
      const keepAtt = opts.some(([k]) => k === att.value) ? att.value : (pre.pick && count ? 'one' : '');
      att.innerHTML = opts.map(([k, l]) => `<option value="${esc(k)}" ${k === keepAtt ? 'selected' : ''}>${esc(l)}</option>`).join('');
      const keepPick = pick.value || pre.pick || '';
      pick.innerHTML = `<option value="">기록을 골라 주세요</option>${mine.map(([label, items]) => `<optgroup label="${esc(label)}">${items.map(([k, l]) => `<option value="${esc(k)}" ${k === keepPick ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>`).join('')}`;
      showPick();
    };
    const withPhoto = $('#f_withPhoto');
    const themeSel = $('#f_themePick'); const imageIn = $('#f_image');
    const showPick = () => {
      const notice = cat.value === 'notice'; // 공지는 기록 첨부 없음 (사진은 돼요)
      const theme = cat.value === 'theme'; // 테마는 테마만 (기록 · 사진 없음)
      themeSel.closest('.field').hidden = !theme;
      if (imageIn) imageIn.closest('.field').hidden = theme;
      att.closest('.field').hidden = notice || theme;
      const one = !notice && !theme && att.value === 'one';
      pick.closest('.field').hidden = !one; pick.required = one;
      withPhoto.closest('.field').hidden = !(one && photoOfPick(pick.value));
    };
    att.addEventListener('change', showPick);
    pick.addEventListener('change', showPick);
    // 테마를 고르면 제목이 비어 있을 때 테마 이름을 넣어 준다
    const titleIn = $('#f_title');
    const themeTitle = () => { if (cat.value === 'theme' && !titleIn.value.trim()) { const t = themeOfChoice(themeSel.value); if (t) titleIn.value = t.name; } };
    themeSel.addEventListener('change', () => { titleIn.dataset.auto && (titleIn.value = ''); themeTitle(); titleIn.dataset.auto = '1'; });
    cat.addEventListener('change', () => { if (cat.value === 'theme' && !titleIn.value.trim()) { themeTitle(); titleIn.dataset.auto = '1'; } });
    titleIn.addEventListener('input', () => delete titleIn.dataset.auto);
    game.addEventListener('change', fillAttach);
    cat.addEventListener('change', fillAttach);
    fillAttach();
  }
  let picks = [];

  /* ---------- 미니게임 목록 (미니게임 탭) ----------
   * r: 리듬게임 관련이면 R 표식 · m: 모바일(터치) 권장이면 M 표식 */
  /* 'rhythm' 은 리듬 전용 탭: R 표시가 붙은 게임만 모은다 */
  const MG_CATS = [['rhythm', '<i class="mg-r">R</i> 리듬 전용'], ['reflex', '순발력'], ['sense', '감각'], ['heal', '힐링']];
  const mgIn = (g, k) => (k === 'rhythm' ? !!g.r : !g.r && g.cat === k);
  const MG_LIST = [
    { id: 'copy', cat: 'rhythm', r: true, name: '리듬 따라 치기', desc: '한 마디 리듬을 듣고 똑같이 치기. 5판, 갈수록 어려워져요 (소리 나요)' },
    { id: 'trill', m: true, cat: 'rhythm', r: true, name: '트릴 연타 (10초)', desc: '왼쪽 · 오른쪽 번갈아 치기. 같은 쪽 두 번이면 콤보 끊김 (F · J)' },
    { id: 'hold', cat: 'rhythm', r: true, name: '롱노트 떼기', desc: '누르고 있다가 롱노트 끝이 판정선에 닿는 순간 떼기. 5개' },
    { id: 'speed', cat: 'rhythm', r: true, name: '하이스피드 맞추기', desc: '노트마다 내려오는 속도가 달라요. 판정선에 닿는 순간 치기. 10개' },
    { id: 'react', cat: 'reflex', name: '반응 속도', desc: '판이 초록으로 바뀌는 순간 누르기. 5번 평균(ms)' },
    { id: 'tap', cat: 'reflex', name: '마우스 연타 (10초)', desc: '10초 동안 최대한 많이 누르기. 초당 횟수(CPS)도 나와요' },
    { id: 'stop', cat: 'reflex', name: '타이밍 멈추기', desc: '왔다 갔다 하는 막대를 칸 안에서 멈추기. 맞힐수록 칸이 좁아지고 빨라져요' },
    { id: 'color', cat: 'reflex', name: '글자 색 맞히기', desc: '글자 뜻 말고 칠해진 색 고르기. 20문제, 틀리면 +1초' },
    { id: 'circle', m: true, cat: 'sense', name: '원 그리기', desc: '한 붓에 최대한 동그란 원 그리기. 얼마나 동그란지 %로' },
    { id: 'knob', m: true, cat: 'sense', name: '막대 따라가기', desc: '좌우로 도망가는 목표에 15초 동안 막대 붙이기 (끌기 / ← →)' },
    { id: 'card', m: true, cat: 'heal', name: '카드 태그', desc: '리듬게임 엔트리처럼 리더기에 터치 → 접속 → 로그인. 리더기 · 방식은 할 때마다 랜덤 (점수 없음)' },
    { id: 'name', cat: 'heal', name: '닉네임 정하기', desc: '랭킹 등록 화면처럼 글자를 돌려 내 오락실 닉네임 정하기 (점수 없음)' },
    { id: 'simon', m: true, cat: 'sense', name: '패턴 기억하기', desc: '소리와 함께 빛나는 4색 판 순서를 기억해서 그대로 누르기. 한 번 틀리면 끝, 갈수록 길어져요 (소리 나요)' },
    { id: 'pitch', cat: 'sense', name: '음높이 비교', desc: '두 소리 중 더 높은 쪽 고르기. 맞힐수록 차이가 작아져요 (소리 나요)' },
  ];
  const mgCard = (g) => `<button class="mg-card" data-act="mg-open" data-game="${g.id}"><b>${g.r ? '<i class="mg-r" title="리듬게임 관련">R</i>' : ''}${g.m ? '<i class="mg-m" title="모바일 권장">M</i>' : ''}${esc(g.name)}</b><span>${esc(g.desc)}</span><small>${esc(MiniGames.best(g.id))}</small></button>`;
  function mgSection() {
    const c = state.mgCat;
    const chips = [['all', '전체'], ...MG_CATS].map(([k, l]) => `<button class="${c === k ? 'on' : ''}" data-act="mg-cat" data-cat="${k}">${l} <span>${k === 'all' ? MG_LIST.length : MG_LIST.filter((g) => mgIn(g, k)).length}</span></button>`).join('');
    const groups = MG_CATS.filter(([k]) => c === 'all' || c === k)
      .map(([k, l]) => `${c === 'all' ? `<h4 class="sub">${l}</h4>` : ''}<div class="mg-list">${MG_LIST.filter((g) => mgIn(g, k)).map(mgCard).join('')}</div>`).join('');
    const curNow = MiniGames.getCursor();
    const curChips = MiniGames.cursors().map((c) => `<button class="${curNow === c.id ? 'on' : ''}" data-act="mg-cur" data-cur="${c.id}"${c.css ? ` style="cursor:${c.css.replace(/"/g, "'")}"` : ''}>${c.name}</button>`).join('');
    return `<div class="seg mg-cats" role="tablist">${chips}</div>${groups}<h4 class="sub">게임 안 마우스 포인터</h4><div class="seg mg-cur">${curChips}</div><p class="muted small">미니게임을 하는 동안 마우스 포인터 모양이에요 (컴퓨터에서만 보여요).</p><p class="muted small"><i class="mg-r">R</i> 리듬게임 관련 (리듬 전용 탭에 모여 있어요) · <i class="mg-m">M</i> 모바일 권장 (손가락으로 하면 더 좋아요)</p>`;
  }
  /** 글쓰기 '올릴 테마' 목록: 지금 화면 + 기본 테마 + 내 테마 */
  function themeChoices() {
    const mine = Theme.all().filter((t) => t.id.startsWith('m_'));
    return [['__now', '지금 보이는 화면 그대로'], ...Theme.SKINS.map((t) => [t.id, t.name]), ...mine.map((t) => [t.id, `${t.name} (내 테마)`])];
  }
  function themeOfChoice(id) {
    if (id === '__now') return Theme.snapshot();
    return Theme.all().find((t) => t.id === id) || null;
  }

  /* ---------- 뷰: 사용법 (wiki/ 와 같은 내용, js/help.js) ---------- */
  const helpState = { page: 'Home' };
  const PRIV = '개인정보-처리방침';

  /** 위키에 쓰는 만큼만 되는 작은 마크다운 변환기 */
  function md2html(md) {
    const inline = (t) => esc(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, a, b) => {
        const target = (b || a).trim().replace(/ /g, '-');
        return `<a href="#help" data-act="help-page" data-page="${target}">${a}</a>`;
      })
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    const lines = md.replace(/\r/g, '').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }
      let m;
      if ((m = l.match(/^(#{1,3}) (.+)/))) { const n = m[1].length + 1; out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; continue; }
      if (/^\|/.test(l)) {
        const rows = [];
        while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; }
        const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const body = rows.filter((r) => !/^\|[\s:|-]+\|$/.test(r));
        out.push(`<div class="table-wrap"><table><thead><tr>${cells(body[0]).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.slice(1).map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
        continue;
      }
      if (/^(- |\d+\. )/.test(l)) {
        const ordered = /^\d+\. /.test(l);
        const items = [];
        while (i < lines.length && /^(- |\d+\. )/.test(lines[i])) { items.push(lines[i].replace(/^(- |\d+\. )/, '')); i++; }
        out.push(`<${ordered ? 'ol' : 'ul'}>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#|\||- |\d+\. )/.test(lines[i])) { para.push(lines[i]); i++; }
      out.push(`<p>${para.map(inline).join('<br>')}</p>`);
    }
    return out.join('\n');
  }

  function viewHelp() {
    const pages = typeof HELP_PAGES !== 'undefined' ? HELP_PAGES : [];
    const page = pages.find((p) => p.slug === helpState.page) || pages[0];
    if (!page) return '<div class="view-head"><h1>사용법</h1></div><p class="empty">사용법이 없습니다</p>';
    return `
      <div class="view-head"><h1>사용법</h1>
        <select data-act="help-select" aria-label="페이지">${pages.map((p) => `<option value="${p.slug}" ${p === page ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select>
      </div>
      <div class="help">
        <nav class="help-nav">${pages.map((p) => `<a href="#help" class="${p === page ? 'on' : ''}" data-act="help-page" data-page="${p.slug}">${esc(p.title)}</a>`).join('')}</nav>
        <article class="help-body">${md2html(page.md)}</article>
      </div>`;
  }

  /* ---------- 렌더 ---------- */
  const viewPrivacy = () => { helpState.page = PRIV; return viewHelp(); };
  /** 미니게임 탭 (기록 · 성과처럼 따로 있는 탭) */
  function viewMinigames() {
    return `<div class="view-head"><h1>미니게임</h1></div>
      <section class="panel">
        ${mgSection()}
        <p class="muted small">최고 기록은 기록과 같이 저장돼요. 로그인하면 계정으로 동기화돼서 다른 기기에서도 이어져요 (기기마다 기록이 다르면 더 좋은 기록이 남아요).</p>
      </section>`;
  }
  const VIEWS = { minigames: viewMinigames, privacy: viewPrivacy, home: viewHome, goals: viewGoals, records: viewRecords, memos: viewMemos, weak: viewWeak, community: viewCommunity, settings: viewSettings, changelog: viewChangelog, help: viewHelp };

  function renderNav() {
    const html = NAV.map((n) => `<button data-nav="${n.id}" class="${state.view === n.id ? 'on' : ''}" ${state.view === n.id ? 'aria-current="page"' : ''}><span class="ni">${n.icon}</span><span class="nl">${n.label}</span></button>`).join('');
    $('#tabs').innerHTML = html;
    $('#bottomnav').innerHTML = html;
    // 로고 아래 배지: 어디서 쓰는 BEATLOG 인지 (홈 화면 아이콘 배지와 같은 글자)
    // APK = android, exe = pc, 사파리에서 설치한 웹앱(아이폰 · 맥) = ios, 크롬 · 엣지에서 설치한 웹앱 = wedapp. 그냥 브라우저 탭에선 안 보인다.
    const ua = navigator.userAgent;
    const installed = window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
    const safari = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      || (/Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|Android/.test(ua));
    const plat = window.beatlogAndroid ? 'android' : window.beatlogDesktop ? 'pc' : !installed ? '' : safari ? 'ios' : 'wedapp';
    Object.assign($('#platBadge'), { textContent: plat, hidden: !plat });
    $('#versionChip').textContent = `${/^\d/.test(BUILD) ? 'v' : ''}${BUILD}${BETA ? ' BETA' : ''}`;
    $('#versionChip').title = `업데이트 내역 · ${APP_VERSION_LABEL}`;
    easterEgg();
    feverEgg();
    coffeeEgg();
  }

  /* 이스터에그: 로고를 리듬 타듯 빠르게 7번 누르면 FULL COMBO! (누를 때마다 콤보 수가 뜬다, 1초 넘게 쉬면 콤보가 끊긴다) */
  function easterEgg() {
    const icon = document.querySelector('.brand-icon');
    if (!icon) return;
    let combo = 0; let last = 0;
    icon.addEventListener('click', () => {
      const now = Date.now();
      combo = now - last < 1000 ? combo + 1 : 1;
      last = now;
      if (combo < 3) return; // 1~2번은 그냥 누른 것으로
      if (combo < 7) { popCombo(icon, `${combo} COMBO`); return; }
      combo = 0;
      fullCombo();
    });
  }
  /* 이스터에그 2: FEVER. 'fever' 를 입력 칸 밖에서 치거나(PC), 로고 글자 BEATLOG 를 1.5초 길게 누르면 8초 동안 FEVER 모드 */
  function feverEgg() {
    let typed = '';
    document.addEventListener('keydown', (ev) => {
      const t = ev.target;
      if (ev.ctrlKey || ev.metaKey || ev.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
      if (ev.key.length !== 1) return;
      typed = (typed + ev.key.toLowerCase()).slice(-5);
      if (typed === 'fever') { typed = ''; fever('key'); }
    });
    const name = document.querySelector('.brand-name');
    if (!name) return;
    let timer = 0;
    const stop = () => clearTimeout(timer);
    name.addEventListener('pointerdown', () => { stop(); timer = setTimeout(() => fever('press'), 1500); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((e) => name.addEventListener(e, stop));
    name.addEventListener('contextmenu', (ev) => ev.preventDefault()); // 길게 누를 때 폰 메뉴가 뜨지 않게
  }
  /** 피버. src = 'key'(fever 입력 · PC 조건) | 'press'(로고 길게 누르기 · 모바일 조건).
   * PC 에서만: 피버 중에 두 조건을 모두 채우면 FEVER ×PC (더 빠른 무지개 + 12초) */
  let feverState = null;
  function fever(src) {
    const root = document.documentElement;
    const isPC = !window.beatlogAndroid && matchMedia('(pointer: fine)').matches && !/Android|iPhone|iPad/i.test(navigator.userAgent);
    if (feverState) {
      feverState.src.add(src);
      if (isPC && feverState.src.has('key') && feverState.src.has('press') && !feverState.pc) {
        feverState.pc = true;
        root.dataset.fever = 'pc';
        feverState.tag.innerHTML = '<b>FEVER</b> <span>×PC</span>';
        feverState.tag.classList.add('pc');
        clearTimeout(feverState.t);
        feverState.t = setTimeout(feverState.end, 12000);
      }
      return;
    }
    root.dataset.fever = '1';
    const tag = document.createElement('div');
    tag.className = 'egg-fever';
    tag.setAttribute('role', 'status');
    tag.innerHTML = '<b>FEVER</b> <span>×2</span>';
    document.body.append(tag);
    const st = { src: new Set([src]), tag, pc: false, t: 0 };
    st.end = () => { delete root.dataset.fever; tag.remove(); feverState = null; };
    st.t = setTimeout(st.end, 8000);
    feverState = st;
  }

  /* 이스터에그 3: 아래 커피잔(made by)을 박자에 맞춰 두드리면 BPM 을 재 준다. 4번째부터 보이고, 2초 쉬면 끝 */
  function coffeeEgg() {
    const cup = document.querySelector('.madeby .mark');
    if (!cup) return;
    const foot = cup.closest('.madeby');
    let taps = [];
    let bubble = null; let hide = 0;
    foot.addEventListener('click', () => {
      const now = performance.now();
      if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
      taps.push(now);
      taps = taps.slice(-9);
      foot.classList.remove('egg-steam'); void foot.offsetWidth; foot.classList.add('egg-steam');
      if (taps.length < 4) return;
      const gaps = taps.slice(1).map((t, i) => t - taps[i]);
      const bpm = Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
      const steady = Math.max(...gaps) - Math.min(...gaps) < 90;
      if (!bubble) { bubble = document.createElement('div'); bubble.className = 'egg-bpm'; foot.append(bubble); }
      bubble.textContent = `♩ = ${bpm} BPM${taps.length >= 9 && steady ? ' · 박자 감각 PERFECT ☕' : ''}`;
      clearTimeout(hide);
      hide = setTimeout(() => { if (bubble) bubble.remove(); bubble = null; taps = []; }, 2500);
    });
  }

  function popCombo(anchor, text) {
    const r = anchor.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'egg-combo';
    el.textContent = text;
    el.style.left = `${r.left + r.width / 2}px`; el.style.top = `${r.bottom + 4}px`;
    document.body.append(el);
    setTimeout(() => el.remove(), 700);
  }
  function fullCombo() {
    if (document.querySelector('.egg-fc')) return;
    const wrap = document.createElement('div');
    wrap.className = 'egg-fc';
    wrap.setAttribute('role', 'status');
    const notes = Array.from({ length: 18 }, (_, i) =>
      `<i style="left:${(i * 37 + 7) % 100}%;animation-delay:${(i % 6) * 0.12}s">${'♪♫♩♬'[i % 4]}</i>`).join('');
    wrap.innerHTML = `${notes}<div class="egg-card"><div class="egg-eq">${'<span></span>'.repeat(4)}</div><b>FULL COMBO!</b><small>7 COMBO · PERFECT</small></div>`;
    wrap.addEventListener('click', () => wrap.remove());
    document.body.append(wrap);
    setTimeout(() => wrap.remove(), 2600);
  }

  /*
   * 오락실 목록은 모두가 같이 쓴다 (서버 arcades). 누구나 추가하고, 관리자만 지운다.
   * D.arcades 는 이 기기에서 추가한 이름(서버에 올리기 전 · 오프라인 · 서버 없이 쓸 때),
   * D.prefs.arcadesUp 은 서버에 올라간 걸 확인한 이름. 올라갔던 게 서버에서 없어지면 관리자가 지운 것이라 여기서도 뺀다.
   */
  function arcadeNames() {
    const names = new Set(Community.arcades.map((a) => a.name));
    D.arcades.forEach((n) => names.add(n));
    return [...names].sort((x, y) => x.localeCompare(y, 'ko'));
  }
  function addArcade(name) {
    if (!D.arcades.includes(name)) D.arcades.push(name);
    if (!Community.configured) return;
    Community.shareArcade(name).then(() => {
      D.prefs.arcadesUp = [...new Set([...(D.prefs.arcadesUp || []), name])];
      commit(null);
    }).catch((e) => toast(`오락실을 서버에 올리지 못했어요 (이 기기엔 저장됨): ${e.message}`));
  }
  /** 서버 목록을 받은 뒤: 관리자가 지운 건 빼고, 아직 안 올린 건 올린다 (예전에 각자 만든 목록도 이때 합쳐진다) */
  let arcadeSyncing = false;
  function reconcileArcades() {
    if (!Community.arcadesLoaded || arcadeSyncing) return;
    const onServer = new Set(Community.arcades.map((a) => a.name));
    const up = new Set(D.prefs.arcadesUp || []);
    const gone = D.arcades.filter((n) => up.has(n) && !onServer.has(n));
    const todo = D.arcades.filter((n) => !up.has(n));
    const marked = D.arcades.filter((n) => onServer.has(n) && !up.has(n));
    if (!gone.length && !todo.length) return;
    if (gone.length) {
      D.arcades = D.arcades.filter((n) => !gone.includes(n));
      D.prefs.arcadesUp = [...up].filter((n) => !gone.includes(n));
      if (gone.includes(D.prefs.arcade)) D.prefs.arcade = '';
    }
    if (marked.length) D.prefs.arcadesUp = [...new Set([...(D.prefs.arcadesUp || []), ...marked])];
    const rest = todo.filter((n) => !onServer.has(n));
    if (gone.length || marked.length) commit(null);
    if (!rest.length) return;
    arcadeSyncing = true;
    (async () => {
      for (const n of rest) {
        try { await Community.shareArcade(n); D.prefs.arcadesUp = [...new Set([...(D.prefs.arcadesUp || []), n])]; } catch (e) { break; }
      }
      arcadeSyncing = false;
      commit(null);
    })();
  }
  let arcadesFailed = false;
  function arcadePanel() {
    if (Community.configured && !Community.arcadesLoaded && !arcadesFailed) Community.loadArcades().catch(() => { arcadesFailed = true; if (state.view === 'settings') render(); });
    const names = arcadeNames();
    const onServer = new Map(Community.arcades.map((a) => [a.name, a.id]));
    const admin = Community.isAdmin;
    return `${names.length ? `<div class="tags">${names.map((n) => {
      const id = onServer.get(n);
      // 관리자는 아무 오락실이나, 다른 사람은 아직 서버에 안 올라간 자기 것만 지울 수 있다
      const del = admin || !id;
      return `<span class="tag on">${esc(n)}${!id && Community.configured ? ' <small class="muted">(이 기기만)</small>' : ''}${del ? ` <button class="x" data-act="arcade-del" data-name="${esc(n)}" data-id="${esc(id || '')}" aria-label="${esc(n)} 삭제">×</button>` : ''}</span>`;
    }).join('')}</div>` : `<p class="muted small">${Community.configured && !Community.arcadesLoaded && !arcadesFailed ? '오락실 목록 불러오는 중…' : arcadesFailed ? '서버에 연결되지 않아 모두의 오락실 목록을 못 불러왔어요.' : '등록된 오락실이 없습니다.'}</p>`}
      ${Community.configured ? `<p class="muted small">오락실 목록은 모두가 같이 써요. 추가하면 다른 사람도 고를 수 있고, 지우는 건 관리자만 할 수 있어요.${admin ? ' (관리자: × 를 누르면 모두의 목록에서 지워져요)' : ''}</p>` : ''}`;
  }

  /** 서버 점검 중이면 모든 화면 위에 띠를 보여 준다 */
  const maintBanner = () => (Community.maintOn ? `<div class="maint-banner" role="status"><b>🔧 서버 점검 중 (업데이트 중)</b>${Community.maint.message ? ` · ${esc(Community.maint.message)}` : ''}<span class="small"> 기록은 그대로 쓸 수 있고, 커뮤니티 글쓰기는 점검이 끝나면 돼요.</span></div>` : '');

  function render() {
    renderNav();
    $('#view').innerHTML = maintBanner() + VIEWS[state.view]();
    fillPostPhotos($('#view'));
    if (state.view === 'settings') fillChannels();
  }

  function go(view, tab) {
    state.view = view;
    if (tab && view === 'records') { state.recordsTab = tab; state.platform = platformOf(tab) || state.platform; }
    location.hash = view;
    render();
    window.scrollTo(0, 0);
  }

  /* ---------- 이벤트 ---------- */
  const find = (arr, id) => arr.find((x) => x.id === id);
  const remove = (arr, id) => {
    const i = arr.findIndex((x) => x.id === id);
    if (i < 0) return;
    if (arr[i].photo) Photos.del(arr[i].photo);
    arr.splice(i, 1);
  };

  const ACTIONS = {
    'goal-add': () => goalForm(),
    'goal-edit': (el) => goalForm(find(D.goals, el.dataset.id)),
    'goal-del': (el) => { const g = find(D.goals, el.dataset.id); confirmDelete(g.song, () => { remove(D.goals, g.id); commit('삭제했습니다'); }); },
    'goal-toggle': (el) => { const g = find(D.goals, el.dataset.id); g.done = el.checked; commit(g.done ? '완료' : null); },
    'goal-carry': () => { D.goals.filter((g) => g.date < today() && !g.done).forEach((g) => { g.date = today(); }); commit('오늘 목표로 가져왔습니다'); },
    'arcade-add': () => openForm('오락실 추가', [
      { name: 'name', label: '오락실 이름', required: true, placeholder: '예: 신촌 ○○게임랜드', list: arcadeNames(), hint: Community.configured ? '추가하면 모두의 오락실 목록에 올라가요' : '' },
    ], null, (v) => {
      addArcade(v.name);
      D.prefs.arcade = v.name;
      commit('오락실을 추가했습니다');
    }, '추가'),
    'arcade-del': (el) => confirmDelete(el.dataset.name, async () => {
      const n = el.dataset.name;
      if (el.dataset.id) {
        try { await Community.removeArcade(el.dataset.id); } catch (e) { toast(e.message); return; }
      }
      D.arcades = D.arcades.filter((a) => a !== n);
      D.prefs.arcadesUp = (D.prefs.arcadesUp || []).filter((a) => a !== n);
      if (D.prefs.arcade === n) D.prefs.arcade = '';
      commit(el.dataset.id ? '모두의 오락실 목록에서 지웠어요' : '삭제했습니다');
    }),
    'fail-from-goal': (el) => { const g = find(D.goals, el.dataset.id); failForm(null, { game: g.game, song: g.song, chart: g.chart, arcade: g.arcade }); },

    'rec-tab': (el) => { state.recordsTab = el.dataset.tab; render(); },
    'plat-tab': (el) => { state.platform = el.dataset.tab; state.recordsTab = ''; render(); },
    'cgame-add': () => cgameForm(),
    'cgame-edit': (el) => cgameForm(find(D.customGames, el.dataset.id)),
    'cgame-del': (el) => { const g = find(D.customGames, el.dataset.id); confirmDelete(`${g.name} (기록 ${D.customRecords.filter((r) => r.game === g.id).length}개 포함)`, () => {
      remove(D.customGames, g.id); D.customRecords = D.customRecords.filter((r) => r.game !== g.id); state.recordsTab = ''; commit('삭제했습니다'); }); },
    'crec-add': () => crecForm(),
    'crec-edit': (el) => crecForm(find(D.customRecords, el.dataset.id)),
    'crec-del': (el) => confirmDelete('기록', () => { remove(D.customRecords, el.dataset.id); commit('삭제했습니다'); }),
    'ladder-add': () => ladderForm(),
    'ladder-edit': (el) => ladderForm(find(D.djmax.ladder, el.dataset.id)),
    'ladder-del': (el) => confirmDelete('래더 기록', () => { remove(D.djmax.ladder, el.dataset.id); commit('삭제했습니다'); }),
    'mission-add': () => missionForm(),
    'mission-edit': (el) => missionForm(find(D.djmax.missions, el.dataset.id)),
    'djs-add': () => djSongForm(),
    'djs-edit': (el) => djSongForm(find(D.djmax.songs, el.dataset.id)),
    'djs-del': (el) => confirmDelete('곡 기록', () => { remove(D.djmax.songs, el.dataset.id); commit('삭제했습니다'); }),
    'mission-del': (el) => { const m = find(D.djmax.missions, el.dataset.id); confirmDelete(m.name, () => { remove(D.djmax.missions, m.id); commit('삭제했습니다'); }); },
    'mission-step': (el) => { const m = find(D.djmax.missions, el.dataset.id); m.done = Math.max(0, Math.min(m.total, (m.done || 0) + Number(el.dataset.d))); commit(m.done === m.total ? '미션 완료' : null); },
    'sdvx-add': () => sdvxForm(),
    'sdvx-edit': (el) => sdvxForm(find(sv().attempts, el.dataset.id)),
    'sdvx-del': (el) => confirmDelete('도전 기록', () => { remove(sv().attempts, el.dataset.id); commit('삭제했습니다'); }),
    'svs-add': () => svSongForm(),
    'svs-edit': (el) => svSongForm(find(sv().songs, el.dataset.id)),
    'svs-del': (el) => confirmDelete('곡 기록', () => { remove(sv().songs, el.dataset.id); commit('삭제했습니다'); }),
    'photo-view': (el) => viewPhoto(el.dataset.photo),
    'dash-range': (el) => { state.dashRange = el.dataset.range; render(); },
    'tag-filter': (el) => {
      state.tagFilter = el.dataset.tag;
      if (state.tagFilter) {
        state.weakTab = 'log'; state.gameFilter = 'all';
        state.period = state.dashRange === 'd14' && state.view === 'home' ? '14' : 'all';
        go('weak');
      } else render();
    },
    'near-goal': (el) => {
      const n = nearGoals()[Number(el.dataset.i)];
      if (!n) return;
      if (D.goals.some((g) => g.date === today() && g.song === n.song && g.game === n.game && !g.done)) { toast('이미 오늘 목표에 있어요'); return; }
      D.goals.push({ id: Store.uid(), done: false, date: today(), game: n.game, song: n.song, chart: n.chart || '', target: n.target, arcade: D.prefs.arcade || '' });
      commit(`${n.song} 을(를) 오늘 목표에 넣었어요`);
    },
    'sv-server': (el) => { D.prefs.svServer = el.dataset.tab; commit(null); },
    'mai-add': () => maiForm(),
    'mai-edit': (el) => maiForm(find(D.maimai.songs, el.dataset.id)),
    'mai-del': (el) => { const s = find(D.maimai.songs, el.dataset.id); confirmDelete(s.title, () => { remove(D.maimai.songs, s.id); commit('삭제했습니다'); }); },

    'memo-add': () => memoForm(),
    'memo-edit': (el) => memoForm(find(D.memos, el.dataset.id)),
    'memo-del': (el) => { const m = find(D.memos, el.dataset.id); confirmDelete(m.song, () => { remove(D.memos, m.id); commit('삭제했습니다'); }); },
    'memo-toggle': (el) => { const m = find(D.memos, el.dataset.id); m.status = m.status === 'done' ? 'todo' : 'done'; commit(); },
    'memo-from-fail': (el) => { const f = find(D.fails, el.dataset.id); memoForm(null, { game: f.game, song: f.song, chart: f.chart, priority: 'high', memo: `[${(f.tags || []).join(', ')}] ${f.note || ''}`.trim() }); },

    'weak-tab': (el) => { state.weakTab = el.dataset.tab; render(); },
    'fail-add': () => failForm(),
    'fail-edit': (el) => failForm(find(D.fails, el.dataset.id)),
    'fail-del': (el) => { const f = find(D.fails, el.dataset.id); confirmDelete(f.song, () => { remove(D.fails, f.id); commit('삭제했습니다'); }); },

    'cgame-request': (el) => { const g = find(D.customGames, el.dataset.id); if (g) requestGame(g.name, g.platform); },
    'game-pending-load': () => Community.loadPending().catch((e) => toast(e.message)),
    'game-approve': (el) => openForm('정식 게임 승인', [
      { name: 'name', label: '게임 이름 (모두에게 이 이름으로 보여요)', required: true },
    ], { name: el.dataset.name }, (v) => {
      Community.approveGame(el.dataset.id, v.name).then(() => toast(`${v.name} 을(를) 정식 게임으로 추가했어요`)).catch((e) => toast(e.message));
    }, '승인'),
    'game-reject': (el) => confirmDelete(`게임 신청: ${el.dataset.name}`, () => Community.rejectGame(el.dataset.id).then(() => toast('거절했어요')).catch((e) => toast(e.message))),
    'maint-edit': async () => {
      if (Community.maintOn) {
        if (!await ask('서버 점검을 끝낼까요? 모두 다시 글을 쓸 수 있게 돼요.')) return;
        Community.setMaint(false).then(() => toast('점검을 끝냈어요')).catch((e) => toast(e.message));
        return;
      }
      openForm('서버 점검 (업데이트 중)', [
        { name: 'message', label: '안내 문구', placeholder: '예: 12/7 02:00 ~ 03:00 업데이트', hint: 'F3 = 지금 시각 넣기. 켜면 모든 화면 위에 점검 띠가 뜨고, 관리자 말고는 글 · 댓글을 못 써요. 기록 · 동기화는 그대로 돼요.' },
      ], null, (v) => { Community.setMaint(true, v.message).then(() => toast('서버 점검을 켰어요')).catch((e) => toast(e.message)); }, '점검 시작');
      $('#modal').dataset.stamp = '1';
    },
    'mg-open': (el) => MiniGames.open(el.dataset.game),
    'mg-cat': (el) => { state.mgCat = el.dataset.cat; render(); },
    'mg-cur': (el) => { MiniGames.setCursor(el.dataset.cur); render(); },
    'theme-skin': (el) => { Theme.set({ skin: el.dataset.skin, skinAccent: '' }); render(); },
    'theme-make': (el) => themeForm(el.dataset.id, Number(el.dataset.s || 0)),
    'theme-del': (el) => { const t = Theme.all().find((x) => x.id === el.dataset.id); if (t) confirmDelete(t.name, () => { Theme.removeMine(t.id); render(); }); },
    'theme-share': (el) => { const t = Theme.all().find((x) => x.id === el.dataset.id); if (t) postForm({ category: 'theme', title: t.name, theme: t }); },
    'theme-export': (el) => {
      const t = Theme.all().find((x) => x.id === el.dataset.id); const code = t ? Theme.encode(t) : '';
      if (!code) { toast('내보낼 수 없는 테마예요'); return; }
      infoModal(`테마 내보내기 · ${t.name}`, `<p class="muted small">아래 글자를 복사해서 다른 기기나 친구에게 보내고, 받는 쪽은 <b>설정 &gt; 테마 &gt; 테마 가져오기</b>에 붙여 넣으면 돼요. 파일로 저장해서 보낼 수도 있어요.</p>
        <textarea id="themeCode" rows="5" readonly style="width:100%;font-family:var(--mono);font-size:.75rem">${esc(code)}</textarea>
        <div class="row"><button type="button" class="btn sm" data-act="theme-file" data-id="${esc(t.id)}">파일로 저장 (.tfrg)</button></div>`, '복사', () => {
        const ta = $('#themeCode'); ta.select();
        (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).catch(() => document.execCommand('copy')).then(() => toast('테마를 복사했어요'), () => toast('복사하지 못했어요. 글자를 직접 선택해서 복사해 주세요'));
        $('#modal').close();
      });
    },
    'theme-file': (el) => {
      const t = Theme.all().find((x) => x.id === el.dataset.id); const code = t ? Theme.encode(t) : '';
      if (!code) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
      a.download = `${String(t.name).replace(/[\\/:*?"<>|]/g, '_') || 'theme'}.tfrg`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    'theme-import': () => {
      infoModal('테마 가져오기', `<p class="muted small">내보낸 테마 글자(<code>BEATLOG-THEME:</code>로 시작)를 붙여 넣거나, 저장한 파일을 골라 주세요. 가져오면 내 테마에 저장되고 바로 적용돼요.</p>
        <textarea id="themeCode" rows="5" placeholder="BEATLOG-THEME:{...}" style="width:100%;font-family:var(--mono);font-size:.75rem"></textarea>
        <div class="row"><input type="file" id="themeFile" accept=".tfrg,.txt,text/plain"></div>`, '가져오기', () => {
        const t = Theme.decode(($('#themeCode').value || '').trim());
        if (!t) { toast('테마 글자를 읽지 못했어요. BEATLOG-THEME: 으로 시작하는 글자를 붙여 넣어 주세요'); return; }
        Theme.saveMine({ ...t, name: t.name }); $('#modal').close(); render(); toast(`${t.name} 테마를 가져와서 적용했어요`);
      });
      $('#themeFile').addEventListener('change', async (ev) => { const f = ev.target.files[0]; if (f) $('#themeCode').value = (await f.text()).slice(0, 20000); });
    },
    'theme-get': (el) => {
      const p = Community.posts.find((x) => x.id === el.dataset.id);
      const t = p && Theme.decode(p.attach);
      if (!t) { toast('테마를 읽지 못했어요'); return; }
      Theme.saveMine({ ...t, name: t.name }); render(); toast(`${t.name} 테마를 받아서 적용했어요`);
    },
    'theme-mode': (el) => { Theme.set({ mode: el.dataset.mode }); render(); },
    'theme-accent': (el) => { if (Theme.current.skin) Theme.set({ skinAccent: el.dataset.accent }); else Theme.set({ accent: el.dataset.accent }); render(); },
    'update-check': () => Updater.check(updateUi, false),
    'nick-save': () => {
      const n = $('#nickInput').value;
      if (!Community.nickAllowed(n)) { toast('운영자 닉네임은 관리자 계정만 쓸 수 있습니다'); return; }
      Community.nick = n; toast('닉네임을 저장했습니다');
    },
    'comm-retry': () => Community.retry(),
    'sync-now': () => Sync.syncNow(),
    'auth-verify-send': () => mailDo(Community.sendVerification(), Community.user.email, '인증'),
    'auth-verify-check': () => authDo(Community.refreshUser().then(() => { if (!Community.user.verified) throw new Error('아직 인증되지 않았습니다. 메일의 링크를 먼저 눌러 주세요'); }), '인증됐습니다'),
    'sync-resolve': () => conflictModal(Sync.remote),
    'auth-login': () => loginForm(),
    'auth-signup': () => signupForm(),
    'auth-link': () => linkForm(),
    'auth-paste': () => pasteLinkForm(),
    'auth-logout': () => authDo(Community.signOut(), '로그아웃했습니다'),
    'auth-reset-me': () => mailDo(Community.resetPassword(Community.user.email), Community.user.email, '비밀번호 변경'),
    'auth-delete': async () => {
      if (!await ask('계정을 삭제할까요? 이메일 정보와 내가 쓴 커뮤니티 글이 지워집니다. 이 기기의 기록은 남습니다.')) return;
      authDo(Community.deleteAccount(), '계정을 삭제했습니다');
    },
    'help-page': (el) => { if ($('#modal').open) $('#modal').close(); helpState.page = el.dataset.page; if (state.view !== 'help') go('help'); else { render(); window.scrollTo(0, 0); } },
    'comm-cat': (el) => { commState.cat = el.dataset.cat; render(); },
    'post-add': () => postForm(),
    'post-open': (el) => { commState.open = el.dataset.id; commState.comments = []; loadComments(); },
    'post-close': () => { commState.open = null; render(); },
    'post-like': () => { const p = Community.posts.find((x) => x.id === commState.open); Community.toggleLike(p).catch((e) => toast(e.message)); },
    'post-photo': (el) => Community.postPhoto(el.dataset.id).then((u) => { if (u) infoModal('성과 사진', `<img class="photo-full" src="${esc(u)}" alt="성과 사진">`); }),
    'post-del': async () => { if (await ask('이 글을 지울까요?', '지우기')) { Community.removePost(commState.open).then(() => { commState.open = null; toast('지웠습니다'); render(); }).catch((e) => toast(e.message)); } },
    'comment-add': () => {
      const box = $('#commentInput'); const t = box.value.trim(); if (!t) return;
      box.value = '';
      Community.addComment(commState.open, t).then(loadComments).catch((e) => { box.value = t; toast(e.message); });
    },
    'comment-del': async (el) => { if (await ask('댓글을 지울까요?', '지우기')) Community.removeComment(commState.open, el.dataset.id).then(loadComments).catch((e) => toast(e.message)); },
    'hide-android-box': () => { localStorage.setItem('beatlog.hideAndroidBox', '1'); render(); },
    'pwa-install': async () => {
      if (!installPrompt) { toast('브라우저 메뉴에서 "앱 설치" 또는 "홈 화면에 추가"를 누르세요'); return; }
      installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null; render();
    },
    'tag-add': () => { const v = $('#newTag').value.trim(); if (v && !D.tags.includes(v)) { D.tags.push(v); commit('태그를 추가했습니다'); } },
    'tag-del': (el) => { D.tags = D.tags.filter((t) => t !== el.dataset.tag); commit(); },
    'reset': async () => { if (await ask('모든 기록을 삭제합니다. 되돌릴 수 없어요. 계속할까요?')) { Store.reset(); D = Store.data; commit('초기화했습니다'); } },
  };

  function ladderForm(l) {
    openForm(l ? '래더 기록 수정' : '시즌 래더 기록', [
      { name: 'season', label: '시즌 번호', type: 'number', min: 1, required: true, placeholder: '예: 21', half: true },
      { name: 'tier', label: '현재 티어', list: DJ_TIER_HINTS, placeholder: '예: 브론즈 2', half: true },
      { name: 'placement', label: '배치 결과', list: DJ_TIER_HINTS, placeholder: '배치고사 후 받은 티어', half: true },
      { name: 'placementScore', label: '배치고사 점수', type: 'number', min: 0, step: 'any', half: true },
      { name: 'note', label: '메모' },
      photoField(),
    ], l, (v) => {
      if (l) Object.assign(l, v); else D.djmax.ladder.push({ id: Store.uid(), ...v });
      commit('래더 기록을 저장했습니다');
    });
  }

  function missionForm(m) {
    openForm(m ? '미션 수정' : '테크니카 미션 추가', [
      { name: 'dlc', label: 'DLC', type: 'select', options: DJ_DLC.map((x) => [x, x]), default: 'TECHNIKA 2', half: true },
      { name: 'stage', label: '스테이지', placeholder: '예: STAGE 3', list: Array.from({ length: 10 }, (_, i) => `STAGE ${i + 1}`), half: true },
      { name: 'name', label: '미션 이름', required: true },
      { name: 'done', label: '진행', type: 'number', min: 0, default: 0, half: true, required: true },
      { name: 'total', label: '전체', type: 'number', min: 1, default: 1, half: true, required: true },
      { name: 'note', label: '메모', placeholder: '조건, 막힌 곡 등' },
      photoField(),
    ], m, (v) => {
      v.done = Math.min(v.done || 0, v.total || 1);
      if (m) Object.assign(m, v); else D.djmax.missions.push({ id: Store.uid(), ...v });
      commit('미션을 저장했습니다');
    });
  }

  function sdvxForm(a) {
    openForm(a ? '도전 기록 수정' : '스킬 애널라이저 도전', [
      { name: 'level', label: '단', type: 'select', options: SDVX_LEVELS.map((l) => [l, fmtLevel(l)]), half: true },
      { name: 'date', label: '날짜', type: 'date', default: today(), half: true, required: true },
      { name: 'cleared', label: '', type: 'checkbox', checkLabel: '합격' },
      { name: 'rate', label: '달성률(%)', type: 'number', min: 0, max: 100, step: 'any', half: true, hint: '최종 게이지 등 기준을 정해 기록' },
      { name: 'reached', label: '불합격 시 도달 곡', type: 'number', min: 1, max: 3, half: true },
      { name: 'platform', label: '어디서', type: 'select', options: SV_PLATS, half: true },
      { name: 'note', label: '메모' },
      photoField(),
    ], a || { level: svCur() || '1', platform: svPlat() }, (v) => {
      if (a) Object.assign(a, v); else sv().attempts.push({ id: Store.uid(), ...v });
      commit(v.cleared ? `${fmtLevel(v.level)} 합격` : '저장했습니다');
    });
  }

  function svSongForm(r) {
    openForm(r ? '곡 기록 수정' : '사볼 · 집볼 곡 기록', [
      { name: 'song', label: '곡 이름', required: true },
      { name: 'chart', label: '난이도', type: 'select', options: SV_CHARTS.map((x) => [x, x]), default: 'EXH', half: true },
      { name: 'level', label: '레벨', type: 'number', min: 1, max: 20, half: true, placeholder: '예: 18' },
      { name: 'score', label: '점수', type: 'number', min: 0, max: 10000000, required: true, half: true, placeholder: '예: 9850000' },
      { name: 'mark', label: '클리어 마크', type: 'select', options: SV_MARKS, half: true },
      { name: 'platform', label: '어디서', type: 'select', options: SV_PLATS, half: true },
      { name: 'date', label: '날짜', type: 'date', default: today(), half: true },
      { name: 'memo', label: '메모', type: 'textarea', placeholder: '막히는 구간, 하이스피드 등' },
      photoField(),
    ], r || { platform: svPlat() }, (v) => {
      v.updated = today(); if (r) Object.assign(r, v); else sv().songs.push({ id: Store.uid(), ...v });
      commit(`${svGrade(v.score)} 기록을 저장했습니다`);
    });
  }

  function maiForm(s) {
    openForm(s ? '곡 기록 수정' : 'maimai 곡 기록', [
      { name: 'title', label: '곡 이름', required: true },
      { name: 'chart', label: '난이도', type: 'select', options: MAI_CHARTS.map((x) => [x, x]), default: 'MASTER', half: true },
      { name: 'level', label: '레벨', placeholder: '예: 13+', half: true },
      { name: 'achievement', label: '달성률(%)', type: 'number', min: 0, max: 101, step: '0.0001', required: true, half: true },
      { name: 'goalRank', label: '목표 랭크', type: 'select', options: [['', '없음']].concat(MAI_RANKS.slice(0, 9).map(([m, r]) => [r, `${r} (${m}%)`])), default: 'SSS', half: true },
      { name: 'fc', label: '풀콤보', type: 'select', options: MAI_FC },
      { name: 'memo', label: '메모', type: 'textarea', placeholder: '막히는 구간, 손배치 등' },
      photoField(),
    ], s, (v) => {
      v.updated = today(); if (s) Object.assign(s, v); else D.maimai.songs.push({ id: Store.uid(), ...v });
      commit(`${maiRank(v.achievement)} 기록을 저장했습니다`);
    });
  }

  document.addEventListener('click', (ev) => {
    const nav = ev.target.closest('[data-nav]');
    if (nav) { ev.preventDefault(); go(nav.dataset.nav, nav.dataset.tab); return; }
    const act = ev.target.closest('[data-act]');
    if (act && ACTIONS[act.dataset.act] && act.tagName !== 'SELECT' && !(act.tagName === 'INPUT' && act.type !== 'checkbox')) {
      if (act.tagName === 'A') ev.preventDefault();
      ACTIONS[act.dataset.act](act);
    }
  });

  /* 엔터로 등록: 댓글 칸은 엔터, 글쓰기 · 공지 내용 칸은 엔터로 올리고 Shift+엔터로 줄바꿈 */
  // 공지 · 서버 점검 안내를 쓸 때 F3: 커서 자리에 지금 시각(타임스탬프)을 넣는다
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'F3') return;
    const el = ev.target; const cat = $('#f_category');
    if (!el.form || el.form.id !== 'modalForm') return;
    const notice = cat && cat.value === 'notice' && ['f_title', 'f_body'].includes(el.id);
    const maint = $('#modal').dataset.stamp === '1' && el.id === 'f_message';
    if (!notice && !maint) return;
    ev.preventDefault();
    const d = new Date(); const p2 = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
    el.setRangeText(stamp, el.selectionStart, el.selectionEnd, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || ev.isComposing || ev.keyCode === 229) return; // 한글 조합 중엔 무시
    const el = ev.target;
    if (el.id === 'commentInput') { ev.preventDefault(); ACTIONS['comment-add'](); return; }
    // 입력 칸에서 엔터: 브라우저는 폼의 첫 버튼(취소)을 누른 것으로 처리해 그냥 닫혀 버린다 → 저장으로
    if (el.tagName === 'INPUT' && el.form && el.form.id === 'modalForm' && !['checkbox', 'radio', 'file', 'button', 'submit'].includes(el.type)) {
      ev.preventDefault();
      el.form.requestSubmit($('#modalOk'));
      return;
    }
    if (el.tagName === 'TEXTAREA' && el.form && el.form.id === 'modalForm' && el.closest('#modal').dataset.enterSubmit === '1' && !ev.shiftKey) {
      ev.preventDefault();
      el.form.requestSubmit($('#modalOk'));
    }
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.act === 'arcade-pick') { D.prefs.arcade = el.value; commit(); }
    if (el.dataset.act === 'sdvx-current') { setSvCur(svPlat(), el.value); commit(null); }
    if (el.dataset.act === 'theme-custom') { if (Theme.current.skin) Theme.set({ skinAccent: 'custom', custom: el.value }); else Theme.set({ accent: 'custom', custom: el.value }); render(); }
    if (el.dataset.act === 'sync-auto') { Sync.auto = el.checked; toast(el.checked ? '자동 동기화를 켰습니다' : '"지금 동기화"를 누를 때만 동기화합니다'); }
    if (el.dataset.act === 'update-auto') { Updater.auto = el.checked; toast(el.checked ? '자동 업데이트를 켰습니다' : '새 버전이 있으면 먼저 묻습니다'); }
    if (el.dataset.act === 'help-select') { helpState.page = el.value; render(); window.scrollTo(0, 0); }
    if (el.dataset.act === 'comm-game') { commState.game = el.value; render(); }
    if (el.dataset.act === 'filter-game') { state.gameFilter = el.value; render(); }
    if (el.dataset.act === 'filter-period') { state.period = el.value; render(); }
  });

  window.addEventListener('hashchange', () => {
    const v = location.hash.slice(1);
    if (VIEWS[v] && v !== state.view) { state.view = v; render(); }
  });

  /* ---------- 시작 ---------- */
  const initial = location.hash.slice(1);
  if (VIEWS[initial]) state.view = initial;
  installGames(); // 지난번에 받아 둔 정식 게임
  render();
  let lastMaint = Community.maintOn;
  let pendingAsked = false;
  Community.onChange(() => {
    reconcileArcades();
    if (installGames()) render();
    if (Community.isAdmin && !pendingAsked) { pendingAsked = true; Community.loadPending().catch(() => { pendingAsked = false; }); }
    const m = Community.maintOn;
    if (state.view === 'community' || state.view === 'settings' || m !== lastMaint) render();
    lastMaint = m;
  });
  handleLinkOnStart();

  // 계정 동기화
  Sync.deviceLabel = platformLabel;
  Sync.onApplied = () => { D = Store.data; render(); toast('다른 기기의 기록을 받았습니다'); };
  Sync.onConflict = (remote) => { if (!$('#modal').open) conflictModal(remote); };
  Sync.onChange(() => { const el = $('#syncStatus'); if (el) el.textContent = syncText(); });
  if (Sync.wasSignedIn && Community.configured) Community.ensure().catch(() => {});
  // 커뮤니티를 열 때 기다리지 않게 Firebase 를 미리 불러 둔다 (로그인은 하지 않음)
  else if (Community.configured) setTimeout(() => Community.boot().catch(() => {}), 1500);
  // 정식 게임 (승인된 게임) 목록
  if (Community.configured) setTimeout(() => Community.loadGames().then(() => { if (installGames() || state.view === 'records') render(); }).catch(() => {}), 1800);
  // 모두의 오락실 목록 (오늘 목표의 오락실 고르기에 쓴다)
  if (Community.configured) setTimeout(() => Community.loadArcades().then(() => { if (state.view === 'goals') render(); }).catch(() => {}), 2000);
  // 메일에서 인증하고 돌아오면 바로 반영
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Community.user && !Community.user.anon && !Community.user.verified) Community.refreshUser().catch(() => {});
  });
  showWhatsNew();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // 웹: 서비스 워커는 인터넷이 없을 때만 저장해 둔 파일을 준다(평소엔 항상 서버의 최신 파일). 업데이트 기능은 따로 없다.
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  }
  // APK · PC 앱만: 켤 때와 화면이 다시 보일 때(10분에 한 번까지) 새 버전을 조용히 확인한다(ControlPad 방식).
  if (!Updater.isWeb()) {
    Updater.autoCheck(updateUi);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) Updater.autoCheck(updateUi); });
  }
})();
