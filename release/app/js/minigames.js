/* BEATLOG 미니게임 (설정 > 미니게임)
 *
 *   react — 반응 속도: 화면이 초록으로 바뀌는 순간 누른다. 5번 재서 평균(ms). 너무 일찍 누르면 그 판은 다시.
 *   tap   — 마우스 연타: 10초 동안 몇 번 누르나. 초당 횟수(CPS)도 보여 준다.
 *   리듬게임 4종: copy(리듬 따라 치기) · trill(트릴 연타) · hold(롱노트 떼기) · speed(하이스피드 맞추기)
 *
 * 최고 기록은 이 기기에만 남는다(localStorage 'beatlog.mg.<게임>'). 반응 속도는 낮을수록, 연타는 많을수록 좋다.
 */
const MiniGames = (() => {
  const KEY = (id) => `beatlog.mg.${id}`;
  const LOWER_IS_BETTER = { react: true, tap: false };
  const best = (id) => { try { return JSON.parse(localStorage.getItem(KEY(id))) || null; } catch (e) { return null; } };
  /** 최고 기록이면 저장하고 true */
  const saveBest = (id, rec) => {
    if (!LOWER_IS_BETTER[id] && !(rec.score > 0)) return false; // 0점은 기록하지 않는다
    const b = best(id);
    if (b && (LOWER_IS_BETTER[id] ? b.score <= rec.score : b.score >= rec.score)) return false;
    localStorage.setItem(KEY(id), JSON.stringify({ ...rec, at: Date.now() }));
    return true;
  };
  const bestText = (id) => {
    const b = best(id);
    if (!b) return '아직 기록 없음';
    if (id === 'trill') return `최고 ${b.score}타 · ${b.maxCombo}콤보`;
    if (['copy', 'hold', 'speed'].includes(id)) return `최고 ${b.score}점`;
    return id === 'react' ? `최고 ${b.score}ms` : `최고 ${b.score}번 · ${b.cps} CPS`;
  };

  /* ---------- 화면 틀 ---------- */
  let cur = null; // { root, stop() }
  function shell(title, body) {
    close();
    const root = document.createElement('div');
    root.className = 'mg';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', title);
    root.innerHTML = `<div class="mg-head"><b>${title}</b><button class="btn sm ghost" data-mg="close">✕ 닫기</button></div><div class="mg-body">${body}</div>`;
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

  const GAMES = { react, tap, copy, trill, hold, speed };
  return { open(id) { if (GAMES[id]) GAMES[id](); }, close, best: bestText };
})();
