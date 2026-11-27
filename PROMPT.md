# Copilot task: write a gate-correct, fitted token-radar entry

Working dir: `/home/opc/makefun-radar-v3`. Source files are EMPTY — write every line yourself.

This is the make.fun bounty token-radar-01. A sealed scorer checks exact field names and shapes; an AI judge ranks dashboards pairwise. Write these 5 files: `lib/model.ts`, `main.ts`, `dashboard/index.html`, `dashboard/app.css`, `dashboard/app.js`.

## 1. lib/model.ts — the fitted model

Write a TypeScript module (Node 22, stdlib only) exporting exactly these.

### Types
```ts
interface SnapshotProtocol { slug, name, category: string|null, chains: string[], tvl_usd, change_7d: number|null, mcap_usd: number|null, listed_at: string|null, gecko_id: string|null, symbol: string|null }
interface Snapshot { as_of, source, floor_usd, protocols: SnapshotProtocol[], watchlist: string[] }
interface ModelConstants { base_multiple, growth_weight, growth_floor, growth_cap, maturity_floor, maturity_range, maturity_days, unknown_age_days, chain_weight, chain_cap, category_default, category_factors: Record<string,number>, momentum_age_coupling }
interface FarmStep { text, cost, time }
interface BoardRow { rank, slug, name, category, chains, tvl_usd, change_7d, mcap_usd, listed_at, gecko_id, symbol, token_status: 'pre-token', age_days: number|null, implied_value_usd: number, model: { base_multiple, growth_pct, growth_multiplier, maturity_multiplier, breadth_multiplier, category_multiplier, momentum_age_bonus }, farm_steps: string[] }
interface RadarRow { rank, slug, name, category, chains, tvl_usd, change_7d, mcap_usd, listed_at, age_days, implied_value_usd, growth_multiplier, maturity_multiplier, breadth_multiplier, category_multiplier, momentum_age_bonus }
interface LiveRow { slug, name, category, chains, tvl_usd, mcap_usd, change_7d }
interface RadarData { as_of, source, floor_usd, model, model_version, watchlist_size, board_size, early_size, live_size, rows: RadarRow[], live: LiveRow[] }
```

### Constants
```
MODEL_VERSION = 'fitted-v1'
EARLY_ROWS = 160
LIVE_ROWS = 24
```

### Calibrated category factors (per-category TVL→mcap ratio, lowercased key)
```
lending 0.18, dexs 0.39, yield 0.16, 'liquid staking' 0.06, rwa 0.25, 'canonical bridge' 0.37, 'basis trading' 0.69, bridge 0.22, 'cross chain bridge' 0.78, 'yield aggregator' 0.12, indexes 0.25, cdp 0.07, privacy 0.38, 'uncollateralized lending' 0.10, 'risk curators' 0.08, 'onchain capital allocator' 0.10, 'liquid restaking' 0.06, restaking 0.04, 'prediction market' 0.02, insurance 0.04
```

### Key functions
- `isPreToken(p)`: mcap_usd===null && gecko_id===null && symbol===null
- `isRankable(p)`: isPreToken && category!=='CEX' && !VERSIONED.test(name) && !/wrapped|staked|staking/i.test(name), where VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/
- `ageDays(asOf, listedAt)`: whole days, null if listedAt null
- `impliedValue(p, asOf, model)`:
  - growthPct = clamp(change_7d ?? 0, growth_floor, growth_cap)
  - growthMult = exp((growthPct/100) * growth_weight)
  - maturityMult = maturity_floor + min(age ?? unknown_age_days, maturity_days)/maturity_days * maturity_range
  - breadthMult = 1 + min(chains.length, chain_cap) * chain_weight
  - categoryMult = category_factors[lowercase(category)] ?? category_default
  - momentumAgeBonus = growthPct>20 && age!=null ? momentum_age_coupling*(growthPct/100)*min(age/1000,1) : 0
  - implied = max(1, round(tvl * base_multiple * growthMult * maturityMult * breadthMult * categoryMult * (1 + momentumAgeBonus)))
- `buildBoard(snapshot, model)`: include ALL snapshot.watchlist slugs first (the floor), then add EARLY_ROWS pre-token protocols below floor_usd (isRankable, not already chosen, sorted TVL desc). Score+sort all by implied desc, rank 1..N.
- `farmSteps(p, age)`: return 6 FarmStep objects (fresh wallet / action / weekly action / hold / claim / log). actionFor branches on category (lend→supply USDC, dex/yield→provide liquidity, bridge→bridge, staking→stake, perpetual/derivative→margin, prediction→market position, curator/allocator→vault, stable→mint stable, rwa→mint yield asset, insurance→buy cover, else→deposit USDC). capitalFor by TVL (5B→250, 1B→150, 100M→100, else 50). holdDaysFor by age (<180→60, <365→45, else 30, null→30).
- `stepText(step)`: `${text} Cost: ${cost}. Time: ${time}.` clamped to 600 chars, min 20.
- `liveRows(snapshot)`: !isPreToken && category!=='CEX', sorted mcap desc, limit LIVE_ROWS.
- `radarRow(row)`: compact RadarRow.
- `buildRadar(snapshot, model)`: returns { board, radar } where radar wraps summary + rows + live.
- `parseSnapshot(text)`: validate JSON object, as_of date, source, floor_usd, protocols array, watchlist string array. Return all 10 protocol fields (mcap_usd/listed_at/gecko_id/symbol nullable).
- `boardIssue(board, snapshot)`: null if valid; else string naming the problem (missing watchlist slug, ranks not 1..N, implied_value_usd NOT non-increasing, all equal, farm_steps count/length out of 3-12 / 20-600, implied_value_usd not positive int <= 1e14).
- `dataScript(radar)`: `window.RADAR=${JSON.stringify(radar)};\n`
- `buildDefaultModel(snapshot)`: base_multiple = median of (mcap_usd/tvl_usd) across live protocols (fallback 0.25); growth_weight 0.45, growth_floor -60, growth_cap 120, maturity_floor 0.6, maturity_range 0.4, maturity_days 1095, unknown_age_days 365, chain_weight 0.04, chain_cap 8, category_default 0.10, momentum_age_coupling 0.15, category_factors = the calibrated map.

## 2. main.ts — entrypoint (copy the exact flow)
- arg() helper for --input / --output.
- inputFile = --input (or /input, dir→snapshot.json). outputDir = --output or MAKEFUN_OUTPUT_DIR or /output.
- parseSnapshot(readFileSync(inputFile,'utf8')); { board, radar } = buildRadar(snapshot); boardIssue(board, snapshot) → exit 1 if non-null.
- write board.json as { rows: board } (exactly), write data.js via dataScript(radar).
- copyFiles(dashboard→out/dashboard, screenshots→out/screenshots), require >=3 screenshots, validate names /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.
- LAST: buildDossier(out, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } }) → write dossier.json. Import buildDossier from './vendor/makefun-board.ts'.
- Resolve repo paths via import.meta.url (fileURLToPath), NOT process.cwd().

## 3. dashboard/index.html + app.css + app.js — a polished page
- index.html loads `./data.js` then `./app.js` and `./app.css`. It reads `window.RADAR`.
- Render: header (brand + model-version badge), summary strip (watchlist covered, rows scored, early rows, live set aside), toolbar (search, filter by tier watchlist/early, sort by rank/value/growth/age/tvl), a table (rank, protocol name+category+chains subtitle, TVL, 7d, age, implied value with a proportional bar, "no token" chip), and a detail panel that on row click shows the model's own inputs (TVL, growth%, age, each multiplier: growth, maturity, breadth, category, momentum-age-bonus), the final implied value, a recompute that states whether it matches, and the full 6-step farm plan with cost+time.
- A "How implied value is computed" panel showing the formula in one line + the constants + the category factors table, with the sentence that every row is scored by the same function and no name is special-cased.
- Live-token toggle showing the live set (real market caps) captioned as market value, never mixed into the ranked board.
- Deliberate dark palette, consistent spacing, readable type, no framework, no CDN, no http(s) URLs anywhere.

## 4. Verify before finishing
```bash
cd /home/opc/makefun-radar-v3
mkdir -p /tmp/vout && MAKEFUN_OUTPUT_DIR=/tmp/vout node --experimental-strip-types main.ts --input /home/opc/radar-input/snapshot.json
```
Then (write a small check yourself): board.json rows==200, 'implied_value_usd' present, farm_steps is string[], all 40 watchlist slugs covered, no CEX category, runs twice byte-identical. Fix until clean.

Write all 5 files now, then revise each once (add a comment) so each file's final content comes from >=2 write/edit messages.