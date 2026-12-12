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

  /* ───────── no repeats ─────────
     Everything a drill hands out comes from a shuffled deck: nothing is seen
     twice until the whole deck has been dealt. */
  function deck(make) {
    let cards = [];
    return () => {
      if (!cards.length) cards = make().slice().sort(() => Math.random() - 0.5);
      return cards.pop();
    };
  }
  const usedCharts = new Set();
  function freshChart(kinds) {
    const kind = pick(kinds);
    return generateTask1(kind, (pool) => {
      let left = pool.filter((x) => !usedCharts.has(x.id));
      if (!left.length) { pool.forEach((x) => usedCharts.delete(x.id)); left = pool; }
      const scn = pick(left);
      usedCharts.add(scn.id);
      return scn;
    });
  }

  /* ───────── 1. PARAPHRASE ───────── */
  const FIGURE = { pie: 'pie charts', table: 'table', line: 'line graph', bar: 'bar chart', mixed: 'chart' };
  function paraphraseSources() {
    const t1 = TASK1_BANK.map((s) => ({
      kind: 'Task 1 · opening sentence',
      text: `The ${FIGURE[s.type] || 'chart'} ${s.type === 'pie' ? 'show' : 'shows'} the ${s.title.charAt(0).toLowerCase() + s.title.slice(1)}.`,
      model: s.para,
      type: s.type,
    }));
    const t2 = TASK2_BANK.map((q) => ({
      kind: 'Task 2 · essay question',
      text: q.s || q.q,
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

  const nextSource = deck(paraphraseSources);   // one deck for the whole visit, not one per opening

  function mountParaphrase(el) {
    let source = nextSource();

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
        source = nextSource();
        draw();
      });

      el.querySelector('[data-act="reveal"]').addEventListener('click', (e) => {
        const verb = source.type === 'essay' ? '' : pick(['illustrates', 'compares', 'gives information about']);
        const model = source.type === 'essay'
          ? source.model
          : `The ${FIGURE[source.type] || 'chart'} ${source.type === 'pie' ? verb.replace(/s( |$)/, '$1') : verb} ${source.model}.`;
        el.querySelector('#paraOut').innerHTML = `
          <div class="drill-tip">${ico('book')}<div>
            <blockquote class="g-ex">${esc(model)}</blockquote>
            <p class="muted">${source.type === 'essay'
              ? 'Techniques at work here: swap the reporting phrase (<i>some people believe → it is sometimes argued</i>), replace key nouns with synonyms, and change the grammar (active ↔ passive, noun ↔ verb).'
              : 'Three techniques at work here: change the verb (<i>shows → illustrates / compares</i>), change the word form (<i>the number of → how many</i>), and reorder the clauses.'}</p>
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


  /* ───────── reading quantities the way a human writes them ─────────
     A learner who writes "almost a quarter" for 24% is writing BETTER
     English than one who writes "24%". The checker must not punish that. */
  const WORD_NUM = {
    zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10,
    eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17,
    eighteen:18, nineteen:19, twenty:20, thirty:30, forty:40, fifty:50, sixty:60,
    seventy:70, eighty:80, ninety:90, hundred:100,
  };
  // proportions, as a percentage — only meaningful when the unit is %
  const FRACTION = {
    'half':50, 'a half':50, 'one half':50,
    'a third':33.3, 'one third':33.3, 'two thirds':66.7,
    'a quarter':25, 'one quarter':25, 'three quarters':75, 'two quarters':50,
    'a fifth':20, 'one fifth':20, 'two fifths':40, 'three fifths':60, 'four fifths':80,
    'a sixth':16.7, 'an eighth':12.5, 'a tenth':10, 'three tenths':30, 'seven tenths':70,
    'nine tenths':90, 'a twentieth':5,
  };
  const HEDGE = /(almost|nearly|around|about|approximately|roughly|just under|just below|slightly under|a little under|just over|just above|slightly over|a little over|close to|in the region of|in excess of|more than|over|under|some)\s*$/i;

  function wordsToNumber(str) {
    const parts = str.toLowerCase().replace(/-/g, ' ').split(/\s+/).filter(Boolean);
    let total = 0, ok = false;
    for (const w of parts) {
      if (WORD_NUM[w] === undefined) return null;
      ok = true;
      total = w === 'hundred' ? Math.max(total, 1) * 100 : total + WORD_NUM[w];
    }
    return ok ? total : null;
  }

  /* Every quantity the sentence mentions, with whether it was hedged. */
  function findQuantities(text, unit) {
    const out = [];
    const push = (value, hedged) => { if (value != null && !Number.isNaN(value)) out.push({ value, hedged }); };
    const hedgedBefore = (i) => HEDGE.test(text.slice(Math.max(0, i - 22), i));

    // digits
    const re = /(\d[\d,]*(?:\.\d+)?)/g;
    let m;
    while ((m = re.exec(text))) {
      const v = Number(m[1].replace(/,/g, ''));
      push(v, hedgedBefore(m.index));
    }
    // number words ("twenty-four", "fifty two"). Built from the table so a
    // compound can never straddle an ordinary word and lose its first half.
    const ONES = 'one|two|three|four|five|six|seven|eight|nine';
    const TEENS = 'ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen';
    const TENS = 'twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety';
    const wre = new RegExp(`\\b(?:(?:${TENS})(?:[- ](?:${ONES}))?|${TEENS}|${ONES}|hundred)\\b`, 'gi');
    while ((m = wre.exec(text))) {
      const v = wordsToNumber(m[0]);
      if (v !== null) push(v, hedgedBefore(m.index));
    }
    // proportions — a percentage of the whole, so only for % charts
    if (unit === '%') {
      for (const [phrase, val] of Object.entries(FRACTION)) {
        const i = text.toLowerCase().indexOf(phrase);
        if (i >= 0) push(val, true);                   // a fraction is inherently approximate
      }
      const inRe = /\b(one|two|three|four|1|2|3|4)\s+in\s+(?:every\s+)?(two|three|four|five|six|eight|ten|twenty|2|3|4|5|6|8|10|20)\b/gi;
      while ((m = inRe.exec(text))) {
        const num = wordsToNumber(m[1]) ?? Number(m[1]);
        const den = wordsToNumber(m[2]) ?? Number(m[2]);
        if (den) push((num / den) * 100, true);
      }
    }
    return out;
  }

  /* Does the sentence report this figure — as a number, a word, a proportion,
     or implicitly through "doubled" / "halved"? */
  function reportsFigure(text, target, unit, opts = {}) {
    const t = text.toLowerCase();
    for (const q of findQuantities(t, unit)) {
      const diff = Math.abs(q.value - target) / Math.max(Math.abs(target), 1);
      if (diff < 0.001) return true;                   // exact
      if (q.hedged && diff <= 0.18) return true;       // "almost a quarter" for 24%
      if (!q.hedged && diff <= 0.05) return true;      // sensible rounding
    }
    // "doubled" / "halved" / "tripled" state the end figure in terms of the start
    if (opts.from != null) {
      const ratio = target / (opts.from || 1);
      const near = (r) => Math.abs(ratio - r) / r <= 0.15;
      if (/\bdoubl/i.test(t) && near(2)) return true;
      if (/\btripl|threefold|three-fold/i.test(t) && near(3)) return true;
      if (/\bquadrupl|fourfold|four-fold/i.test(t) && near(4)) return true;
      if (/\bhalv|\bhalf\b/i.test(t) && near(0.5)) return true;
    }
    return false;
  }

  /* ───────── 2. DATA SENTENCE ───────── */
  // Verbs AND the noun forms learners use ("there was a rise of…")
  const TREND_WORDS = ['rose','rise','risen','rising','increase','increased','increasing','grew','grow','grown','growth','climbed','climb','climbing','fell','fall','fallen','falling','declin','dropp','drop','decreas','sank','sunk','plunge','remain','stayed','steady','stabilis','stabiliz','level','fluctuat','peak','recover','soar','dipp','dip','rocket','doubl','tripl','quadrupl','halv','surge','tumbl','slid','slipp','edged','inched','crept','plateau','stagnat','exceed','outstripp','overtook','overtaken','reached','hit','stood','held','expand','contract','shrank','shrunk','jump','leap','higher','lower','greater','smaller','larger','up from','down from','times higher','times lower'];
  // Degree can come as an adverb ("rose steadily") or an adjective ("a steady rise")
  const DEGREE_WORDS = ['sharp','steady','steadi','gradual','dramatic','slight','significant','marginal','considerabl','rapid','steep','moderate','substantial','slow','noticeabl','marked','modest','minimal','abrupt','sudden','consistent','progressiv','drastic','mild','barely','hardly','fractional','appreciabl','exponential','twofold','threefold','fourfold','doubl','tripl','halv','enormous','massiv','huge','tiny','small','large','twice','thrice'];

  // Stems take \w* so the trailing word boundary still matches ("declin" + "e").
  const RISE_RE = /\b(?:rose|rise[sn]?|rising|increas\w*|grew|grow\w*|climb\w*|soar\w*|surg\w*|rocket\w*|jump\w*|leap\w*|doubl\w*|tripl\w*|quadrupl\w*|expand\w*|higher|greater|larger|up)\b/i;
  const FALL_RE = /\b(?:fell|fall\w*|declin\w*|drop\w*|decreas\w*|sank|sunk|plung\w*|tumbl\w*|slid\w*|slipp\w*|halv\w*|shrank|shrunk|shrink\w*|contract\w*|dipp\w*|dip|lower|smaller|down)\b/i;

  function makeDataTask() {
    for (let i = 0; i < 60; i++) {
      const t = freshChart(['line', 'bar', 'table']);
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

  /* Each round asks for a DIFFERENT shape of sentence. There is no single
     correct template, so the drill must not score against one. */
  const BANNED_COMMON = /\b(rise|rises|rose|risen|rising|fall|falls|fell|fallen|falling|increase\w*|decrease\w*|declin\w*|drop\w*|grow\w*|grew)\b/i;
  const COMPARATIVE = /\b(twice|three times|four times|half|as \w+ as|more than|less than|higher than|lower than|greater than|compared with|compared to|whereas|while)\b/i;
  const NOUN_START = /^(there (was|were|has been|had been)|a |an |the )/i;

  function briefsFor(task) {
    const dir = task.up ? 'up' : 'down';
    const hasFigure = (v) => reportsFigure(v, task.a, task.unit) || reportsFigure(v, task.b, task.unit, { from: task.a });
    const bothFigures = (v) => reportsFigure(v, task.a, task.unit) && reportsFigure(v, task.b, task.unit, { from: task.a });
    const directionRight = (v) => {
      const up = RISE_RE.test(v), down = FALL_RE.test(v);
      if (up && !down) return task.up;
      if (down && !up) return !task.up;
      return COMPARATIVE.test(v) || /\b(doubl|tripl|halv)\w*/i.test(v);   // conveyed by comparison instead
    };
    const magnitude = (v) => DEGREE_WORDS.some((w) => new RegExp('\\b' + w, 'i').test(v))
      || /\b(?:\d+(?:\.\d+)?|two|three|four|five|ten)\s+times\b/i.test(v)
      || /\b(doubl|tripl|quadrupl|halv)\w*/i.test(v);

    return [
      { ask: 'Describe this change in one sentence.',
        note: 'Any wording you like — just get the figures and the direction right.',
        checks: [
          { label: 'Both figures are there, in any form', hint: 'digits, words, or a proportion like “almost a quarter”', test: bothFigures },
          { label: `The direction matches the data (it went ${dir})`, test: directionRight },
        ] },

      { ask: 'Now say it without using either number.',
        note: 'Use a proportion or a multiple instead — “almost a quarter”, “more than doubled”.',
        checks: [
          { label: 'No bare figures', hint: 'this round is about proportions, not digits', test: (v) => !/\d/.test(v.replace(new RegExp('\\b(' + task.yearA + '|' + task.yearB + ')\\b', 'g'), '')) },
          { label: 'The size of the change is clear', hint: '“almost doubled”, “a sharp rise”, “over twice”', test: magnitude },
          { label: `The direction matches the data (it went ${dir})`, test: directionRight },
        ] },

      { ask: 'Start with a noun phrase, not the subject.',
        note: '“There was a sharp rise in…”, “A steady decline in… was recorded.”',
        checks: [
          { label: 'Starts with There was / A / An / The', test: (v) => NOUN_START.test(v.trim()) },
          { label: 'At least one figure is there', test: hasFigure },
          { label: `The direction matches the data (it went ${dir})`, test: directionRight },
        ] },

      { ask: 'Say it without rise, fall, increase, decrease, grow or drop.',
        note: 'Reach for climbed, soared, slipped, tumbled, doubled, halved, overtook…',
        checks: [
          { label: 'None of those six words', test: (v) => !BANNED_COMMON.test(v) },
          { label: 'The change is still clear', hint: 'another verb, or a comparison', test: (v) => directionRight(v) || COMPARATIVE.test(v) },
          { label: 'At least one figure is there', test: hasFigure },
        ] },

      { ask: 'Compare the two years in a single sentence.',
        note: '“…was twice as high as…”, “…compared with… in…”',
        checks: [
          { label: 'Uses a comparison', hint: 'twice as high as, compared with, whereas…', test: (v) => COMPARATIVE.test(v) },
          { label: 'Both years are named', test: (v) => new RegExp('\\b' + task.yearA + '\\b').test(v) && new RegExp('\\b' + task.yearB + '\\b').test(v) },
          { label: 'At least one figure is there', test: hasFigure },
        ] },
    ];
  }

  function mountData(el) {
    let task = makeDataTask();
    let briefs = briefsFor(task);
    let bi = Math.floor(Math.random() * briefs.length);

    const draw = () => {
      const fmt = (v) => fmtUnit(v, task.unit);
      const brief = briefs[bi];
      el.innerHTML = `
        <div class="drill-head">
          <span class="drill-kind">Task 1 · describing data</span>
          <button class="btn btn-ghost" data-act="skip">${ico('refresh')}New round</button>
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
        <div class="brief">
          <span class="brief-n">${bi + 1}/${briefs.length}</span>
          <div>
            <p class="brief-ask">${esc(brief.ask)}</p>
            <p class="brief-note">${esc(brief.note)}</p>
          </div>
        </div>
        <textarea id="dataInput" class="drill-input" rows="3" aria-label="Your sentence"></textarea>
        <ul class="checklist" id="dataChecks"></ul>
        <div class="drill-actions">
          <button class="btn btn-secondary" data-act="ai">${ico('spark')}Ask AI to check</button>
          <button class="btn btn-ghost" data-act="next">Next way of saying it</button>
        </div>
        <div id="dataAi"></div>
        <div id="dataOut"></div>`;

      const input = el.querySelector('#dataInput');
      const list = el.querySelector('#dataChecks');
      const out = el.querySelector('#dataOut');

      let wasDone = false;
      const update = () => {
        const v = input.value.trim();
        const states = brief.checks.map((c) => ({ label: c.label, hint: c.hint, ok: v ? c.test(v) : false }));
        list.innerHTML = states.map((c) =>
          `<li class="${c.ok ? 'is-ok' : ''}">${ico(c.ok ? 'check' : 'x')}<span>${esc(c.label)}${!c.ok && c.hint ? `<i class="check-hint">${esc(c.hint)}</i>` : ''}</span></li>`).join('');
        const done = states.every((c) => c.ok);
        if (done && !wasDone) {
          out.innerHTML = `<div class="drill-win">${ico('check')}<div><b>That works.</b> Try the next way of saying it, or ask the AI how natural it sounds.</div></div>`;
        } else if (!done) out.innerHTML = '';
        wasDone = done;
      };

      input.addEventListener('input', update);
      update();
      input.focus();

      el.querySelector('[data-act="skip"]').addEventListener('click', () => {
        task = makeDataTask(); briefs = briefsFor(task); bi = Math.floor(Math.random() * briefs.length); draw();
      });
      el.querySelector('[data-act="next"]').addEventListener('click', () => {
        bi = (bi + 1) % briefs.length; draw();            // same data, different shape
      });

      el.querySelector('[data-act="ai"]').addEventListener('click', async (e) => {
        const v = input.value.trim();
        const aiOut = el.querySelector('#dataAi');
        if (v.split(/\s+/).filter(Boolean).length < 4) {
          aiOut.innerHTML = `<p class="error">${ico('alert')}Write a few more words first.</p>`;
          return;
        }
        const btn = e.currentTarget;
        btn.disabled = true;
        aiOut.innerHTML = `<p class="muted drill-loading">Asking the AI…</p>`;
        try {
          const r = await AI.call({
            action: 'sentence', targetBand: band(),
            subject: task.subject, unit: task.unit,
            from: task.a, to: task.b, yearFrom: task.yearA, yearTo: task.yearB,
            topic: task.topic, brief: brief.ask, attempt: v,
          });
          aiOut.innerHTML = `<div class="drill-result">
            <div class="verdict ${r.accurate ? 'is-good' : 'is-bad'}">${ico(r.accurate ? 'check' : 'alert')}<span>${esc(r.verdict)}</span></div>
            ${(r.issues || []).length ? `<ul class="drill-issues">${r.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
            ${(r.better || []).length ? `<div class="g-label">Stronger ways to say it</div>${r.better.map((x) => `<blockquote class="g-ex">${esc(x)}</blockquote>`).join('')}` : ''}
          </div>`;
        } catch (err) {
          const stale = /unknown action/i.test(err.message);
          aiOut.innerHTML = `<p class="error">${ico('alert')}${esc(stale
            ? 'The AI check needs the updated ielts-ai function deployed in Supabase. The checks above still work without it.'
            : err.message)}</p>`;
        }
        btn.disabled = false;
      });
    };

    draw();
  }

  /* ───────── 3. CHECK THE FIGURES ─────────
     The app knows the real data, so it can write claims about the chart and
     quietly corrupt some of them. Reading the chart is the only way through. */
  function makeFigureTask() {
    for (let i = 0; i < 60; i++) {
      const t = freshChart(['line', 'bar', 'table']);
      const d = t.data;
      if (!d || !d.series || d.series.length < 2 || d.cats.length < 2) continue;
      return t;
    }
    return freshChart(['line']);
  }

  function buildClaims(t) {
    const d = t.data;
    const fmt = (v) => fmtUnit(v, d.unit);
    const yearAxis = d.cats.every((c) => /^\d{4}$/.test(String(c)));
    const claims = [];
    const used = new Set();

    const at = (si, ci) => d.series[si].values[ci];
    const name = (si) => d.series[si].name;
    const cat = (ci) => d.cats[ci];
    const where = (ci) => (yearAxis ? `in ${cat(ci)}` : `for ${cat(ci)}`);

    // value claim
    const valueClaim = () => {
      const si = Math.floor(Math.random() * d.series.length);
      const ci = Math.floor(Math.random() * d.cats.length);
      const key = `v${si}.${ci}`;
      if (used.has(key)) return null;
      used.add(key);
      const real = at(si, ci);
      const lie = Math.random() < 0.5;
      // shift enough to be visible on the chart, but still plausible
      let shown = real;
      if (lie) {
        const others = d.series.map((s) => s.values[ci]).filter((v) => Math.abs(v - real) > Math.max(1, real * 0.15));
        shown = others.length && Math.random() < 0.5
          ? pick(others)
          : Math.round((real * (Math.random() < 0.5 ? 1.35 : 0.65)) * 10) / 10;
        if (shown === real) shown = Math.round(real * 1.4 * 10) / 10;
      }
      return {
        text: `${yearAxis ? name(si) : cat(ci)} stood at ${fmt(shown)} ${yearAxis ? where(ci) : 'in ' + name(si)}.`,
        ok: !lie,
        truth: `The real figure is ${fmt(real)}.`,
      };
    };

    // direction claim (only meaningful on a time axis)
    const trendClaim = () => {
      if (!yearAxis) return null;
      const si = Math.floor(Math.random() * d.series.length);
      const key = `t${si}`;
      if (used.has(key)) return null;
      used.add(key);
      const a = at(si, 0), b = at(si, d.cats.length - 1);
      const span = Math.max(...d.series.flatMap((x) => x.values)) - Math.min(...d.series.flatMap((x) => x.values)) || 1;
      if (Math.abs(b - a) < 0.12 * span) return null;      // too flat to call
      const reallyUp = b > a;
      const lie = Math.random() < 0.5;
      const said = lie ? !reallyUp : reallyUp;
      return {
        text: `${name(si)} ${said ? 'rose' : 'fell'} between ${cat(0)} and ${cat(d.cats.length - 1)}.`,
        ok: !lie,
        truth: `It went from ${fmt(a)} to ${fmt(b)}, so it ${reallyUp ? 'rose' : 'fell'}.`,
      };
    };

    // highest-in-a-column claim
    const topClaim = () => {
      const ci = Math.floor(Math.random() * d.cats.length);
      const key = `h${ci}`;
      if (used.has(key)) return null;
      used.add(key);
      const vals = d.series.map((s, si) => ({ si, v: s.values[ci] }));
      vals.sort((a, b) => b.v - a.v);
      if (vals.length < 2 || vals[0].v === vals[1].v) return null;
      const lie = Math.random() < 0.5;
      const chosen = lie ? pick(vals.slice(1)) : vals[0];
      return {
        text: `${yearAxis ? name(chosen.si) : cat(ci)} had the highest figure ${yearAxis ? where(ci) : 'in ' + name(chosen.si)}.`,
        ok: !lie,
        truth: `${name(vals[0].si)} was highest, at ${fmt(vals[0].v)}.`,  // always the series that won the comparison
      };
    };

    // comparison claim
    const compareClaim = () => {
      if (d.series.length < 2) return null;
      const ci = Math.floor(Math.random() * d.cats.length);
      const idx = d.series.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 2);
      const [x, y] = idx;
      const key = `c${ci}.${Math.min(x, y)}.${Math.max(x, y)}`;
      if (used.has(key)) return null;
      used.add(key);
      const vx = at(x, ci), vy = at(y, ci);
      if (vx === vy) return null;
      const lie = Math.random() < 0.5;
      const reallyBigger = vx > vy;
      const said = lie ? !reallyBigger : reallyBigger;
      return {
        text: `${name(x)} was ${said ? 'higher' : 'lower'} than ${name(y)} ${where(ci)}.`,
        ok: !lie,
        truth: `${name(x)} was ${fmt(vx)} and ${name(y)} was ${fmt(vy)}.`,
      };
    };

    const makers = [valueClaim, trendClaim, topClaim, compareClaim];
    let guard = 0;
    while (claims.length < 5 && guard++ < 80) {
      const c = pick(makers)();
      if (c) claims.push(c);
    }
    // make sure it is never all-true or all-false
    if (claims.every((c) => c.ok) || claims.every((c) => !c.ok)) return null;
    return claims.sort(() => Math.random() - 0.5);
  }

  function mountFigures(el) {
    let task, claims;

    const fresh = () => {
      for (let i = 0; i < 25; i++) {
        task = makeFigureTask();
        claims = buildClaims(task);
        if (claims && claims.length === 5) return true;
      }
      return false;
    };

    const draw = () => {
      if (!fresh()) { el.innerHTML = '<p class="muted">Could not build a chart — try again.</p>'; return; }
      el.innerHTML = `
        <div class="drill-head">
          <span class="drill-kind">Task 1 · checking figures</span>
          <button class="btn btn-ghost" data-act="skip">${ico('refresh')}New chart</button>
        </div>
        <p class="drill-label">Read the chart, then judge each statement. Some are wrong.</p>
        <div class="paper figure-paper" id="figChart"></div>
        <ul class="claims" id="figClaims"></ul>
        <div id="figOut"></div>`;

      task.render(el.querySelector('#figChart'));

      const list = el.querySelector('#figClaims');
      const answered = new Array(claims.length).fill(null);

      list.innerHTML = claims.map((c, i) => `
        <li class="claim" data-i="${i}">
          <p class="claim-text">${esc(c.text)}</p>
          <div class="claim-btns">
            <button class="btn btn-ghost claim-btn" data-i="${i}" data-v="1">True</button>
            <button class="btn btn-ghost claim-btn" data-i="${i}" data-v="0">False</button>
          </div>
          <p class="claim-truth" hidden></p>
        </li>`).join('');

      list.addEventListener('click', (e) => {
        const b = e.target.closest('.claim-btn');
        if (!b) return;
        const i = Number(b.dataset.i);
        if (answered[i] !== null) return;
        const said = b.dataset.v === '1';
        const right = said === claims[i].ok;
        answered[i] = right;
        const li = list.querySelector(`.claim[data-i="${i}"]`);
        li.classList.add(right ? 'is-right' : 'is-wrong');
        li.querySelectorAll('.claim-btn').forEach((x) => { x.disabled = true; });
        b.classList.add('chosen');
        const truth = li.querySelector('.claim-truth');
        truth.hidden = false;
        truth.innerHTML = `${ico(right ? 'check' : 'alert')}<span>${esc(claims[i].ok ? 'This one is accurate. ' : 'This one is wrong. ')}${esc(claims[i].truth)}</span>`;

        if (answered.every((a) => a !== null)) {
          const got = answered.filter(Boolean).length;
          el.querySelector('#figOut').innerHTML = `
            <div class="drill-${got === claims.length ? 'win' : 'miss'}">${ico(got === claims.length ? 'check' : 'alert')}<div>
              <b>${got} of ${claims.length} right.</b> ${got === claims.length
                ? 'You read every figure correctly — that is exactly the check to run on your own Task 1 before you submit it.'
                : 'Misreading a figure costs Task Achievement marks. Go back over the ones you missed.'}
            </div></div>
            <button class="btn btn-primary" data-act="skip">Another chart</button>`;
        }
      });

    };

    // one delegated listener, so redrawing never stacks handlers
    // A property, not addEventListener: the stage element outlives this drill,
    // and a listener left on it would hijack the "Another" button of the others.
    el.onclick = (e) => { if (e.target.closest('[data-act="skip"]')) draw(); };
    draw();
  }

  /* ───────── registry ───────── */
  const DRILLS = [
    { id: 'paraphrase', name: 'Rewrite the prompt', icon: 'pen',
      desc: 'Counts, as you type, how much of the prompt you are still reusing.', cost: 'Free · AI check optional', mount: mountParaphrase },
    { id: 'data', name: 'Describe the data', icon: 'chart',
      desc: 'Two real figures, five different ways to describe them. Scored as you type.', cost: 'Free · AI check optional', mount: mountData },
    { id: 'figures', name: 'Check the figures', icon: 'target',
      desc: 'Five statements about a real chart. Some are wrong — find them.', cost: 'Free', mount: mountFigures },
  ];

  window.Drills = {
    list: () => DRILLS,
    mount(id, el) {
      const d = DRILLS.find((x) => x.id === id);
      if (!d) return null;
      el.onclick = null;            // nothing from the previous drill stays attached
      d.mount(el);
      return d;
    },
  };
})();
