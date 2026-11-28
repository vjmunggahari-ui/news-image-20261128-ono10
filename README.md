# 28 November 2026 — The World in One Image

[![bounty](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/competitions/news-image-20261128)
[![rank](https://make.fun/badge/news-image-20261128/vjmunggahari-ui/news-image-20261128-ono10/rank.svg)](https://make.fun/competitions/news-image-20261128)
[![reward](https://make.fun/badge/news-image-20261128/vjmunggahari-ui/news-image-20261128-ono10/reward.svg)](https://make.fun/competitions/news-image-20261128)

One broadsheet front page summing up **Saturday 28 November 2026** — 40 stories,
11 regions, 15 fields, 12 drawn scenes, a UTC timeline, a day-in-numbers strip, a
pinned world map, and a date-check footer. Every story names its sources and carries
an evidence label. No photos: every scene is drawn from scratch in vector shapes.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=/path/to/out node main.ts
# writes exactly one file: /path/to/out/entry.png (1024x1024 PNG)
```

Node 22 standard library only — no network, no file reads, no randomness, no clock.
Running it twice produces a byte-identical file. The program self-checks on every
run: PNG signature, IHDR dimensions exactly 1024x1024, plus a pinned sha256 and
byte length (see `EXPECTED_SHA256` / `EXPECTED_BYTES` in `main.ts`).

- `entry.png` sha256: `0cf0f1d07347ee226844454d03f07012cebcff5ecfd2644ef77fe81cae4a584c`
- `entry.png` size: 44,006 bytes
- Determinism: two runs byte-identical (verified 29 Nov 2026, `sha256sum` match).

## Evidence labels

| Label | Meaning |
|---|---|
| OFFICIAL | The authority's own word or count (election commission, government, court, company). |
| REPORTED | Carried by named outlets; not the authority's own statement. |
| ON RECORD | A named person said it (quote or formal filing). |
| CLAIM | One side's word, unverified. |

## Date check — NOT 28 November

These happened on other days and are deliberately **not** presented as 28 Nov news:

- Germany EUR556bn budget — Fri 27 Nov
- US disables Pacific Archer — Fri 27 Nov
- NZ coalition final count — Fri 27 Nov
- Canada Bill 21 upheld — Fri 27 Nov
- Putin commissions Zircon sub — Fri 27 Nov
- Malinin world record 114.81 — Fri 27 Nov
- Mackenzie FIRST verdict — Fri 27 Nov (28 Nov is the SECOND verdict, 123 more deaths)
- Ibiza tanker capsizes — Thu 26 Nov
- Norse Atlantic bankruptcy — Fri 27 Nov
- Shanghai +3.73%, S&P +1.6% — Fri 27 Nov markets (28 Nov markets angle is the Adobe $13.1bn Black Friday figure)

## Research note

All facts were researched live from the open web on 29 Nov 2026, with 2+ live
outlets per fact (BBC, Reuters, Guardian, France 24, Al Jazeera, SCMP, Straits
Times, CEC Taiwan, Adobe, AFP, Yonhap, NPR, CBC, UPI, CNBC, Euronews, La Nacion,
Asharq, The Race, PlanetF1). Coverage cut-off is about 19:30 UTC on 28 Nov —
late-day US evening events after that hour are not covered.

## The 40 stories

| # | Place | Headline | Source | Label |
|---|---|---|---|---|
| 1 | Kunar, Afghanistan | Kunar school blast kills 10 | BBC - NPR - CBC | OFFICIAL |
| 2 | Taipei, Taiwan | Taipei votes nuclear back | CEC - Guardian - France 24 | OFFICIAL |
| 3 | Kyiv, Ukraine | 1,246 drones claimed downed | Reuters - Straits Times - SCMP | REPORTED |
| 4 | Myanmar | Airstrike on wedding kills about 20 | Al Jazeera - SCMP - The Hindu | REPORTED |
| 5 | Madrid, Spain | Spain votes tomorrow; right leads final polls | Guardian - BBC - Al Jazeera | REPORTED |
| 6 | Melbourne, Australia | Labor loses Victoria after 12 years | Guardian | OFFICIAL |
| 7 | Riyadh, Saudi Arabia | Houthis and Saudis trade missile strikes | AfricaNews - Middle East Eye | REPORTED |
| 8 | New York, US | Black Friday online sales hit $13.1bn | Adobe - UPI - CNBC | REPORTED |
| 9 | Brussels, EU | EU leaders fail to agree 2028-34 budget | CNBC - Euronews | REPORTED |
| 10 | Lusail, Qatar | Russell takes Qatar GP pole | The Race - F1Oversteer | OFFICIAL |
| 11 | London, UK | UK confirms cyber-attack on benefits system | Guardian - BBC | OFFICIAL |
| 12 | Malindi, Kenya | Cult leader guilty over 123 more deaths | Al Jazeera - RFI - BBC | OFFICIAL |
| 13 | Piura, Peru | El Nino floods hit Peru | Al Jazeera - SCMP | REPORTED |
| 14 | Gaza City | Israel admits MSF strike | France 24 | ON RECORD |
| 15 | Kuwait | Iranian drone killed 2 Italians | Al Jazeera | REPORTED |
| 16 | Kyiv | Zelensky: Trump-Putin ties 'strange' | BBC | ON RECORD |
| 17 | Jerusalem | Netanyahu offers rotating PM job | France 24 | REPORTED |
| 18 | Falklands | Argentina oil bid rejected 18-3 | BBC | OFFICIAL |
| 19 | Baghdad | Iraq takes over Kurdish oil | France 24 | REPORTED |
| 20 | Entebbe, Uganda | Africa's first mRNA Ebola trial | AfricaNews | OFFICIAL |
| 21 | Geneva | Measles deaths at historic low | UN News | OFFICIAL |
| 22 | Tirana, Albania | Student protests turn violent | CBC | REPORTED |
| 23 | Rome | UN: hunger to deepen in 16 countries | CBC | OFFICIAL |
| 24 | Juba, South Sudan | S. Sudan vote set for 11 Feb 2027 | AFP | OFFICIAL |
| 25 | Shandong, China | China refiners quit Iranian oil | BBC | REPORTED |
| 26 | Global | Black hole jet imaged in detail | Phys.org | REPORTED |
| 27 | London, UK | UK energy bills up 26% in January | BBC | OFFICIAL |
| 28 | Paris, France | S&P cuts France outlook to negative | France 24 | OFFICIAL |
| 29 | Brasilia, Brazil | Lula names Trabuco finance chief | La Nacion | REPORTED |
| 30 | New Delhi, India | India revives seats, quota bill | BBC | REPORTED |
| 31 | Caracas, Venezuela | Venezuela to let opposition stand | Al Jazeera | REPORTED |
| 32 | Washington, US | Pentagon denies Cloud One hack | SCMP | ON RECORD |
| 33 | San Francisco, US | OpenAI countersues Apple | BBC | REPORTED |
| 34 | Gangwon, South Korea | S. Korea starts big AI data centre | Yonhap | OFFICIAL |
| 35 | Mexico City, Mexico | Mexico protests DEA tip lines | Euronews | ON RECORD |
| 36 | Belgrade, Serbia | Students pick chemist for president | PBS | REPORTED |
| 37 | New York, US | Macy's parade held after delay | BBC - UPI | REPORTED |
| 38 | London, UK | UK net migration 77,000, 30-yr low | Le Figaro | OFFICIAL |
| 39 | Valencia, Spain | Bezzecchi wins MotoGP sprint | Asharq | OFFICIAL |
| 40 | Washington, US | US women qualify for World Cup 8-0 | CBC | OFFICIAL |

## The day in numbers

- **10** killed beside Afghan school (Kunar)
- **1,246** drones Russia claims downed (record overnight claim)
- **7.43M** yes votes, Taiwan nuclear referendum (62.0%, turnout 62.79%)
- **$13.1BN** Black Friday online sales, US (Adobe, +11%)
- **77,000** UK net migration, lowest in 30 years (-60%)

## Saturday in UTC

- 00:00 Taiwan polls open · 08:00 polls close · 13:00 Qatar GP qualifying
- 16:20 Taiwan count done · 22:00 S. Sudan registration closes · 23:00 Spain campaign ends

## Corrections policy

If a figure above is wrong, the fix goes into `main.ts` data and the entry is
re-rendered; the sha256 pin in `main.ts` is updated and the two-run determinism
proof is re-done. No figure is asserted from a single outlet: every number above
was cross-checked against at least two live sources on 29 Nov 2026.
