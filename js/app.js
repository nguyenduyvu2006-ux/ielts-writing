/* IELTS Writing Lab — app logic */
(function () {
  const $ = (id) => document.getElementById(id);
  const ico = (n) => `<svg class="icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const LS_BAND = 'iwl_band';
  const LS_HIST = 'iwl_history';
  const LS_GUIDE = 'iwl_guide';
  const LS_DRAFT = 'iwl_draft';
  const LS_SEEN = 'iwl_seen';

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
  const T2_RUBRIC = 'Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.';

  const state = {
    band: Number(localStorage.getItem(LS_BAND)) || 0,
    task: 1, mode: 'full', kind: 'any',
    current: null,       // the question on screen (task 1 chart or task 2 question)
    dirty: false,        // the editor holds text that is not graded and not yet saved
    result: null,        // grade result being shown
    resultEssay: '',     // the text that result belongs to
    resultBand: 0,       // the target it was graded against
    model: null,         // model answer for the current question + mode
    timer: { start: null, int: null },
    returnTo: 'practice',
  };

  /* ───────── navigation ───────── */
  function go(view) {
    saveDraft();                 // leaving the editor: don't wait for the autosave timer
    document.querySelectorAll('.view').forEach((v) => (v.hidden = v.id !== 'view-' + view));
    document.body.dataset.view = view;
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
    if (state.current && !$('view-practice').hidden) renderGuide();
  }
  const fmtBand = (b) => (b >= 8 ? '8.0+' : Number(b).toFixed(1));
  // The band is a setting, not a step: the picker shows until a band is chosen,
  // and again whenever the chip in the top bar is pressed.
  $('bandGrid').addEventListener('click', (e) => {
    const b = e.target.closest('.band-btn');
    if (!b) return;
    setBand(Number(b.dataset.band));
    $('bandSetup').hidden = true;
  });
  $('bandChip').addEventListener('click', () => {
    go('home');
    $('bandSetup').hidden = false;
    $('bandSetup').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  if (state.band) { setBand(state.band); $('bandSetup').hidden = true; }

  /* ───────── no repeats ─────────
     Every question that has been put on screen is remembered on this device.
     A new question is always one that has never been shown; when none are
     left, the ones that were skipped come back (longest ago first); only when
     every question in the pool has been answered does a second round begin. */
  function loadSeen() {
    try { const s = JSON.parse(localStorage.getItem(LS_SEEN)); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; } catch { return {}; }
  }
  const seen = loadSeen();                       // id -> [shownAt, answeredAt | 0]
  const saveSeen = () => { try { localStorage.setItem(LS_SEEN, JSON.stringify(seen)); } catch { /* storage full */ } };
  let newRound = false;
  function pickFresh(pool) {
    const cur = state.current && state.current.id;
    const any = (a) => a[Math.floor(Math.random() * a.length)];
    let c = pool.filter((x) => !seen[x.id]);
    if (!c.length) {
      const skipped = pool.filter((x) => !seen[x.id][1] && x.id !== cur).sort((a, b) => seen[a.id][0] - seen[b.id][0]);
      c = skipped.slice(0, Math.max(1, Math.ceil(skipped.length / 3)));
    }
    newRound = false;
    if (!c.length) {
      pool.forEach((x) => { delete seen[x.id]; });
      c = pool.filter((x) => x.id !== cur);
      if (!c.length) c = pool;
      newRound = true;
    }
    const item = any(c);
    seen[item.id] = [Date.now(), 0];
    saveSeen();
    return item;
  }
  function markAnswered(id) {
    if (!id) return;
    seen[id] = [(seen[id] && seen[id][0]) || Date.now(), Date.now()];
    saveSeen();
  }
  const poolFor = (task, kind) => task === 1
    ? task1Pool(kind)
    : (kind === 'any' ? TASK2_BANK : TASK2_BANK.filter((q) => q.type === kind));
  function renderBankCount() {
    const pool = poolFor(state.task, state.kind);
    const done = pool.filter((x) => seen[x.id] && seen[x.id][1]).length;
    $('bankCount').textContent = newRound ? `All ${pool.length} done — new round` : `${done} / ${pool.length} done`;
    $('bankCount').title = 'Questions you have answered in this set. Nothing repeats until you have seen them all.';
  }

  /* ───────── choosing a task ───────── */
  document.querySelectorAll('[data-task]').forEach((c) => c.addEventListener('click', () => {
    if (!okToLeaveDraft()) return;
    if (!state.band) { setBand(6.5); $('bandSetup').hidden = true; }
    startTask(Number(c.dataset.task));
  }));

  function startTask(task) {
    state.task = task;
    state.mode = 'full';
    state.kind = 'any';
    mountPractice();
    newTask();
    go('practice');
  }

  /* Draw the writing view's controls from state. Everything that opens the
     view (a tile, a saved draft, an old answer) goes through here, so the
     title, filter, pills and guide can never belong to another task. */
  function mountPractice() {
    const one = state.task === 1;
    $('practiceTitle').textContent = one ? 'Task 1 — Academic' : 'Task 2 — Essay';
    $('view-practice').dataset.task = state.task;
    $('filterLabel').textContent = one ? 'Chart type' : 'Question type';
    $('newTaskLabel').textContent = one ? 'New chart' : 'New question';
    $('kindSelect').innerHTML = (one ? KINDS1 : KINDS2).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    $('kindSelect').value = state.kind;
    renderModePills();
    $('guidePanel').hidden = localStorage.getItem(LS_GUIDE) !== '1';
    $('guideBtn').setAttribute('aria-expanded', $('guidePanel').hidden ? 'false' : 'true');
  }

  function renderQuestion() {
    const c = state.current;
    $('promptText').textContent = c.prompt;
    if (state.task === 1) c.render($('chartArea'));
    else $('chartArea').innerHTML = `<span class="band-tag">${esc(c.title)}${c.topic ? ' · ' + esc(c.topic) : ''}</span>`;
    $('modelPanel').hidden = true;
    renderBankCount();
  }

  function renderModePills() {
    $('modePills').innerHTML = MODES[state.task].map(([v, l]) => `<button class="pill ${v === state.mode ? 'active' : ''}" data-mode="${v}" aria-pressed="${v === state.mode}">${l}</button>`).join('');
  }
  // Changing what you practise keeps what you have typed: the question is the
  // same, only the target (and the model answer for it) changes.
  $('modePills').addEventListener('click', (e) => {
    const p = e.target.closest('.pill');
    if (!p || p.dataset.mode === state.mode) return;
    state.mode = p.dataset.mode;
    state.model = null;
    $('modelPanel').hidden = true;
    renderModePills();
    showTimer();
    updateRubric();
    if (state.dirty) saveDraft();
  });
  $('kindSelect').addEventListener('change', (e) => {
    if (!okToLeaveDraft()) { e.target.value = state.kind; return; }
    state.kind = e.target.value;
    newTask();
  });
  $('newTaskBtn').addEventListener('click', () => { if (okToLeaveDraft()) newTask(); });

  function newTask() {
    clearDraft();
    state.model = null;
    if (state.task === 1) {
      state.current = generateTask1(state.kind, pickFresh);
    } else {
      const q = pickFresh(poolFor(2, state.kind));
      state.current = { id: q.id, type: q.type, title: TASK2_TYPES[q.type], topic: q.topic, s: q.s, q: q.q, para: q.para, prompt: q.q, rubric: T2_RUBRIC };
    }
    renderQuestion();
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
  const countWords = (t) => t.trim().split(/\s+/).filter(Boolean).length;
  function resetEditor() {
    essay.value = '';
    state.dirty = false;
    stopTimer();
    state.timer.start = null;
    showTimer();
    updateWords();
    $('practiceError').hidden = true;
  }
  function updateWords() { $('wordCount').textContent = countWords(essay.value); }
  essay.addEventListener('input', () => {
    state.dirty = true;
    updateWords();
    $('practiceError').hidden = true;
    if (!state.timer.start && essay.value.trim()) startTimer();
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 600);
  });
  window.addEventListener('pagehide', saveDraft);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveDraft(); });

  // The clock runs from the first word. It can be stopped (while the AI is
  // marking) and picked up again without losing the time already used.
  function startTimer() {
    if (!state.timer.start) state.timer.start = Date.now();
    clearInterval(state.timer.int);
    state.timer.int = setInterval(showTimer, 1000);
    showTimer();
  }
  function stopTimer() { clearInterval(state.timer.int); state.timer.int = null; }
  function showTimer() {
    const t = $('timer');
    const el = state.timer.start ? Math.floor((Date.now() - state.timer.start) / 1000) : 0;
    if (state.mode === 'full') {
      const left = TIME_LIMIT[state.task] - el;
      t.textContent = (left < 0 ? '-' : '') + fmtTime(Math.abs(left));
      t.className = 'timer' + (left < 0 ? ' over' : left < 300 ? ' warn' : '');
    } else {
      t.textContent = fmtTime(el);
      t.className = 'timer';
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
    const text = essay.value.trim();
    if (countWords(text) < 10) { showErr('Write at least a few sentences first.'); return; }
    const running = !!state.timer.int;
    stopTimer();
    busy(true, 'Examining your writing… (20-40 seconds)');
    let result;
    try {
      result = await AI.call(payload('grade'));
      if (!result || !result.scores || result.overall == null) throw new Error('The AI reply was incomplete. Please try again.');
    } catch (e) {
      busy(false);
      if (running) startTimer();            // nothing was marked — the clock carries on
      showErr(e.message);
      return;
    }
    state.result = result;
    state.resultEssay = text;
    state.resultBand = state.band;
    state.model = null;
    state.returnTo = 'practice';
    state.dirty = false;
    clearTimeout(draftTimer);
    clearDraft();
    markAnswered(state.current.id);
    saveAttempt();
    busy(false);
    showResults();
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
  function showErr(m) {
    const el = $('practiceError');
    el.innerHTML = ico('alert') + esc(m);
    el.hidden = false;
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ───────── results ───────── */
  const fmtScore = (v) => { const n = Number(v); return Number.isFinite(n) ? n.toFixed(1) : '–'; };
  function showResults() {
    const r = state.result;
    const s = r.scores || {};
    const old = !!state.current.stub;             // saved before questions were stored with answers
    $('scoreRow').innerHTML = [
      [CRIT[state.task], s.c1], ['Coherence & Cohesion', s.c2], ['Lexical Resource', s.c3], ['Grammar', s.c4],
    ].map(([k, v], i) => `<div class="score c${i + 1}"><div class="v">${fmtScore(v)}</div><div class="k">${k}</div></div>`).join('')
      + `<div class="score overall"><div class="v">${fmtScore(r.overall)}</div><div class="k">Overall · target ${fmtBand(state.resultBand || state.band)}</div></div>`;
    $('resSummary').textContent = r.summary || '';
    const da = $('resData');
    if (r.data_accuracy) { da.innerHTML = ico('chart') + '<span>Data check — ' + esc(r.data_accuracy) + '</span>'; da.hidden = false; da.classList.toggle('bad', /wrong|incorrect|inaccura|error/i.test(r.data_accuracy)); } else da.hidden = true;
    $('resStrengths').innerHTML = (r.strengths || []).map((x) => `<li>${esc(x)}</li>`).join('');
    $('resImprovements').innerHTML = (r.improvements || []).map((i) => `<div class="imp"><b>${esc(i.issue)}</b><div class="ex">"${esc(i.example)}"</div><div class="fx">→ ${esc(i.fix)}</div></div>`).join('');
    $('cmpOriginal').textContent = state.resultEssay;
    $('cmpRewrite').textContent = r.rewrite || '';
    $('resChanges').innerHTML = (r.changes || []).map((c) => `<div class="chg"><span class="o">${esc(c.original)}</span> → <span class="n">${esc(c.improved)}</span><span class="w">${esc(c.why)}</span></div>`).join('');
    $('resModel').innerHTML = old
      ? '<p class="muted">This answer was saved before the question bank was replaced, so its chart is no longer available. Your feedback above is complete.</p>'
      : `<button class="btn btn-secondary btn-big" id="loadModelBtn">${ico('book')}Load model answer</button>`;
    if (state.model && !old) renderModel($('resModel'), state.model);
    $('tryAgainBtn').hidden = old;
    $('backLabel').textContent = state.returnTo === 'history' ? 'Back to history' : 'Back to writing';
    $('view-results').dataset.task = state.task;
    switchTab('feedback');
    go('results');
  }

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
    if (!e.target.closest('#loadModelBtn')) return;
    busy(true, 'Writing a model answer at your level…');
    try {
      state.model = await AI.call(payload('model'));
      renderModel($('resModel'), state.model);
    } catch (err) {
      const old = $('resModel').querySelector('.error');
      if (old) old.remove();
      $('resModel').insertAdjacentHTML('beforeend', `<p class="error" role="alert">${ico('alert')}${esc(err.message)}</p>`);
    }
    busy(false);
  });

  $('backToPractice').addEventListener('click', () => go(state.returnTo === 'history' ? 'history' : 'practice'));

  // "Improve & resubmit". Straight after marking, the writing view still holds
  // this question and this text. From the history list it has to be rebuilt.
  $('tryAgainBtn').addEventListener('click', () => {
    if (state.returnTo === 'history') {
      if (!okToLeaveDraft()) return;
      clearDraft();
      state.kind = 'any';
      mountPractice();
      renderQuestion();
      resetEditor();
      essay.value = state.resultEssay;
      updateWords();
      updateRubric();
      state.returnTo = 'practice';
    }
    go('practice');
    essay.focus();
  });
  $('newFromResults').addEventListener('click', () => {
    if (!okToLeaveDraft()) return;
    if (state.returnTo === 'history') return startTask(state.task);
    newTask();                                   // same task, same mode, same filter
    go('practice');
  });

  function renderModel(el, m) {
    el.innerHTML = `<span class="band-tag">Band ${fmtScore(m.band)} model — one step above your target</span>
      <div class="model-text">${esc(m.model_answer)}</div>
      <h3>How it is organised</h3><ul>${(m.structure_notes || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <h3>Useful vocabulary</h3><div class="vocab">${(m.vocabulary || []).map((v) => `<div><b>${esc(v.phrase)}</b><i>${esc(v.meaning)}</i>${esc(v.example)}</div>`).join('')}</div>`;
  }

  /* ───────── history ───────── */
  function loadHist() {
    try { const h = JSON.parse(localStorage.getItem(LS_HIST)); return Array.isArray(h) ? h.filter((a) => a && a.result) : []; } catch { return []; }
  }
  const questionOf = (cur, task) => task === 1
    ? { chart: serializeTask1(cur) }
    : { q: { id: cur.id, type: cur.type, title: cur.title, topic: cur.topic, s: cur.s, para: cur.para, q: cur.q } };
  // The marking has been paid for by the time this runs, so it must not be
  // able to stop the result from appearing: if storage is full, older answers
  // make room, and if it still fails the result is simply not kept.
  function saveAttempt() {
    const h = loadHist();
    h.unshift({
      id: Date.now(), date: new Date().toISOString(), task: state.task, mode: state.mode, band: state.band,
      prompt: state.current.prompt, essay: state.resultEssay, result: state.result,
      ...questionOf(state.current, state.task),
    });
    for (const keep of [100, 50, 20, 5]) {
      try { localStorage.setItem(LS_HIST, JSON.stringify(h.slice(0, keep))); return; } catch { /* try with fewer */ }
    }
  }
  function renderHistory() {
    const h = loadHist();
    $('historyList').innerHTML = h.length ? h.map((a) => `
      <button class="hist" data-id="${a.id}">
        <span><span class="t"><i class="dot t${a.task === 2 ? 2 : 1}"></i>Task ${a.task} · ${esc(labelMode(a.task, a.mode))}</span><span class="m">${new Date(a.date).toLocaleString()} · ${esc(String(a.prompt || '').slice(0, 90))}…</span></span>
        <span class="b">${fmtScore(a.result.overall)}</span>
      </button>`).join('') : '<p class="muted">No attempts yet.</p>';
    $('clearHistory').hidden = !h.length;
  }
  const labelMode = (t, m) => ((MODES[t] || []).find(([v]) => v === m) || [])[1] || m;
  $('historyList').addEventListener('click', (e) => {
    const row = e.target.closest('.hist');
    if (!row) return;
    const a = loadHist().find((x) => x.id === Number(row.dataset.id));
    if (!a) return;
    // Anything half-written belongs to the question that is about to leave
    // the screen: store it now, under that question.
    saveDraft();
    state.dirty = false;
    let cur = null;
    if (a.task === 1 && a.chart) cur = restoreTask1(a.chart);
    else if (a.task === 2 && a.q) cur = { ...a.q, prompt: a.q.q || a.prompt, rubric: T2_RUBRIC };
    state.task = a.task === 2 ? 2 : 1;
    state.mode = (MODES[state.task].find(([v]) => v === a.mode) || ['full'])[0];
    state.current = cur || { prompt: a.prompt, rubric: '', describe: () => '', title: '', stub: true };
    state.result = a.result;
    state.resultEssay = a.essay || '';
    state.resultBand = a.band;
    state.model = null;
    state.returnTo = 'history';
    showResults();
  });
  $('clearHistory').addEventListener('click', () => {
    if (!confirm('Delete all saved answers and your progress chart? This cannot be undone.')) return;
    localStorage.removeItem(LS_HIST);
    renderHistory();
    renderProgress();
  });

  /* ───────── draft autosave ─────────
     Losing half an essay to a closed tab is the worst thing this app could do,
     so the answer is written to disk as it is typed. Only text that was typed
     and not yet marked counts (state.dirty): a marked essay, or an old answer
     opened from the history, is never turned back into a draft. */
  let draftTimer = null;
  function saveDraft() {
    clearTimeout(draftTimer);
    if (!state.dirty || !state.current || state.current.stub) return;
    const text = essay.value;
    if (!text.trim()) { clearDraft(); return; }
    const d = {
      at: Date.now(),
      task: state.task,
      mode: state.mode,
      kind: state.kind,
      band: state.band,
      text,
      elapsed: state.timer.start ? Math.floor((Date.now() - state.timer.start) / 1000) : 0,
      prompt: state.current.prompt,
      ...questionOf(state.current, state.task),
    };
    try { localStorage.setItem(LS_DRAFT, JSON.stringify(d)); } catch { /* quota — nothing we can do */ }
  }
  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(LS_DRAFT));
      if (!d || !d.text || !d.text.trim()) return null;
      d.words = countWords(d.text);
      return d;
    } catch { return null; }
  }
  function clearDraft() { clearTimeout(draftTimer); localStorage.removeItem(LS_DRAFT); }

  // Asked before anything replaces the question on screen. A few words are
  // not worth a dialog; a real answer is.
  function okToLeaveDraft() {
    saveDraft();
    const d = loadDraft();
    if (!d || d.words < 12) return true;
    return confirm(`You have an unfinished Task ${d.task} answer (${d.words} words).\n\nStart something new and delete it?`);
  }

  function resumeDraft() {
    const d = loadDraft();
    if (!d) return false;
    let cur = null;
    if (d.task === 1 && d.chart) cur = restoreTask1(d.chart);
    else if (d.task === 2 && d.q) cur = { ...d.q, prompt: d.q.q || d.prompt, rubric: T2_RUBRIC };
    if (!cur) { clearDraft(); return false; }           // question no longer in the bank

    state.task = d.task === 2 ? 2 : 1;
    state.mode = (MODES[state.task].find(([v]) => v === d.mode) || ['full'])[0];
    state.kind = (state.task === 1 ? KINDS1 : KINDS2).some(([v]) => v === d.kind) ? d.kind : 'any';
    state.current = cur;
    state.model = null;
    mountPractice();
    renderQuestion();
    resetEditor();
    essay.value = d.text;
    state.dirty = true;
    updateWords();
    updateRubric();
    if (d.elapsed > 0) { state.timer.start = Date.now() - d.elapsed * 1000; startTimer(); }
    go('practice');
    return true;
  }

  const ago = (ts) => {
    const d = Math.floor((Date.now() - ts) / 86400000);
    return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
  };

  /* ───────── home ───────── */
  function renderHome() {
    const d = loadDraft();
    const bar = $('resumeBar');
    bar.hidden = !d;
    if (d) {
      $('resumeTitle').textContent = `Continue your Task ${d.task} answer`;
      $('resumeMeta').textContent = `${d.words} word${d.words === 1 ? '' : 's'} · ${ago(d.at)}`;
    }
    const left = (task) => { const p = poolFor(task, 'any'); return `${p.length} questions · ${p.filter((x) => seen[x.id] && seen[x.id][1]).length} answered`; };
    $('tileCount1').textContent = left(1);
    $('tileCount2').textContent = left(2);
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
    const bands = h.map((a) => Number(a.result.overall)).filter((n) => Number.isFinite(n));
    if (!bands.length) { card.hidden = true; return; }
    card.hidden = false;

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
        <div class="prog-stat"><b>${h.length}</b><i>answer${h.length === 1 ? '' : 's'} written</i></div>
        ${bands.length > 1 ? `<div class="prog-stat"><b class="${delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : ''}">${delta > 0 ? '+' : ''}${delta.toFixed(1)}</b><i>since your first</i></div>` : ''}
      </div>
      ${bands.length > 1 ? sparkline(bands) : ''}
      ${weakest ? `<p class="prog-note">${ico('target')}<span>Your weakest criterion is <b>${esc(CRIT_NAMES[weakest.k])}</b>, averaging ${weakest.v.toFixed(1)}. Working on this will raise your overall band fastest.</span></p>` : ''}
      ${top.length ? `<div class="g-label" style="margin-top:14px">Most frequent issues</div>
        <ul class="prog-errors">${top.map(([name, c]) => `<li><span>${esc(name)}</span><b>${c} time${c === 1 ? '' : 's'}</b></li>`).join('')}</ul>` : ''}`;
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
      <line class="spark-dot" x1="${last[0]}" y1="${last[1]}" x2="${last[0]}" y2="${last[1]}" />
    </svg>`;
  }

  /* ───────── init ───────── */
  $('demoNote').hidden = !AI.isDemo();
  renderHome();
})();
