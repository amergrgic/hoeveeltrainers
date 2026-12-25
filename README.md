# Feyenoord head coach counter

Standalone single-file mockup: enter a date of birth, get the number of Feyenoord head coaches
(distinct people) and spells in charge that overlap your lifetime, up to today.

- `index.html` — the whole thing, UI copy in Dutch (`lang="nl"`, nl-NL dates, Dutch month abbreviations). Inline CSS, inline JS, inline dataset (61 head-coach spells by 51 men, 1924-07 → today). No build step, no dependencies except the Google Fonts stylesheet (falls back to system fonts offline).
- Data: voetbal.com, "Feyenoord — alle trainers", `https://www.voetbal.com/teams/te736/feyenoord/all-managers/`, head-coach table only, pulled 24 Dec 2026. Assistant and goalkeeping coaches on that page are excluded.
- Counting rule: a spell counts if `start <= today` and `end >= birth` (month granularity, inclusive). Distinct people are grouped by voetbal.com person id; spells are counted separately.
- URL state: `?born=1990-06-15` renders a shared result directly.
- Story export: "Als verhaal" draws a 1080×1920 PNG on a canvas (scoreboard, "Geboren onder …" line, year-by-year timeline strip, CTA `amergrgic.com/feyenoord`), previews it in a bottom sheet and offers `Deel` (native share sheet with the PNG file when supported) or `Opslaan` (download). Nothing is uploaded; the image is made in the browser.

## Viewing it

- Local: open `index.html`, or `python3 -m http.server 8788 --bind 127.0.0.1 --directory .`
- Phone on the same Wi-Fi: start the server with `--bind 0.0.0.0` and open `http://<computer-ip>:8788/`.

## Rules shown to the user

- Head coaches only.
- A coach counts if any month of his spell falls between birth and today.
- A coach in charge on the birth month counts ("AT BIRTH" tag).
- Months are month-precision from the source, so handover months can list two coaches; the timeline gives a shared month to the newer coach.
- Timeline blocks on the page: red/black alternate by coach, striped = a returning coach's later spell, grey = month with no head coach on record.
- The story image's timeline is simplified: one block per calendar year (the coach in charge at year's end), solid blocks alternating red/black, lighter tint = a returning coach's later spell.

## Repo

GitHub repo: https://github.com/amergrgic/feyenoordtrainers.
