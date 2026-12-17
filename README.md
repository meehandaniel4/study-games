# Study Games

A phone-friendly study game. Plain HTML/CSS/JS, no build step: open `index.html` or host it on GitHub Pages.

## Modes
- **Quiz**: multiple choice with streaks, XP, explanations, and an optional 20-second timer
- **Speed Round**: 60 seconds; 3 in a row adds 3 seconds, a miss costs 2
- **Flashcards**: tap to flip, sort into "Got it" or "Again"
- **Match**: pair 6 questions with their answers as fast as you can
- **Review Missed**: replays every question you've gotten wrong until you get it right

Progress, XP and best scores are saved in your browser.

## Study sets
- `sets/chem-practice.js`: Chemistry Practice, 194 original questions that stick to what the Big Time Review sheet covers, sorted into the sheet's 15 topics
- `sets/chem-review-sheet.js`: Review Sheet Drill, 148 questions from the review sheet itself (with fixes where the answer key looked wrong)

To add a set, copy one of those files, change its `id`, `title` and `items`, and add a `<script>` tag for it in `index.html`.
