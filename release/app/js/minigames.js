/* BEATLOG 미니게임 (미니게임 탭)
 *
 *   react — 반응 속도: 화면이 초록으로 바뀌는 순간 누른다. 5번 재서 평균(ms). 너무 일찍 누르면 그 판은 다시.
 *   tap   — 마우스 연타: 10초 동안 몇 번 누르나. 초당 횟수(CPS)도 보여 준다.
 *   리듬게임 4종: copy(리듬 따라 치기) · trill(트릴 연타) · hold(롱노트 떼기) · speed(하이스피드 맞추기)
 *   그 밖에: circle(원 그리기) · knob(막대 따라가기) · pitch(음높이 비교) · color(글자 색 맞히기)
 *            stop(타이밍 멈추기)
 *            simon(패턴 기억하기)
 *   힐링(점수 없음): name(닉네임 정하기) · card(카드 태그)
 *   (knob 은 예전 '노브 따라가기'. 기록이 이어지게 id 는 그대로 둔다)
 *
 * 최고 기록은 기록(Store.data.minigames)에 남고, 로그인하면 계정으로 동기화된다. 반응 속도 · 글자 색은 낮을수록, 나머지는 높을수록 좋다.
 */
const MiniGames = (() => {
  /* 최고 기록은 기록(Store.data.minigames)에 둬서 로그인하면 계정으로 동기화된다 (js/store.js 의 mergeMinigames) */
  const best = (id) => (Store.data.minigames || {})[id] || null;
  /** 최고 기록이면 저장하고 true */
  const saveBest = (id, rec) => {
    if (!MG_LOWER_IS_BETTER[id] && !(rec.score > 0)) return false; // 0점은 기록하지 않는다
    const r = { ...rec, at: Date.now() };
    if (!mgBetter(id, r, best(id))) return false;
    Store.data.minigames = { ...(Store.data.minigames || {}), [id]: r };
    Store.save();
    return true;
  };
  const bestText = (id) => {
    const b = best(id);
    if (!b) return '아직 기록 없음';
    if (id === 'trill') return `최고 ${b.score}타 · ${b.maxCombo}콤보`;
    if (['copy', 'hold', 'speed'].includes(id)) return `최고 ${b.score}점`;
    if (id === 'circle') return `최고 ${Number(b.score).toFixed(1)}%`;
    if (id === 'knob') return `최고 ${b.score}% 붙음`;
    if (id === 'stop') return `최고 ${b.score}단계`;
    if (id === 'simon') return `최고 ${b.score}단계`;
    if (id === 'name') return b.nick ? `내 닉네임 ${b.nick}` : '아직 안 정했어요';
    if (id === 'card') return `지금까지 ${b.score}번 엔트리`;
    if (id === 'pitch') return `최고 ${b.score}문제 · ${b.cents || '-'}센트`;
    if (id === 'color') return `최고 ${(b.score / 1000).toFixed(2)}초`;
    return id === 'react' ? `최고 ${b.score}ms` : `최고 ${b.score}번 · ${b.cps} CPS`;
  };

  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  /* ---------- 화면 틀 ---------- */
  let cur = null; // { root, stop() }
  /* 게임 안 마우스 포인터: 고른 모양은 기기에 저장돼요 (미니게임 화면에서만 적용) */
  const svgCur = (svg, x, y, fb) => `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fb}`;
  const CURSORS = {
    default: { name: '기본', css: '' },
    cross: { name: '십자', css: 'crosshair' },
    dot: { name: '점', css: svgCur('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="6" fill="#f5c400" stroke="#000" stroke-width="2"/></svg>', 12, 12, 'crosshair') },
    ring: { name: '링', css: svgCur('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="11" fill="none" stroke="#000" stroke-width="5"/><circle cx="16" cy="16" r="11" fill="none" stroke="#fff" stroke-width="2.5"/></svg>', 16, 16, 'crosshair') },
    arrow: { name: '큰 화살표', css: svgCur('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path d="M3 2 L3 26 L10 20 L15 30 L19 28 L14 18 L23 18 Z" fill="#fff" stroke="#000" stroke-width="2" stroke-linejoin="round"/></svg>', 3, 2, 'default') },
    star: { name: '별', css: svgCur('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path d="M16 3 L20 12 L30 13 L22.500 20 L25 30 L16 24.500 L7 30 L9.500 20 L2 13 L12 12 Z" fill="#f5c400" stroke="#000" stroke-width="2" stroke-linejoin="round"/></svg>', 16, 16, 'crosshair') },
    hand: { name: '손가락', css: 'pointer' },
  };
  const curPref = () => { try { const k = localStorage.getItem('beatlog.mgCursor'); return CURSORS[k] ? k : 'default'; } catch (e) { return 'default'; } };
  function applyCursor(root) {
    const k = curPref(); const c = CURSORS[k].css;
    if (c) { root.dataset.cur = k; root.style.setProperty('--mg-cur', c); } else { delete root.dataset.cur; root.style.removeProperty('--mg-cur'); }
  }
  function shell(title, body) {
    close();
    const root = document.createElement('div');
    root.className = 'mg';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', title);
    root.innerHTML = `<div class="mg-head"><b>${title}</b><button class="btn sm ghost" data-mg="close">✕ 닫기</button></div><div class="mg-body">${body}</div>`;
    applyCursor(root);
    document.body.append(root);
    document.body.classList.add('mg-open');
    root.querySelector('[data-mg="close"]').addEventListener('click', close);
    return root;
  }
  function close() {
    if (!cur) return;
    if (cur.stop) cur.stop();
    cur.root.remove();
    document.body.classList.remove('mg-open');
    cur = null;
  }
  document.addEventListener('keydown', (ev) => { if (cur && ev.key === 'Escape') { ev.preventDefault(); close(); } });
  // 다른 화면으로 가면 진행 중인 판은 멈춘다 (기록이 이상해지지 않게)
  document.addEventListener('visibilitychange', () => { if (document.hidden && cur && cur.pause) cur.pause(); });

  /* =========================================================
   * 1. 반응 속도
   * ========================================================= */
  function react() {
    const ROUNDS = 5;
    const root = shell('반응 속도', `
      <div class="mg-center">
        <p class="mg-help">판이 <b>초록</b>으로 바뀌는 순간 누르세요. ${ROUNDS}번 재서 평균을 내요. 너무 일찍 누르면 그 판은 다시 해요.</p>
        <button class="mg-react" data-state="idle"><b>눌러서 시작</b><span></span></button>
        <div class="mg-laps"></div>
        <p class="mg-best small muted">${bestText('react')}</p>
        <p class="small muted">화면을 누르거나 키보드 <b>스페이스</b>로 해요</p>
      </div>`);
    const pad = root.querySelector('.mg-react');
    const big = pad.querySelector('b'); const sub = pad.querySelector('span');
    const laps = root.querySelector('.mg-laps');
    let times = []; let timer = 0; let goAt = 0;
    const set = (state, a, b = '') => { pad.dataset.state = state; big.textContent = a; sub.textContent = b; };
    const lapList = () => { laps.innerHTML = times.map((t, i) => `<span>${i + 1}회 <b>${t}ms</b></span>`).join(''); };
    function wait() {
      set('wait', '기다리세요…', '초록이 되면 바로!');
      clearTimeout(timer);
      timer = setTimeout(() => { goAt = performance.now(); set('go', '지금!'); }, 1200 + Math.random() * 2300);
    }
    function press() {
      const st = pad.dataset.state;
      if (st === 'idle' || st === 'done') { times = []; lapList(); wait(); return; }
      if (st === 'wait') { clearTimeout(timer); set('early', '너무 빨라요!', '누르면 이 판을 다시 해요'); return; }
      if (st === 'early') { wait(); return; }
      if (st === 'go') {
        const ms = Math.round(performance.now() - goAt);
        times.push(ms); lapList();
        if (times.length < ROUNDS) { set('lap', `${ms}ms`, `${times.length} / ${ROUNDS} · 누르면 다음`); return; }
        const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
        const isBest = saveBest('react', { score: avg });
        const word = avg < 200 ? '번개 손가락 ⚡' : avg < 250 ? '아주 빨라요' : avg < 320 ? '좋아요' : '조금 더!';
        set('done', `평균 ${avg}ms`, `${word}${isBest ? ' · 최고 기록!' : ''} · 누르면 다시`);
        root.querySelector('.mg-best').textContent = bestText('react');
        return;
      }
      if (st === 'lap') wait();
    }
    pad.addEventListener('pointerdown', (ev) => { ev.preventDefault(); press(); });
    const onKey = (ev) => { if (ev.key === ' ' && !ev.repeat) { ev.preventDefault(); press(); } };
    document.addEventListener('keydown', onKey);
    cur = { root,
      stop() { clearTimeout(timer); document.removeEventListener('keydown', onKey); },
      pause() { if (['wait', 'go'].includes(pad.dataset.state)) { clearTimeout(timer); set('early', '멈췄어요', '누르면 이 판을 다시 해요'); } } };
  }

  /* =========================================================
   * 2. 마우스 연타 (10초)
   * ========================================================= */
  function tap() {
    const SEC = 10;
    const root = shell('마우스 연타 (10초)', `
      <div class="mg-center">
        <p class="mg-help">첫 클릭부터 <b>${SEC}초</b> 동안 최대한 많이 누르세요.</p>
        <div class="mg-tapstat"><span><b data-v="n">0</b>번</span><span><b data-v="t">${SEC.toFixed(1)}</b>초</span><span><b data-v="cps">0.0</b> CPS</span></div>
        <div class="mg-bar"><i></i></div>
        <button class="mg-tap" data-state="idle"><b>눌러서 시작</b></button>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('tap')}</p>
      </div>`);
    const btn = root.querySelector('.mg-tap'); const label = btn.querySelector('b');
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const bar = root.querySelector('.mg-bar i'); const out = root.querySelector('.mg-out');
    let n = 0; let t0 = 0; let raf = 0; let lockUntil = 0;
    function frame() {
      const el = (performance.now() - t0) / 1000;
      const left = Math.max(0, SEC - el);
      v('t').textContent = left.toFixed(1);
      v('cps').textContent = (n / Math.max(el, 0.001)).toFixed(1);
      bar.style.width = `${(left / SEC) * 100}%`;
      if (left <= 0) { finish(); return; }
      raf = requestAnimationFrame(frame);
    }
    function finish() {
      cancelAnimationFrame(raf);
      const cps = Math.round((n / SEC) * 10) / 10;
      const isBest = saveBest('tap', { score: n, cps });
      btn.dataset.state = 'done'; label.textContent = '끝!';
      v('t').textContent = '0.0'; v('cps').textContent = cps.toFixed(1); bar.style.width = '0%';
      const word = cps >= 12 ? '손가락이 안 보여요 🔥' : cps >= 9 ? '연타 장인' : cps >= 6 ? '좋아요' : '워밍업 끝!';
      out.innerHTML = `<b>${n}번</b> · ${cps} CPS · ${word}${isBest ? ' · <b>최고 기록!</b>' : ''}`;
      root.querySelector('.mg-best').textContent = bestText('tap');
      lockUntil = performance.now() + 800; // 끝난 직후 연타가 다음 판 시작으로 이어지지 않게
      setTimeout(() => { if (btn.dataset.state === 'done') label.textContent = '다시 하기'; }, 800);
    }
    function press() {
      const now = performance.now();
      const st = btn.dataset.state;
      if (st === 'done' && now < lockUntil) return;
      if (st === 'idle' || st === 'done') {
        n = 1; t0 = now; out.textContent = '';
        btn.dataset.state = 'run'; label.textContent = '계속!';
        v('n').textContent = '1';
        raf = requestAnimationFrame(frame);
        return;
      }
      if (st === 'run') { n++; v('n').textContent = String(n); btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit'); }
    }
    btn.addEventListener('pointerdown', (ev) => { ev.preventDefault(); press(); });
    btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
    cur = { root,
      stop() { cancelAnimationFrame(raf); },
      pause() { if (btn.dataset.state === 'run') { cancelAnimationFrame(raf); btn.dataset.state = 'idle'; label.textContent = '멈췄어요 · 눌러서 다시'; out.textContent = ''; } } };
  }

  /* ---------- 판정 (리듬게임 미니게임 공통) ---------- */
  const JUDGE = [['PERFECT', 35, 100], ['GREAT', 75, 70], ['GOOD', 120, 40]];
  const judge = (ms) => { const d = Math.abs(ms); for (const [n, w, p] of JUDGE) if (d <= w) return [n, p]; return ['MISS', 0]; };
  const jTag = (j, ms) => `<b class="j-${j.toLowerCase()}">${j}</b>${ms == null || j === 'MISS' ? '' : ` ${ms > 0 ? '+' : ''}${Math.round(ms)}ms ${Math.abs(ms) <= 10 ? '' : ms > 0 ? '늦음' : '빠름'}`}`;
  const pulse = (el, cls = 'on') => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  /** 화면 누르기 + 키보드(스페이스 등)를 한 함수로. 반환: 떼어 내는 함수 */
  function bindPress(el, keys, down, up) {
    const kd = (ev) => { if (keys.includes(ev.key.toLowerCase()) && !ev.repeat) { ev.preventDefault(); down(ev.key.toLowerCase()); } };
    const ku = (ev) => { if (up && keys.includes(ev.key.toLowerCase())) { ev.preventDefault(); up(ev.key.toLowerCase()); } };
    const pd = (ev) => { ev.preventDefault(); if (el.setPointerCapture) try { el.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ } down(null, ev); };
    const pu = (ev) => { if (up) up(null, ev); };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    el.addEventListener('pointerdown', pd); el.addEventListener('pointerup', pu); el.addEventListener('pointercancel', pu);
    el.addEventListener('contextmenu', (ev) => ev.preventDefault());
    return () => { document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); };
  }

  /* ---------- 소리 (짧은 딸깍) ---------- */
  let ac = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  /** sec 초 뒤에 딸깍 (high: 높은 소리, low: 낮은 소리) */
  function click(sec, tone = 'mid') {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + sec;
    const o = a.createOscillator(); const g = a.createGain();
    o.frequency.value = { high: 1760, mid: 1175, low: 660 }[tone];
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + 0.09);
  }

  /* =========================================================
   * 3. 리듬 따라 치기: 한 마디 패턴을 듣고 그대로 친다. 첫 타를 기준으로 나머지 박의 어긋남을 잰다.
   * ========================================================= */
  function copy() {
    const ROUNDS = 5; const BPM = 100; const SIX = 60 / BPM / 4; // 16분음표 길이(초)
    const root = shell('리듬 따라 치기', `
      <div class="mg-center">
        <p class="mg-help">한 마디 리듬을 듣고(불빛도 깜빡여요) <b>똑같이</b> 쳐 보세요. 첫 타는 아무 때나 시작해도 돼요. ${ROUNDS}판, 갈수록 어려워져요.</p>
        <div class="mg-round small muted" data-v="round">-</div>
        <div class="mg-lamp"></div>
        <div class="mg-pattern" data-v="pat"></div>
        <button class="mg-tap" data-state="idle"><b>시작 (소리 나요)</b></button>
        <div class="row mg-opts"><button class="btn sm" data-mg="replay" disabled>▶ 다시 듣기</button></div>
        <div class="mg-laps"></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('copy')}</p>
        <p class="small muted">화면을 누르거나 키보드 <b>스페이스</b>로 쳐요</p>
      </div>`);
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const btn = root.querySelector('.mg-tap'); const label = btn.querySelector('b');
    const lamp = root.querySelector('.mg-lamp'); const out = root.querySelector('.mg-out'); const laps = root.querySelector('.mg-laps');
    const replay = root.querySelector('[data-mg="replay"]');
    let round = 0; let pat = []; let taps = []; let timers = []; let scores = []; let endT = 0;
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    /** 16칸 중 n 개 (첫 칸은 늘 친다). 갈수록 엇박이 섞인다 */
    function makePattern(n) {
      const pool = round <= 2 ? [0, 2, 4, 6, 8, 10, 12, 14] : Array.from({ length: 16 }, (_, k) => k);
      const pick = new Set([0]);
      while (pick.size < n) pick.add(pool[1 + Math.floor(Math.random() * (pool.length - 1))]);
      return [...pick].sort((a, b) => a - b);
    }
    const draw = (hits) => { v('pat').innerHTML = Array.from({ length: 16 }, (_, k) => `<i class="${pat.includes(k) ? 'n' : ''}${k % 4 === 0 ? ' beat' : ''}${hits && hits[k] ? ` ${hits[k]}` : ''}"></i>`).join(''); };
    function listen() {
      clear();
      btn.dataset.state = 'listen'; label.textContent = '듣는 중…';
      pat.forEach((k) => {
        click(0.2 + k * SIX, k % 4 === 0 ? 'high' : 'mid');
        timers.push(setTimeout(() => pulse(lamp), (0.2 + k * SIX) * 1000));
      });
      timers.push(setTimeout(() => { btn.dataset.state = 'ready'; label.textContent = '따라 치세요!'; taps = []; replay.disabled = false; }, (0.2 + 16 * SIX) * 1000));
    }
    function next() {
      round++;
      pat = makePattern(Math.min(3 + round, 8));
      v('round').textContent = `${round} / ${ROUNDS}`;
      out.textContent = '';
      draw();
      replay.disabled = true;
      listen();
    }
    function grade() {
      clear();
      btn.dataset.state = 'graded';
      const base = taps[0];
      const want = pat.map((k) => base + k * SIX * 1000);
      const used = new Set(); const hits = {}; let sum = 0; const offs = [];
      want.forEach((w, idx) => {
        let best = -1; let d = Infinity;
        taps.forEach((t, ti) => { if (!used.has(ti) && Math.abs(t - w) < Math.abs(d)) { d = t - w; best = ti; } });
        const [j, p] = best >= 0 ? judge(d) : ['MISS', 0];
        if (best >= 0 && j !== 'MISS') used.add(best);
        if (idx > 0 && j !== 'MISS') offs.push(d);
        sum += idx === 0 ? 100 : p;
        hits[pat[idx]] = j.toLowerCase();
      });
      const extra = taps.length - used.size;
      const sc = Math.max(0, Math.round(sum / pat.length - extra * 10));
      scores.push(sc);
      draw(hits);
      laps.innerHTML = scores.map((x, k) => `<span>${k + 1}판 <b>${x}</b></span>`).join('');
      const avg = offs.length ? Math.round(offs.reduce((a, b) => a + b, 0) / offs.length) : 0;
      out.innerHTML = `${sc}점${extra > 0 ? ` · 더 친 타 ${extra}개` : ''}${offs.length ? ` · ${Math.abs(avg) <= 10 ? '박이 딱 맞아요' : avg > 0 ? `평균 ${avg}ms 늦게` : `평균 ${-avg}ms 빠르게`}` : ''}`;
      if (round < ROUNDS) { label.textContent = '다음 판'; return; }
      const total = scores.reduce((a, b) => a + b, 0);
      const isBest = saveBest('copy', { score: total });
      out.innerHTML += `<br>합계 <b>${total}</b> / ${ROUNDS * 100}${isBest ? ' · <b>최고 기록!</b>' : ''}`;
      root.querySelector('.mg-best').textContent = bestText('copy');
      btn.dataset.state = 'done'; label.textContent = '다시 하기';
    }
    function press() {
      const st = btn.dataset.state;
      if (st === 'idle' || st === 'done') { audio(); round = 0; scores = []; laps.innerHTML = ''; next(); return; }
      if (st === 'graded') { next(); return; }
      if (st !== 'ready') return;
      const now = performance.now();
      taps.push(now);
      pulse(btn, 'hit'); click(0, 'low');
      if (taps.length === 1) { endT = now + 16 * SIX * 1000 + 250; timers.push(setTimeout(grade, endT - now)); }
    }
    replay.addEventListener('click', () => { if (btn.dataset.state === 'ready' && !taps.length) listen(); });
    const unbind = bindPress(btn, [' '], press);
    cur = { root, stop() { clear(); unbind(); }, pause() { if (['listen', 'ready'].includes(btn.dataset.state)) { clear(); taps = []; btn.dataset.state = 'ready'; label.textContent = '따라 치세요!'; } } };
  }

  /* =========================================================
   * 4. 트릴 연타: 왼쪽 · 오른쪽을 번갈아 10초. 같은 쪽을 두 번 치면 콤보가 끊긴다
   * ========================================================= */
  function trill() {
    const SEC = 10;
    const root = shell('트릴 연타 (10초)', `
      <div class="mg-center">
        <p class="mg-help"><b>왼쪽 · 오른쪽</b>을 번갈아 ${SEC}초 동안 치세요. 같은 쪽을 두 번 치면 콤보가 끊겨요. 키보드는 <b>F</b> · <b>J</b>.</p>
        <div class="mg-tapstat"><span><b data-v="n">0</b>타</span><span><b data-v="combo">0</b>콤보</span><span><b data-v="t">${SEC.toFixed(1)}</b>초</span></div>
        <div class="mg-bar"><i></i></div>
        <div class="mg-trill"><button data-side="l"><b>F</b></button><button data-side="r"><b>J</b></button></div>
        <p class="mg-out">아무 쪽이나 치면 시작해요</p>
        <p class="mg-best small muted">${bestText('trill')}</p>
      </div>`);
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const bar = root.querySelector('.mg-bar i'); const out = root.querySelector('.mg-out');
    const pads = { l: root.querySelector('[data-side="l"]'), r: root.querySelector('[data-side="r"]') };
    let st = 'idle'; let n = 0; let combo = 0; let maxCombo = 0; let breaks = 0; let last = ''; let t0 = 0; let raf = 0; let lock = 0;
    function frame() {
      const left = Math.max(0, SEC - (performance.now() - t0) / 1000);
      v('t').textContent = left.toFixed(1); bar.style.width = `${(left / SEC) * 100}%`;
      if (left <= 0) { finish(); return; }
      raf = requestAnimationFrame(frame);
    }
    function finish() {
      cancelAnimationFrame(raf); st = 'done'; lock = performance.now() + 800;
      const isBest = saveBest('trill', { score: n, maxCombo });
      const tps = (n / SEC).toFixed(1);
      out.innerHTML = `<b>${n}타</b> · 초당 ${tps}타 · 최대 ${maxCombo}콤보 · 끊김 ${breaks}번${isBest ? ' · <b>최고 기록!</b>' : ''}<br><span class="small muted">잠깐 뒤 아무 쪽이나 치면 다시</span>`;
      root.querySelector('.mg-best').textContent = bestText('trill');
    }
    function hit(side) {
      const now = performance.now();
      if (st === 'done' && now < lock) return;
      if (st !== 'run') { st = 'run'; n = 0; combo = 0; maxCombo = 0; breaks = 0; last = ''; t0 = now; out.textContent = ''; raf = requestAnimationFrame(frame); }
      pulse(pads[side], 'hit');
      if (side === last) { combo = 0; breaks++; pulse(pads[side], 'bad'); }
      else { n++; combo++; maxCombo = Math.max(maxCombo, combo); }
      last = side;
      v('n').textContent = String(n); v('combo').textContent = String(combo);
    }
    const kd = (ev) => { const k = ev.key.toLowerCase(); if ((k === 'f' || k === 'j') && !ev.repeat) { ev.preventDefault(); hit(k === 'f' ? 'l' : 'r'); } };
    document.addEventListener('keydown', kd);
    Object.entries(pads).forEach(([side, el]) => {
      el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); hit(side); });
      el.addEventListener('contextmenu', (ev) => ev.preventDefault());
    });
    cur = { root, stop() { cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); },
      pause() { if (st === 'run') { cancelAnimationFrame(raf); st = 'idle'; out.textContent = '멈췄어요 · 아무 쪽이나 치면 다시'; } } };
  }

  /* =========================================================
   * 5. 롱노트 떼기: 누르고 있다가 롱노트 끝이 판정선에 닿는 순간 뗀다. 5개
   * ========================================================= */
  function hold() {
    const COUNT = 5;
    const root = shell('롱노트 떼기', `
      <div class="mg-center">
        <p class="mg-help">판을 <b>누르고 있으면</b> 롱노트가 내려와요. 롱노트 <b>끝이 판정선에 닿는 순간</b> 떼세요. 길이는 매번 달라요. ${COUNT}개.</p>
        <div class="mg-round small muted" data-v="round">1 / ${COUNT}</div>
        <div class="mg-hold"><div class="mg-hold-note"></div><div class="mg-hold-line"></div><b class="mg-hold-text">누르고 있기</b></div>
        <div class="mg-judge" data-v="judge"></div>
        <div class="mg-laps"></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('hold')}</p>
        <p class="small muted">키보드는 <b>스페이스</b>를 누르고 있다가 떼요</p>
      </div>`);
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const box = root.querySelector('.mg-hold'); const note = root.querySelector('.mg-hold-note'); const text = root.querySelector('.mg-hold-text');
    const laps = root.querySelector('.mg-laps'); const out = root.querySelector('.mg-out');
    let st = 'idle'; let t0 = 0; let len = 0; let raf = 0; let res = []; let k = 0;
    const SPEED = 0.25; // 화면 높이 / 초 가 아니라 '노트 길이 비율' 로 그린다
    function newNote() { len = 1200 + Math.random() * 2300; }
    function frame() {
      const el = performance.now() - t0;
      const H = box.clientHeight; const lineY = H - 40;
      const px = (len / 1000) * H * SPEED * 2; // 노트 길이(px)
      const tail = lineY - px + (el / len) * px; // 노트 끝(윗쪽)이 판정선으로 내려온다
      note.style.top = `${Math.max(-px, tail)}px`;
      note.style.height = `${Math.max(0, lineY - Math.max(tail, 0) + 6)}px`;
      if (el > len + 300) { release(); return; }
      raf = requestAnimationFrame(frame);
    }
    function down() {
      if (st === 'done') { res = []; k = 0; laps.innerHTML = ''; out.textContent = ''; st = 'idle'; }
      if (st !== 'idle') return;
      k++; v('round').textContent = `${k} / ${COUNT}`;
      newNote(); t0 = performance.now(); st = 'hold';
      box.classList.add('down'); text.textContent = '';
      v('judge').textContent = '';
      raf = requestAnimationFrame(frame);
    }
    function release() {
      if (st !== 'hold') return;
      cancelAnimationFrame(raf);
      box.classList.remove('down');
      const d = performance.now() - t0 - len;
      const [j, p] = judge(d);
      res.push(p);
      v('judge').innerHTML = jTag(j, d);
      laps.innerHTML = res.map((x, i) => `<span>${i + 1} <b>${x}</b></span>`).join('');
      note.style.height = '0px';
      if (k < COUNT) { st = 'idle'; text.textContent = '다시 누르고 있기'; return; }
      const total = res.reduce((a, b) => a + b, 0);
      const isBest = saveBest('hold', { score: total });
      out.innerHTML = `합계 <b>${total}</b> / ${COUNT * 100}${isBest ? ' · <b>최고 기록!</b>' : ''}`;
      root.querySelector('.mg-best').textContent = bestText('hold');
      st = 'done'; text.textContent = '누르면 다시';
    }
    const unbind = bindPress(box, [' '], down, release);
    cur = { root, stop() { cancelAnimationFrame(raf); unbind(); },
      pause() { if (st === 'hold') { cancelAnimationFrame(raf); st = 'idle'; k--; box.classList.remove('down'); text.textContent = '멈췄어요 · 다시 누르고 있기'; } } };
  }

  /* =========================================================
   * 6. 하이스피드 맞추기: 노트마다 내려오는 속도가 다르다. 판정선에 닿는 순간 친다. 10개
   * ========================================================= */
  function speed() {
    const COUNT = 10;
    const root = shell('하이스피드 맞추기', `
      <div class="mg-center">
        <p class="mg-help">노트마다 <b>내려오는 속도가 달라요</b>. 판정선에 닿는 순간 치세요. ${COUNT}개.</p>
        <div class="mg-tapstat"><span><b data-v="k">0</b>/${COUNT}</span><span>×<b data-v="hs">-</b></span><span><b data-v="score">0</b>점</span></div>
        <div class="mg-lane"><div class="mg-lane-note"></div><div class="mg-hold-line"></div><b class="mg-hold-text">눌러서 시작</b></div>
        <div class="mg-judge" data-v="judge"></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('speed')}</p>
        <p class="small muted">화면을 누르거나 키보드 <b>스페이스</b>로 쳐요</p>
      </div>`);
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const lane = root.querySelector('.mg-lane'); const nEl = root.querySelector('.mg-lane-note'); const text = root.querySelector('.mg-hold-text');
    const out = root.querySelector('.mg-out');
    let st = 'idle'; let k = 0; let score = 0; let arrive = 0; let fall = 0; let raf = 0; let gapT = 0; const cnt = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
    function spawn() {
      k++;
      const hs = [1, 1.5, 2, 2.5, 3, 4][Math.floor(Math.random() * 6)];
      fall = 2400 / hs; // 위에서 판정선까지 걸리는 시간
      arrive = performance.now() + 400 + Math.random() * 500 + fall;
      v('k').textContent = String(k); v('hs').textContent = String(hs);
      st = 'fall';
    }
    function frame() {
      const now = performance.now();
      const H = lane.clientHeight; const lineY = H - 40;
      const y = lineY - ((arrive - now) / fall) * lineY;
      nEl.style.transform = `translateY(${Math.min(y, H) - 8}px)`;
      nEl.style.opacity = y < -10 ? '0' : '1';
      if (st === 'fall' && now - arrive > 120) result('MISS', null);
      if (st === 'gap' && now > gapT) { if (k >= COUNT) { finish(); return; } spawn(); }
      raf = requestAnimationFrame(frame);
    }
    function result(j, d) {
      cnt[j]++;
      score += judge(d == null ? 999 : d)[1];
      v('score').textContent = String(score);
      v('judge').innerHTML = jTag(j, d);
      st = 'gap'; gapT = performance.now() + 450;
      nEl.style.opacity = '0';
    }
    function finish() {
      cancelAnimationFrame(raf); st = 'done';
      const isBest = saveBest('speed', { score });
      out.innerHTML = `<b>${score}</b> / ${COUNT * 100} · PERFECT ${cnt.PERFECT} · GREAT ${cnt.GREAT} · GOOD ${cnt.GOOD} · MISS ${cnt.MISS}${isBest ? ' · <b>최고 기록!</b>' : ''}`;
      root.querySelector('.mg-best').textContent = bestText('speed');
      text.textContent = '눌러서 다시';
    }
    function press() {
      if (st === 'idle' || st === 'done') {
        k = 0; score = 0; Object.keys(cnt).forEach((x) => { cnt[x] = 0; });
        out.textContent = ''; v('score').textContent = '0'; v('judge').textContent = ''; text.textContent = '';
        spawn(); raf = requestAnimationFrame(frame); return;
      }
      if (st !== 'fall') return;
      pulse(lane, 'hit');
      const d = performance.now() - arrive;
      if (d < -200) return; // 아직 먼 노트는 무시
      result(judge(d)[0], d);
    }
    const unbind = bindPress(lane, [' '], press);
    cur = { root, stop() { cancelAnimationFrame(raf); unbind(); },
      pause() { if (st === 'fall' || st === 'gap') { cancelAnimationFrame(raf); st = 'idle'; nEl.style.opacity = '0'; text.textContent = '멈췄어요 · 눌러서 처음부터'; } } };
  }

  /* =========================================================
   * 7. 원 그리기: 한 붓에 동그라미를 그린다. 얼마나 동그란지 %로
   * ========================================================= */
  function circle() {
    const root = shell('원 그리기', `
      <div class="mg-center">
        <p class="mg-help">판 위에 <b>한 번에</b> 최대한 동그란 원을 그리세요. 한 바퀴를 다 돌아야 해요.</p>
        <div class="mg-draw"><canvas></canvas><b class="mg-draw-text">여기에 그리기</b></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('circle')}</p>
      </div>`);
    const box = root.querySelector('.mg-draw'); const cv = box.querySelector('canvas'); const ctx = cv.getContext('2d');
    const hint = root.querySelector('.mg-draw-text'); const out = root.querySelector('.mg-out');
    let pts = []; let drawing = false;
    const fit = () => { const r = box.getBoundingClientRect(); const d = Math.min(devicePixelRatio || 1, 2); cv.width = r.width * d; cv.height = r.height * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    fit();
    const pos = (ev) => { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    function paint(color, fit2) {
      const r = cv.getBoundingClientRect();
      ctx.clearRect(0, 0, r.width, r.height);
      if (fit2) { ctx.strokeStyle = css('--line'); ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(fit2[0], fit2[1], fit2[2], 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
      ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    }
    function grade() {
      if (pts.length < 20) { out.textContent = '조금 더 크게 그려 보세요'; return; }
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length; const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      const rs = pts.map(([x, y]) => Math.hypot(x - cx, y - cy));
      const mean = rs.reduce((a, b) => a + b, 0) / rs.length;
      const sd = Math.sqrt(rs.reduce((a, b) => a + (b - mean) ** 2, 0) / rs.length);
      // 몇 도를 돌았는지 (각도 변화를 더한다)
      let turn = 0;
      for (let i = 1; i < pts.length; i++) {
        let d = Math.atan2(pts[i][1] - cy, pts[i][0] - cx) - Math.atan2(pts[i - 1][1] - cy, pts[i - 1][0] - cx);
        if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
        turn += d;
      }
      const deg = Math.abs(turn) * 180 / Math.PI;
      if (mean < 30) { paint(css('--ng'), null); out.textContent = '너무 작아요. 크게 그려 보세요'; return; }
      if (deg < 320) { paint(css('--ng'), null); out.textContent = `한 바퀴를 다 돌지 않았어요 (${Math.round(deg)}°)`; return; }
      const gapEnd = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) / mean;
      const score = Math.max(0, Math.round((100 - (sd / mean) * 220 - Math.max(0, gapEnd - 0.15) * 20) * 10) / 10);
      const isBest = saveBest('circle', { score });
      paint(css('--accent'), [cx, cy, mean]);
      const word = score >= 95 ? '컴퍼스인가요? 📐' : score >= 90 ? '아주 동그래요' : score >= 80 ? '좋아요' : '찌그러졌어요';
      out.innerHTML = `<b>${score.toFixed(1)}%</b> · ${word}${isBest ? ' · <b>최고 기록!</b>' : ''}`;
      root.querySelector('.mg-best').textContent = bestText('circle');
    }
    box.addEventListener('pointerdown', (ev) => { ev.preventDefault(); try { box.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ } fit(); drawing = true; pts = [pos(ev)]; hint.hidden = true; out.textContent = ''; });
    box.addEventListener('pointermove', (ev) => { if (!drawing) return; const p = pos(ev); const l = pts[pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 2) { pts.push(p); paint(css('--text'), null); } });
    const end = () => { if (!drawing) return; drawing = false; grade(); };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    cur = { root, stop() {}, pause() { drawing = false; } };
  }

  /* =========================================================
   * 8. 막대 따라가기: 이리저리 움직이는 목표를 커서로 15초 따라간다
   * ========================================================= */
  function knob() {
    const SEC = 15; const TOL = 0.06;
    const root = shell('막대 따라가기', `
      <div class="mg-center">
        <p class="mg-help">위의 <b>목표</b>가 좌우로 움직여요. 판을 누른 채 좌우로 끌어서(또는 키보드 <b>← →</b>) 커서를 목표 위에 <b>${SEC}초</b> 동안 붙여 두세요.</p>
        <div class="mg-tapstat"><span><b data-v="pct">0</b>% 붙음</span><span><b data-v="t">${SEC.toFixed(1)}</b>초</span></div>
        <div class="mg-knob"><i class="mg-knob-target"></i><i class="mg-knob-cur"></i><b class="mg-hold-text">눌러서 시작</b></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('knob')}</p>
      </div>`);
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const box = root.querySelector('.mg-knob'); const tEl = root.querySelector('.mg-knob-target'); const cEl = root.querySelector('.mg-knob-cur');
    const text = root.querySelector('.mg-hold-text'); const out = root.querySelector('.mg-out');
    let st = 'idle'; let t0 = 0; let last = 0; let raf = 0; let x = 0.5; let onT = 0; let keys = { l: 0, r: 0 }; let seed = [];
    const target = (s) => 0.5 + 0.28 * Math.sin(s * seed[0] + seed[1]) + 0.14 * Math.sin(s * seed[2] + seed[3]) + 0.05 * Math.sin(s * seed[4]);
    function frame() {
      const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const el = (now - t0) / 1000;
      x = Math.min(1, Math.max(0, x + (keys.r - keys.l) * dt * 0.9));
      const tx = Math.min(0.97, Math.max(0.03, target(el)));
      const on = Math.abs(tx - x) <= TOL;
      if (on) onT += dt;
      tEl.style.left = `${tx * 100}%`; cEl.style.left = `${x * 100}%`;
      cEl.classList.toggle('on', on);
      v('pct').textContent = String(Math.round((onT / Math.max(el, 0.001)) * 100));
      v('t').textContent = Math.max(0, SEC - el).toFixed(1);
      if (el >= SEC) { finish(); return; }
      raf = requestAnimationFrame(frame);
    }
    function finish() {
      cancelAnimationFrame(raf); st = 'done';
      const score = Math.round((onT / SEC) * 100);
      const isBest = saveBest('knob', { score });
      out.innerHTML = `<b>${score}%</b> 붙어 있었어요 · ${score >= 85 ? '막대 장인 🎯' : score >= 65 ? '좋아요' : '목표가 도망갔어요'}${isBest ? ' · <b>최고 기록!</b>' : ''}`;
      root.querySelector('.mg-best').textContent = bestText('knob');
      text.textContent = '눌러서 다시'; text.hidden = false;
    }
    function start() {
      seed = [0.9 + Math.random() * 0.8, Math.random() * 6, 1.9 + Math.random() * 1.4, Math.random() * 6, 3.5 + Math.random() * 2];
      st = 'run'; x = 0.5; onT = 0; t0 = last = performance.now(); out.textContent = ''; text.hidden = true;
      raf = requestAnimationFrame(frame);
    }
    const toX = (ev) => { const r = box.getBoundingClientRect(); x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)); };
    box.addEventListener('pointerdown', (ev) => { ev.preventDefault(); try { box.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ } if (st !== 'run') start(); toX(ev); });
    box.addEventListener('pointermove', (ev) => { if (st === 'run' && (ev.buttons || ev.pointerType === 'touch')) toX(ev); });
    const kd = (ev) => {
      const k = ev.key === 'ArrowLeft' ? 'l' : ev.key === 'ArrowRight' ? 'r' : '';
      if (!k) return;
      ev.preventDefault(); if (st !== 'run') start(); keys[k] = 1;
    };
    const ku = (ev) => { if (ev.key === 'ArrowLeft') keys.l = 0; if (ev.key === 'ArrowRight') keys.r = 0; };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    cur = { root, stop() { cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); },
      pause() { if (st === 'run') { cancelAnimationFrame(raf); st = 'idle'; text.textContent = '멈췄어요 · 눌러서 다시'; text.hidden = false; } } };
  }

  /* =========================================================
   * 9. 음높이 비교: 두 소리 중 어느 쪽이 높은지. 맞히면 차이가 점점 줄어든다. 목숨 3개
   * ========================================================= */
  function tone(sec, freq, dur = 0.45) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + sec;
    const o = a.createOscillator(); const g = a.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.setValueAtTime(0.25, t + Math.max(0.025, dur - 0.08)); // 짧은 소리(삑)도 시간이 앞뒤로 꼬이지 않게
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.04, dur));
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function pitch() {
    const root = shell('음높이 비교', `
      <div class="mg-center">
        <p class="mg-help">소리 두 개를 들려줘요. <b>어느 쪽이 더 높은지</b> 고르세요. 맞힐수록 차이가 작아져요. 목숨 <b>3개</b>. (소리 나요)</p>
        <div class="mg-tapstat"><span><b data-v="n">0</b>문제</span><span>차이 <b data-v="c">-</b>센트</span><span data-v="life">❤️❤️❤️</span></div>
        <div class="mg-pitch"><button data-pick="1" disabled><b>첫 번째</b>가 높다</button><button data-pick="2" disabled><b>두 번째</b>가 높다</button></div>
        <div class="row mg-opts"><button class="btn primary" data-mg="go">시작</button><button class="btn sm" data-mg="again" disabled>▶ 다시 듣기</button></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('pitch')}</p>
      </div>`);
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const out = root.querySelector('.mg-out'); const go = root.querySelector('[data-mg="go"]'); const again = root.querySelector('[data-mg="again"]');
    const picks = [...root.querySelectorAll('[data-pick]')];
    let n = 0; let life = 3; let cents = 100; let minCents = 0; let q = null;
    const lifeText = () => { v('life').textContent = '❤️'.repeat(life) + '🤍'.repeat(3 - life); };
    function play() { tone(0.1, q.f1); tone(0.75, q.f2); }
    function ask() {
      const base = 330 + Math.random() * 330;
      const hi = base * 2 ** (cents / 1200);
      const firstHigh = Math.random() < 0.5;
      q = { f1: firstHigh ? hi : base, f2: firstHigh ? base : hi, ans: firstHigh ? '1' : '2' };
      v('c').textContent = String(Math.round(cents));
      picks.forEach((b) => { b.disabled = false; b.classList.remove('ok', 'bad'); });
      again.disabled = false;
      play();
    }
    function pick(b) {
      if (!q) return;
      picks.forEach((x) => { x.disabled = true; });
      const ok = b.dataset.pick === q.ans;
      b.classList.add(ok ? 'ok' : 'bad');
      if (ok) { n++; minCents = Math.round(cents); cents = Math.max(1, cents * 0.75); out.textContent = '맞았어요!'; }
      else { life--; out.textContent = `아쉬워요. ${q.ans === '1' ? '첫 번째' : '두 번째'}가 높았어요`; }
      v('n').textContent = String(n); lifeText();
      q = null; again.disabled = true;
      if (life <= 0) {
        const isBest = saveBest('pitch', { score: n, cents: minCents });
        out.innerHTML = `<b>${n}문제</b> 맞혔어요 · 구별한 가장 작은 차이 <b>${minCents || '-'}센트</b> (반음 = 100센트)${isBest ? ' · <b>최고 기록!</b>' : ''}`;
        root.querySelector('.mg-best').textContent = bestText('pitch');
        go.textContent = '다시 하기'; go.hidden = false;
        return;
      }
      setTimeout(ask, 700);
    }
    picks.forEach((b) => b.addEventListener('click', () => pick(b)));
    go.addEventListener('click', () => { audio(); n = 0; life = 3; cents = 100; minCents = 0; out.textContent = ''; v('n').textContent = '0'; lifeText(); go.hidden = true; ask(); });
    again.addEventListener('click', () => { if (q) play(); });
    const kd = (ev) => { if (!q) return; if (ev.key === '1' || ev.key === 'ArrowLeft') pick(picks[0]); if (ev.key === '2' || ev.key === 'ArrowRight') pick(picks[1]); };
    document.addEventListener('keydown', kd);
    cur = { root, stop() { document.removeEventListener('keydown', kd); } };
  }

  /* =========================================================
   * 10. 글자 색 맞히기: 글자가 뜻하는 색이 아니라 '칠해진 색'을 고른다. 20문제 시간
   * ========================================================= */
  function color() {
    const N = 20; const PEN = 1000;
    const C = [['빨강', '#e5484d'], ['파랑', '#3b82f6'], ['초록', '#22a447'], ['노랑', '#e5b300']];
    const root = shell('글자 색 맞히기', `
      <div class="mg-center">
        <p class="mg-help">글자가 <b>무슨 색으로 칠해졌는지</b> 고르세요. 글자 뜻에 속지 마세요! ${N}문제, 틀리면 <b>+1초</b>. 키보드 <b>1 2 3 4</b>.</p>
        <div class="mg-tapstat"><span><b data-v="n">0</b>/${N}</span><span><b data-v="t">0.00</b>초</span></div>
        <div class="mg-word" data-v="word">시작을 누르세요</div>
        <div class="mg-colors">${C.map(([name, c], i) => `<button data-c="${i}" style="--c:${c}" disabled><i></i>${i + 1} ${name}</button>`).join('')}</div>
        <div class="row mg-opts"><button class="btn primary" data-mg="go">시작</button></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('color')}</p>
      </div>`);
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const word = v('word'); const out = root.querySelector('.mg-out'); const go = root.querySelector('[data-mg="go"]');
    const btns = [...root.querySelectorAll('[data-c]')];
    let n = 0; let ink = -1; let t0 = 0; let pen = 0; let wrong = 0; let raf = 0; let run = false;
    function nextQ() {
      const w = Math.floor(Math.random() * 4);
      let c = Math.floor(Math.random() * 4);
      if (c === w && Math.random() < 0.75) c = (c + 1 + Math.floor(Math.random() * 3)) % 4; // 대부분 뜻과 색이 다르게
      ink = c;
      word.textContent = C[w][0]; word.style.color = C[c][1];
      word.classList.remove('pop'); void word.offsetWidth; word.classList.add('pop');
    }
    function frame() { v('t').textContent = ((performance.now() - t0 + pen) / 1000).toFixed(2); raf = requestAnimationFrame(frame); }
    function answer(i) {
      if (!run) return;
      if (i !== ink) { pen += PEN; wrong++; pulse(btns[i], 'bad'); return; }
      n++; v('n').textContent = String(n);
      if (n < N) { nextQ(); return; }
      run = false; cancelAnimationFrame(raf);
      const ms = Math.round(performance.now() - t0 + pen);
      v('t').textContent = (ms / 1000).toFixed(2);
      btns.forEach((b) => { b.disabled = true; });
      word.textContent = '끝!'; word.style.color = '';
      const isBest = saveBest('color', { score: ms, wrong });
      out.innerHTML = `<b>${(ms / 1000).toFixed(2)}초</b>${wrong ? ` (틀림 ${wrong}번 +${wrong}초)` : ' · 하나도 안 틀렸어요'}${isBest ? ' · <b>최고 기록!</b>' : ''}`;
      root.querySelector('.mg-best').textContent = bestText('color');
      go.textContent = '다시 하기'; go.hidden = false;
    }
    btns.forEach((b, i) => b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); answer(i); }));
    go.addEventListener('click', () => {
      n = 0; pen = 0; wrong = 0; run = true; out.textContent = ''; v('n').textContent = '0'; go.hidden = true;
      btns.forEach((b) => { b.disabled = false; });
      t0 = performance.now(); nextQ(); raf = requestAnimationFrame(frame);
    });
    const kd = (ev) => { const i = ['1', '2', '3', '4'].indexOf(ev.key); if (i >= 0 && run) { ev.preventDefault(); answer(i); } };
    document.addEventListener('keydown', kd);
    cur = { root, stop() { cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); },
      pause() { if (run) { run = false; cancelAnimationFrame(raf); btns.forEach((b) => { b.disabled = true; }); word.textContent = '멈췄어요'; word.style.color = ''; go.textContent = '처음부터'; go.hidden = false; } } };
  }

  /* =========================================================
   * 11. 타이밍 멈추기: 왔다 갔다 하는 막대를 목표 칸 안에서 멈춘다. 맞히면 칸이 좁아지고 빨라진다. 목숨 3개
   * ========================================================= */
  function stop() {
    const root = shell('타이밍 멈추기', `
      <div class="mg-center">
        <p class="mg-help">막대가 좌우로 왔다 갔다 해요. <b>색칠된 칸 안</b>에 있을 때 판을 누르거나 <b>Space</b>. 맞히면 칸이 좁아지고 빨라져요. 목숨 <b>3개</b>.</p>
        <div class="mg-tapstat"><span><b data-v="n">0</b>단계</span><span data-v="life">❤️❤️❤️</span></div>
        <div class="mg-stop"><i class="mg-stop-zone"></i><i class="mg-stop-bar"></i><b class="mg-hold-text">눌러서 시작</b></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('stop')}</p>
      </div>`);
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const box = root.querySelector('.mg-stop'); const zone = root.querySelector('.mg-stop-zone'); const bar = root.querySelector('.mg-stop-bar');
    const text = root.querySelector('.mg-hold-text'); const out = root.querySelector('.mg-out');
    let st = 'idle'; let raf = 0; let last = 0; let x = 0; let dir = 1; let spd = 0.55; let w = 0.2; let zx = 0.5; let n = 0; let life = 3; let wait = 0;
    const lifeText = () => { v('life').textContent = '❤️'.repeat(life) + '🤍'.repeat(3 - life); };
    function place() {
      zx = w / 2 + 0.03 + Math.random() * (0.94 - w);
      zone.style.left = `${(zx - w / 2) * 100}%`; zone.style.width = `${w * 100}%`;
      zone.classList.remove('ok', 'bad');
    }
    function frame() {
      const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (st === 'run') {
        x += dir * spd * dt;
        if (x > 1) { x = 2 - x; dir = -1; } else if (x < 0) { x = -x; dir = 1; }
        bar.style.left = `${x * 100}%`;
      }
      raf = requestAnimationFrame(frame);
    }
    function start() {
      st = 'run'; n = 0; life = 3; spd = 0.55; w = 0.2; x = 0; dir = 1; out.textContent = ''; text.hidden = true;
      v('n').textContent = '0'; lifeText(); place();
      cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
    }
    function press() {
      if (st === 'idle' || st === 'done') { start(); return; }
      if (st !== 'run') return;
      const d = Math.abs(x - zx); const ok = d <= w / 2;
      st = 'hold'; zone.classList.add(ok ? 'ok' : 'bad');
      if (ok) {
        n++; v('n').textContent = String(n);
        out.textContent = d <= w * 0.1 ? '한가운데! PERFECT' : '좋아요';
        w = Math.max(0.03, w * 0.86); spd = Math.min(2.6, spd * 1.09);
      } else { life--; lifeText(); out.textContent = '빗나갔어요'; }
      if (life <= 0) {
        st = 'done'; cancelAnimationFrame(raf);
        const isBest = saveBest('stop', { score: n });
        out.innerHTML = `<b>${n}단계</b>까지 갔어요 · ${n >= 15 ? '타이밍 장인 ⏱️' : n >= 8 ? '좋아요' : '조금만 더'}${isBest ? ' · <b>최고 기록!</b>' : ''}`;
        root.querySelector('.mg-best').textContent = bestText('stop');
        text.textContent = '눌러서 다시'; text.hidden = false;
        return;
      }
      wait = setTimeout(() => { if (st === 'hold') { place(); st = 'run'; } }, 450);
    }
    box.addEventListener('pointerdown', (ev) => { ev.preventDefault(); press(); });
    const kd = (ev) => { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); if (!ev.repeat) press(); } };
    document.addEventListener('keydown', kd);
    cur = { root, stop() { cancelAnimationFrame(raf); clearTimeout(wait); document.removeEventListener('keydown', kd); },
      pause() { if (st === 'run' || st === 'hold') { cancelAnimationFrame(raf); clearTimeout(wait); st = 'idle'; text.textContent = '멈췄어요 · 눌러서 처음부터'; text.hidden = false; } } };
  }

  /* =========================================================
   * 힐링: 점수 경쟁 없이 오락실에서 하던 걸 그냥 해 보는 것
   *   name — 닉네임 정하기: 랭킹 등록 화면처럼 글자를 돌려 내 오락실 닉네임을 정한다 (score 에 정한 시각을 넣어 동기화 때 최신이 남게)
   *   card — 카드 태그: 리더기에 카드를 대면 '삑' 하고 환영 화면. score 는 누적 태그 횟수
   * ========================================================= */
  const arcadeName = () => { const r = best('name'); return r && r.nick ? r.nick : ''; };
  /** 연출: 종이 가루 (el 안에서 터진다) */
  function confetti(el, n = 28) {
    const box = document.createElement('div');
    box.className = 'mg-confetti';
    const cols = [css('--accent') || '#f5c400', '#3b82f6', '#e5484d', '#22a447', '#ffffff'];
    box.innerHTML = Array.from({ length: n }, () => `<i style="--x:${(Math.random() * 2 - 1) * 160}px;--y:${-60 - Math.random() * 140}px;--r:${Math.random() * 720 - 360}deg;--d:${0.7 + Math.random() * 0.6}s;background:${cols[Math.floor(Math.random() * cols.length)]}"></i>`).join('');
    el.append(box);
    setTimeout(() => box.remove(), 1600);
  }
  /** 연출: 짧은 팡파레 */
  const fanfare = (notes = [784, 988, 1175, 1568]) => notes.forEach((f, i) => tone(i * 0.09, f, i === notes.length - 1 ? 0.4 : 0.12));
  function name() {
    const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-* ';
    const MAX = 8;
    const root = shell('닉네임 정하기', `
      <div class="mg-center">
        <p class="mg-help">오락실 랭킹 등록 화면처럼 내 닉네임을 정해요. 시간 제한 없어요.<br><b>▲ ▼</b> 글자 돌리기 · <b>◀ ▶</b> 칸 옮기기 · <b>확인</b> 저장 (키보드 ↑ ↓ ← → / 글자 바로 쳐도 돼요 / Enter)</p>
        <div class="mg-name-goal" data-v="goal">ENTER YOUR NAME</div>
        <div class="mg-name-stage"><div class="mg-name" data-v="slots"></div></div>
        <div class="mg-name-pad"><button data-k="left">◀</button><button data-k="up">▲</button><button data-k="down">▼</button><button data-k="right">▶</button><button data-k="ok">확인</button></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('name')}</p>
      </div>`);
    const slotsEl = root.querySelector('[data-v="slots"]'); const out = root.querySelector('.mg-out');
    const now = (arcadeName() || 'AAA').padEnd(MAX, ' ').slice(0, MAX);
    const chars = [...now].map((c) => Math.max(0, ABC.indexOf(c)));
    let pos = 0; let roll = ''; let busy = false;
    const L = ABC.length;
    const goalEl = root.querySelector('[data-v="goal"]'); const stage = root.querySelector('.mg-name-stage');
    const show = (i) => (ABC[i] === ' ' ? '·' : ABC[i]);
    function draw() {
      slotsEl.innerHTML = chars.map((c, i) => (i === pos
        ? `<span class="cur ${roll}"><i>${show((c + L - 1) % L)}</i><b>${show(c)}</b><i>${show((c + 1) % L)}</i></span>`
        : `<span class="${ABC[c] === ' ' ? '' : 'done'}">${show(c)}</span>`)).join('');
    }
    function key(k) {
      if (busy) return;
      roll = '';
      if (k === 'up') { chars[pos] = (chars[pos] + L - 1) % L; click(0, 'low'); roll = 'roll-down'; }
      else if (k === 'down') { chars[pos] = (chars[pos] + 1) % L; click(0, 'low'); roll = 'roll-up'; }
      else if (k === 'left') { pos = (pos + MAX - 1) % MAX; click(0, 'mid'); }
      else if (k === 'right') { pos = (pos + 1) % MAX; click(0, 'mid'); }
      else if (k === 'ok') {
        const nick = chars.map((c) => ABC[c]).join('').trim().replace(/\s+/g, ' ');
        if (!nick) { out.textContent = '한 글자는 넣어 주세요'; return; }
        Store.data.minigames = { ...(Store.data.minigames || {}), name: { score: Date.now(), nick, at: Date.now() } };
        Store.save();
        // 연출: 칸이 하나씩 반짝 → ENTRY COMPLETE → 종이 가루 + 팡파레 → 이름 크게
        busy = true;
        slotsEl.innerHTML = [...nick].map((c, i) => `<span class="done pop" style="animation-delay:${i * 70}ms">${c === ' ' ? '·' : esc(c)}</span>`).join('');
        [...nick].forEach((_, i) => click(i * 0.07, 'high'));
        setTimeout(() => {
          goalEl.textContent = 'ENTRY COMPLETE!'; goalEl.classList.add('flash');
          stage.classList.add('done');
          fanfare(); confetti(stage, 36);
          out.innerHTML = `<b>${esc(nick)}</b> 으로 등록했어요 ✨ 카드 태그 하면 이 이름으로 맞아 줘요`;
          root.querySelector('.mg-best').textContent = bestText('name');
        }, nick.length * 70 + 150);
        setTimeout(() => { busy = false; goalEl.textContent = 'ENTER YOUR NAME'; goalEl.classList.remove('flash'); stage.classList.remove('done'); draw(); }, nick.length * 70 + 2600);
        return;
      }
      draw();
    }
    root.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); audio(); key(b.dataset.k); }));
    const kd = (ev) => {
      const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok' }[ev.key];
      if (m) { ev.preventDefault(); key(m); return; }
      const c = ev.key.length === 1 ? ev.key.toUpperCase() : '';
      if (busy) return;
      if (c && ABC.includes(c) && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); chars[pos] = ABC.indexOf(c); if (pos < MAX - 1) pos++; click(0, 'low'); roll = ''; draw(); }
      else if (ev.key === 'Backspace') { ev.preventDefault(); chars[pos] = L - 1; if (pos > 0) pos--; draw(); }
    };
    document.addEventListener('keydown', kd);
    draw();
    cur = { root, stop() { document.removeEventListener('keydown', kd); } };
  }

  /* 리듬게임 엔트리 방식 2가지. 엔트리할 때마다 랜덤으로 바뀐다 (리더기 모양 · 카드/폰 · 화면 흐름 · 소리)
   *   ea   — e-amusement 같은 방식: 카드 터치 → 접속 → 비밀번호 4자리 → 로그인
   *   aime — Aime 같은 방식: 카드 터치 → 데이터 불러오기 → 로그인 (비밀번호 없음, 칭호가 나옴)
   */
  const ENTRY_STYLES = {
    ea: { label: 'e-amusement', mark: 'ここにタッチ', idleKo: '카드를 터치해 주세요', idle: 'PLEASE TOUCH YOUR CARD', head: 'ENTRY', detect: 'CARD DETECTED', conn: 'CONNECTING TO SERVER', pin: true, reading: 'CARD READING...', done: 'LOGIN COMPLETE', beep: [[1760, 0.1]] },
    aime: { label: 'Aime', mark: 'Aime', idleKo: '카드를 리더에 대 주세요', idle: 'カードをタッチしてください', head: 'AIME', detect: '카드를 읽는 중', conn: '플레이어 데이터를 불러오는 중', pin: false, reading: 'カード読み取り中…', done: '로그인 완료', beep: [[1319, 0.07], [1760, 0.1]] },
    bn: { label: '반다이남코', mark: 'BANAPASSPORT', idleKo: '카드를 리더에 터치해 주세요', idle: 'タッチしてね', head: 'BANAPASSPORT', detect: '카드를 읽는 중', conn: '서버와 통신 중', pin: false, reading: 'よみとりちゅう…', done: 'ログイン完了', beep: [[1047, 0.06], [1568, 0.06], [2093, 0.1]] },
    am: { label: 'AM.PASS (펌프)', mark: 'AM.PASS', idleKo: '카드를 리더기에 대 주세요', idle: 'PLEASE TOUCH YOUR AM.PASS', head: 'AM.PASS', detect: 'READING CARD...', conn: '프로필 불러오는 중', pin: false, reading: 'READING...', done: 'WELCOME!', beep: [[1175, 0.08], [1760, 0.12]] },
  };
  let lastStyle = '';
  /** 칭호: 게임(엔트리 방식)마다 분위기가 다르고, 엔트리 횟수가 늘수록 올라가요 (1~4 · 5~14 · 15~29 · 30~59 · 60번~) */
  const TITLE_SETS = {
    ea: ['BEMANI 입문자', '스크래치 연습생', '풀콤 수집가', '노트의 지배자', '오락실의 전설'],
    aime: ['센터 어택 새내기', '레이팅 올리는 중', 'ALL PERFECT 수집가', '보면 확인 마스터', '오락실의 전설'],
    bn: ['북채 잡은 초보', '콩! 딱! 연습생', '풀콤보 달인', '오니 정복자', '오락실의 전설'],
    am: ['발판 위 초보 댄서', '불꽃 스텝 연습생', 'S랭크 사냥꾼', '피닉스 도전자', '오락실의 전설'],
  };
  /** 내 기록으로 얻는 칭호 (없으면 null → 엔트리 횟수 칭호). 게임 기록이 가장 많은 게임이 이 엔트리 방식의 게임이면 그 게임 칭호 */
  function recordTitle(k) {
    const D = Store.data || {};
    const sv = ((D.sdvx || {}).attempts || []).length + ((D.sdvx || {}).songs || []).length;
    const mm = ((D.maimai || {}).songs || []).length;
    const dj = ['ladder', 'missions', 'songs'].reduce((a, x) => a + (((D.djmax || {})[x] || []).length), 0);
    const custom = (D.customRecords || []).length; const fails = (D.fails || []).length; const memos = (D.memos || []).length;
    const total = sv + mm + dj + custom;
    // 엔트리 방식마다 그 회사 게임들 중 내가 가장 최근에 플레이한 게임으로 칭호: 아이메는 마이마이 / 츄니즘 …
    const STYLE_GAMES = { aime: [['maimai', '마이마이'], ['chunithm', '츄니즘']], ea: [['sdvx', '사볼'], ['jubeat', '유비트'], ['gitadora', '기타프릭스'], ['gitadora_dm', '드럼매니아'], ['ddr', 'DDR']], am: [['pump', '펌프']] }[k] || [];
    const dateOf = (x) => String(x.date || x.updated || x.created || '').slice(0, 10);
    const rows = (id) => {
      if (id === 'maimai') return (D.maimai || {}).songs || [];
      if (id === 'sdvx') return [...((D.sdvx || {}).attempts || []), ...((D.sdvx || {}).songs || [])];
      return [...(D.customRecords || []), ...(D.fails || []), ...(D.memos || [])].filter((x) => x.game === id);
    };
    let pick = null;
    STYLE_GAMES.forEach(([id, name]) => {
      const r = rows(id); if (!r.length) return;
      const last = r.reduce((m, x) => (dateOf(x) > m ? dateOf(x) : m), '');
      if (!pick || last > pick.last || (last === pick.last && r.length > pick.n)) pick = { name, n: r.length, last };
    });
    if (pick) return { t: `${pick.name} ${pick.n >= 100 ? '마스터' : pick.n >= 30 ? '단골' : pick.n >= 5 ? '연습생' : '입문자'}`, why: `가장 최근에 한 게임 · ${pick.name} 기록 ${pick.n}개` };
    if (fails >= 30) return { t: '불굴의 도전자', why: `실패 기록 ${fails}개` };
    if (memos >= 30) return { t: '연습 메모 박사', why: `연습 메모 ${memos}개` };
    if (total >= 100) return { t: '기록 장인', why: `기록 ${total}개` };
    if (fails >= 10) return { t: '실패에서 배우는 사람', why: `실패 기록 ${fails}개` };
    if (memos >= 10) return { t: '꼼꼼한 연습러', why: `연습 메모 ${memos}개` };
    if (total >= 20) return { t: '기록 모으는 중', why: `기록 ${total}개` };
    return null;
  }
  const titleFor = (k, n) => { const t = TITLE_SETS[k] || TITLE_SETS.ea; return t[n >= 60 ? 4 : n >= 30 ? 3 : n >= 15 ? 2 : n >= 5 ? 1 : 0]; };
  function card() {
    const HELLO = ['오늘도 즐겜하세요', '좋은 판 되세요', '손 풀고 가요', '물 한 잔 하고 해요', '오늘의 운세: 대박', '오늘은 풀콤 각'];
    const root = shell('카드 태그', `
      <div class="mg-center">
        <p class="mg-help">진짜 리듬게임 <b>엔트리</b>처럼: 리더기에 <b>터치</b>하면 접속하고 로그인해요. 방식은 <b>e-amusement · Aime · 반다이남코 · AM.PASS</b> 중에 골라요 (랜덤이면 할 때마다 바뀌어요). 리더기를 <b>꾹 눌러</b>(또는 <b>Space</b> 누른 채로) 카드를 잠깐 대고 있어야 읽혀요. 너무 빨리 떼면 읽기 실패! (소리 나요)</p>
        <div class="mg-sel" data-v="sel">${[['random', '랜덤'], ['ea', 'e-amusement'], ['aime', 'Aime'], ['bn', '반다이남코'], ['am', 'AM.PASS(펌프)']].map(([k, t]) => `<button data-sel="${k}">${t}</button>`).join('')}</div>
        <div class="mg-card-reader" data-state="idle" data-rd="ea"><i class="mg-card-lamp"></i><i class="mg-rd-mark"></i><i class="mg-card-scan"></i><i class="mg-card-ring"></i><i class="mg-card-card"><i class="mg-card-logo"></i><i class="mg-card-no"></i><i class="mg-card-holo"></i></i><i class="mg-rd-waves"></i><b class="mg-hold-text">카드를 터치해 주세요</b></div>
        <div class="mg-card-screen" data-v="screen"></div>
        <div class="mg-pin" data-v="pin" hidden>${[1, 2, 3, 4, 5, 6, 7, 8, 9, '←', 0, 'OK'].map((k) => `<button data-k="${k}">${k}</button>`).join('')}</div>
        <p class="mg-best small muted">${bestText('card')}</p>
      </div>`);
    const rd = root.querySelector('.mg-card-reader'); const text = root.querySelector('.mg-hold-text'); const mark = root.querySelector('.mg-rd-mark');
    const scr = root.querySelector('[data-v="screen"]'); const padEl = root.querySelector('[data-v="pin"]');
    let st = 'idle'; let pin = ''; let styleKey = ''; let cfg = ENTRY_STYLES.ea; const timers = [];
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
    const rnd4 = () => String(Math.floor(Math.random() * 4));
    const screen = (html) => { scr.innerHTML = html; scr.classList.remove('on'); void scr.offsetWidth; scr.classList.add('on'); };
    const rec = () => best('card') || {};
    const digits = () => { let d = String(rec().cid || '').replace(/\D/g, ''); if (d.length < 12) d = Array.from({ length: 16 }, () => Math.floor(Math.random() * 10)).join(''); return d; };
    const masked = (d) => (styleKey === 'ea' ? `E004 ${d.slice(0, 4)} •••• ••••` : `${d.slice(0, 4)} ${d.slice(4, 8)} •••• •••• ••••`);
    const credit = '<span class="credit">CREDIT 1</span>';
    /** 이번 엔트리 방식을 랜덤으로 */
    let sel = 'random'; try { sel = localStorage.getItem('beatlog.cardStyle') || 'random'; } catch (e) { /* 무시 */ }
    const paintSel = () => root.querySelectorAll('[data-sel]').forEach((b) => b.classList.toggle('on', b.dataset.sel === sel));
    function pickStyle() {
      const keys = Object.keys(ENTRY_STYLES);
      // 직전과 다른 방식을 우선 (한쪽만 계속 나오는 것처럼 보이지 않게). 게임을 닫았다 열어도 이어져요
      const pool = keys.filter((k) => k !== lastStyle);
      styleKey = ENTRY_STYLES[sel] ? sel : pool[Math.floor(Math.random() * pool.length)]; cfg = ENTRY_STYLES[styleKey]; lastStyle = styleKey;
      rd.dataset.rd = styleKey; mark.textContent = cfg.mark; text.textContent = cfg.idleKo;
      const d = digits(); rd.querySelector('.mg-card-no').textContent = styleKey === 'ea' ? `E004 ${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8, 12)}`.toUpperCase() : `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8, 12)} ${d.slice(12, 16)}`;
    }
    function reset() {
      st = 'idle'; pin = ''; padEl.hidden = true; rd.dataset.state = 'idle'; pickStyle(); text.hidden = false;
      screen(`<small>${cfg.head}</small><span class="blink">${cfg.idle}</span>${credit}`);
    }

    const HOLD_MS = 320;
    let holdT = null; let holdAt = 0;
    /** 카드를 대기 시작: 잠깐 대고 있어야 읽혀요 */
    function press() {
      if (st !== 'idle') return;
      audio(); holdAt = performance.now();
      rd.dataset.mo = rnd4(); rd.dataset.state = 'near'; text.textContent = cfg.reading;
      holdT = setTimeout(() => { holdT = null; touch(); }, HOLD_MS);
    }
    function release() {
      if (holdT == null) return;
      clearTimeout(holdT); holdT = null;
      if (st !== 'idle') return;
      tone(0, 233, 0.18); // 읽기 실패 (너무 빨리 뗐어요)
      rd.dataset.state = 'fail'; text.textContent = '읽지 못했어요. 카드를 조금 더 대고 계세요';
      later(() => { if (st === 'idle') { rd.dataset.state = 'idle'; text.textContent = cfg.idleKo; } }, 900);
    }
    function touch() {
      if (st !== 'idle') return;
      st = 'read'; timers.forEach(clearTimeout);
      scr.dataset.mo = rnd4();
      text.hidden = true; rd.dataset.state = 'read';
      cfg.beep.forEach(([f, d], i) => tone(i * 0.1, f, d)); // 삑 (방식마다 소리가 달라요)
      later(() => { rd.dataset.state = 'beep'; }, 120);
      screen(`<small>${cfg.head}</small><span>${cfg.detect}</span><b class="mono">${masked(digits())}</b>${credit}`);
      later(connect, 900);
    }
    const steps = (items, k) => `<div class="mg-steps">${items.map((t, i) => `<span class="${i < k ? 'ok' : i === k ? 'now' : ''}">${i < k ? '✓' : i === k ? '▸' : '·'} ${t}</span>`).join('')}</div>`;
    function connect() {
      st = 'conn'; rd.dataset.state = 'read';
      const first = !rec().score;
      const items = first ? ['카드 인식', cfg.conn, '새 카드 등록'] : ['카드 인식', cfg.conn, '플레이 데이터 불러오기'];
      let k = 1;
      screen(`<small>${cfg.head}</small>${steps(items, k)}<div class="mg-bar"><i></i></div>${credit}`);
      later(() => { scr.querySelector('.mg-bar i').style.width = '100%'; }, 30);
      later(() => { k = 2; const el = scr.querySelector('.mg-steps'); if (el) el.outerHTML = steps(items, k); tone(0, 1175, 0.06); }, 800 + Math.random() * 300);
      later(cfg.pin ? () => askPin(first) : done, 1700 + Math.random() * 500);
    }
    const pinText = () => '●'.repeat(pin.length) + '○'.repeat(4 - pin.length);
    function askPin(first) {
      st = 'pin'; pin = ''; rd.dataset.state = 'idle'; tone(0, 1318, 0.1);
      screen(`<small>PASSWORD</small><span>${first ? '처음이네요! 쓸 비밀번호 4자리를 정해 주세요' : '비밀번호 4자리를 넣어 주세요'}</span><b class="mono pin" data-v="dots">${pinText()}</b><span class="muted small">(아무 숫자나 돼요. 저장하지 않아요)</span>`);
      padEl.hidden = false;
    }
    function pinKey(k) {
      if (st !== 'pin') return;
      if (k === '←') pin = pin.slice(0, -1);
      else if (k === 'OK') { if (pin.length === 4) return done(); tone(0, 180, 0.15); return; }
      else if (pin.length < 4) pin += k;
      click(0, 'low');
      scr.querySelector('[data-v="dots"]').textContent = pinText();
      if (pin.length === 4) later(done, 350);
    }
    function done() {
      if (st !== 'pin' && st !== 'conn') return;
      st = 'ok'; padEl.hidden = true; rd.dataset.state = 'beep';
      const r = rec(); const n = (r.score || 0) + 1; const d = digits(); const prev = r.at;
      Store.data.minigames = { ...(Store.data.minigames || {}), card: { score: n, at: Date.now(), cid: d } };
      Store.save();
      const nick = arcadeName(); const name = nick || 'GUEST';
      const milestone = n === 1 || n % 10 === 0;
      const last = prev ? new Date(prev) : null;
      const lastText = last ? `지난 엔트리 ${last.getMonth() + 1}/${last.getDate()} ${String(last.getHours()).padStart(2, '0')}:${String(last.getMinutes()).padStart(2, '0')}` : '첫 엔트리예요';
      tone(0, 1046, 0.12); tone(0.12, 1568, 0.25);
      const rt = recordTitle(styleKey); const ttl = rt ? rt.t : titleFor(styleKey, n);
      const extra = styleKey === 'bn' ? `<span class="hello">Lv.${Math.min(99, n)} · 「${ttl}」</span>` : styleKey === 'am' ? `<span class="hello">LEVEL ${Math.min(99, n)} · 「${ttl}」</span>` : `<span class="hello">「${ttl}」</span>`;
      const why = rt ? `<span class="hello">칭호 조건 · ${rt.why}</span>` : '';
      screen(`<small>${cfg.done}</small><b data-v="nick"></b>${extra}${why}<span class="hello">${masked(d)}</span><span class="hello">${n}번째 엔트리 · ${lastText}</span><span class="hello slot"></span>${styleKey === 'ea' ? '<span class="hello">STANDARD PLAY · 1 CREDIT</span>' : ''}${nick ? '' : '<span class="muted small hello">닉네임 정하기에서 이름을 정하면 불러 줘요</span>'}`);
      const nEl = scr.querySelector('[data-v="nick"]');
      [...name].forEach((ch, i) => later(() => { nEl.textContent += ch; click(0, 'high'); }, 220 + i * 70));
      later(() => {
        const hs = [...scr.querySelectorAll('.hello')]; const slot = scr.querySelector('.slot');
        slot.textContent = milestone ? `🎉 ${n}번째 엔트리! ${n === 1 ? '첫 방문 환영해요' : '단골 손님이시네요'}` : HELLO[Math.floor(Math.random() * HELLO.length)];
        hs.forEach((x) => x.classList.add('in'));
        if (milestone) { fanfare(); confetti(scr, 40); }
      }, 300 + name.length * 70);
      root.querySelector('.mg-best').textContent = bestText('card');
      later(reset, 3600 + name.length * 70);
    }
    root.querySelector('[data-v="sel"]').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-sel]'); if (!b) return;
      sel = b.dataset.sel; try { localStorage.setItem('beatlog.cardStyle', sel); } catch (e) { /* 무시 */ }
      paintSel(); if (st === 'idle') { if (holdT != null) { clearTimeout(holdT); holdT = null; } reset(); }
    });
    rd.addEventListener('pointerdown', (ev) => { ev.preventDefault(); press(); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((e) => rd.addEventListener(e, release));
    padEl.addEventListener('pointerdown', (ev) => { const b = ev.target.closest('[data-k]'); if (!b) return; ev.preventDefault(); pinKey(b.dataset.k); });
    const kd = (ev) => {
      if (st === 'pin') {
        if (/^\d$/.test(ev.key)) { ev.preventDefault(); pinKey(ev.key); } else if (ev.key === 'Backspace') { ev.preventDefault(); pinKey('←'); } else if (ev.key === 'Enter') { ev.preventDefault(); pinKey('OK'); }
        return;
      }
      if (ev.key === ' ' && !ev.repeat) { ev.preventDefault(); press(); }
    };
    const ku = (ev) => { if (ev.key === ' ') release(); };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    paintSel(); reset();
    cur = { root, stop() { timers.forEach(clearTimeout); clearTimeout(holdT); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); } };
  }

  /* =========================================================
   * 14. 패턴 기억하기: 4색 판이 소리와 함께 차례로 빛난다. 같은 순서로 누른다. 한 번 틀리면 끝, 갈수록 길어진다
   * ========================================================= */
  function simon() {
    const FREQ = [392, 494, 587, 784];
    const NAMES = ['빨강', '파랑', '노랑', '초록'];
    const root = shell('패턴 기억하기', `
      <div class="mg-center">
        <p class="mg-help">판이 <b>소리와 함께 차례로</b> 빛나요. 끝나면 <b>같은 순서</b>로 누르세요. 한 번 틀리면 끝, 갈수록 길어져요. (소리 나요)<br>키보드 <b>1 2 3 4</b></p>
        <div class="mg-tapstat"><span><b data-v="n">0</b>단계</span><span data-v="state">시작을 누르세요</span></div>
        <div class="mg-simon">${NAMES.map((n, i) => `<button data-p="${i}" class="sp${i}" disabled aria-label="${n}"><b>${i + 1}</b></button>`).join('')}</div>
        <div class="row mg-opts"><button class="btn primary" data-mg="go">시작</button></div>
        <p class="mg-out"></p>
        <p class="mg-best small muted">${bestText('simon')}</p>
      </div>`);
    const v = (k) => root.querySelector(`[data-v="${k}"]`);
    const pads = [...root.querySelectorAll('[data-p]')];
    const out = root.querySelector('.mg-out'); const go = root.querySelector('[data-mg="go"]');
    let seq = []; let at = 0; let mode = 'idle'; let timers = [];
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); };
    const light = (i, ms = 320) => { pads[i].classList.add('lit'); tone(0, FREQ[i], ms / 1000); later(() => pads[i].classList.remove('lit'), ms); };
    function play() {
      mode = 'show'; pads.forEach((b) => { b.disabled = true; }); v('state').textContent = '잘 보세요…';
      const gap = Math.max(260, 560 - seq.length * 18);
      seq.forEach((p, k) => later(() => light(p, gap * 0.7), 600 + k * gap));
      later(() => { mode = 'in'; at = 0; pads.forEach((b) => { b.disabled = false; }); v('state').textContent = '당신 차례!'; }, 600 + seq.length * gap + 100);
    }
    function nextRound() { seq.push(Math.floor(Math.random() * 4)); v('n').textContent = String(seq.length - 1); play(); }
    function press(i) {
      if (mode !== 'in') return;
      light(i, 220);
      if (i !== seq[at]) {
        mode = 'done'; pads.forEach((b) => { b.disabled = true; });
        const score = seq.length - 1;
        tone(0.05, 150, 0.4);
        pads[seq[at]].classList.add('want');
        later(() => pads[seq[at]].classList.remove('want'), 900);
        const isBest = saveBest('simon', { score });
        v('state').textContent = '틀렸어요';
        out.innerHTML = `<b>${score}단계</b>까지 기억했어요 · ${score >= 12 ? '기억력 장인 🧠' : score >= 7 ? '좋아요' : '다시 도전!'}${isBest ? ' · <b>최고 기록!</b>' : ''}`;
        root.querySelector('.mg-best').textContent = bestText('simon');
        go.textContent = '다시 하기'; go.hidden = false;
        return;
      }
      at++;
      if (at === seq.length) { mode = 'wait'; v('n').textContent = String(seq.length); v('state').textContent = '정답!'; later(nextRound, 700); }
    }
    pads.forEach((b, i) => b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); press(i); }));
    go.addEventListener('click', () => { audio(); seq = []; out.textContent = ''; go.hidden = true; v('n').textContent = '0'; nextRound(); });
    const kd = (ev) => { const i = ['1', '2', '3', '4'].indexOf(ev.key); if (i >= 0) { ev.preventDefault(); press(i); } };
    document.addEventListener('keydown', kd);
    cur = { root, stop() { timers.forEach(clearTimeout); document.removeEventListener('keydown', kd); },
      pause() { if (mode !== 'idle' && mode !== 'done') { timers.forEach(clearTimeout); timers = []; mode = 'done'; pads.forEach((b) => { b.disabled = true; b.classList.remove('lit'); }); v('state').textContent = '멈췄어요'; go.textContent = '처음부터'; go.hidden = false; } } };
  }

  const GAMES = { simon, react, tap, copy, trill, hold, speed, circle, knob, pitch, color, stop, name, card };
  return {
    open(id) { if (GAMES[id]) GAMES[id](); }, close, best: bestText,
    cursors: () => Object.entries(CURSORS).map(([id, c]) => ({ id, name: c.name, css: c.css })),
    getCursor: curPref,
    setCursor(k) { if (CURSORS[k]) { try { localStorage.setItem('beatlog.mgCursor', k); } catch (e) { /* 무시 */ } } },
  };
})();
