import fs from 'node:fs';

const read = name => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const catalog = read('chapters');
const bank = catalog.flatMap(chapter => read(`chapter-${chapter.number}`));

function ranges(list) {
  const groups = [];
  for (const number of list) {
    const last = groups.at(-1);
    if (last && last[1] + 1 === number) last[1] = number;
    else groups.push([number, number]);
  }
  return groups.map(([a, b]) => a === b ? String(a) : `${a}–${b}`).join(', ') || '—';
}

const overview = bank.filter(q => q.important);
const priorityCovered = new Set(overview.map(q => q.page)).size;
const priorityAll = catalog.flatMap(chapter => chapter.prioritySlides).length;
const lines = [
  '# IT 112 question bank coverage',
  '',
  `The bank contains **${bank.length} questions**. **${overview.length}** cite priority slides and **${bank.length - overview.length}** cite other slides. It includes questions on **${priorityCovered} of ${priorityAll}** priority slides. The builder samples at 80% priority by default when the filters can supply that share.`,
  '',
  '## Verified chapter map',
  '',
  'Page numbers below are 1-indexed positions in the submitted 655-page combined PDF. Each chapter begins with local slide 1.',
  '',
  '| Chapter | Title | PDF pages | Total slides | Important chapter-local slides | Corresponding PDF pages |',
  '|---:|---|---:|---:|---|---|',
  ...catalog.map(c => `| ${c.number} | ${c.title} | ${c.start}–${c.end} | ${c.total} | ${ranges(c.prioritySlides)} | ${ranges(c.priorityPages)} |`),
  '',
  '## Questions per chapter',
  '',
  '| Chapter | Total | Priority | Other | Multiple choice | True/False | Matching | Multiple select | Easy | Medium | Hard |',
  '|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ...[...catalog.map(c => [c.number, bank.filter(q => q.chapter === c.number)]), ['Total', bank]].map(([label, rows]) => {
    const priority = rows.filter(q => q.important).length;
    const types = ['mc', 'tf', 'matching', 'ms'].map(type => rows.filter(q => q.type === type).length);
    const levels = ['easy', 'medium', 'hard'].map(level => rows.filter(q => q.difficulty === level).length);
    return `| ${[label, rows.length, priority, rows.length - priority, ...types, ...levels].join(' | ')} |`;
  }),
  '',
  '## Priority slide coverage',
  '',
  '| Chapter | Covered priority slides | Priority slides without questions |',
  '|---:|---|---|',
  ...catalog.filter(c => c.prioritySlides.length).map(c => {
    const covered = new Set(overview.filter(q => q.chapter === c.number).map(q => q.slide));
    return `| ${c.number} | ${ranges(c.prioritySlides.filter(s => covered.has(s)))} | ${ranges(c.prioritySlides.filter(s => !covered.has(s)))} |`;
  }),
  '',
  '## Review of the 17 previously uncovered priority slides',
  '',
  '| Chapter | Added coverage | Verified section dividers |',
  '|---:|---|---|',
  '| 5 | 41, 42, 54 | 16, 46, 58, 67, 78 |',
  '| 6 | 64, 65 | 63, 79, 84 |',
  '| 8 | 31 | 32, 45 |',
  '| 9 | 23 | — |',
  '',
  'The ten dividers contain headings and, in some cases, a stock photo. Their substantive topics are tested from the teaching slides that follow. Chapter 9, Slide 23 is covered by an incident-recognition question on malware propagation.',
  '',
  '## Numbering and source notes',
  '',
  '- The PDF has no chapter bookmarks or embedded page labels. Chapter boundaries were identified from the visible chapter or section openings, the surrounding pages and the numbering resets where printed. The map uses printed slide numbers where present, and the local position from the verified chapter start where numbers are absent. No alternate printed slide-number sequence was identified.',
  '- Chapter 5 starts at PDF page 212 with the 5.1 Operating Systems section cover. Section labels such as 5.1 and 5.8 are headings, not slide numbers. PDF page 247 (Chapter 5, Slide 36) is a Registry Editor screenshot with no selectable slide text. It was read as an image.',
  '- Chapter 5, Slides 139–144 contain a marked repeated browser section. Slides 140–144 repeat Slides 134–138. They count as PDF pages in the mapping, and the corresponding quiz questions cite the earlier copies.',
  '- The continuation kept all 397 existing question records unchanged. The appendix items use new IDs, and the existing chapter map and slide numbering are unchanged.',
  '- Slides with older software and protocol examples are used as course examples. Questions omit ambiguous technical limits and use the context stated in the chapter for historical terminology.',
  `- This edition adds ${bank.length - 397} questions. It falls ${1_000 - bank.length} short of the 1,000-question target. Source references, answers, choices and explanations are included in the chapter JSON files.`,
  '',
];

fs.writeFileSync(new URL('../COVERAGE.md', import.meta.url), lines.join('\n'));
