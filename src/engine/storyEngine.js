/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Component C6
 * StoryEngine & SaveManager: 5-Act Dialogue Runner, Choice Effects (give_starter,
 * alignment, faction_rep, set_flag, trigger_battle), 33-Quest Tracker, and
 * Save/Load Manager validated against data/save_schema.json.
 */

import { isWaterEncounterSpecies } from './encounterRules.js';
import { getExpedition, projectMaterials } from './townProjects.js';

export const SAVE_STORAGE_PREFIX = 'soulbound_rpg_save_slot_';

export function questBattleIds(quest) {
  return quest.completion?.battle_ids || (quest.battle_id ? [quest.battle_id] : []);
}

export function questTimeMatches(quest, minutes = 540) {
  const m = ((minutes % 1440) + 1440) % 1440;
  const isDay = m >= 360 && m < 1080;
  if (quest.time_requirement === 'Day') return isDay;
  if (quest.time_requirement === 'Night') return !isDay;
  if (quest.time_requirement === 'Midnight') return m < 60;
  return true;
}

export class StoryEngine {
  /**
   * @param {import('./dataLoader.js').SoulboundDataRegistry} registry
   * @param {import('./progressionEngine.js').ProgressionEngine} progression
   */
  constructor(registry, progression) {
    this.registry = registry;
    this.progression = progression;
    this.activeScene = null;
    this.currentNodeId = null;
  }

  /** Create a fresh canonical Save State cloned from save_schema.json default_new_game_save */
  createNewSave(playerName = 'Soul-Binder') {
    const template = (this.registry.raw.saveSchema && this.registry.raw.saveSchema.default_new_game_save) || {
      schema_version: '1.0.0',
      saved_at: new Date().toISOString(),
      playtime_seconds: 0,
      player: { name: playerName, guild_rank: 'Bronze', gold: 600, pact_alignment: 0, faction_rep: { iron_empire: 0, solar_inquisition: 0, wild_covenant: 0 } },
      world: { current_zone_id: 'zone_border_town', x: 26, y: 20, facing: 'down', in_game_minutes: 540, active_act: 1, unlocked_zones: ['zone_border_town'], opened_chests: [], defeated_battles: [], explored_tiles: {} },
      party: [],
      storage_box: [],
      inventory: [{ item_id: 'pact_basic_ring', qty: 10 }, { item_id: 'med_herb_salve', qty: 5 }],
      bestiary: { seen_species: [], caught_species: [], shiny_species: [] },
      quests: { active_quest_ids: ['mq_a1_01_awakening'], completed_quest_ids: [], story_flags: {} },
      settings: { default_arena_format: '2v2', enforce_soul_capacity: false, exp_share: true, bgm_volume: 0.6, sfx_volume: 0.8, fog_of_war: true, text_speed: 'normal', battle_speed: 'normal' },
    };
    const save = JSON.parse(JSON.stringify(template));
    save.player.name = (playerName || 'Soul-Binder').slice(0, 24);
    save.saved_at = new Date().toISOString();

    // Hydrate all 26 canonical story flags with default values
    for (const [flagId, def] of this.registry.storyFlagsById.entries()) {
      if (save.quests.story_flags[flagId] === undefined) {
        if (def.default_value === 'true') save.quests.story_flags[flagId] = true;
        else if (def.default_value === 'false') save.quests.story_flags[flagId] = false;
        else save.quests.story_flags[flagId] = def.default_value;
      }
    }
    return save;
  }

  /** Validate core required keys of a save object against save_schema.json */
  validateSave(save) {
    const errors = [];
    if (!save || typeof save !== 'object') return { valid: false, errors: ['Save is not an object'] };
    const required = ['schema_version', 'saved_at', 'playtime_seconds', 'player', 'world', 'party', 'storage_box', 'inventory', 'bestiary', 'quests', 'settings'];
    for (const key of required) {
      if (save[key] === undefined) errors.push(`Missing required key: ${key}`);
    }
    if (Array.isArray(save.party) && save.party.length > 6) {
      errors.push(`Party exceeds max size 6 (${save.party.length})`);
    }
    if (save.bestiary && !Array.isArray(save.bestiary.shiny_species)) {
      errors.push('Missing bestiary.shiny_species array');
    }
    if (save.achievements !== undefined) {
      const state = save.achievements;
      if (!state || typeof state !== 'object' || Array.isArray(state)) {
        errors.push('Invalid achievements object');
      } else {
        for (const field of ['visited_zone_ids', 'claimed_ids']) {
          if (state[field] !== undefined && (!Array.isArray(state[field]) || !state[field].every(id => typeof id === 'string'))) {
            errors.push(`Invalid achievements.${field}`);
          }
        }
      }
    }
    if (save.town_projects !== undefined) {
      const projects = save.town_projects;
      const job = getExpedition(save);
      const config = this.registry.questsById.get(job?.quest_id)?.completion?.expedition;
      if (!projects || typeof projects !== 'object' || Array.isArray(projects)
        || (job && (!config || !Number.isInteger(job.steps_left) || job.steps_left < 0 || job.steps_left > config.steps
          || typeof job.monster?.uid !== 'string' || !this.registry.getStageInfo(job.monster.species_id, job.monster.stage)
          || !Array.isArray(job.monster.moves)
          || [...(save.party || []), ...(save.storage_box || [])].some(monster => monster.uid === job.monster.uid)))) {
        errors.push('Invalid town_projects expedition');
      }
    }
    return { valid: errors.length === 0, errors };
  }

  /** Save to browser localStorage slot (1..3) */
  saveToSlot(saveState, slot = 1, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    saveState.saved_at = new Date().toISOString();
    const check = this.validateSave(saveState);
    if (!check.valid) throw new Error(`Invalid save state: ${check.errors.join('; ')}`);
    const json = JSON.stringify(saveState);
    if (storage) storage.setItem(`${SAVE_STORAGE_PREFIX}${slot}`, json);
    return json;
  }

  loadFromSlot(slot = 1, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    if (!storage) return null;
    const raw = storage.getItem(`${SAVE_STORAGE_PREFIX}${slot}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const check = this.validateSave(parsed);
    if (!check.valid) throw new Error(`Corrupt save slot ${slot}: ${check.errors.join('; ')}`);
    return parsed;
  }

  deleteSaveSlot(slot = 1, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    if (!storage) return false;
    storage.removeItem(`${SAVE_STORAGE_PREFIX}${slot}`);
    return true;
  }

  /** List Pokémon-style Save Slot summary cards for slots 1..3 */
  listSaveSlots(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    return [1, 2, 3].map((slot) => {
      try {
        const data = this.loadFromSlot(slot, storage);
        if (!data) return { slot, empty: true };
        const zone = this.registry.zonesById.get(data.world.current_zone_id);
        return {
          slot,
          empty: false,
          playerName: data.player.name,
          guildRank: data.player.guild_rank,
          gold: data.player.gold,
          zoneId: data.world.current_zone_id,
          zoneNameTh: zone ? zone.name_th : data.world.current_zone_id,
          playtimeSeconds: data.playtime_seconds || 0,
          savedAt: data.saved_at,
          caughtCount: (data.bestiary && data.bestiary.caught_species ? data.bestiary.caught_species.length : 0),
          boxCount: (data.storage_box || []).length,
          partyPreview: (data.party || []).map((m) => ({
            species_id: m.species_id,
            stage: m.stage,
            level: m.level,
            is_shiny: Boolean(m.is_shiny),
            sprite_path: `assets/sprites/monsters/${m.species_id}_s${m.stage}_front.png`,
          })),
        };
      } catch {
        return { slot, empty: true, corrupt: true };
      }
    });
  }

  exportSaveJson(saveState) {
    saveState.saved_at = new Date().toISOString();
    return JSON.stringify(saveState, null, 2);
  }

  importSaveJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    const check = this.validateSave(parsed);
    if (!check.valid) throw new Error(`Invalid backup save: ${check.errors.join('; ')}`);
    return parsed;
  }

  // ==================== DIALOGUE RUNNER ====================

  startScene(sceneId) {
    const scene = this.registry.scenesById.get(sceneId);
    if (!scene || !scene.nodes || scene.nodes.length === 0) return null;
    this.activeScene = scene;
    this.currentNodeId = scene.nodes[0].node_id;
    return this.getCurrentNode();
  }

  getCurrentNode() {
    if (!this.activeScene || !this.currentNodeId) return null;
    const node = this.activeScene.nodes.find((n) => n.node_id === this.currentNodeId) || null;
    if (!node) return null;
    const speaker = this.registry.charactersById.get(node.speaker_id) || { name: node.speaker_id, role: '' };
    return { scene: this.activeScene, node, speaker };
  }

  /**
   * Advance dialogue to next node (or apply a selected choice's effects).
   * Returns { done, next, effectsApplied, pendingBattleId, starterGiven }.
   */
  advanceDialogue(saveState, choiceId = null) {
    const cur = this.getCurrentNode();
    if (!cur) return { done: true, next: null, effectsApplied: [] };

    const { node, scene } = cur;
    const effectsApplied = [];
    let pendingBattleId = null;
    let starterGiven = null;
    let nextId = node.next_node || null;

    if (Array.isArray(node.choices) && node.choices.length > 0) {
      const choice = node.choices.find((c) => c.choice_id === choiceId) || node.choices[0];
      nextId = choice.next_node || null;
      if (choice.effect) {
        const effRes = this._applyEffect(saveState, choice.effect);
        effectsApplied.push(...effRes.applied);
        if (effRes.pendingBattleId) pendingBattleId = effRes.pendingBattleId;
        if (effRes.starterGiven) starterGiven = effRes.starterGiven;
      }
    } else if (node.effect) {
      const effRes = this._applyEffect(saveState, node.effect);
      effectsApplied.push(...effRes.applied);
      if (effRes.pendingBattleId) pendingBattleId = effRes.pendingBattleId;
      if (effRes.starterGiven) starterGiven = effRes.starterGiven;
    }

    if (!nextId) {
      const finishedSceneId = scene.scene_id;
      this.activeScene = null;
      this.currentNodeId = null;
      const questUpdates = this.onSceneCompleted(saveState, finishedSceneId);
      return { done: true, finishedSceneId, next: null, effectsApplied, pendingBattleId, starterGiven, questUpdates };
    }

    this.currentNodeId = nextId;
    return { done: false, next: this.getCurrentNode(), effectsApplied, pendingBattleId, starterGiven };
  }

  _applyEffect(saveState, effect) {
    const applied = [];
    let pendingBattleId = null;
    let starterGiven = null;

    if (effect.give_starter) {
      const starter = this.progression.createMonsterInstance(effect.give_starter, {
        stage: 1,
        level: 5,
        isStarter: true,
        trust: 90,
        caught_zone_id: 'zone_border_town',
        caught_with_item_id: 'pact_resonance_ring',
      });
      this.progression.addMonsterToRoster(saveState, starter);
      saveState.quests.story_flags.starter_chosen = true;
      starterGiven = starter;
      applied.push(`give_starter:${effect.give_starter}`);
    }
    if (typeof effect.pact_alignment === 'number') {
      saveState.player.pact_alignment = Math.max(-100, Math.min(100, saveState.player.pact_alignment + effect.pact_alignment));
      applied.push(`pact_alignment:${effect.pact_alignment}`);
    }
    if (effect.faction_rep && typeof effect.faction_rep === 'object') {
      for (const [fac, delta] of Object.entries(effect.faction_rep)) {
        saveState.player.faction_rep[fac] = (saveState.player.faction_rep[fac] || 0) + Number(delta);
        applied.push(`faction_rep:${fac}:${delta}`);
      }
    }
    for (const [effectKey, faction] of Object.entries({
      rep_empire: 'iron_empire', rep_inquisition: 'solar_inquisition', rep_covenant: 'wild_covenant',
    })) {
      if (typeof effect[effectKey] === 'number') {
        saveState.player.faction_rep[faction] = (saveState.player.faction_rep[faction] || 0) + effect[effectKey];
      }
    }
    if (effect.set_flag) {
      if (typeof effect.set_flag === 'string') {
        saveState.quests.story_flags[effect.set_flag] = true;
      } else if (typeof effect.set_flag === 'object') {
        for (const [k, v] of Object.entries(effect.set_flag)) saveState.quests.story_flags[k] = v;
      }
      applied.push('set_flag');
    }
    if (effect.ending_choice) {
      saveState.quests.story_flags.ending_choice = effect.ending_choice;
      applied.push(`ending_choice:${effect.ending_choice}`);
    }
    if (effect.start_battle) {
      pendingBattleId = effect.start_battle;
      applied.push(`start_battle:${effect.start_battle}`);
    }
    if (effect.give_item) {
      this.progression.addItem(saveState, effect.give_item, effect.qty || 1);
      applied.push(`give_item:${effect.give_item}`);
    }
    if (effect.heal_party) {
      this.progression.healParty(saveState);
      applied.push('heal_party');
    }

    return { applied, pendingBattleId, starterGiven };
  }

  // ==================== QUEST & FLAG TRACKER ====================

  onSceneCompleted(saveState, sceneId) {
    const completed = [];
    for (const q of this.registry.questsById.values()) {
      if (q.completion?.scene_id === sceneId && this.isQuestActive(saveState, q.quest_id)) {
        saveState.quests.story_flags.council_scene_finished = true;
      }
      if (q.scene_id === sceneId && questBattleIds(q).length === 0 && this.completeQuest(saveState, q.quest_id)) {
        completed.push(q.quest_id);
      }
    }
    const unlocked = this.refreshAvailableQuests(saveState, completed);
    return { completed, unlocked };
  }

  onBattleWon(saveState, battleId) {
    const linked = [...this.registry.questsById.values()].filter((q) => questBattleIds(q).includes(battleId));
    if (linked.some((q) => !questTimeMatches(q, saveState.world.in_game_minutes))) {
      return { completed: [], unlocked: [] };
    }
    if (!saveState.world.defeated_battles.includes(battleId)) {
      saveState.world.defeated_battles.push(battleId);
    }
    const completed = [];
    for (const q of linked) {
      if (this.completeQuest(saveState, q.quest_id)) completed.push(q.quest_id);
    }
    const unlocked = this.refreshAvailableQuests(saveState, completed);
    return { completed, unlocked };
  }

  recordStaticLegendaryResult(saveState, zoneId, speciesId, outcome) {
    if (outcome !== 'player' && outcome !== 'captured') return { completed: [], unlocked: [] };
    const trial = [...this.registry.npcTeamsById.values()].find((team) =>
      team.zone_id === zoneId && team.team[0]?.species_id === speciesId
      && ['legendary_trial', 'mythical_boss'].includes(team.battle_type));
    return trial ? this.onBattleWon(saveState, trial.battle_id) : { completed: [], unlocked: [] };
  }

  isQuestActive(saveState, questId) {
    return saveState.quests.active_quest_ids.includes(questId);
  }

  prerequisitesMet(saveState, quest) {
    return (quest.prereq_flags || []).every((flag) => saveState.quests.story_flags[flag] === true);
  }

  canRescue(save, quest) {
    const rescue = quest?.completion?.rescue;
    return Boolean(rescue && save.world.current_zone_id === rescue.zone_id
      && this.isQuestActive(save, quest.quest_id) && this.prerequisitesMet(save, quest)
      && !save.quests.completed_quest_ids.includes(quest.quest_id)
      && !save.quests.story_flags[rescue.safe_flag]);
  }

  secureRescue(save, questId, treatment = false) {
    const quest = this.registry.questsById.get(questId);
    if (!this.canRescue(save, quest)) return false;
    const rescue = quest.completion.rescue;
    if (treatment && !this.progression.consumeItem(save, rescue.treatment_item)) return false;
    save.quests.story_flags[rescue.safe_flag] = true;
    return true;
  }

  canCompleteQuest(saveState, quest) {
    if (!quest || !this.isQuestActive(saveState, quest.quest_id)
      || saveState.quests.completed_quest_ids.includes(quest.quest_id)
      || !this.prerequisitesMet(saveState, quest)) return false;

    const rules = quest.completion || {};
    if (rules.expedition || projectMaterials(saveState, quest, this.registry).some(item => item.owned < item.required)) return false;
    const flags = saveState.quests.story_flags;
    const caught = new Set(saveState.bestiary.caught_species);
    if (!questBattleIds(quest).every((id) => saveState.world.defeated_battles.includes(id))) return false;
    if (rules.flags?.some((flag) => flags[flag] !== true)) return false;
    if (rules.caught_tribes && ![...caught].some((id) => rules.caught_tribes.includes(this.registry.monstersById.get(id)?.tribe))) return false;
    if (rules.fishing_catches && (flags.silver_river_fishing_catches || 0) < rules.fishing_catches) return false;
    if (rules.encounter_species?.some((id) => !saveState.bestiary.seen_species.includes(id))) return false;
    if (rules.complete_bestiary && [...this.registry.monstersById.keys()].some((id) => !caught.has(id))) return false;
    return true;
  }

  recordCapture(saveState, monster, zoneId, method) {
    const flags = saveState.quests.story_flags;
    if (zoneId === 'zone_mistwood_outskirts') flags.binding_tutorial_caught = true;
    const species = this.registry.monstersById.get(monster.species_id);
    if (zoneId === 'zone_silver_river' && String(method).startsWith('fishing')
      && isWaterEncounterSpecies(species)) {
      flags.silver_river_fishing_catches = (Number(flags.silver_river_fishing_catches) || 0) + 1;
    }
  }

  reconcileQuestProgress(saveState) {
    const { story_flags: flags, completed_quest_ids: completed } = saveState.quests;
    if (completed.includes('mq_a2_05_kairen')) flags.monolith_kairen_defeated = true;
    if ([...saveState.party, ...saveState.storage_box].some((monster) => monster.caught_zone_id === 'zone_mistwood_outskirts')) {
      flags.binding_tutorial_caught = true;
    }
    saveState.quests.active_quest_ids = saveState.quests.active_quest_ids.filter((id) => {
      const quest = this.registry.questsById.get(id);
      return quest && !completed.includes(id) && this.prerequisitesMet(saveState, quest);
    });
    // Old builds recorded the capture but did not connect it to the matching trial.
    const caught = new Set(saveState.bestiary.caught_species);
    const defeated = saveState.world.defeated_battles;
    for (const quest of this.registry.questsById.values()) {
      if (quest.quest_type !== 'legendary' || !quest.auto_start || completed.includes(quest.quest_id)) continue;
      for (const battleId of questBattleIds(quest)) {
        const trial = this.registry.npcTeamsById.get(battleId);
        if (['legendary_trial', 'mythical_boss'].includes(trial?.battle_type)
          && caught.has(trial.team[0]?.species_id) && !defeated.includes(battleId)) {
          defeated.push(battleId);
        }
      }
    }
    this.refreshAvailableQuests(saveState);
  }

  getCrestProgress(saveState) {
    const crests = this.registry.raw.quests?.soul_crests || [];
    const completed = new Set(saveState.quests.completed_quest_ids);
    const earned = crests.filter((crest) => completed.has(crest.quest_id));
    return {
      crests, earned,
      master: crests.length === 8 && earned.length === 8,
      bonuses: Object.assign({}, ...earned.map((crest) => crest.bonus)),
    };
  }

  completeQuest(saveState, questId) {
    const q = this.registry.questsById.get(questId);
    if (!this.canCompleteQuest(saveState, q)) return null;
    for (const [id, quantity] of Object.entries(q.completion?.deliver_items || {})) {
      this.progression.consumeItem(saveState, id, quantity);
    }
    saveState.quests.active_quest_ids = saveState.quests.active_quest_ids.filter((id) => id !== questId);
    saveState.quests.completed_quest_ids.push(questId);

    for (const fl of (q.set_flags || [])) {
      saveState.quests.story_flags[fl] = true;
    }
    for (const zid of (q.unlocks_zones || [])) {
      if (!saveState.world.unlocked_zones.includes(zid)) {
        saveState.world.unlocked_zones.push(zid);
      }
    }
    if (q.reward_gold) saveState.player.gold += q.reward_gold;
    for (const it of (q.reward_items || [])) {
      this.progression.addItem(saveState, it, 1);
    }

    // Auto-promote Guild Rank on key story milestones
    if (saveState.quests.story_flags.warden_garen_defeated && saveState.player.guild_rank === 'Bronze') {
      saveState.player.guild_rank = 'Silver';
      saveState.quests.story_flags.guild_rank = 'Silver';
    } else if (saveState.quests.story_flags.monolith3_climax_done && saveState.player.guild_rank === 'Silver') {
      saveState.player.guild_rank = 'Gold';
      saveState.quests.story_flags.guild_rank = 'Gold';
    } else if (saveState.quests.story_flags.unbound_four_cleared && saveState.player.guild_rank === 'Gold') {
      saveState.player.guild_rank = 'Platinum';
      saveState.quests.story_flags.guild_rank = 'Platinum';
    } else if (saveState.quests.story_flags.malkor_final_defeated) {
      saveState.player.guild_rank = 'Sovereign';
      saveState.quests.story_flags.guild_rank = 'Sovereign';
    }

    if (q.act_id && q.act_id > saveState.world.active_act) {
      saveState.world.active_act = q.act_id;
    }
    return q;
  }

  refreshAvailableQuests(saveState, completed = []) {
    const newlyUnlocked = [];
    for (const q of this.registry.questsById.values()) {
      if (saveState.quests.completed_quest_ids.includes(q.quest_id)) continue;
      if (q.quest_type !== 'main' && !q.auto_start) continue;
      if (!this.prerequisitesMet(saveState, q)) continue;
      if (!this.isQuestActive(saveState, q.quest_id)) {
        saveState.quests.active_quest_ids.push(q.quest_id);
        newlyUnlocked.push(q.quest_id);
      }
      if (q.quest_type === 'legendary') {
        for (const [battleId, flag] of Object.entries(q.completion?.battle_flags || {})) {
          if (saveState.world.defeated_battles.includes(battleId)) saveState.quests.story_flags[flag] = true;
        }
        if (this.completeQuest(saveState, q.quest_id)) completed.push(q.quest_id);
      }
    }
    return newlyUnlocked;
  }
}
