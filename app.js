/* Family Fitness Challenge — all data lives in localStorage on this device. */
(() => {
  'use strict';

  const KEY = 'familyFitness.v1';
  const COLORS = ['#1f6feb', '#1a9f5b', '#d64545', '#8e44ad', '#e9a23b', '#0fa3b1', '#e4578d', '#5a6b84'];
  const EMOJIS = ['💪', '🧒', '👧', '🧑', '👩', '👨', '🦸', '🏃', '🐯', '🦄', '⚡', '🔥'];

  // ---------- helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const uid = () => Math.random().toString(36).slice(2, 9);
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const todayIso = () => iso(new Date());
  const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtSecs = s => {
    s = Math.round(s);
    if (s < 60) return `${s}s`;
    return `${Math.floor(s / 60)}:${pad(s % 60)}`;
  };
  const fmtVal = (v, unit) => unit === 'seconds' ? fmtSecs(v) : String(v);
  const unitWord = (unit, n) => unit === 'seconds' ? 'time' : (n === 1 ? 'rep' : 'reps');

  // ---------- state ----------
  function defaults() {
    const y = new Date().getFullYear();
    return {
      version: 1,
      startDate: `${y}-01-01`,
      activeUser: 'dad',
      users: [
        { id: 'dad', name: 'Dad', emoji: '💪', color: COLORS[0], exercises: [
          { id: uid(), name: 'Push-ups', unit: 'reps', goalType: 'day', goalValue: 1 }
        ] },
        { id: 'son', name: 'Son', emoji: '🧒', color: COLORS[1], exercises: [
          { id: uid(), name: 'Push-ups', unit: 'reps', goalType: 'day', goalValue: 1 }
        ] },
        { id: 'daughter', name: 'Daughter', emoji: '👧', color: COLORS[6], exercises: [
          { id: uid(), name: 'Plank', unit: 'seconds', goalType: 'day', goalValue: 1 }
        ] }
      ],
      // logs[userId][date][exerciseId] = [set, set, ...]  (reps, or seconds for timed)
      logs: {}
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { console.warn('load failed', e); }
    return defaults();
  }
  let state = load();
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  let view = 'today';
  let date = todayIso();
  let lastToday = date;
  let calMonth = date.slice(0, 7);

  const user = () => state.users.find(u => u.id === state.activeUser) || state.users[0];
  const dayNumber = d => daysBetween(state.startDate, d) + 1;
  const goalFor = (ex, d) => {
    if (ex.goalType === 'day') return Math.max(0, dayNumber(d)) * (Number(ex.goalValue) || 1);
    if (ex.goalType === 'fixed') return Number(ex.goalValue) || 0;
    return 0;
  };
  const setsFor = (uidv, d, exId) => (((state.logs[uidv] || {})[d] || {})[exId]) || [];
  const totalFor = (uidv, d, exId) => setsFor(uidv, d, exId).reduce((a, b) => a + b, 0);

  // status of a user's day: 'done' (all goals met), 'part' (something logged), '' (nothing)
  function dayStatus(u, d) {
    let any = false, all = true, hasGoal = false;
    for (const ex of u.exercises) {
      const t = totalFor(u.id, d, ex.id);
      const g = goalFor(ex, d);
      if (t > 0) any = true;
      if (g > 0) { hasGoal = true; if (t < g) all = false; }
    }
    if (!any) return '';
    return (hasGoal ? all : true) ? 'done' : 'part';
  }

  function streak(u) {
    let d = todayIso(), n = 0;
    if (dayStatus(u, d) !== 'done') d = addDays(d, -1); // today not finished yet doesn't break the streak
    while (d >= state.startDate && dayStatus(u, d) === 'done') { n++; d = addDays(d, -1); }
    return n;
  }

  function addSet(exId, value) {
    value = Math.round(Number(value));
    if (!value || value < 0) return;
    const u = user();
    const L = state.logs;
    ((L[u.id] ||= {})[date] ||= {});
    (L[u.id][date][exId] ||= []).push(value);
    save();
    const ex = u.exercises.find(e => e.id === exId);
    const g = goalFor(ex, date), t = totalFor(u.id, date, exId);
    if (g > 0 && t >= g && t - value < g) { toast(`🎉 Goal done, ${u.name}!`); celebrate(); }
    render();
  }

  function removeSet(exId, idx) {
    const u = user();
    const arr = setsFor(u.id, date, exId);
    arr.splice(idx, 1);
    save();
    render();
  }

  // ---------- rendering ----------
  function renderPeople() {
    const box = $('#people');
    box.innerHTML = '';
    box.hidden = view === 'family' || view === 'settings';
    for (const u of state.users) {
      const b = document.createElement('button');
      b.className = u.id === state.activeUser ? 'on' : '';
      b.style.setProperty('--pc', u.color);
      b.innerHTML = `<span class="av" style="background:${u.color}22">${esc(u.emoji)}</span>${esc(u.name)}`;
      b.onclick = () => { state.activeUser = u.id; save(); render(); };
      box.append(b);
    }
  }

  function renderToday() {
    const u = user();
    $('#dateInput').value = date;
    const n = dayNumber(date);
    const label = date === todayIso() ? 'Today' : parse(date).toLocaleDateString(undefined, { weekday: 'long' });
    $('#dayNum').textContent = n >= 1 ? `${label} · Day ${n} of the challenge` : `${label} · before the challenge starts`;
    $('#nextDay').disabled = date >= todayIso();

    const wrap = $('#exerciseCards');
    wrap.innerHTML = '';
    if (!u.exercises.length) {
      wrap.innerHTML = `<div class="empty">${esc(u.name)} has no exercises yet.<br>Add one in Settings.</div>`;
      return;
    }
    for (const ex of u.exercises) {
      const card = $('#tplCard').content.firstElementChild.cloneNode(true);
      const sets = setsFor(u.id, date, ex.id);
      const total = sets.reduce((a, b) => a + b, 0);
      const goal = goalFor(ex, date);
      const timed = ex.unit === 'seconds';

      $('.exname', card).textContent = ex.name;
      $('.goal', card).textContent = goal
        ? `Goal: ${fmtVal(goal, ex.unit)}${timed ? '' : (goal === 1 ? ' rep' : ' reps')}${ex.goalType === 'day' ? ` (day ${n}${Number(ex.goalValue) !== 1 ? ' × ' + ex.goalValue : ''})` : ''}`
        : 'No daily goal';
      $('.totnum', card).textContent = fmtVal(total, ex.unit);
      $('.totunit', card).textContent = timed ? 'total time' : `total · ${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`;
      if (timed) $('.totunit', card).textContent += ` · ${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`;
      if (goal && total >= goal) card.classList.add('met');
      $('.progress > div', card).style.width = goal ? Math.min(100, total / goal * 100) + '%' : (total ? '100%' : '0');

      const setsBox = $('.sets', card);
      if (!sets.length) setsBox.innerHTML = '<span class="nosets">No sets yet</span>';
      sets.forEach((v, i) => {
        const c = document.createElement('span');
        c.className = 'chip';
        c.innerHTML = `Set ${i + 1}: <b>${fmtVal(v, ex.unit)}</b>`;
        const x = document.createElement('button');
        x.textContent = '×'; x.title = 'Remove set'; x.setAttribute('aria-label', `Remove set ${i + 1}`);
        x.onclick = () => { if (confirm(`Remove set ${i + 1} (${fmtVal(v, ex.unit)})?`)) removeSet(ex.id, i); };
        c.append(x);
        setsBox.append(c);
      });

      const quick = $('.quick', card);
      const remaining = Math.max(0, goal - total);
      if (timed) {
        const t = document.createElement('button');
        t.className = 'btn timer';
        t.textContent = '⏱  Start stopwatch';
        t.onclick = () => openStopwatch(ex);
        quick.append(t);
      }
      const opts = timed ? [15, 30, 60] : [1, 5, 10];
      if (remaining > 0 && !opts.includes(remaining)) opts.push(remaining);
      for (const v of opts) {
        const b = document.createElement('button');
        b.className = 'btn';
        b.textContent = (v === remaining && remaining > 0 ? 'Rest of goal: ' : '+') + fmtVal(v, ex.unit);
        b.onclick = () => addSet(ex.id, v);
        quick.append(b);
      }
      const inp = $('.customIn', card);
      inp.placeholder = timed ? 'Seconds' : 'Reps';
      const add = () => { addSet(ex.id, inp.value); inp.value = ''; };
      $('.addSet', card).onclick = add;
      inp.onkeydown = e => { if (e.key === 'Enter') add(); };
      wrap.append(card);
    }
  }

  function renderFamily() {
    const d = todayIso();
    const board = $('#familyBoard');
    board.innerHTML = '';
    for (const u of state.users) {
      const st = dayStatus(u, d);
      const parts = u.exercises.map(ex => {
        const t = totalFor(u.id, d, ex.id), g = goalFor(ex, d);
        return `${esc(ex.name)} ${fmtVal(t, ex.unit)}${g ? ' / ' + fmtVal(g, ex.unit) : ''}`;
      });
      const el = document.createElement('div');
      el.className = 'card fam';
      el.innerHTML = `<span class="av" style="background:${u.color}22">${esc(u.emoji)}</span>
        <div class="who"><b>${esc(u.name)}</b><span>${parts.join(' · ') || 'No exercises'}</span></div>
        <span class="badge ${st}">${st === 'done' ? '✓ Done' : st === 'part' ? 'Going' : 'Not yet'}</span>`;
      el.style.cursor = 'pointer';
      el.onclick = () => { state.activeUser = u.id; date = d; save(); setView('today'); };
      board.append(el);
    }

    const tot = $('#familyTotals');
    tot.innerHTML = '';
    for (const u of state.users) {
      const s = summarize(u);
      const exLines = u.exercises.map(ex => `${esc(ex.name)}: <b>${fmtVal(s.perEx[ex.id] || 0, ex.unit)}</b>`).join(' · ');
      const el = document.createElement('div');
      el.className = 'card fam';
      el.innerHTML = `<span class="av" style="background:${u.color}22">${esc(u.emoji)}</span>
        <div class="who"><b>${esc(u.name)}</b><span>${exLines}</span></div>
        <span class="badge">🔥 ${streak(u)}</span>`;
      tot.append(el);
    }
  }

  function summarize(u) {
    const logs = state.logs[u.id] || {};
    const perEx = {};
    let goalDays = 0, activeDays = 0;
    for (const d of Object.keys(logs)) {
      if (d < state.startDate) continue;
      for (const [exId, arr] of Object.entries(logs[d])) perEx[exId] = (perEx[exId] || 0) + arr.reduce((a, b) => a + b, 0);
      const st = dayStatus(u, d);
      if (st) activeDays++;
      if (st === 'done') goalDays++;
    }
    return { perEx, goalDays, activeDays };
  }

  function renderHistory() {
    const u = user();
    const s = summarize(u);
    const sofar = Math.max(0, Math.min(dayNumber(todayIso()), 366));
    $('#historyStats').innerHTML = `
      <div class="stat"><b>🔥 ${streak(u)}</b><span>day streak</span></div>
      <div class="stat"><b>${s.goalDays}</b><span>of ${sofar} days done</span></div>
      <div class="stat"><b>${u.exercises.map(ex => fmtVal(s.perEx[ex.id] || 0, ex.unit)).join(' / ') || 0}</b><span>${u.exercises.map(e => esc(e.name)).join(' / ') || 'total'}</span></div>`;

    // calendar
    const [y, m] = calMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    $('#monthLabel').textContent = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const cal = $('#calendar');
    cal.innerHTML = '';
    for (const w of ['S', 'M', 'T', 'W', 'T', 'F', 'S']) cal.insertAdjacentHTML('beforeend', `<div class="dow">${w}</div>`);
    for (let i = 0; i < first.getDay(); i++) cal.insertAdjacentHTML('beforeend', '<div class="d out"></div>');
    const dim = new Date(y, m, 0).getDate();
    const t = todayIso();
    for (let day = 1; day <= dim; day++) {
      const d = `${y}-${pad(m)}-${pad(day)}`;
      const el = document.createElement('div');
      el.className = `d ${dayStatus(u, d)} ${d === t ? 'today' : ''} ${d > t ? 'future' : ''}`;
      el.textContent = day;
      if (d <= t) el.onclick = () => { date = d; setView('today'); };
      cal.append(el);
    }
    $('#nextMonth').disabled = calMonth >= t.slice(0, 7);

    // recent days list
    const list = $('#historyList');
    list.innerHTML = '';
    const days = Object.keys(state.logs[u.id] || {}).filter(d => {
      const e = state.logs[u.id][d];
      return Object.values(e).some(a => a.length);
    }).sort().reverse().slice(0, 30);
    if (!days.length) { list.innerHTML = '<div class="empty">Nothing logged yet.</div>'; return; }
    const card = document.createElement('div');
    card.className = 'card';
    for (const d of days) {
      const row = document.createElement('div');
      row.className = 'hday';
      const parts = u.exercises.map(ex => {
        const sets = setsFor(u.id, d, ex.id);
        if (!sets.length) return '';
        return `${esc(ex.name)}: <b>${fmtVal(sets.reduce((a, b) => a + b, 0), ex.unit)}</b> <span class="sub">(${sets.map(v => fmtVal(v, ex.unit)).join(' + ')})</span>`;
      }).filter(Boolean);
      const st = dayStatus(u, d);
      row.innerHTML = `<div><div>${parse(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} <span class="sub">· Day ${dayNumber(d)}</span></div><div>${parts.join('<br>')}</div></div>
        <span class="badge ${st}">${st === 'done' ? '✓' : '…'}</span>`;
      row.onclick = () => { date = d; setView('today'); };
      card.append(row);
    }
    list.append(card);
  }

  function renderSettings() {
    $('#startDate').value = state.startDate;
    const box = $('#peopleEditor');
    box.innerHTML = '';
    for (const u of state.users) {
      const c = document.createElement('div');
      c.className = 'card person';
      c.style.setProperty('--pc', u.color);
      c.innerHTML = `
        <div class="field">Name<div>
          <select class="emoji" style="flex:0 0 76px">${EMOJIS.concat(EMOJIS.includes(u.emoji) ? [] : [u.emoji]).map(e => `<option ${e === u.emoji ? 'selected' : ''}>${e}</option>`).join('')}</select>
          <input class="name" value="${esc(u.name)}">
        </div></div>
        <div class="colors">${COLORS.map(col => `<button style="background:${col}" data-c="${col}" class="${col === u.color ? 'on' : ''}" aria-label="Color"></button>`).join('')}</div>
        <div class="exs"></div>
        <div class="btnrow">
          <button class="btn addEx">+ Add exercise</button>
          <button class="btn ghost danger delUser">Remove person</button>
        </div>`;
      $('.name', c).onchange = e => { u.name = e.target.value.trim() || u.name; save(); renderPeople(); };
      $('.emoji', c).onchange = e => { u.emoji = e.target.value; save(); renderPeople(); };
      $$('.colors button', c).forEach(b => b.onclick = () => { u.color = b.dataset.c; save(); renderSettings(); renderPeople(); });
      $('.addEx', c).onclick = () => { u.exercises.push({ id: uid(), name: 'New exercise', unit: 'reps', goalType: 'day', goalValue: 1 }); save(); renderSettings(); };
      $('.delUser', c).onclick = () => {
        if (state.users.length === 1) return toast('Keep at least one person');
        if (!confirm(`Remove ${u.name} and all of their logged workouts?`)) return;
        state.users = state.users.filter(x => x !== u);
        delete state.logs[u.id];
        if (state.activeUser === u.id) state.activeUser = state.users[0].id;
        save(); render();
      };

      const exs = $('.exs', c);
      for (const ex of u.exercises) {
        const r = document.createElement('div');
        r.className = 'exrow';
        r.innerHTML = `
          <div class="grid">
            <label class="field">Exercise<input class="exn" value="${esc(ex.name)}"></label>
            <label class="field">Measured in<select class="exu">
              <option value="reps" ${ex.unit === 'reps' ? 'selected' : ''}>Reps</option>
              <option value="seconds" ${ex.unit === 'seconds' ? 'selected' : ''}>Time ⏱</option>
            </select></label>
            <label class="field">Daily goal<select class="exg">
              <option value="day" ${ex.goalType === 'day' ? 'selected' : ''}>Day number</option>
              <option value="fixed" ${ex.goalType === 'fixed' ? 'selected' : ''}>Same every day</option>
              <option value="none" ${ex.goalType === 'none' ? 'selected' : ''}>No goal</option>
            </select></label>
            <label class="field exvl">${ex.goalType === 'day' ? 'Times day number' : (ex.unit === 'seconds' ? 'Seconds' : 'Reps')}<input class="exv" type="number" min="1" step="any" inputmode="decimal" value="${ex.goalValue}" ${ex.goalType === 'none' ? 'disabled' : ''}></label>
          </div>
          <div class="btnrow"><button class="btn ghost danger delEx">Remove exercise</button></div>`;
        $('.exn', r).onchange = e => { ex.name = e.target.value.trim() || ex.name; save(); };
        $('.exu', r).onchange = e => { ex.unit = e.target.value; save(); renderSettings(); };
        $('.exg', r).onchange = e => {
          ex.goalType = e.target.value;
          if (ex.goalType === 'fixed' && ex.goalValue < 5) ex.goalValue = ex.unit === 'seconds' ? 60 : 20;
          if (ex.goalType === 'day') ex.goalValue = 1;
          save(); renderSettings();
        };
        $('.exv', r).onchange = e => { ex.goalValue = Number(e.target.value) || 1; save(); };
        $('.delEx', r).onclick = () => {
          if (!confirm(`Remove ${ex.name} from ${u.name}? Logged sets for it will be hidden.`)) return;
          u.exercises = u.exercises.filter(x => x !== ex); save(); renderSettings();
        };
        exs.append(r);
      }
      box.append(c);
    }
  }

  function render() {
    renderPeople();
    if (view === 'today') renderToday();
    if (view === 'family') renderFamily();
    if (view === 'history') renderHistory();
    if (view === 'settings') renderSettings();
  }

  function setView(v) {
    view = v;
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    $$('.view').forEach(s => s.classList.toggle('on', s.id === 'view-' + v));
    if (v === 'history') calMonth = date.slice(0, 7);
    render();
    window.scrollTo(0, 0);
  }

  // ---------- events ----------
  $$('#tabs button').forEach(b => b.onclick = () => setView(b.dataset.view));
  $('#prevDay').onclick = () => { date = addDays(date, -1); render(); };
  $('#nextDay').onclick = () => { if (date < todayIso()) { date = addDays(date, 1); render(); } };
  $('#dateInput').onchange = e => { if (e.target.value) { date = e.target.value > todayIso() ? todayIso() : e.target.value; render(); } };
  $('#prevMonth').onclick = () => { const d = parse(calMonth + '-01'); d.setMonth(d.getMonth() - 1); calMonth = iso(d).slice(0, 7); render(); };
  $('#nextMonth').onclick = () => { const d = parse(calMonth + '-01'); d.setMonth(d.getMonth() + 1); calMonth = iso(d).slice(0, 7); render(); };
  $('#startDate').onchange = e => { if (e.target.value) { state.startDate = e.target.value; save(); toast('Start date saved'); } };
  $('#addPerson').onclick = () => {
    const name = prompt('Name?');
    if (!name) return;
    const u = { id: uid(), name: name.trim(), emoji: EMOJIS[state.users.length % EMOJIS.length], color: COLORS[state.users.length % COLORS.length],
      exercises: [{ id: uid(), name: 'Push-ups', unit: 'reps', goalType: 'day', goalValue: 1 }] };
    state.users.push(u); save(); render();
  };

  $('#exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `fitness-backup-${todayIso()}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#importFile').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.users) || typeof data.logs !== 'object') throw new Error('not a backup');
      if (!confirm('Replace everything on this device with this backup?')) return;
      state = data; save(); toast('Backup restored'); setView('today');
    } catch (err) { alert('That file is not a Family Fitness backup.'); }
  };

  // ---------- toast + celebration ----------
  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2500);
  }
  let actx;
  function beep(freq = 880, dur = 0.15, when = 0) {
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = freq; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, actx.currentTime + when);
      g.gain.exponentialRampToValueAtTime(0.3, actx.currentTime + when + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + when + dur);
      o.connect(g).connect(actx.destination);
      o.start(actx.currentTime + when); o.stop(actx.currentTime + when + dur + 0.05);
    } catch (e) { /* no audio */ }
  }
  function celebrate() { beep(660, .12); beep(880, .12, .14); beep(1320, .25, .28); navigator.vibrate?.([80, 60, 160]); }

  // ---------- stopwatch ----------
  const sw = { ex: null, running: false, start: 0, elapsed: 0, raf: 0, countdown: 0, goalHit: false, wake: null };
  function openStopwatch(ex) {
    Object.assign(sw, { ex, running: false, elapsed: 0, goalHit: false });
    $('#swTitle').textContent = `${user().emoji} ${user().name} · ${ex.name}`;
    const g = goalFor(ex, date), done = totalFor(user().id, date, ex.id);
    $('#swGoal').textContent = g ? `Goal today: ${fmtSecs(g)}${done ? ` · ${fmtSecs(done)} done so far` : ''}` : 'No goal set';
    $('#swOverlay').hidden = false;
    swPaint();
    swButtons();
  }
  function swTarget() { const g = goalFor(sw.ex, date); return g ? Math.max(0, g - totalFor(user().id, date, sw.ex.id)) || g : 0; }
  function swPaint() {
    const s = sw.elapsed / 1000;
    const el = $('#swTime');
    el.classList.remove('count');
    el.textContent = `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}.${Math.floor((s * 10) % 10)}`;
    const target = swTarget();
    $('#swBar').style.width = target ? Math.min(100, s / target * 100) + '%' : '0';
    el.classList.toggle('hit', !!target && s >= target);
  }
  function swButtons() {
    const b = $('#swStart');
    b.textContent = sw.running || sw.countdown ? 'Stop' : (sw.elapsed ? 'Resume' : 'Start');
    b.className = 'btn big ' + (sw.running || sw.countdown ? 'stop' : 'go');
    $('#swSave').disabled = sw.running || sw.elapsed < 1000;
    $('#swReset').disabled = sw.running || !sw.elapsed;
  }
  function swTick() {
    if (!sw.running) return;
    sw.elapsed = performance.now() - sw.start;
    const target = swTarget();
    if (target && !sw.goalHit && sw.elapsed / 1000 >= target) { sw.goalHit = true; celebrate(); }
    swPaint();
    sw.raf = requestAnimationFrame(swTick);
  }
  async function wakeLock(on) {
    try {
      if (on && 'wakeLock' in navigator) sw.wake = await navigator.wakeLock.request('screen');
      else if (!on && sw.wake) { await sw.wake.release(); sw.wake = null; }
    } catch (e) { /* not supported */ }
  }
  function swGo() {
    sw.running = true; sw.start = performance.now() - sw.elapsed;
    beep(1040, .3);
    wakeLock(true);
    swButtons(); swTick();
  }
  $('#swStart').onclick = () => {
    if (sw.countdown) { clearInterval(sw.countdown); sw.countdown = 0; swPaint(); swButtons(); return; }
    if (sw.running) {
      sw.running = false; cancelAnimationFrame(sw.raf);
      sw.elapsed = performance.now() - sw.start; swPaint(); wakeLock(false); swButtons(); return;
    }
    if ($('#swCountdown').checked && !sw.elapsed) {
      let n = 3;
      const el = $('#swTime');
      el.classList.add('count'); el.textContent = n; beep(520, .12);
      sw.countdown = setInterval(() => {
        n--;
        if (n > 0) { el.textContent = n; beep(520, .12); }
        else { clearInterval(sw.countdown); sw.countdown = 0; swGo(); }
      }, 1000);
      swButtons();
    } else swGo();
  };
  $('#swReset').onclick = () => { sw.elapsed = 0; sw.goalHit = false; swPaint(); swButtons(); };
  $('#swSave').onclick = () => {
    const secs = Math.round(sw.elapsed / 1000);
    $('#swOverlay').hidden = true;
    addSet(sw.ex.id, secs);
    toast(`Saved ${fmtSecs(secs)}`);
  };
  $('#swClose').onclick = () => {
    if ((sw.running || sw.elapsed >= 1000) && !confirm('Close without saving this time?')) return;
    sw.running = false; cancelAnimationFrame(sw.raf); clearInterval(sw.countdown); sw.countdown = 0; wakeLock(false);
    $('#swOverlay').hidden = true;
  };

  // refresh "today" if the app is left open past midnight
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (sw.running) wakeLock(true);
      if (date === lastToday && date !== todayIso()) date = todayIso();
      lastToday = todayIso();
      render();
    }
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  save();
  render();
})();
