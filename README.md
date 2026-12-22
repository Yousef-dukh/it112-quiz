# IT 112 Study Room

An English-language quiz website for IT 112 final exam review. The bank has 703 questions across all nine chapters. Every answer review includes a chapter-local slide number and the corresponding page of the combined course PDF.

## Study modes

| Mode | What it does |
|---|---|
| Practice | Check answers as you go, reveal hints, and read feedback and slide references. |
| Exam | Use an optional timer, navigate freely, flag questions, and see answers after submission. |
| Mistakes | Review previously missed questions or build a quiz from those still to review. A later correct answer marks a question mastered. |
| Final simulation | Take 40 equally weighted multiple-choice, True/False and matching questions. Chapters 3–9 have higher weights. The format and 60-minute starting timer are approximations. The timer and slide priority can be adjusted. |

Choose 5–100 questions, select chapters and types, and filter by difficulty. The priority slider starts at 80%. The app rounds the slider to the nearest whole question and reports when the exact requested split is unavailable. When studying Chapter 1 or 2 alone, select 0% priority. If there are fewer than five mistakes, review individual questions on the Mistakes page.

A matching question counts as answered when every row is filled. It earns its point when every pair is correct. Multiple Select earns its point when the complete selection is correct. Unanswered questions are included in the final score denominator.

## Publish from your Mac with GitHub Pages

1. Download the ZIP. In Finder, double-click it and open the extracted `it112-quiz` folder. Keep that Finder window open. Use **Shift–Command–Period** to see the hidden `.nojekyll` file.
2. Sign in at [GitHub](https://github.com/) and open [New repository](https://github.com/new). Enter `it112-quiz` as the repository name, choose **Public**, enable **Add README**, and click **Create repository**. If you already have a repository for this quiz, open it and use the same repository name to keep its URL.
3. In the repository’s **Code** tab, select **Add file → Upload files**. From the open Finder folder, select and drag the files **inside** `it112-quiz` into the upload area. Keep `data` and `tools` as folders. The file list should show `index.html` at the repository root and `data/chapters.json` in the `data` folder. Include `.nojekyll`; if Finder skipped it, use **Add file → Create new file** and create a root file named `.nojekyll` containing a single line such as `# Static site`.
4. Enter a commit message such as `Publish IT 112 Study Room`. Choose **Commit directly to main** if offered, then click **Commit changes**. If GitHub requires a new branch, create it, open the pull request, and merge it into the default branch.
5. Open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**. Set **Branch** to **main** and the folder to **/(root)**, then click **Save**. Use the repository’s actual default branch if it has a different name.
6. Open **Actions** and wait for the Pages build and deployment to succeed. Return to **Settings → Pages** and click **Visit site**. The URL usually takes the form `https://YOUR-USERNAME.github.io/it112-quiz/`.
7. Open the live link in a Safari Private Window. Check that the home screen shows **703 questions**, complete a five-question quiz, and confirm that the result displays its chapter and slide references. Try the same URL on your iPhone or iPad, then copy the exact HTTPS URL to WhatsApp.
8. For updates, upload or commit changes to the same publishing branch. GitHub Pages redeploys without changing the link.

[GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Upload files to GitHub](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)

## Preview on your Mac

Open Terminal in the extracted `it112-quiz` folder and run `python3 -m http.server 8000`. Open [http://localhost:8000](http://localhost:8000) in your browser. On Windows, the equivalent is `py -m http.server 8000`. The local command is only for previewing. GitHub Pages serves the files after publication.

## Progress and offline use

The site stores each student’s progress and current quiz in the browser. Completed progress can be transferred through **Settings → Export progress** and **Import progress**. Import replaces the receiving browser’s progress after confirmation. Clearing site data or using a private window can remove saved progress. The active quiz can be resumed in the same browser. Backups include completed results and preferences.

A service worker preloads the site and question JSON for offline use after a successful first visit on HTTPS or localhost. Offline availability depends on the browser retaining the cache. Other students’ progress is independent and the app has no analytics or account system.

## Project files

| Path | Purpose |
|---|---|
| `index.html`, `styles.css` | Site shell and responsive presentation |
| `app.js` | Screens, timer, scoring flow and storage |
| `engine.js` | Bank validation, quiz selection and grading |
| `data/chapters.json` | Verified chapter boundaries and priority slide/page mapping |
| `data/chapter-1.json` to `data/chapter-9.json` | Question records with answers and feedback |
| `sw.js` | Offline cache. Increment the cache version when publishing revised website files or questions. |
| `COVERAGE.md` | Source map, per-chapter coverage and known gaps |
| `tools/check.mjs` | Dependency-free bank and quiz-engine checks |

## Edit questions

Each chapter has one JSON array. Add a record by copying a question of the same type from that chapter. Use a stable, globally unique `id`; keep the same ID for wording edits that preserve what the question tests. Allocate a new ID for a different question.

- Set `chapter`, `slide`, `page` and `important` using `data/chapters.json`. Slides and PDF pages are 1-indexed. The PDF page is the chapter’s start page plus its local slide number minus one.
- Use `easy`, `medium` or `hard` for `difficulty`. Supply a topic, a clear prompt and a hint.
- Use `mc`, `tf`, `ms` or `matching` for `type`. Choice questions have an `options` array; each option needs an `id`, `text` and `feedback`. Set `correct` to an array of correct IDs. Use one ID for multiple choice and True/False. Use two or three IDs for Multiple Select. True/False must use the IDs `true` and `false`.
- Matching questions use `pairs` with `left`, `right` and `feedback` for each match. Use unique right-side values.
- To remove an item, delete its JSON record. A changed answer key or removed ID can invalidate older saved results and imports that reference the item. Export progress before a breaking bank revision. A production maintainer can keep a separate archival version of a bank for prior results.
- Run `node tools/check.mjs` and preview a quiz. Increment the cache version in `sw.js`, then commit the updates.

## Verification status

Node checks verified the bank schema, chapter-to-page mapping, normalized prompt uniqueness, answer keys, question selection, score calculation and progress data. The website was served under an /it112-quiz/ subdirectory during browser testing. The public project contains the quiz and its references. The supplied PDF and revision screenshots are kept out of the deployment files.

WebKit browser tests used 390 px, 768 px and 1,440 px viewports for the phone, tablet and desktop layouts. They exercised quiz filters, each question type, grading, exam timing, navigation, flags, active-quiz reload, mistakes and mastery, statistics, themes, and progress export, reset and import. Caching was verified in WebKit by disconnecting the local server from the site resources and reloading. A live GitHub Pages deployment and hands-on testing on physical iOS and Android devices remain unverified. See the coverage report for the ten priority section dividers and source notes.
