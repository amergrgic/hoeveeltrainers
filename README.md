# hoeveeltrainers.nl

Vul je geboortedatum in en zie hoeveel trainers er tijdens jouw leven langs de lijn stonden — per club, met tijdlijn, namenlijst en een deelbare verhaal-afbeelding (1080 × 1920).

Vier pagina's, één site:

| Pagina | Wat | Periodes | Trainers | Sinds |
| --- | --- | --- | --- | --- |
| `/feyenoord/` | Feyenoord-hoofdtrainers | 72 | 58 | mei 1921 |
| `/ajax/` | Ajax-hoofdtrainers | 79 | 61 | 1910 |
| `/psv/` | PSV-hoofdtrainers | 54 | 44 | 1914 |
| `/oranje/` | Bondscoaches van het Nederlands elftal | 63 | 45 | 1905 |

De root (`/`) is een clubkiezer. Alles is statisch: geen backend, geen tracking, geen cookies.

## Hoe het telt

- **Periode telt mee** als hij overlapt met een maand tussen je geboorte en vandaag (peildatum = vandaag).
- **Twee getallen**: het aantal verschillende personen (gegroepeerd op persoon-id) en het aantal periodes. Wie terugkwam voor een tweede termijn, telt één keer als persoon en twee keer als periode.
- **Interim en waarnemend tellen mee** en zijn gemarkeerd (`· interim`). De vlag per periode komt uit de bron: `(a.i.)` / `(ad interim)` / `interim` / `vervanging`.
- **Alleen hoofdtrainers / bondscoaches.** Assistent-trainers, keeperstrainers en overige staf tellen niet mee. Spelerscommissies (Feyenoord 1930–31) ook niet.
- **Maandprecisie.** De bronnen geven maanden (of wedstrijddata die we op maand afronden), dus bij een snelle wisseling kunnen twee trainers dezelfde maand delen. In de tijdlijn gaat zo'n maand naar de nieuwkomer; de telling laat beide periodes meewegen.
- **Geboren vóór de eerste trainer op de lijst**: dan omvat je leven de hele lijst.

## Vergelijken

Standaard telt de pagina één leven (jouw geboortedatum). Met de link "Vergelijken met iemand" onder het datumveld komt er een tweede geboortedatum bij, met optioneel een naam (bijv. "Papa"; leeg = "de ander"):

- Het scorebord wordt twee kolommen (jij vs de ander) met het aantal verschillende trainers en periodes per persoon, plus een zin als "Papa maakte 17 trainers mee die jij nooit zag. Alle 25 trainers uit jouw leven maakte Papa ook mee — Papa was 27 toen jij geboren werd." en een regel met de namen die alleen de oudste zag.
- De tijdlijn krijgt twee banen (jij / de ander) op één gedeelde as vanaf de oudste geboorte; de coachlijst toont de vereniging met tags `alleen <naam>`, `bij jouw geboorte` en `bij geboorte van <naam>`.
- URL-state: `?born=1990-06-15&born2=1963-02-11&name2=Papa` opent direct in vergelijkingsmodus; zonder `born2` blijft het de gewone enkele modus.
- De verhaal-afbeelding heeft een vergelijkingsvariant (twee kolommen, twee tijdlijnbanen, bestandsnaam `<club>-<rol>-<datumA>-vs-<datumB>.png`).
- Gebeurtenissen: `vergelijking-<club>` (naast `berekening-<club>`).

## SEO / statische inhoud

De clubpagina's worden bij de build al gevuld (zodat crawlers en bezoekers zonder JavaScript de inhoud zien):

- De volledige trainerslijst (`#coaches`) staat als HTML in de pagina; de client-side `render()` vervangt die bij het laden met dezelfde inhoud (of de gefilterde lijst bij een gekozen datum).
- Koppen, tellingen (`#numPeople`, `#numSpells`, `#explain`, `#footCount`) en de lijsttitel staan al ingevuld voor de "alle trainers"-weergave.
- Een statische sectie "Veelgestelde vragen" (`#faq`, `src/page.template.html` + `scripts/build.mjs`) met per club vijf vragen/antwoorden die uit de data worden afgeleid (aantal trainers, huidige trainer, eerste trainer, meeste periodes, langste dienstverband).
- JSON-LD in de `<head>`: `WebPage`, `BreadcrumbList` en `FAQPage` met dezelfde vragen/antwoorden.
- `dist/404.html` is een gestylede 404-pagina met de vier clubs (GitHub Pages serveert die automatisch voor onbekende paden).

## Data actueel houden

De lopende trainers staan in de data (`end: null`). Bijwerken gaat automatisch:

- **`scripts/sync.mjs`** haalt de bronnen op (feyenoordhistorie.nl, afc-ajax.info + Wikipedia, psv.nl, Wikipedia Oranje) en kijkt naar de staart van elke trainerslijst. Staat er na de laatst bekende periode een nieuwe trainer in de bron (en is de lopende periode afgesloten), dan voegt het script de periode(s) toe, sluit de vorige af, werkt de "Bijgewerkt op"-datum bij en herschrijft `scripts/expected.json`. Alleen de staart wordt aangepast; oudere historie blijft staan zoals hij is.
- **`.github/workflows/sync.yml`** draait dit elke dag (06:00 UTC) en met de hand via workflow_dispatch. Bij wijzigingen: build + verify, commit naar `main` en de Pages-deploy wordt gestart. Faalt de controle of is de bron nog niet eenduidig (bijv. Wikipedia markeert de nieuwe trainer nog niet als interim), dan wordt er niets aangepast en opent of werkt de workflow een issue met label `data-check` bij; de volgende dag wordt het opnieuw geprobeerd.
- Lokaal proberen: `node scripts/sync.mjs --dry-run`. Bronbestanden uit een map lezen in plaats van fetchen kan met `SYNC_FIXTURES=<map> node scripts/sync.mjs` (bestanden `feyenoord.html`, `ajax.html`, `ajax-wiki.txt`, `psv.html`, `oranje-wiki.txt`).
- `node scripts/verify.mjs` controleert de data tegen `scripts/expected.json` (totalen, eerste en lopende periode, referentiegeboortedata).
- Terugvaloptie: `scripts/freshness.mjs` en `.github/workflows/freshness.yml` melden maandelijks als de data te oud wordt of een interim te lang duurt — dus als de sync stil is komen te liggen.

## Privacy

`/privacy/` is een statische privacyverklaring (zonder analytics-script) die uitlegt dat geboortedata en namen alleen in de browser blijven (en in de URL staan om te kunnen delen) en wat de cookieloze Umami-statistieken wel en niet meten. Elke pagina linkt ernaar in de colophon.

## Databronnen per club

| Club | Bron | Aanvullingen |
| --- | --- | --- |
| Feyenoord | [feyenoordhistorie.nl — Trainers](https://feyenoordhistorie.nl/trainers/) | Persoons-id's uit voetbal.com; 1930–31 spelerscommissie eruit; Ferenc Molnár (alleen voetbal.com) niet opgenomen |
| Ajax | [afc-ajax.info — Trainers van Ajax 1](https://www.afc-ajax.info/nl/overzicht/trainers) (eerste en laatste wedstrijd per trainer, dus maandprecies) | Interimmarkeringen uit de [Wikipedia-lijst](https://nl.wikipedia.org/wiki/Lijst_van_trainers_van_Ajax_(mannen)); `Jan Distelbrink` (1940-06, interim) en `Arie de Wit sr.` (1941/42) uit Wikipedia + Transfermarkt (staan niet in afc-ajax.info) |
| PSV | [psv.nl — Voorzitters & Hoofdcoaches](https://www.psv.nl/club/historie/voorzitters-hoofdcoaches) (officiële lijst, maandniveau) | [Wikipedia-lijst](https://nl.wikipedia.org/wiki/Lijst_van_trainers_van_PSV_(mannen)) voor interimmarkeringen (Rijvers 1994, Wouters 2007, Lodeweges 2009, Cocu 2012, Faber 2014 en 2019, Rutten 2023), exacte maanden waar Wikipedia die geeft (Appel tot sep 1966, Nikolić vanaf sep 1966, Broćić tot apr 1960, De Mos tot sep 1994) en de twee ontbrekende caretakers (`Ad van Tuijl` apr–jun 1960, `Ernest Faber` mrt–jun 2014) |
| Oranje | [Wikipedia — Lijst van coaches van het Nederlands voetbalelftal (mannen)](https://nl.wikipedia.org/wiki/Lijst_van_coaches_van_het_Nederlands_voetbalelftal_(mannen)) | Interim/waarnemend = `interim` of `vervanging` in de opmerkingen (11 periodes) |

Spellingverschillen zijn genormaliseerd (bijv. PSV: `Kees Mijnders sr.`, `John Leavey`, `Kees van Dijke`, `Ljubiša Broćić`, `Milan Nikolić`, `Eric Gerets`, `Ignácz Klein`, `George Hardwick`). Elke pagina vermeldt zijn eigen bron onderaan; werk data bij in `data/<club>.json` en draai `node scripts/verify.mjs`.

## Datastructuur

`data/<club>.json`: config (naam, rol, thema, bron, teksten) + `stints`. Elke stint is

```json
["Naam", "persoon-id", "YYYY-MM", "YYYY-MM of null (nog actief)", false]
```

De lijst staat gesorteerd op startdatum; de laatste regel heeft `null` als eind (de huidige trainer).

## Structuur van de repo

De clientcode staat in losse bestanden onder `src/app/*.js` (gesorteerd op bestandsnaam in de bundle). De pagina bevat alleen nog de inline `window.CLUB`-config en een `<script src="../app.<hash>.js" defer>`-tag (token `{{APP_SRC}}`); `scripts/build.mjs` voegt `src/shared/core.mjs` plus alle `src/app/*.js` samen in een IIFE met `'use strict'` en schrijft die als gehashte `app.<hash>.js`. De pure tel- en formatteerfuncties in `src/shared/core.mjs` (geen DOM, geen imports) worden zowel door de browserclient als door `scripts/build.mjs` (als ESM-import) gebruikt, zodat build en client dezelfde telling en datumnotatie hebben.

```
data/                    per club: config + periodes (+ site.json met analytics-config)
src/page.template.html   de clubpagina (tokens + {{CLUB_JSON}} + {{APP_SRC}})
src/app/*.js             clientcode in losse scripts (build concateneert ze op bestandsnaam tot app.<hash>.js)
src/shared/core.mjs      pure tel-/formatteerfuncties zonder DOM, gedeeld door build (ESM-import) en client (in de bundle)
src/hub.template.html    de clubkiezer op /
src/privacy.template.html  de privacyverklaring op /privacy/
src/404.template.html    de 404-pagina (dist/404.html)
src/assets/              favicon.svg/.ico + apple-touch-icon + site.webmanifest, per-club vlag-iconen in icons/, og-afbeeldingen (1200×630), self-hosted Barlow/Barlow Condensed in fonts/ (latin + latin-ext, gesubset met pyftsubset, OFL; `font-display: block` tegen FOUT-reflow; @font-face wordt in de pagina's geïnlined)
scripts/build.mjs        bouwt dist/ (hub, 4 clubpagina's, privacy, 404, sitemap, robots, app.<hash>.js uit core + src/app, llms.txt + llms-full.txt; vult de statische SEO-inhoud en JSON-LD)
scripts/verify.mjs       datacontroles, tellingen, template-, app- en buildchecks
scripts/sync.mjs         haalt dagelijks de bronnen op en werkt nieuwe trainers automatisch bij (via .github/workflows/sync.yml)
scripts/expected.json    verwachte totalen en referentiegeboortedata (herschreven door sync.mjs)
scripts/freshness.mjs    meldt verouderde data (maandelijks via .github/workflows/freshness.yml)
dist/                    buildoutput (niet in git)
```

## Lokaal draaien

```sh
node scripts/verify.mjs
node scripts/build.mjs
python3 -m http.server 8791 --directory dist   # http://127.0.0.1:8791/
```

Statusteksten delen via `?born=YYYY-MM-DD`, bijv. `/ajax/?born=1990-06-15`.

## Publiceren

- **GitHub Pages** via Actions (`.github/workflows/pages.yml`): elke push naar `main` draait `verify` + `build` en publiceert `dist/`.
- **Domein**: `hoeveeltrainers.nl` (apex) met `www` → apex. DNS bij de registrar:
  - `A` voor `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
  - `AAAA` voor `@`: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
  - `CNAME` voor `www`: `amergrgic.github.io`
- Custom domain en *Enforce HTTPS* staan in de Pages-instellingen van de repo.

## Een club toevoegen

1. Maak `data/<slug>.json` met dezelfde velden als de bestaande clubs (config + `stints`).
2. Zet de verwachte totalen en referentie-aantallen in `scripts/verify.mjs`.
3. Maak `src/assets/og/<slug>.png` (1200×630) en draai `verify` + `build`.

## licentie

MIT — zie `LICENSE`.
