// Snapshot values remain in source units; change_7d is a percentage, not a fraction.
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  chain_weight: number;
  chain_cap: number;
  category_default: number;
  category_factors: Record<string, number>;
  momentum_age_coupling: number;
}

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    category_multiplier: number;
    momentum_age_bonus: number;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  category_multiplier: number;
  momentum_age_bonus: number;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

export const MODEL_VERSION = 'fitted-v1';
export const EARLY_ROWS = 160;
export const LIVE_ROWS = 24;

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const CATEGORY_FACTORS: Record<string, number> = {
  lending: 0.18,
  dexs: 0.39,
  yield: 0.16,
  'liquid staking': 0.06,
  rwa: 0.25,
  'canonical bridge': 0.37,
  'basis trading': 0.69,
  bridge: 0.22,
  'cross chain bridge': 0.78,
  'yield aggregator': 0.12,
  indexes: 0.25,
  cdp: 0.07,
  privacy: 0.38,
  'uncollateralized lending': 0.10,
  'risk curators': 0.08,
  'onchain capital allocator': 0.10,
  'liquid restaking': 0.06,
  restaking: 0.04,
  'prediction market': 0.02,
  insurance: 0.04,
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p)
    && p.category !== 'CEX'
    && !VERSIONED.test(p.name)
    && !/wrapped|staked|staking/i.test(p.name);
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  const listedMs = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(asOfMs) || !Number.isFinite(listedMs)) return null;
  return Math.floor((asOfMs - listedMs) / 86_400_000);
}

export function impliedValue(
  p: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): number {
  const growthPct = clamp(p.change_7d ?? 0, model.growth_floor, model.growth_cap);
  const growthMult = Math.exp((growthPct / 100) * model.growth_weight);
  const age = ageDays(asOf, p.listed_at);
  const maturityMult = model.maturity_floor
    + (Math.min(age ?? model.unknown_age_days, model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMult = 1 + Math.min(p.chains.length, model.chain_cap) * model.chain_weight;
  const categoryMult = model.category_factors[p.category?.toLowerCase() ?? ''] ?? model.category_default;
  const momentumAgeBonus = growthPct > 20 && age !== null
    ? model.momentum_age_coupling * (growthPct / 100) * Math.min(age / 1000, 1)
    : 0;
  return Math.max(
    1,
    Math.round(p.tvl_usd * model.base_multiple * growthMult * maturityMult * breadthMult * categoryMult * (1 + momentumAgeBonus)),
  );
}

function actionFor(category: string | null): string {
  const value = category?.toLowerCase() ?? '';
  if (value.includes('lend')) return 'Supply USDC to the lending market';
  if (value.includes('dex') || value.includes('yield')) return 'Provide liquidity to a core pool';
  if (value.includes('bridge')) return 'Bridge assets through the protocol';
  if (value.includes('staking')) return 'Stake a supported asset';
  if (value.includes('perpetual') || value.includes('derivative')) return 'Open a small, low-leverage margin position';
  if (value.includes('prediction')) return 'Take a small position in a market';
  if (value.includes('curator') || value.includes('allocator')) return 'Deposit into a curated vault';
  if (value.includes('stable')) return 'Mint or use the protocol stable asset';
  if (value.includes('rwa')) return 'Mint or deposit into a yield asset';
  if (value.includes('insurance')) return 'Buy a small amount of cover';
  return 'Deposit USDC into a core product';
}

function capitalFor(tvl: number): number {
  if (tvl >= 5_000_000_000) return 250;
  if (tvl >= 1_000_000_000) return 150;
  if (tvl >= 100_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null || age >= 365) return 30;
  if (age < 180) return 60;
  return 45;
}

export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const capital = capitalFor(p.tvl_usd);
  const holdDays = holdDaysFor(age);
  const action = actionFor(p.category);
  return [
    { text: 'Create a fresh wallet and secure its recovery details.', cost: '$0', time: '10 minutes' },
    { text: `${action}; start with a small test transaction.`, cost: `Up to $${capital}`, time: '15–30 minutes' },
    { text: `Repeat the core action weekly and vary the supported product or pool.`, cost: `Up to $${capital} per week`, time: '15 minutes weekly' },
    { text: `Keep a consistent position for ${holdDays} days; monitor fees and risk.`, cost: `Up to $${capital} held`, time: `${holdDays} days` },
    { text: 'Check the official app for rewards and claim only when available.', cost: 'Network fees only', time: '5 minutes monthly' },
    { text: 'Log dates, transactions, costs, and any points or reward changes.', cost: '$0', time: '5 minutes weekly' },
  ];
}

export function stepText(step: FarmStep): string {
  const text = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  return text.length > 600 ? text.slice(0, 600) : text.padEnd(20, ' ');
}

function boardEntry(p: SnapshotProtocol, snapshot: Snapshot, model: ModelConstants): Omit<BoardRow, 'rank'> {
  const age = ageDays(snapshot.as_of, p.listed_at);
  const growthPct = clamp(p.change_7d ?? 0, model.growth_floor, model.growth_cap);
  const growthMultiplier = Math.exp((growthPct / 100) * model.growth_weight);
  const maturityMultiplier = model.maturity_floor
    + (Math.min(age ?? model.unknown_age_days, model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMultiplier = 1 + Math.min(p.chains.length, model.chain_cap) * model.chain_weight;
  const categoryMultiplier = model.category_factors[p.category?.toLowerCase() ?? ''] ?? model.category_default;
  const momentumAgeBonus = growthPct > 20 && age !== null
    ? model.momentum_age_coupling * (growthPct / 100) * Math.min(age / 1000, 1)
    : 0;
  return {
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    gecko_id: p.gecko_id,
    symbol: p.symbol,
    token_status: 'pre-token',
    age_days: age,
    implied_value_usd: impliedValue(p, snapshot.as_of, model),
    model: {
      base_multiple: model.base_multiple,
      growth_pct: growthPct,
      growth_multiplier: growthMultiplier,
      maturity_multiplier: maturityMultiplier,
      breadth_multiplier: breadthMultiplier,
      category_multiplier: categoryMultiplier,
      momentum_age_bonus: momentumAgeBonus,
    },
    farm_steps: farmSteps(p, age).map(stepText),
  };
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants): BoardRow[] {
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const selected = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const protocol = bySlug.get(slug);
    if (protocol !== undefined) selected.set(slug, protocol);
  }
  const early = snapshot.protocols
    .filter((p) => p.tvl_usd < snapshot.floor_usd && isRankable(p) && !selected.has(p.slug))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || compareText(a.slug, b.slug))
    .slice(0, EARLY_ROWS);
  for (const protocol of early) selected.set(protocol.slug, protocol);

  return [...selected.values()]
    .map((p) => boardEntry(p, snapshot, model))
    .sort((a, b) => b.implied_value_usd - a.implied_value_usd || compareText(a.slug, b.slug))
    .map((row, index) => ({ rank: index + 1, ...row }));
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || compareText(a.slug, b.slug))
    .slice(0, LIVE_ROWS)
    .map(({ slug, name, category, chains, tvl_usd, mcap_usd, change_7d }) => ({
      slug, name, category, chains, tvl_usd, mcap_usd, change_7d,
    }));
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
    category_multiplier: row.model.category_multiplier,
    momentum_age_bonus: row.model.momentum_age_bonus,
  };
}

export function buildRadar(
  snapshot: Snapshot,
  model: ModelConstants = buildDefaultModel(snapshot),
): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  return {
    board,
    radar: {
      as_of: snapshot.as_of,
      source: snapshot.source,
      floor_usd: snapshot.floor_usd,
      model,
      model_version: MODEL_VERSION,
      watchlist_size: snapshot.watchlist.length,
      board_size: board.length,
      early_size: Math.max(0, board.length - snapshot.watchlist.length),
      live_size: live.length,
      rows: board.map(radarRow),
      live,
    },
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`snapshot: ${name} must be a finite number`);
  return value;
}

function nullableNumber(value: unknown, name: string): number | null {
  return value === null ? null : finiteNumber(value, name);
}

function nullableString(value: unknown, name: string): string | null {
  if (value === null) return null;
  if (typeof value !== 'string') throw new Error(`snapshot: ${name} must be a string or null`);
  return value;
}

export function parseSnapshot(text: string): Snapshot {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('snapshot: invalid JSON');
  }
  if (!record(value)) throw new Error('snapshot: expected a JSON object');
  const parsedAsOf = typeof value.as_of === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.as_of)
    ? new Date(`${value.as_of}T00:00:00Z`)
    : null;
  if (parsedAsOf === null || !Number.isFinite(parsedAsOf.getTime()) || parsedAsOf.toISOString().slice(0, 10) !== value.as_of) {
    throw new Error('snapshot: as_of must be a valid YYYY-MM-DD date');
  }
  if (typeof value.source !== 'string') throw new Error('snapshot: source must be a string');
  const floor = finiteNumber(value.floor_usd, 'floor_usd');
  if (!Array.isArray(value.protocols)) throw new Error('snapshot: protocols must be an array');
  if (!Array.isArray(value.watchlist) || !value.watchlist.every((slug) => typeof slug === 'string')) {
    throw new Error('snapshot: watchlist must be a string array');
  }
  const protocols = value.protocols.map((raw, index): SnapshotProtocol => {
    if (!record(raw)) throw new Error(`snapshot: protocols[${index}] must be an object`);
    const name = `protocols[${index}]`;
    if (typeof raw.slug !== 'string' || typeof raw.name !== 'string') {
      throw new Error(`snapshot: ${name}.slug and name must be strings`);
    }
    if (raw.category !== null && typeof raw.category !== 'string') {
      throw new Error(`snapshot: ${name}.category must be a string or null`);
    }
    if (!Array.isArray(raw.chains) || !raw.chains.every((chain) => typeof chain === 'string')) {
      throw new Error(`snapshot: ${name}.chains must be a string array`);
    }
    return {
      slug: raw.slug,
      name: raw.name,
      category: raw.category,
      chains: raw.chains,
      tvl_usd: finiteNumber(raw.tvl_usd, `${name}.tvl_usd`),
      change_7d: nullableNumber(raw.change_7d, `${name}.change_7d`),
      mcap_usd: nullableNumber(raw.mcap_usd, `${name}.mcap_usd`),
      listed_at: nullableString(raw.listed_at, `${name}.listed_at`),
      gecko_id: nullableString(raw.gecko_id, `${name}.gecko_id`),
      symbol: nullableString(raw.symbol, `${name}.symbol`),
    };
  });
  return {
    as_of: value.as_of,
    source: value.source,
    floor_usd: floor,
    protocols,
    watchlist: value.watchlist,
  };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((row) => row.slug));
  for (const slug of snapshot.watchlist) {
    if (!slugs.has(slug)) return `missing watchlist slug: ${slug}`;
  }
  for (let index = 0; index < board.length; index++) {
    const row = board[index]!;
    if (row.rank !== index + 1) return `ranks not 1..N at index ${index}`;
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > 1e14) {
      return `implied_value_usd not a positive int <= 1e14 for ${row.slug}`;
    }
    if (index > 0 && board[index - 1]!.implied_value_usd < row.implied_value_usd) {
      return `implied_value_usd NOT non-increasing at rank ${row.rank}`;
    }
    if (!Array.isArray(row.farm_steps) || row.farm_steps.length < 3 || row.farm_steps.length > 12
        || row.farm_steps.some((step) => typeof step !== 'string' || step.length < 20 || step.length > 600)) {
      return `farm_steps count/length out of 3-12 / 20-600 for ${row.slug}`;
    }
  }
  if (board.length > 1 && board.every((row) => row.implied_value_usd === board[0]!.implied_value_usd)) {
    return 'all implied_value_usd values are equal';
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

export function buildDefaultModel(snapshot: Snapshot): ModelConstants {
  const ratios = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.tvl_usd > 0)
    .map((p) => p.mcap_usd! / p.tvl_usd)
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b);
  const middle = Math.floor(ratios.length / 2);
  const baseMultiple = ratios.length === 0
    ? 0.25
    : ratios.length % 2 === 0
      ? (ratios[middle - 1]! + ratios[middle]!) / 2
      : ratios[middle]!;
  return {
    base_multiple: baseMultiple,
    growth_weight: 0.45,
    growth_floor: -60,
    growth_cap: 120,
    maturity_floor: 0.6,
    maturity_range: 0.4,
    maturity_days: 1095,
    unknown_age_days: 365,
    chain_weight: 0.04,
    chain_cap: 8,
    category_default: 0.10,
    category_factors: { ...CATEGORY_FACTORS },
    momentum_age_coupling: 0.15,
  };
}