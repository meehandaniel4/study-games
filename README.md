# Finalium

A chem final study game for your phone. Plain HTML/CSS/JS, no build step: open `index.html` or host it on GitHub Pages.

## Modes
- **Smart study**: 15 questions a round. Misses come back later in the same round and sooner next time; stuff you get right spaces out.
- **Quiz**: your own setup (topics, difficulty, multiple choice / true-false / typed, timer, test mode, order)
- **Boss fights**: one boss per topic plus THE FINAL. 3 hearts, combos hit harder, hard questions crit.
- **Speed run**: 60 seconds; 3 in a row adds 3 seconds, a miss costs 2
- **Flashcards**: tap to flip, sort into "got it" or "again"
- **Match**: pair 6 questions with their answers as fast as you can
- **Missed ones**: replays everything you've gotten wrong
- **My own questions**: add your own, one at a time or pasted in bulk

Also: sound effects (can be muted), combos, levels named after elements, topic mastery bars, a daily goal and day streak, a countdown to the final, and stamps to collect. Progress saves in your browser.

## Study sets
- `sets/chem-practice.js`: Chemistry Practice, 196 original questions that stick to what the Big Time Review sheet covers, sorted into the sheet's 15 topics
- `sets/chem-review-sheet.js`: Review Sheet Drill, 148 questions from the review sheet itself (with fixes where the answer key looked wrong)

Every question has a short explanation. To add a set, copy one of those files, change its `id`, `title` and `items`, and add a `<script>` tag for it in `index.html`.

## Fonts
Bricolage Grotesque, IBM Plex Mono and Caveat, self-hosted in `fonts/`. All three are under the SIL Open Font License 1.1.
