/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Wild Hunt Chain System
 *
 * Rewards consecutive wild victories/captures in the same zone with escalating
 * EXP, Gold, guaranteed High-IV floors, and extra Soul-Glint Shiny rolls.
 * Stored under optional `save.hunt_chain` key (100% compatible with older saves).
 */

export const HUNT_CHAIN_TIERS = [
  { min: 50, tier: 3, label: 'ระดับตำนาน (50+)', expMult: 1.15, goldMult: 1.10, extraShinyRolls: 1, highIvCount: 2, minIvFloor: 24, color: '#fb7185' },
  { min: 25, tier: 2, label: 'ระดับเข้มข้น (25+)', expMult: 1.10, goldMult: 1.06, extraShinyRolls: 0, highIvCount: 1, minIvFloor: 22, color: '#facc15' },
  { min: 10, tier: 1, label: 'ระดับร้อนแรง (10+)', expMult: 1.05, goldMult: 1.03, extraShinyRolls: 0, highIvCount: 1, minIvFloor: 18, color: '#fb923c' },
  { min: 0,  tier: 0, label: 'กำลังสะสม',          expMult: 1.00, goldMult: 1.00, extraShinyRolls: 0, highIvCount: 0, minIvFloor: 0,  color: '#94a3b8' },
];

export function getHuntChainTier(count = 0) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  return HUNT_CHAIN_TIERS.find((t) => n >= t.min) || HUNT_CHAIN_TIERS[HUNT_CHAIN_TIERS.length - 1];
}

export function getHuntChainState(save, currentZoneId = null) {
  const raw = (save && save.hunt_chain) || {};
  const zoneId = raw.zone_id || null;
  const activeCount = (currentZoneId && zoneId && zoneId !== currentZoneId)
    ? 0
    : Math.max(0, Math.floor(Number(raw.count) || 0));
  const bestCount = Math.max(activeCount, Math.floor(Number(raw.best_count) || 0));
  const tierInfo = getHuntChainTier(activeCount);
  return {
    zone_id: zoneId,
    count: activeCount,
    best_count: bestCount,
    ...tierInfo,
  };
}

/**
 * Update Hunt Chain after a wild battle (excluding static legendary encounters).
 * - Defeat or Capture in same zone: increments count (+1)
 * - Fled or Lost: resets active count to 0 (preserves best_count)
 */
export function recordWildHuntResult(save, zoneId, winner) {
  if (!save || !zoneId) return { count: 0, best_count: 0, tierUp: false, reset: false, prevCount: 0, ...getHuntChainTier(0) };
  if (!save.hunt_chain) save.hunt_chain = { zone_id: null, count: 0, best_count: 0 };
  const hc = save.hunt_chain;
  const prevCount = Math.max(0, Math.floor(Number(hc.count) || 0));
  const prevTier = getHuntChainTier(prevCount).tier;

  if (winner === 'player' || winner === 'captured') {
    if (hc.zone_id === zoneId) {
      hc.count = prevCount + 1;
    } else {
      hc.zone_id = zoneId;
      hc.count = 1;
    }
    hc.best_count = Math.max(Math.floor(Number(hc.best_count) || 0), hc.count);
    const nextTierInfo = getHuntChainTier(hc.count);
    return {
      zone_id: hc.zone_id,
      count: hc.count,
      best_count: hc.best_count,
      prevCount,
      tierUp: nextTierInfo.tier > prevTier && hc.count >= 10,
      reset: false,
      ...nextTierInfo,
    };
  }

  // Fled or defeated resets the active streak
  hc.count = 0;
  hc.zone_id = null;
  const zeroTier = getHuntChainTier(0);
  return {
    zone_id: null,
    count: 0,
    best_count: Math.floor(Number(hc.best_count) || 0),
    prevCount,
    tierUp: false,
    reset: prevCount > 0,
    ...zeroTier,
  };
}

/** Reset active Hunt Chain when moving to a different zone */
export function onZoneChangedForChain(save, newZoneId) {
  if (!save || !save.hunt_chain) return { reset: false, prevCount: 0 };
  const hc = save.hunt_chain;
  const prevCount = Math.max(0, Math.floor(Number(hc.count) || 0));
  if (prevCount > 0 && hc.zone_id && hc.zone_id !== newZoneId) {
    hc.count = 0;
    hc.zone_id = null;
    return { reset: true, prevCount };
  }
  return { reset: false, prevCount };
}

/**
 * Apply guaranteed High-IV perks from an active Hunt Chain (Tier 1+) onto a newly spawned wild monster.
 * Never lowers any existing Rarity IV perks!
 */
export function applyHuntChainIvBonus(monster, chainInfo, progression, rng = Math.random) {
  if (!monster || !monster.ivs || !chainInfo || !chainInfo.highIvCount || chainInfo.highIvCount <= 0) return false;
  const count = Math.min(6, Math.floor(chainInfo.highIvCount));
  const floor = Math.max(1, Math.min(31, Math.floor(chainInfo.minIvFloor || 20)));
  const statKeys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  for (let k = statKeys.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    const tmp = statKeys[k]; statKeys[k] = statKeys[j]; statKeys[j] = tmp;
  }
  for (let i = 0; i < count; i++) {
    const sk = statKeys[i];
    const rolled = floor + Math.floor(rng() * (32 - floor));
    monster.ivs[sk] = Math.max(monster.ivs[sk] || 0, rolled);
  }
  if (progression && typeof progression.calculateStats === 'function') {
    const updated = progression.calculateStats(monster);
    monster.current_hp = updated.hp;
  }
  return true;
}
