# Languages

Local flash cards for essential words and phrases in 11 languages: Arabic, French, German,
Hebrew, Italian, Japanese, Korean, Mandarin, Russian, Spanish and Thai. Phrases 1–100 are the
original core list; 101–155 add what you need to help a visitor at home (offering help, giving
directions, checking someone is all right) and to get by abroad (taxis, signs, shopping, paying,
dietary needs, emergencies).

Open `index.html` in a browser. There is no build step, no server and no network access.

## Flash cards

- **Language**: one tab per language. Every language has the same phrases with the same
  numbers, so #1 is always "Hello".
- **Category**: everything, or one group (greetings, numbers, food, helping a visitor,
  emergencies, ...).
- **Show first**: which side you are quizzed from.
  - *English*: see the English, recall the word and its spelling.
  - *Native*: see the native script, recall how to say it and what it means.
  - *Phonetic*: see the pronunciation, recall the meaning and the spelling.
  - *Random*: one of the three, picked per card.
- **Order**: shuffled, or in order. In order, switching language keeps you on the same phrase,
  which is handy for comparing one phrase across languages.
- **Cards**: all, or only the ones not yet marked known.

The answer side shows the native spelling, the phonetic spelling (plus the "sounds like" line for
Mandarin, Japanese, Korean and Thai) and the English.

## Usage: formal, informal, and who is speaking

Every phrase is labelled **Any setting**, **Formal**, **Polite** or **Informal**. When you flip a
card, the Usage panel (beside the card, or under the buttons on a narrow window) shows that label,
a usage note, and the related phrases in two groups, each with its own speaker button:

- **Same meaning, different form**: the formal or informal counterpart, the form for a man or a
  woman speaking, and the form for addressing a man or a woman.
- **Different situation, different phrase**: what to say instead in another moment. Spanish
  "excuse me" is *disculpe* to get attention, *con permiso* to squeeze past, and *perdón* after
  bumping into someone.

With English first, the front of the card says exactly what is wanted: the form
("English · informal form") and, where the English is ambiguous, the situation
("Excuse me (getting someone's attention)").

The guide under the cards explains each language's rules for adults: when to use the formal "you",
what changes with the speaker's or listener's gender, and greeting etiquette.

**Speak** reads the phrase aloud using a voice installed on this computer. If the button is
disabled, add a voice for that language in System Settings → Accessibility → Spoken Content →
System Voice → Manage Voices.

**Mark known** ticks off a phrase. Ticks are saved per language in this browser, and a marked card
stays in the current deck until you restart it, so a slip is easy to undo.

## Keys

| Key | Action |
| --- | --- |
| `←` / `→` | previous / next card |
| `Space` (or `↑` / `↓`) | flip |
| `S` | speak |
| `K` | mark known / not known |
| `R` | restart the deck (reshuffles) |
| `[` / `]` | previous / next language |

## Data

- `data/csv/<Language>.csv`: one row per phrase (every language must have the same numbers), including its `Register`, `Situation` (the
  hint shown in brackets on the card) and `Usage notes`.
- `data/csv/variants/<Language>.csv`: the related phrases. Add as many rows per phrase number as
  you like. `Type` is `Same meaning` or `Other situation`; `Form` is the label shown.
- `data/csv/Usage Guide.csv` and `data/csv/Start Here.csv`: the etiquette and pronunciation notes
  shown under the cards.
- `data/phrases.js`: generated from the CSVs. After editing a CSV, run
  `python3 tools/build-data.py`.
