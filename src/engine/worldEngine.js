/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Component C6
 * WorldEngine: 20-Map Tile Loader, Smooth 60fps Movement, Collision & One-Way Ledges,
 * Bidirectional Warps, Day/Night Clock, Pokémon Wild Encounter + 1/512 Shiny Roller,
 * Chests, NPC Interactions, and Fog of War.
 */

import { rollIsShiny } from './progressionEngine.js';
import { buildEncounterPool, ENCOUNTER_GROUPS } from './encounterRules.js';
import { recordAchievementVisit } from './achievements.js';
import { advanceExpedition } from './townProjects.js';
import { applyHuntChainIvBonus, getHuntChainState } from './huntChain.js';
import { getRelicBonuses } from './soulRelics.js';
import { getLunarBonuses } from './lunarEvents.js';
import { RIFT_EXTRA_SHINY_ROLLS, isZoneRiftActive, maybeApplyRiftAlpha } from './riftOutbreak.js';
import { advanceSoulEggs } from './soulEggs.js';

const UNDERWATER_ZONES = new Set(['zone_abyssal_caverns', 'zone_deep_coral_trench']);
const TILE_BATTLE_SURFACES = { cave_floor: 'cave_floor', sky_overlook: 'sky_ambush', rift_crystal_floor: 'rift_anomaly' };

const DIR_DELTAS = {
  up:    { dx: 0,  dy: -1 },
  down:  { dx: 0,  dy: 1  },
  left:  { dx: -1, dy: 0  },
  right: { dx: 1,  dy: 0  },
};

export class WorldEngine {
  /**
   * @param {import('./dataLoader.js').SoulboundDataRegistry} registry
   * @param {import('./progressionEngine.js').ProgressionEngine} progression
   */
  constructor(registry, progression, rng = Math.random) {
    this.registry = registry;
    this.progression = progression;
    this.rng = rng;

    this.currentMap = null;
    this.player = {
      x: 26,
      y: 15,
      renderX: 26,
      renderY: 15,
      facing: 'down',
      moving: false,
      jumping: false,
      moveFromX: 26,
      moveFromY: 15,
      moveToX: 26,
      moveToY: 15,
      moveProgress: 0,
      moveDuration: 0.16, // seconds per tile (classic crisp RPG walk speed)
      stepCount: 0,
      stepsSinceEncounter: 4, // Grace cooldown so player is never spammed back-to-back!
    };
    this._blockedCache = new Set();
  }

  /** Load & enter a zone map and sync player spawn/position */
  async enterZone(saveState, zoneId, spawnX = null, spawnY = null, facing = null) {
    const mapData = await this.registry.loadMap(zoneId);
    this.currentMap = mapData;
    this._rebuildStaticBlockers(mapData);

    const x = spawnX !== null ? spawnX : (mapData.default_spawn ? mapData.default_spawn.x : 10);
    const y = spawnY !== null ? spawnY : (mapData.default_spawn ? mapData.default_spawn.y : 10);

    this.player.x = x;
    this.player.y = y;
    this.player.renderX = x;
    this.player.renderY = y;
    this.player.moving = false;
    this.player.jumping = false;
    if (facing) this.player.facing = facing;

    saveState.world.current_zone_id = zoneId;
    saveState.world.x = x;
    saveState.world.y = y;
    saveState.world.facing = this.player.facing;
    if (!saveState.world.unlocked_zones.includes(zoneId)) {
      saveState.world.unlocked_zones.push(zoneId);
    }

    this.revealFog(saveState, x, y, 5);
    recordAchievementVisit(saveState, zoneId);
    return mapData;
  }

  /** Precompute solid prop, building, NPC & chest footprints for O(1) collision checks */
  _rebuildStaticBlockers(mapData) {
    this._blockedCache.clear();
    const WALKABLE_DECALS = new Set(['prop_wild_ferns', 'prop_reed_cluster', 'prop_pebble_patch', 'prop_glowing_mushroom']);

    // 1. Buildings: full solid footprint (including roof, walls, and doorway so hero stops cleanly outside the door to interact!)
    for (const b of (mapData.buildings || [])) {
      const bw = Number(b.w || 1);
      const bh = Number(b.h || 1);
      for (let dy = 0; dy < bh; dy++) {
        for (let dx = 0; dx < bw; dx++) {
          this._blockedCache.add(`${b.x + dx},${b.y + dy}`);
        }
      }
    }

    // 2. Solid Props: block full footprint for every non-decal component (trees, boulders, benches, stalls, crates, statues, lanterns, etc.)
    for (const p of (mapData.props || [])) {
      if (WALKABLE_DECALS.has(p.prop_id)) continue;
      const def = this.registry.propsById.get(p.prop_id);
      if (def && def.solid === false) continue;
      const fw = (def && def.footprint && def.footprint[0]) || 1;
      const fh = (def && def.footprint && def.footprint[1]) || 1;
      for (let dy = 0; dy < fh; dy++) {
        for (let dx = 0; dx < fw; dx++) {
          this._blockedCache.add(`${p.x + dx},${p.y + dy}`);
        }
      }
    }

    // 3. NPCs & Treasure Chests
    for (const npc of (mapData.npcs || [])) {
      this._blockedCache.add(`${npc.x},${npc.y}`);
    }
    for (const ch of (mapData.chests || [])) {
      this._blockedCache.add(`${ch.x},${ch.y}`);
    }
  }

  getTileId(x, y) {
    if (!this.currentMap) return 1;
    if (x < 0 || y < 0 || x >= this.currentMap.width || y >= this.currentMap.height) return 1;
    const row = this.currentMap.ground[y];
    return Array.isArray(row) ? row[x] : (row && Array.isArray(row.value) ? row.value[x] : 1);
  }

  getTileDef(x, y) {
    return this.registry.tilesById.get(this.getTileId(x, y)) || null;
  }

  canStepInto(x, y, dir, canSurf = false) {
    if (!this.currentMap) return { ok: false };
    if (x < 0 || y < 0 || x >= this.currentMap.width || y >= this.currentMap.height) {
      return { ok: false, reason: 'out_of_bounds' };
    }
    if (this._blockedCache.has(`${x},${y}`)) {
      return { ok: false, reason: 'object' };
    }
    const tile = this.getTileDef(x, y);
    if (!tile) return { ok: false, reason: 'invalid_tile' };

    // Pokémon-style One-Way South Ledge Jump (tile id 11)
    if (tile.flags && tile.flags.includes('one_way_jump_south')) {
      if (dir === 'down') {
        const landY = y + 1;
        const landTile = this.getTileDef(x, landY);
        if (landTile && landTile.walkable && !this._blockedCache.has(`${x},${landY}`)) {
          return { ok: true, ledgeJump: true, destX: x, destY: landY };
        }
      }
      return { ok: false, reason: 'ledge_blocked' };
    }

    if (tile.flags && tile.flags.includes('water') && canSurf) {
      return { ok: true, surfing: true, destX: x, destY: y };
    }
    if (tile.walkable) return { ok: true, destX: x, destY: y };
    return { ok: false, reason: 'solid_tile' };
  }

  /**
   * Attempt to begin moving 1 tile (or 2 tiles on a ledge jump).
   */
  tryMove(saveState, dir, options = {}) {
    if (this.player.moving || !this.currentMap) return { started: false };
    const delta = DIR_DELTAS[dir];
    if (!delta) return { started: false };

    this.player.facing = dir;
    saveState.world.facing = dir;

    const nx = this.player.x + delta.dx;
    const ny = this.player.y + delta.dy;
    const check = this.canStepInto(nx, ny, dir, Boolean(options.canSurf));
    if (!check.ok) return { started: false, reason: check.reason };

    this.player.moving = true;
    this.player.jumping = Boolean(check.ledgeJump);
    this.player.moveFromX = this.player.x;
    this.player.moveFromY = this.player.y;
    this.player.moveToX = check.destX;
    this.player.moveToY = check.destY;
    this.player.moveProgress = 0;
    this.player.moveDuration = check.ledgeJump ? 0.28 : (options.running ? 0.10 : 0.16);
    return { started: true, jumping: this.player.jumping };
  }

  /**
   * Advance smooth 60fps tile interpolation + in-game clock.
   * Returns a step event object when the player finishes landing on a tile (warp / wild_encounter / none).
   */
  update(dtSeconds, saveState, options = {}) {
    // Advance Day/Night clock (1 real second = 1 in-game minute by default)
    const clockSpeed = options.clockSpeed !== undefined ? options.clockSpeed : 1;
    if (clockSpeed > 0) {
      this._clockAccum = (this._clockAccum || 0) + dtSeconds * clockSpeed;
      if (this._clockAccum >= 1) {
        const mins = Math.floor(this._clockAccum);
        this._clockAccum -= mins;
        const prevMins = Number(saveState.world.in_game_minutes || 0);
        const nextTotal = prevMins + mins;
        if (nextTotal >= 1440) {
          saveState.world.day_count = Number(saveState.world.day_count || 1) + Math.floor(nextTotal / 1440);
        }
        saveState.world.in_game_minutes = nextTotal % 1440;
      }
    }

    if (!this.player.moving) return null;

    this.player.moveProgress += dtSeconds / this.player.moveDuration;
    if (this.player.moveProgress < 1) {
      const t = this.player.moveProgress;
      this.player.renderX = this.player.moveFromX + (this.player.moveToX - this.player.moveFromX) * t;
      this.player.renderY = this.player.moveFromY + (this.player.moveToY - this.player.moveFromY) * t;
      return null;
    }

    // Arrived at target tile
    this.player.moving = false;
    this.player.jumping = false;
    this.player.x = this.player.moveToX;
    this.player.y = this.player.moveToY;
    this.player.renderX = this.player.x;
    this.player.renderY = this.player.y;
    this.player.stepCount += 1;

    saveState.world.x = this.player.x;
    saveState.world.y = this.player.y;
    advanceExpedition(saveState);
    const eggReady = advanceSoulEggs(saveState, 1);
    this.revealFog(saveState, this.player.x, this.player.y, 5);

    // 1. Check Warp Zone trigger
    const warp = this.getWarpAt(this.player.x, this.player.y);
    if (warp) {
      return { type: 'warp', warp };
    }

    // Walking together builds Trust! Every 25 steps: Lead partner +2 Trust, other healthy allies +1 Trust
    this.player.trustStepCounter = (this.player.trustStepCounter || 0) + 1;
    if (this.player.trustStepCounter >= 25 && saveState && Array.isArray(saveState.party)) {
      this.player.trustStepCounter = 0;
      saveState.party.forEach((mon, idx) => {
        if (mon && mon.current_hp > 0) {
          mon.trust = Math.min(255, (mon.trust || 0) + (idx === 0 ? 2 : 1));
        }
      });
    }

    // Repel Ward Incense countdown!
    let repelExpired = false;
    const repelActiveBefore = Number((saveState && saveState.world && saveState.world.repel_steps) || 0);
    if (repelActiveBefore > 0) {
      saveState.world.repel_steps = Math.max(0, repelActiveBefore - 1);
      if (saveState.world.repel_steps === 0) repelExpired = true;
    }

    // 2. Check Wild Encounter tile (with Pokémon-style 3-step grace cooldown & balanced step frequency)
    this.player.stepsSinceEncounter = (this.player.stepsSinceEncounter || 0) + 1;
    const zoneId = this.currentMap.zone_id;
    const tile = this.getTileDef(this.player.x, this.player.y);
    const group = this.getTileEncounterGroup(tile, zoneId);
    if (group && tile.encounter_chance > 0 && this.player.stepsSinceEncounter >= 3) {
      const chance = group === tile.encounter_method
        ? tile.encounter_chance
        : this.registry.tilesById.get(6).encounter_chance;
      if (this.rng() < chance) {
        const chainInfo = getHuntChainState(saveState, zoneId);
        const riftActive = isZoneRiftActive(saveState, zoneId);
        const relicB = getRelicBonuses(saveState);
        const lunarB = getLunarBonuses(saveState, relicB.lunarBonusMult);
        const relicShinyExtra = (relicB.extraShinyRolls || 0)
          + ((relicB.extraShinyChance || 0) > 0 && this.rng() < relicB.extraShinyChance ? 1 : 0);
        const totalShinyRolls = (options.shinyRolls || 1)
          + (chainInfo.extraShinyRolls || 0)
          + (riftActive ? RIFT_EXTRA_SHINY_ROLLS : 0)
          + relicShinyExtra
          + (lunarB.extraShinyRolls || 0);
        const wild = this.rollWildEncounter(
          zoneId,
          group,
          saveState.world.in_game_minutes,
          totalShinyRolls,
          options.shinyOdds,
          lunarB.event
        );
        if (wild) {
          applyHuntChainIvBonus(wild.monster, chainInfo, this.progression, this.rng);
          if (riftActive) {
            const { isAlpha } = maybeApplyRiftAlpha(wild.monster, this.progression, this.rng);
            wild.is_rift_outbreak = true;
            wild.is_rift_alpha = isAlpha;
          }
          // If Repel is active, ward off weaker wild monsters (< lead alive ally's level), while NEVER blocking Shiny, Legendary, or Rift Alpha!
          const leadAlive = (saveState.party || []).find((m) => m && m.current_hp > 0) || (saveState.party || [])[0];
          const leadLv = leadAlive ? Number(leadAlive.level || 1) : 1;
          const repelled = repelActiveBefore > 0
            && !wild.is_shiny
            && !wild.is_rift_alpha
            && wild.rarity !== 'Legendary'
            && Number(wild.monster.level || 1) < leadLv;
          if (!repelled) {
            this.player.stepsSinceEncounter = 0;
            wild.battleSurface = group === 'water' ? 'water_surf' : TILE_BATTLE_SURFACES[tile.key];
            if (wild.battleSurface) {
              wild.arena = this.registry.resolveBattleArena(zoneId, { encounterMethod: wild.battleSurface, timeOfDay: wild.time_of_day });
            }
            if (!saveState.bestiary.seen_species.includes(wild.monster.species_id)) {
              saveState.bestiary.seen_species.push(wild.monster.species_id);
            }
            return { type: 'wild_encounter', encounter: wild, repelExpired };
          }
        }
      }
    }

    return { type: 'step_complete', x: this.player.x, y: this.player.y, repelExpired, eggReady };
  }

  getTimeOfDay(minutes) {
    const m = ((minutes || 0) % 1440 + 1440) % 1440;
    if (m >= 0 && m < 60) return 'Midnight';
    if (m >= 360 && m < 1080) return 'Day';
    return 'Night';
  }

  getWarpAt(x, y) {
    if (!this.currentMap) return null;
    return (this.currentMap.warps || []).find(
      (w) => x >= w.x1 && x <= w.x2 && y >= w.y1 && y <= w.y2
    ) || null;
  }

  /**
   * Story & Safe-Level Danger Gate Check for all 30 zones.
   * Prevents low-level players from stumbling into high-level Act 2-5 regions before they are ready,
   * guiding natural story progression with clear in-world reasons!
   */
  checkZoneAccess(saveState, targetZoneId) {
    const z = this.registry.zonesById.get(targetZoneId);
    if (!z) return { allowed: true };

    const flags = (saveState && saveState.quests && saveState.quests.story_flags) || {};
    const party = (saveState && saveState.party) || [];
    const maxPartyLv = party.reduce((mx, m) => Math.max(mx, Number(m.level || 1)), 1);
    const caughtCount = (saveState && saveState.bestiary && saveState.bestiary.caught_species ? saveState.bestiary.caught_species.length : 0);
    const tod = this.getTimeOfDay(saveState && saveState.world ? saveState.world.in_game_minutes : 540);

    // Always allow returning to safe starter town & Act 1 starter routes
    if (['zone_border_town', 'zone_mistwood_outskirts', 'zone_mistwood_meadow'].includes(targetZoneId)) {
      return { allowed: true };
    }

    // Act 1 Mid: Silver River & Silver Falls Basin (Lv.7-13)
    if (targetZoneId === 'zone_silver_river' || targetZoneId === 'zone_silver_falls_basin') {
      const hasBound = Boolean(flags.binding_tutorial_done) || caughtCount >= 2;
      if (!hasBound || maxPartyLv < 6) {
        return {
          allowed: false,
          title: '⚠️ เขตน้ำเชี่ยวอันตรายเกินไป!',
          reason: `อสูรใน "${z.name_th}" มีระดับ Lv.${z.min_level}–${z.max_level} ซึ่งดุร้ายเกินกว่าทีมตอนนี้จะรับมือไหว!\n• เงื่อนไข: จับอสูรป่าอย่างน้อย 1 ตัวในชายป่าสนหมอก (ตอนนี้ ${caughtCount >= 2 ? '✅ ผ่านแล้ว' : '⬜ ยังไม่จับเพิ่ม'}) และฝึกคู่หูให้ถึง Lv.6 (ตอนนี้ Lv.${maxPartyLv})`,
          minLevel: 6,
        };
      }
      return { allowed: true };
    }

    // Act 1 Dungeon: Inner Mistwood & Stone Gate (Lv.6-10)
    if (targetZoneId === 'zone_mistwood_depths') {
      if (!flags.maren_pen_unlocked || maxPartyLv < 6) {
        return {
          allowed: false,
          title: '🌫️ หมอกอาถรรพ์ป่าสนหมอกชั้นใน!',
          reason: `ด่านหินโบราณใน "${z.name_th}" (Lv.${z.min_level}–${z.max_level}) เต็มไปด้วยอสูรคลุ้มคลั่งและบททดสอบของกาเรน!\n• เงื่อนไข: แวะพบป้ามาเรนที่โรงสมุนไพรเมืองชายแดน (${flags.maren_pen_unlocked ? '✅ ผ่านแล้ว' : '⬜ ยังไม่พบ'}) และฝึกทีมให้ถึง Lv.6 (ตอนนี้ Lv.${maxPartyLv})`,
          minLevel: 6,
        };
      }
      return { allowed: true };
    }

    // Act 2 Three Faction Regions & Reserves (Lv.16-28)
    if (['zone_iron_highlands', 'zone_iron_caldera', 'zone_solar_plains', 'zone_zephyr_sun_cliffs', 'zone_sacred_covenant_woods', 'zone_luminous_spore_glade'].includes(targetZoneId)) {
      if (!flags.act1_cursed_pin_found || maxPartyLv < 13) {
        return {
          allowed: false,
          title: '🚧 ด่านพรมแดนองก์ที่ 2 ยังไม่เปิดผ่าน!',
          reason: `พื้นที่ "${z.name_th}" (Lv.${z.min_level}–${z.max_level}) อันตรายเกินไปสำหรับนักผูกวิญญาณหน้าใหม่!\n• เงื่อนไข: ผ่านบททดสอบกาเรนและปราบบอสหมุดเหล็กต้องสาปในป่าสนหมอกชั้นใน (${flags.act1_cursed_pin_found ? '✅ ผ่านแล้ว' : '⬜ ยังไม่ผ่าน'}) และมีอสูรอย่างน้อย Lv.13 (ตอนนี้ Lv.${maxPartyLv})`,
          minLevel: 13,
        };
      }
      return { allowed: true };
    }

    // Always let players leave the observatory, even if they changed teams inside.
    if (targetZoneId === 'zone_monolith_3_spire' && saveState?.world?.current_zone_id === 'zone_astral_observatory') {
      return { allowed: true };
    }

    // Act 2 Climax: Monolith III Spire (Lv.26-33)
    if (targetZoneId === 'zone_monolith_3_spire') {
      const champsDone = Boolean(flags.champ_valen_defeated && flags.champ_aurelia_defeated && flags.champ_sylva_defeated);
      if (!champsDone || maxPartyLv < 24) {
        return {
          allowed: false,
          title: '⚡ ม่านพลังเสาหลักมานาปิดผนึกทางเข้า!',
          reason: `หอคอยเสาหลักต้นที่ 3 (Lv.${z.min_level}–${z.max_level}) ถูกห้อมล้อมด้วยคลื่นมานาคลุ้มคลั่ง!\n• เงื่อนไข: เอาชนะแชมเปี้ยนทั้ง 3 ขั้วอำนาจ (วาเลน/ออเรเลีย/ซิลวา: ${champsDone ? '✅ ครบแล้ว' : '⬜ ยังไม่ครบ'}) และฝึกทีมให้ถึง Lv.24 (ตอนนี้ Lv.${maxPartyLv})`,
          minLevel: 24,
        };
      }
      return { allowed: true };
    }

    // Act 3 Desert & Necropolis (Lv.33-46)
    if (['zone_obsidian_desert', 'zone_scorpion_oasis_canyon', 'zone_ancients_necropolis'].includes(targetZoneId)) {
      const reqLv = targetZoneId === 'zone_ancients_necropolis' ? 37 : 31;
      if (!flags.monolith3_climax_done || maxPartyLv < reqLv) {
        return {
          allowed: false,
          title: '🌪️ พายุเถ้าออบซิเดียนอันตรายเกินไป!',
          reason: `พื้นที่ "${z.name_th}" (Lv.${z.min_level}–${z.max_level}) มีอสูรระดับสูงที่อาจทำลายทีมได้ในพริบตา!\n• เงื่อนไข: ผ่านเหตุการณ์หอคอยเสาหลักต้นที่ 3 (${flags.monolith3_climax_done ? '✅ ผ่านแล้ว' : '⬜ ยังไม่ผ่าน'}) และมีอสูรอย่างน้อย Lv.${reqLv} (ตอนนี้ Lv.${maxPartyLv})`,
          minLevel: reqLv,
        };
      }
      return { allowed: true };
    }

    // Act 3 Secret Pillar Sanctums & Reserves (Lv.43-52)
    if (['zone_frost_pillar_valley', 'zone_glacier_crystal_shelf', 'zone_nocturne_mire', 'zone_eclipse_willow_fen', 'zone_sunfire_sanctum', 'zone_abyssal_caverns'].includes(targetZoneId)) {
      if (maxPartyLv < 39) {
        return {
          allowed: false,
          title: '❄️ แรงกดดันเสาหลักบรรพกาลรุนแรงเกินไป!',
          reason: `"${z.name_th}" เป็นเขตผู้พิทักษ์เสาหลัก (Lv.${z.min_level}–${z.max_level}) อสูรในทีมยังไม่แกร่งพอจะต้านทานแรงกดดันมานา!\n• เงื่อนไข: ฝึกอสูรในทีมให้ถึงอย่างน้อย Lv.39 (ตอนนี้ Lv.${maxPartyLv})`,
          minLevel: 39,
        };
      }
      return { allowed: true };
    }

    // Act 4 Deep Trench, Abyssal Spire & Core Chasm (Lv.48-65)
    if (targetZoneId === 'zone_deep_coral_trench' && maxPartyLv < 45) {
      return {
        allowed: false,
        title: '🌊 แรงดันทะเลลึกอันตรายเกินไป!',
        reason: `"${z.name_th}" (Lv.${z.min_level}–${z.max_level}) อยู่ลึกลงไปใต้สมุทร ควรมีอสูรอย่างน้อย Lv.45 ก่อนดำลงไป (ตอนนี้ Lv.${maxPartyLv})`,
        minLevel: 45,
      };
    }
    if (targetZoneId === 'zone_abyssal_spire_rim' || targetZoneId === 'zone_core_chasm') {
      const reqLv = targetZoneId === 'zone_core_chasm' ? 54 : 49;
      if (!flags.unbound_four_cleared || maxPartyLv < reqLv) {
        return {
          allowed: false,
          title: '🔥 เขตรอยแยกแกนโลกต้องห้าม!',
          reason: `พลังงานรอยแยกใน "${z.name_th}" (Lv.${z.min_level}–${z.max_level}) รุนแรงระดับทำลายล้าง!\n• เงื่อนไข: ผ่านด่าน 4 จตุรเทพแห่งสุสานบรรพกาล (${flags.unbound_four_cleared ? '✅ ผ่านแล้ว' : '⬜ ยังไม่ผ่าน'}) และมีอสูรอย่างน้อย Lv.${reqLv} (ตอนนี้ Lv.${maxPartyLv})`,
          minLevel: reqLv,
        };
      }
      return { allowed: true };
    }

    if (targetZoneId === 'zone_astral_observatory' && maxPartyLv < z.min_level) {
      return {
        allowed: false,
        title: `🔒 หอดูดาวจักรกลดารา: ต้องมีอสูร Lv.${z.min_level} ขึ้นไป`,
        reason: `ต้องมีอสูรอย่างน้อย 1 ตัวในทีมที่มี Lv.${z.min_level} ขึ้นไปก่อนเข้าหอดูดาว (ระดับสูงสุดในทีมตอนนี้ Lv.${maxPartyLv})`,
        minLevel: z.min_level,
      };
    }

    // Act 5 Endgame Port, Uncharted Wilds, Safari Isle, Rift Depths & Midnight Moon Tower
    if (['zone_western_port', 'zone_uncharted_wilds', 'zone_valdoria_safari_isle', 'zone_dimensional_rift_depths', 'zone_forgotten_moon_tower'].includes(targetZoneId)) {
      const reqLv = targetZoneId === 'zone_forgotten_moon_tower' ? 66 : (targetZoneId === 'zone_dimensional_rift_depths' ? 64 : 58);
      if (!flags.malkor_final_defeated || maxPartyLv < reqLv) {
        return {
          allowed: false,
          title: '⚓ เขตทวีปตะวันตกยังไม่เปิดน่านน้ำ!',
          reason: `"${z.name_th}" เป็นเขตระดับสูงสุด (Lv.${z.min_level}–${z.max_level})!\n• เงื่อนไข: พิชิตศึกตัดสินมัลคอร์ในองก์ 4 (${flags.malkor_final_defeated ? '✅ ผ่านแล้ว' : '⬜ ยังไม่ผ่าน'}) และฝึกทีมให้ถึง Lv.${reqLv} (ตอนนี้ Lv.${maxPartyLv})`,
          minLevel: reqLv,
        };
      }
      if (targetZoneId === 'zone_forgotten_moon_tower' && tod !== 'Midnight') {
        return {
          allowed: false,
          title: '🌙 ประตูหอคอยจันทราปิดสนิท!',
          reason: 'หอคอยจันทราที่ถูกลืมจะเปิดเผยทางเข้าเฉพาะยามเที่ยงคืน (00:00–00:59) เท่านั้น! (เวลาปัจจุบันยังไม่ถึงเที่ยงคืน)',
          waitFor: 'Midnight',
          minLevel: reqLv,
        };
      }
    }

    return { allowed: true };
  }

  /**
   * Interact with the tile directly in front of the player (NPC, Chest, Campfire, Fishing Pier, Interactive Prop).
   */
  interactFront(saveState) {
    if (!this.currentMap) return null;
    const d = DIR_DELTAS[this.player.facing] || DIR_DELTAS.down;
    const fx = this.player.x + d.dx;
    const fy = this.player.y + d.dy;

    // 1. NPC
    const npc = (this.currentMap.npcs || []).find((n) => n.x === fx && n.y === fy);
    if (npc) return { type: 'npc', npc };

    // 2. Treasure Chest
    const chest = (this.currentMap.chests || []).find((c) => c.x === fx && c.y === fy);
    if (chest) {
      if (saveState.world.opened_chests.includes(chest.chest_id)) {
        return { type: 'chest_empty', chest };
      }
      saveState.world.opened_chests.push(chest.chest_id);
      if (chest.item_id) this.progression.addItem(saveState, chest.item_id, chest.qty || 1);
      if (chest.gold) saveState.player.gold += chest.gold;
      return { type: 'chest_opened', chest };
    }

    // 3. Interactive Prop (Campfire heal, Ritual Altar, Bounty Board, Cursed Pin, Signpost)
    const prop = (this.currentMap.props || []).find((p) => {
      const def = this.registry.propsById.get(p.prop_id);
      if (!def || !def.interactable) return false;
      const fw = (def.footprint && def.footprint[0]) || 1;
      const fh = (def.footprint && def.footprint[1]) || 1;
      return fx >= p.x && fx < p.x + fw && fy >= p.y && fy < p.y + fh;
    });
    if (prop) {
      const def = this.registry.propsById.get(prop.prop_id);
      if (prop.prop_id === 'prop_campfire') {
        this.progression.healParty(saveState);
        return { type: 'campfire_heal', prop, def };
      }
      return { type: 'prop', prop, def };
    }

    // 4. Fishing (facing water tile from land/pier)
    const frontTile = this.getTileDef(fx, fy);
    if (frontTile && frontTile.flags && frontTile.flags.includes('fishable')) {
      return { type: 'water_facing', x: fx, y: fy };
    }

    return null;
  }

  getTileEncounterGroup(tile, zoneId) {
    const method = tile?.encounter_method;
    if (!ENCOUNTER_GROUPS[method]) return null;
    return UNDERWATER_ZONES.has(zoneId) ? 'water' : method;
  }

  getWildEncounterPool(zoneId, group, inGameMinutes = 540) {
    if (!ENCOUNTER_GROUPS[group]) return [];
    const rows = this.registry.encountersByZoneMethod.get(`${zoneId}::${group}`) || [];
    return buildEncounterPool(rows, this.registry.monstersById, this.getTimeOfDay(inGameMinutes));
  }

  /** Return human-readable Thai info about the exact ground tile the player is standing on right now. */
  getStandingTileInfo(saveState = null) {
    const tile = this.getTileDef(this.player.x, this.player.y);
    const zoneId = (this.currentMap && this.currentMap.zone_id) || (saveState && saveState.world && saveState.world.current_zone_id) || null;
    const group = this.getTileEncounterGroup(tile, zoneId);
    if (group) {
      const pool = this.getWildEncounterPool(zoneId, group, saveState?.world?.in_game_minutes);
      return {
        isEncounterTile: true,
        method: group,
        ...ENCOUNTER_GROUPS[group],
        speciesCount: pool.length,
      };
    }
    return {
      isEncounterTile: false,
      method: null,
      icon: '🛡️',
      label: 'ทางเดินปลอดภัย',
      color: '#94a3b8',
      speciesCount: 0,
      habitatName: null,
    };
  }

  rollEncounterLevel(encounter, fallbackLevel = 3) {
    const min = Number(encounter?.min_level ?? fallbackLevel);
    const max = Number(encounter?.max_level ?? min);
    return min + Math.floor(this.rng() * (max - min + 1));
  }

  /** Roll a species from the group, then pick its available stage and level. */
  rollWildEncounter(zoneId, method, inGameMinutes = 540, shinyRolls = 1, shinyOdds, lunarEvent = null) {
    const pool = this.getWildEncounterPool(zoneId, method, inGameMinutes);
    if (pool.length === 0) return null;
    const tod = this.getTimeOfDay(inGameMinutes);

    // Safe lunar night weighting (Blood Moon / Aurora Night): favors matching elements/tribes 1.6x with safe fallback
    let weightedPool = pool;
    if (lunarEvent && (Array.isArray(lunarEvent.favoredElements) || Array.isArray(lunarEvent.favoredTribes))) {
      const favEl = lunarEvent.favoredElements || [];
      const favTr = lunarEvent.favoredTribes || [];
      let sum = 0;
      const tmp = pool.map((entry) => {
        const sp = this.registry.monstersById.get(String(entry.species_id));
        const match = sp && (
          favTr.includes(sp.tribe) ||
          (Array.isArray(sp.elements) && sp.elements.some((e) => favEl.includes(e)))
        );
        const p = (Number(entry.probability) || 0) * (match ? 1.6 : 1.0);
        sum += p;
        return { ...entry, _lp: p };
      });
      if (sum > 0) {
        weightedPool = tmp.map((e) => ({ ...e, probability: e._lp / sum }));
      }
    }

    let speciesRoll = this.rng();
    let selected = weightedPool[weightedPool.length - 1];
    for (const entry of weightedPool) {
      speciesRoll -= entry.probability;
      if (speciesRoll < 0) { selected = entry; break; }
    }
    const totalWeight = selected.rows.reduce((acc, e) => acc + Number(e.encounter_rate || 1), 0);
    let roll = this.rng() * totalWeight;
    let picked = selected.rows[selected.rows.length - 1];
    for (const row of selected.rows) {
      roll -= Number(row.encounter_rate || 1);
      if (roll < 0) { picked = row; break; }
    }

    const level = this.rollEncounterLevel(picked);
    const isShiny = rollIsShiny(this.rng, shinyRolls, shinyOdds);
    const rarity = selected.rarity;

    const monster = this.progression.createMonsterInstance(picked.species_id, {
      stage: Number(picked.stage || 1),
      level,
      is_shiny: isShiny,
      caught_zone_id: zoneId,
    });

    // Rarity IV Perks: Legendary (3 IVs 27-31), Ultra Rare (2 IVs 26-31), Epic (1 IV 24-31)!
    const highIvCount = rarity === 'Legendary' ? 3 : (rarity === 'Ultra Rare' ? 2 : (rarity === 'Epic' ? 1 : 0));
    const minIvFloor = rarity === 'Legendary' ? 27 : (rarity === 'Ultra Rare' ? 26 : 24);
    if (highIvCount > 0 && monster && monster.ivs) {
      const statKeys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
      for (let k = statKeys.length - 1; k > 0; k--) {
        const j = Math.floor(this.rng() * (k + 1));
        const tmp = statKeys[k]; statKeys[k] = statKeys[j]; statKeys[j] = tmp;
      }
      for (let i = 0; i < highIvCount; i++) {
        const sk = statKeys[i];
        monster.ivs[sk] = Math.max(monster.ivs[sk] || 0, minIvFloor + Math.floor(this.rng() * (32 - minIvFloor)));
      }
      const newStats = this.progression.calculateStats(monster);
      monster.current_hp = newStats.hp;
    }

    const spriteSpec = this.registry.spritesBySpecies.get(picked.species_id);
    const arena = this.registry.resolveBattleArena(zoneId, { encounterMethod: method, timeOfDay: tod });
    return {
      zone_id: zoneId,
      method,
      time_of_day: tod,
      arena,
      is_shiny: isShiny,
      rarity,
      is_rare: rarity === 'Ultra Rare' || rarity === 'Legendary',
      shiny_theme: spriteSpec ? spriteSpec.shiny_theme : 'Alabaster-Gold',
      shiny_sparkle_color: spriteSpec ? spriteSpec.shiny_sparkle_color : '#fde047',
      monster,
      row: picked,
    };
  }

  /**
   * Build the complete battle backdrop + weather + time context for the player's current map zone.
   */
  getCurrentBattleContext(saveState, encounterMethod = null) {
    const zoneId = (this.currentMap && this.currentMap.zone_id)
      || (saveState && saveState.world && saveState.world.current_zone_id)
      || 'zone_mistwood_outskirts';
    const mins = (saveState && saveState.world && saveState.world.in_game_minutes) ?? 540;
    const tod = this.getTimeOfDay(mins);
    const zone = this.registry.zonesById.get(zoneId);
    const arena = this.registry.resolveBattleArena(zoneId, { encounterMethod, timeOfDay: tod });
    const defaultWeather = (zone && zone.weather_default && zone.weather_default !== 'Clear')
      ? zone.weather_default
      : null;
    const isNightOrRift = tod === 'Night' || tod === 'Midnight'
      || encounterMethod === 'rift_anomaly'
      || zoneId === 'zone_dimensional_rift_depths'
      || zoneId === 'zone_core_chasm'
      || zoneId === 'zone_forgotten_moon_tower';
    return {
      zone_id: zoneId,
      encounter_method: encounterMethod,
      time_of_day: tod,
      is_night_or_rift: isNightOrRift,
      weather: defaultWeather,
      arena,
    };
  }

  /** Reveal Fog of War circle around (cx, cy) and store compact tile indices in saveState */
  revealFog(saveState, cx, cy, radius = 5) {
    if (!this.currentMap || !saveState.settings.fog_of_war) return;
    const zid = this.currentMap.zone_id;
    if (!saveState.world.explored_tiles[zid]) saveState.world.explored_tiles[zid] = [];
    const seen = new Set(saveState.world.explored_tiles[zid]);
    const w = this.currentMap.width;
    const h = this.currentMap.height;
    const r2 = radius * radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx >= 0 && ty >= 0 && tx < w && ty < h) {
          seen.add(ty * w + tx);
        }
      }
    }
    saveState.world.explored_tiles[zid] = Array.from(seen);
  }
}
