export const TYPES = {
  mc: 'Multiple choice',
  tf: 'True / False',
  matching: 'Matching',
  ms: 'Multiple select',
};

export const DIFFICULTIES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const MODES = ['practice', 'exam', 'mistakes', 'final'];
export const emptyProgress = () => ({ version: 1, theme: 'system', preferences: null, attempts: {}, history: [], active: null });
export const accuracy = (correct, total) => total ? Math.round(correct * 100 / total) : 0;
export const normalized = (values = []) => [...new Set(values)].sort();
export const hasAnswer = (question, answer) => Array.isArray(answer) && (question.type === 'matching'
  ? question.pairs.every((_, index) => typeof answer[index] === 'string' && answer[index].length > 0)
  : answer.length > 0);

export function grade(question, answer) {
  if (!hasAnswer(question, answer)) return 'unanswered';
  if (question.type === 'matching') {
    return question.pairs.every((pair, index) => pair.right === answer[index]) ? 'correct' : 'incorrect';
  }
  return JSON.stringify(normalized(answer)) === JSON.stringify(normalized(question.correct)) ? 'correct' : 'incorrect';
}

export function shuffle(items, random = Math.random) {
  const output = [...items];
  for (let i = output.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [output[i], output[j]] = [output[j], output[i]];
  }
  return output;
}

export function matchesFilters(question, settings, progress) {
  return settings.chapters.includes(question.chapter)
    && settings.types.includes(question.type)
    && (settings.difficulty === 'mixed' || question.difficulty === settings.difficulty)
    && (settings.mode !== 'mistakes' || (progress.attempts[question.id]?.wrong > 0 && progress.attempts[question.id].last === 'incorrect'));
}

export function selectQuestions(bank, settings, progress, random = Math.random) {
  const { count, priority, mode } = settings;
  if (!Number.isInteger(count) || count < 5 || count > 100 || !Number.isInteger(priority) || priority < 0 || priority > 100) {
    return { error: 'Choose 5–100 questions and a priority between 0% and 100%.' };
  }
  if (!settings.chapters.length || !settings.types.length) return { error: 'Select at least one chapter and one question type.' };
  const selected = shuffle(bank.filter(question => matchesFilters(question, settings, progress)), random);
  const pools = { priority: selected.filter(question => question.important), other: selected.filter(question => !question.important) };
  const priorityTarget = Math.round(count * priority / 100);
  const otherTarget = count - priorityTarget;
  const low = Math.max(0, count - pools.other.length);
  const high = Math.min(count, pools.priority.length);
  if (priorityTarget < low || priorityTarget > high) {
    const feasible = low <= high
      ? Array.from({ length: 101 }, (_, n) => n).filter(percent => {
        const target = Math.round(count * percent / 100);
        return target >= low && target <= high;
      })
      : [];
    const suggestion = feasible.length ? (low === 0 && high === 0 ? 0 : high === count && low === count ? 100
      : feasible.reduce((closest, value) => Math.abs(value - priority) < Math.abs(closest - priority) ? value : closest)) : null;
    return { error: `This quiz needs ${priorityTarget} priority and ${otherTarget} other questions. These filters have ${pools.priority.length} priority and ${pools.other.length} other questions.`, suggestion };
  }
  const limits = { priority: priorityTarget, other: otherTarget };
  const chapterCounts = new Map();
  const typeCounts = new Map();
  const truthCounts = { true: 0, false: 0 };
  const questions = [];
  const rank = (question) => {
    const chapterWeight = mode === 'final' && question.chapter > 2 ? 3 : 1;
    const truthValue = question.type === 'tf' ? question.correct[0] : null;
    const excess = truthValue ? Math.max(0, truthCounts[truthValue] - truthCounts[String(truthValue !== 'true')]) : 0;
    return (chapterCounts.get(question.chapter) ?? 0) / chapterWeight * 3
      + (typeCounts.get(question.type) ?? 0) * 0.6
      + excess * 10
      + (progress.attempts[question.id] ? 3 : 0);
  };
  for (let index = 0; index < count; index++) {
    const key = limits.priority > 0 && (limits.other === 0 || limits.priority / (count - index) >= priorityTarget / count) ? 'priority' : 'other';
    const pool = pools[key];
    let best = 0;
    for (let candidate = 1; candidate < pool.length; candidate++) {
      if (rank(pool[candidate]) < rank(pool[best])) best = candidate;
    }
    const [question] = pool.splice(best, 1);
    questions.push(question);
    limits[key]--;
    chapterCounts.set(question.chapter, (chapterCounts.get(question.chapter) ?? 0) + 1);
    typeCounts.set(question.type, (typeCounts.get(question.type) ?? 0) + 1);
    if (question.type === 'tf') truthCounts[question.correct[0]]++;
  }
  return { questions: shuffle(questions, random), priorityTarget };
}

export function aggregate(rows, key) {
  const counts = new Map();
  for (const row of rows) {
    const group = row[key];
    const result = counts.get(group) ?? { group, correct: 0, incorrect: 0, unanswered: 0, total: 0 };
    const status = row.status;
    result[status] += row.count ?? 1;
    result.total += row.count ?? 1;
    counts.set(group, result);
  }
  return [...counts.values()];
}

export function validateBank(map, bank) {
  const ids = new Set();
  const prompts = new Set();
  const chapterNumbers = new Set();
  if (!Array.isArray(map) || map.length !== 9 || !Array.isArray(bank)) throw new Error('Chapter catalog is missing.');
  for (const chapter of map) {
    if (chapterNumbers.has(chapter.number) || !Array.isArray(chapter.prioritySlides)
      || chapter.end - chapter.start + 1 !== chapter.total || typeof chapter.title !== 'string'
      || !chapter.prioritySlides.every(slide => Number.isInteger(slide) && slide >= 1 && slide <= chapter.total)) {
      throw new Error('Invalid chapter catalog.');
    }
    chapterNumbers.add(chapter.number);
  }
  for (const question of bank) {
    const chapter = map.find(entry => entry.number === question.chapter);
    const prompt = question.prompt?.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!prompt || typeof question.id !== 'string' || ids.has(question.id) || prompts.has(prompt)
      || !chapter || !Number.isInteger(question.slide) || question.slide < 1 || question.slide > chapter.total
      || question.page !== chapter.start + question.slide - 1 || question.important !== chapter.prioritySlides.includes(question.slide)
      || !Object.hasOwn(TYPES, question.type) || !Object.hasOwn(DIFFICULTIES, question.difficulty) || !question.topic || !question.hint) {
      throw new Error(`Invalid or duplicated question ${question.id}.`);
    }
    ids.add(question.id);
    prompts.add(prompt);
    if (question.type === 'matching') {
      if (!Array.isArray(question.pairs) || question.pairs.length < 2
        || question.pairs.some(pair => !pair.left || !pair.right || !pair.feedback)
        || new Set(question.pairs.map(pair => pair.right)).size !== question.pairs.length) {
        throw new Error(`Invalid matching choices for ${question.id}.`);
      }
      continue;
    }
    const choices = question.options?.map(option => option.id) ?? [];
    const expected = question.type === 'tf' ? 2 : 4;
    if (choices.length !== expected || new Set(choices).size !== choices.length
      || question.options.some(option => !option.id || !option.text || !option.feedback)
      || !Array.isArray(question.correct) || !question.correct.every(id => choices.includes(id))
      || new Set(question.correct).size !== question.correct.length
      || (question.type === 'ms' ? question.correct.length < 2 || question.correct.length === choices.length : question.correct.length !== 1)
      || (question.type === 'tf' && (!choices.includes('true') || !choices.includes('false')))) {
      throw new Error(`Invalid answers for ${question.id}.`);
    }
  }
  if (map.some(chapter => !bank.some(question => question.chapter === chapter.number))) throw new Error('A chapter has no questions.');
}

export function validSettings(values) {
  return values && MODES.includes(values.mode)
    && Number.isInteger(values.count) && values.count >= 5 && values.count <= 100
    && Number.isInteger(values.priority) && values.priority >= 0 && values.priority <= 100
    && Number.isInteger(values.timer) && values.timer >= 0 && values.timer <= 240
    && Array.isArray(values.chapters) && values.chapters.length > 0
    && values.chapters.every(chapter => Number.isInteger(chapter) && chapter >= 1 && chapter <= 9)
    && Array.isArray(values.types) && values.types.length > 0 && values.types.every(type => Object.hasOwn(TYPES, type))
    && (values.difficulty === 'mixed' || Object.hasOwn(DIFFICULTIES, values.difficulty));
}

function validAnswer(question, answer) {
  if (answer === null) return true;
  if (!Array.isArray(answer)) return false;
  if (question.type === 'matching') {
    return answer.length === question.pairs.length
      && answer.every(value => value === '' || question.pairs.some(pair => pair.right === value))
      && new Set(answer.filter(Boolean)).size === answer.filter(Boolean).length;
  }
  return answer.every(value => question.options.some(option => option.id === value))
    && new Set(answer).size === answer.length && (question.type === 'ms' || answer.length <= 1);
}

function validHistory(item, lookup) {
  return item && typeof item.id === 'string' && typeof item.finishedAt === 'string' && Number.isFinite(Date.parse(item.finishedAt))
    && Number.isFinite(item.seconds) && item.seconds >= 0 && MODES.includes(item.mode)
    && validSettings(item.settings) && item.settings.mode === item.mode
    && Array.isArray(item.rows) && item.settings.count === item.rows.length
    && new Set(item.rows.map(row => row?.id)).size === item.rows.length
    && item.rows.every(row => row && lookup.has(row.id) && validAnswer(lookup.get(row.id), row.answer)
      && grade(lookup.get(row.id), row.answer) === row.status);
}

export function validActive(active, lookup) {
  if (!active || typeof active.id !== 'string' || !validSettings(active.settings)
    || !Array.isArray(active.items) || active.items.length !== active.settings.count
    || new Set(active.items.map(item => item?.id)).size !== active.items.length
    || !Array.isArray(active.answers) || active.answers.length !== active.items.length
    || !Number.isInteger(active.index) || active.index < 0 || active.index >= active.items.length
    || !Number.isFinite(active.started) || !(active.expires === null || Number.isFinite(active.expires))) return false;
  for (const list of [active.locked, active.flags, active.hints]) {
    if (!Array.isArray(list) || list.some(index => !Number.isInteger(index) || index < 0 || index >= active.items.length)) return false;
  }
  return active.items.every((item, index) => {
    const question = lookup.get(item?.id);
    if (!question || !Array.isArray(item.order) || !validAnswer(question, active.answers[index])) return false;
    const options = question.type === 'matching' ? question.pairs.map(pair => pair.right) : question.options.map(option => option.id);
    return item.order.length === options.length && new Set(item.order).size === options.length
      && item.order.every(value => options.includes(value));
  });
}

export function validateProgress(raw, lookup) {
  if (!raw || raw.version !== 1 || !['system', 'light', 'dark'].includes(raw.theme)
    || !(raw.preferences === null || validSettings(raw.preferences))
    || !raw.attempts || Array.isArray(raw.attempts) || typeof raw.attempts !== 'object'
    || !Array.isArray(raw.history) || !raw.history.every(item => validHistory(item, lookup))
    || new Set(raw.history.map(item => item.id)).size !== raw.history.length) return null;
  for (const [id, entry] of Object.entries(raw.attempts)) {
    if (!lookup.has(id) || !entry || !Number.isInteger(entry.right) || !Number.isInteger(entry.wrong)
      || entry.right < 0 || entry.wrong < 0
      || (entry.last === 'correct' ? entry.right < 1 : entry.last === 'incorrect' ? entry.wrong < 1 : true)) return null;
  }
  return { ...emptyProgress(), theme: raw.theme, preferences: raw.preferences, attempts: raw.attempts, history: raw.history };
}
