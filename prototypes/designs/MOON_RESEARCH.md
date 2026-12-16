# AvirLog: Moon sync (research and upgrade plan)

Status: research and proposal, not built yet. Written 2026-12-16 for after
the basic version ships. It uses the same evidence tiers as `RESEARCH.md`
(**Established · Emerging · Preliminary · Traditional**) and the same thesis:
*we measure, tradition proposes, the user tests.*

---

## 0 · Summary

1. **The tradition makes a specific, testable claim about the moon and the
   nostrils.** Shiva Swarodaya says which nostril *should* flow at sunrise on
   each lunar day (tithi). Few apps can check that claim against real logs.
   AvirLog can.
2. **Science gives the moon a small, contested effect on people, mostly on
   sleep timing.** The best recent evidence (actigraphy, 2021 and 2026) shows
   bedtimes shifting by roughly 20–30 min with the lunar or tidal cycle. There
   is **no published study at all** on the moon and the nasal cycle, so
   AvirLog would be gathering data nobody has gathered.
3. **No backfill is needed.** Moon phase and tithi are pure astronomy from a
   timestamp, and every log already stores a UTC time. So the feature applies
   to the whole history on day one.

---

## 1 · What the tradition claims (Traditional)

Swara Yoga ties Ida (left nostril) to the **Moon (Chandra)** and Pingala
(right nostril) to the **Sun (Surya)**. The app already uses this in its copy
("The moon is with you…").

**The sunrise rule (Shiva Swarodaya).** The moon governs the bright (waxing)
fortnight and the sun governs the dark (waning) one. On the first day of the
bright fortnight the left nostril flows at sunrise; on the first day of the
dark fortnight, the right. The commonly cited chart alternates in blocks of
three tithis:

| Tithi (lunar day) | Shukla paksha (waxing) at sunrise | Krishna paksha (waning) at sunrise |
|---|---|---|
| 1–3   | **Left** (Ida)     | **Right** (Pingala) |
| 4–6   | Right              | Left                |
| 7–9   | Left               | Right               |
| 10–12 | Right              | Left                |
| 13–15 | Left               | Right               |

- Sunset is said to be the **opposite** of sunrise on most charts.
- When the tithi changes between sunrise and sunset, practice charts tell you
  to ignore the table for that day.
- **Sources disagree on the waning (Krishna) column.** The waxing column is
  consistent everywhere I looked. Before shipping, check the table against a
  primary translation: Satyananda Saraswati, *Swara Yoga* (Bihar School of
  Yoga, 1983/1999), or Muktibodhananda's translation of *Shiva Swarodaya*.
  The swarayoga.org chart renders client-side, so it can't be quoted here.
- The text also claims that a "wrong" nostril at sunrise foretells trouble.
  **AvirLog must not repeat that as a prediction.** At most it is a statement
  of what the text says, if it appears at all.

**Tithi definition:** tithi = ⌊(moon longitude − sun longitude) / 12°⌋ + 1,
running 1–30. 1–15 is Shukla and 16–30 is Krishna (so 16 → Krishna 1). A
tithi lasts about 19–26 h and doesn't line up with calendar days.

---

## 2 · What science says

### 2.1 Sleep timing: Emerging (the strongest moon-and-human effect)

- **Cajochen et al. (2013), Curr. Biol.** Reanalysed lab data from 33 people.
  Around full moon: about 20 min less sleep, about 30% less deep-sleep (delta)
  activity, and lower melatonin.
  <https://pubmed.ncbi.nlm.nih.gov/23891110/>
- **Cordi et al. (2014), Curr. Biol.**, *"Lunar cycle effects on sleep and the
  file drawer problem."* Three large samples (470, 757 and 870 nights) did not
  replicate it. *(skeptic)*
  <https://www.cell.com/current-biology/pdf/S0960-9822(14)00542-9.pdf>
- **Casiraghi et al. (2021), Sci. Adv.**, *"Moonstruck sleep."* Actigraphy in
  Toba/Qom communities in Argentina and in Seattle students. Sleep onset was
  latest and sleep shortest **3–5 nights before full moon**, in the city too.
  <https://pubmed.ncbi.nlm.nih.gov/33571126/>
- **"Lunar gravity predicts sleep timing", PNAS (Dec 2026).** Same groups plus
  captive titi monkeys shielded from moonlight. Sleep onset tracked the
  **~15-day lunar gravitational (spring–neap) cycle** better than moonlight,
  with bedtimes about 20–30 min later at peak variation. The authors don't
  claim people sense the gravity directly. This is very new; read the full
  paper before quoting numbers.
  <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12873792/>

**What it means for AvirLog:** test two periods, not one: the 29.5-day
synodic month (light) **and** the 14.77-day half-cycle (new and full moon
together, which approximates the tidal peaks).

### 2.2 Menstrual cycle: Preliminary, contested

- **Helfrich-Förster et al. (2021), Sci. Adv.** Long-term diaries from 22
  women: cycles **intermittently** synchronised with the moon, mostly when
  lunar gravitational forcing was strongest, and less so with age and
  artificial light. <https://pmc.ncbi.nlm.nih.gov/articles/PMC7840133>
- **Follow-up (2025), Sci. Adv.** Synchronisation has dropped since LEDs and
  screens arrived, but remains detectable when lunar gravity is strong.
- **Clue (company analysis, not peer-reviewed):** 1.5 M users / 7.5 M cycles
  showed no link between period onset and lunar phase. A 29-day cycle sits
  next to a 29.5-day month, so about half of people will see an apparent
  "sync" by chance alone. *(skeptic)*
  <https://helloclue.com/articles/cycle-a-z/myth-moon-phases-menstruation>

**What it means for AvirLog:** the menstrual cycle is a real and much larger
confounder of nasal congestion (hormonal effects on nasal mucosa are well
known). An optional "cycle day" tag would make any moon finding interpretable
for people who menstruate. It is sensitive data, so it should stay on-device
and opt-in.

### 2.3 Mood and the autonomic nervous system: Preliminary

- **Wehr (2018), Mol. Psychiatry.** In 17 rapid-cycling bipolar patients, mood
  switches were synchronised with the 14.8-day spring–neap and 27.55-day
  perigee cycles. <https://www.nature.com/articles/mp2016263>
- **Lunar cycling in bipolar disorder (2022), Bipolar Disord.** n = 9, no clear
  lunar cycling. *(skeptic)* <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9760582/>
- **Small autonomic studies (2012–13, Biol. Rhythm Res.).** 32 and 76 young
  men showed differences in Valsalva ratio and heart-rate recovery between
  new/full and quarter moons. These are single-lab results.
  <https://pubmed.ncbi.nlm.nih.gov/23161271/>

**Why it matters here:** the autonomic nervous system drives the nasal
cycle. If the moon moves autonomic tone even slightly, nostril dominance is a
plausible, *untested* place for it to show up.

### 2.4 What does *not* hold up (don't claim it)

- Full moon raising births, ER visits, crime or psychiatric admissions:
  repeated meta-analyses find nothing (the "Transylvania effect").
- "The moon pulls on the water in your body like the tides": the tidal force
  on a human body is negligible. If gravity matters (§2.1), it is through some
  unknown *timing cue*, not through moving body fluid.

### 2.5 The gap

A search for any study of the **nasal cycle and lunar phase** finds none. The
nasal cycle literature (Hasegawa & Kern 1977; Kahana-Zweig 2016, mean period
of hours, irregular) never looks at monthly timescales, because nobody has
logged nostrils for months. Long-term AvirLog users do.

---

## 3 · Upgrade plan

### Phase A: Moon awareness (small, pure client-side)

1. **Replace the mean-synodic formula with a real ephemeris.** `sky.ts` uses
   `(t − ref new moon) mod 29.53 d`, which can be off by up to ~14 h. That is
   fine for drawing the moon but not for tithi boundaries. Use
   **`astronomy-engine`** (MIT, offline, no native code): `MoonPhase(date)`
   returns the sun–moon elongation in degrees, so tithi is one line. `SunMoon`
   rise/set times come from the same library and can replace the hard-coded
   05:48/19:48 sky arcs, using coarse, user-entered location (city level,
   on-device only).
2. **Moon line on Today:** "Waxing · Shukla 3 (Tritiya) · 21% lit", with the
   tradition's sunrise nostril shown as **"Tradition expects: Left at sunrise"**.
3. **Tag every log with lunar context at read time:** phase fraction, tithi,
   paksha, days to new or full moon, and moon up or down. Computed from
   `created_at`, never stored, so history is covered instantly.

### Phase B: The Sunrise Test (the core feature)

- An optional **sunrise reminder** at local sunrise ± 30 min (computed from
  `astronomy-engine` plus coarse location) asks: *"Which nostril is open?"*
- Logs inside that window are marked `sunrise_check`.
- **Scoreboard:** "On 41 sunrise checks, your nostril matched the tradition's
  chart 22 times (54%). Chance is 50%." It reports a confidence interval and
  never hides a null result. This is the same honesty as the Theory screen.
- **Power, so expectations stay honest:** telling a true 65% match rate from
  50% (α = 0.05, power 0.8) takes about **85 sunrise checks, roughly 3 months
  of daily practice**. The app should say this up front and show progress
  toward it.

### Phase C: Lunar insights (Insights tab, gated)

- **Lunar wheel:** a circular plot of the user's logs by lunar phase (0–360°),
  coloured L/R/Both. Show it only once ≥ 2 full months are logged.
- **Statistics (on-device):**
  - % Left and % Right by paksha (waxing vs waning) and by phase quarter.
  - Circular statistics: a Rayleigh test on the phase angles of Right-dominant
    logs, run at **both** 29.5 d and 14.77 d. Use permutation tests, because
    logging times are clustered and not independent.
  - Optional overlays: mood, energy and focus by lunar phase; sleep timing if
    HealthKit sleep is connected later.
- **Copy rule:** findings are described as "in your data", with n and an
  interval, and never as "the moon makes you…".

### Phase D: Research data (needs care)

- The app already has a research-consent flow. With consent, pooled,
  de-identified data across users could give the first real answer to
  "does the moon shift the nasal cycle?". Lunar context needs no extra
  collection: only timestamp and coarse latitude (for sunrise).
- **Confounders to record or control:** time of day (dominant), sleep and
  waking time, menstrual cycle (opt-in), illness or allergy (the cycle
  intensifies with infection, per Eccles 1996), side sleeping, and latitude
  and season (day length).
- Pre-register the analysis (OSF) before looking at pooled data, so that a
  positive result would be believed.

### Data model additions (small)

| Field | Where | Why |
|---|---|---|
| `tz_offset_minutes` | log (**already captured**) | Reconstruct local sunrise |
| coarse `lat`/`lon` (1 decimal) | settings, on-device | Sunrise/sunset, moonrise |
| `context: "sunrise_check"` | log | The Sunrise Test |
| `cycle_day` (opt-in, on-device) | log | Menstrual confounder |

Lunar fields are **derived, never stored**.

---

## 4 · Theory screen additions (`research.ts`)

A new topic, **"Moon and breath"**, tier **Traditional**, covering the
Swarodaya sunrise rule and the gap noted in §2.5. Supporting cards:

- "Moon and sleep timing": **Emerging** (Cajochen 2013, Casiraghi 2021, PNAS
  2026; skeptic: Cordi 2014).
- "Moon and menstrual cycles": **Preliminary** (Helfrich-Förster 2021/2025;
  skeptic: Clue).
- "Moon and mood/ANS": **Preliminary** (Wehr 2018, 2012–13 ANS studies;
  skeptic: 2022 bipolar null).

## 5 · Open questions before building

- [ ] Confirm the Krishna-paksha column of the tithi chart against a primary
      translation.
- [ ] Decide whether to use sunrise *tithi* (Hindu calendar convention: the
      tithi in force at local sunrise names the day) or the instantaneous tithi.
      Recommendation: sunrise tithi for the Sunrise Test, instantaneous for
      the lunar wheel.
- [ ] Location: is city-level, user-entered location acceptable for the
      privacy stance in `PRIVACY.md`?
- [ ] Read the full text of the PNAS 2026 paper before quoting its figures.
