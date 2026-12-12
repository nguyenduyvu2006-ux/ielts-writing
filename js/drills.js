/* IELTS Writing Lab — short drills that score themselves as you type.
 * No points, no streaks, no badges. The feedback is the reward:
 * everything measurable is checked locally, per keystroke, for free.
 * Only the optional "ask AI" button in the paraphrase drill costs anything.
 */
(function () {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const ico = (n) => `<svg class="icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const band = () => Number(localStorage.getItem('iwl_band')) || 6.5;
  // "180 thousands" is wrong inside a sentence, even though the axis says "thousands"
  const UNIT_WORD = { thousands: 'thousand', millions: 'million', billions: 'billion' };
  function fmtUnit(v, unit) {
    if (!unit) return String(v);
    if (unit === '%') return v + '%';
    let u = unit.trim();
    const dollar = u.startsWith('$');
    if (dollar) u = u.slice(1).trim();
    u = UNIT_WORD[u] || u;
    return (dollar ? '$' : '') + v + (u ? ' ' + u : '');
  }

  /* ───────── word helpers ───────── */
  const FUNCTION_WORDS = new Set(['a','an','the','of','in','on','at','to','for','and','or','but','so','if','as','is','are','was','were','be','been','being','by','with','from','that','this','these','those','it','its','their','there','has','have','had','do','does','did','not','than','then','over','under','about','into','during','while','whereas','also','both','each','per','out','up','down','more','most','less','least','very','much','many','some','any','all','no','nor','such','only','own','same','too','which','who','whose','when','where','how','what','they','them','he','she','his','her','we','our','you','your','i','my','me','will','would','can','could','may','might','should','must','shall']);

  const stem = (w) => w
    .replace(/ies$/, 'y')
    .replace(/(sses|shes|ches|xes)$/, (m) => m.slice(0, -2))
    .replace(/([^s])s$/, '$1')
    .replace(/ied$/, 'y')
    .replace(/(ing|ed)$/, '');

  /* Numbers, years and proper nouns can't be paraphrased — don't count them. */
  const isFixed = (raw, i) => /^\d/.test(raw) || (i > 0 && /^[A-Z]/.test(raw));

  function contentWords(text) {
    const raw = text.match(/[A-Za-z0-9'’%-]+/g) || [];
    const out = [];
    raw.forEach((w, i) => {
      const low = w.toLowerCase();
      if (FUNCTION_WORDS.has(low) || isFixed(w, i) || low.length < 3) return;
      out.push({ raw: w, low, stem: stem(low) });
    });
    return out;
  }

  /* ───────── 1. PARAPHRASE ───────── */
  function paraphraseSources() {
    const t1 = TASK1_BANK.map((s) => ({
      kind: 'Task 1 · opening sentence',
      text: `The ${s.type === 'pie' ? 'pie charts show' : s.type === 'table' ? 'table shows' : s.type === 'line' ? 'line graph shows' : 'bar chart shows'} the ${s.title.charAt(0).toLowerCase() + s.title.slice(1)}.`,
      model: s.para,
      type: s.type,
    }));
    const t2 = TASK2_BANK.map((q) => ({
      kind: 'Task 2 · essay question',
      text: q.q.split(/(?<=\.)\s+/)[0],
      model: q.para,
      type: 'essay',
    }));
    return t1.concat(t2);
  }

  function overlap(source, attempt) {
    const src = contentWords(source);
    const att = contentWords(attempt);
    const srcStems = new Set(src.map((w) => w.stem));
    const copied = [];
    const seen = new Set();
    att.forEach((w) => {
      if (srcStems.has(w.stem) && !seen.has(w.stem)) { seen.add(w.stem); copied.push(w.raw); }
    });
    const total = new Set(att.map((w) => w.stem)).size;
    return {
      copied,
      pct: total ? Math.round((copied.length / total) * 100) : 0,
      attemptLen: att.length,
      sourceLen: src.length,
    };
  }

  function mountParaphrase(el) {
    let source = pick(paraphraseSources());

    const draw = () => {
      el.innerHTML = `
        <div class="drill-head">
          <span class="drill-kind">${esc(source.kind)}</span>
          <button class="btn btn-ghost" data-act="skip">${ico('refresh')}Another</button>
        </div>
        <blockquote class="drill-source">${esc(source.text)}</blockquote>
        <label class="drill-label" for="paraInput">Rewrite it in your own words</label>
        <textarea id="paraInput" class="drill-input" rows="3" placeholder="The chart illustrates…" aria-describedby="paraNote"></textarea>

        <div class="meter">
          <div class="meter-head">
            <span class="meter-title">Words carried over from the prompt</span>
            <span class="meter-val" id="paraPct">—</span>
          </div>
          <div class="meter-track"><div class="meter-fill" id="paraFill"></div></div>
          <p class="meter-note" id="paraNote">Start typing — this updates as you go.</p>
          <div class="chiplist" id="paraCopied"></div>
        </div>

        <div class="drill-actions">
          <button class="btn btn-secondary" data-act="ai">${ico('spark')}Ask AI to check</button>
          <button class="btn btn-ghost" data-act="reveal">${ico('book')}Show a model</button>
        </div>
        <div id="paraOut"></div>`;

      const input = el.querySelector('#paraInput');
      const fill = el.querySelector('#paraFill');
      const pctEl = el.querySelector('#paraPct');
      const note = el.querySelector('#paraNote');
      const chips = el.querySelector('#paraCopied');

      const update = () => {
        const v = input.value.trim();
        if (!v) {
          fill.style.width = '0%';
          fill.className = 'meter-fill';
          pctEl.textContent = '—';
          pctEl.className = 'meter-val';
          note.textContent = 'Start typing — this updates as you go.';
          chips.innerHTML = '';
          return;
        }
        const r = overlap(source.text, v);
        const tier = r.pct <= 25 ? 'good' : r.pct <= 50 ? 'warn' : 'bad';
        fill.style.width = Math.min(100, Math.max(4, r.pct)) + '%';
        fill.className = 'meter-fill is-' + tier;
        pctEl.textContent = r.pct + '%';
        pctEl.className = 'meter-val is-' + tier;
        note.textContent =
          r.attemptLen < r.sourceLen * 0.55 ? 'A little short — you may have dropped something. Keep all the information.'
          : tier === 'good' ? 'Good. Almost nothing carried over from the prompt.'
          : tier === 'warn' ? 'Still reusing a fair amount. Try changing word forms, or reordering the clauses.'
          : 'Too much copied — the examiner does not credit these words.';
        chips.innerHTML = r.copied.length
          ? `<span class="chiplist-label">Reused</span>` + r.copied.slice(0, 10).map((w) => `<span class="chip is-${tier}">${esc(w)}</span>`).join('')
          : '';
      };

      input.addEventListener('input', update);
      input.focus();

      el.querySelector('[data-act="skip"]').addEventListener('click', () => {
        source = pick(paraphraseSources());
        draw();
      });

      el.querySelector('[data-act="reveal"]').addEventListener('click', (e) => {
        const verb = source.type === 'essay' ? '' : pick(['illustrates', 'compares', 'gives information about']);
        const model = source.type === 'essay'
          ? source.model
          : `The ${source.type === 'pie' ? 'pie charts' : source.type === 'table' ? 'table' : source.type === 'line' ? 'line graph' : 'bar chart'} ${verb} ${source.model}.`;
        el.querySelector('#paraOut').innerHTML = `
          <div class="drill-tip">${ico('book')}<div>
            <blockquote class="g-ex">${esc(model)}</blockquote>
            <p class="muted">Three techniques at work here: change the verb (<i>shows → illustrates / compares</i>), change the word form (<i>spending → how much was spent</i>), and reorder the clauses.</p>
          </div></div>`;
        e.currentTarget.disabled = true;
      });

      el.querySelector('[data-act="ai"]').addEventListener('click', async (e) => {
        const v = el.querySelector('#paraInput').value.trim();
        const out = el.querySelector('#paraOut');
        if (v.split(/\s+/).filter(Boolean).length < 4) {
          out.innerHTML = `<p class="error">${ico('alert')}Write a few more words first.</p>`;
          return;
        }
        const btn = e.currentTarget;
        btn.disabled = true;
        out.innerHTML = `<p class="muted drill-loading">Asking the AI…</p>`;
        try {
          const r = await AI.call({ action: 'paraphrase', targetBand: band(), source: source.text, attempt: v });
          out.innerHTML = renderParaAI(r);
        } catch (err) {
          const stale = /unknown action/i.test(err.message);
          out.innerHTML = `<p class="error">${ico('alert')}${esc(stale
            ? 'The AI check needs the updated ielts-ai function deployed in Supabase. The meter above still works without it.'
            : err.message)}</p>`;
        }
        btn.disabled = false;
      });
    };

    draw();
  }

  function renderParaAI(r) {
    return `<div class="drill-result">
      <div class="verdict ${r.meaning_kept ? 'is-good' : 'is-bad'}">${ico(r.meaning_kept ? 'check' : 'alert')}<span>${esc(r.verdict)}</span></div>
      ${(r.issues || []).length ? `<ul class="drill-issues">${r.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
      ${(r.techniques_used || []).length ? `<div class="g-label">Techniques you used</div><div class="chiplist">${r.techniques_used.map((t) => `<span class="chip is-good">${esc(t)}</span>`).join('')}</div>` : ''}
      ${(r.techniques_missing || []).length ? `<div class="g-label" style="margin-top:12px">You could also use</div><div class="chiplist">${r.techniques_missing.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
      ${(r.models || []).length ? `<div class="g-label" style="margin-top:12px">Model answers</div>${r.models.map((m) => `<blockquote class="g-ex">${esc(m)}</blockquote>`).join('')}` : ''}
    </div>`;
  }

  /* ───────── 2. DATA SENTENCE ───────── */
  const TREND_VERBS = ['rose','rise','risen','rising','increase','increased','increasing','grew','grow','grown','climbed','climb','fell','fall','fallen','falling','declined','decline','dropped','drop','decreased','decrease','sank','plunged','remained','stayed','stabilised','stabilized','levelled','leveled','fluctuated','peaked','recovered','soared','dipped','rocketed'];
  const TREND_ADVERBS = ['sharply','steadily','gradually','dramatically','slightly','significantly','marginally','considerably','rapidly','steeply','moderately','substantially','slowly','noticeably','markedly'];

  function makeDataTask() {
    for (let i = 0; i < 60; i++) {
      const t = generateTask1(pick(['line', 'bar', 'table']));
      const d = t.data;
      if (!d || !d.series || !d.cats) continue;
      const years = d.cats.every((c) => /^\d{4}$/.test(String(c)));
      if (!years) continue;
      const s = pick(d.series);
      if (!s.values || s.values.length < 2) continue;
      const a = s.values[0], b = s.values[s.values.length - 1];
      if (a === b) continue;
      return {
        subject: s.name,
        unit: d.unit,
        a, b,
        yearA: d.cats[0],
        yearB: d.cats[d.cats.length - 1],
        topic: t.title,
        up: b > a,
        size: Math.abs(b - a) / Math.max(a, b),
      };
    }
    return { subject: 'Thailand', unit: 'millions', a: 12, b: 38, yearA: 1995, yearB: 2020, topic: 'Number of international tourists visiting three countries', up: true, size: 0.68 };
  }

  function mountData(el) {
    let task = makeDataTask();

    const draw = () => {
      const fmt = (v) => fmtUnit(v, task.unit);
      el.innerHTML = `
        <div class="drill-head">
          <span class="drill-kind">Task 1 · describing data</span>
          <button class="btn btn-ghost" data-act="skip">${ico('refresh')}New numbers</button>
        </div>
        <p class="muted drill-topic">${esc(task.topic)}</p>
        <div class="datacard">
          <span class="datacard-name">${esc(task.subject)}</span>
          <div class="datacard-row">
            <span class="datapoint"><b>${esc(fmt(task.a))}</b><i>${esc(task.yearA)}</i></span>
            <span class="datacard-arrow" aria-hidden="true">→</span>
            <span class="datapoint"><b>${esc(fmt(task.b))}</b><i>${esc(task.yearB)}</i></span>
          </div>
        </div>
        <label class="drill-label" for="dataInput">Write ONE sentence describing this change</label>
        <textarea id="dataInput" class="drill-input" rows="3" placeholder="The figure for… rose steadily from… to…"></textarea>
        <ul class="checklist" id="dataChecks"></ul>
        <div id="dataOut"></div>`;

      const input = el.querySelector('#dataInput');
      const list = el.querySelector('#dataChecks');
      const out = el.querySelector('#dataOut');

      const CHECKS = [
        { label: `Has the first figure (${fmt(task.a)})`, test: (v) => new RegExp('(^|[^\\d.])' + task.a + '([^\\d]|$)').test(v) },
        { label: `Has the last figure (${fmt(task.b)})`, test: (v) => new RegExp('(^|[^\\d.])' + task.b + '([^\\d]|$)').test(v) },
        { label: 'Has a year', test: (v) => new RegExp('\\b(' + task.yearA + '|' + task.yearB + ')\\b').test(v) },
        { label: 'Uses a trend verb', test: (v) => TREND_VERBS.some((w) => new RegExp('\\b' + w + '\\b', 'i').test(v)) },
        { label: 'Has an adverb of degree (steadily, sharply…)', test: (v) => TREND_ADVERBS.some((w) => new RegExp('\\b' + w + '\\b', 'i').test(v)) },
        { label: 'Stays within one sentence', test: (v) => (v.match(/[.!?](\s|$)/g) || []).length <= 1 },
      ];

      const models = () => {
        const adv = task.size > 0.5 ? 'dramatically' : task.size > 0.25 ? 'significantly' : 'steadily';
        const noun = adv === 'dramatically' ? 'a dramatic' : adv === 'significantly' ? 'a significant' : 'a steady';
        return [
          `The figure for ${task.subject} ${task.up ? 'rose' : 'fell'} ${adv} from ${fmt(task.a)} in ${task.yearA} to ${fmt(task.b)} in ${task.yearB}.`,
          `There was ${noun} ${task.up ? 'increase' : 'decrease'} in ${task.subject}, from ${fmt(task.a)} in ${task.yearA} to ${fmt(task.b)} in ${task.yearB}.`,
          `${task.subject} saw its figure ${task.up ? 'climb' : 'drop'} from ${fmt(task.a)} to ${fmt(task.b)} over the ${task.yearB - task.yearA}-year period.`,
        ].map((l) => `<blockquote class="g-ex">${esc(l)}</blockquote>`).join('');
      };

      let wasDone = false;
      const update = () => {
        const v = input.value.trim();
        const states = CHECKS.map((c) => ({ label: c.label, ok: v ? c.test(v) : false }));
        list.innerHTML = states.map((c) =>
          `<li class="${c.ok ? 'is-ok' : ''}">${ico(c.ok ? 'check' : 'x')}<span>${esc(c.label)}</span></li>`).join('');
        const done = states.every((c) => c.ok);
        if (done && !wasDone) {
          out.innerHTML = `<div class="drill-win">${ico('check')}<div><b>All six.</b> Other ways to say the same thing:</div></div>` + models();
        } else if (!done) {
          out.innerHTML = '';
        }
        wasDone = done;
      };

      input.addEventListener('input', update);
      update();
      input.focus();
      el.querySelector('[data-act="skip"]').addEventListener('click', () => { task = makeDataTask(); draw(); });
    };

    draw();
  }

  /* ───────── 3. BAND QUIZ ───────── */
  function mountQuiz(el) {
    let pool = [];
    let item = null;

    const next = () => {
      if (!pool.length) pool = QUIZ_BANK.slice().sort(() => Math.random() - 0.5);
      item = pool.pop();
      const flip = Math.random() < 0.5;
      const opts = flip ? [item.worse, item.better] : [item.better, item.worse];
      const betterIndex = flip ? 1 : 0;
      el.innerHTML = `
        <div class="drill-head"><span class="drill-kind">${esc(item.focus)}</span></div>
        <p class="drill-label">Which sentence is the higher band?</p>
        <div class="quiz-opts">
          ${opts.map((o, i) => `<button class="quiz-opt" data-i="${i}"><span class="quiz-tag">${i === 0 ? 'A' : 'B'}</span><span>${esc(o)}</span></button>`).join('')}
        </div>
        <div id="quizOut"></div>`;
      el.querySelectorAll('.quiz-opt').forEach((b) =>
        b.addEventListener('click', () => answer(Number(b.dataset.i), betterIndex)));
    };

    const answer = (chosen, betterIndex) => {
      const right = chosen === betterIndex;
      el.querySelectorAll('.quiz-opt').forEach((b) => {
        const i = Number(b.dataset.i);
        b.disabled = true;
        b.classList.add(i === betterIndex ? 'is-right' : 'is-wrong');
      });
      el.querySelector('#quizOut').innerHTML = `
        <div class="drill-${right ? 'win' : 'miss'}">${ico(right ? 'check' : 'alert')}<div><b>${right ? 'Correct.' : 'Not quite.'}</b> ${esc(item.why)}</div></div>
        <button class="btn btn-primary" id="quizNext">Next</button>`;
      const nb = el.querySelector('#quizNext');
      nb.addEventListener('click', next);
      nb.focus();
    };

    next();
  }

  /* ───────── registry ───────── */
  const DRILLS = [
    { id: 'paraphrase', name: 'Rewrite the prompt', icon: 'pen',
      desc: 'Counts, as you type, how much of the prompt you are still reusing.', cost: 'Free · AI check optional', mount: mountParaphrase },
    { id: 'data', name: 'Describe the data', icon: 'chart',
      desc: 'Two real figures from a chart. Six checks tick themselves as you type.', cost: 'Free', mount: mountData },
    { id: 'quiz', name: 'Spot the band', icon: 'target',
      desc: 'Two versions of one sentence — pick the better band and see why.', cost: 'Free', mount: mountQuiz },
  ];

  window.Drills = {
    list: () => DRILLS,
    mount(id, el) {
      const d = DRILLS.find((x) => x.id === id);
      if (!d) return null;
      d.mount(el);
      return d;
    },
  };
})();
