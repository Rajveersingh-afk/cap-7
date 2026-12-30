# Cap 7

A French tutor for the TEF Canada, from A1 to B2. "Cap" is French for a ship's heading, and 7 is for NCLC 7.
Plain HTML, CSS and JavaScript. There is nothing to install or build to run it.

- **Today**: where your pace leads, what to do now, how the six kinds of questions are going, and your last 14 days.
- **A1, A2, B1, B2**: the chapters. Each has five key points, about 50 words, a dialogue or a text, and 30 questions.
  A1 is written. The other levels show their plan.
- **Exam**: the scores you need, the thirteen parts of the test, outside mock tests and when to take them, and your scores.
- **Your French**: every sentence you wrote or said yourself, with Claude's corrections.

## How the questions work

Each key point is asked six ways: recognize it, recall it, transform it, fix a mistake and say why, hear it, use it in a
sentence of your own. Every question has a twin that asks the same thing in other words.

- 24 right out of 30 is a pass. Passing again a week later, with recordings that play once, makes the chapter learned.
- A missed question comes back after 1, 3, 7, 16 and 35 days, in its other wording. Miss it again and it starts over.
- Finishing a set of ten or more ticks French in Dash for that day.

Keys: `1` to `4` pick an answer, `Enter` checks and goes on, `↑` goes through the accents of the letter you just typed,
`↓` plays a recording again, `Esc` stops.

## Sound

France is recorded: every word and sentence has a small file in `audio/`, made with computer voices and checked by two
speech recognizers. The other accents use the browser's own voices.
Microsoft Edge has good ones for Québec, Belgium and Switzerland. The microphone also uses the browser: Edge and Chrome
send what you say to Microsoft or Google to write it down.

## Where the data is

No answers, scores or names are in this repo. They're in the Supabase project that Dash uses, in the table `public.cap7`,
and only you can read your rows. The login is the one from Dash: sign in to one and you're signed in to both.
To change something from outside, change `data` in its row. The site picks it up within a minute.

| list | id | data |
| --- | --- | --- |
| `settings` | `main` | `hours` (a day, the goal), `until` (when to be ready), `aloud` (read answers aloud) |
| `chapters` | `a1-03` | `opened`, `passed` and `learned` (days), `proveOn`, `tries` (each with `on`, `v`, `right` and `r`, one 1 or 0 per question), `run` (a set left halfway) |
| `cards` | `a1-03.2.fix` | a missed question: `due`, `step` (0 to 5), `v` (which wording is next), `wrong` (how often), `said` (the last wrong answer) |
| `days` | `2026-12-30` | `sec` (time studied), `n` and `ok` (questions, right ones), `by` (the same for each angle), `dash` (ticked there) |
| `work` | anything | a sentence of your own: `ask`, `said`, `model`, `chapter`, `point`, `angle`, `on`, `at`, `spoken`, `kind`, and `mark` once it's marked |
| `mocks` | anything | `name`, `on`, `skill`, `score`, `of` |

## Marking: "mark my French"

For Claude. Read what's waiting, judge it, and write the marks back:

```sql
select id, data from public.cap7 where list = 'work' and data->'mark' is null order by data->>'at';

update public.cap7 set data = data || '{"mark": {"ok": false, "fixed": "Je vous présente Nadia.", "note": "*Présenter* takes an accent.", "on": "2026-12-31"}}'
where list = 'work' and id = '...';
```

- `ok` is true when a careful reader would find nothing to correct. A missing accent makes it false.
- `fixed` is the sentence corrected with as few changes as possible, keeping the learner's own words.
- `note` is one or two short sentences on the mistake that matters most, in English, with French between `*stars*`.
- `kind` is `use` for a sentence of the learner's own. `check` means the site refused an answer that the learner thinks is
  right too, and `right` is the answer it wanted. If it is right, set `ok` to true and add it to the chapter file. If not, set `ok` to false
  and bring the question back: set its row in `cards` to due tomorrow, step 0.
- From B1 on, longer texts are judged on the exam's two criteria: does it do its job (situation, order, clear and developed
  ideas), and the language (vocabulary, sentences, tenses, spelling). Give an estimated NCLC level and say it's an estimate.

## Changing or adding a chapter

The chapters are text files in `chapters/`, and the format is explained at the top of `tools/build.py`.

```
python3 tools/build.py                          writes content/ and checks every question
python3 tools/audio.py --voices ~/voices        records what's new (see the top of the file for what it needs)
```

Then raise `VERSION` in `js/app.js` and every `?v=` in `index.html`, so browsers don't keep old copies.
`chapters/plan.txt` holds the titles of the chapters that aren't written yet.

## What's in each folder

```
index.html            the page, with every icon in it
css/style.css         the look, colours at the top
js/config.js          which database it uses (public values only)
js/ui.js              building elements, dates, messages, the pop-up form
js/speak.js           recordings, browser voices, accents, the microphone
js/text.js            showing French, comparing answers
js/store.js           saving, signing in, the link to Dash
js/progress.js        what comes back when, passing, pace, the clock
js/lesson.js          a chapter
js/quiz.js            the questions
js/home.js exam.js marks.js   the other screens
js/app.js             starting up and moving around
chapters/ content/    the chapters as written, and as the site reads them
audio/                recordings
tools/                build.py and audio.py
database/setup.sql    the table, and the rule that only you can read your rows
fonts/ lib/ img/      Newsreader and Instrument Sans, the Supabase library, icons
```

## Credits

The recordings in `audio/` are machine-generated. Sentences are said by [Supertonic 3](https://huggingface.co/Supertone/supertonic-3)
(OpenRAIL-M: anyone who shares them has to say that they're machine-generated). Single words are said by the
[Piper](https://github.com/OHF-Voice/piper1-gpl) voice *siwis*, from the
[SIWIS French Speech Synthesis Database](https://datashare.ed.ac.uk/handle/10283/2353) (CC BY 4.0). The fonts are under the SIL Open
Font License, and the Supabase library under MIT.

The questions are original and follow the format of the TEF. This site isn't connected to the TEF or to the Paris
Chamber of Commerce, and its scores aren't official.
