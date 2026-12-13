# Stadium Architect — Design Document

All teams, cities, venues and brands in the game are fictional.

---

## 1. One-page game design summary

**Fantasy.** *"I built the best place in the world to watch a game."* Each change you make shows up in the 3D stadium, and four live scores show how it changes the fan experience.

**Pitch.** You design a venue as a set of parameters, not by placing bricks. For example: *"Lower tier: 38 rows, 21° rake, 20-inch seats."* The engine turns those choices into the exact position of every seat. It then scores each seat and shows the result as a heatmap, which updates live while you drag a slider. You can walk your stadium district on foot, fly a drone over it, or sit in any seat to see that seat's real view of the field.

**Starting a game.** There are two ways to begin:
- **New build.** Pick a sport, a market (small, mid or marquee), a site (urban lot, campus, suburban land or waterfront), a climate, an Auto-Build template (classic, modern, intimate, mega or horseshoe), a mode, and a technology era.
- **Existing venue.** Start from a fictional, aging venue, each based on a real-world archetype:
  - *Riverside Memorial Coliseum* (1966): a concrete multipurpose oval.
  - *Old Quad Horseshoe* (1924): a brick campus horseshoe with an open end.
  - *Ironworks Yard* (1958): a steel stadium boxed in by rail lines.
  - *Cedar Hollow Bowl* (1936): a bowl dug into a hillside.
  - *Harborview Field* (1998): a glass stadium open to the harbour.

  Each venue has *signatures*, such as its facade, open end, height, oval shape, sunken field, landmark parcels and orientation. Keeping a signature raises a **Heritage** score, which feeds into Design. Unchanged tiers cost 30% to refurbish, and a kept facade costs 25%. Bulldozing is allowed, but you lose the heritage score.

**Core loop (about 5 minutes).**
1. Auto-Build gives you a good stadium straight away.
2. The advisor gives one clear tip, often with a one-click fix.
3. Hovering any change previews its effect, for example *"+4 Sightlines −2 Comfort −$12M"*.
4. You tune tiers, the district and technology.
5. You submit the design to the client.
6. You earn reputation, which unlocks the next technology era.

**Four pillars, each scored 0–100 and updated live:** Design, Comfort, Sightlines, Entertainment. The overall score is a weighted blend chosen by a *philosophy*:

| Philosophy | Design | Comfort | Sightlines | Entertainment | Revenue |
|---|---|---|---|---|---|
| Balanced | .25 | .25 | .25 | .25 | – |
| Purist | .15 | .2 | .5 | .15 | – |
| Fan Experience | .15 | .3 | .2 | .35 | – |
| Revenue Machine | .15 | .2 | .15 | .2 | .3 |

Because the weights differ, no single stadium is "correct" under every philosophy.

**Open-world stadium district.** The stadium sits inside a district of fixed size that you can explore. It is an original setting, not a recreation of any existing game. The district has:
- a stadium lot, ring road and street grid
- optional waterfront and rail edges
- parcels you zone as plaza, tailgate, parking, transit hub, mixed-use, fan zone, park or practice field

Zoning changes four things: *Getting there*, which feeds Comfort; *District life*, which feeds Design; *Social* and *Tailgating*, which feed Entertainment; and year-round revenue.

You can explore the district in three ways:
- **On foot** (WASD or touch joystick): walk among animated fans and traffic, then enter through gates A–D, down the tunnel and onto the field.
- **By drone**: fly above the district.
- **Sit Here**: take the actual view from any seat, along with that seat's score breakdown.

**Progression and future technology.** Reputation unlocks four eras:

| Era | Unlocks at | Theme |
|---|---|---|
| 2026 *Today* | 0 | Halo boards, ETFE, cashless concourses |
| 2032 *Near Future* | 300 rep | Climate seats, frictionless entry, carbon-fibre cantilevers |
| 2040 *Next Generation* | 900 rep | Kinetic tiers, transparent micro-LED, AR seat view |
| 2055 *Visionary* | 2000 rep | Shape-shifting bowls, volumetric replays, floating venues |

Each of the 18 technologies has a real effect in the engine:
- **Halo board:** 4× board area.
- **Rail seating:** maximum rake rises to 37°, and the tier is steeper and louder.
- **Carbon cantilevers:** maximum overhang rises to 85% of the tier below.
- **AR seat view:** halves the penalty from obstructions.
- **Climate seats:** remove most of the climate-shade penalty.
- **Autonomous shuttles:** you can replace parking with plazas without hurting arrival.

New **stadium types** also unlock by era. The Classic and Sunken bowls are playable now. District, Modular, Vertical (tower) and Floating stadiums are planned for later phases.

The technology list draws on published industry predictions:
- 360° halo boards (Atlanta's 63,000 sq ft halo, Intuit Dome's ~38,000 sq ft halo, SoFi's ~70,000 sq ft Infinity Screen)
- ETFE roofs
- seat-riser cooling outlets
- demountable and modular venues
- autonomous shuttles replacing parking
- fan-tech forecasts from leading stadium architects

**Modes.**
- Available now: *Commission* (a budget and a capacity brief) and *Sandbox* (unlimited budget).
- Planned (Phase 4): Career, Challenges, Daily seed and renovation over seasons.

**Feel.** Every control snaps to a valid value, so the design can never become unbuildable. You get undo and redo, snapshots to compare side by side, and a share code for any design.

---

## 2. Data model

The data model lives in `src/engine/types.ts`. A design is plain JSON with a `version` field, and `normalizeDesign()` makes any JSON valid.

```ts
StadiumDesign {
  version: 1; id; name; sport: 'nfl'|'cfb'|'mlb'|'nhl'; level: 'small'|'mid'|'marquee'
  mode: 'quick'|'sandbox'; budget: number|null
  site: Site                // seed, type, climate, lot W×L ft, maxHeightFt, orientationDeg, city, team, character
  era: 2026|2032|2040|2055; typology: 'bowl'|'sunken'|…; sunkenDepthFt; tech: string[]
  district: District        // widthFt, lengthFt, water side, rail side, parcels[{id,x,y,w,h,use,heritage?}]
  bowl: Bowl                // field + tiers
  roof / concourses / premium / amenities / entertainment   // Phase 3 layers (defaults used now)
  exterior: { facade: 'brick'|'glass'|'steel'|'timber'|'stone'|'concrete', primaryColor, accentColor }
  existing: ExistingVenue | null   // id, builtYear, signatures[]
}

Bowl {
  fieldHalfLengthFt, fieldHalfWidthFt   // play area incl. clearances
  sidelineClearanceFt, endClearanceFt, cornerRadiusFt
  firstRowHeightFt, adaPercent
  tiers: SeatingTier[]                  // up to 4, stacked
}

SeatingTier {
  id, name, rows, rowDepthIn (30–40), seatWidthIn (18–24)
  rakeMode: 'constant'|'optimized', rakeDeg, targetCValueIn
  setbackFt, overhangFt, levelGapFt, support: 'columns'|'cantilever'
  coverage: Record<Piece, boolean>      // 8 perimeter pieces: N NW W SW S SE E NE
  vomitorySpacingFt, concourseWidthFt
}
```

**Derived data.** None of this is saved; it is all recomputed from the design.
- `buildBowl()` produces a `BowlLayout`: per-row riser profiles, seat cells of about 16 ft each (with piece, param, row, eye position and seat count), the footprint and the height.
- `evaluate()` produces an `Evaluation`: per-seat `SeatAnalysis`, the four pillars with their components, cost, economics and district statistics.

---

## 3. Scoring formulas, with example numbers

The example throughout is the **NFL classic** template on a mid-market suburban temperate site. It has 64,238 seats, costs $1.26B against a $1.6B budget, and scores **72.6 overall (B−)** under the Balanced philosophy.

### Sightlines (per seat, then aggregated)

Each seat's distance, vertical angle and horizontal angle are each turned into a 0–100 score by a sport-specific curve:
- **Distance:** to the nearest point of play. The NFL curve runs 120 ft → 100, 280 → 78, 360 → 60, 520 → 22.
- **Vertical angle:** the angle down to the near touchline. Between 16° and 32° scores 100; 0° scores 40; 50° scores 60.
- **Horizontal angle:** φ, measured off square-on to the field: `100 − 38·sin²φ`.

The C-value is calculated directly: `C = N − h·T/d`, where:
- *N* is the riser rise
- *h* is the eye height above the field
- *T* is the tread depth
- *d* is the distance to the point of focus

The C-value score uses the curve 0″ → 22, 1.2″ → 42, 2.4″ → 65, 3.5″ → 86, 4.7″ → 100. Optimized risers solve for the rise each row needs: `N_i = (C·d_i + h_{i−1}·T)/(d_i − T)`.

The seat score combines these:

`seat = (0.35·dist + 0.15·vert + 0.20·horiz + 0.30·C) × (1 − 0.7·obstruction)`

Obstruction can come from:
- an **overhang**: `o = (α_need − α_max)/(α_need − α_far)`
- **columns**: 5 rays traced to points along the field
- **front-rail** blocking
- the NFL **sideline bench crowd**: 6.5 ft people standing 6–30 ft out

**Example seat:** Mezzanine, Section 236, Row 12.

| Input | Value | Score |
|---|---|---|
| Distance | 337 ft | 65 |
| Vertical angle | 31° | 100 |
| Horizontal angle | 75° | 64 |
| C-value | 1.2″ | 42 |

`0.35·65 + 0.15·100 + 0.2·64 + 0.3·42` = **63**.

**Pillar:** `0.85 · capacity-weighted mean + 0.15 · %seats ≥ 80`.
Example: mean 72, 31% great, so 0.85·72 + 0.15·31 = **66**.

### Comfort

| Component (weight) | Formula sketch | Example |
|---|---|---|
| Seat width (.16) | 18″ = 30 → 24″ = 100 | 60 |
| Legroom (.16) | 30″ = 30 → 40″ = 100 | 65 |
| Shade & cover (.13) | covered share vs climate cover need | 70 |
| Concourse space (.13) | sq ft per fan: 1 → 25, 3 → 80, 6 → 100 | 51 |
| Restrooms & food (.10) | fixtures per fan vs targets | 83 |
| Accessibility (.10) | ADA % (1% minimum) + distribution | 57 |
| Exit time (.10) | seats ÷ (82 persons/min/m × vom widths); 8 min = 100 | 79 |
| Getting there (.10) | district: transit + parking + plaza mix | 56 |
| Steepness (.02) | penalty above 34° | 91 |

Weighted mean = **65**. Technologies can add bonuses, for example climate seats → `comfort.shade`.

### Design

| Component (weight) | Formula sketch | Example |
|---|---|---|
| Identity & materials (.22) | facade × city-character fit table | 45 |
| Site fit (.18) | footprint ÷ lot area curve, height vs zoning | 98 |
| Structural efficiency (.22) | structure $ per seat curve | 82 |
| Bowl coherence (.18) | tier continuity, overhang/coverage logic | 100 |
| District life (.10) | mixed-use, plaza, park and fan-zone share | 21 |
| Orientation (.10) | long axis vs sun (N–S best for football) | 100 |
| Heritage (.15, existing venues only) | `20 + 80·kept/signatures` | – |

Weighted mean = **76**.

### Entertainment

| Component (weight) | Formula sketch | Example |
|---|---|---|
| Crowd noise (.35) | enclosure × steepness × proximity × cover × fill^1.3 → about 112 dB | 74 |
| Videoboards (.25) | board sq ft per seat and placement | 96 |
| Audio (.10) | system quality and coverage | 62 |
| Social & standing (.16) | standing decks, fan zones, plazas | 85 |
| Traditions & tailgating (.15) | tailgate acres vs sport and site expectation | 100 |

Weighted mean = **84**.

### Overall

`overall = Σ wᵢ·pillarᵢ (+ w·revenueIndex for Revenue Machine) − capacityPenalty (≤15) − budgetPenalty (60 pts per 100% over, ≤20)`

Example, Balanced: (76 + 65 + 66 + 84)/4 ≈ 72.6. Under Purist the same stadium scores 0.15·76 + 0.2·65 + 0.5·66 + 0.15·84 = **70**.

Reputation for submitting a design: `(overall − 40)²·0.12 + 15`, so a score of 73 earns about **146**.

---

## 4. File structure

```
stadium-architect/
├─ index.html · vite.config.ts (PWA) · tsconfig.json · package.json
├─ public/            icons, _headers (Cloudflare Pages)
├─ docs/DESIGN.md
├─ tests/engine.test.ts          52 unit tests for the pure engine
└─ src/
   ├─ engine/          pure TypeScript, no React or three
   │  ├─ types.ts curves.ts rng.ts geometry.ts
   │  ├─ sports/       nfl.ts + registry (cfb/mlb/nhl arrive in Phase 2)
   │  ├─ bowl.ts       rows, risers, C-value-optimized profiles, seat cells
   │  ├─ sightlines.ts per-seat analysis and obstructions
   │  ├─ scoring/      design, comfort, sightlines, entertainment, overall
   │  ├─ normalize.ts  snap rules: every design is buildable
   │  ├─ cost.ts evaluate.ts advisor.ts share.ts
   │  ├─ site.ts templates.ts existing.ts tech.ts
   │  └─ district.ts world.ts    open-world layout, collision, gates
   ├─ state/           Zustand store (undo/redo, snapshots, preview deltas), persistence
   ├─ three/           Scene, Stadium, District, bowl meshes, textures, input
   └─ ui/              panels, score panel, advisor, seat card, explore HUD, dialogs
```

## Phase roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Engine, NFL, bowl builder, heatmap, Sit Here, live scores, district, eras, existing venues | **Done** |
| 2 | College football (students, band, horseshoe), MLB (shaped outfield, sun), NHL (rink, rake, center-hung board) | Next |
| 3 | Roofs, concourses, premium, amenities, entertainment layers; Game Day simulation and fan personas | |
| 4 | Career, challenges, daily seed, unlocks, renovation over seasons, new stadium types | |
| 5 | Audio, lighting, onboarding, performance, accessibility | |
