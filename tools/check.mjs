import assert from 'node:assert/strict';
import fs from 'node:fs';
import { accuracy, aggregate, emptyProgress, grade, selectQuestions, validateBank, validateProgress } from '../engine.js';

const read = name => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const catalog = read('chapters');
const bank = catalog.flatMap(chapter => read(`chapter-${chapter.number}`));
const lookup = new Map(bank.map(question => [question.id, question]));
const chapters = catalog.map(chapter => chapter.number);
const settings = { mode: 'practice', chapters, types: ['mc', 'tf', 'matching', 'ms'], difficulty: 'mixed', count: 40, priority: 80, timer: 0 };
const progress = emptyProgress();

validateBank(catalog, bank);
assert.throws(() => validateBank(catalog, bank.slice(0, 10)), /no questions/);
assert.throws(() => validateBank(catalog, [...bank, bank[0]]), /duplicated/);
assert.deepEqual(catalog.flatMap(chapter => chapter.priorityPages),
  catalog.flatMap(chapter => chapter.prioritySlides.map(slide => chapter.start + slide - 1)));
assert.equal(catalog[0].start, 1);
assert.equal(catalog.at(-1).end, 655);
for (const [i, chapter] of catalog.entries()) {
  if (i) assert.equal(chapter.start, catalog[i - 1].end + 1);
}
for (let run = 0; run < 80; run++) {
  for (const p of [0, 25, 80, 100]) {
    const selection = selectQuestions(bank, { ...settings, priority: p }, progress);
    assert.equal(selection.questions.length, 40);
    assert.equal(new Set(selection.questions.map(question => question.id)).size, 40);
    assert.equal(selection.questions.filter(question => question.important).length, Math.round(40 * p / 100));
  }
  const final = selectQuestions(bank, { ...settings, mode: 'final', types: ['mc', 'tf', 'matching'] }, progress).questions;
  assert.equal(final.length, 40);
  assert.equal(new Set(final.map(question => question.type)).size, 3);
  assert.equal(new Set(final.map(question => question.chapter)).size, 9);
  assert.ok(final.filter(question => question.chapter >= 3).length >= 32);
}
const single = selectQuestions(bank, { ...settings, count: 5, chapters: [1], priority: 0 }, progress);
assert.ok(single.questions.every(question => question.chapter === 1 && !question.important));
const unavailable = selectQuestions(bank, { ...settings, count: 5, chapters: [1], priority: 80 }, progress);
assert.equal(unavailable.suggestion, 0);
assert.ok(unavailable.error);
for (const type of settings.types) {
  const sample = selectQuestions(bank, { ...settings, count: 5, types: [type], difficulty: 'medium' }, progress).questions;
  assert.ok(sample.every(question => question.type === type && question.difficulty === 'medium'));
}
const selectedTF = selectQuestions(bank, { ...settings, count: 20, types: ['tf'] }, progress).questions;
assert.equal(selectedTF.filter(question => question.correct[0] === 'true').length, 10);

for (const question of bank) {
  assert.equal(grade(question, []), 'unanswered');
  if (question.type === 'matching') {
    const correct = question.pairs.map(pair => pair.right);
    assert.equal(grade(question, correct), 'correct');
    assert.equal(grade(question, correct.slice(1)), 'unanswered');
    assert.equal(grade(question, [...correct.slice(1), correct[0]]), 'incorrect');
  } else {
    assert.equal(grade(question, [...question.correct].reverse()), 'correct');
    const distractor = question.options.find(option => !question.correct.includes(option.id));
    assert.equal(grade(question, [distractor.id]), 'incorrect');
    if (question.type === 'ms') assert.equal(grade(question, question.correct.slice(0, 1)), 'incorrect');
  }
}

const missed = bank.filter(question => question.important).slice(0, 8);
progress.attempts = Object.fromEntries(missed.map(question => [question.id, { right: 0, wrong: 1, last: 'incorrect' }]));
progress.attempts[missed[0].id] = { right: 1, wrong: 1, last: 'correct' };
const mistakes = selectQuestions(bank, { ...settings, mode: 'mistakes', priority: 100, count: 5 }, progress).questions;
assert.ok(mistakes.every(question => progress.attempts[question.id].last === 'incorrect'));
progress.preferences = settings;
assert.deepEqual(validateProgress(JSON.parse(JSON.stringify(progress)), lookup), progress);
assert.equal(validateProgress({ ...progress, preferences: { ...settings, priority: '<bad>' } }, lookup), null);
assert.equal(accuracy(31, 40), 78);
assert.deepEqual(aggregate([{ chapter: 1, status: 'correct', count: 2 }], 'chapter'),
  [{ group: 1, correct: 2, incorrect: 0, unanswered: 0, total: 2 }]);
console.log(`Validated ${bank.length} questions, references, filters, simulation, scoring and progress data.`);
