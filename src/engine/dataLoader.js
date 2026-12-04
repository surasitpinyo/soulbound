/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Component C6
 * DataLoader & Fast Indexed Registry for all canonical SOULBOUND JSON datasets.
 */

export const DATA_FILES = {
  monsters: 'data/monsters.json',
  monsterCombat: 'data/monster_combat.json',
  typeChart: 'data/type_chart.json',
  abilities: 'data/abilities.json',
  skills: 'data/skills.json',
  items: 'data/items.json',
  worldZones: 'data/world_zones.json',
  wildEncounters: 'data/wild_encounters.json',
  lootTables: 'data/loot_tables.json',
  npcTeams: 'data/npc_teams.json',
  towerFloors: 'data/tower_floors.json',
  progression: 'data/progression.json',
  evolutions: 'data/evolutions.json',
  quests: 'data/quests.json',
  saveSchema: 'data/save_schema.json',
  mapTileset: 'data/map_tileset.json',
  mapIndex: 'data/maps/index.json',
  spriteManifest: 'data/sprite_manifest.json',
  spritePrompts: 'data/sprite_prompts.json',
  audioManifest: 'data/audio_manifest.json',
  dialogue: 'data/dialogue.json',
  battleArenas: 'data/battle_arenas.json',
};

export class SoulboundDataRegistry {
  constructor() {
    this.raw = {};
    this.monstersById = new Map();
    this.combatById = new Map();
    this.skillsById = new Map();
    this.abilitiesById = new Map();
    this.itemsById = new Map();
    this.naturesById = new Map();
    this.progressionById = new Map();
    this.evolutionsBySpecies = new Map();
    this.zonesById = new Map();
    this.encountersByZoneMethod = new Map();
    this.npcTeamsById = new Map();
    this.questsById = new Map();
    this.storyFlagsById = new Map();
    this.tilesById = new Map();
    this.propsById = new Map();
    this.mapsById = new Map();
    this.spritesBySpecies = new Map();
    this.generatedSprites = new Set();
    this.shopsById = new Map();
    this.dropsBySpecies = new Map();
    this.scenesById = new Map();
    this.charactersById = new Map();
    this.typeMatrix = {};
    this.statusesById = new Map();
    this.battleArenasByZone = new Map();
    this.arenaOverridesByMethod = new Map();
    this.loaded = false;
  }

  /**
   * Load all core JSON files over HTTP (browser) or custom async loader function.
   * @param {string} baseUrl - Base path prefix (e.g. './' or '../')
   * @param {(path: string) => Promise<any>} [customFetcher]
   */
  async loadAll(baseUrl = './', customFetcher = null) {
    const fetcher = customFetcher || (async (relPath) => {
      const url = baseUrl.replace(/\/$/, '') + '/' + relPath.replace(/^\//, '');
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`Failed to load ${url}: HTTP ${res.status}`);
      return res.json();
    });

    const keys = Object.keys(DATA_FILES);
    const payloads = await Promise.all(keys.map((k) => fetcher(DATA_FILES[k])));
    const bundle = {};
    keys.forEach((k, i) => { bundle[k] = payloads[i]; });
    this.hydrate(bundle);
    this._baseUrl = baseUrl;
    this._fetcher = fetcher;
    return this;
  }

  /**
   * Hydrate registry synchronously from already-parsed JSON bundle (great for tests / bundled builds).
   */
  hydrate(bundle) {
    this.raw = bundle;

    // 1. Monsters (365 species)
    this.monstersById.clear();
    for (const m of (bundle.monsters || [])) {
      this.monstersById.set(m.species_id, m);
    }

    // 2. Monster Combat (1,237 stage stats + 4,975 learnsets + 3 abilities)
    this.combatById.clear();
    for (const c of (bundle.monsterCombat || [])) {
      this.combatById.set(c.species_id, c);
    }

    // 3. Type Chart (10x10) & 11 Statuses
    this.typeMatrix = (bundle.typeChart && bundle.typeChart.matrix) || {};
    this.statusesById.clear();
    for (const s of ((bundle.typeChart && bundle.typeChart.status_conditions) || [])) {
      this.statusesById.set(s.status_id, s);
    }

    // 4. Abilities (45), Skills (132), Items (90)
    this.abilitiesById.clear();
    for (const a of (bundle.abilities || [])) this.abilitiesById.set(a.ability_id, a);

    this.skillsById.clear();
    for (const sk of (bundle.skills || [])) this.skillsById.set(sk.skill_id, sk);

    this.itemsById.clear();
    for (const it of (bundle.items || [])) this.itemsById.set(it.item_id, it);

    // 5. Natures (25), Progression (365), Evolutions (872)
    this.naturesById.clear();
    for (const n of ((bundle.progression && bundle.progression.natures) || [])) {
      this.naturesById.set(n.nature_id, n);
    }

    this.progressionById.clear();
    for (const p of ((bundle.evolutions && bundle.evolutions.species_progression) || [])) {
      this.progressionById.set(p.species_id, p);
    }

    this.evolutionsBySpecies.clear();
    for (const ev of ((bundle.evolutions && bundle.evolutions.evolutions) || [])) {
      if (!this.evolutionsBySpecies.has(ev.species_id)) {
        this.evolutionsBySpecies.set(ev.species_id, []);
      }
      this.evolutionsBySpecies.get(ev.species_id).push(ev);
    }

    // 6. World Zones (20) & Wild Encounters (769)
    this.zonesById.clear();
    for (const z of (bundle.worldZones || [])) this.zonesById.set(z.zone_id, z);

    this.encountersByZoneMethod.clear();
    for (const enc of (bundle.wildEncounters || [])) {
      const key = `${enc.zone_id}::${enc.encounter_method}`;
      if (!this.encountersByZoneMethod.has(key)) this.encountersByZoneMethod.set(key, []);
      this.encountersByZoneMethod.get(key).push(enc);
    }

    // 7. NPC Teams (32)
    this.npcTeamsById.clear();
    for (const t of (bundle.npcTeams || [])) this.npcTeamsById.set(t.battle_id, t);

    // 8. Quests (33) & Story Flags (26)
    this.questsById.clear();
    for (const q of ((bundle.quests && bundle.quests.quests) || [])) {
      this.questsById.set(q.quest_id, q);
    }
    this.storyFlagsById.clear();
    for (const fl of ((bundle.quests && bundle.quests.story_flags) || [])) {
      this.storyFlagsById.set(fl.flag_id, fl);
    }

    // 9. Tileset (28 tiles, 22 props)
    this.tilesById.clear();
    for (const t of ((bundle.mapTileset && bundle.mapTileset.tiles) || [])) {
      this.tilesById.set(t.id, t);
    }
    this.propsById.clear();
    for (const pr of ((bundle.mapTileset && bundle.mapTileset.props) || [])) {
      this.propsById.set(pr.prop_id, pr);
    }

    // 10. Loot Drops & Shops
    this.dropsBySpecies.clear();
    for (const dr of ((bundle.lootTables && bundle.lootTables.species_drops) || [])) {
      if (!this.dropsBySpecies.has(dr.species_id)) this.dropsBySpecies.set(dr.species_id, []);
      this.dropsBySpecies.get(dr.species_id).push(dr);
    }
    this.shopsById.clear();
    const shopsArr = (bundle.lootTables && (bundle.lootTables.zone_shops || bundle.lootTables.shops || bundle.lootTables.npc_shops)) || [];
    for (const sh of shopsArr) {
      this.shopsById.set(sh.shop_id, sh);
    }

    // 11. Sprite Manifest & Generated Real Style A Set
    this.spritesBySpecies.clear();
    for (const sp of ((bundle.spriteManifest && bundle.spriteManifest.monsters) || [])) {
      this.spritesBySpecies.set(sp.species_id, sp);
    }
    this.generatedSprites.clear();
    for (const f of ((bundle.spritePrompts && bundle.spritePrompts.forms) || [])) {
      if (f.status === 'generated') {
        this.generatedSprites.add(`${f.species_id}_s${f.stage}`);
      }
    }

    // 12. Dialogue Characters & Scenes (Acts 1–5)
    this.charactersById.clear();
    for (const ch of ((bundle.dialogue && bundle.dialogue.characters) || [])) {
      this.charactersById.set(ch.character_id, ch);
    }
    this.scenesById.clear();
    for (const act of ((bundle.dialogue && bundle.dialogue.acts) || [])) {
      for (const sc of (act.scenes || [])) {
        this.scenesById.set(sc.scene_id, { ...sc, act_id: act.act_id });
      }
    }

    // 13. Zone-Matched Battle Arenas & Surface Overrides (20 Zones + 7 Surfaces)
    this.battleArenasByZone.clear();
    for (const ar of ((bundle.battleArenas && bundle.battleArenas.arenas) || [])) {
      this.battleArenasByZone.set(ar.zone_id, ar);
    }
    this.arenaOverridesByMethod.clear();
    for (const ov of ((bundle.battleArenas && bundle.battleArenas.surface_overrides) || [])) {
      this.arenaOverridesByMethod.set(ov.encounter_method, ov);
    }

    this.loaded = true;
    return this;
  }

  /**
   * Resolve the battle arena backdrop & platform config for a given map zone + encounter surface + time of day.
   */
  resolveBattleArena(zoneId, { encounterMethod = null, timeOfDay = 'Day' } = {}) {
    const base = this.battleArenasByZone.get(zoneId)
      || this.battleArenasByZone.get('zone_mistwood_outskirts')
      || {
        arena_id: 'arena_default',
        zone_id: zoneId || 'zone_mistwood_outskirts',
        name: 'Valdoria Battlefield',
        name_th: 'สมรภูมิวัลโดเรีย',
        biome_theme: 'pine_forest',
        horizon_style: 'pine_forest',
        sky_day: ['#1e3a4c', '#355c6b', '#6e9094'],
        sky_night: ['#07111c', '#0f2030', '#1b3648'],
        ground_color: '#1e3a2f',
        ground_accent: '#2f5d47',
        platform_color: '#284b3a',
        platform_border: '#6ee7b7',
        ambient_particles: 'mist',
        ambient_color: '#a7f3d0',
        default_weather: 'Clear',
        bg_image_path: 'assets/backgrounds/battle/zone_mistwood_outskirts.png',
      };

    const isNight = timeOfDay === 'Night' || timeOfDay === 'Midnight';
    const override = encounterMethod ? this.arenaOverridesByMethod.get(encounterMethod) : null;

    return {
      ...base,
      time_of_day: timeOfDay,
      encounter_method: encounterMethod,
      sky: isNight ? (base.sky_night || base.sky_day) : (base.sky_day || base.sky_night),
      ground_color: (override && override.ground_tint) || base.ground_color,
      platform_color: (override && override.platform_color) || base.platform_color,
      platform_border: (override && override.platform_border) || base.platform_border,
      ambient_particles: (override && override.ambient_particles) || base.ambient_particles,
      ambient_color: (override && override.ambient_color) || base.ambient_color,
      surface_label_th: (override && override.surface_label_th) || base.name_th,
    };
  }

  /** Lazy-load one of the 20 full-scale tile maps (`data/maps/zone_*.json`) */
  async loadMap(zoneId) {
    if (this.mapsById.has(zoneId)) return this.mapsById.get(zoneId);
    const relPath = `data/maps/${zoneId}.json`;
    if (!this._fetcher) throw new Error('DataRegistry has no fetcher configured to lazy-load maps.');
    const mapData = await this._fetcher(relPath);
    this.mapsById.set(zoneId, mapData);
    return mapData;
  }

  registerMap(mapData) {
    if (mapData && mapData.zone_id) this.mapsById.set(mapData.zone_id, mapData);
  }

  getStageInfo(speciesId, stage = 1) {
    const sp = this.monstersById.get(speciesId);
    if (!sp) return null;
    return (sp.stages || []).find((s) => Number(s.stage) === Number(stage)) || sp.stages[0] || null;
  }

  getBaseStats(speciesId, stage = 1) {
    const c = this.combatById.get(speciesId);
    if (!c) return null;
    return (c.stage_stats || []).find((s) => Number(s.stage) === Number(stage)) || c.stage_stats[0] || null;
  }

  getTypeMultiplier(attackElement, defenderElements = []) {
    if (!attackElement || attackElement === 'Neutral') return 1.0;
    const row = this.typeMatrix[attackElement];
    if (!row) return 1.0;
    let mult = 1.0;
    for (const defEl of defenderElements) {
      if (row[defEl] !== undefined) mult *= row[defEl];
    }
    return mult;
  }
}
