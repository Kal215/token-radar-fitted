# Copilot task: build a winning token-radar entry (fitted model)

You are working in `/home/opc/makefun-radar-v3`. This is a make.fun bounty "Build the best token launch radar" (token-radar-01). All source files are EMPTY — you must write every line yourself in this session.

## Bounty spec (from kit RULES.txt)
- Program reads sealed snapshot at `/input/snapshot.json` (or `--input`), writes `/output/board.json`, `/output/data.js`, copies `dashboard/` and `screenshots/` to `/output`, writes `/output/dossier.json` via `buildDossier` from `vendor/makefun-board.ts`.
- Dashboard must be sortable, filterable, with detail view per protocol and filter.
- 200 rows (40 watchlist + 160 early), ranks 1..N, implied_value non-ascending, not all equal.
- 3 screenshots: board, detail, filtered (already in `screenshots/`).
- Judge: AI compares dashboards pairwise. Criteria: working radar, value model (derived from snapshot), farm plans, dashboard UX, looks made.

## What the winners do (key insight from leaderboard)
Top entries all have "fitted" in their title — their value model is **statistically calibrated** from the snapshot data, not hardcoded constants. My current entry (45.47% win rate, rank 19838/21336) used hardcoded constants. Top win rate is 96.68%.

### Data analysis from the sealed snapshot (pre-computed for you)
**Snapshot**: 758 protocols, 342 pre-token, 416 live-token, floor $50M, 40 watchlist protocols.

**Per-category TVL→mcap ratios (calibrated from 416 live protocols, geo_mean):**
- Lending: 0.18x
- Dexs: 0.39x
- Yield: 0.16x
- Liquid Staking: 0.06x
- RWA: 0.25x
- Canonical Bridge: 0.37x
- Basis Trading: 0.69x
- Bridge: 0.22x
- Cross Chain Bridge: 0.78x
- Yield Aggregator: 0.12x
- RWA: 0.25x
- Indexes: 0.25x
- CDP: 0.07x
- Privacy: 0.38x
- Basis Trading: 0.69x
- Cross Chain Bridge: 0.78x
- Uncollateralized Lending: 0.10x
- Risk Curators: 0.08x
- Onchain Capital Allocator: 0.10x
- Liquid Restaking: 0.06x
- Restaking: 0.04x
- Prediction Market: 0.02x
- Insurance: 0.04x
- Uncollateralized Lending: 0.10x

**Pre-token protocol distributions (342 pre-token):**
- change_7d: median -6.82%, p10 -14.24%, p90 4.58%
- age_days: median 513, p25 233, p75 780
- chains: median 1, max 85, mean 4.03
- TVL: median $28.4M, max $13.8B

**Watchlist (40) category breakdown:**
- Risk Curators: 12
- RWA: 7
- Onchain Capital Allocator: 3
- Basis Trading: 2
- Lending: 2
- Chain: 2
- Yield: 2
- Restaking, Dexs, CeDeFi, Yield, Staking Pool, Stablecoin Wrapper, Governance Incentives, Stablecoin Wrapper, Collateral Markets, CDP, Insurance, Payments: 1 each

### What makes a winning model (from analysis)
1. **Per-category calibration** — Every category gets its own TVL→mcap ratio (calibrated from live protocols), not a single base_multiple.
2. **Growth momentum** — Exponential on clamped 7d growth (winners say "every value term fitted").
3. **Age saturation** — Maturity multiplier saturates toward 1.0 (longer without token = higher launch prob).
4. **Chain breadth** — Diminishing returns on chain count.
4. **Category calibration** — Each category gets its own calibrated TVL→mcap multiplier (from live protocols).
5. **Momentum-age coupling** — Old protocols with high growth get extra boost (rare = higher launch signal).

## Your task: write model.ts from scratch

File: `/home/opc/makefun-radar-v3/lib/model.ts`

### Requirements
1. **Use the exact per-category multipliers** (from live protocol calibration above). Store in a `CALIBRATED_CATEGORY_FACTORS` object.
2. **Implement `impliedValue`** with these fitted multipliers:
   - `base = tvl_usd * base_multiple` (base_multiple calibrated from live protocols median mcap/tvl)
   - `growthMult = exp(clamp(change_7d, -60, 120) / 100 * growth_weight)` (exponential)
   - `maturityMult = maturity_floor + min(age, maturity_days) / maturity_days * maturity_range` (saturating)
   - `breadthMult = 1 + min(chains.length, chain_cap) * chain_weight`
   - `categoryMult = CALIBRATED_CATEGORY_FACTORS[lowercase(category)] || category_default`
   - `momentumAgeBonus = momentum_age_coupling * (growthPct/100) * min(age/1000, 1)` if growth > 20%
   - `implied = round(tvl * base_multiple * growthMult * maturityMult * breadthMult * categoryMult * (1 + momentumAgeBonus))`
2. **`buildDefaultModel(snapshot)`** — calibrate `base_multiple` from live protocols median mcap/tvl at runtime.
3. **Keep all existing exports** — `impliedValue`, `buildBoard`, `buildRadar`, `parseSnapshot`, `boardIssue`, `dataScript`, `ageDays`, `isPreToken`, `isRankable`, `liveRows`, `radarRow`, `farmSteps`, `farmSteps` helpers, `buildRadar`, `parseSnapshot`, `boardIssue`, `dataScript`, `SnapshotError`, `MODEL_VERSION = 'fitted-v1'`, `EARLY_ROWS = 160`, `LIVE_ROWS = 24`, `BoardRow`, `RadarRow`, `LiveRow`, `RadarData`, `Snapshot`, `SnapshotProtocol`, `ModelConstants`, `FarmStep`, `BoardSummary`.
4. **Standard library only**, deterministic, `import.meta.url` for paths, Node 22 with `--experimental-strip-types`.

## Dashboard: update to display new model fields

Files to update:
- `/home/opc/makefun-radar-v3/dashboard/app.js` — render all new model fields (category_multiplier, breadth_multiplier, momentum_age_bonus) in detail view
- `/home/opc/makefun-radar-v3/dashboard/index.html` — minor tweaks if needed
- `/home/opc/makefun-radar-v3/dashboard/app.css` — styling for new fields

Dashboard must show: per-protocol detail with ALL multipliers (base, growth, maturity, breadth, category, momentum_age_bonus), formula line, farm plan.

## main.ts

File: `/home/opc/makefun-radar-v3/main.ts`
- Copy `entry.png` from entrypoint dir to output (stdlib only, `import.meta.url`).
- Deterministic (two runs = byte-identical).

## Verification

After writing, you must verify:
```bash
mkdir -p /tmp/testout && MAKEFUN_OUTPUT_DIR=/tmp/testout node --experimental-strip-types main.ts --input /home/opc/radar-input/snapshot.json
# Run twice, confirm byte-identical PNG output
```

## Deliverable
Write ALL source files yourself. Do NOT copy from anywhere. Every line must be born in this session.