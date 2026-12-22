import { TYPES, DIFFICULTIES, accuracy, aggregate, emptyProgress, grade, hasAnswer,
  matchesFilters, selectQuestions, shuffle, validActive, validateBank, validateProgress } from './engine.js';

const KEY = 'it112-study-room-v1';
const MODES = { practice: 'Practice', exam: 'Exam', mistakes: 'Mistakes', final: 'Final simulation' };
const main = document.querySelector('main');
const media = window.matchMedia('(prefers-color-scheme: dark)');
const numberFormatter = new Intl.NumberFormat('en');
const dateFormatter = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });
const escapeHTML = value => String(value).replace(/[&<>"']/g, match => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[match]);
const timeText = seconds => {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
};
const title = (heading, description = '') => `<div class="page-title"><h1>${heading}</h1>${description ? `<p>${description}</p>` : ''}</div>`;
const checked = selected => selected ? ' checked' : '';
const selected = value => value ? ' selected' : '';
const disabled = value => value ? ' disabled' : '';
const metric = (value, label) => `<div class="metric"><strong>${value}</strong><span>${label}</span></div>`;
const button = (label, action, primary = false) => `<button type="button" data-action="${action}" class="${primary ? 'primary' : ''}">${label}</button>`;

let chapters = [];
let bank = [];
let lookup = new Map();
let progress = emptyProgress();
let storageNote = '';
let forceChapter = null;
let resultId = null;
let mistakeChapter = 'all';
let mistakeKind = 'open';
let settingsMessage = '';
let builderBeforeFinal = null;

const route = () => location.hash.slice(1).split('?')[0] || 'home';
const go = destination => {
  if (route() === destination) render(true);
  else location.hash = destination;
};
const chapterName = number => chapters.find(chapter => chapter.number === Number(number))?.title ?? '';
const chapterLabel = number => `Ch. ${number} · ${chapterName(number)}`;
const chapterNumbers = () => chapters.map(chapter => chapter.number);
const questionRef = question => `Chapter ${question.chapter} · Slide ${question.slide} · PDF page ${question.page}${question.important ? ' · Priority slide' : ''}`;
const newId = () => globalThis.crypto?.randomUUID?.() ?? `quiz-${Date.now()}-${Math.random().toString(36).slice(2)}`;

function setTheme() {
  document.documentElement.dataset.theme = progress.theme === 'system' ? media.matches ? 'dark' : 'light' : progress.theme;
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
    storageNote = '';
  } catch {
    storageNote = 'Progress could not be saved in this browser. Export it in Settings before closing this tab.';
  }
}

function load() {
  try {
    const stored = localStorage.getItem(KEY);
    if (!stored) return;
    const raw = JSON.parse(stored);
    const validated = validateProgress(raw, lookup);
    if (!validated) throw new Error('Invalid progress');
    progress = validated;
    if (validActive(raw.active, lookup)) progress.active = raw.active;
  } catch {
    storageNote = 'Saved progress could not be loaded. A valid export can be restored in Settings.';
  }
}

function statRows() {
  return Object.entries(progress.attempts).flatMap(([id, attempt]) => {
    const question = lookup.get(id);
    return [
      { chapter: question.chapter, topic: question.topic, status: 'correct', count: attempt.right },
      { chapter: question.chapter, topic: question.topic, status: 'incorrect', count: attempt.wrong },
    ];
  });
}

function totals() {
  return Object.values(progress.attempts).reduce((sum, item) => {
    sum.correct += item.right;
    sum.incorrect += item.wrong;
    return sum;
  }, { correct: 0, incorrect: 0 });
}

function home() {
  const { correct, incorrect } = totals();
  const seen = Object.keys(progress.attempts).length;
  return `<section class="hero">
    <span class="hero-art" aria-hidden="true"></span>
    <div class="eyebrow">IT 112 · Final exam preparation</div>
    <h1>Practice the way you study.</h1>
    <p>Build quizzes from nine chapters, revisit mistakes, and check every answer against its course slide.</p>
    <div class="actions">
      <a class="button primary" href="#${progress.active ? 'quiz' : 'build'}">${progress.active ? 'Resume quiz' : 'Build a quiz'}</a>
      <button type="button" class="button" data-action="final">Final simulation</button>
    </div>
  </section>
  <div class="metrics">
    ${metric(numberFormatter.format(bank.length), 'Questions in the bank')}
    ${metric(`${accuracy(correct, correct + incorrect)}%`, 'Overall accuracy')}
    ${metric(`${seen} / ${bank.length}`, 'Questions seen')}
  </div>
  <section class="section">
    <div class="section-heading"><h2>Study by chapter</h2><a href="#build">All chapters</a></div>
    <div class="chapters">${chapters.map(chapter => `<button type="button" class="chapter-link" data-action="chapter" data-value="${chapter.number}">
      <span>Chapter ${chapter.number}</span><strong>${escapeHTML(chapter.title)}</strong><small>${bank.filter(q => q.chapter === chapter.number).length} questions</small>
    </button>`).join('')}</div>
  </section>`;
}

let formOverride = null;
function defaults() {
  return { chapters: chapterNumbers(), count: 20, priority: 80, difficulty: 'mixed', types: Object.keys(TYPES), mode: 'practice', timer: 0 };
}

function build() {
  let values = { ...defaults(), ...progress.preferences, ...formOverride };
  formOverride = null;
  if (forceChapter !== null) {
    values = { ...values, chapters: [forceChapter], mode: 'practice', count: 10, priority: forceChapter <= 2 ? 0 : 80 };
    forceChapter = null;
  }
  const isFinal = values.mode === 'final';
  return `${title('Build a quiz', 'Choose your chapters, question types and slide priority.')}
    ${progress.active ? `<p class="notice" style="margin-bottom:14px">There is a quiz in progress. <a href="#quiz">Resume it</a> or start a new session below.</p>` : ''}
    <form id="builder" class="builder">
      <div class="stack">
        <fieldset>
          <legend>Chapters</legend>
          <div class="actions">${isFinal ? '<p class="subtle">All chapters are included in this simulation.</p>' : button('Select all', 'select-all') + button('Deselect all', 'deselect-all')}</div>
          <div class="form-list" style="margin-top:10px">${chapters.map(chapter => `<label class="chapter-check">
            <input type="checkbox" name="chapter" value="${chapter.number}"${checked(values.chapters.includes(chapter.number))}${disabled(isFinal)}>
            <span><strong>Chapter ${chapter.number}</strong> · ${escapeHTML(chapter.title)}</span>
          </label>`).join('')}</div>
        </fieldset>
      </div>
      <div class="stack">
        <fieldset class="stack">
          <legend>Quiz settings</legend>
          <label class="inline-label">Mode <select name="mode">${Object.entries(MODES).map(([key, label]) => `<option value="${key}"${selected(values.mode === key)}>${label}</option>`).join('')}</select></label>
          ${isFinal ? '<p class="notice">Approximate final exam. It uses 40 equally weighted questions across nine chapters and gives Chapters 3–9 more weight. The official marking scheme was not provided.</p>' : ''}
          <label class="inline-label">Question count <input name="count" type="number" min="5" max="100" required value="${values.count}"${disabled(isFinal)}></label>
          ${isFinal ? '' : `<div class="actions">${[10,20,30,40,50,100].map(count => `<button type="button" data-action="count" data-value="${count}">${count}</button>`).join('')}</div>`}
          <label class="inline-label">Difficulty <select name="difficulty"${disabled(isFinal)}>
            <option value="mixed"${selected(values.difficulty === 'mixed')}>Mixed</option>
            ${Object.entries(DIFFICULTIES).map(([key, label]) => `<option value="${key}"${selected(values.difficulty === key)}>${label}</option>`).join('')}
          </select></label>
          <div class="form-list"><h3>Question types</h3>${Object.entries(TYPES).map(([key, label]) => `<label class="chapter-check"><input name="type" type="checkbox" value="${key}"${checked(values.types.includes(key))}${disabled(isFinal)}> ${label}</label>`).join('')}</div>
          <label><strong>Important slides · <output id="priority-label">${values.priority}%</output></strong>
            <input name="priority" type="range" min="0" max="100" value="${values.priority}" aria-label="Percent of questions from important slides">
          </label>
          <p class="subtle">Chapters 1 and 2 count as other slides. Small quizzes round the requested share to a whole question.</p>
          ${values.mode === 'exam' || isFinal ? `<label class="inline-label">Time limit (minutes) <input name="timer" type="number" min="0" max="240" value="${values.timer}" required></label><p class="subtle">Set to 0 for an untimed quiz.</p>` : ''}
        </fieldset>
        <div class="card stack"><p id="availability" class="subtle" aria-live="polite"></p>
          <div class="notice" id="build-message" role="status"></div>
          <button type="submit" class="primary">Start quiz</button>
        </div>
      </div>
    </form>`;
}

function readForm(form) {
  const fields = form.elements;
  const mode = fields.mode.value;
  const isFinal = mode === 'final';
  return {
    mode,
    chapters: isFinal ? chapterNumbers() : [...form.querySelectorAll('[name="chapter"]:checked')].map(el => Number(el.value)),
    count: isFinal ? 40 : Number(fields.count.value),
    types: isFinal ? ['mc', 'tf', 'matching'] : [...form.querySelectorAll('[name="type"]:checked')].map(el => el.value),
    difficulty: isFinal ? 'mixed' : fields.difficulty.value,
    priority: Number(fields.priority.value),
    timer: Number(fields.timer?.value ?? 0),
  };
}

function updateAvailability(form) {
  if (!form) return;
  const settings = readForm(form);
  const matches = bank.filter(question => matchesFilters(question, settings, progress));
  const important = matches.filter(question => question.important).length;
  const priority = Math.round(settings.count * settings.priority / 100);
  form.querySelector('#priority-label').value = `${settings.priority}%`;
  form.querySelector('#availability').textContent =
    `Available: ${important} from priority slides and ${matches.length - important} from other slides. Requested: ${priority} and ${settings.count - priority}.`;
  const unavailable = settings.chapters.filter(chapter => !matches.some(question => question.chapter === chapter));
  if (unavailable.length && matches.length) {
    form.querySelector('#availability').textContent += ` No available questions for selected chapter${unavailable.length > 1 ? 's' : ''} ${unavailable.join(', ')} under these filters.`;
  }
  form.querySelector('#build-message').replaceChildren();
}

function startQuiz(questions, settings) {
  const items = questions.map(question => {
    const options = question.type === 'matching' ? question.pairs.map(pair => pair.right) : question.options.map(option => option.id);
    return { id: question.id, order: question.type === 'tf' ? options : shuffle(options) };
  });
  const started = Date.now();
  progress.active = {
    id: newId(), items, settings, started,
    expires: settings.timer ? started + settings.timer * 60000 : null,
    index: 0, answers: Array(items.length).fill(null), flags: [], locked: [], hints: [],
  };
  save();
  go('quiz');
}

const isPractice = session => ['practice', 'mistakes'].includes(session.settings.mode);
const labelForType = question => TYPES[question.type];
const matchLetter = index => String.fromCharCode(65 + index);

function matchingControls(question, order, answer, locked) {
  return `<div class="matching-grid">
    <section class="match-column" aria-labelledby="match-items">
      <h2 id="match-items">Column A · Items</h2>
      <ul class="match-list">
        ${question.pairs.map((pair, row) => `
          <li class="match-card">
            <div id="match-item-${row}" class="match-label">
              <span class="match-badge">${matchLetter(row)}</span><span>${escapeHTML(pair.left)}</span>
            </div>
            ${locked ? `<p class="match-selection">Your match: ${order.indexOf(answer?.[row]) + 1 || '—'}</p>` : `
              <div class="match-buttons" role="group" aria-labelledby="match-item-${row}">
                ${order.map((right, index) => `<button type="button" data-action="match" data-row="${row}" data-value="${index}"
                    aria-label="Answer ${index + 1} for item ${matchLetter(row)}"
                    aria-pressed="${answer?.[row] === right}"${disabled(answer?.includes(right) && answer[row] !== right)}>${index + 1}</button>`).join('')}
              </div>`}
          </li>`).join('')}
      </ul>
    </section>
    <section class="match-column" aria-labelledby="match-options">
      <h2 id="match-options">Column B · Answers</h2>
      <ol class="match-list" role="list">
        ${order.map((right, index) => `<li class="match-card match-label">
          <span class="match-badge">${index + 1}</span><span>${escapeHTML(right)}</span>
        </li>`).join('')}
      </ol>
    </section>
  </div>`;
}

function answerControls(question, item, answer, locked) {
  if (question.type === 'matching') return matchingControls(question, item.order, answer, locked);
  return item.order.map(id => {
    const choice = question.options.find(option => option.id === id);
    const status = locked && (question.correct.includes(id) ? 'correct' : answer?.includes(id) ? 'incorrect' : '');
    const caption = status === 'correct' ? '✓ Correct answer' : '✕ Incorrect selection';
    return `<label class="choice${status ? ` choice-${status}` : ''}"><input type="${question.type === 'ms' ? 'checkbox' : 'radio'}" name="answer" value="${escapeHTML(id)}"${checked(answer?.includes(id))}${disabled(locked)}>
      <span class="choice-text">${escapeHTML(choice.text)}${status ? `<span class="choice-status">${caption}</span>` : ''}</span>
    </label>`;
  }).join('');
}

function feedback(question, answer, status, order) {
  let choices;
  if (question.type === 'matching') {
    choices = question.pairs.map((pair, index) => {
      const chosen = answer?.[index];
      const outcome = chosen ? chosen === pair.right ? 'correct' : 'incorrect' : '';
      const match = order ? `${matchLetter(index)} → ${order.indexOf(pair.right) + 1} · ` : '';
      const selection = outcome === 'incorrect' ? `You chose ${order ? `${order.indexOf(chosen) + 1} · ` : ''}${escapeHTML(chosen)}.` : '';
      return `<li class="feedback-item ${outcome}">
        <strong>${match}${escapeHTML(pair.left)} → ${escapeHTML(pair.right)}</strong>
        ${outcome ? `<span class="feedback-tag">${outcome === 'correct' ? '✓ Correct match' : '✕ Incorrect match'}</span>` : ''}
        <p>${selection ? `${selection} ` : ''}${escapeHTML(pair.feedback)}</p>
      </li>`;
    }).join('');
  } else {
    choices = question.options.map(option => {
      const correct = question.correct.includes(option.id);
      const chosen = answer?.includes(option.id);
      return `<li class="feedback-item ${correct ? 'correct' : chosen ? 'incorrect' : ''}">
        <strong>${escapeHTML(option.text)}</strong>
        <span class="feedback-tag">${correct ? '✓ Correct option' : '✕ Incorrect option'}${chosen ? ' · You selected' : ''}</span>
        <p>${escapeHTML(option.feedback)}</p>
      </li>`;
    }).join('');
  }
  const label = { correct: 'Correct!', incorrect: 'Incorrect!', unanswered: 'Unanswered' }[status];
  const icon = { correct: '✓', incorrect: '✕', unanswered: '–' }[status];
  return `<div class="stack answer-feedback">
    <p class="answer-verdict ${status}" tabindex="-1"><span aria-hidden="true">${icon}</span> ${label}</p>
    <p class="meta">${questionRef(question)}</p><ul class="feedback-list">${choices}</ul>
  </div>`;
}

function quiz() {
  const session = progress.active;
  if (!session) return `${title('Your quiz', 'Start a quiz to see questions here.')}<a href="#build" class="button primary">Build a quiz</a>`;
  const { index, items, answers, flags, locked, hints } = session;
  const item = items[index];
  const question = lookup.get(item.id);
  const practice = isPractice(session);
  const answered = items.filter((row, number) => hasAnswer(lookup.get(row.id), answers[number])).length;
  return `<div class="quiz-width stack">
    <div class="between"><span class="eyebrow">${MODES[session.settings.mode]}</span>
      <span class="meta" id="timer">${session.expires ? `Time left ${timeText(Math.ceil((session.expires - Date.now()) / 1000))}` : 'Untimed'}</span>
    </div>
    <progress max="${items.length}" value="${answered}" aria-label="Answered questions"></progress>
    <div class="card quiz-card stack">
      <div class="between"><div class="actions"><span class="pill">Question ${index+1} of ${items.length}</span><span class="meta">${labelForType(question)} · ${DIFFICULTIES[question.difficulty]}</span></div>
        ${practice ? '' : `<button type="button" data-action="flag" aria-pressed="${flags.includes(index)}">${flags.includes(index) ? 'Flagged' : 'Flag'}</button>`}
      </div>
      <h1 id="question-heading" tabindex="-1">${escapeHTML(question.prompt)}</h1>
      ${question.type === 'ms' ? '<p class="subtle">Select every correct option.</p>' : ''}
      ${question.type === 'matching' ? '<p class="subtle">Choose a number for each letter. Tap a selected number again to clear it.</p>' : ''}
      <form id="answers" class="form-list" aria-labelledby="question-heading">${answerControls(question, item, answers[index], locked.includes(index))}</form>
      ${practice && !locked.includes(index) ? `<div class="actions">${button('Check answer', 'check', true)}${button(hints.includes(index) ? 'Hide hint' : 'Show hint', 'hint')}</div>
        ${hints.includes(index) ? `<p class="notice">${escapeHTML(question.hint)}</p>` : ''}<p id="answer-message" role="status" class="subtle"></p>` : ''}
      ${practice && locked.includes(index) ? feedback(question, answers[index], grade(question, answers[index]), item.order) : ''}
    </div>
    <div class="between">
      <div class="actions"><button type="button" data-action="previous"${disabled(index === 0)}>Previous</button>
      <button type="button" data-action="next"${disabled(index === items.length-1)}>Next</button></div>
      ${button(practice ? 'Finish quiz' : 'Review & submit', 'review', true)}
    </div>
    <div class="number-nav" aria-label="Question navigation">
      ${items.map((row, number) => {
        const complete = hasAnswer(lookup.get(row.id), answers[number]);
        return `<button type="button" data-action="jump" data-value="${number}" class="${complete ? 'answered' : ''} ${flags.includes(number) ? 'flagged' : ''}"
          ${index === number ? 'aria-current="step"' : ''} aria-label="Question ${number + 1}, ${complete ? 'answered' : 'unanswered'}${flags.includes(number) ? ', flagged' : ''}">${number+1}</button>`;
      }).join('')}
    </div>
  </div>`;
}

function showSubmitDialog() {
  const session = progress.active;
  const open = session.items.flatMap((item, index) => hasAnswer(lookup.get(item.id), session.answers[index]) ? [] : [index+1]);
  const dialog = document.createElement('dialog');
  dialog.innerHTML = `<form method="dialog" class="stack"><h2>Submit quiz?</h2>
    <p>${open.length ? `Unanswered (${open.length}): ${open.join(', ')}.` : 'All questions answered.'}</p>
    <p>${session.flags.length ? `Flagged: ${[...session.flags].sort((a,b) => a-b).map(i => i+1).join(', ')}.` : 'No flagged questions.'}</p>
    <div class="actions"><button value="cancel" autofocus>Continue quiz</button><button class="primary" value="submit">Submit quiz</button></div></form>`;
  document.body.append(dialog);
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'submit') finishQuiz();
    dialog.remove();
  }, { once: true });
  dialog.showModal();
}

function finishQuiz(timedOut = false) {
  const session = progress.active;
  if (!session) return;
  const rows = session.items.map(({ id }, index) => {
    const answer = session.answers[index];
    const status = grade(lookup.get(id), answer);
    if (status !== 'unanswered') {
      const entry = progress.attempts[id] ?? { right: 0, wrong: 0 };
      entry[status === 'correct' ? 'right' : 'wrong']++;
      entry.last = status;
      progress.attempts[id] = entry;
    }
    return { id, status, answer };
  });
  const ended = timedOut ? session.expires : Date.now();
  progress.history.unshift({ id: session.id, mode: session.settings.mode, settings: session.settings, rows,
    finishedAt: new Date(ended).toISOString(), seconds: Math.max(0, Math.round((ended - session.started) / 1000)), timedOut });
  resultId = session.id;
  progress.active = null;
  save();
  document.querySelector('dialog[open]')?.close();
  go('results');
}

function chartRows(rows, label) {
  if (!rows.length) return '<p class="muted">Complete a quiz to see your performance here.</p>';
  return rows.map(row => {
    const attempted = row.correct + row.incorrect;
    const percent = accuracy(row.correct, attempted);
    const name = escapeHTML(label(row.group));
    return `<div class="chart-row"><span>${name}</span><progress max="100" value="${percent}" aria-label="${name} accuracy"></progress><span class="subtle">${attempted ? `${row.correct}/${attempted} · ${percent}%` : '—'}</span></div>`;
  }).join('');
}

function results() {
  const item = progress.history.find(entry => entry.id === resultId) ?? progress.history[0];
  if (!item) return `${title('Quiz results', 'Complete a quiz to see your results.')}<a href="#build" class="button primary">Build a quiz</a>`;
  const correct = item.rows.filter(row => row.status === 'correct').length;
  const incorrect = item.rows.filter(row => row.status === 'incorrect').length;
  const unanswered = item.rows.length - correct - incorrect;
  const rows = item.rows.map(row => ({ ...lookup.get(row.id), status: row.status }));
  const topics = aggregate(rows.filter(row => row.status !== 'correct'), 'topic')
    .sort((a, b) => b.incorrect + b.unanswered - a.incorrect - a.unanswered).slice(0, 5);
  return `${title('Quiz results', `${MODES[item.mode]} · ${escapeHTML(dateFormatter.format(new Date(item.finishedAt)))}${item.timedOut ? ' · Time expired' : ''}`)}
    ${item.mode === 'final' ? '<p class="notice">Approximate simulation · each question is worth one mark.</p>' : ''}
    <div class="metrics">${metric(`${correct} / ${item.rows.length}`, item.mode === 'final' ? 'Marks' : 'Score')}
      ${metric(`${accuracy(correct, item.rows.length)}%`, 'Final percentage')}${metric(timeText(item.seconds), 'Time spent')}</div>
    <section class="section card">
      <div class="between"><h2>Performance by chapter</h2><p>${correct} correct · ${incorrect} incorrect · ${unanswered} unanswered</p></div>
      <div>${chartRows(aggregate(rows, 'chapter').sort((a,b) => a.group-b.group), chapterLabel)}</div>
      <div><h3>Topics to revisit</h3><p class="muted">${topics.length ? topics.map(topic => escapeHTML(topic.group)).join(' · ') : 'You answered every question correctly.'}</p></div>
      <div class="actions"><button type="button" class="primary" data-action="retry" data-value="${escapeHTML(item.id)}">Retry questions</button>
        <a href="#mistakes" class="button">Review mistakes</a><a href="#build" class="button">Generate a new quiz</a></div>
    </section>
    <section class="section card"><h2>Answer review</h2>
      <div>${item.rows.map((row, index) => {
        const question = lookup.get(row.id);
        const status = row.status[0].toUpperCase() + row.status.slice(1);
        return `<details><summary>${index+1}. ${escapeHTML(question.prompt)} <span class="subtle">· ${status}</span></summary>${feedback(question, row.answer, row.status)}</details>`;
      }).join('')}</div>
    </section>`;
}

function mistakes() {
  const entries = Object.entries(progress.attempts).filter(([, attempt]) => attempt.wrong > 0);
  const open = entries.filter(([, attempt]) => attempt.last === 'incorrect').length;
  const displayed = entries.filter(([id, attempt]) => (mistakeChapter === 'all' || lookup.get(id).chapter === Number(mistakeChapter))
    && (mistakeKind === 'all' || (mistakeKind === 'open' ? attempt.last === 'incorrect' : attempt.last === 'correct')));
  return `${title('Mistakes', 'Revisit missed questions. Answer them correctly to mark them as mastered.')}
    <div class="metrics">${metric(open, 'To review')}${metric(entries.length - open, 'Mastered')}${metric(entries.length, 'Ever missed')}</div>
    <section class="section card"><div class="actions">
      <label class="inline-label">Chapter <select id="mistake-chapter"><option value="all">All chapters</option>
      ${chapters.map(chapter => `<option value="${chapter.number}"${selected(Number(mistakeChapter) === chapter.number)}>Chapter ${chapter.number}</option>`).join('')}</select></label>
      <label class="inline-label">Status <select id="mistake-kind">${Object.entries({ open: 'To review', mastered: 'Mastered', all: 'All mistakes' }).map(([key, val]) => `<option value="${key}"${selected(mistakeKind === key)}>${val}</option>`).join('')}</select></label>
      ${button('Build a mistakes quiz', 'mistakes-build', true)}
    </div>
    <div>${displayed.length ? displayed.map(([id, entry]) => {
      const question = lookup.get(id);
      return `<details><summary>${escapeHTML(question.prompt)} <span class="subtle">· ${entry.wrong} missed · ${entry.last === 'correct' ? 'Mastered' : 'To review'}</span></summary>
        ${feedback(question, null, entry.last)}</details>`;
    }).join('') : '<p class="muted">No questions match these filters.</p>'}</div></section>`;
}

function statistics() {
  const rows = statRows();
  const { correct, incorrect } = totals();
  const seen = Object.keys(progress.attempts).length;
  const groups = aggregate(rows, 'chapter');
  const byStrength = [...groups].sort((a,b) => b.correct / b.total - a.correct / a.total || b.total - a.total);
  const history = progress.history;
  const average = history.length ? Math.round(history.reduce((sum, item) => sum
    + item.rows.filter(row => row.status === 'correct').length / item.rows.length * 100, 0) / history.length) : 0;
  const missed = Object.values(progress.attempts).filter(item => item.last === 'incorrect').length;
  const unseen = bank.filter(question => !progress.attempts[question.id]);
  return `${title('Statistics', 'See your progress across the question bank.')}
    <div class="metrics">${metric(`${accuracy(correct, correct+incorrect)}%`, 'Overall accuracy')}${metric(correct+incorrect, 'Answers submitted')}
    ${metric(history.length, 'Quizzes completed')}${metric(`${average}%`, 'Average quiz score')}${metric(unseen.length, 'Questions unseen')}${metric(missed, 'Questions to review')}</div>
    <section class="section card"><div class="between"><h2>Question bank progress</h2><p>${seen} of ${bank.length} seen</p></div>
      <progress max="${bank.length}" value="${seen}" aria-label="Question bank progress"></progress>
      <details><summary>Unseen questions by chapter</summary><ul>${chapters.map(chapter => `<li>${escapeHTML(chapterLabel(chapter.number))} · ${unseen.filter(q => q.chapter === chapter.number).length} unseen</li>`).join('')}</ul></details>
    </section>
    <section class="section card"><h2>By chapter</h2>
      ${byStrength.length > 1 ? `<p class="muted">Highest accuracy: ${escapeHTML(chapterLabel(byStrength[0].group))}. Lowest accuracy: ${escapeHTML(chapterLabel(byStrength.at(-1).group))}.</p>` : ''}
      <div>${chartRows(groups.sort((a,b) => a.group-b.group), chapterLabel)}</div>
    </section>
    <section class="section card"><h2>By topic</h2><div>${chartRows(aggregate(rows, 'topic').sort((a,b) => a.group.localeCompare(b.group)), String)}</div></section>
    <section class="section card"><h2>Quiz history</h2>${history.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Mode</th><th>Score</th><th>Review</th></tr></thead><tbody>
      ${history.map(item => `<tr><td>${escapeHTML(dateFormatter.format(new Date(item.finishedAt)))}</td><td>${MODES[item.mode]}</td>
        <td>${item.rows.filter(row => row.status === 'correct').length}/${item.rows.length}</td><td><button type="button" data-action="result" data-value="${escapeHTML(item.id)}">View</button></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Your completed quizzes will appear here.</p>'}</section>`;
}

function settings() {
  return `${title('Settings', 'Choose your appearance and manage progress saved in this browser.')}
    <section class="section card"><h2>Appearance</h2><label class="inline-label">Theme
      <select id="theme">${Object.entries({ system: 'Match device', light: 'Light', dark: 'Dark' }).map(([key, name]) => `<option value="${key}"${selected(progress.theme === key)}>${name}</option>`).join('')}</select>
    </label></section>
    <section class="section card"><h2>Progress and privacy</h2>
      <p class="muted">This browser keeps your completed quizzes, mistakes, preferences and active quiz. Clearing browser data can remove them. Export a backup to transfer completed progress to another browser.</p>
      <div class="actions">${button('Export progress', 'export', true)}${button('Import progress', 'import')}
      <button type="button" class="danger" data-action="reset">Reset progress</button></div>
      <input id="import-file" type="file" accept="application/json,.json" hidden>
      <p class="notice" role="status">${escapeHTML(settingsMessage || storageNote)}</p>
    </section>`;
}

const screens = { home, build, quiz, results, mistakes, stats: statistics, settings };
function render(focus = false) {
  const page = Object.hasOwn(screens, route()) ? route() : 'home';
  main.innerHTML = screens[page]();
  if (storageNote && page !== 'settings') {
    const note = document.createElement('p');
    note.className = 'notice';
    note.textContent = storageNote;
    main.prepend(note);
  }
  document.querySelectorAll('nav a').forEach(link => {
    if (link.getAttribute('href') === `#${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (page === 'build') updateAvailability(main.querySelector('#builder'));
  if (focus) {
    window.scrollTo(0, 0);
    (main.querySelector('#question-heading') ?? main).focus({ preventScroll: true });
  }
}

function setCurrentAnswer(answer) {
  const session = progress.active;
  const { index, items } = session;
  const question = lookup.get(items[index].id);
  session.answers[index] = answer;
  save();
  const message = main.querySelector('#answer-message');
  if (message) message.textContent = '';
  const answered = items.filter((row, number) => hasAnswer(lookup.get(row.id), session.answers[number])).length;
  main.querySelector('progress').value = answered;
  const navButton = main.querySelector(`[data-action="jump"][data-value="${index}"]`);
  const complete = hasAnswer(question, answer);
  navButton.classList.toggle('answered', complete);
  navButton.setAttribute('aria-label', `Question ${index + 1}, ${complete ? 'answered' : 'unanswered'}${session.flags.includes(index) ? ', flagged' : ''}`);
}

function selectMatch(control, session) {
  const { index, items } = session;
  if (session.locked.includes(index)) return;
  const { order } = items[index];
  const row = Number(control.dataset.row);
  const right = order[Number(control.dataset.value)];
  const answer = session.answers[index]?.slice() ?? order.map(() => '');
  if (answer[row] !== right && answer.includes(right)) return;
  answer[row] = answer[row] === right ? '' : right;
  setCurrentAnswer(answer);
  for (const choice of main.querySelectorAll('[data-action="match"]')) {
    const value = order[Number(choice.dataset.value)];
    const active = answer[Number(choice.dataset.row)] === value;
    choice.setAttribute('aria-pressed', String(active));
    choice.disabled = !active && answer.includes(value);
  }
}

function openFinal() {
  builderBeforeFinal = progress.preferences?.mode !== 'final' ? progress.preferences : null;
  formOverride = { ...defaults(), mode: 'final', count: 40, types: ['mc', 'tf', 'matching'], timer: 60 };
  go('build');
}

async function importProgress(file) {
  if (!file) return;
  try {
    if (file.size > 25_000_000) throw new Error('Large file');
    const imported = validateProgress(JSON.parse(await file.text()), lookup);
    if (!imported) throw new Error('Invalid file');
    if (!window.confirm('Replace saved progress on this device with the imported backup?')) return;
    progress = imported;
    save();
    setTheme();
    settingsMessage = storageNote || 'Progress imported.';
  } catch {
    settingsMessage = 'This file could not be imported. Choose a valid IT 112 progress export for this version of the question bank.';
  }
  render();
}

function handleClick(event) {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const { action, value } = control.dataset;
  const form = main.querySelector('#builder');
  const session = progress.active;
  switch (action) {
    case 'chapter':
      forceChapter = Number(value);
      go('build');
      break;
    case 'final':
      openFinal();
      break;
    case 'count':
      form.elements.count.value = value;
      updateAvailability(form);
      break;
    case 'select-all':
    case 'deselect-all':
      for (const box of form.querySelectorAll('[name="chapter"]:not(:disabled)')) box.checked = action === 'select-all';
      updateAvailability(form);
      break;
    case 'use-priority':
      form.elements.priority.value = value;
      updateAvailability(form);
      form.elements.priority.focus();
      break;
    case 'previous':
    case 'next':
    case 'jump':
      session.index = action === 'jump' ? Number(value) : session.index + (action === 'next' ? 1 : -1);
      save();
      render(true);
      break;
    case 'hint':
    case 'flag': {
      const list = action === 'hint' ? session.hints : session.flags;
      const position = list.indexOf(session.index);
      if (position >= 0) list.splice(position, 1);
      else list.push(session.index);
      save();
      render();
      main.querySelector(`[data-action="${action}"]`)?.focus({ preventScroll: true });
      break;
    }
    case 'match':
      selectMatch(control, session);
      break;
    case 'check': {
      const question = lookup.get(session.items[session.index].id);
      if (!hasAnswer(question, session.answers[session.index])) {
        main.querySelector('#answer-message').textContent = question.type === 'matching' ? 'Choose a match for every item.' : 'Select an answer first.';
        break;
      }
      session.locked.push(session.index);
      save();
      render();
      const verdict = main.querySelector('.quiz-card .answer-verdict');
      verdict.focus({ preventScroll: true });
      verdict.scrollIntoView({ block: 'nearest' });
      break;
    }
    case 'review':
      showSubmitDialog();
      break;
    case 'result':
      resultId = value;
      go('results');
      break;
    case 'retry': {
      const item = progress.history.find(entry => entry.id === value);
      if (session && !window.confirm('Replace the quiz in progress?')) break;
      startQuiz(item.rows.map(row => lookup.get(row.id)), { mode: item.mode, timer: 0, ...item.settings });
      break;
    }
    case 'mistakes-build': {
      const selectedChapters = mistakeChapter === 'all' ? chapterNumbers() : [Number(mistakeChapter)];
      const available = bank.filter(q => selectedChapters.includes(q.chapter) && progress.attempts[q.id]?.last === 'incorrect');
      const count = Math.max(5, Math.min(20, available.length));
      formOverride = { ...defaults(), chapters: selectedChapters, mode: 'mistakes', count,
        priority: available.length ? Math.round(available.filter(q => q.important).length / available.length * 100) : 80 };
      go('build');
      break;
    }
    case 'export': {
      const file = new Blob([JSON.stringify({ ...progress, active: null }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'it112-progress.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      break;
    }
    case 'import':
      main.querySelector('#import-file').click();
      break;
    case 'reset':
      if (!window.confirm('Delete all quiz progress, history and settings in this browser?')) break;
      progress = emptyProgress();
      save();
      setTheme();
      settingsMessage = storageNote || 'Progress reset.';
      render();
      break;
  }
}

document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});
main.addEventListener('click', handleClick);
main.addEventListener('input', event => {
  if (event.target.form?.id === 'builder' && event.target.name !== 'mode') updateAvailability(event.target.form);
});
main.addEventListener('change', event => {
  const input = event.target;
  if (input.form?.id === 'answers') {
    if (progress.active.locked.includes(progress.active.index)) return;
    setCurrentAnswer([...input.form.querySelectorAll('input:checked')].map(option => option.value));
  }
  else if (input.form?.id === 'builder' && input.name === 'mode') {
    const mode = input.value;
    const values = readForm(input.form);
    if (mode === 'final') {
      builderBeforeFinal = {
        ...values,
        count: Number(input.form.elements.count.value),
        chapters: [...input.form.querySelectorAll('[name="chapter"]:checked')].map(box => Number(box.value)),
        types: [...input.form.querySelectorAll('[name="type"]:checked')].map(box => box.value),
        difficulty: input.form.elements.difficulty.value,
      };
      formOverride = { ...defaults(), mode, count: 40, types: ['mc', 'tf', 'matching'], timer: 60, priority: values.priority };
    } else {
      formOverride = input.form.elements.count.disabled
        ? { ...defaults(), ...builderBeforeFinal, mode, priority: values.priority }
        : values;
    }
    render();
    main.querySelector('[name="mode"]').focus({ preventScroll: true });
  } else if (input.id === 'theme') {
    progress.theme = input.value;
    save();
    setTheme();
  } else if (input.id === 'mistake-chapter' || input.id === 'mistake-kind') {
    if (input.id === 'mistake-chapter') mistakeChapter = input.value;
    else mistakeKind = input.value;
    render();
    document.getElementById(input.id).focus({ preventScroll: true });
  } else if (input.id === 'import-file') importProgress(input.files[0]);
});
main.addEventListener('submit', event => {
  event.preventDefault();
  if (event.target.id !== 'builder') return;
  const values = readForm(event.target);
  const outcome = selectQuestions(bank, values, progress);
  if (outcome.error) {
    const note = event.target.querySelector('#build-message');
    note.innerHTML = `<p>${escapeHTML(outcome.error)}</p>${outcome.suggestion === null || outcome.suggestion === undefined
      ? '' : `<button type="button" data-action="use-priority" data-value="${outcome.suggestion}">Use ${outcome.suggestion}% priority</button>`}`;
    return;
  }
  if (progress.active && !window.confirm('Replace the quiz in progress?')) return;
  progress.preferences = values;
  startQuiz(outcome.questions, values);
});

function updateClock() {
  const active = progress.active;
  if (!active?.expires) return;
  const seconds = Math.ceil((active.expires - Date.now()) / 1000);
  if (seconds <= 0) {
    finishQuiz(true);
    return;
  }
  const display = main.querySelector('#timer');
  if (display) display.textContent = `Time left ${timeText(seconds)}`;
}

async function readJSON(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(`Could not load ${path}.`);
  return response.json();
}

async function init() {
  try {
    chapters = await readJSON('./data/chapters.json');
    bank = (await Promise.all(chapters.map(chapter => readJSON(`./data/chapter-${chapter.number}.json`)))).flat();
    validateBank(chapters, bank);
    lookup = new Map(bank.map(question => [question.id, question]));
    load();
    setTheme();
    media.addEventListener('change', setTheme);
    window.addEventListener('hashchange', () => render(true));
    render();
    updateClock();
    setInterval(updateClock, 500);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    }
  } catch (error) {
    console.error(error);
    main.innerHTML = `${title('Question bank unavailable', 'Reload the page or check that all website files were uploaded. If you are previewing locally, use a local web server.')}<button type="button" id="reload">Reload</button>`;
    main.querySelector('#reload').addEventListener('click', () => location.reload());
  }
}
init();
