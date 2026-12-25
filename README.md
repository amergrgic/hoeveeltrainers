# Feyenoord head coach counter

Standalone single-file site: enter a date of birth, get the number of Feyenoord head coaches
(distinct people) and periods in charge that overlap your lifetime, up to today.

- `index.html` — the whole thing, UI copy in Dutch (`lang="nl"`, nl-NL dates, Dutch month abbreviations).
  Inline CSS, inline JS, inline dataset (72 head-coach periods by 58 men, 1921-05 → today, of which 20
  interim or waarnemend). No build step, no dependencies except the Google Fonts stylesheet (falls back
  to system fonts offline).
- Data: feyenoordhistorie.nl, "Trainers" — `https://feyenoordhistorie.nl/trainers/` — every head-coach
  period including interim-trainers and waarnemers (based on the Dutch Wikipedia list of Feyenoord
  trainers, completed with Delpher newspaper reports), updated 25 Dec 2026. Person ids come from
  voetbal.com where the person appears there (`pe…`), otherwise `fh…` from feyenoordhistorie.nl.
  Assistant and goalkeeping coaches are excluded.
  - Feyenoord's first appointed head coach is Bill Julian (May 1921). 1922–1924 had no fixed trainer.
  - The 1930–31 players committee (Puck van Heel, Cor van der Velde) is not a single head coach and is
    not counted.
  - voetbal.com's Ferenc Molnár (1936–37) is listed as head coach there but is absent from
    feyenoordhistorie.nl and the Wikipedia list, so he was dropped.
  - Name aliases: Richard Dombi (feyenoordhistorie.nl/Wikipedia) = "Richard Kohn" on voetbal.com;
    Hans Kraay = "Hans Kraay sr." on voetbal.com.
- Row shape: `[name, person id, start YYYY-MM, end YYYY-MM or null (still in charge), interim]`.
- Counting rule: a period counts if `start <= today` and `end >= birth` (month granularity, inclusive);
  `end: null` means ongoing. Distinct people are grouped by person id; periods are counted separately;
  interim/waarnemend periods count and are flagged.
- URL state: `?born=1990-06-15` renders a shared result directly.
- Story export: "Als verhaal" draws a 1080×1920 PNG on a canvas (scoreboard, "Geboren onder …" line,
  year-by-year timeline strip, CTA `amergrgic.com/feyenoord`), previews it in a bottom sheet and offers
  `Deel` (native share sheet with the PNG file when supported) or `Opslaan` (download). Nothing is
  uploaded; the image is made in the browser.

## Viewing it

- Local: open `index.html`, or `python3 -m http.server 8788 --bind 127.0.0.1 --directory .`
- Phone on the same Wi-Fi: start the server with `--bind 0.0.0.0` and open `http://<computer-ip>:8788/`.

## Rules shown to the user

- All head coaches since May 1921, including interim-trainers and waarnemers, marked `interim`.
- A coach counts if any month of his period falls between birth and today.
- A coach in charge on the birth month counts ("BIJ JE GEBOORTE" tag); the callout names him and marks
  `interim` when applicable.
- Months are month-precision from the sources, so handover months can list several coaches (July 2011
  has four); the timeline gives a shared month to the newer coach.
- Timeline blocks on the page: red/black alternate by coach, striped = a returning coach's later period,
  grey = month with no head coach on record.
- The story image's timeline is simplified: one block per calendar year (the coach in charge at year's
  end), solid blocks alternating red/black, lighter tint = a returning coach's later period.

## Checks

`node scripts/verify.mjs` (no dependencies) validates the inline script parses, the dataset literal is
well-formed (72 periods, 58 people, 20 interim, sorted, one ongoing period), reference counts
(people/periods/interim) for six fixed birth dates match, and the main UI markers exist. It runs in CI
on every push via `.github/workflows/verify.yml`.

## Updating the data

The dataset is the single `var STINTS = [...]` line in `index.html`: `[name, person id, start YYYY-MM,
end YYYY-MM or null, interim]`, sorted by start. Source of truth is
`https://feyenoordhistorie.nl/trainers/` (each period is labelled "Hoofdtrainer", "Interim-trainer" or
"Waarnemend trainer"; "zomer YYYY" maps to YYYY-07 as a start and YYYY-06 as an end; "heden" means
`end: null`). voetbal.com answers plain `curl` with 403, so pull pages in a browser (or an extraction tool) and edit the literal by hand. Then run `node scripts/verify.mjs` and update its
reference counts if a new coach changed them.

## Repo

GitHub repo: https://github.com/amergrgic/feyenoordtrainers.
MIT licensed, see `LICENSE`. Open points are tracked in the repo's issues.
