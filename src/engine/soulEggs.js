/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Soul Egg Hatchery System
 * Mystery Eggs roll across all non-Legendary rarities (keeping Dragons/Ultra Rares genuinely rare)
 * while offering significantly higher Soul-Glint (Shiny) hatch odds than wild hunting (~5× better)!
 */

import { rollIsShiny } from './progressionEngine.js';
import { getRareTrait, getSoulEssence } from './soulAwakening.js';

export const MAX_SOUL_EGGS = 3;
export const ADOPT_EGG_COST = 15000;
export const ACCELERATE_EGG_COST = 12000;
export const BREED_GOLD_COST = 10000;
export const BREED_SOUL_COST = 15;

export const EGG_TIERS = {
  wild_egg: {
    id: 'wild_egg',
    name: '🥚 ไข่อสูรลึกลับ (สุ่มทุกเกรด · เพิ่มเรท Shiny)',
    steps: 80,
    highIvCount: 2,
    minIv: 24,
    extraShinyRolls: 4, // 5 total rolls (~1/102 vs 1/512 wild — ~5× better Shiny odds!)
    rarityRollWeights: [
      { rarity: 'Common', weight: 74 },
      { rarity: 'Rare', weight: 22 },
      { rarity: 'Epic', weight: 3.2 },
      { rarity: 'Ultra Rare', weight: 0.8 },
    ],
  },
  rift_egg: {
    id: 'rift_egg',
    name: '🔮 ไข่อสูรรอยแยก (ดรอปพิเศษ)',
    steps: 90,
    highIvCount: 3,
    minIv: 26,
    extraShinyRolls: 5, // 6 total rolls (~1/85)
    rarities: ['Epic', 'Ultra Rare'],
  },
  dragon_egg: {
    id: 'dragon_egg',
    name: '🐉 ไข่มังกรบรรพกาล (ดรอปบอสหอคอย)',
    steps: 120,
    highIvCount: 3,
    minIv: 28,
    extraShinyRolls: 5, // 6 total rolls (~1/85)
    rarities: ['Ultra Rare'],
    tribes: ['Dragon', 'Wyrm'],
  },
  bred_egg: {
    id: 'bred_egg',
    name: '🐣 ไข่สืบทอดสายเลือด (Soul Breeding)',
    steps: 70,
    highIvCount: 3,
    minIv: 24,
    extraShinyRolls: 5,
  },
};

export function ensureSoulEggs(save) {
  if (!save) return [];
  if (!Array.isArray(save.soul_eggs)) save.soul_eggs = [];
  return save.soul_eggs;
}

function pickSpeciesForEgg(tier, registry, rng) {
  const all = Array.from((registry?.monstersById || new Map()).values()).filter((m) => m.rarity !== 'Legendary');
  if (!all.length) return null;

  if (Array.isArray(tier.rarityRollWeights)) {
    const total = tier.rarityRollWeights.reduce((s, r) => s + r.weight, 0);
    let roll = rng() * total;
    let targetRarity = 'Common';
    for (const r of tier.rarityRollWeights) {
      roll -= r.weight;
      if (roll <= 0) { targetRarity = r.rarity; break; }
    }
    const pool = all.filter((m) => m.rarity === targetRarity);
    if (pool.length) return pool[Math.floor(rng() * pool.length)];
  }

  let pool = all.filter((m) => {
    if (tier.tribes && !tier.tribes.includes(m.tribe)) return false;
    if (tier.rarities && !tier.rarities.includes(m.rarity)) return false;
    return true;
  });
  if (!pool.length) pool = all;
  return pool[Math.floor(rng() * pool.length)] || all[0];
}

export function grantSoulEgg(save, tierId = 'wild_egg', registry = null, rng = Math.random) {
  const eggs = ensureSoulEggs(save);
  if (eggs.length >= MAX_SOUL_EGGS) {
    return { ok: false, error: `ตู้อบไข่เต็มแล้ว (พกได้สูงสุด ${MAX_SOUL_EGGS} ฟอง)` };
  }
  const tier = EGG_TIERS[tierId] || EGG_TIERS.wild_egg;
  const picked = pickSpeciesForEgg(tier, registry, rng);
  if (!picked) return { ok: false, error: 'ไม่พบข้อมูลสายพันธุ์สำหรับฟักไข่' };

  const egg = {
    id: `egg_${Date.now()}_${Math.floor(rng() * 9999)}`,
    tier: tier.id,
    name: tier.name,
    species_id: picked.species_id,
    steps_left: tier.steps,
    steps_total: tier.steps,
  };
  eggs.push(egg);
  return { ok: true, egg };
}

export function accelerateSoulEggs(save) {
  const eggs = ensureSoulEggs(save).filter((e) => (e.steps_left || 0) > 0);
  if (!eggs.length) return { ok: false, error: 'ไม่มีไข่อสูรที่กำลังรอฟักอยู่' };
  if (Number(save.player?.gold || 0) < ACCELERATE_EGG_COST) {
    return { ok: false, error: `ต้องใช้ ${ACCELERATE_EGG_COST.toLocaleString()} G เพื่อเร่งความร้อนตู้อบ` };
  }
  save.player.gold -= ACCELERATE_EGG_COST;
  let anyReady = false;
  for (const e of eggs) {
    e.steps_left = Math.max(0, Math.floor(e.steps_left / 2));
    if (e.steps_left <= 0) anyReady = true;
  }
  return { ok: true, anyReady };
}

import { getRelicBonuses } from './soulRelics.js';
export function advanceSoulEggs(save, steps = 1) {
  const eggs = ensureSoulEggs(save);
  const mult = getRelicBonuses(save).eggStepMult || 1;
  const raw = steps * mult;
  const effSteps = Math.max(1, Math.floor(raw) + (Math.random() < (raw - Math.floor(raw)) ? 1 : 0));
  let ready = false;
  for (const egg of eggs) {
    if ((egg.steps_left || 0) > 0) {
      egg.steps_left = Math.max(0, egg.steps_left - effSteps);
    }
    if (egg.steps_left <= 0) ready = true;
  }
  return ready;
}

export function hasReadySoulEgg(save) {
  return ensureSoulEggs(save).some((e) => (e.steps_left || 0) <= 0);
}

export function breedMonstersIntoEgg(save, parentA, parentB, registry, rng = Math.random) {
  const eggs = ensureSoulEggs(save);
  if (eggs.length >= MAX_SOUL_EGGS) {
    return { ok: false, error: `ตู้อบไข่เต็มแล้ว (พกได้สูงสุด ${MAX_SOUL_EGGS} ฟอง — ฟักไข่เดิมก่อน)` };
  }
  if (!parentA || !parentB || parentA.uid === parentB.uid) {
    return { ok: false, error: 'กรุณาเลือกพ่อ/แม่พันธุ์ 2 ตัวที่ต่างกันใน PC Box' };
  }
  const spA = registry?.monstersById?.get(String(parentA.species_id));
  const spB = registry?.monstersById?.get(String(parentB.species_id));
  if (!spA || !spB) return { ok: false, error: 'ไม่พบข้อมูลสายพันธุ์ของอสูรที่เลือก' };
  if (spA.rarity === 'Legendary' || spB.rarity === 'Legendary') {
    return { ok: false, error: 'อสูรระดับ Legendary ไม่สามารถผสมพันธุ์ได้' };
  }
  const gold = Number(save.player?.gold || 0);
  const soul = getSoulEssence(save);
  if (gold < BREED_GOLD_COST) return { ok: false, error: `Gold ไม่พอ (ต้องการ ${BREED_GOLD_COST.toLocaleString()} G)` };
  if (soul < BREED_SOUL_COST) return { ok: false, error: `Soul Essence ไม่พอ (ต้องการ ${BREED_SOUL_COST} Soul)` };

  // Inherit 3 top IVs from max(parentA, parentB)
  const keys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const bestKeys = [...keys].sort((x, y) => {
    const mx = Math.max(parentA.ivs?.[x] || 0, parentB.ivs?.[x] || 0);
    const my = Math.max(parentA.ivs?.[y] || 0, parentB.ivs?.[y] || 0);
    return my - mx;
  });
  const inheritedIvs = {};
  for (let i = 0; i < 3; i++) {
    const k = bestKeys[i];
    inheritedIvs[k] = Math.max(parentA.ivs?.[k] || 15, parentB.ivs?.[k] || 15);
  }

  // Inherit Rare Ability: 50% if 1 parent has one, 70% if both have one
  const tA = getRareTrait(parentA);
  const tB = getRareTrait(parentB);
  let inheritedTraitId = null;
  if (tA && tB) {
    if (rng() < 0.70) inheritedTraitId = rng() < 0.5 ? tA.id : tB.id;
  } else if (tA || tB) {
    if (rng() < 0.50) inheritedTraitId = (tA || tB).id;
  }

  const shinyParent = Boolean(parentA.is_shiny || parentB.is_shiny);
  save.player.gold = gold - BREED_GOLD_COST;
  save.soul_essence = soul - BREED_SOUL_COST;

  const s1Name = spA.stages?.[0]?.name || `#${spA.species_id}`;
  const egg = {
    id: `egg_breed_${Date.now()}_${Math.floor(rng() * 9999)}`,
    tier: 'bred_egg',
    name: `🐣 ไข่สืบทอดสายเลือด (${s1Name})`,
    species_id: spA.species_id,
    steps_left: EGG_TIERS.bred_egg.steps,
    steps_total: EGG_TIERS.bred_egg.steps,
    inherited_ivs: inheritedIvs,
    inherited_trait_id: inheritedTraitId,
    extra_shiny_rolls: shinyParent ? 9 : 5,
  };
  eggs.push(egg);
  return { ok: true, egg, speciesName: s1Name };
}

export function hatchReadySoulEgg(save, progression, registry, shinyOdds, rng = Math.random) {
  const eggs = ensureSoulEggs(save);
  const idx = eggs.findIndex((e) => (e.steps_left || 0) <= 0);
  if (idx < 0) return null;
  const egg = eggs.splice(idx, 1)[0];
  const tier = EGG_TIERS[egg.tier] || EGG_TIERS.wild_egg;
  const extraRolls = egg.extra_shiny_rolls !== undefined ? egg.extra_shiny_rolls : (tier.extraShinyRolls || 0);
  const isShiny = rollIsShiny(rng, 1 + extraRolls, shinyOdds);

  const monster = progression.createMonsterInstance(egg.species_id, {
    stage: 1,
    level: 1,
    is_shiny: isShiny,
    rare_trait_id: egg.inherited_trait_id || undefined,
    caught_zone_id: 'zone_border_town',
  });
  if (monster?.ivs) {
    if (egg.inherited_ivs) {
      for (const [k, v] of Object.entries(egg.inherited_ivs)) {
        monster.ivs[k] = Math.max(monster.ivs[k] || 0, Number(v || 0));
      }
    } else {
      const keys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
      for (let k = keys.length - 1; k > 0; k--) {
        const j = Math.floor(rng() * (k + 1));
        const tmp = keys[k]; keys[k] = keys[j]; keys[j] = tmp;
      }
      for (let i = 0; i < tier.highIvCount; i++) {
        const sk = keys[i];
        monster.ivs[sk] = Math.max(monster.ivs[sk] || 0, tier.minIv + Math.floor(rng() * (32 - tier.minIv)));
      }
    }
    const stats = progression.calculateStats(monster);
    monster.current_hp = stats.hp;
  }
  monster.trust = Math.max(monster.trust || 0, 80);

  const dest = progression.addMonsterToRoster(save, monster);
  if (save.bestiary) {
    if (!save.bestiary.seen_species.includes(monster.species_id)) save.bestiary.seen_species.push(monster.species_id);
    if (!save.bestiary.caught_species.includes(monster.species_id)) save.bestiary.caught_species.push(monster.species_id);
  }
  const stg = registry?.getStageInfo?.(monster.species_id, 1);
  const displayName = stg?.name || `#${monster.species_id}`;
  return { egg, monster, destination: dest.destination, displayName, isShiny };
}
