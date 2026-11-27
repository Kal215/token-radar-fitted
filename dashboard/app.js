// The dashboard is intentionally dependency-free and consumes the generated radar payload.
(() => {
  'use strict';

  const data = window.RADAR;
  if (!data || !Array.isArray(data.rows) || !Array.isArray(data.live)) {
    document.body.innerHTML = '<main class="shell"><p>Radar data is unavailable.</p></main>';
    return;
  }

  const byId = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  const money = (value, compact = true) => {
    if (value === null || !Number.isFinite(value)) return '—';
    return new Intl.NumberFormat('en-US', {
      style: 'currency', currency: 'USD', maximumFractionDigits: 0,
      notation: compact ? 'compact' : 'standard',
    }).format(value);
  };
  const percent = (value) => value === null || !Number.isFinite(value)
    ? '—'
    : `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
  const ageLabel = (days) => days === null ? 'Unknown' : `${days.toLocaleString()}d`;
  const constants = data.model;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const tierOf = (row) => row.tvl_usd >= data.floor_usd ? 'watchlist' : 'early';
  let selectedSlug = null;
  let showingLive = false;

  byId('model-version').textContent = data.model_version;
  byId('as-of').textContent = `AS OF ${data.as_of}`;
  byId('footer-date').textContent = data.as_of;
  byId('footer-source').textContent = data.source;
  byId('source-label').textContent = data.source;
  byId('watchlist-count').textContent = `${data.watchlist_size}`;
  byId('board-count').textContent = data.board_size.toLocaleString();
  byId('early-count').textContent = data.early_size.toLocaleString();
  byId('live-summary-count').textContent = data.live_size.toLocaleString();
  byId('live-count').textContent = data.live_size.toLocaleString();

  const constantLabels = [
    ['base_multiple', 'Base multiple'],
    ['growth_weight', 'Growth weight'],
    ['growth_floor', 'Growth floor (%)'],
    ['growth_cap', 'Growth cap (%)'],
    ['maturity_floor', 'Maturity floor'],
    ['maturity_range', 'Maturity range'],
    ['maturity_days', 'Maturity horizon (days)'],
    ['unknown_age_days', 'Unknown age (days)'],
    ['chain_weight', 'Chain weight'],
    ['chain_cap', 'Chain cap'],
    ['category_default', 'Category default'],
    ['momentum_age_coupling', 'Momentum-age coupling'],
  ];
  byId('constants-list').innerHTML = constantLabels.map(([key, label]) => (
    `<dt>${esc(label)}</dt><dd>${Number(constants[key]).toLocaleString('en-US', { maximumSignificantDigits: 6 })}</dd>`
  )).join('');
  byId('factor-rows').innerHTML = Object.entries(constants.category_factors)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, factor]) => `<tr><td>${esc(category)}</td><td class="numeric">${Number(factor).toFixed(2)}</td></tr>`)
    .join('');

  function currentRows() {
    const query = byId('search').value.trim().toLowerCase();
    const tier = byId('tier-filter').value;
    const sort = byId('sort-by').value;
    const filtered = data.rows.filter((row) => {
      if (tier !== 'all' && tierOf(row) !== tier) return false;
      const haystack = [row.name, row.slug, row.category, ...row.chains].join(' ').toLowerCase();
      return haystack.includes(query);
    });
    const selectors = {
      rank: (a, b) => a.rank - b.rank,
      value: (a, b) => b.implied_value_usd - a.implied_value_usd || a.rank - b.rank,
      growth: (a, b) => (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity) || a.rank - b.rank,
      age: (a, b) => (b.age_days ?? -Infinity) - (a.age_days ?? -Infinity) || a.rank - b.rank,
      tvl: (a, b) => b.tvl_usd - a.tvl_usd || a.rank - b.rank,
    };
    return filtered.sort(selectors[sort] ?? selectors.rank);
  }

  function renderBoard() {
    const rows = currentRows();
    const maxValue = Math.max(1, ...rows.map((row) => row.implied_value_usd));
    byId('visible-count').textContent = `${rows.length} shown`;
    byId('empty-state').hidden = rows.length > 0;
    byId('board-rows').innerHTML = rows.map((row) => {
      const details = [row.category || 'Uncategorized', `${row.chains.length} chains`];
      const width = Math.max(1, (row.implied_value_usd / maxValue) * 100);
      return `<tr class="data-row${row.slug === selectedSlug ? ' selected' : ''}" data-slug="${esc(row.slug)}" tabindex="0" aria-label="View ${esc(row.name)} details">
        <td class="rank-cell">${row.rank.toString().padStart(2, '0')}</td>
        <td><div class="protocol-name">${esc(row.name)} <span class="token-chip">NO TOKEN</span></div><div class="protocol-meta">${details.map(esc).map((text) => `<span>${text}</span>`).join('')}</div></td>
        <td class="subtle-number">${money(row.tvl_usd)}</td>
        <td class="subtle-number ${row.change_7d > 0 ? 'change-positive' : row.change_7d < 0 ? 'change-negative' : ''}">${percent(row.change_7d)}</td>
        <td class="subtle-number">${ageLabel(row.age_days)}</td>
        <td class="value-cell"><div class="value-line">${money(row.implied_value_usd)}</div><div class="value-track"><div class="value-fill" style="width:${width.toFixed(2)}%"></div></div></td>
      </tr>`;
    }).join('');
    byId('board-rows').querySelectorAll('[data-slug]').forEach((element) => {
      const select = () => showDetail(data.rows.find((row) => row.slug === element.dataset.slug));
      element.addEventListener('click', select);
      element.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select();
        }
      });
    });
  }

  function actionFor(category) {
    const value = (category || '').toLowerCase();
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

  function farmPlan(row) {
    const capital = row.tvl_usd >= 5e9 ? 250 : row.tvl_usd >= 1e9 ? 150 : row.tvl_usd >= 1e8 ? 100 : 50;
    const age = row.age_days;
    const holdDays = age === null || age >= 365 ? 30 : age < 180 ? 60 : 45;
    return [
      { text: 'Create a fresh wallet and secure its recovery details.', cost: '$0', time: '10 minutes' },
      { text: `${actionFor(row.category)}; start with a small test transaction.`, cost: `Up to $${capital}`, time: '15–30 minutes' },
      { text: 'Repeat the core action weekly and vary the supported product or pool.', cost: `Up to $${capital} per week`, time: '15 minutes weekly' },
      { text: `Keep a consistent position for ${holdDays} days; monitor fees and risk.`, cost: `Up to $${capital} held`, time: `${holdDays} days` },
      { text: 'Check the official app for rewards and claim only when available.', cost: 'Network fees only', time: '5 minutes monthly' },
      { text: 'Log dates, transactions, costs, and any points or reward changes.', cost: '$0', time: '5 minutes weekly' },
    ];
  }

  function showDetail(row) {
    if (!row) return;
    selectedSlug = row.slug;
    renderBoard();
    const growthPct = clamp(row.change_7d ?? 0, constants.growth_floor, constants.growth_cap);
    const categoryMultiplier = constants.category_factors[(row.category || '').toLowerCase()] ?? constants.category_default;
    const age = row.age_days;
    const momentum = growthPct > 20 && age !== null
      ? constants.momentum_age_coupling * (growthPct / 100) * Math.min(age / 1000, 1)
      : 0;
    const recomputed = Math.max(1, Math.round(
      row.tvl_usd * constants.base_multiple * row.growth_multiplier * row.maturity_multiplier
      * row.breadth_multiplier * categoryMultiplier * (1 + momentum),
    ));
    const matches = recomputed === row.implied_value_usd;
    const factors = [
      ['TVL', money(row.tvl_usd, false)],
      ['7d growth input', percent(growthPct)],
      ['Age', ageLabel(age)],
      ['Base multiple', Number(constants.base_multiple).toPrecision(5)],
      ['Growth multiplier', row.growth_multiplier.toFixed(5)],
      ['Maturity multiplier', row.maturity_multiplier.toFixed(5)],
      ['Breadth multiplier', row.breadth_multiplier.toFixed(5)],
      ['Category multiplier', categoryMultiplier.toFixed(5)],
      ['Momentum-age bonus', momentum.toFixed(5)],
    ];
    const farm = farmPlan(row).map((step) => `<li>${esc(step.text)} <strong>Cost: ${esc(step.cost)} · Time: ${esc(step.time)}</strong></li>`).join('');
    byId('detail-panel').innerHTML = `
      <div class="detail-top"><div><p class="eyebrow">PROTOCOL DEEP DIVE</p><h2 class="detail-title">${esc(row.name)}</h2><p class="detail-subtitle">${esc(row.category || 'Uncategorized')} · ${esc(row.chains.join(', ') || 'No chain data')}</p><p class="detail-subtitle">${esc(row.slug)} · ${ageLabel(age)} old</p></div><span class="detail-rank">#${row.rank}</span></div>
      <div class="estimate-box"><div><span>Implied token value</span><strong>${money(row.implied_value_usd, false)}</strong></div><span class="match-status${matches ? '' : ' mismatch'}">${matches ? '✓ Recompute matches' : `Mismatch · ${money(recomputed, false)}`}</span></div>
      <p class="section-label">Model inputs &amp; multipliers</p>
      <div class="input-grid">${factors.map(([label, value]) => `<div class="input-item"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('')}</div>
      <p class="section-label">Six-step activity plan</p>
      <ol class="farm-list">${farm}</ol>`;
  }

  function renderLive() {
    byId('live-rows').innerHTML = data.live.map((row) => `<tr>
      <td><strong>${esc(row.name)}</strong><div class="protocol-meta"><span>${esc(row.slug)}</span></div></td>
      <td>${esc(row.category || 'Uncategorized')}</td>
      <td>${esc(row.chains.join(', '))}</td>
      <td class="subtle-number">${money(row.tvl_usd)}</td>
      <td class="subtle-number ${row.change_7d > 0 ? 'change-positive' : row.change_7d < 0 ? 'change-negative' : ''}">${percent(row.change_7d)}</td>
      <td class="subtle-number">${money(row.mcap_usd)}</td>
    </tr>`).join('');
  }

  ['search', 'tier-filter', 'sort-by'].forEach((id) => byId(id).addEventListener('input', renderBoard));
  byId('live-toggle').addEventListener('click', () => {
    showingLive = !showingLive;
    byId('live-toggle').setAttribute('aria-pressed', String(showingLive));
    byId('live-toggle-label').textContent = showingLive ? 'Back to ranked board' : 'Show live-token set';
    byId('board-view').hidden = showingLive;
    byId('live-view').hidden = !showingLive;
  });
  renderLive();
  renderBoard();
})();