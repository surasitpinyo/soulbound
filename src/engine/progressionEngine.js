/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Component C6
 * ProgressionEngine: Monster Factory, Shiny Roller (1/512), Stat Calculator (IV/EV/Nature/Trust),
 * EXP Curves, Level-Up, Move Learning, Varied Evolutions (Stage 1->5), Party/PC Box, and Shop Economy.
 */

import { getStarStatMultiplier, rollRandomRareTrait } from './soulAwakening.js';

export const SHINY_BASE_ODDS = 512; // 1 in 512 base Soul-Glint Shiny rate
export const MAX_PARTY_SIZE = 6;
export const MAX_LEVEL = 100;
export const MAX_TOTAL_EV = 510;
export const MAX_SINGLE_EV = 252;

// Balanced Economy & Leveling Constants (see docs/ECONOMY_LEVELING_PACING_REFERENCE.md)
export const STARTING_GOLD = 600;
export const SELL_PRICE_RATIO = 0.40;
export const TRAINER_FIRST_CLEAR_GOLD_MULT = 1.00;
export const TRAINER_REMATCH_GOLD_MULT = 0.60;
export const DEFEAT_GOLD_PENALTY_RATIO = 0.02; // Gentle 2% blackout penalty (never punishing)
export const EXP_BASE_DIVISOR = 5.5;      // Brisk & rewarding: ~2-4 wild battles per level (smooth RPG pacing!)
export const EXP_TRAINER_MULT = 1.60;
export const EXP_BENCH_SHARE_MULT = 0.55; // Exp-Share bench gets 55% so whole team levels up smoothly together!
export const ACT_SOFT_LEVEL_CAPS = { 1: 18, 2: 36, 3: 55, 4: 70, 5: 100 };

const EXP_COEFF = {
  Fast: 0.8,
  Medium: 1.0,
  Slow: 1.25,
  Mythic: 1.35,
};

export function expRequiredForLevel(level, expGroup = 'Medium') {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  if (lv <= 1) return 0;
  const coeff = EXP_COEFF[expGroup] || 1.0;
  return Math.floor(coeff * Math.pow(lv, 3));
}

export function rollIsShiny(rng = Math.random, shinyCharmBonus = 1, odds = SHINY_BASE_ODDS) {
  const rolls = Math.max(1, Math.floor(shinyCharmBonus));
  for (let i = 0; i < rolls; i++) {
    if (Math.floor(rng() * odds) === 0) return true;
  }
  return false;
}

export class ProgressionEngine {
  /** @param {import('./dataLoader.js').SoulboundDataRegistry} registry */
  constructor(registry, rng = Math.random) {
    this.registry = registry;
    this.rng = rng;
  }

  /**
   * Compute full 6 battle stats (HP/ATK/DEF/SPA/SPD/SPE) from species/stage, level, IVs, EVs, Nature & Trust.
   */
  calculateStats(monster) {
    const base = this.registry.getBaseStats(monster.species_id, monster.stage);
    if (!base) throw new Error(`Unknown base stats for ${monster.species_id} S${monster.stage}`);

    const lv = Math.max(1, Math.min(MAX_LEVEL, monster.level || 1));
    const ivs = monster.ivs || { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 };
    const evs = monster.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const nature = this.registry.naturesById.get(monster.nature_id) || { boost_stat: null, nerf_stat: null };

    const awakeMult = getStarStatMultiplier(monster, this.registry);
    const calcOther = (statKey) => {
      const b = base[statKey];
      const raw = Math.floor(((2 * b + (ivs[statKey] || 0) + Math.floor((evs[statKey] || 0) / 4)) * lv) / 100) + 5;
      let mult = 1.0;
      if (nature.boost_stat === statKey) mult = 1.1;
      else if (nature.nerf_stat === statKey) mult = 0.9;
      return Math.max(1, Math.floor(raw * mult * awakeMult));
    };

    const HP_BATTLE_MULT = 1.45; // Richer HP pool so PvP & NPC fights reward strategy instead of instant 1-shots
    const baseMaxHp = Math.floor(((2 * base.hp + (ivs.hp || 0) + Math.floor((evs.hp || 0) / 4)) * lv) / 100) + lv + 10;
    const maxHp = Math.max(15, Math.floor(baseMaxHp * HP_BATTLE_MULT * awakeMult));
    return {
      hp: maxHp,
      atk: calcOther('atk'),
      def: calcOther('def'),
      spa: calcOther('spa'),
      spd: calcOther('spd'),
      spe: calcOther('spe'),
    };
  }

  /**
   * Create a canonical Monster Instance matching data/save_schema.json ($defs/monster_instance).
   */
  createMonsterInstance(speciesId, options = {}) {
    const species = this.registry.monstersById.get(speciesId);
    if (!species) throw new Error(`Unknown species_id: ${speciesId}`);

    const prog = this.registry.progressionById.get(speciesId) || { exp_group: 'Medium', base_trust: 60 };
    const maxStage = (species.stages || []).length || 1;
    const stage = Math.max(1, Math.min(maxStage, options.stage || 1));
    const level = Math.max(1, Math.min(MAX_LEVEL, options.level || 5));

    // Nature
    let natureId = options.nature_id;
    if (!natureId) {
      const natureIds = Array.from(this.registry.naturesById.keys());
      natureId = natureIds.length ? natureIds[Math.floor(this.rng() * natureIds.length)] : 'balanced';
    }

    // IVs (0..31; Starters & Legendaries get guaranteed 3 perfect 31 IVs)
    const isSpecial = options.isStarter || Number(speciesId) >= 355;
    const ivs = options.ivs || {
      hp: Math.floor(this.rng() * 32),
      atk: Math.floor(this.rng() * 32),
      def: Math.floor(this.rng() * 32),
      spa: Math.floor(this.rng() * 32),
      spd: Math.floor(this.rng() * 32),
      spe: Math.floor(this.rng() * 32),
    };
    if (!options.ivs && isSpecial) {
      const keys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
      for (let i = 0; i < 3; i++) {
        const pick = keys.splice(Math.floor(this.rng() * keys.length), 1)[0];
        ivs[pick] = 31;
      }
    }

    const evs = options.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };

    // Ability slot
    let abilitySlot = options.ability_slot;
    if (!abilitySlot) {
      const r = this.rng();
      abilitySlot = r < 0.05 ? 'hidden' : (r < 0.52 ? 'primary' : 'secondary');
    }

    // Shiny roll (explicit override or 1/512 Soul-Glint roll)
    const isShiny = options.is_shiny !== undefined
      ? Boolean(options.is_shiny)
      : rollIsShiny(this.rng, options.shinyRolls || 1, options.shinyOdds);

    // Build moveset (explicit list or latest up to 4 level-up moves <= level & <= stage)
    const moves = this._buildInitialMoves(speciesId, stage, level, options.moves);

    const uid = options.uid || `mon_${speciesId}_${Date.now().toString(36)}_${Math.floor(this.rng() * 1e6).toString(36)}`;
    const inst = {
      uid,
      origin_uid: options.origin_uid || uid,
      is_traded: Boolean(options.is_traded),
      trade_count: Number(options.trade_count || 0),
      species_id: speciesId,
      stage,
      is_shiny: isShiny,
      nickname: options.nickname || null,
      level,
      exp: options.exp !== undefined ? options.exp : expRequiredForLevel(level, prog.exp_group),
      nature_id: natureId,
      ability_slot: abilitySlot,
      rare_trait_id: options.rare_trait_id || options.rareTraitId || rollRandomRareTrait(this.rng, isShiny),
      awaken_stars: Number(options.awaken_stars || options.awakenStars || (options.awakened ? 1 : 0)),
      awakened: Boolean(options.awakened || Number(options.awaken_stars || options.awakenStars || 0) > 0),
      ivs,
      evs,
      current_hp: 1,
      primary_status: null,
      trust: Math.max(0, Math.min(255, options.trust !== undefined ? options.trust : (prog.base_trust || 60))),
      held_item_id: options.held_item_id || null,
      ritual_path: options.ritual_path || null,
      caught_zone_id: options.caught_zone_id || 'zone_border_town',
      caught_with_item_id: options.caught_with_item_id || 'pact_basic_ring',
      moves,
    };

    const stats = this.calculateStats(inst);
    inst.current_hp = options.current_hp !== undefined ? Math.min(stats.hp, options.current_hp) : stats.hp;
    return inst;
  }

  _buildInitialMoves(speciesId, stage, level, explicitSkillIds = null) {
    let chosenIds = [];
    if (Array.isArray(explicitSkillIds) && explicitSkillIds.length > 0) {
      chosenIds = explicitSkillIds.slice(0, 4);
    } else {
      const combat = this.registry.combatById.get(speciesId);
      const learnset = (combat && combat.learnset) || [];
      const eligible = learnset
        .filter((l) => (l.learn_method === 'level_up' || !l.learn_method) && Number(l.learn_level) <= level && Number(l.min_stage || 1) <= stage)
        .sort((a, b) => Number(b.learn_level) - Number(a.learn_level));
      const seen = new Set();
      for (const row of eligible) {
        if (!seen.has(row.skill_id) && this.registry.skillsById.has(row.skill_id)) {
          seen.add(row.skill_id);
          chosenIds.push(row.skill_id);
          if (chosenIds.length >= 4) break;
        }
      }
      if (chosenIds.length === 0) chosenIds = ['neutral_feral_strike'];
    }

    return chosenIds.map((skillId) => {
      const sk = this.registry.skillsById.get(skillId);
      const maxPp = sk ? Number(sk.pp || 15) : 15;
      return { skill_id: skillId, pp: maxPp, max_pp: maxPp };
    });
  }

  /**
   * Balanced Pokémon Gen 5–9 Scaled Battle EXP formula:
   * - Scales with level difference ((2*foeLv + 10) / (foeLv + myLv + 10))^2.5:
   *   under-leveled allies catch up smoothly, while over-leveling in weak zones tapers sharply!
   * - Wild = 1.0x, Trainer/Boss = 1.35x, Exp-Share bench = 35%.
   * - Soft Act cap prevents trivializing story bosses by excessive early grinding.
   */
  calculateBattleExpYield(defeatedSpeciesId, defeatedLevel, {
    recipientLevel = null,
    isTrainerBattle = false,
    isExpShareBench = false,
    actId = null,
  } = {}) {
    const foeProg = this.registry.progressionById.get(defeatedSpeciesId) || { base_exp_yield: 65 };
    const baseExp = Number(foeProg.base_exp_yield || 65);
    const foeLv = Math.max(1, Number(defeatedLevel || 5));
    const myLv = Math.max(1, Number(recipientLevel || foeLv));
    const trainerMult = isTrainerBattle ? EXP_TRAINER_MULT : 1.0;
    const shareMult = isExpShareBench ? EXP_BENCH_SHARE_MULT : 1.0;

    // Level-difference scaling curve (authentic Pokémon anti-overleveling & catch-up curve)
    const lvScale = Math.pow((2 * foeLv + 10) / (foeLv + myLv + 10), 2.5);
    let raw = ((baseExp * foeLv) / EXP_BASE_DIVISOR) * trainerMult * shareMult * lvScale;

    // Gentle soft-cap if grinding far past the current Act's target level band
    if (actId && ACT_SOFT_LEVEL_CAPS[actId] && myLv > ACT_SOFT_LEVEL_CAPS[actId]) {
      const over = myLv - ACT_SOFT_LEVEL_CAPS[actId];
      raw *= Math.max(0.25, 1 - over * 0.12);
    }
    return Math.max(1, Math.floor(raw));
  }

  /** Rewarding scavenger bounty for defeating a wild monster */
  calculateWildGoldReward(defeatedLevel, defeatedStage = 1) {
    const lv = Math.max(1, Number(defeatedLevel || 1));
    const st = Math.max(1, Number(defeatedStage || 1));
    return Math.max(25, Math.floor(15 + lv * (4.5 + st * 2.0)));
  }

  /** Balanced Trainer/Boss Gold reward (100% on first clear, 60% on repeat sparring) */
  calculateTrainerGoldReward(rawRewardGold, isRematch = false) {
    const base = Math.max(0, Number(rawRewardGold || 0));
    const mult = isRematch ? TRAINER_REMATCH_GOLD_MULT : TRAINER_FIRST_CLEAR_GOLD_MULT;
    return Math.max(25, Math.floor(base * mult));
  }

  /**
   * Silently award Hidden EVs (0..252 per stat, 510 total cap) upon defeating an opponent species.
   * Supports EV-doubling or Power held items and immediately respects Pokémon EV caps.
   */
  awardHiddenEvs(monster, defeatedSpeciesId) {
    if (!monster || !defeatedSpeciesId) return null;
    if (!monster.evs) monster.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };

    const foeProg = this.registry.progressionById.get(defeatedSpeciesId);
    if (!foeProg || !foeProg.ev_yield_stat || !foeProg.ev_yield_amount) return null;

    const held = monster.held_item_id ? this.registry.itemsById.get(monster.held_item_id) : null;
    const evMult = (held && held.effect && held.effect.ev_gain_mult) ? Number(held.effect.ev_gain_mult) : 1;
    const gains = [];

    const addStatEv = (statKey, rawAmt) => {
      if (!statKey || rawAmt <= 0 || monster.evs[statKey] === undefined) return;
      const totalEv = Object.values(monster.evs).reduce((a, b) => a + b, 0);
      const roomTotal = Math.max(0, MAX_TOTAL_EV - totalEv);
      const roomStat = Math.max(0, MAX_SINGLE_EV - (monster.evs[statKey] || 0));
      const added = Math.min(Math.floor(rawAmt), roomTotal, roomStat);
      if (added > 0) {
        monster.evs[statKey] = (monster.evs[statKey] || 0) + added;
        gains.push({ stat: statKey, amount: added });
      }
    };

    addStatEv(foeProg.ev_yield_stat, Number(foeProg.ev_yield_amount) * evMult);
    if (held && held.effect && held.effect.bonus_ev_stat && held.effect.bonus_ev_amount) {
      addStatEv(held.effect.bonus_ev_stat, Number(held.effect.bonus_ev_amount));
    }

    return gains.length > 0 ? gains : null;
  }

  /**
   * Modify Hidden EVs via Vitamins (+10) or Reset Berries (-10) and recalculate HP safely.
   */
  applyEvItem(monster, statKey, delta) {
    if (!monster || !monster.evs || monster.evs[statKey] === undefined) return { changed: 0, stats: null };
    const oldStats = this.calculateStats(monster);
    const cur = monster.evs[statKey] || 0;
    const totalEv = Object.values(monster.evs).reduce((a, b) => a + b, 0);

    let next = cur + Math.floor(delta);
    if (delta > 0) {
      const maxAllowed = Math.min(MAX_SINGLE_EV, cur + Math.max(0, MAX_TOTAL_EV - totalEv));
      next = Math.min(maxAllowed, next);
    } else {
      next = Math.max(0, next);
    }
    const changed = next - cur;
    monster.evs[statKey] = next;
    const newStats = this.calculateStats(monster);
    if (statKey === 'hp' && monster.current_hp > 0) {
      monster.current_hp = Math.max(1, Math.min(newStats.hp, monster.current_hp + (newStats.hp - oldStats.hp)));
    }
    return { changed, ev: next, totalEv: totalEv + changed, stats: newStats };
  }

  /**
   * Compute current level EXP progress for UI bars (Battle HUD, Victory Summary, Party Menu, Overworld Strip).
   */
  getExpProgress(monster) {
    if (!monster) return { level: 1, expTotal: 0, expInLevel: 0, expForLevel: 100, pct: 0, isMax: false };
    const prog = this.registry.progressionById.get(monster.species_id) || { exp_group: 'Medium' };
    const lv = Math.max(1, Math.min(MAX_LEVEL, Number(monster.level || 1)));
    if (lv >= MAX_LEVEL) {
      return { level: MAX_LEVEL, expTotal: monster.exp || 0, expInLevel: 1, expForLevel: 1, pct: 100, isMax: true };
    }
    const curFloor = expRequiredForLevel(lv, prog.exp_group);
    const nextFloor = expRequiredForLevel(lv + 1, prog.exp_group);
    const span = Math.max(1, nextFloor - curFloor);
    const curExp = Math.max(curFloor, Number(monster.exp ?? curFloor));
    const inLv = Math.max(0, Math.min(span, curExp - curFloor));
    const pct = Math.max(0, Math.min(100, (inLv / span) * 100));
    return { level: lv, expTotal: curExp, expInLevel: Math.floor(inLv), expForLevel: Math.floor(span), pct, isMax: false };
  }

  /**
   * Inspect Hidden EV progress (kept hidden from normal HUD; shown in EV Judge / Training screen).
   */
  getHiddenEvSummary(monster) {
    const evs = (monster && monster.evs) || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const total = Object.values(evs).reduce((a, b) => a + Number(b || 0), 0);
    const remaining = Math.max(0, MAX_TOTAL_EV - total);
    const maxedStats = Object.entries(evs).filter(([, v]) => v >= MAX_SINGLE_EV).map(([k]) => k);
    let rating_th = 'ยังไม่ผ่านการฝึกเฉพาะทาง';
    if (total >= MAX_TOTAL_EV) rating_th = 'ฝึกฝนเต็มพิกัด (Max 510 EV)';
    else if (total >= 350) rating_th = 'ฝึกฝนขั้นสูง';
    else if (total >= 120) rating_th = 'กำลังพัฒนาศักยภาพ';
    return {
      evs: { ...evs },
      total,
      remaining,
      max_total: MAX_TOTAL_EV,
      max_single: MAX_SINGLE_EV,
      maxed_stats: maxedStats,
      rating_th,
    };
  }

  /**
   * Award EXP + Hidden EVs after defeating an opponent; handles multi-level-ups, new moves, and evolution readiness.
   */
  awardExp(monster, expGain, defeatedSpeciesId = null, timeOfDay = 'Day', options = {}) {
    const prog = this.registry.progressionById.get(monster.species_id) || { exp_group: 'Medium' };
    const result = {
      expGained: Math.max(0, Math.floor(expGain)),
      leveledUp: false,
      oldLevel: monster.level,
      newLevel: monster.level,
      learnedMoves: [],
      pendingMovePrompts: [],
      pendingEvolution: null,
      evAwarded: null,
    };

    const oldStats = this.calculateStats(monster);

    // Hidden EV Gain from defeated species (applies even at Lv.100, just like Pokémon Gen 5+!)
    if (defeatedSpeciesId && !options.skipEvs) {
      const evGains = this.awardHiddenEvs(monster, defeatedSpeciesId);
      if (evGains) {
        result.evAwarded = evGains.length === 1 ? evGains[0] : evGains;
      }
    }

    if (monster.level < MAX_LEVEL) {
      monster.exp += result.expGained;

      while (monster.level < MAX_LEVEL) {
        const nextReq = expRequiredForLevel(monster.level + 1, prog.exp_group);
        if (monster.exp < nextReq) break;
        monster.level += 1;
        result.leveledUp = true;

        // Trust rises meaningfully on level up (+6)
        monster.trust = Math.min(255, (monster.trust || 0) + 6);

        // Check learnset for exact new level
        const combat = this.registry.combatById.get(monster.species_id);
        const learnset = (combat && combat.learnset) || [];
        for (const row of learnset) {
          if (Number(row.learn_level) === monster.level && Number(row.min_stage || 1) <= monster.stage) {
            const alreadyHas = monster.moves.some((m) => m.skill_id === row.skill_id);
            if (alreadyHas) continue;
            const sk = this.registry.skillsById.get(row.skill_id);
            if (!sk) continue;
            if (monster.moves.length < 4) {
              monster.moves.push({ skill_id: sk.skill_id, pp: sk.pp, max_pp: sk.pp });
              result.learnedMoves.push(sk.skill_id);
            } else {
              result.pendingMovePrompts.push(sk.skill_id);
            }
          }
        }
      }
    }

    result.newLevel = monster.level;
    const newStats = this.calculateStats(monster);
    if (result.leveledUp || result.evAwarded) {
      const hpDelta = Math.max(0, newStats.hp - oldStats.hp);
      if (monster.current_hp > 0 && hpDelta > 0) {
        monster.current_hp = Math.min(newStats.hp, monster.current_hp + hpDelta);
      }
    }
    if (result.leveledUp) {
      result.pendingEvolution = this.checkEvolutionReady(monster, { trigger: 'level_up', timeOfDay });
    }
    return result;
  }

  /**
   * Check whether a monster satisfies an evolution rule from data/evolutions.json
   * Supports varied level-ups, item triggers, trust thresholds, time-of-day, Stage 4 Ritual Split, and Stage 5 Mythic Ascension.
   */
  checkEvolutionReady(monster, context = {}) {
    const rules = this.registry.evolutionsBySpecies.get(monster.species_id) || [];
    const candidates = rules.filter((r) => Number(r.from_stage) === Number(monster.stage));
    if (candidates.length === 0) return null;

    const trigger = context.trigger || 'level_up';
    const itemId = context.itemId || null;
    const timeOfDay = context.timeOfDay || 'Day';
    const storyFlags = context.storyFlags || {};

    for (const rule of candidates) {
      if (monster.level < Number(rule.min_level || 1)) continue;
      // Midnight stays a separate world-clock phase, but also counts as night for evolution.
      if (rule.time_of_day && rule.time_of_day !== 'Any' && rule.time_of_day !== timeOfDay
          && !(rule.time_of_day === 'Night' && timeOfDay === 'Midnight')) continue;

      if (['level_up', 'level_trust', 'level_day', 'level_night'].includes(rule.trigger_type) && trigger === 'level_up') {
        return rule;
      }
      if (rule.trigger_type === 'item' && itemId && (itemId === rule.required_item_id || itemId === rule.alt_item_id)) {
        return rule;
      }
      if (rule.trigger_type === 'ritual_split') {
        if (!storyFlags.stage4_ritual_unlocked && !context.ignoreStoryLock) continue;
        if (itemId && (itemId === rule.required_item_id || itemId === rule.alt_item_id)) {
          return {
            ...rule,
            chosen_ritual_path: itemId === rule.alt_item_id ? 'Dark' : 'Light',
          };
        }
      }
      if (rule.trigger_type === 'mythic_ascension') {
        if (!storyFlags.stage5_mythic_unlocked && !context.ignoreStoryLock) continue;
        if (itemId && itemId === rule.required_item_id) {
          return rule;
        }
      }
    }
    return null;
  }

  /**
   * Execute evolution: increments stage, updates HP proportionally, records ritual_path, unlocks new stage moves.
   */
  evolveMonster(monster, evolutionRule) {
    if (!evolutionRule) return null;
    const oldStats = this.calculateStats(monster);
    const oldStage = monster.stage;

    monster.stage = Number(evolutionRule.to_stage);
    if (evolutionRule.chosen_ritual_path) {
      monster.ritual_path = evolutionRule.chosen_ritual_path;
    }

    const newStats = this.calculateStats(monster);
    if (monster.current_hp > 0) {
      monster.current_hp = Math.min(newStats.hp, monster.current_hp + Math.max(0, newStats.hp - oldStats.hp));
    }

    // Unlock any stage-exclusive skills (e.g. Stage 5 Mythic Domain skills)
    const combat = this.registry.combatById.get(monster.species_id);
    const unlockedMoves = [];
    const pendingMovePrompts = [];
    for (const row of ((combat && combat.learnset) || [])) {
      if (Number(row.min_stage) === monster.stage && Number(row.learn_level) <= monster.level) {
        if (!monster.moves.some((m) => m.skill_id === row.skill_id)) {
          const sk = this.registry.skillsById.get(row.skill_id);
          if (sk) {
            if (monster.moves.length < 4) {
              monster.moves.push({ skill_id: sk.skill_id, pp: sk.pp, max_pp: sk.pp });
              unlockedMoves.push(sk.skill_id);
            } else {
              pendingMovePrompts.push(sk.skill_id);
            }
          }
        }
      }
    }

    return {
      species_id: monster.species_id,
      from_stage: oldStage,
      to_stage: monster.stage,
      from_name: evolutionRule.from_name,
      to_name: evolutionRule.to_name,
      ritual_path: monster.ritual_path,
      statDelta: {
        hp: newStats.hp - oldStats.hp,
        atk: newStats.atk - oldStats.atk,
        def: newStats.def - oldStats.def,
        spa: newStats.spa - oldStats.spa,
        spd: newStats.spd - oldStats.spd,
        spe: newStats.spe - oldStats.spe,
      },
      unlockedMoves,
      pendingMovePrompts,
    };
  }

  /**
   * Return all skills a monster is currently eligible to learn/relearn at its level & stage.
   */
  getLearnableSkills(monster) {
    if (!monster) return [];
    const combat = this.registry.combatById.get(monster.species_id);
    const learnset = (combat && combat.learnset) || [];
    const seen = new Set();
    const list = [];
    for (const row of learnset) {
      if (Number(row.learn_level || 1) > Number(monster.level || 1)) continue;
      if (Number(row.min_stage || 1) > Number(monster.stage || 1)) continue;
      if (seen.has(row.skill_id)) continue;
      const sk = this.registry.skillsById.get(row.skill_id);
      if (!sk) continue;
      seen.add(row.skill_id);
      list.push({
        skill_id: sk.skill_id,
        learn_level: Number(row.learn_level || 1),
        min_stage: Number(row.min_stage || 1),
        skill: sk,
      });
    }
    return list.sort((a, b) => b.learn_level - a.learn_level);
  }

  /**
   * Replace an existing move slot (0..3) or append if < 4 moves with a newly learned/relearned skill.
   */
  replaceMonsterMove(monster, slotIndex, newSkillId) {
    if (!monster || !newSkillId) return { ok: false, reason: 'invalid_args' };
    const sk = this.registry.skillsById.get(newSkillId);
    if (!sk) return { ok: false, reason: 'unknown_skill' };
    if (!Array.isArray(monster.moves)) monster.moves = [];
    if (monster.moves.some((m) => m.skill_id === sk.skill_id)) {
      return { ok: false, reason: 'already_known' };
    }
    const newEntry = { skill_id: sk.skill_id, pp: sk.pp, max_pp: sk.pp };
    if (monster.moves.length < 4 && (slotIndex === null || slotIndex === undefined || slotIndex < 0)) {
      monster.moves.push(newEntry);
      return { ok: true, oldSkill: null, newSkill: sk, slotIndex: monster.moves.length - 1 };
    }
    const idx = Math.max(0, Math.min(monster.moves.length - 1, Number(slotIndex || 0)));
    const oldMove = monster.moves[idx];
    const oldSk = oldMove ? this.registry.skillsById.get(oldMove.skill_id) : null;
    monster.moves[idx] = newEntry;
    return { ok: true, oldSkill: oldSk, newSkill: sk, slotIndex: idx };
  }

  /**
   * Add a newly obtained/captured monster to Party (up to 6) or Aunt Maren's PC Box, and update Bestiary.
   */
  addMonsterToRoster(saveState, monster) {
    if (!saveState.bestiary.seen_species.includes(monster.species_id)) {
      saveState.bestiary.seen_species.push(monster.species_id);
    }
    if (!saveState.bestiary.caught_species.includes(monster.species_id)) {
      saveState.bestiary.caught_species.push(monster.species_id);
    }
    if (monster.is_shiny && !saveState.bestiary.shiny_species.includes(monster.species_id)) {
      saveState.bestiary.shiny_species.push(monster.species_id);
    }

    if (saveState.party.length < MAX_PARTY_SIZE) {
      saveState.party.push(monster);
      return { destination: 'party', slot: saveState.party.length - 1 };
    }
    saveState.storage_box.push(monster);
    return { destination: 'storage_box', slot: saveState.storage_box.length - 1 };
  }

  /** Heal entire party (Aunt Maren's Sanctuary / Liliana / Fountain / Campfire) — restores HP, Status & all Skill PP! */
  healParty(saveState) {
    for (const mon of saveState.party) {
      const stats = this.calculateStats(mon);
      mon.current_hp = stats.hp;
      mon.primary_status = null;
      for (const mv of mon.moves) mv.pp = mv.max_pp;
    }
  }

  /**
   * Apply any medicine item (HP heal, full draught, revive, status cure, or PP restore like med_aether_flask)
   * to a monster instance (and optional active BattleEngine combatant).
   */
  useMedicineOnMonster(saveState, itemId, monster, battleCombatant = null) {
    const it = this.registry.itemsById.get(itemId);
    if (!it || !monster) return { ok: false, message: 'ไม่พบไอเทมหรือเป้าหมาย' };
    const eff = it.effect || {};
    const stats = this.calculateStats(monster);
    const maxHp = battleCombatant ? battleCombatant.maxHp : stats.hp;
    let curHp = battleCombatant ? battleCombatant.hp : monster.current_hp;
    let changed = false;
    const notes = [];

    // 1. Revive fainted monster
    if (eff.revive_hp_fraction) {
      if (curHp > 0) return { ok: false, message: 'อสูรตัวนี้ยังไม่ได้หมดสติ' };
      curHp = Math.max(1, Math.floor(maxHp * Number(eff.revive_hp_fraction)));
      changed = true;
      notes.push(`ฟื้นคืนสติ (${curHp}/${maxHp} HP)`);
    }

    // 2. Restore HP (heal_full / heal_flat / heal_hp)
    if (eff.heal_full || eff.heal_flat || eff.heal_hp) {
      if (curHp <= 0) return { ok: false, message: 'อสูรหมดสติอยู่ ต้องใช้ยาคืนชีพก่อน' };
      if (curHp < maxHp) {
        const amt = eff.heal_full ? (maxHp - curHp) : Number(eff.heal_flat || eff.heal_hp || 0);
        const before = curHp;
        curHp = Math.min(maxHp, curHp + amt);
        if (curHp > before) { changed = true; notes.push(`+${curHp - before} HP`); }
      }
    }

    // 3. Cure Status
    const curStatus = battleCombatant ? battleCombatant.primaryStatus : monster.primary_status;
    if (eff.cure_all_status && curStatus) {
      monster.primary_status = null;
      if (battleCombatant) battleCombatant.primaryStatus = null;
      changed = true;
      notes.push('ล้างสถานะผิดปกติทั้งหมด');
    } else if (eff.cure_status && curStatus === eff.cure_status) {
      monster.primary_status = null;
      if (battleCombatant) battleCombatant.primaryStatus = null;
      changed = true;
      notes.push(`หายจากสถานะ ${eff.cure_status}`);
    }

    // 4. Restore Skill PP (med_aether_flask restore_all_pp or restore_pp)
    if (eff.restore_all_pp || eff.restore_pp) {
      const ppAmt = Number(eff.restore_all_pp || eff.restore_pp || 10);
      let restoredAny = false;
      for (const mv of (monster.moves || [])) {
        if (mv.pp < mv.max_pp) {
          mv.pp = Math.min(mv.max_pp, mv.pp + ppAmt);
          restoredAny = true;
        }
      }
      if (battleCombatant && Array.isArray(battleCombatant.moves)) {
        for (const bmv of battleCombatant.moves) {
          const imv = (monster.moves || []).find((m) => m.skill_id === bmv.skill_id);
          if (imv) bmv.pp = imv.pp;
          else if (bmv.pp < bmv.max_pp) { bmv.pp = Math.min(bmv.max_pp, bmv.pp + ppAmt); restoredAny = true; }
        }
      }
      if (restoredAny) { changed = true; notes.push(`ฟื้นฟู PP ทุกท่า +${ppAmt}`); }
    }

    if (!changed) return { ok: false, message: 'ไม่มีผล (ค่าพลังหรือ PP เต็มอยู่แล้ว)' };
    if (!this.consumeItem(saveState, itemId, 1)) return { ok: false, message: 'ไอเทมไม่เพียงพอ' };

    monster.current_hp = curHp;
    if (battleCombatant) battleCombatant.hp = curHp;
    // Caring for your monster with medicine increases Trust (+4)
    if ((monster.trust || 0) < 255) {
      monster.trust = Math.min(255, (monster.trust || 0) + 4);
      notes.push('💛 Trust +4');
    }
    return { ok: true, message: `${it.name_th || it.name}: ${notes.join(' · ')}` };
  }

  /**
   * Smart 1-Click Quick-Heal for the entire Party using healing/revive potions already in the bag.
   * Always picks the smallest sufficient potion first so high-tier potions are never wasted on small scratches!
   */
  quickHealParty(saveState) {
    const party = (saveState && saveState.party) || [];
    if (party.length === 0) return { ok: false, message: 'ยังไม่มีอสูรในทีม' };

    const needsAny = party.some((m) => {
      const st = this.calculateStats(m);
      return Number(m.current_hp || 0) < st.hp;
    });
    if (!needsAny) return { ok: false, alreadyFull: true, message: 'พลังชีวิตของอสูรทั้งทีมเต็ม 100% อยู่แล้ว!' };

    const usedCounts = new Map();
    const recordUse = (itemId) => usedCounts.set(itemId, (usedCounts.get(itemId) || 0) + 1);
    let totalHpRestored = 0;
    let revivedCount = 0;
    const healedSet = new Set();

    const getAvailableBagByFilter = (pred) => (saveState.inventory || [])
      .filter((slot) => slot.qty > 0)
      .map((slot) => ({ ...slot, def: this.registry.itemsById.get(slot.item_id) }))
      .filter((x) => x.def && x.def.category === 'medicine' && pred(x.def));

    for (const mon of party) {
      const stats = this.calculateStats(mon);
      const maxHp = stats.hp;

      // Step A: Revive fainted ally if player has revive medicine
      if (Number(mon.current_hp || 0) <= 0) {
        const revives = getAvailableBagByFilter((d) => d.effect && d.effect.revive_hp_fraction)
          .sort((a, b) => Number(a.def.effect.revive_hp_fraction) - Number(b.def.effect.revive_hp_fraction));
        if (revives.length > 0) {
          const before = Number(mon.current_hp || 0);
          const res = this.useMedicineOnMonster(saveState, revives[0].item_id, mon, null);
          if (res.ok) {
            recordUse(revives[0].item_id);
            revivedCount += 1;
            healedSet.add(mon.uid);
            totalHpRestored += Math.max(0, Number(mon.current_hp || 0) - before);
          }
        }
      }

      // Step B: Heal remaining missing HP with best-fit potion loop (safety cap 12 uses per mon)
      let guard = 0;
      while (Number(mon.current_hp || 0) > 0 && Number(mon.current_hp || 0) < maxHp && guard < 12) {
        guard += 1;
        const missing = maxHp - Number(mon.current_hp || 0);
        const potions = getAvailableBagByFilter((d) => d.effect && (d.effect.heal_flat || d.effect.heal_hp || d.effect.heal_full) && !d.effect.revive_hp_fraction)
          .map((x) => {
            const eff = x.def.effect || {};
            const amt = eff.heal_full ? maxHp : Number(eff.heal_flat || eff.heal_hp || 0);
            const isFull = Boolean(eff.heal_full);
            return { ...x, amt, isFull };
          })
          .filter((x) => x.amt > 0)
          .sort((a, b) => (a.isFull - b.isFull) || (a.amt - b.amt));

        if (potions.length === 0) break;

        // Pick smallest potion that fully covers missing HP; otherwise pick largest flat potion (save Full Restore for big missing HP >= 45%)
        let chosen = potions.find((p) => !p.isFull && p.amt >= missing);
        if (!chosen) {
          const flatOnly = potions.filter((p) => !p.isFull);
          if (flatOnly.length > 0) {
            chosen = flatOnly[flatOnly.length - 1];
          } else if (missing >= Math.max(40, Math.floor(maxHp * 0.35))) {
            chosen = potions[0];
          } else {
            // Only Full-Heal potions left & scratch is tiny — still use if it's the only option and missing >= 15
            if (missing >= 15) chosen = potions[0];
            else break;
          }
        }
        const before = Number(mon.current_hp || 0);
        const res = this.useMedicineOnMonster(saveState, chosen.item_id, mon, null);
        if (!res.ok) break;
        recordUse(chosen.item_id);
        healedSet.add(mon.uid);
        totalHpRestored += Math.max(0, Number(mon.current_hp || 0) - before);
      }
    }

    if (usedCounts.size === 0) {
      return { ok: false, outOfPotions: true, message: 'ไม่มียาฟื้นฟูพลังชีวิต (หรือยาคืนชีพ) เพียงพอในกระเป๋า!' };
    }
    const usedSummary = Array.from(usedCounts.entries()).map(([iid, qty]) => {
      const def = this.registry.itemsById.get(iid);
      return `${def ? (def.name_th || def.name) : iid} ×${qty}`;
    }).join(', ');
    const revTxt = revivedCount > 0 ? ` · คืนชีพ ${revivedCount} ตัว` : '';
    return {
      ok: true,
      healedCount: healedSet.size,
      revivedCount,
      totalHpRestored,
      message: `❤️‍🩹 ฮีลทีม ${healedSet.size} ตัว (+${totalHpRestored} HP${revTxt}) · ใช้: ${usedSummary}`,
    };
  }

  /**
   * Use an overworld field item such as Repel Ward Incense (sets saveState.world.repel_steps).
   */
  useFieldItem(saveState, itemId) {
    const it = this.registry.itemsById.get(itemId);
    if (!it || it.category !== 'field') return { ok: false, message: 'ไม่สามารถใช้ไอเทมนี้ได้' };
    const eff = it.effect || {};
    if (eff.repel_steps) {
      if (!saveState.world) saveState.world = {};
      if (Number(saveState.world.repel_steps || 0) > 0) {
        return { ok: false, message: `ธูปไล่อสูรยังทำงานอยู่ (เหลืออีก ${saveState.world.repel_steps} ก้าว)` };
      }
      if (!this.consumeItem(saveState, itemId, 1)) return { ok: false, message: 'ไอเทมไม่เพียงพอ' };
      const steps = Number(eff.repel_steps);
      saveState.world.repel_steps = steps;
      saveState.world.last_repel_item_id = itemId;
      return { ok: true, steps, message: `🛡️ จุด ${it.name_th || it.name} แล้ว! กันอสูรอ่อนแอเป็นเวลา ${steps} ก้าว` };
    }
    return { ok: false, message: 'ไอเทมนี้ไม่มีผลในแผนที่' };
  }

  /** Inventory & Shop helpers */
  addItem(saveState, itemId, qty = 1) {
    if (!itemId || qty <= 0) return;
    const existing = saveState.inventory.find((i) => i.item_id === itemId);
    if (existing) existing.qty += qty;
    else saveState.inventory.push({ item_id: itemId, qty });
  }

  consumeItem(saveState, itemId, qty = 1) {
    const idx = saveState.inventory.findIndex((i) => i.item_id === itemId);
    if (idx < 0 || saveState.inventory[idx].qty < qty) return false;
    saveState.inventory[idx].qty -= qty;
    if (saveState.inventory[idx].qty <= 0) saveState.inventory.splice(idx, 1);
    return true;
  }

  buyItem(saveState, itemId, qty = 1) {
    const item = this.registry.itemsById.get(itemId);
    if (!item || item.price_gold <= 0) return { ok: false, reason: 'not_for_sale' };
    const cost = item.price_gold * qty;
    if (saveState.player.gold < cost) return { ok: false, reason: 'insufficient_gold', cost };
    saveState.player.gold -= cost;
    this.addItem(saveState, itemId, qty);
    return { ok: true, cost, goldLeft: saveState.player.gold };
  }

  sellItem(saveState, itemId, qty = 1) {
    const item = this.registry.itemsById.get(itemId);
    if (!item || item.price_gold <= 0) return { ok: false, reason: 'unsellable' };
    if (!this.consumeItem(saveState, itemId, qty)) return { ok: false, reason: 'insufficient_qty' };
    const earned = Math.max(1, Math.floor(item.price_gold * SELL_PRICE_RATIO)) * qty;
    saveState.player.gold += earned;
    return { ok: true, earned, goldTotal: saveState.player.gold };
  }

  /** Gentle blackout penalty (lose only 2% Gold, capped at 30 * highest party level — never punishing!) */
  applyDefeatPenalty(saveState) {
    const maxLv = (saveState.party || []).reduce((mx, m) => Math.max(mx, Number(m.level || 1)), 1);
    const curGold = Number(saveState.player.gold || 0);
    const rawLoss = Math.floor(curGold * DEFEAT_GOLD_PENALTY_RATIO);
    const loss = curGold <= 100 ? 0 : Math.min(rawLoss, maxLv * 30);
    saveState.player.gold = Math.max(0, curGold - loss);
    this.healParty(saveState);
    return { goldLost: loss, goldLeft: saveState.player.gold };
  }

  equipHeldItem(saveState, monster, itemId) {
    if (monster.held_item_id) {
      this.addItem(saveState, monster.held_item_id, 1);
      monster.held_item_id = null;
    }
    if (!itemId) return true;
    if (!this.consumeItem(saveState, itemId, 1)) return false;
    monster.held_item_id = itemId;
    return true;
  }

  // ==================== PACT GRIMOIRE (POKÉMON PC BOX) ====================

  /** Move a monster from active Party into the Pact Grimoire (PC Box). Always keeps at least 1 healthy monster in Party. */
  depositToBox(saveState, partyIndex) {
    if (!Array.isArray(saveState.party) || partyIndex < 0 || partyIndex >= saveState.party.length) {
      return { ok: false, reason: 'invalid_slot' };
    }
    if (saveState.party.length <= 1) return { ok: false, reason: 'last_party_member' };
    const othersAlive = saveState.party.some((m, i) => i !== partyIndex && m.current_hp > 0);
    if (!othersAlive) return { ok: false, reason: 'last_healthy_member' };

    const [mon] = saveState.party.splice(partyIndex, 1);
    saveState.storage_box.push(mon);
    return { ok: true, monster: mon, boxIndex: saveState.storage_box.length - 1 };
  }

  /** Withdraw a monster from the Pact Grimoire (PC Box) into the active Party (max 6). */
  withdrawFromBox(saveState, boxIndex) {
    if (!Array.isArray(saveState.storage_box) || boxIndex < 0 || boxIndex >= saveState.storage_box.length) {
      return { ok: false, reason: 'invalid_slot' };
    }
    if (saveState.party.length >= MAX_PARTY_SIZE) return { ok: false, reason: 'party_full' };

    const [mon] = saveState.storage_box.splice(boxIndex, 1);
    saveState.party.push(mon);
    return { ok: true, monster: mon, partyIndex: saveState.party.length - 1 };
  }

  /** Direct 1-click swap between an active Party slot and a Pact Grimoire (PC Box) slot. */
  swapPartyAndBox(saveState, partyIndex, boxIndex) {
    if (partyIndex < 0 || partyIndex >= saveState.party.length) return { ok: false, reason: 'invalid_party_slot' };
    if (boxIndex < 0 || boxIndex >= saveState.storage_box.length) return { ok: false, reason: 'invalid_box_slot' };
    const incoming = saveState.storage_box[boxIndex];
    const outgoing = saveState.party[partyIndex];
    const willHaveAlive = incoming.current_hp > 0 || saveState.party.some((m, i) => i !== partyIndex && m.current_hp > 0);
    if (!willHaveAlive) return { ok: false, reason: 'no_healthy_party_member' };

    saveState.party[partyIndex] = incoming;
    saveState.storage_box[boxIndex] = outgoing;
    return { ok: true, partyMonster: incoming, boxMonster: outgoing };
  }

  /** Reorder monsters inside the 6-slot active Party (e.g. set new Lead monster at slot 0). */
  swapPartyOrder(saveState, idxA, idxB) {
    if (idxA < 0 || idxB < 0 || idxA >= saveState.party.length || idxB >= saveState.party.length) return false;
    const tmp = saveState.party[idxA];
    saveState.party[idxA] = saveState.party[idxB];
    saveState.party[idxB] = tmp;
    return true;
  }

  /** Release a monster stored in the Pact Grimoire back to the wild. */
  releaseFromBox(saveState, boxIndex) {
    if (boxIndex < 0 || boxIndex >= saveState.storage_box.length) return { ok: false };
    const [removed] = saveState.storage_box.splice(boxIndex, 1);
    return { ok: true, released: removed };
  }

  setNickname(monster, nickname) {
    if (!monster) return;
    const clean = String(nickname || '').trim().slice(0, 20);
    monster.nickname = clean.length > 0 ? clean : null;
  }

  // ==================== SOUL-DEX (POKÉDEX 365) ====================

  /** Build complete Pokédex dossier for any species (#001..#365) based on player's seen/caught/shiny progress. */
  getBestiaryEntry(saveState, speciesId) {
    const sp = this.registry.monstersById.get(speciesId);
    if (!sp) return null;
    const best = (saveState && saveState.bestiary) || { seen_species: [], caught_species: [], shiny_species: [] };
    const caught = best.caught_species.includes(speciesId);
    const seen = caught || best.seen_species.includes(speciesId);
    const shiny = best.shiny_species.includes(speciesId);

    const combat = this.registry.combatById.get(speciesId);
    const prog = this.registry.progressionById.get(speciesId) || {};
    const evolutions = this.registry.evolutionsBySpecies.get(speciesId) || [];

    // Locate wild habitats across all zones (with exact normalized encounter % — no odds boost)
    const allWild = (this.registry.raw && this.registry.raw.wildEncounters) || [];
    const poolWeightByKey = new Map();
    for (const enc of allWild) {
      const k = `${enc.zone_id}:${enc.encounter_method}`;
      const w = Number(enc.encounter_weight || enc.weight || 1);
      poolWeightByKey.set(k, (poolWeightByKey.get(k) || 0) + (w > 0 ? w : 1));
    }
    const habitats = [];
    const seenZones = new Set();
    for (const enc of allWild) {
      const key = `${enc.zone_id}:${enc.encounter_method}`;
      if (enc.species_id === speciesId && !seenZones.has(key)) {
        seenZones.add(key);
        const z = this.registry.zonesById.get(enc.zone_id);
        const w = Number(enc.encounter_weight || enc.weight || 1);
        const totalW = poolWeightByKey.get(key) || 1;
        const ratePct = Math.round(((w > 0 ? w : 1) / totalW) * 1000) / 10;
        habitats.push({
          zone_id: enc.zone_id,
          zone_name_th: z ? z.name_th : enc.zone_id,
          method: enc.encounter_method,
          min_level: enc.min_level,
          max_level: enc.max_level,
          rate_pct: ratePct,
        });
      }
    }
    habitats.sort((a, b) => (b.rate_pct || 0) - (a.rate_pct || 0));

    const ownedCount = [...(saveState.party || []), ...(saveState.storage_box || [])]
      .filter((m) => m.species_id === speciesId).length;

    return {
      species_id: speciesId,
      status: caught ? 'caught' : (seen ? 'seen' : 'unseen'),
      seen,
      caught,
      shiny,
      ownedCount,
      tribe: sp.tribe,
      elements: sp.elements,
      base_animal: sp.base_animal,
      max_stage: sp.max_stage,
      stages: (sp.stages || []).map((st) => ({
        ...st,
        sprite_path: `assets/sprites/monsters/${speciesId}_s${st.stage}_front.png`,
        base_stats: this.registry.getBaseStats(speciesId, st.stage),
      })),
      abilities: combat ? combat.abilities : null,
      ev_yield: prog.ev_yield_stat ? { stat: prog.ev_yield_stat, amount: prog.ev_yield_amount } : null,
      exp_group: prog.exp_group || 'Medium',
      base_catch_rate: prog.base_catch_rate || 75,
      evolutions,
      habitats,
    };
  }
}
