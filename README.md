# Music Tech revision

Revision app for the two written papers in Edexcel A level Music Technology (9MT0): Component 3 and Component 4.

Live at https://iolom.github.io/music-tech-revision/

Plain HTML, CSS and JavaScript with no build step, no accounts and no tracking. Scores stay in the browser's storage, and audio clips you load never leave your device. It works offline after the first visit.

| File | What's in it |
| --- | --- |
| `content.js` | The ten topics and their revision decks |
| `questions.js` | The question bank. Only add questions at the end of a topic's list, because saved scores use the position |
| `diagrams.js` | Diagrams, drawn as SVG |
| `app.js` | Timer, marking, sessions and the planner summary |

Run it locally with `node serve.mjs`, then open http://localhost:5830.

Questions and notes are original. Not affiliated with Pearson.
