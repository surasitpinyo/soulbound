/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Component C6
 * BattleEngine: Complete Pokémon-inspired 1v1 Single & 2v2 Double Battle State Machine.
 * Implements 10x10 Type Chart, STAB 1.5x, 11 Statuses, 45 Abilities, 132 Skills,
 * Tribe Bane Charms/Wards/Skills, Competitive Held Items, Weather/Domains,
 * 2v2 Spread (0.75x) / Protect / Redirect / Tailwind / Trick Room, Capture & Tactical AI.
 */

import { RARITY_RANK, ensureMonsterTraits, getAwakenStars } from './soulAwakening.js';
import { computeTeamTribeSynergy } from './tribeSynergy.js';

const STAGE_MULTS = {
  '-6': 2 / 8, '-5': 2 / 7, '-4': 2 / 6, '-3': 2 / 5, '-2': 2 / 4, '-1': 2 / 3,
  '0': 1.0,
  '1': 3 / 2, '2': 4 / 2, '3': 5 / 2, '4': 6 / 2, '5': 7 / 2, '6': 8 / 2,
};
const LEGENDARY_ENEMY_STAT_MULTS = { atk: 0.72, spa: 0.72, def: 0.83, spd: 0.83, spe: 0.86 };

function clampStage(val) {
  return Math.max(-6, Math.min(6, val));
}

function getStageMult(stage) {
  return STAGE_MULTS[String(clampStage(stage))] || 1.0;
}

export class BattleEngine {
  /**
   * @param {import('./dataLoader.js').SoulboundDataRegistry} registry
   * @param {import('./progressionEngine.js').ProgressionEngine} progression
   */
  constructor(registry, progression, rng = Math.random) {
    this.registry = registry;
    this.progression = progression;
    this.rng = rng;
  }

  /**
   * Start a 1v1 or 2v2 battle (Wild Encounter or NPC Trainer/Boss).
   */
  createBattle({
    format = '1v1',
    isWild = true,
    playerParty = [],
    enemyParty = [],
    battleMeta = {},
    zoneId = null,
    encounterMethod = null,
    timeOfDay = 'Day',
    arena = null,
    weather = undefined,
    isNightOrRift = false,
  }) {
    const slotsPerSide = format === '2v2' ? 2 : 1;
    const isPvp = Boolean(battleMeta && battleMeta.isPvp);
    const pTeam = playerParty.map((mon, idx) => this._wrapCombatant(mon, 'player', idx, isPvp));
    const eTeam = enemyParty.map((mon, idx) => this._wrapCombatant(mon, 'enemy', idx, isPvp));

    const resolvedZoneId = zoneId || battleMeta.zone_id || (battleMeta.npcDef && battleMeta.npcDef.zone_id) || 'zone_mistwood_outskirts';
    const resolvedMethod = encounterMethod || battleMeta.encounter_method || null;
    const resolvedTod = timeOfDay || battleMeta.time_of_day || 'Day';
    const resolvedArena = arena || (this.registry && this.registry.resolveBattleArena
      ? this.registry.resolveBattleArena(resolvedZoneId, { encounterMethod: resolvedMethod, timeOfDay: resolvedTod })
      : null);
    const resolvedWeather = weather !== undefined
      ? weather
      : (resolvedArena && resolvedArena.default_weather && resolvedArena.default_weather !== 'Clear'
          ? resolvedArena.default_weather
          : null);

    const state = {
      id: `bat_${Date.now().toString(36)}`,
      format,
      slotsPerSide,
      isWild,
      battleMeta,
      zoneId: resolvedZoneId,
      encounterMethod: resolvedMethod,
      timeOfDay: resolvedTod,
      arena: resolvedArena,
      isNightOrRift,
      expShare: battleMeta.expShare !== false,
      enemyParticipants: {}, // enemyTeamIndex -> Set<playerTeamIndex> that faced this foe
      turn: 0,
      finished: false,
      winner: null, // 'player' | 'enemy' | 'captured' | 'escaped'
      field: {
        weather: resolvedWeather || null,
        weatherTurns: resolvedWeather ? 5 : 0,
        trickRoomTurns: battleMeta.towerRules?.trick_room_turns || 0,
        domain: null,
        domainTurns: 0,
        sides: {
          player: { tailwindTurns: 0, screenTurns: 0, physScreenTurns: 0, hazards: new Set(battleMeta.towerRules?.player_hazards) },
          enemy:  { tailwindTurns: battleMeta.towerRules?.enemy_tailwind_turns || 0, screenTurns: 0, physScreenTurns: 0, hazards: new Set() },
        },
      },
      teams: { player: pTeam, enemy: eTeam },
      tribeSynergy: {
        player: computeTeamTribeSynergy(pTeam),
        enemy: computeTeamTribeSynergy(eTeam),
      },
      active: { player: [], enemy: [] },
      events: [],
    };

    // Send initial active fighters
    for (const side of ['player', 'enemy']) {
      for (let s = 0; s < slotsPerSide; s++) {
        const nextIdx = state.teams[side].findIndex(
          (c, idx) => c.hp > 0 && !state.active[side].includes(idx)
        );
        if (nextIdx >= 0) {
          state.active[side].push(nextIdx);
          this._onSwitchIn(state, side, nextIdx, state.active[side].length - 1);
        }
      }
    }

    return state;
  }

  /** Build an NPC enemy team directly from data/npc_teams.json */
  buildNpcTeam(battleId) {
    const def = this.registry.npcTeamsById.get(battleId);
    if (!def) throw new Error(`Unknown NPC battle_id: ${battleId}`);
    const party = def.team.map((slot) => this.progression.createMonsterInstance(slot.species_id, {
      stage: slot.stage,
      level: slot.level,
      held_item_id: slot.held_item_id || null,
      ability_slot: slot.ability_slot || 'primary',
      moves: slot.moves,
      is_shiny: false,
    }));
    const arena = this.registry.resolveBattleArena
      ? this.registry.resolveBattleArena(def.zone_id, { encounterMethod: def.battle_type })
      : null;
    return { def, party, zone_id: def.zone_id, arena };
  }

  _wrapCombatant(instance, side, teamIndex, isPvp = false) {
    const species = this.registry.monstersById.get(instance.species_id);
    const stageInfo = this.registry.getStageInfo(instance.species_id, instance.stage);
    const combat = this.registry.combatById.get(instance.species_id);
    const stats = this.progression.calculateStats(instance);
    if (side === 'enemy' && !isPvp && species?.rarity === 'Legendary') {
      for (const [stat, multiplier] of Object.entries(LEGENDARY_ENEMY_STAT_MULTS)) {
        stats[stat] = Math.max(1, Math.floor(stats[stat] * multiplier));
      }
    }
    const abilityId = combat && combat.abilities
      ? (combat.abilities[instance.ability_slot] || combat.abilities.primary)
      : null;
    const rareTrait = ensureMonsterTraits(instance);
    const awakenStars = getAwakenStars(instance);

    return {
      side,
      teamIndex,
      instance,
      uid: instance.uid,
      species_id: instance.species_id,
      stage: instance.stage,
      maxStage: (species && species.stages ? species.stages.length : 1),
      name: instance.nickname || (stageInfo ? stageInfo.name : instance.species_id),
      tribe: species ? species.tribe : 'Beast',
      rarity: (species && species.rarity) || 'Common',
      elements: species ? [...species.elements] : ['Fire'],
      is_shiny: Boolean(instance.is_shiny),
      awakenStars,
      level: instance.level,
      abilityId,
      ability: this.registry.abilitiesById.get(abilityId) || null,
      rareTraitId: rareTrait ? rareTrait.id : null,
      rareTrait,
      traitUsed: {},
      heldItemId: instance.held_item_id || null,
      heldItemConsumed: false,
      lockedMoveId: null,
      maxHp: stats.hp,
      hp: Math.min(stats.hp, instance.current_hp !== undefined ? instance.current_hp : stats.hp),
      stats,
      stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      primaryStatus: instance.primary_status || null,
      toxicStacks: instance.primary_status === 'Toxic' ? 1 : 0,
      volatiles: {}, // { Soaked: 3, Root: 3, Stagger: true, Bleed: 3, Blind: 3, Protect: true, Redirect: true }
      protectStreak: 0,
      turnsOnField: 0,
      moves: instance.moves.map((m) => ({ ...m })),
    };
  }

  _onSwitchIn(state, side, teamIdx, slot = null) {
    const mon = state.teams[side][teamIdx];
    mon.turnsOnField = 0;
    mon.lockedMoveId = null;
    mon.protectStreak = 0;
    mon.volatiles = {};

    const resolvedSlot = slot !== null ? slot : state.active[side].indexOf(teamIdx);
    state.events.push({
      type: 'send_out',
      side,
      slot: resolvedSlot >= 0 ? resolvedSlot : 0,
      teamIndex: teamIdx,
      targetUid: mon.uid,
      name: mon.name,
      species_id: mon.species_id,
      stage: mon.stage,
      is_shiny: mon.is_shiny,
    });

    // Shiny Soul-Glint Sparkle Intro Event!
    if (mon.is_shiny) {
      const sp = this.registry.spritesBySpecies.get(mon.species_id);
      state.events.push({
        type: 'shiny_intro',
        side,
        teamIndex: teamIdx,
        name: mon.name,
        shiny_theme: sp ? sp.shiny_theme : 'Alabaster-Gold',
        sparkle_color: sp ? sp.shiny_sparkle_color : '#fde047',
        sfx: 'sfx_shiny_sparkle',
      });
    }

    // Entry Hazards check (unless holding Riftwalker Cloak)
    const held = this._getActiveHeldItem(mon);
    const immuneHazards = held && held.effect && held.effect.immune_entry_hazards;
    const hazards = state.field.sides[side].hazards;
    if (!immuneHazards && hazards.size > 0) {
      if (hazards.has('obsidian_spikes')) {
        const dmg = Math.max(1, Math.floor(mon.maxHp * 0.125));
        this._applyDirectDamage(state, mon, dmg, 'entry_hazard_obsidian_spikes');
      }
      if (hazards.has('venom_caltrops') && mon.hp > 0) {
        this._tryApplyStatus(state, mon, 'Toxic', 100);
      }
    }

    // Record active player participation against active enemies (for authentic Pokémon EXP + Hidden EV awards!)
    this._recordActiveParticipants(state);
  }

  _recordActiveParticipants(state) {
    if (!state.enemyParticipants) state.enemyParticipants = {};
    for (const eIdx of state.active.enemy) {
      if (!state.enemyParticipants[eIdx]) state.enemyParticipants[eIdx] = new Set();
      for (const pIdx of state.active.player) {
        const pMon = state.teams.player[pIdx];
        if (pMon && pMon.hp > 0) state.enemyParticipants[eIdx].add(pIdx);
      }
    }
  }

  _getActiveHeldItem(mon) {
    if (!mon.heldItemId || mon.heldItemConsumed) return null;
    return this.registry.itemsById.get(mon.heldItemId) || null;
  }

  /**
   * Compute full battle damage + breakdown flags (STAB, Effectiveness, Tribe Bane, Crit, Spread, Weather).
   * Previews use median variance without rolling crits or consuming items.
   */
  calculateDamage(state, attacker, defender, skill, isSpreadHit = false, { resolveHit = false } = {}) {
    if (!skill || skill.category === 'Status' || !skill.power) {
      return { damage: 0, effectiveness: 1, stab: false, crit: false, tribeBane: false, tribeWard: false };
    }

    let power = Number(skill.power);
    const flags = skill.battle_flags || {};
    if (flags.double_power_if_status && defender.primaryStatus === flags.double_power_if_status) {
      power *= 2;
    }

    // Critical Hit Stage
    let critStage = flags.high_crit ? 1 : 0;
    const atkItem = this._getActiveHeldItem(attacker);
    const defItem = this._getActiveHeldItem(defender);
    if (atkItem && atkItem.effect && atkItem.effect.crit_stage_bonus) critStage += atkItem.effect.crit_stage_bonus;
    if (attacker.rareTrait?.effect?.crit_stage) critStage += attacker.rareTrait.effect.crit_stage;
    if (attacker.ability && attacker.ability.battle_effect && attacker.ability.battle_effect.crit_stage_bonus) {
      if (defender.volatiles.Bleed || defender.hp < defender.maxHp * 0.5) critStage += 1;
    }
    const critChances = [1 / 24, 1 / 8, 1 / 2, 1];
    const atkTribeMods = state.tribeSynergy?.[attacker.side]?.mods;
    const defTribeMods = state.tribeSynergy?.[defender.side]?.mods;
    if (atkTribeMods?.crit_stage) critStage += atkTribeMods.crit_stage;
    const crestCrit = attacker.side === 'player' ? state.battleMeta?.crestBonuses?.crit || 0 : 0;
    const crit = resolveHit && this.rng() < Math.min(1, critChances[Math.min(3, critStage)] + crestCrit);

    // Attack & Defense effective stats
    const isPhys = skill.category === 'Physical';
    let atkStage = isPhys ? attacker.stages.atk : attacker.stages.spa;
    let defStage = isPhys ? defender.stages.def : defender.stages.spd;
    if (crit) {
      if (atkStage < 0) atkStage = 0;
      if (defStage > 0) defStage = 0;
    }
    if (flags.ignore_target_def_stages || attacker.rareTrait?.effect?.ignore_def_buffs || (attacker.ability && attacker.ability.battle_effect && attacker.ability.battle_effect.ignore_target_def_buffs)) {
      if (defStage > 0) defStage = 0;
    }

    let atkStat = (isPhys ? attacker.stats.atk : attacker.stats.spa) * getStageMult(atkStage);
    let defStat = (isPhys ? defender.stats.def : defender.stats.spd) * getStageMult(defStage);

    // Held Item Stat Multipliers
    if (atkItem && atkItem.effect) {
      if (isPhys && atkItem.effect.atk_mult) atkStat *= atkItem.effect.atk_mult;
      if (!isPhys && atkItem.effect.spa_mult) atkStat *= atkItem.effect.spa_mult;
    }
    if (defItem && defItem.effect) {
      if (!isPhys && defItem.effect.spd_mult) defStat *= defItem.effect.spd_mult;
      if (defender.stage < defender.maxStage) {
        if (isPhys && defItem.effect.def_mult_if_can_evolve) defStat *= defItem.effect.def_mult_if_can_evolve;
        if (!isPhys && defItem.effect.spd_mult_if_can_evolve) defStat *= defItem.effect.spd_mult_if_can_evolve;
      }
    }

    // Weather defensive boosts
    if (state.field.weather === 'Ashstorm' && !isPhys && defender.elements.includes('Earth')) defStat *= 1.5;
    if (state.field.weather === 'Blizzard' && isPhys && defender.elements.includes('Ice')) defStat *= 1.5;

    // Base Pokémon Damage Formula
    let dmg = Math.floor((((2 * attacker.level) / 5 + 2) * power * (atkStat / Math.max(1, defStat))) / 50) + 2;

    // Modifiers
    let mult = 1.0;

    // 1. 2v2 Spread Modifier (0.75x when hitting multiple targets)
    if (isSpreadHit) mult *= 0.75;

    // 2. Weather offensive modifiers
    if (state.field.weather === 'Scorch') {
      if (skill.element_id === 'Fire') mult *= 1.5;
      else if (skill.element_id === 'Water') mult *= 0.5;
    } else if (state.field.weather === 'Deluge') {
      if (skill.element_id === 'Water') mult *= 1.5;
      else if (skill.element_id === 'Fire') mult *= 0.5;
    } else if (state.field.weather === 'Thunderstorm' && skill.element_id === 'Lightning') {
      mult *= 1.15;
    }

    // 3. Critical Hit
    if (crit) {
      let critMult = 1.5;
      if (defender.ability && defender.ability.battle_effect && defender.ability.battle_effect.crit_damage_taken_mult) {
        critMult = 1 + (critMult - 1) * defender.ability.battle_effect.crit_damage_taken_mult;
      }
      mult *= critMult;
    }

    // 4. Random variance (0.85..1.00)
    mult *= (resolveHit ? 0.85 + this.rng() * 0.15 : 0.925);

    // 5. STAB (1.5x)
    const stab = attacker.elements.includes(skill.element_id);
    if (stab) mult *= 1.5;

    // 6. 10x10 Elemental Type Effectiveness
    let effectiveness = this.registry.getTypeMultiplier(skill.element_id, defender.elements);
    mult *= effectiveness;

    // 7. Primary & Volatile Status Modifiers (Burn, Frostbite, Soaked, Bleed vs Beast!)
    if (isPhys && attacker.primaryStatus === 'Burn') mult *= 0.5;
    if (!isPhys && attacker.primaryStatus === 'Frostbite') mult *= 0.5;
    if (defender.volatiles.Soaked && skill.element_id === 'Lightning') mult *= 1.5;
    if (attacker.volatiles.Soaked && skill.element_id === 'Fire') mult *= 0.5;
    if (defender.volatiles.Bleed && attacker.tribe === 'Beast') mult *= 1.2;

    // 8. 2v2 Same-Tribe Synergy (+10% when both active allies share Tribe)
    const activeAllies = state.active[attacker.side]
      .map((i) => state.teams[attacker.side][i])
      .filter((c) => c && c.hp > 0);
    if (activeAllies.length >= 2 && activeAllies.every((c) => c.tribe === attacker.tribe)) {
      mult *= 1.1;
    }

    // 9. TRIBE BANE & TRIBE WARD SYSTEM (Signature SOULBOUND Layer!)
    let tribeBane = false;
    let tribeWard = false;
    if (skill.tribe_bane && skill.tribe_bane === defender.tribe) {
      mult *= 1.5;
      tribeBane = true;
    }
    if (atkItem && atkItem.effect) {
      if (atkItem.effect.damage_mult_vs_tribe && atkItem.target_tribe === defender.tribe) {
        mult *= atkItem.effect.damage_mult_vs_tribe;
        tribeBane = true;
      }
      if (atkItem.effect.damage_mult_vs_tribes && atkItem.effect.damage_mult_vs_tribes.includes(defender.tribe)) {
        mult *= (atkItem.effect.mult || 1.2);
        tribeBane = true;
      }
      if (atkItem.effect.damage_mult_vs_other_tribes && attacker.tribe !== defender.tribe) {
        mult *= atkItem.effect.damage_mult_vs_other_tribes;
      }
      if (atkItem.effect.damage_mult_vs_stage5_or_legendary && (defender.stage >= 5 || Number(defender.species_id) >= 355)) {
        mult *= atkItem.effect.damage_mult_vs_stage5_or_legendary;
        tribeBane = true;
      }
      if (atkItem.effect.damage_mult) mult *= atkItem.effect.damage_mult;
      if (atkItem.effect.element_power_mult && atkItem.target_element === skill.element_id) {
        mult *= atkItem.effect.element_power_mult;
      }
    }
    if (defItem && defItem.effect) {
      if (defItem.effect.damage_taken_mult_from_tribe && defItem.target_tribe === attacker.tribe) {
        mult *= defItem.effect.damage_taken_mult_from_tribe;
        tribeWard = true;
      }
      if (defItem.effect.halve_super_effective_element && effectiveness > 1 && defItem.target_element === skill.element_id) {
        mult *= 0.5;
        if (resolveHit) defender.heldItemConsumed = true;
      }
    }

    // 10. Abilities (Blood Frenzy, Ancient Scales)
    if (attacker.ability && attacker.ability.battle_effect && attacker.ability.battle_effect.damage_mult_vs_bleed_or_low_hp) {
      if (defender.volatiles.Bleed || defender.hp < defender.maxHp * 0.5) {
        mult *= attacker.ability.battle_effect.damage_mult_vs_bleed_or_low_hp;
      }
    }
    if (defender.ability && defender.ability.battle_effect && defender.ability.battle_effect.full_hp_damage_taken_mult) {
      if (defender.hp === defender.maxHp) {
        mult *= defender.ability.battle_effect.full_hp_damage_taken_mult;
      }
    }

    // 10b. Rare Personal Abilities (Slot 2 Trait — 32 Traits)
    const atkRt = attacker.rareTrait && attacker.rareTrait.effect;
    const defRt = defender.rareTrait && defender.rareTrait.effect;
    if (atkRt) {
      if (atkRt.low_target_hp_mult && defender.hp < defender.maxHp * (atkRt.low_target_hp_thresh || 0.4)) mult *= atkRt.low_target_hp_mult;
      if (atkRt.giant_slayer_mult && defender.maxHp > attacker.maxHp) mult *= atkRt.giant_slayer_mult;
      if (atkRt.underdog_mult && (RARITY_RANK[defender.rarity] || 1) > (RARITY_RANK[attacker.rarity] || 1)) mult *= atkRt.underdog_mult;
      if (atkRt.crit_mult && crit) mult *= atkRt.crit_mult;
      if (atkRt.first_turn_dmg_mult && (attacker.turnsOnField || 0) === 0) mult *= atkRt.first_turn_dmg_mult;
      if (atkRt.stab_bonus_mult && stab) mult *= atkRt.stab_bonus_mult;
      if (atkRt.vs_status_mult && (defender.primaryStatus || Object.keys(defender.volatiles || {}).length > 0)) mult *= atkRt.vs_status_mult;
      if (atkRt.priority_dmg_mult && Number(skill.priority || 0) > 0) mult *= atkRt.priority_dmg_mult;
      if (atkRt.low_self_hp_mult && attacker.hp < attacker.maxHp * (atkRt.low_self_hp_thresh || 0.35)) mult *= atkRt.low_self_hp_mult;
      if (atkRt.spread_dmg_mult && isSpreadHit) mult *= atkRt.spread_dmg_mult;
      if (atkRt.high_rarity_mult && (RARITY_RANK[defender.rarity] || 1) >= 3) mult *= atkRt.high_rarity_mult;
      if (atkRt.all_dmg_mult) mult *= atkRt.all_dmg_mult;
      if (atkRt.turn_ramp_per_turn && (attacker.turnsOnField || 0) > 0) {
        mult *= 1 + Math.min(atkRt.turn_ramp_cap || 0.20, (attacker.turnsOnField || 0) * atkRt.turn_ramp_per_turn);
      }
      if (atkRt.single_target_mult && !isSpreadHit) mult *= atkRt.single_target_mult;
      if (atkRt.elem_bonus && skill.element_id === atkRt.elem_bonus) mult *= (atkRt.elem_mult || 1.12);
      if (atkRt.tribe_bonus && defender.tribe === atkRt.tribe_bonus) mult *= (atkRt.tribe_mult || 1.14);
      if (atkRt.faster_dmg_mult && this._getEffectiveSpeed(state, attacker) > this._getEffectiveSpeed(state, defender)) mult *= atkRt.faster_dmg_mult;
      if (atkRt.slower_dmg_mult && this._getEffectiveSpeed(state, attacker) < this._getEffectiveSpeed(state, defender)) mult *= atkRt.slower_dmg_mult;
    }
    if (defRt) {
      if (defRt.first_hit_taken_mult && !defender.traitUsed?.firstHit) {
        mult *= defRt.first_hit_taken_mult;
        if (resolveHit) defender.traitUsed.firstHit = true;
      }
      if (defRt.phys_taken_mult && isPhys) mult *= defRt.phys_taken_mult;
      if (defRt.spec_taken_mult && !isPhys) mult *= defRt.spec_taken_mult;
      if (defRt.crit_taken_mult && crit) mult *= defRt.crit_taken_mult;
      if (defRt.se_taken_mult && effectiveness > 1) mult *= defRt.se_taken_mult;
      if (defRt.all_taken_mult) mult *= defRt.all_taken_mult;
      if (defRt.low_hp_taken_mult && defender.hp < defender.maxHp * 0.40) mult *= defRt.low_hp_taken_mult;
      if (defRt.full_hp_taken_mult && defender.hp === defender.maxHp) mult *= defRt.full_hp_taken_mult;
      if (defRt.spread_taken_mult && isSpreadHit) mult *= defRt.spread_taken_mult;
    }

    // 10c. Party Tribe Synergy Modifiers (2/4 thresholds across all 9 tribes)
    if (atkTribeMods) {
      if (isPhys && atkTribeMods.phys_dmg_mult !== 1) mult *= atkTribeMods.phys_dmg_mult;
      if (!isPhys && atkTribeMods.spec_dmg_mult !== 1) mult *= atkTribeMods.spec_dmg_mult;
      if (atkTribeMods.all_dmg_mult !== 1) mult *= atkTribeMods.all_dmg_mult;
      if (crit && atkTribeMods.crit_mult !== 1) mult *= atkTribeMods.crit_mult;
    }
    if (defTribeMods) {
      if (defTribeMods.dmg_taken_mult !== 1) mult *= defTribeMods.dmg_taken_mult;
      if (effectiveness > 1 && defTribeMods.se_taken_mult !== 1) mult *= defTribeMods.se_taken_mult;
    }

    // 11. Defensive Screen (Aurora Veil / Reflect Wall)
    if (state.field.sides[defender.side].screenTurns > 0 && !crit) {
      mult *= 0.67;
    } else if (isPhys && state.field.sides[defender.side].physScreenTurns > 0 && !crit) {
      mult *= 0.67;
    }

    let finalDamage = Math.max(1, Math.floor(dmg * mult));
    const leaveOneHp = Boolean(flags.leave_one_hp || flags.cap_half_current_hp);
    if (flags.cap_half_current_hp) {
      finalDamage = Math.min(finalDamage, Math.floor((defender.hp || 0) * 0.5));
    }
    if (flags.leave_one_hp) {
      finalDamage = Math.min(finalDamage, Math.max(0, (defender.hp || 0) - 1));
    }
    if (defRt && defRt.sturdy_once && !defender.traitUsed?.sturdy && defender.hp === defender.maxHp && finalDamage >= defender.hp) {
      finalDamage = Math.max(1, defender.hp - 1);
      if (resolveHit) defender.traitUsed.sturdy = true;
    }
    return { damage: finalDamage, effectiveness, stab, crit, tribeBane, tribeWard, leaveOneHp };
  }

  getSideReplacementOptions(state, side = 'player') {
    if (state.finished) return null;
    const active = state.active[side];
    const team = state.teams[side];
    if (!active || !team) return null;
    const slot = active.findIndex((index) => team[index] && team[index].hp <= 0);
    if (slot < 0) return null;
    const benchIndices = team.filter((mon) => mon.hp > 0 && !active.includes(mon.teamIndex)).map((mon) => mon.teamIndex);
    return benchIndices.length ? { slot, benchIndices } : null;
  }

  getPlayerReplacementOptions(state) {
    return this.getSideReplacementOptions(state, 'player');
  }

  replaceFaintedOnSide(state, side, teamIndex) {
    const replacement = this.getSideReplacementOptions(state, side);
    if (!replacement?.benchIndices.includes(teamIndex)) return [];
    const firstEvent = state.events.length;
    state.active[side][replacement.slot] = teamIndex;
    this._onSwitchIn(state, side, teamIndex, replacement.slot);
    this._checkVictoryOrAutoReplace(state);
    return state.events.slice(firstEvent);
  }

  replaceFaintedPlayer(state, teamIndex) {
    return this.replaceFaintedOnSide(state, 'player', teamIndex);
  }

  /**
   * Resolve one full combat turn from player actions + AI enemy actions.
   * Each action: { side, actorSlot, type: 'move'|'switch'|'item'|'capture'|'run', skillId?, targetSide?, targetSlot?, switchToIndex?, itemId? }
   */
  resolveTurn(state, playerActions = [], enemyActions = null) {
    if (state.finished) return state.events;
    if (this.getSideReplacementOptions(state, 'player')) return [];
    if (state.battleMeta?.isLivePvp && this.getSideReplacementOptions(state, 'enemy')) return [];
    state.turn += 1;
    const turnEventsStart = state.events.length;

    const aiActions = enemyActions || this.chooseAiActions(state, 'enemy');
    // Stamp actorUid on every action at turn start so a mid-turn faint replacement never fires a dead ally's move!
    const allActions = [...playerActions, ...aiActions].map((rawAct) => {
      const idx = state.active[rawAct.side][rawAct.actorSlot || 0];
      const actor = state.teams[rawAct.side][idx];
      return { ...rawAct, actorUid: rawAct.actorUid || (actor ? actor.uid : null) };
    });

    // Clear per-turn transient volatiles (Protect, Redirect, Stagger)
    for (const side of ['player', 'enemy']) {
      for (const idx of state.active[side]) {
        const mon = state.teams[side][idx];
        delete mon.volatiles.Protect;
        delete mon.volatiles.Redirect;
        delete mon.volatiles.Stagger;
      }
    }

    // Sort action queue by Pokémon Turn-Based Order: Priority Bracket -> Effective Speed (reversed in Trick Room) -> 50/50 Speed Tie
    const ordered = allActions
      .map((act) => ({ act, order: this._computeActionOrder(state, act) }))
      .sort((a, b) => {
        if (b.order.priority !== a.order.priority) return b.order.priority - a.order.priority;
        if (state.field.trickRoomTurns > 0 && a.order.isMove && b.order.isMove) {
          if (a.order.speed !== b.order.speed) return a.order.speed - b.order.speed;
        } else {
          if (b.order.speed !== a.order.speed) return b.order.speed - a.order.speed;
        }
        return this.rng() - 0.5;
      });

    state.events.push({
      type: 'turn_order',
      turn: state.turn,
      trickRoom: state.field.trickRoomTurns > 0,
      queue: ordered.map(({ act, order }) => {
        const idx = state.active[act.side][act.actorSlot || 0];
        const m = state.teams[act.side][idx];
        return { side: act.side, name: m ? m.name : '?', type: act.type, priority: order.priority, speed: order.speed };
      }),
    });

    for (const { act } of ordered) {
      if (state.finished) break;
      this._executeAction(state, act);
      this._checkVictoryOrAutoReplace(state);
    }

    if (!state.finished) {
      this._resolveEndOfTurn(state);
      this._checkVictoryOrAutoReplace(state);
    }

    return state.events.slice(turnEventsStart);
  }

  _computeActionOrder(state, act) {
    const teamIdx = state.active[act.side][act.actorSlot || 0];
    const actor = state.teams[act.side][teamIdx];
    const speed = actor ? this._getEffectiveSpeed(state, actor) : 0;

    if (act.type === 'run') return { priority: 10, speed, isMove: false };
    if (act.type === 'switch') return { priority: 8, speed, isMove: false };
    if (act.type === 'capture' || act.type === 'item') return { priority: 7, speed, isMove: false };

    const skill = this.registry.skillsById.get(act.skillId);
    let prio = skill ? Number(skill.priority || 0) : 0;
    if (actor && skill && actor.ability && actor.ability.battle_effect && actor.ability.battle_effect.full_hp_wind_priority) {
      if (skill.element_id === 'Wind' && actor.hp === actor.maxHp) prio += actor.ability.battle_effect.full_hp_wind_priority;
    }
    return { priority: prio, speed, isMove: true };
  }

  _getEffectiveSpeed(state, mon) {
    let spe = mon.stats.spe * getStageMult(mon.stages.spe);
    if (mon.primaryStatus === 'Shock') spe *= 0.5;
    if (state.field.sides[mon.side].tailwindTurns > 0) spe *= 2.0;
    const held = this._getActiveHeldItem(mon);
    if (held && held.effect && held.effect.spe_mult) spe *= held.effect.spe_mult;
    if (mon.ability && mon.ability.battle_effect) {
      const be = mon.ability.battle_effect;
      if (mon.turnsOnField === 0 && be.first_turn_spe_mult) spe *= be.first_turn_spe_mult;
      if (be.weather_spe_mult && be.weather && state.field.weather === be.weather) spe *= be.weather_spe_mult;
    }
    const rt = mon.rareTrait && mon.rareTrait.effect;
    if (rt) {
      if (rt.spe_mult) spe *= rt.spe_mult;
      if (rt.first_turn_spe_mult && (mon.turnsOnField || 0) === 0) spe *= rt.first_turn_spe_mult;
      if (rt.low_hp_spe_mult && mon.hp < mon.maxHp * 0.5) spe *= rt.low_hp_spe_mult;
      if (rt.weather_spe_mult && state.field.weather) spe *= rt.weather_spe_mult;
    }
    // Avian Tribe Synergy: +15% team Speed on Turn 1 when an Avian ally is active on that side
    if (state.turn <= 1) {
      const hasAvian = state.active[mon.side].some((i) => {
        const ally = state.teams[mon.side][i];
        return ally && ally.hp > 0 && ally.tribe === 'Avian';
      });
      if (hasAvian) spe *= 1.15;
    }
    // Party Tribe Synergy Speed modifier (Avian 2/4)
    const tribeSpeMult = state.tribeSynergy?.[mon.side]?.mods?.spe_mult;
    if (tribeSpeMult && tribeSpeMult !== 1) spe *= tribeSpeMult;
    return Math.max(1, Math.floor(spe));
  }

  calculateRunChance(state) {
    if (!state || !state.isWild) return 0;
    const pIdx = state.active.player.find((i) => state.teams.player[i]?.hp > 0);
    const eIdx = state.active.enemy.find((i) => state.teams.enemy[i]?.hp > 0);
    const pMon = pIdx !== undefined ? state.teams.player[pIdx] : null;
    const eMon = eIdx !== undefined ? state.teams.enemy[eIdx] : null;
    if (!pMon || !eMon) return 1;
    if (pMon.volatiles?.Root) return 0;
    const mySpe = Math.max(1, this._getEffectiveSpeed(state, pMon));
    const foeSpe = Math.max(1, this._getEffectiveSpeed(state, eMon));
    if (mySpe >= foeSpe) return 1;
    const attempts = Number(state.runAttempts || 0);
    const raw = 0.40 + (mySpe / foeSpe) * 0.45 + attempts * 0.20;
    return Math.max(0.35, Math.min(1, raw));
  }

  _executeAction(state, act) {
    if (act.type === 'run') {
      if (!state.isWild) {
        state.events.push({ type: 'run_blocked', reason: 'trainer_battle' });
        return;
      }
      const pIdx = state.active.player.find((i) => state.teams.player[i]?.hp > 0);
      const pMon = pIdx !== undefined ? state.teams.player[pIdx] : null;
      if (pMon?.volatiles?.Root) {
        state.events.push({ type: 'run_blocked', reason: 'Root' });
        return;
      }
      const chance = this.calculateRunChance(state);
      if (chance >= 1 || this.rng() < chance) {
        state.finished = true;
        state.winner = 'escaped';
        state.events.push({ type: 'battle_end', winner: 'escaped' });
      } else {
        state.runAttempts = Number(state.runAttempts || 0) + 1;
        state.events.push({ type: 'run_failed', chance: Math.round(chance * 100) });
      }
      return;
    }

    if (act.type === 'switch') {
      const slot = act.actorSlot || 0;
      const curIdx = state.active[act.side][slot];
      const curMon = state.teams[act.side][curIdx];
      if (!curMon || curMon.hp <= 0 || (act.actorUid && curMon.uid !== act.actorUid)) return;
      if (curMon.volatiles.Root) {
        state.events.push({ type: 'switch_blocked', side: act.side, name: curMon.name, reason: 'Root' });
        return;
      }
      if (
        act.switchToIndex !== undefined &&
        !state.active[act.side].includes(act.switchToIndex) &&
        state.teams[act.side][act.switchToIndex] &&
        state.teams[act.side][act.switchToIndex].hp > 0
      ) {
        state.active[act.side][slot] = act.switchToIndex;
        this._onSwitchIn(state, act.side, act.switchToIndex, slot);
      }
      return;
    }

    if (act.type === 'capture') {
      const foeIdx = state.active.enemy[act.targetSlot || 0];
      const target = state.teams.enemy[foeIdx];
      if (!state.isWild || !target || target.hp <= 0) return;
      const res = this.attemptCapture(state, target, act.itemId || 'pact_basic_ring');
      state.events.push({ type: 'capture_attempt', ...res, targetName: target.name, is_shiny: target.is_shiny });
      if (res.caught) {
        state.finished = true;
        state.winner = 'captured';
        state.capturedMonster = target.instance;
        state.events.push({ type: 'battle_end', winner: 'captured', species_id: target.species_id, is_shiny: target.is_shiny });
      }
      return;
    }

    if (act.type === 'move') {
      const slot = act.actorSlot || 0;
      const actorIdx = state.active[act.side][slot];
      const actor = state.teams[act.side][actorIdx];
      if (!actor || actor.hp <= 0) return;
      if (act.actorUid && actor.uid !== act.actorUid) return;

      // Flinch / Shock skip checks
      if (actor.volatiles.Stagger) {
        state.events.push({ type: 'turn_skipped', side: actor.side, name: actor.name, reason: 'Stagger' });
        return;
      }
      if (actor.primaryStatus === 'Shock' && this.rng() < 0.25) {
        state.events.push({ type: 'turn_skipped', side: actor.side, name: actor.name, reason: 'Shock' });
        return;
      }

      const skill = this.registry.skillsById.get(act.skillId);
      if (!skill) return;

      // Deduct PP and persist directly back to monster instance so PP stays spent between battles!
      const moveSlot = actor.moves.find((m) => m.skill_id === skill.skill_id);
      if (moveSlot && moveSlot.pp > 0) {
        moveSlot.pp -= 1;
        const instSlot = actor.instance && Array.isArray(actor.instance.moves)
          ? actor.instance.moves.find((m) => m.skill_id === skill.skill_id)
          : null;
        if (instSlot) instSlot.pp = moveSlot.pp;
      }

      // Choice lock check
      const held = this._getActiveHeldItem(actor);
      if (held && held.effect && held.effect.lock_first_move && !actor.lockedMoveId) {
        actor.lockedMoveId = skill.skill_id;
      }

      // Resolve actual target slot for accurate 2v2 VFX targeting
      const foeSideForVfx = actor.side === 'player' ? 'enemy' : 'player';
      const previewTargets = (skill.target_type === 'self' || skill.target_type === 'ally_side' || skill.target_type === 'field')
        ? [actor]
        : this._resolveTargets(state, actor, skill, act);
      const firstTarget = previewTargets[0] || null;
      const resolvedTargetSlot = firstTarget
        ? Math.max(0, state.active[firstTarget.side].indexOf(firstTarget.teamIndex))
        : (act.targetSlot || 0);

      state.events.push({
        type: 'move_use',
        side: actor.side,
        actorSlot: slot,
        actorUid: actor.uid,
        actorName: actor.name,
        targetSide: firstTarget ? firstTarget.side : foeSideForVfx,
        targetSlot: resolvedTargetSlot,
        targetUid: firstTarget ? firstTarget.uid : null,
        targetSlots: previewTargets.map((t) => Math.max(0, state.active[t.side].indexOf(t.teamIndex))),
        skill_id: skill.skill_id,
        skill_name: skill.name,
        skill_name_th: skill.name_th,
        element_id: skill.element_id,
        category: skill.category,
        power: Number(skill.power || 0),
        target_type: skill.target_type || 'single_enemy',
      });

      const flags = skill.battle_flags || {};

      // Protect / Guard / Wide Guard moves
      if (flags.protect || flags.wide_guard) {
        const successChance = Math.pow(0.5, actor.protectStreak);
        if (this.rng() < successChance) {
          actor.volatiles.Protect = true;
          actor.protectStreak += 1;
          state.events.push({ type: 'protect_up', side: actor.side, name: actor.name });
        } else {
          actor.protectStreak = 0;
          state.events.push({ type: 'move_failed', side: actor.side, name: actor.name });
        }
        return;
      } else {
        actor.protectStreak = 0;
      }

      // Redirect (Follow Me / Lure Pollen)
      if (flags.redirect_all_foes) {
        actor.volatiles.Redirect = true;
        state.events.push({ type: 'redirect_up', side: actor.side, name: actor.name });
        return;
      }

      // Reset all stat stages (Nullifying Mist / Haze)
      if (flags.reset_all_stat_stages) {
        for (const s of ['player', 'enemy']) {
          for (const idx of state.active[s]) {
            const m = state.teams[s][idx];
            if (m) m.stages = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
          }
        }
        state.events.push({ type: 'field_cleared', reason: 'haze' });
        return;
      }

      // Physical Reflect Wall
      if (flags.physical_damage_taken_mult) {
        state.field.sides[actor.side].physScreenTurns = flags.duration || 5;
        state.events.push({ type: 'screen_set', side: actor.side, turns: flags.duration || 5 });
        return;
      }

      // Field / Side Effects (Weather, Tailwind, Trick Room, Screens, Entry Hazards, Self Heal)
      if (flags.set_weather) {
        state.field.weather = flags.set_weather;
        state.field.weatherTurns = flags.duration || 5;
        state.events.push({ type: 'weather_set', weather: flags.set_weather, turns: state.field.weatherTurns });
        return;
      }
      if (flags.ally_side_spe_mult) {
        state.field.sides[actor.side].tailwindTurns = flags.duration || 4;
        state.events.push({ type: 'tailwind_set', side: actor.side, turns: flags.duration || 4 });
        return;
      }
      if (flags.trick_room) {
        state.field.trickRoomTurns = state.field.trickRoomTurns > 0 ? 0 : (flags.duration || 5);
        state.events.push({ type: 'trick_room_toggle', turns: state.field.trickRoomTurns });
        return;
      }
      if (flags.ally_damage_taken_mult) {
        if (!flags.requires_weather || state.field.weather === flags.requires_weather) {
          state.field.sides[actor.side].screenTurns = flags.duration || 5;
          state.events.push({ type: 'screen_set', side: actor.side, turns: flags.duration || 5 });
        } else {
          state.events.push({ type: 'move_failed', side: actor.side, name: actor.name });
        }
        return;
      }
      if (flags.entry_hazard) {
        const foeSide = actor.side === 'player' ? 'enemy' : 'player';
        state.field.sides[foeSide].hazards.add(flags.entry_hazard);
        state.events.push({ type: 'hazard_set', targetSide: foeSide, hazard: flags.entry_hazard });
        return;
      }
      if (flags.clear_hazards) {
        state.field.sides.player.hazards.clear();
        state.field.sides.enemy.hazards.clear();
        state.field.sides.player.screenTurns = 0;
        state.field.sides.enemy.screenTurns = 0;
        state.events.push({ type: 'field_cleared' });
        return;
      }
      if (skill.target_type === 'self') {
        if (flags.heal_fraction) {
          const frac = (state.field.weather === 'Scorch' && flags.scorch_heal_fraction) ? flags.scorch_heal_fraction : flags.heal_fraction;
          this._healCombatant(state, actor, Math.max(1, Math.floor(actor.maxHp * frac)), skill.skill_id);
        }
        if (flags.self_stat) this._applyStatChanges(state, actor, flags.self_stat);
        return;
      }

      // Resolve target list (supports 1v1, 2v2 single + Redirect, all_enemies, all_others)
      const targets = this._resolveTargets(state, actor, skill, act);
      const isSpreadHit = Boolean(flags.spread) && targets.length >= 2;

      for (const target of targets) {
        if (!target || target.hp <= 0) continue;

        // Protect check (Sunder breaks Protect!)
        if (target.volatiles.Protect && skill.status_effect !== 'Sunder') {
          state.events.push({ type: 'protected', targetName: target.name });
          continue;
        }

        // Accuracy check
        const acc = this._effectiveAccuracy(state, actor, skill);
        if (this.rng() * 100 > acc) {
          state.events.push({ type: 'move_missed', actorName: actor.name, targetName: target.name });
          continue;
        }

        // Damage step
        if (skill.category !== 'Status' && skill.power > 0) {
          const res = this.calculateDamage(state, actor, target, skill, isSpreadHit, { resolveHit: true });
          const dealt = this._applyDirectDamage(state, target, res.damage, skill.skill_id, res);

          // Bleed Contact Recoil: afflicted attacker loses 1/12 max HP whenever using a Contact move!
          if (flags.contact && actor.volatiles.Bleed && actor.hp > 0) {
            state.events.push({ type: 'status_dot', side: actor.side, teamIndex: actor.teamIndex, targetUid: actor.uid, name: actor.name, status: 'Bleed' });
            this._applyDirectDamage(state, actor, Math.max(1, Math.floor(actor.maxHp / 12)), 'Bleed');
          }

          // Life Drain
          if (flags.drain_fraction && dealt > 0) {
            this._healCombatant(state, actor, Math.max(1, Math.floor(dealt * flags.drain_fraction)), 'drain');
          }
          // Rare Personal Trait triggers on hit / KO / sustain / reflect
          const aRt = actor.rareTrait && actor.rareTrait.effect;
          const tRt = target.rareTrait && target.rareTrait.effect;
          if (aRt && dealt > 0 && actor.hp > 0) {
            if (aRt.lifesteal_frac) {
              this._healCombatant(state, actor, Math.max(1, Math.floor(dealt * aRt.lifesteal_frac)), 'rare_trait_drain');
            }
            if (aRt.se_heal_frac && res.effectiveness > 1) {
              this._healCombatant(state, actor, Math.max(1, Math.floor(actor.maxHp * aRt.se_heal_frac)), 'rare_trait_siphon');
            }
            if (aRt.on_ko_heal_and_boost && target.hp <= 0) {
              this._healCombatant(state, actor, Math.max(1, Math.floor(actor.maxHp * 0.18)), 'rare_trait_feast');
              this._applyStatChanges(state, actor, { atk: 1, spa: 1 });
            }
            if (aRt.on_ko_spe_boost && target.hp <= 0) {
              this._applyStatChanges(state, actor, { spe: 1 });
            }
          }
          if (tRt && dealt > 0) {
            if (tRt.contact_reflect_frac && skill.category === 'Physical' && actor.hp > 0) {
              this._applyDirectDamage(state, actor, Math.max(1, Math.floor(actor.maxHp * tRt.contact_reflect_frac)), 'rare_trait_reflect');
            }
            if (tRt.spec_reflect_frac && skill.category === 'Special' && actor.hp > 0) {
              this._applyDirectDamage(state, actor, Math.max(1, Math.floor(actor.maxHp * tRt.spec_reflect_frac)), 'rare_trait_magic_thorns');
            }
            if (tRt.resist_hit_heal_frac && res.effectiveness > 0 && res.effectiveness < 1 && target.hp > 0) {
              this._healCombatant(state, target, Math.max(1, Math.floor(target.maxHp * tRt.resist_hit_heal_frac)), 'rare_trait_absorb');
            }
            if (tRt.second_wind_once && !target.traitUsed?.secondWind && target.hp > 0 && target.hp < target.maxHp * 0.30) {
              target.traitUsed.secondWind = true;
              this._healCombatant(state, target, Math.max(1, Math.floor(target.maxHp * 0.20)), 'rare_trait_second_wind');
            }
          }
          // Skill Recoil
          if (flags.recoil_fraction && dealt > 0) {
            this._applyDirectDamage(state, actor, Math.max(1, Math.floor(dealt * flags.recoil_fraction)), 'recoil');
          }
          // Held Item Recoil (Soul Orb / Inquisitor Brand)
          if (held && held.effect) {
            if (held.effect.self_hp_cost_on_attack && dealt > 0) {
              this._applyDirectDamage(state, actor, Math.max(1, Math.floor(actor.maxHp * held.effect.self_hp_cost_on_attack)), 'soul_orb');
            } else if (held.effect.recoil_fraction && res.tribeBane && dealt > 0) {
              this._applyDirectDamage(state, actor, Math.max(1, Math.floor(actor.maxHp * held.effect.recoil_fraction)), 'inquisitor_recoil');
            }
          }
          // Defender Contact / Weakness Policy triggers
          const defHeld = this._getActiveHeldItem(target);
          if (flags.contact && defHeld && defHeld.effect && defHeld.effect.contact_attacker_damage_fraction && actor.hp > 0) {
            this._applyDirectDamage(state, actor, Math.max(1, Math.floor(actor.maxHp * defHeld.effect.contact_attacker_damage_fraction)), 'thorned_pauldron');
          }
          if (res.effectiveness > 1 && defHeld && defHeld.effect && defHeld.effect.on_super_effective_hit && target.hp > 0) {
            target.heldItemConsumed = true;
            this._applyStatChanges(state, target, defHeld.effect.on_super_effective_hit);
          }
        }

        // Target Stat Changes
        if (target.hp > 0 && flags.target_stat) {
          const chance = flags.stat_chance !== undefined ? flags.stat_chance : 100;
          if (this.rng() * 100 <= chance) this._applyStatChanges(state, target, flags.target_stat);
        }

        // Status Effect Application (with Chitin Piercer 2x secondary chance + Cursed Party Synergy + Leech Seed support on Root!)
        if (target.hp > 0 && skill.status_effect && skill.status_chance > 0) {
          let sChance = Number(skill.status_chance);
          if (actor.ability && actor.ability.battle_effect && actor.ability.battle_effect.secondary_chance_mult && sChance < 100) {
            sChance = Math.min(100, sChance * actor.ability.battle_effect.secondary_chance_mult);
          }
          const tribeStatusBonus = state.tribeSynergy?.[actor.side]?.mods?.status_chance_bonus || 0;
          if (tribeStatusBonus > 0 && sChance < 100) {
            sChance = Math.min(100, sChance + tribeStatusBonus);
          }
          const applied = this._tryApplyStatus(state, target, skill.status_effect, sChance, skill.category === 'Status');
          if (applied && flags.leech_dot) {
            target.volatiles.Leech = { turns: 3, frac: Number(flags.leech_dot), healerSide: actor.side };
          }
        }
      }

      // Self Stat Changes after attacking (e.g. Blazing Rush +1 SPE, Solar Overburn -2 SPA)
      if (actor.hp > 0 && flags.self_stat) {
        this._applyStatChanges(state, actor, flags.self_stat);
      }
    }
  }

  _resolveTargets(state, actor, skill, act) {
    const foeSide = actor.side === 'player' ? 'enemy' : 'player';
    const foes = state.active[foeSide].map((i) => state.teams[foeSide][i]).filter((c) => c && c.hp > 0);
    const allies = state.active[actor.side].map((i) => state.teams[actor.side][i]).filter((c) => c && c.hp > 0 && c.uid !== actor.uid);

    if (skill.target_type === 'all_enemies') return foes;
    if (skill.target_type === 'all_others') return [...foes, ...allies];

    // Single enemy target: check 2v2 Redirect first!
    const redirector = foes.find((f) => f.volatiles.Redirect);
    if (redirector) return [redirector];

    const tSlot = act.targetSlot || 0;
    const chosenIdx = state.active[foeSide][tSlot];
    const chosen = state.teams[foeSide][chosenIdx];
    if (chosen && chosen.hp > 0) return [chosen];
    return foes.length > 0 ? [foes[0]] : [];
  }

  _effectiveAccuracy(state, actor, skill) {
    const flags = skill.battle_flags || {};
    if (flags.rain_never_miss && state.field.weather === 'Deluge') return 100;
    if (flags.blizzard_never_miss && state.field.weather === 'Blizzard') return 100;
    let acc = Number(skill.accuracy || 100);
    const held = this._getActiveHeldItem(actor);
    if (held && held.effect && held.effect.accuracy_mult) acc *= held.effect.accuracy_mult;
    if (actor.volatiles.Blind) {
      const stacks = Math.max(1, Math.min(6, Number(actor.blindStacks || 1)));
      acc *= (3 / (3 + stacks));
    }
    return Math.min(100, acc);
  }

  _applyDirectDamage(state, target, rawDamage, source, meta = {}) {
    if (target.hp <= 0) return 0;
    const statusDamage = target.side === 'player' && ['Burn', 'Frostbite', 'Toxic', 'Curse', 'Bleed', 'Leech'].includes(source);
    const modifier = statusDamage ? state.battleMeta?.crestBonuses?.statusDamage || 1 : 1;
    let dmg = meta.leaveOneHp
      ? Math.max(0, Math.floor(rawDamage * modifier))
      : Math.max(1, Math.floor(rawDamage * modifier));
    if (meta.leaveOneHp) {
      dmg = Math.min(dmg, Math.max(0, target.hp - 1));
    }

    // Aegis Sash (Focus Sash): survive OHKO at full HP with 1 HP
    const held = this._getActiveHeldItem(target);
    if (target.hp === target.maxHp && dmg >= target.hp && held && held.effect && held.effect.survive_ohko_at_full_hp) {
      dmg = target.hp - 1;
      target.heldItemConsumed = true;
      state.events.push({ type: 'item_trigger', side: target.side, name: target.name, item_id: held.item_id });
    }

    const actual = Math.min(target.hp, dmg);
    target.hp -= actual;
    target.instance.current_hp = target.hp;

    state.events.push({
      type: 'damage',
      side: target.side,
      teamIndex: target.teamIndex,
      targetUid: target.uid,
      targetName: target.name,
      damage: actual,
      hpLeft: target.hp,
      maxHp: target.maxHp,
      source,
      effectiveness: meta.effectiveness || 1,
      crit: Boolean(meta.crit),
      tribeBane: Boolean(meta.tribeBane),
      tribeWard: Boolean(meta.tribeWard),
    });

    // Crimson Fruit auto-berry trigger (< 50% HP)
    if (target.hp > 0 && held && held.effect && held.effect.trigger_hp_below && target.hp <= target.maxHp * held.effect.trigger_hp_below) {
      target.heldItemConsumed = true;
      this._healCombatant(state, target, Math.max(1, Math.floor(target.maxHp * held.effect.heal_fraction)), held.item_id);
    }

    if (target.hp <= 0) {
      state.events.push({ type: 'faint', side: target.side, teamIndex: target.teamIndex, targetUid: target.uid, name: target.name, species_id: target.species_id });
      if (target.side === 'enemy') {
        this._awardKoRewards(state, target);
      }
    }
    return actual;
  }

  /**
   * Pokémon-style KO Rewards: automatically awards EXP + Hidden EVs to participating (and Exp-Share) player monsters,
   * recalculating live battle stats if a monster levels up or gains EVs mid-battle.
   */
  _awardKoRewards(state, defeatedEnemy) {
    if (!this.progression || !defeatedEnemy || state.battleMeta?.towerFloor || state.battleMeta?.practice) return;
    const participants = (state.enemyParticipants && state.enemyParticipants[defeatedEnemy.teamIndex])
      ? state.enemyParticipants[defeatedEnemy.teamIndex]
      : new Set(state.active.player);

    const isTrainer = !state.isWild;
    const zoneDef = this.registry && this.registry.zonesById ? this.registry.zonesById.get(state.zoneId) : null;
    const actId = (state.battleMeta && state.battleMeta.act_id) || (zoneDef && zoneDef.act_id) || null;

    // Track balanced Gold bounty earned from wild KO (trainer gold is settled cleanly at battle victory)
    const chainBonuses = state.isWild ? state.battleMeta?.huntChainBonuses : null;
    if (!isTrainer) {
      const wildGold = Math.round(
        this.progression.calculateWildGoldReward(defeatedEnemy.level, defeatedEnemy.stage) * (chainBonuses?.goldMult || 1)
      );
      state.earnedGold = (state.earnedGold || 0) + wildGold;
    }

    if (!state.expSummary) state.expSummary = {};

    state.teams.player.forEach((pMon, idx) => {
      if (!pMon || pMon.hp <= 0) return;
      const participated = participants.has(idx);
      if (!participated && !state.expShare) return;

      const beforeExp = this.progression.getExpProgress(pMon.instance);
      const expGain = this.progression.calculateBattleExpYield(defeatedEnemy.species_id, defeatedEnemy.level, {
        recipientLevel: pMon.level,
        isTrainerBattle: isTrainer,
        isExpShareBench: !participated,
        actId,
      });
      const bonuses = state.battleMeta?.crestBonuses;
      const chainExpMult = chainBonuses?.expMult || 1;
      const res = this.progression.awardExp(pMon.instance, expGain * (bonuses?.exp || 1) * chainExpMult, defeatedEnemy.species_id, state.timeOfDay || 'Day');
      // Battle Bonding Trust: fighting together builds Trust (+3 wild / +5 trainer for active fighters, +1 bench)
      const trustGain = participated ? (isTrainer ? 5 : 3) : 1;
      pMon.instance.trust = Math.min(255, (pMon.instance.trust || 0) + Math.round(trustGain * (bonuses?.trust || 1)));
      const afterExp = this.progression.getExpProgress(pMon.instance);

      // Accumulate post-battle Victory EXP summary per party monster (supports multi-KO trainer battles!)
      if (!state.expSummary[pMon.uid]) {
        state.expSummary[pMon.uid] = {
          uid: pMon.uid,
          teamIndex: idx,
          species_id: pMon.species_id,
          stage: pMon.stage,
          is_shiny: pMon.is_shiny,
          name: pMon.name,
          startLevel: beforeExp.level,
          startPct: beforeExp.pct,
          endLevel: afterExp.level,
          endPct: afterExp.pct,
          expInLevel: afterExp.expInLevel,
          expForLevel: afterExp.expForLevel,
          totalExpGained: 0,
          leveledUp: false,
          learnedMoves: [],
        };
      }
      const sum = state.expSummary[pMon.uid];
      sum.totalExpGained += res.expGained;
      sum.endLevel = afterExp.level;
      sum.endPct = afterExp.pct;
      sum.expInLevel = afterExp.expInLevel;
      sum.expForLevel = afterExp.expForLevel;
      if (res.leveledUp) sum.leveledUp = true;
      if (res.learnedMoves && res.learnedMoves.length > 0) sum.learnedMoves.push(...res.learnedMoves);

      // Live-sync combatant stats & HP after Level-Up or Hidden EV increase!
      const updatedStats = this.progression.calculateStats(pMon.instance);
      const hpDiff = Math.max(0, updatedStats.hp - pMon.maxHp);
      pMon.level = pMon.instance.level;
      pMon.stats = updatedStats;
      pMon.maxHp = updatedStats.hp;
      if (hpDiff > 0) pMon.hp = Math.min(pMon.maxHp, pMon.hp + hpDiff);
      pMon.instance.current_hp = pMon.hp;
      if (res.learnedMoves.length > 0) {
        pMon.moves = pMon.instance.moves.map((m) => ({ ...m }));
      }

      if (res.pendingEvolution) {
        if (!state.pendingEvolutions) state.pendingEvolutions = [];
        if (!state.pendingEvolutions.some((e) => e.monster.uid === pMon.instance.uid)) {
          state.pendingEvolutions.push({ monster: pMon.instance, rule: res.pendingEvolution });
        }
      }

      if (res.pendingMovePrompts && res.pendingMovePrompts.length > 0) {
        if (!state.pendingMoveLearns) state.pendingMoveLearns = [];
        for (const sid of res.pendingMovePrompts) {
          if (!state.pendingMoveLearns.some((pm) => pm.monster.uid === pMon.instance.uid && pm.skillId === sid)) {
            state.pendingMoveLearns.push({ monster: pMon.instance, skillId: sid });
          }
        }
      }

      state.events.push({
        type: 'exp_gain',
        side: 'player',
        teamIndex: idx,
        targetUid: pMon.uid,
        name: pMon.name,
        expGained: res.expGained,
        oldLevel: beforeExp.level,
        beforePct: beforeExp.pct,
        afterPct: afterExp.pct,
        expInLevel: afterExp.expInLevel,
        expForLevel: afterExp.expForLevel,
        leveledUp: res.leveledUp,
        newLevel: res.newLevel,
        learnedMoves: res.learnedMoves,
        pendingEvolution: res.pendingEvolution,
        hidden_ev_awarded: res.evAwarded, // Silent hidden EV metadata (not shown in normal battle log)
      });
    });
  }

  _healCombatant(state, mon, amount, source) {
    if (mon.hp <= 0) return 0;
    let heal = Math.max(1, Math.floor(amount));
    if (mon.primaryStatus === 'Curse') heal = Math.max(1, Math.floor(heal * 0.5));
    const before = mon.hp;
    mon.hp = Math.min(mon.maxHp, mon.hp + heal);
    mon.instance.current_hp = mon.hp;
    const gained = mon.hp - before;
    if (gained > 0) {
      state.events.push({ type: 'heal', side: mon.side, teamIndex: mon.teamIndex, targetUid: mon.uid, name: mon.name, amount: gained, hpLeft: mon.hp, maxHp: mon.maxHp, source });
    }
    return gained;
  }

  _applyStatChanges(state, mon, deltas) {
    for (const [stat, delta] of Object.entries(deltas)) {
      if (mon.stages[stat] === undefined) continue;
      const before = mon.stages[stat];
      mon.stages[stat] = clampStage(before + Number(delta));
      if (mon.stages[stat] !== before) {
        state.events.push({ type: 'stat_change', side: mon.side, teamIndex: mon.teamIndex, targetUid: mon.uid, name: mon.name, stat, delta: mon.stages[stat] - before, stage: mon.stages[stat] });
      }
    }
  }

  _tryApplyStatus(state, target, statusId, chancePct, reportFailure = false) {
    if (this.rng() * 100 > chancePct) return false;
    const def = this.registry.statusesById.get(statusId);
    const mech = (def && def.mechanics) || {};

    if (target.rareTrait?.effect?.status_shield_once && !target.traitUsed?.statusShield) {
      target.traitUsed.statusShield = true;
      if (reportFailure) state.events.push({ type: 'status_immune', side: target.side, name: target.name, status: statusId, reason: 'rare_trait_shield' });
      return false;
    }
    if (mech.immune_elements && target.elements.some((el) => mech.immune_elements.includes(el))) {
      if (reportFailure) state.events.push({ type: 'status_immune', side: target.side, name: target.name, status: statusId, reason: 'immune' });
      return false;
    }
    if (mech.immune_tribes && mech.immune_tribes.includes(target.tribe)) {
      if (reportFailure) state.events.push({ type: 'status_immune', side: target.side, name: target.name, status: statusId, reason: 'immune' });
      return false;
    }

    if (def && def.status_type === 'primary') {
      if (target.primaryStatus) {
        if (reportFailure) state.events.push({ type: 'status_immune', side: target.side, name: target.name, status: statusId, reason: 'already_afflicted' });
        return false;
      }
      target.primaryStatus = statusId;
      target.instance.primary_status = statusId;
      if (statusId === 'Toxic') target.toxicStacks = 1;
      state.events.push({
        type: 'status_applied',
        side: target.side,
        teamIndex: target.teamIndex,
        targetUid: target.uid,
        name: target.name,
        status: statusId,
        statusType: 'primary',
      });
      return true;
    }

    // Volatile statuses (Sunder, Soaked, Root, Stagger, Blind, Bleed)
    if (statusId === 'Sunder') {
      delete target.volatiles.Protect;
      state.field.sides[target.side].screenTurns = 0;
      state.field.sides[target.side].physScreenTurns = 0;
      state.events.push({
        type: 'status_applied',
        side: target.side,
        teamIndex: target.teamIndex,
        targetUid: target.uid,
        name: target.name,
        status: 'Sunder',
        statusType: 'volatile',
      });
      this._applyStatChanges(state, target, { def: -1 });
      return true;
    }
    if (statusId === 'Blind') {
      target.blindStacks = Math.min(6, (target.blindStacks || 0) + 1);
      target.volatiles.Blind = 3;
    } else {
      target.volatiles[statusId] = mech.duration_turns || (statusId === 'Stagger' ? 1 : 3);
    }
    state.events.push({
      type: 'status_applied',
      side: target.side,
      teamIndex: target.teamIndex,
      targetUid: target.uid,
      name: target.name,
      status: statusId,
      statusType: 'volatile',
    });
    return true;
  }

  _resolveEndOfTurn(state) {
    // Tick Weather / Field timers
    if (state.field.weatherTurns > 0) {
      state.field.weatherTurns -= 1;
      if (state.field.weatherTurns === 0) state.field.weather = null;
    }
    if (state.field.trickRoomTurns > 0) state.field.trickRoomTurns -= 1;
    for (const side of ['player', 'enemy']) {
      if (state.field.sides[side].tailwindTurns > 0) state.field.sides[side].tailwindTurns -= 1;
      if (state.field.sides[side].screenTurns > 0) state.field.sides[side].screenTurns -= 1;
      if (state.field.sides[side].physScreenTurns > 0) state.field.sides[side].physScreenTurns -= 1;
    }

    for (const side of ['player', 'enemy']) {
      for (const idx of state.active[side]) {
        const mon = state.teams[side][idx];
        if (!mon || mon.hp <= 0) continue;
        mon.turnsOnField += 1;

        // Vampiric Ring / Tide Mender healing
        const held = this._getActiveHeldItem(mon);
        if (held && held.effect && held.effect.end_turn_heal_fraction) {
          this._healCombatant(state, mon, Math.max(1, Math.floor(mon.maxHp * held.effect.end_turn_heal_fraction)), held.item_id);
        }
        if (mon.ability && mon.ability.battle_effect && mon.ability.battle_effect.end_turn_heal_fraction) {
          const frac = (state.field.weather === 'Deluge' && mon.ability.battle_effect.rain_heal_fraction)
            ? mon.ability.battle_effect.rain_heal_fraction
            : mon.ability.battle_effect.end_turn_heal_fraction;
          this._healCombatant(state, mon, Math.max(1, Math.floor(mon.maxHp * frac)), mon.abilityId);
        }
        if (mon.rareTrait?.effect?.end_turn_heal_frac) {
          this._healCombatant(state, mon, Math.max(1, Math.floor(mon.maxHp * mon.rareTrait.effect.end_turn_heal_frac)), mon.rareTrait.name_th);
        }
        if (mon.rareTrait?.effect?.status_end_heal_frac && mon.primaryStatus) {
          this._healCombatant(state, mon, Math.max(1, Math.floor(mon.maxHp * mon.rareTrait.effect.status_end_heal_frac)), mon.rareTrait.name_th);
        }
        if (mon.rareTrait?.effect?.weather_end_heal_frac && state.field.weather) {
          this._healCombatant(state, mon, Math.max(1, Math.floor(mon.maxHp * mon.rareTrait.effect.weather_end_heal_frac)), mon.rareTrait.name_th);
        }
        const tribeHealFrac = state.tribeSynergy?.[side]?.mods?.end_turn_heal_frac || 0;
        if (tribeHealFrac > 0) {
          this._healCombatant(state, mon, Math.max(1, Math.floor(mon.maxHp * tribeHealFrac)), 'โบนัสเผ่า Aquatic');
        }

        // Primary Status DoT (with explicit status_dot message before HP drains!)
        if (mon.primaryStatus === 'Burn' || mon.primaryStatus === 'Frostbite') {
          state.events.push({ type: 'status_dot', side: mon.side, teamIndex: mon.teamIndex, targetUid: mon.uid, name: mon.name, status: mon.primaryStatus });
          this._applyDirectDamage(state, mon, Math.max(1, Math.floor(mon.maxHp / 16)), mon.primaryStatus);
        } else if (mon.primaryStatus === 'Toxic') {
          const frac = Math.min(8, mon.toxicStacks || 1) / 16;
          mon.toxicStacks = Math.min(8, (mon.toxicStacks || 1) + 1);
          state.events.push({ type: 'status_dot', side: mon.side, teamIndex: mon.teamIndex, targetUid: mon.uid, name: mon.name, status: 'Toxic' });
          this._applyDirectDamage(state, mon, Math.max(1, Math.floor(mon.maxHp * frac)), 'Toxic');
        } else if (mon.primaryStatus === 'Curse') {
          state.events.push({ type: 'status_dot', side: mon.side, teamIndex: mon.teamIndex, targetUid: mon.uid, name: mon.name, status: 'Curse' });
          this._applyDirectDamage(state, mon, Math.max(1, Math.floor(mon.maxHp / 8)), 'Curse');
        }

        // Leech Root Drain DoT (Snare Roots)
        if (mon.hp > 0 && mon.volatiles.Leech) {
          const leechAmt = Math.max(1, Math.floor(mon.maxHp * (mon.volatiles.Leech.frac || 0.125)));
          state.events.push({ type: 'status_dot', side: mon.side, teamIndex: mon.teamIndex, targetUid: mon.uid, name: mon.name, status: 'Root' });
          const drained = this._applyDirectDamage(state, mon, leechAmt, 'Leech');
          const hSide = mon.volatiles.Leech.healerSide;
          const hIdx = state.active[hSide] && state.active[hSide][0];
          const healer = hIdx !== undefined ? state.teams[hSide][hIdx] : null;
          if (drained > 0 && healer && healer.hp > 0) {
            this._healCombatant(state, healer, drained, 'Leech');
          }
          mon.volatiles.Leech.turns -= 1;
          if (mon.volatiles.Leech.turns <= 0) delete mon.volatiles.Leech;
        }

        // Ashstorm weather chip (non-Earth, non-Warding Mask)
        if (mon.hp > 0 && state.field.weather === 'Ashstorm' && !mon.elements.includes('Earth')) {
          if (!(held && held.effect && held.effect.immune_weather_damage)) {
            state.events.push({ type: 'status_dot', side: mon.side, teamIndex: mon.teamIndex, targetUid: mon.uid, name: mon.name, status: 'Ashstorm' });
            this._applyDirectDamage(state, mon, Math.max(1, Math.floor(mon.maxHp / 16)), 'Ashstorm');
          }
        }

        // Decrement timed volatiles (cleanly emit status_expired when finished!)
        for (const vKey of ['Soaked', 'Root', 'Bleed', 'Blind']) {
          if (typeof mon.volatiles[vKey] === 'number') {
            mon.volatiles[vKey] -= 1;
            if (mon.volatiles[vKey] <= 0) {
              delete mon.volatiles[vKey];
              if (vKey === 'Blind') mon.blindStacks = 0;
              state.events.push({
                type: 'status_expired',
                side: mon.side,
                teamIndex: mon.teamIndex,
                targetUid: mon.uid,
                name: mon.name,
                status: vKey,
              });
            }
          }
        }
      }
    }
  }

  _checkVictoryOrAutoReplace(state) {
    if (state.finished) return;
    for (const side of ['player', 'enemy']) {
      // Auto-replace fainted enemy slots only in PvE/AI battles; in Live PvP both players choose their own replacement!
      if (side === 'enemy' && !state.battleMeta?.isLivePvp) {
        for (let slot = 0; slot < state.active[side].length; slot++) {
          const idx = state.active[side][slot];
          if (state.teams[side][idx]?.hp <= 0) {
            const nextIdx = state.teams[side].findIndex((mon, i) => mon.hp > 0 && !state.active[side].includes(i));
            if (nextIdx >= 0) {
              state.active[side][slot] = nextIdx;
              this._onSwitchIn(state, side, nextIdx, slot);
            }
          }
        }
      }
      const anyAlive = state.teams[side].some((c) => c.hp > 0);
      if (!anyAlive) {
        state.finished = true;
        state.winner = side === 'enemy' ? 'player' : 'enemy';
        let rewardGold = 0;
        if (state.winner === 'player' && !state.battleMeta?.towerFloor && !state.battleMeta?.practice) {
          if (state.isWild) {
            rewardGold = state.earnedGold || 0;
          } else {
            const rawGold = (state.battleMeta && state.battleMeta.npcDef && state.battleMeta.npcDef.reward_gold)
              || (state.battleMeta && state.battleMeta.reward_gold) || 0;
            const isRematch = Boolean(state.battleMeta && state.battleMeta.isRematch);
            rewardGold = this.progression ? this.progression.calculateTrainerGoldReward(rawGold, isRematch) : rawGold;
          }
          rewardGold = Math.round(rewardGold * (state.battleMeta?.crestBonuses?.gold || 1));
          state.earnedGold = rewardGold;
        }
        state.events.push({ type: 'battle_end', winner: state.winner, rewardGold });
        return;
      }
    }
  }

  /**
   * Balanced "Medium-Friendly" Capture Probability Estimator:
   * - Weakening HP boosts chance significantly (Full HP ~0.36x -> Low HP ~1.20x)
   * - Lower-level monsters are easier to bind than high-level veterans
   * - ALL primary & volatile status conditions help noticeably (up to 1.65x combined)
   * - Scroll/Seal multipliers and species rarity still matter so rare high-level beasts remain exciting!
   */
  estimateCaptureChance(state, target, ringItemId = 'pact_basic_ring') {
    const ring = this.registry.itemsById.get(ringItemId) || { effect: { catch_mult: 1.0 } };
    const eff = ring.effect || {};
    if (eff.guaranteed) return 1.0;

    const prog = this.registry.progressionById.get(target.species_id) || { base_catch_rate: 75 };
    const sp = this.registry.monstersById.get(target.species_id);
    const rarity = target.rarity || (sp && sp.rarity) || 'Common';
    const rarityMultMap = {
      Common: 1.12,
      Rare: 1.00,
      Epic: 0.86,
      'Ultra Rare': 0.72,
      Legendary: 0.70,
    };
    const rarityMult = rarityMultMap[rarity] ?? 1.0;

    const baseRate = Number(prog.base_catch_rate || 75);
    const speciesEase = Math.max(0.55, Math.min(1.22, 0.68 + (baseRate / 255) * 0.54));

    let ringMult = Number(eff.catch_mult || 1.0);
    if (eff.turn1_catch_mult && (state.turn || 0) <= 1) ringMult = Number(eff.turn1_catch_mult);
    if (eff.rift_or_night_mult && state.isNightOrRift) ringMult = Number(eff.rift_or_night_mult);
    if (eff.tribe_catch_mult && ring.target_tribe === target.tribe) ringMult = Number(eff.tribe_catch_mult);

    // 1. HP Loss Curve: lowering HP makes binding much more reliable
    const hpRatio = Math.max(0, Math.min(1, target.hp / Math.max(1, target.maxHp)));
    const hpFactor = 0.34 + Math.pow(1 - hpRatio, 0.85) * 0.88;

    // 2. Level Curve: low levels are friendlier; high levels require weakening/status/better scrolls
    const lv = Math.max(1, Number(target.level || 5));
    const levelFactor = Math.max(0.45, 1.24 - (lv / 85) * 0.76);

    // 3. Status Condition Bonus (ALL primary + volatile conditions help!)
    let statusBonus = 1.0;
    if (target.primaryStatus) {
      if (target.primaryStatus === 'Shock' || target.primaryStatus === 'Frostbite') statusBonus *= 1.45;
      else statusBonus *= 1.32; // Burn, Toxic, Curse
    }
    const vols = target.volatiles || {};
    if (vols.Root || vols.Blind) statusBonus *= 1.20;
    else if (vols.Bleed || vols.Sunder || vols.Soaked || vols.Stagger) statusBonus *= 1.15;
    statusBonus = Math.min(1.65, statusBonus);

    const rawProb = 0.44 * speciesEase * rarityMult * hpFactor * levelFactor * ringMult * statusBonus
      * (state.battleMeta?.crestBonuses?.capture || 1);
    return Math.max(0.05, Math.min(0.95, rawProb));
  }

  /**
   * Balanced Capture Formula supporting all 14 Pact Scrolls/Seals.
   */
  attemptCapture(state, target, ringItemId = 'pact_basic_ring') {
    const ring = this.registry.itemsById.get(ringItemId) || { effect: { catch_mult: 1.0 } };
    const eff = ring.effect || {};

    if (eff.guaranteed) {
      target.instance.caught_with_item_id = ringItemId;
      return { caught: true, shakes: 3, probability: 1.0, ringItemId };
    }

    const finalCatchProb = this.estimateCaptureChance(state, target, ringItemId);
    // Derive per-shake probability as cube root so 3 suspense shakes match the exact target catch probability!
    const shakeProb = Math.cbrt(finalCatchProb);

    let shakes = 0;
    for (let i = 0; i < 3; i++) {
      if (this.rng() <= shakeProb) shakes += 1;
      else break;
    }
    const caught = shakes === 3;
    if (caught) {
      target.instance.caught_with_item_id = ringItemId;
      if (eff.initial_trust_bonus) target.instance.trust = Math.min(255, target.instance.trust + eff.initial_trust_bonus);
      if (eff.initial_trust_penalty) target.instance.trust = Math.max(0, target.instance.trust + eff.initial_trust_penalty);
    }
    return { caught, shakes, probability: finalCatchProb, ringItemId };
  }

  /**
   * Tactical AI: picks moves × targets for each active enemy slot.
   * Early-game / field challengers play with a gentler tactical curve; Champions, Elite Four & Bosses use sharp tactics!
   */
  chooseAiActions(state, side = 'enemy') {
    const foeSide = side === 'player' ? 'enemy' : 'player';
    const actions = [];
    const npcType = String((state.battleMeta && state.battleMeta.npcDef && state.battleMeta.npcDef.battle_type) || '').toLowerCase();
    const isHardBoss = ['champion', 'elite_four', 'raid_boss', 'final_boss', 'postgame_boss', 'mythical_boss'].includes(npcType);
    const avgLv = state.teams[side].reduce((s, m) => s + Number(m.level || 5), 0) / Math.max(1, state.teams[side].length);
    const gentleMode = !isHardBoss && (state.isWild || npcType === 'field_challenger' || avgLv <= 16);

    for (let slot = 0; slot < state.active[side].length; slot++) {
      const idx = state.active[side][slot];
      const actor = state.teams[side][idx];
      if (!actor || actor.hp <= 0) continue;

      const foes = state.active[foeSide]
        .map((fi, fSlot) => ({ mon: state.teams[foeSide][fi], slot: fSlot }))
        .filter((f) => f.mon && f.mon.hp > 0);
      if (foes.length === 0) continue;

      const candidates = [];

      for (const mv of actor.moves) {
        if (actor.lockedMoveId && mv.skill_id !== actor.lockedMoveId) continue;
        if (mv.pp <= 0) continue;
        const skill = this.registry.skillsById.get(mv.skill_id);
        if (!skill) continue;

        if (skill.category === 'Status') {
          let score = 25;
          if (skill.battle_flags && skill.battle_flags.heal_fraction && actor.hp < actor.maxHp * 0.45) score = gentleMode ? 55 : 95;
          if (skill.battle_flags && skill.battle_flags.ally_side_spe_mult && state.field.sides[side].tailwindTurns === 0) score = gentleMode ? 45 : 80;
          candidates.push({ score, skillId: skill.skill_id, targetSlot: foes[0].slot });
          continue;
        }

        for (const f of foes) {
          const isSpread = Boolean(skill.battle_flags && skill.battle_flags.spread) && foes.length >= 2;
          const preview = this.calculateDamage(state, actor, f.mon, skill, isSpread);
          let score = (preview.damage / Math.max(1, f.mon.hp)) * 100;
          if (preview.damage >= f.mon.hp) score += gentleMode ? 15 : 60;
          if (preview.tribeBane) score += gentleMode ? 8 : 20;
          if (isSpread) score *= 1.35;
          if (gentleMode) score += this.rng() * 48; // Softer, more varied move choice for early / casual fights!
          candidates.push({ score, skillId: skill.skill_id, targetSlot: f.slot });
        }
      }

      candidates.sort((a, b) => b.score - a.score);
      const picked = candidates[0] || { skillId: actor.moves[0].skill_id, targetSlot: foes[0].slot };

      actions.push({
        side,
        actorSlot: slot,
        actorUid: actor.uid,
        type: 'move',
        skillId: picked.skillId,
        targetSide: foeSide,
        targetSlot: picked.targetSlot,
      });
    }
    return actions;
  }
}
