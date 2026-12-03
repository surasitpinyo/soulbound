/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Rift Outbreaks (รอยแยกสุ่มบนแผนที่โลก)
 * Tuned to low-to-moderate rates so rifts feel special without trivializing rarity or Shinies.
 */

export const RIFT_DAILY_SPAWN_CHANCE = 0.35; // 35% per in-game day (low-to-moderate)
export const RIFT_ALPHA_CHANCE = 0.15;       // 15% per wild encounter inside active Rift zone
export const RIFT_EXTRA_SHINY_ROLLS = 1;     // +1 extra shiny roll inside active Rift zone
export const RIFT_CLEAR_TARGET = 3;          // 3 rift encounters (Alpha counts as 2) to stabilize

function getDayNumber(save) {
  const day = Number(save?.world?.in_game_day || 1);
  return Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
}

function deterministicRoll(seed) {
  let s = (seed >>> 0) || 1;
  s = (s * 1664525 + 1013904223) >>> 0;
  return s / 0x100000000;
}

export function getActiveRift(save) {
  const r = save?.rift_outbreak;
  if (!r || !r.active || r.cleared || !r.zone_id) return null;
  return r;
}

export function isZoneRiftActive(save, zoneId) {
  const r = getActiveRift(save);
  return Boolean(r && zoneId && r.zone_id === zoneId);
}

/**
 * Evaluate once per in-game day whether a Rift Outbreak spawns in an unlocked hunting zone.
 * Returns { spawned: boolean, rift: object|null }.
 */
export function syncDailyRiftOutbreak(save, registry) {
  if (!save || !registry) return { spawned: false, rift: null };
  // Wait until player has chosen starter & unlocked at least 1 hunting zone
  if (!save.quests?.story_flags?.starter_chosen) return { spawned: false, rift: null };

  const day = getDayNumber(save);
  if (save.rift_outbreak && save.rift_outbreak.day === day) {
    return { spawned: false, rift: getActiveRift(save) };
  }

  const unlocked = new Set(save.world?.unlocked_zones || []);
  const candidates = [];
  for (const [zid, z] of registry.zonesById.entries()) {
    if (!unlocked.has(zid)) continue;
    if (z.zone_type === 'town' || zid === 'zone_covenant_tower') continue;
    if (registry.encountersByZoneMethod.has(`${zid}::land`)) {
      candidates.push(z);
    }
  }
  if (!candidates.length) {
    save.rift_outbreak = { day, active: false, cleared: false, zone_id: null, progress: 0, target: RIFT_CLEAR_TARGET };
    return { spawned: false, rift: null };
  }

  const postgameBoost = save.quests?.story_flags?.epilogue_rift_cleared ? 0.07 : 0;
  const chance = RIFT_DAILY_SPAWN_CHANCE + postgameBoost; // 35% (or 42% post-epilogue)
  const seed = day * 9973 + (save.player?.playtime_seconds ? Math.floor(save.player.playtime_seconds / 60) : 17);
  const roll = deterministicRoll(seed);

  if (roll >= chance) {
    save.rift_outbreak = { day, active: false, cleared: false, zone_id: null, progress: 0, target: RIFT_CLEAR_TARGET };
    return { spawned: false, rift: null };
  }

  const pickIdx = Math.floor(deterministicRoll(seed + 41) * candidates.length);
  const chosen = candidates[pickIdx] || candidates[0];
  save.rift_outbreak = {
    day,
    active: true,
    cleared: false,
    zone_id: chosen.zone_id,
    zone_name: chosen.name_th,
    progress: 0,
    target: RIFT_CLEAR_TARGET,
  };
  return { spawned: true, rift: save.rift_outbreak };
}

/**
 * Optionally empower a wild encounter monster into a Rift-Touched Alpha (15% chance).
 */
export function maybeApplyRiftAlpha(monster, progression, rng = Math.random) {
  if (!monster || !progression) return { isAlpha: false };
  if (rng() >= RIFT_ALPHA_CHANCE) return { isAlpha: false };

  monster.level = Math.min(100, Number(monster.level || 5) + 2 + (rng() < 0.5 ? 1 : 0));
  if (monster.ivs) {
    const keys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    for (let i = 0; i < 2; i++) {
      const k = keys[Math.floor(rng() * keys.length)];
      monster.ivs[k] = Math.max(monster.ivs[k] || 0, 24 + Math.floor(rng() * 8));
    }
  }
  const stats = progression.calculateStats(monster);
  monster.current_hp = stats.hp;
  monster.is_rift_alpha = true;
  return { isAlpha: true };
}

/**
 * Record progress when defeating/capturing a wild monster inside an active Rift zone.
 */
export function recordRiftProgress(save, zoneId, isAlpha, progression) {
  const r = getActiveRift(save);
  if (!r || r.zone_id !== zoneId) return null;

  const delta = isAlpha ? 2 : 1;
  r.progress = Math.min(r.target, (r.progress || 0) + delta);

  let alphaDrop = null;
  if (isAlpha && progression) {
    const dropItem = Math.random() < 0.5 ? 'material_foundation_stone' : 'material_mistwood_timber';
    progression.addItem(save, dropItem, 1);
    alphaDrop = { item_id: dropItem, qty: 1, gold: 280, gp: 30 };
    save.player.gold += alphaDrop.gold;
  }

  let stabilized = false;
  let clearReward = null;
  if (r.progress >= r.target) {
    r.cleared = true;
    stabilized = true;
    clearReward = { gold: 650, gp: 55, timber: 1, stone: 1 };
    save.player.gold += clearReward.gold;
    if (progression) {
      progression.addItem(save, 'material_mistwood_timber', clearReward.timber);
      progression.addItem(save, 'material_foundation_stone', clearReward.stone);
    }
  }

  return {
    progress: r.progress,
    target: r.target,
    alphaDrop,
    stabilized,
    clearReward,
  };
}
