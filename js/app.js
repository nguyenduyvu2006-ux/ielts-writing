/* IELTS Writing Lab — app logic */
(function () {
  const $ = (id) => document.getElementById(id);
  const ico = (n) => `<svg class="icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const LS_BAND = 'iwl_band';
  const LS_HIST = 'iwl_history';
  const LS_GUIDE = 'iwl_guide';
  const LS_DRAFT = 'iwl_draft';

  const MODES = {
    1: [['full', 'Full answer'], ['intro', 'Introduction'], ['overview', 'Overview'], ['body', 'Body paragraph']],
    2: [['full', 'Full essay'], ['intro', 'Introduction'], ['body', 'Body paragraph'], ['conclusion', 'Conclusion']],
  };
  const KINDS1 = [['any', 'Any chart'], ['line', 'Line graph'], ['bar', 'Bar chart'], ['pie', 'Pie chart'], ['table', 'Table'], ['mixed', 'Bar + line'], ['process', 'Process'], ['map', 'Map']];
  const KINDS2 = [['any', 'Any type']].concat(Object.entries(TASK2_TYPES));
  const WORD_TARGET = { 1: { full: 150, intro: 0, overview: 0, body: 0 }, 2: { full: 250, intro: 0, body: 0, conclusion: 0 } };
  const TIME_LIMIT = { 1: 20 * 60, 2: 40 * 60 };
  const CRIT = { 1: 'Task Achievement', 2: 'Task Response' };
  const CRIT_NAMES = { c1: 'Task Achievement / Response', c2: 'Coherence & Cohesion', c3: 'Lexical Resource', c4: 'Grammar' };

  const state = {
    band: Number(localStorage.getItem(LS_BAND)) || 0,
    task: 1, mode: 'full', kind: 'any',
    current: null,       // task object (task1 chart or task2 question)
    result: null,        // grade result
    model: null,         // model answer result
    timer: { start: null, int: null },
    editing: false,      // came back from results to improve
    returnTo: 'practice',
  };

  /* ───────── navigation ───────── */
  function go(view) {
    document.querySelectorAll('.view').forEach((v) => (v.hidden = v.id !== 'view-' + view));
    window.scrollTo(0, 0);
    if (view === 'home') renderHome();
    if (view === 'history') { renderHistory(); renderProgress(); }
    if (view === 'drills') renderDrillGrid($('drillGrid'));
  }
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); go(b.dataset.go); }));

  /* ───────── band ───────── */
  function setBand(b) {
    state.band = b;
    localStorage.setItem(LS_BAND, b);
    document.querySelectorAll('.band-btn').forEach((x) => {
      const on = Number(x.dataset.band) === b;
      x.classList.toggle('active', on);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('bandChip').textContent = 'Target: ' + fmtBand(b);
    if (state.current) renderGuide();
  }
  const fmtBand = (b) => (b >= 8 ? '8.0+' : Number(b).toFixed(1));
  $('bandGrid').addEventListener('click', (e) => {
    const b = e.target.closest('.band-btn');
    if (!b) return;
    setBand(Number(b.dataset.band));
    if (!bandPickerPinned) $('bandSetup').hidden = true;   // chosen — get out of the way
  });

  // The band is a setting, not a step: show the picker only until it is set.
  let bandPickerPinned = false;
  $('bandChip').addEventListener('click', () => {
    bandPickerPinned = true;
    go('home');
    $('bandSetup').hidden = false;
    $('bandSetup').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  if (state.band) { setBand(state.band); $('bandSetup').hidden = true; }

  /* ───────── task selection ───────── */
  document.querySelectorAll('[data-task]').forEach((c) => c.addEventListener('click', () => {
    if (!state.band) { setBand(6.5); }
    startTask(Number(c.dataset.task));
  }));

  function startTask(task) {
    state.task = task;
    state.mode = 'full';
    state.kind = 'any';
    $('practiceTitle').textContent = task === 1 ? 'Task 1 — Academic' : 'Task 2 — Essay';
    $('filterLabel').textContent = task === 1 ? 'Chart type' : 'Question type';
    const sel = $('kindSelect');
    sel.innerHTML = (task === 1 ? KINDS1 : KINDS2).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    renderModePills();
    $('guidePanel').hidden = localStorage.getItem(LS_GUIDE) !== '1';
    $('guideBtn').setAttribute('aria-expanded', $('guidePanel').hidden ? 'false' : 'true');
    newTask();
    go('practice');
  }

  function renderModePills() {
    $('modePills').innerHTML = MODES[state.task].map(([v, l]) => `<button class="pill ${v === state.mode ? 'active' : ''}" data-mode="${v}" aria-pressed="${v === state.mode}">${l}</button>`).join('');
  }
  $('modePills').addEventListener('click', (e) => {
    const p = e.target.closest('.pill');
    if (!p) return;
    state.mode = p.dataset.mode;
    renderModePills();
    resetEditor();
    updateRubric();
  });
  $('kindSelect').addEventListener('change', (e) => { state.kind = e.target.value; newTask(); });
  $('newTaskBtn').addEventListener('click', newTask);

  function newTask() {
    clearDraft();
    state.model = null;
    $('modelPanel').hidden = true;
    if (state.task === 1) {
      state.current = generateTask1(state.kind);
      $('promptText').textContent = state.current.prompt;
      state.current.render($('chartArea'));
    } else {
      const pool = state.kind === 'any' ? TASK2_BANK : TASK2_BANK.filter((q) => q.type === state.kind);
      const q = pool[Math.floor(Math.random() * pool.length)];
      state.current = { type: q.type, title: TASK2_TYPES[q.type], topic: q.topic, q: q.q, para: q.para, prompt: q.q, rubric: 'Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.' };
      $('chartArea').innerHTML = `<span class="band-tag">${TASK2_TYPES[q.type]} · ${q.topic}</span>`;
      $('promptText').textContent = q.q;
    }
    resetEditor();
    updateRubric();
  }

  function updateRubric() {
    const m = state.mode;
    const hint = {
      full: state.current.rubric,
      intro: 'Write ONLY the introduction: paraphrase the question in 1-2 sentences' + (state.task === 2 ? ' and state your position.' : '.'),
      overview: 'Write ONLY the overview: 2-3 sentences with the main trends or key features. No detailed numbers.',
      body: 'Write ONLY one body paragraph: ' + (state.task === 1 ? 'compare the details with figures from the chart.' : 'one main idea, explained and supported with an example.'),
      conclusion: 'Write ONLY the conclusion: restate your position and summarise the main points in 2-3 sentences.',
    }[m];
    $('rubricText').textContent = hint;
    const t = WORD_TARGET[state.task][m];
    $('wordTarget').textContent = t ? `/ ${t} minimum` : '';
    renderGuide();
  }

  /* ───────── how-to-write guide ───────── */
  function renderGuide() {
    if ($('guidePanel').hidden) return;
    $('guideBody').innerHTML = buildGuide({ task: state.task, mode: state.mode, band: state.band, current: state.current });
  }
  $('guideBtn').addEventListener('click', () => {
    const open = $('guidePanel').hidden;
    $('guidePanel').hidden = !open;
    $('guideBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
    localStorage.setItem(LS_GUIDE, open ? '1' : '0');
    if (open) { renderGuide(); $('guidePanel').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  $('guideClose').addEventListener('click', () => { $('guidePanel').hidden = true; $('guideBtn').setAttribute('aria-expanded', 'false'); localStorage.setItem(LS_GUIDE, '0'); });

  /* ───────── editor, timer, word count ───────── */
  const essay = $('essay');
  function resetEditor() {
    if (!state.editing) essay.value = '';
    state.editing = false;
    stopTimer();
    state.timer.start = null;
    $('timer').textContent = state.mode === 'full' ? fmtTime(TIME_LIMIT[state.task]) : '00:00';
    $('timer').className = 'timer';
    updateWords();
    $('practiceError').hidden = true;
  }
  function updateWords() {
    const n = essay.value.trim().split(/\s+/).filter(Boolean).length;
    $('wordCount').textContent = n;
  }
  essay.addEventListener('input', () => {
    updateWords();
    if (!state.timer.start && essay.value.trim()) startTimer();
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 600);
  });
  window.addEventListener('pagehide', saveDraft);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveDraft(); });
  function startTimer() {
    state.timer.start = Date.now();
    state.timer.int = setInterval(tick, 1000);
    tick();
  }
  function stopTimer() { clearInterval(state.timer.int); state.timer.int = null; }
  function tick() {
    const el = Math.floor((Date.now() - state.timer.start) / 1000);
    const t = $('timer');
    if (state.mode === 'full') {
      const left = TIME_LIMIT[state.task] - el;
      t.textContent = (left < 0 ? '-' : '') + fmtTime(Math.abs(left));
      t.className = 'timer' + (left < 0 ? ' over' : left < 300 ? ' warn' : '');
    } else {
      t.textContent = fmtTime(el);
    }
  }
  const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  /* ───────── AI calls ───────── */
  function payload(action) {
    return {
      action, task: state.task, mode: state.mode, targetBand: state.band,
      prompt: state.current.prompt,
      chartData: state.task === 1 ? state.current.describe() : undefined,
      questionType: state.task === 2 ? state.current.title : undefined,
      essay: action === 'grade' ? essay.value.trim() : undefined,
    };
  }
  function busy(on, text) { $('overlay').hidden = !on; if (text) $('overlayText').textContent = text; }

  $('gradeBtn').addEventListener('click', async () => {
    const words = essay.value.trim().split(/\s+/).filter(Boolean).length;
    if (words < 10) { showErr('Write at least a few sentences first.'); return; }
    stopTimer();
    busy(true, 'Examining your writing… (20-40 seconds)');
    try {
      state.result = await AI.call(payload('grade'));
      state.model = null;
      state.returnTo = 'practice';
      clearDraft();
      saveAttempt();
      showResults();
    } catch (e) { showErr(e.message); }
    busy(false);
  });

  $('modelBtn').addEventListener('click', async () => {
    busy(true, 'Writing a model answer at your level…');
    try {
      if (!state.model) state.model = await AI.call(payload('model'));
      renderModel($('modelPanelBody'), state.model);
      $('modelPanel').hidden = false;
      $('modelPanel').scrollIntoView({ behavior: 'smooth' });
    } catch (e) { showErr(e.message); }
    busy(false);
  });
  $('closeModel').addEventListener('click', () => ($('modelPanel').hidden = true));
  function showErr(m) { const el = $('practiceError'); el.innerHTML = ico('alert') + esc(m); el.hidden = false; }

  /* ───────── results ───────── */
  function showResults() {
    const r = state.result;
    const s = r.scores;
    $('scoreRow').innerHTML = [
      [CRIT[state.task], s.c1], ['Coherence & Cohesion', s.c2], ['Lexical Resource', s.c3], ['Grammar', s.c4],
    ].map(([k, v]) => `<div class="score"><div class="v">${fmtScore(v)}</div><div class="k">${k}</div></div>`).join('')
      + `<div class="score overall"><div class="v">${fmtScore(r.overall)}</div><div class="k">Overall · target ${fmtBand(state.band)}</div></div>`;
    $('resSummary').textContent = r.summary;
    const da = $('resData');
    if (r.data_accuracy) { da.innerHTML = ico('chart') + '<span>Data check — ' + esc(r.data_accuracy) + '</span>'; da.hidden = false; da.classList.toggle('bad', /wrong|incorrect|inaccura|error/i.test(r.data_accuracy)); } else da.hidden = true;
    $('resStrengths').innerHTML = r.strengths.map((x) => `<li>${esc(x)}</li>`).join('');
    $('resImprovements').innerHTML = r.improvements.map((i) => `<div class="imp"><b>${esc(i.issue)}</b><div class="ex">"${esc(i.example)}"</div><div class="fx">→ ${esc(i.fix)}</div></div>`).join('');
    $('cmpOriginal').textContent = essay.value.trim();
    $('cmpRewrite').textContent = r.rewrite;
    $('resChanges').innerHTML = r.changes.map((c) => `<div class="chg"><span class="o">${esc(c.original)}</span> → <span class="n">${esc(c.improved)}</span><span class="w">${esc(c.why)}</span></div>`).join('');
    $('resModel').innerHTML = `<button class="btn btn-secondary btn-big" id="loadModelBtn">${ico('book')}Load model answer</button>`;
    if (state.model) renderModel($('resModel'), state.model);
    switchTab('feedback');
    go('results');
  }
  const fmtScore = (v) => Number(v).toFixed(1);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((p) => (p.hidden = p.dataset.panel !== name));
  }
  $('resTabs').addEventListener('click', (e) => { const t = e.target.closest('.tab'); if (t) switchTab(t.dataset.tab); });
  $('resModel').addEventListener('click', async (e) => {
    if (e.target.id !== 'loadModelBtn') return;
    busy(true, 'Writing a model answer at your level…');
    try { state.model = await AI.call(payload('model')); renderModel($('resModel'), state.model); } catch (err) { alert(err.message); }
    busy(false);
  });
  $('backToPractice').addEventListener('click', () => {
    if (state.returnTo === 'history') return go('history');
    if (state.returnTo === 'home') return go('home');
    state.editing = true;
    go('practice');
  });
  $('tryAgainBtn').addEventListener('click', () => { state.editing = true; go('practice'); essay.focus(); });
  $('newFromResults').addEventListener('click', () => { newTask(); go('practice'); });

  function renderModel(el, m) {
    el.innerHTML = `<span class="band-tag">Band ${fmtScore(m.band)} model — one step above your target</span>
      <div class="model-text">${esc(m.model_answer)}</div>
      <h3>How it is organised</h3><ul>${m.structure_notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <h3>Useful vocabulary</h3><div class="vocab">${m.vocabulary.map((v) => `<div><b>${esc(v.phrase)}</b><i>${esc(v.meaning)}</i>${esc(v.example)}</div>`).join('')}</div>`;
  }

  /* ───────── history ───────── */
  function loadHist() { try { return JSON.parse(localStorage.getItem(LS_HIST)) || []; } catch { return []; } }
  function saveAttempt() {
    const h = loadHist();
    h.unshift({
      id: Date.now(), date: new Date().toISOString(), task: state.task, mode: state.mode, band: state.band,
      prompt: state.current.prompt, essay: essay.value.trim(), result: state.result,
    });
    localStorage.setItem(LS_HIST, JSON.stringify(h.slice(0, 100)));
  }
  function renderHistory() {
    const h = loadHist();
    $('historyList').innerHTML = h.length ? h.map((a) => `
      <div class="hist" data-id="${a.id}">
        <div><div class="t">Task ${a.task} · ${labelMode(a.task, a.mode)}</div><div class="m">${new Date(a.date).toLocaleString()} · ${esc(a.prompt).slice(0, 90)}…</div></div>
        <div class="b">${fmtScore(a.result.overall)}</div>
      </div>`).join('') : '<p class="muted">No attempts yet.</p>';
  }
  const labelMode = (t, m) => (MODES[t].find(([v]) => v === m) || [])[1] || m;
  $('historyList').addEventListener('click', (e) => {
    const row = e.target.closest('.hist');
    if (!row) return;
    const a = loadHist().find((x) => x.id === Number(row.dataset.id));
    if (!a) return;
    state.task = a.task; state.mode = a.mode; state.band = a.band; state.result = a.result; state.model = null;
    state.current = { prompt: a.prompt, rubric: '', describe: () => '', title: '' };
    essay.value = a.essay;
    state.returnTo = 'history';
    showResults();
  });
  $('clearHistory').addEventListener('click', () => { if (confirm('Delete all saved attempts?')) { localStorage.removeItem(LS_HIST); renderHistory(); } });

  /* ───────── draft autosave ─────────
     Losing half an essay to a closed tab is the worst thing this app could do,
     so the answer is written to disk as it is typed. */
  let draftTimer = null;
  function saveDraft() {
    const text = essay.value;
    if (!state.current || !text.trim()) { clearDraft(); return; }
    const d = {
      at: Date.now(),
      task: state.task,
      mode: state.mode,
      kind: state.kind,
      band: state.band,
      text,
      elapsed: state.timer.start ? Math.floor((Date.now() - state.timer.start) / 1000) : 0,
      prompt: state.current.prompt,
    };
    if (state.task === 1) d.chart = serializeTask1(state.current);
    else d.q = { type: state.current.type, title: state.current.title, topic: state.current.topic, para: state.current.para, q: state.current.q };
    try { localStorage.setItem(LS_DRAFT, JSON.stringify(d)); } catch { /* quota — nothing we can do */ }
  }
  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(LS_DRAFT));
      if (!d || !d.text || !d.text.trim()) return null;
      d.words = d.text.trim().split(/\s+/).filter(Boolean).length;
      return d;
    } catch { return null; }
  }
  function clearDraft() { localStorage.removeItem(LS_DRAFT); }

  function resumeDraft() {
    const d = loadDraft();
    if (!d) return false;
    state.task = d.task; state.mode = d.mode; state.kind = d.kind || 'any';
    if (d.band) setBand(d.band);
    $('practiceTitle').textContent = d.task === 1 ? 'Task 1 — Academic' : 'Task 2 — Essay';
    $('filterLabel').textContent = d.task === 1 ? 'Chart type' : 'Question type';
    $('kindSelect').innerHTML = (d.task === 1 ? KINDS1 : KINDS2).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    $('kindSelect').value = state.kind;
    renderModePills();
    $('guidePanel').hidden = localStorage.getItem(LS_GUIDE) !== '1';

    let ok = false;
    if (d.task === 1 && d.chart) {
      const t = restoreTask1(d.chart);
      if (t) { state.current = t; $('promptText').textContent = t.prompt; t.render($('chartArea')); ok = true; }
    } else if (d.task === 2 && d.q) {
      state.current = { ...d.q, prompt: d.q.q || d.prompt, rubric: 'Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.' };
      $('chartArea').innerHTML = `<span class="band-tag">${esc(d.q.title)}${d.q.topic ? ' · ' + esc(d.q.topic) : ''}</span>`;
      $('promptText').textContent = state.current.prompt;
      ok = true;
    }
    if (!ok) { clearDraft(); return false; }           // question no longer in the bank

    state.editing = true;
    resetEditor();
    essay.value = d.text;
    updateWords();
    updateRubric();
    if (d.elapsed > 0) { state.timer.start = Date.now() - d.elapsed * 1000; state.timer.int = setInterval(tick, 1000); tick(); }
    go('practice');
    return true;
  }

  /* ───────── what to do next ───────── */
  function recommend() {
    const h = loadHist();
    const draft = loadDraft();
    if (draft && draft.words >= 5) {
      return {
        kind: 'resume',
        title: `Finish your Task ${draft.task} answer`,
        reason: `You left ${draft.words} word${draft.words > 1 ? 's' : ''} unfinished${draft.at ? ' ' + ago(draft.at) : ''}.`,
        cta: 'Continue writing',
        run: () => { if (!resumeDraft()) { clearDraft(); renderHome(); } },
      };
    }
    if (!h.length) {
      return {
        kind: 'task', task: 1, mode: 'full',
        title: 'Task 1 — write a full answer',
        reason: 'Start here: it is half the length of Task 2, and the chart gives you something concrete to describe.',
        cta: 'Start · 20 min',
        run: () => startTask(1),
      };
    }

    const days = Math.floor((Date.now() - new Date(h[0].date).getTime()) / 86400000);
    const t1 = h.filter((a) => a.task === 1).length;
    const t2 = h.length - t1;

    // weakest criterion across everything saved
    const sums = { c1: 0, c2: 0, c3: 0, c4: 0 }; let n = 0;
    h.forEach((a) => { const sc = a.result.scores || {}; if (sc.c1 != null) { n++; ['c1','c2','c3','c4'].forEach((k) => { sums[k] += Number(sc[k]) || 0; }); } });
    const weak = n ? Object.keys(sums).map((k) => ({ k, v: sums[k] / n })).sort((a, b) => a.v - b.v)[0] : null;

    if (days >= 4) {
      return {
        kind: 'drill', drill: 'paraphrase',
        title: 'Warm up — rewrite the prompt',
        reason: `It has been ${days} days. Two minutes on a short drill beats staring at a blank 40-minute essay.`,
        cta: 'Start drill',
        run: () => { go('drills'); openDrill('paraphrase'); },
      };
    }
    if (t2 === 0 && t1 >= 2) {
      return {
        kind: 'task', task: 2, mode: 'full',
        title: 'Task 2 — write a full essay',
        reason: 'You have only done Task 1. Task 2 carries twice the marks of Task 1 in the real test.',
        cta: 'Start · 40 min',
        run: () => startTask(2),
      };
    }
    if (weak && weak.k === 'c3') {
      return {
        kind: 'drill', drill: 'paraphrase',
        title: 'Rewrite the prompt',
        reason: `Lexical Resource is your weakest criterion (${weak.v.toFixed(1)} average). Paraphrasing is the fastest way to lift it.`,
        cta: 'Start drill',
        run: () => { go('drills'); openDrill('paraphrase'); },
      };
    }
    if (weak && weak.k === 'c1') {
      return {
        kind: 'drill', drill: 'figures',
        title: 'Check the figures',
        reason: `Task Achievement is your weakest criterion (${weak.v.toFixed(1)} average). Misreading the chart is the usual cause.`,
        cta: 'Start drill',
        run: () => { go('drills'); openDrill('figures'); },
      };
    }
    if (weak && weak.k === 'c2') {
      return {
        kind: 'task', task: 1, mode: 'overview',
        title: 'Task 1 — overview only',
        reason: `Coherence is your weakest criterion (${weak.v.toFixed(1)} average). The overview is where it shows most, and it takes five minutes.`,
        cta: 'Start · 5 min',
        run: () => { startTask(1); state.mode = 'overview'; renderModePills(); resetEditor(); updateRubric(); },
      };
    }
    const next = t1 <= t2 ? 1 : 2;
    return {
      kind: 'task', task: next, mode: 'full',
      title: `Task ${next} — write a full answer`,
      reason: next === 1
        ? 'Keep both tasks in rotation — you have written more Task 2 lately.'
        : 'Keep both tasks in rotation — you have written more Task 1 lately.',
      cta: `Start · ${next === 1 ? 20 : 40} min`,
      run: () => startTask(next),
    };
  }

  const ago = (ts) => {
    const d = Math.floor((Date.now() - ts) / 86400000);
    return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
  };

  /* ───────── home ───────── */
  function renderHome() {
    const d = loadDraft();
    const bar = $('resumeBar');
    if (!d) { bar.hidden = true; return; }
    bar.hidden = false;
    $('resumeTitle').textContent = `Continue your Task ${d.task} answer`;
    $('resumeMeta').textContent = `${d.words} word${d.words > 1 ? 's' : ''} · ${ago(d.at)}`;
  }
  $('resumeBar').addEventListener('click', () => { if (!resumeDraft()) { clearDraft(); renderHome(); } });

  /* ───────── drills ───────── */
  function renderDrillGrid(el) {
    if (!el || !window.Drills) return;
    el.innerHTML = Drills.list().map((d) => `
      <button class="drill-card" data-drill="${d.id}">
        <span class="drill-card-ico">${ico(d.icon)}</span>
        <span class="drill-card-name">${esc(d.name)}</span>
        <span class="drill-card-desc">${esc(d.desc)}</span>
        <span class="drill-card-cost">${esc(d.cost)}</span>
      </button>`).join('');
  }

  function openDrill(id) {
    const stage = $('drillStage');
    stage.hidden = false;
    Drills.mount(id, stage);
    document.querySelectorAll('#drillGrid .drill-card').forEach((c) =>
      c.classList.toggle('active', c.dataset.drill === id));
    stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.addEventListener('click', (e) => {
    const card = e.target.closest('.drill-card');
    if (!card) return;
    openDrill(card.dataset.drill);
  });

  /* ───────── progress ───────── */
  const ERROR_TYPES = [
    ['Articles (a / an / the)', /\barticle|\ba\/an|\bthe\b.*(missing|omitt)/i],
    ['Verb tense and form', /\btense|verb form|subject-verb|agreement|past simple|present perfect/i],
    ['Singular / plural', /\bplural|singular|countable/i],
    ['Word choice and collocation', /\bcollocation|word choice|wrong word|imprecise|vocabulary|lexical/i],
    ['Repeated words', /\brepetit|repeated|overus/i],
    ['Linking words', /\blinking|linker|cohesi|connective|transition/i],
    ['Missing or weak overview', /\boverview/i],
    ['Informal language', /\binformal|colloquial|spoken|contraction/i],
    ['Idea development', /\bdevelop|support|example|explain|vague|general/i],
    ['Sentence structure', /\bsentence structure|complex sentence|run-on|fragment|clause/i],
  ];

  function renderProgress() {
    const h = loadHist().slice().reverse();      // oldest first
    const card = $('progressCard');
    if (h.length < 1) { card.hidden = true; return; }
    card.hidden = false;

    const bands = h.map((a) => Number(a.result.overall)).filter((n) => !Number.isNaN(n));
    const best = Math.max(...bands);
    const latest = bands[bands.length - 1];
    const first = bands[0];
    const delta = bands.length > 1 ? latest - first : 0;

    // weakest criterion, averaged
    const sums = { c1: 0, c2: 0, c3: 0, c4: 0 }; let n = 0;
    h.forEach((a) => { const s = a.result.scores || {}; if (s.c1 != null) { n++; ['c1','c2','c3','c4'].forEach((k) => { sums[k] += Number(s[k]) || 0; }); } });
    let weakest = null;
    if (n) {
      const avgs = Object.keys(sums).map((k) => ({ k, v: sums[k] / n }));
      avgs.sort((a, b) => a.v - b.v);
      weakest = avgs[0];
    }

    // recurring issue types
    const counts = new Map();
    h.forEach((a) => (a.result.improvements || []).forEach((i) => {
      const text = `${i.issue} ${i.fix}`;
      ERROR_TYPES.forEach(([name, re]) => { if (re.test(text)) counts.set(name, (counts.get(name) || 0) + 1); });
    }));
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

    $('progressBody').innerHTML = `
      <div class="prog-row">
        <div class="prog-stat"><b>${fmtScore(latest)}</b><i>latest</i></div>
        <div class="prog-stat"><b>${fmtScore(best)}</b><i>best</i></div>
        <div class="prog-stat"><b>${h.length}</b><i>answers written</i></div>
        ${bands.length > 1 ? `<div class="prog-stat"><b class="${delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : ''}">${delta > 0 ? '+' : ''}${delta.toFixed(1)}</b><i>since your first</i></div>` : ''}
      </div>
      ${bands.length > 1 ? sparkline(bands) : ''}
      ${weakest ? `<p class="prog-note">${ico('target')}<span>Your weakest criterion is <b>${esc(CRIT_NAMES[weakest.k])}</b>, averaging ${weakest.v.toFixed(1)}. Working on this will raise your overall band fastest.</span></p>` : ''}
      ${top.length ? `<div class="g-label" style="margin-top:14px">Most frequent issues</div>
        <ul class="prog-errors">${top.map(([name, c]) => `<li><span>${esc(name)}</span><b>${c} times</b></li>`).join('')}</ul>` : ''}`;
  }

  function sparkline(vals) {
    const w = 100, hgt = 28, pad = 2;
    const min = Math.min(...vals), max = Math.max(...vals);
    const span = max - min || 1;
    const pts = vals.map((v, i) => {
      const x = vals.length === 1 ? w / 2 : pad + (i / (vals.length - 1)) * (w - pad * 2);
      const y = hgt - pad - ((v - min) / span) * (hgt - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const last = pts[pts.length - 1].split(',');
    return `<svg class="spark" viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none" aria-label="Band over time">
      <polyline points="${pts.join(' ')}" />
      <circle cx="${last[0]}" cy="${last[1]}" r="2.2" />
    </svg>`;
  }

  /* ───────── init ───────── */
  $('demoNote').hidden = !AI.isDemo();
  renderHome();
})();
