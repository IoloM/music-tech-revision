# Music Tech revision

Revision app for the two written papers in Edexcel AS Music Technology (8MT0): Component 3 and Component 4.

Live at https://iolom.github.io/music-tech-revision/

Plain HTML, CSS and JavaScript with no build step, no accounts and no tracking. Scores stay in the browser's storage, and audio clips you load never leave your device. It works offline after the first visit.

| File | What's in it |
| --- | --- |
| `content.js` | The ten topics and their revision decks |
| `questions.js` | The question bank. Only add questions at the end of a topic's list, because saved scores use the position. `A_LEVEL_ONLY` hides questions outside the AS specification |
| `diagrams.js` | Diagrams, drawn as SVG |
| `exams.js` | Structure of the 2018–2025 AS papers: parts, marks, topics and links. No question wording |
| `papers.js` | Past paper mode: loading files, PDF viewer, paper clock, marking |
| `vendor/` | [PDF.js](https://mozilla.github.io/pdf.js/) 4.10.38 (Apache 2.0) and its fonts |
| `app.js` | Timer, marking, sessions and the planner summary |

Papers, mark schemes and recordings belong to Pearson and the artists, so they're not in this repo and must never be added. The user loads their own copies, which stay in the browser's IndexedDB.

Run it locally with `node serve.mjs`, then open http://localhost:5830.

Questions and notes are original. Not affiliated with Pearson.

On the Mac that has the packs folder next to this one, `node serve.mjs` also offers the packs, and the app loads them by itself at http://localhost:5830.

## Tests

`node --test tests/run.test.mjs` checks the summary format, topic labels, question ids, grades and saved scores. Run it before every push. After adding questions, run it once with `UPDATE_IDS=1`.
