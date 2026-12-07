/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Live Corner Minimap & Interactive 30-Zone World Map
 *
 * Provides:
 *  1. Local Zone Minimap (cached 1:1 terrain preview + chests + NPCs + pulsing warp exits + player dot)
 *  2. Mini World Map (compact 30-zone Valdoria overview with pulsing "YOU ARE HERE" beacon)
 *  3. Full Interactive World Map Modal (click any zone to inspect Lv band, lock reason, connections & Fast Travel!)
 */

import { escapeHtml, RARITY_META, renderRarityBadge } from './uiComponents.js';
import { questBattleIds } from '../engine/storyEngine.js';
import { ENCOUNTER_GROUPS } from '../engine/encounterRules.js';
import { getExpedition, projectMaterials } from '../engine/townProjects.js';

// Clean, non-overlapping 2D layout (normalized 0..100 coords) grouped by Act & matching compass directions!
export const WORLD_MAP_LAYOUT = {
  // === ACT 5: Western Continent & Seas (Left) ===
  zone_uncharted_wilds:          { x: 6,  y: 52, short: 'ดินแดนไร้แผนที่',     act: 5 },
  zone_dimensional_rift_depths:  { x: 10, y: 26, short: 'ก้นบึ้งรอยแยก',       act: 5 },
  zone_valdoria_safari_isle:     { x: 6,  y: 78, short: 'เกาะซาฟารี',          act: 5 },
  zone_western_port:             { x: 15, y: 52, short: 'ท่าเรือตะวันตก',      act: 5 },
  zone_forgotten_moon_tower:     { x: 16, y: 78, short: 'หอคอยจันทรา',         act: 5 },
  zone_deep_coral_trench:        { x: 22, y: 26, short: 'ร่องปะการังลึก',      act: 4 },
  zone_abyssal_caverns:          { x: 23, y: 46, short: 'ถ้ำทะเลลึก',          act: 3 },

  // === ACT 1: Mistwood & Silver River (Center-Left) ===
  zone_silver_river:             { x: 31, y: 43, short: 'แม่น้ำเงิน',          act: 1 },
  zone_silver_falls_basin:       { x: 29, y: 68, short: 'แอ่งน้ำตกเงิน',       act: 1 },
  zone_border_town:              { x: 36, y: 54, short: 'เมืองชายแดน',         act: 1 },
  zone_covenant_tower:           { x: 36, y: 68, short: 'หอคอยพันธสัญญา',     act: 1 },
  zone_mistwood_outskirts:       { x: 45, y: 54, short: 'ชายป่าสนหมอก',        act: 1 },
  zone_mistwood_meadow:          { x: 45, y: 74, short: 'ทุ่งดอกไม้ป่าสน',     act: 1 },
  zone_mistwood_depths:          { x: 54, y: 54, short: 'ป่าสนหมอกชั้นใน',     act: 1 },

  // === ACT 2: Three Factions & Monolith Spire (Center) ===
  zone_glacier_crystal_shelf:    { x: 46, y: 18, short: 'ธารน้ำแข็งผลึก',      act: 3 },
  zone_frost_pillar_valley:      { x: 58, y: 22, short: 'หุบเขาเหมันต์',       act: 3 },
  zone_iron_highlands:           { x: 63, y: 54, short: 'ที่ราบสูงเหล็ก',      act: 2 },
  zone_iron_caldera:             { x: 61, y: 74, short: 'แอ่งหลอมละลาย',       act: 2 },
  zone_monolith_3_spire:         { x: 70, y: 26, short: 'หอคอยเสาหลัก 3',      act: 2 },
  zone_solar_plains:             { x: 73, y: 54, short: 'ทุ่งสุริยัน',         act: 2 },
  zone_zephyr_sun_cliffs:        { x: 73, y: 72, short: 'ผาตะวันสายลม',        act: 2 },
  zone_sunfire_sanctum:          { x: 80, y: 16, short: 'วิหารเพลิงสุริยัน',   act: 3 },
  zone_sacred_covenant_woods:    { x: 83, y: 40, short: 'ป่าศักดิ์สิทธิ์',      act: 2 },
  zone_luminous_spore_glade:     { x: 85, y: 58, short: 'ทุ่งสปอร์เรืองแสง',   act: 2 },
  zone_nocturne_mire:            { x: 92, y: 34, short: 'บึงราตรี',            act: 3 },
  zone_eclipse_willow_fen:       { x: 93, y: 16, short: 'บึงหลิวจันทรคราส',    act: 3 },

  // === ACT 3 & ACT 4: Obsidian Desert, Necropolis & Core Chasm (Bottom-Right) ===
  zone_obsidian_desert:          { x: 78, y: 84, short: 'ทะเลทรายออบซิเดียน',  act: 3 },
  zone_scorpion_oasis_canyon:    { x: 66, y: 90, short: 'หุบเขาโอเอซิส',       act: 3 },
  zone_ancients_necropolis:      { x: 88, y: 84, short: 'สุสานบรรพกาล',        act: 3 },
  zone_abyssal_spire_rim:        { x: 94, y: 70, short: 'ขอบเหวหอคอยลึก',      act: 4 },
  zone_core_chasm:               { x: 94, y: 92, short: 'รอยแยกแกนโลก',        act: 4 },

  // === 8 NEW EXPANSION ZONES (v1.7.0) ===
  zone_whispering_bramble:       { x: 54, y: 72, short: 'หุบเขาหนามกระซิบ',    act: 1 },
  zone_clockwork_foundry:        { x: 56, y: 86, short: 'โรงหลอมจักรกล',       act: 2 },
  zone_emerald_canopy_ridge:     { x: 85, y: 70, short: 'สันเขาเรือนยอด',      act: 2 },
  zone_sunbaked_mesa:            { x: 66, y: 96, short: 'ผาทรายแดง',           act: 3 },
  zone_catacomb_crypts:          { x: 84, y: 95, short: 'สุสานใต้ดิน',         act: 3 },
  zone_sunken_kelp_grotto:       { x: 32, y: 24, short: 'ถ้ำสาหร่ายลึก',       act: 4 },
  zone_astral_observatory:       { x: 70, y: 11, short: 'หอดูดาวดารา',         act: 5 },
  zone_primordial_highlands:     { x: 6,  y: 93, short: 'ที่ราบสูงบรรพกาล',    act: 5 },
};

const ACT_REGIONS = [
  { x: 2,  y: 12, w: 23, h: 78, label: 'องก์ 5: ทวีปตะวันตก',      fill: 'rgba(14,116,144,0.16)', stroke: 'rgba(56,189,248,0.32)' },
  { x: 26, y: 28, w: 31, h: 54, label: 'องก์ 1: ป่าสนหมอก',        fill: 'rgba(22,101,52,0.18)',  stroke: 'rgba(74,222,128,0.34)' },
  { x: 58, y: 10, w: 38, h: 55, label: 'องก์ 2–3: สามขั้ว & เสาหลัก', fill: 'rgba(146,64,14,0.15)', stroke: 'rgba(251,191,36,0.30)' },
  { x: 60, y: 66, w: 38, h: 31, label: 'องก์ 3–4: ทะเลทราย & แกนโลก', fill: 'rgba(88,28,135,0.18)', stroke: 'rgba(192,132,252,0.34)' },
];

function tileMiniColor(tid, biome) {
  if (tid === 6) return '#1d4ed8';
  if (tid === 23) return '#0284c7';
  if (tid === 2 || tid === 7) return '#b08968';
  if (tid === 3 || tid === 8 || tid === 9 || tid === 10) return '#94a3b8';
  if (tid === 4) return '#16a34a';
  if (tid === 5) return '#7e22ce';
  if (tid === 15) return '#facc15';
  if (tid === 1 || tid === 24 || tid === 25 || tid === 26 || tid === 13) return '#0f172a';
  if (tid === 19) return '#cbd5e1';
  if (tid === 20) return '#44403c';
  if (tid === 21) return '#4d5738';
  if (tid === 22) return '#d946ef';
  if (tid === 18) return '#38bdf8';
  if (tid === 12) return '#3b5575';
  if (tid === 17) return '#64748b';
  if (biome === 'frost_valley') return '#94a3b8';
  if (biome === 'obsidian_desert') return '#3f3f46';
  if (biome === 'solar_plains') return '#65a30d';
  return '#2d6a4f';
}

export class MinimapAndWorldMap {
  constructor(registry, worldEngine) {
    this.registry = registry;
    this.world = worldEngine;
    this._localCacheZone = null;
    this._localCacheCanvas = null;
    this.selectedZoneId = null;
  }

  _getLocalTerrainCanvas(map) {
    if (this._localCacheZone === map.zone_id && this._localCacheCanvas) {
      return this._localCacheCanvas;
    }
    const cv = document.createElement('canvas');
    cv.width = map.width;
    cv.height = map.height;
    const g = cv.getContext('2d');
    for (let y = 0; y < map.height; y++) {
      const row = Array.isArray(map.ground[y]) ? map.ground[y] : (map.ground[y]?.value || []);
      for (let x = 0; x < map.width; x++) {
        g.fillStyle = tileMiniColor(row[x] ?? 0, map.biome);
        g.fillRect(x, y, 1, 1);
      }
    }
    this._localCacheZone = map.zone_id;
    this._localCacheCanvas = cv;
    return cv;
  }

  /** Dynamic Thai legend of encounter tiles actually present on this local map! */
  getMapTileLegend(map) {
    if (!map || !Array.isArray(map.ground)) return '🟡 คุณ · 🟨 วาร์ป · 🟧 หีบ';
    const seen = new Set();
    for (let y = 0; y < map.height; y++) {
      const row = Array.isArray(map.ground[y]) ? map.ground[y] : (map.ground[y]?.value || []);
      for (let x = 0; x < map.width; x++) seen.add(Number(row[x] ?? 0));
    }
    const tags = [];
    if (seen.has(4)) tags.push('🟩 หญ้าสูง');
    if (seen.has(5)) tags.push('🟪 ป่ามืด');
    if (seen.has(12)) tags.push('🟦 พื้นถ้ำ');
    if (seen.has(18)) tags.push('🩵 หน้าผา');
    if (seen.has(22)) tags.push('🩷 รอยแยก');
    if (seen.has(6) || seen.has(23)) tags.push('🎣 น้ำ');
    tags.push('🟨 วาร์ป');
    return tags.join(' · ');
  }

  /** Shortest zone-to-zone route across all 30 Valdoria zones via BFS */
  findZonePath(fromZoneId, toZoneId, saveState = null) {
    if (!fromZoneId || !toZoneId) return [];
    if (fromZoneId === toZoneId) return [fromZoneId];
    const search = (canEnter) => {
      const visited = new Set([fromZoneId]);
      const queue = [[fromZoneId]];
      for (let i = 0; i < queue.length; i++) {
        const path = queue[i];
        const zone = this.registry.zonesById.get(path[path.length - 1]);
        for (const next of zone?.connected_zones || []) {
          if (visited.has(next) || !canEnter(next)) continue;
          const nextPath = [...path, next];
          if (next === toZoneId) return nextPath;
          visited.add(next);
          queue.push(nextPath);
        }
      }
      return [];
    };
    if (saveState && this.world) {
      const accessible = search((id) => this.world.checkZoneAccess(saveState, id).allowed);
      if (accessible.length) return accessible;
    }
    return search(() => true);
  }

  /**
   * Compute live Quest GPS Waypoint (exact tile (tx, ty) in current map + human-readable Thai instruction + multi-zone route!).
   */
  computeQuestGuide(questId, currentMap, player, saveState) {
    if (!questId || !currentMap || !saveState) return null;
    const q = this.registry.questsById.get(questId);
    if (!q) return null;

    const curZid = saveState.world.current_zone_id;
    const pendingBattles = questBattleIds(q).filter((id) => !saveState.world.defeated_battles.includes(id));
    const pending = pendingBattles.map((id) => this.registry.npcTeamsById.get(id)).filter(Boolean);
    const nextBattle = pending.find((battle) => battle.zone_id === curZid) || pending[0];
    const supply = projectMaterials(saveState, q, this.registry).find(item =>
      item.owned < item.required && item.source && !saveState.world.opened_chests.includes(item.source.chest_id));
    const projectActive = saveState.quests.active_quest_ids.includes(q.quest_id);
    const materialTarget = projectActive ? supply?.source : null;
    const rescue = q.completion?.rescue;
    const rescueTarget = projectActive && rescue && !saveState.quests.story_flags[rescue.safe_flag] ? rescue : null;
    const targetZid = rescueTarget?.zone_id || materialTarget?.zone_id || nextBattle?.zone_id || q.zone_id || curZid;
    const targetZ = this.registry.zonesById.get(targetZid);
    const pathIds = this.findZonePath(curZid, targetZid, saveState);
    if (!pathIds.length) return null;
    const routeNames = pathIds.map((id) => this.registry.zonesById.get(id)?.name_th || id);

    // Case A: Target is in ANOTHER zone -> point directly to the exact Warp Exit Gate for the next hop!
    if (curZid !== targetZid && pathIds.length >= 2) {
      const nextZid = pathIds[1];
      const nextZ = this.registry.zonesById.get(nextZid);
      const warp = (currentMap.warps || []).find((w) => w.to_zone_id === nextZid);
      if (!warp) return null;
      const tx = Math.round((warp.x1 + warp.x2) / 2);
      const ty = Math.round((warp.y1 + warp.y2) / 2);
      const edgeTh = { EAST: 'ทางขวา (→)', WEST: 'ทางซ้าย (←)', NORTH: 'ด้านบน (↑)', SOUTH: 'ด้านล่าง (↓)' }[warp.edge] || '';
      const dist = Math.round(Math.hypot(tx - player.x, ty - player.y));
      const hopsLeft = pathIds.length - 1;
      const access = this.world ? this.world.checkZoneAccess(saveState, nextZid) : { allowed: true };
      const partyLevel = saveState.party.reduce((max, monster) => Math.max(max, Number(monster.level) || 1), 1);
      const lockHint = access.allowed ? '' : access.minLevel > partyLevel
        ? ` (ทีมต้องถึง Lv.${access.minLevel})` : ` (${access.title})`;
      return {
        questId: q.quest_id,
        title: q.title_th || q.title,
        targetZoneId: targetZid,
        targetZoneName: targetZ ? targetZ.name_th : targetZid,
        nextZoneId: nextZid,
        pathIds,
        routeNames,
        tx,
        ty,
        kind: 'warp',
        dist,
        label: `→ ${nextZ ? nextZ.name_th : nextZid}`,
        stepText: `เดินออกประตู${edgeTh} ไป ${nextZ ? nextZ.name_th : nextZid}${hopsLeft > 1 ? ` (อีก ${hopsLeft} โซนถึงเป้าหมาย)` : ''}${lockHint}`,
      };
    }

    // Case B: Already INSIDE the target zone -> pinpoint exact Boss/NPC or nearest wild hunting grass!
    let tx = currentMap.default_spawn ? currentMap.default_spawn.x : Math.floor(currentMap.width / 2);
    let ty = currentMap.default_spawn ? currentMap.default_spawn.y : Math.floor(currentMap.height / 2);
    let kind = 'zone';
    let targetLabel = targetZ ? targetZ.name_th : targetZid;
    let stepText = q.objective || `สำรวจ ${targetLabel}`;

    const npcs = currentMap.npcs || [];
    const targetBattleId = nextBattle?.battle_id || q.battle_id;
    const byBattle = targetBattleId ? npcs.find((n) => n.battle_id === targetBattleId) : null;
    const byGiver = q.giver_npc_id ? npcs.find((n) => n.npc_id === q.giver_npc_id) : null;
    const unmetSpecies = (q.completion?.encounter_species || []).filter((id) => !saveState.bestiary.seen_species.includes(id));
    const bySpecies = npcs.find((npc) => unmetSpecies.includes(npc.species_id));
    const fishNeeded = (q.completion?.fishing_catches || 0) > (saveState.quests.story_flags.silver_river_fishing_catches || 0);

    const expedition = q.completion?.expedition;
    const board = currentMap.props?.find(prop => prop.landmark === 'expedition_board');
    const chest = currentMap.chests?.find(entry => entry.chest_id === materialTarget?.chest_id);
    const victim = npcs.find(npc => npc.npc_id === rescueTarget?.npc_id);
    if (victim) {
      tx = victim.x; ty = victim.y; kind = 'npc';
      targetLabel = rescue.name;
      stepText = `ไปช่วย ${rescue.name}`;
    } else if (rescue && board) {
      tx = board.x; ty = board.y; kind = 'npc';
      targetLabel = 'กระดานสำรวจสมาคม';
      stepText = projectActive ? 'กลับไปรายงานผลกู้ภัยที่กระดานสำรวจ' : 'รับเควสกู้ภัยที่กระดานสำรวจ';
    } else if (chest) {
      tx = chest.x; ty = chest.y; kind = 'chest';
      targetLabel = supply.name;
      stepText = `เปิดหีบวัสดุ ${supply.name} (${supply.owned}/${supply.required})`;
    } else if (expedition && board) {
      tx = board.x; ty = board.y; kind = 'npc';
      targetLabel = 'กระดานสำรวจสมาคม';
      const job = getExpedition(saveState);
      stepText = job?.quest_id === q.quest_id
        ? (job.steps_left ? `อสูรกำลังสำรวจ · เหลือ ${job.steps_left} ก้าว` : 'กลับไปรับอสูรและรางวัลที่กระดานสำรวจ')
        : 'รับงานซ้ำได้ที่กระดานสำรวจสมาคม';
    } else if (byBattle) {
      tx = byBattle.x; ty = byBattle.y; kind = 'battle';
      targetLabel = byBattle.label || targetBattleId;
      stepText = `เดินไปท้าสู้กับ ${targetLabel.split('(')[0].trim()}`;
    } else if (bySpecies) {
      tx = bySpecies.x; ty = bySpecies.y; kind = 'battle';
      targetLabel = this.registry.monstersById.get(bySpecies.species_id)?.stages[0]?.name || bySpecies.label;
      stepText = `เดินไปเผชิญหน้า ${targetLabel}`;
    } else if (byGiver && q.quest_id !== 'mq_a1_03_binding' && !fishNeeded) {
      tx = byGiver.x; ty = byGiver.y; kind = 'npc';
      targetLabel = byGiver.label || q.giver_npc_id;
      stepText = `เดินไปคุยกับ ${targetLabel.split('(')[0].trim()}`;
    } else {
      // Find a general encounter tile or a walkable shore for the current objective.
      const tileAt = (x, y) => {
        const row = currentMap.ground[y];
        return (Array.isArray(row) ? row : row?.value || [])[x];
      };
      const feet = [[1,0], [-1,0], [0,1], [0,-1]];
      let bestD = 99999;
      for (let y = 1; y < currentMap.height - 1; y++) {
        for (let x = 1; x < currentMap.width - 1; x++) {
          const tid = tileAt(x, y);
          const candidate = fishNeeded
            ? feet.some(([dx, dy]) => this.registry.tilesById.get(tileAt(x + dx, y + dy))?.flags?.includes('fishable'))
              && this.world?.canStepInto(x, y, 'down').ok
            : this.world?.getTileEncounterGroup(this.registry.tilesById.get(tid), targetZid) === 'land';
          if (candidate) {
            const d = Math.hypot(x - player.x, y - player.y);
            if (d < bestD) { bestD = d; tx = x; ty = y; kind = fishNeeded ? 'fishing' : 'wild'; }
          }
        }
      }
      if (kind === 'wild') {
        targetLabel = 'พื้นที่พบอสูรป่าทั่วไป';
        stepText = 'เดินเข้าพื้นที่พบอสูรป่าทั่วไปแล้วจับอสูรตามภารกิจ';
      }
      if (kind === 'fishing') {
        targetLabel = 'จุดตกปลา';
        stepText = `หันหน้าเข้าหาน้ำแล้วตกปลา (${saveState.quests.story_flags.silver_river_fishing_catches || 0}/${q.completion.fishing_catches})`;
      }
    }

    const dist = Math.round(Math.hypot(tx - player.x, ty - player.y));
    return {
      questId: q.quest_id,
      title: q.title_th || q.title,
      targetZoneId: targetZid,
      targetZoneName: targetZ ? targetZ.name_th : targetZid,
      nextZoneId: targetZid,
      pathIds,
      routeNames,
      tx,
      ty,
      kind,
      dist,
      label: targetLabel.split('(')[0].trim(),
      stepText: `${stepText} (ห่าง ~${dist} ก้าว)`,
    };
  }

  /** Compute live Bestiary Hunt GPS Waypoint (route to spawn zone + nearest encounter tile, no odds boost) */
  computeHuntGuide(huntTarget, currentMap, player, saveState) {
    if (!huntTarget || !huntTarget.zoneId || !currentMap || !saveState) return null;
    const curZid = saveState.world.current_zone_id;
    const targetZid = huntTarget.zoneId;
    const targetZ = this.registry.zonesById.get(targetZid);
    const targetZoneName = targetZ ? targetZ.name_th : targetZid;
    const pathIds = this.findZonePath(curZid, targetZid, saveState);
    if (!pathIds.length) return null;
    const routeNames = pathIds.map((id) => this.registry.zonesById.get(id)?.name_th || id);
    const title = `ตามหา: ${huntTarget.speciesName || `#${huntTarget.speciesId}`}`;

    if (curZid !== targetZid) {
      const nextZid = pathIds[1];
      const nextZ = this.registry.zonesById.get(nextZid);
      const nextName = nextZ ? nextZ.name_th : nextZid;
      const warp = (currentMap.warps || []).find((w) => w.to_zone_id === nextZid);
      if (!warp) return null;
      const tx = Math.round((warp.x1 + warp.x2) / 2);
      const ty = Math.round((warp.y1 + warp.y2) / 2);
      let blocked = null;
      for (const id of pathIds.slice(1)) {
        const access = this.world?.checkZoneAccess(saveState, id);
        if (access && !access.allowed) {
          blocked = {
            name: this.registry.zonesById.get(id)?.name_th || id,
            hint: access.waitFor === 'Midnight'
              ? 'เปิดเวลา 00:00–00:59'
              : access.title || 'ยังไม่ผ่านเงื่อนไขเข้าแมพ',
          };
          break;
        }
      }
      const dist = Math.round(Math.hypot(tx - player.x, ty - player.y));
      return {
        huntSpeciesId: huntTarget.speciesId,
        title,
        targetZoneId: targetZid,
        targetZoneName,
        nextZoneId: nextZid,
        pathIds,
        routeNames,
        tx,
        ty,
        kind: 'warp',
        dist,
        label: nextName,
        stepText: blocked
          ? `🔒 เส้นทางผ่าน ${blocked.name} ซึ่งยังเข้าไม่ได้: ${blocked.hint}`
          : `ไปทาง ${nextName} → เป้าหมาย: ${targetZoneName} (${huntTarget.methodLabel || '🌿'} Lv.${huntTarget.minLevel}–${huntTarget.maxLevel}) (ห่าง ~${dist} ก้าว)`,
      };
    }

    // Already in target spawn zone: point to nearest matching encounter tile
    const tileAt = (x, y) => {
      const row = currentMap.ground[y];
      return (Array.isArray(row) ? row : row?.value || [])[x];
    };
    const isFishing = String(huntTarget.methodLabel || '').includes('ตกปลา');
    const feet = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let tx = Math.round(player.x);
    let ty = Math.round(player.y);
    let bestD = 99999;
    let foundTile = false;
    for (let y = 1; y < currentMap.height - 1; y++) {
      for (let x = 1; x < currentMap.width - 1; x++) {
        const tid = tileAt(x, y);
        const tileDef = this.registry.tilesById.get(tid);
        const candidate = isFishing
          ? feet.some(([dx, dy]) => this.registry.tilesById.get(tileAt(x + dx, y + dy))?.flags?.includes('fishable'))
            && this.world?.canStepInto(x, y, 'down').ok
          : !!this.world?.getTileEncounterGroup(tileDef, targetZid);
        if (candidate) {
          const d = Math.hypot(x - player.x, y - player.y);
          if (d < bestD) { bestD = d; tx = x; ty = y; foundTile = true; }
        }
      }
    }
    const dist = foundTile ? Math.round(bestD) : 0;
    return {
      huntSpeciesId: huntTarget.speciesId,
      title,
      targetZoneId: targetZid,
      targetZoneName,
      nextZoneId: targetZid,
      pathIds: [curZid],
      routeNames: [targetZoneName],
      tx,
      ty,
      kind: isFishing ? 'fishing' : 'wild',
      dist,
      label: huntTarget.speciesName || `#${huntTarget.speciesId}`,
      stepText: dist <= 1
        ? `✅ อยู่ในจุดเกิดแล้ว! เดินหาใน ${huntTarget.methodLabel || 'พื้นที่เกิด'} (Lv.${huntTarget.minLevel}–${huntTarget.maxLevel}) ได้เลย`
        : `✅ ถึง ${targetZoneName} แล้ว! เดินเข้า ${huntTarget.methodLabel || 'จุดเกิดอสูร'} (Lv.${huntTarget.minLevel}–${huntTarget.maxLevel}) (ห่าง ~${dist} ก้าว)`,
    };
  }

  /** Render crisp Local Zone Minimap into corner canvas (with live Quest GPS path & target beacon!) */
  renderLocalMinimap(canvas, map, player, saveState, t, questGuide = null) {
    if (!canvas || !map) return;
    const ctx = canvas.getContext('2d');
    const cw = canvas.width, ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#070c18';
    ctx.fillRect(0, 0, cw, ch);

    const terrain = this._getLocalTerrainCanvas(map);
    const scale = Math.min((cw - 8) / map.width, (ch - 8) / map.height);
    const dw = map.width * scale;
    const dh = map.height * scale;
    const ox = Math.floor((cw - dw) / 2);
    const oy = Math.floor((ch - dh) / 2);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(terrain, ox, oy, dw, dh);

    // Buildings (warm amber blocks)
    ctx.fillStyle = '#d97706';
    for (const b of (map.buildings || [])) {
      ctx.fillRect(ox + b.x * scale, oy + b.y * scale, Math.max(3, b.w * scale), Math.max(3, b.h * scale));
    }

    // Unopened Chests (bright orange dots)
    const opened = new Set((saveState && saveState.world && saveState.world.opened_chests) || []);
    ctx.fillStyle = '#fb923c';
    for (const c of (map.chests || [])) {
      if (opened.has(c.chest_id)) continue;
      ctx.fillRect(ox + c.x * scale - 1.5, oy + c.y * scale - 1.5, 3.5, 3.5);
    }

    // NPCs (cyan for shops/friendly, pink for trainers/bosses)
    for (const n of (map.npcs || [])) {
      ctx.fillStyle = n.battle_id ? '#f43f5e' : (n.shop_id ? '#38bdf8' : '#a78bfa');
      ctx.beginPath();
      ctx.arc(ox + (n.x + 0.5) * scale, oy + (n.y + 0.5) * scale, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pulsing Yellow Warp Exits
    const pulse = 0.65 + Math.sin(t * 6) * 0.35;
    for (const wp of (map.warps || [])) {
      const wx = ox + ((wp.x1 + wp.x2) / 2 + 0.5) * scale;
      const wy = oy + ((wp.y1 + wp.y2) / 2 + 0.5) * scale;
      ctx.fillStyle = `rgba(250,204,21,${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(wx, wy, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Quest GPS Target Line & Pulsing Cyan Waypoint on Local Minimap!
    if (questGuide && questGuide.tx !== undefined && questGuide.ty !== undefined) {
      const px0 = ox + (player.renderX + 0.5) * scale;
      const py0 = oy + (player.renderY + 0.5) * scale;
      const qx = ox + (questGuide.tx + 0.5) * scale;
      const qy = oy + (questGuide.ty + 0.5) * scale;
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px0, py0);
      ctx.lineTo(qx, qy);
      ctx.stroke();
      ctx.setLineDash([]);
      const qRing = 4.5 + Math.sin(t * 7.5) * 2.2;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(qx, qy, qRing, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(qx, qy, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pulsing Player Marker (bright gold + white core + halo)
    const px = ox + (player.renderX + 0.5) * scale;
    const py = oy + (player.renderY + 0.5) * scale;
    const halo = 5.5 + Math.sin(t * 7) * 2.2;
    ctx.strokeStyle = 'rgba(254,240,138,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px, py, halo, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  /** Render either Compact Mini World Map (in corner) OR Full Interactive World Map (in modal) */
  renderWorldMapCanvas(canvas, saveState, t, options = {}) {
    if (!canvas || !saveState) return;
    const isFull = Boolean(options.full);
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Rich ocean-parchment dark-fantasy backdrop
    const bg = ctx.createRadialGradient(W * 0.45, H * 0.48, 20, W * 0.5, H * 0.5, W * 0.72);
    bg.addColorStop(0, '#0f1e3a');
    bg.addColorStop(1, '#060c1a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle sea grid
    ctx.strokeStyle = 'rgba(148,163,184,0.06)';
    ctx.lineWidth = 1;
    const step = isFull ? 44 : 24;
    for (let x = 0; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    const toPx = (pt) => ({
      x: (pt.x / 100) * (W - (isFull ? 36 : 14)) + (isFull ? 18 : 7),
      y: (pt.y / 100) * (H - (isFull ? 34 : 14)) + (isFull ? 18 : 7),
    });

    // Region Backdrop Islands (Full view)
    if (isFull) {
      for (const r of ACT_REGIONS) {
        const p1 = toPx({ x: r.x, y: r.y });
        const rw = (r.w / 100) * (W - 36);
        const rh = (r.h / 100) * (H - 34);
        ctx.fillStyle = r.fill;
        ctx.strokeStyle = r.stroke;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(p1.x, p1.y, rw, rh, 12);
        ctx.fill();
        ctx.stroke();
        ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
        ctx.fillStyle = 'rgba(226,232,240,0.68)';
        ctx.textAlign = 'left';
        ctx.fillText(r.label, p1.x + 8, p1.y + 14);
      }
    }

    const curZoneId = saveState.world.current_zone_id;
    const unlockedSet = new Set(saveState.world.unlocked_zones || []);
    const allZones = Array.from(this.registry.zonesById.values());

    // 1. Draw Connecting Route Lines (+ Glowing Cyan Quest Guide Route!)
    const guide = options.guide || null;
    const guideEdges = new Set();
    if (guide && Array.isArray(guide.pathIds) && guide.pathIds.length >= 2) {
      for (let i = 0; i < guide.pathIds.length - 1; i++) {
        guideEdges.add([guide.pathIds[i], guide.pathIds[i + 1]].sort().join('|'));
      }
    }
    const drawnPairs = new Set();
    for (const z of allZones) {
      const a = WORLD_MAP_LAYOUT[z.zone_id];
      if (!a) continue;
      const pa = toPx(a);
      for (const targetId of (z.connected_zones || [])) {
        const pairKey = [z.zone_id, targetId].sort().join('|');
        if (drawnPairs.has(pairKey)) continue;
        drawnPairs.add(pairKey);
        const b = WORLD_MAP_LAYOUT[targetId];
        if (!b) continue;
        const pb = toPx(b);
        const isQuestEdge = guideEdges.has(pairKey);
        const touchesCur = (z.zone_id === curZoneId || targetId === curZoneId);
        const bothVisited = unlockedSet.has(z.zone_id) && unlockedSet.has(targetId);
        ctx.save();
        if (isQuestEdge) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = isFull ? 4 : 2.4;
          ctx.setLineDash([6, 4]);
          ctx.lineDashOffset = -t * 28;
        } else {
          ctx.strokeStyle = touchesCur
            ? 'rgba(250,204,21,0.85)'
            : (bothVisited ? 'rgba(74,222,128,0.52)' : 'rgba(100,116,139,0.34)');
          ctx.lineWidth = touchesCur ? (isFull ? 2.8 : 1.8) : (isFull ? 1.5 : 1);
        }
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Draw Every Zone Node
    this._hitNodes = [];
    for (const z of allZones) {
      const lay = WORLD_MAP_LAYOUT[z.zone_id];
      if (!lay) continue;
      const pt = toPx(lay);
      const isCur = z.zone_id === curZoneId;
      const isSel = isFull && z.zone_id === this.selectedZoneId;
      const isUnlocked = unlockedSet.has(z.zone_id);
      const access = this.world ? this.world.checkZoneAccess(saveState, z.zone_id) : { allowed: true };
      const isTown = z.zone_type === 'town';
      const isDungeon = z.zone_type === 'dungeon' || z.zone_type === 'pillar_dungeon' || z.zone_type === 'raid_dungeon' || z.zone_type === 'secret_dungeon';

      let fill = '#334155', border = '#64748b';
      if (isCur) { fill = '#facc15'; border = '#ffffff'; }
      else if (isUnlocked) { fill = '#22c55e'; border = '#bbf7d0'; }
      else if (access.allowed) { fill = '#38bdf8'; border = '#bae6fd'; }
      else { fill = '#3f1d2e'; border = '#9f1239'; }

      const rad = isFull ? (isCur ? 9 : isTown ? 8 : 6.2) : (isCur ? 4.8 : 2.8);

      // Pulsing golden ring on CURRENT zone ("YOU ARE HERE!")
      if (isCur) {
        const ringR = rad + (isFull ? 7 : 4) + Math.sin(t * 6.5) * (isFull ? 3.5 : 2);
        ctx.strokeStyle = 'rgba(253,224,71,0.92)';
        ctx.lineWidth = isFull ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Pulsing cyan ring on QUEST TARGET zone!
      if (guide && guide.targetZoneId === z.zone_id) {
        const qR = rad + (isFull ? 10 : 5.5) + Math.cos(t * 7) * (isFull ? 3.5 : 1.8);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = isFull ? 2.6 : 1.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, qR, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isSel && !isCur) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = fill;
      ctx.strokeStyle = border;
      ctx.lineWidth = isFull ? 1.8 : 1;

      if (isTown) {
        ctx.fillRect(pt.x - rad, pt.y - rad, rad * 2, rad * 2);
        ctx.strokeRect(pt.x - rad, pt.y - rad, rad * 2, rad * 2);
      } else if (isDungeon) {
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - rad - 1);
        ctx.lineTo(pt.x + rad + 1, pt.y);
        ctx.lineTo(pt.x, pt.y + rad + 1);
        ctx.lineTo(pt.x - rad - 1, pt.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (isFull) {
        this._hitNodes.push({ zoneId: z.zone_id, x: pt.x, y: pt.y, r: rad + 8 });

        // Crisp golden ★ Ultra Rare / Legendary / Dragon indicator badge on wild zone nodes!
        if (!isTown) {
          const zAllEnc = (this.registry.raw && this.registry.raw.wildEncounters) || [];
          const zEliteIds = new Set(zAllEnc.filter((e) => {
            if (e.zone_id !== z.zone_id) return false;
            const sp = this.registry.monstersById.get(e.species_id);
            const r = (sp && sp.rarity) || 'Common';
            return r === 'Legendary' || r === 'Ultra Rare' || (sp && sp.tribe === 'Dragon');
          }).map((e) => e.species_id));
          if (zEliteIds.size > 0) {
            const caughtSet = new Set((saveState.bestiary && saveState.bestiary.caught_species) || []);
            const allEliteCaught = Array.from(zEliteIds).every((sid) => caughtSet.has(sid));
            const hasDragon = Array.from(zEliteIds).some((sid) => this.registry.monstersById.get(sid)?.tribe === 'Dragon');
            ctx.save();
            ctx.font = '900 10.5px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = allEliteCaught ? '#4ade80' : (hasDragon ? '#fb7185' : '#fde047');
            ctx.strokeStyle = '#070c18';
            ctx.lineWidth = 2.5;
            const sx = pt.x + rad + 4;
            const sy = pt.y - rad - 3;
            ctx.strokeText(hasDragon ? '✦' : '★', sx, sy);
            ctx.fillText(hasDragon ? '✦' : '★', sx, sy);
            ctx.restore();
          }
        }

        // Readable Thai label underneath/above node
        ctx.font = isCur ? 'bold 11px "Segoe UI", sans-serif' : '600 9.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        const lbl = isCur ? `📍 ${lay.short}` : lay.short;
        const tw = ctx.measureText(lbl).width + 6;
        const ly = pt.y + rad + 12;
        ctx.fillStyle = isCur ? 'rgba(113,63,18,0.92)' : 'rgba(7,12,24,0.78)';
        ctx.fillRect(pt.x - tw / 2, ly - 9, tw, 12);
        ctx.fillStyle = isCur ? '#fef08a' : (access.allowed ? '#e2e8f0' : '#94a3b8');
        ctx.fillText(lbl, pt.x, ly);
      }
    }

    // Mini World Map compact "YOU" pill at bottom
    if (!isFull) {
      const curZ = this.registry.zonesById.get(curZoneId);
      const curName = curZ ? curZ.name_th : curZoneId;
      ctx.fillStyle = 'rgba(7,12,24,0.85)';
      ctx.fillRect(0, H - 18, W, 18);
      ctx.font = 'bold 10px "Segoe UI", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'center';
      ctx.fillText(`📍 ${curName.slice(0, 24)}`, W / 2, H - 5);
    }
  }

  pickZoneAt(canvas, clientX, clientY) {
    if (!this._hitNodes || this._hitNodes.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = (clientX - rect.left) * (canvas.width / rect.width);
    const sy = (clientY - rect.top) * (canvas.height / rect.height);
    let best = null, bestD = 9999;
    for (const n of this._hitNodes) {
      const d = Math.hypot(n.x - sx, n.y - sy);
      if (d <= n.r + 6 && d < bestD) { best = n.zoneId; bestD = d; }
    }
    return best;
  }

  renderZoneDetailBar(zoneId, saveState, methodFilter = 'all') {
    const z = this.registry.zonesById.get(zoneId || saveState.world.current_zone_id);
    if (!z) return '';
    const isCur = z.zone_id === saveState.world.current_zone_id;
    const isUnlocked = (saveState.world.unlocked_zones || []).includes(z.zone_id);
    const access = this.world ? this.world.checkZoneAccess(saveState, z.zone_id) : { allowed: true };
    const canTravel = isUnlocked && z.zone_type === 'town' && !isCur;
    const conns = (z.connected_zones || [])
      .map((cid) => this.registry.zonesById.get(cid)?.name_th || cid)
      .join(' · ');

    const statusBadge = isCur
      ? '<span style="background:#854d0e;border:1px solid #fde047;color:#fef08a;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:800;">📍 คุณอยู่ที่นี่</span>'
      : access.allowed
        ? '<span style="background:#14532d;border:1px solid #4ade80;color:#bbf7d0;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:800;">✅ ปลอดภัย / เข้าได้</span>'
        : `<span style="background:#7f1d1d;border:1px solid #f87171;color:#fecaca;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:800;">🔒 อันตราย (แนะนำ Lv.${access.minLevel || z.min_level}+)</span>`;

    // The map and the encounter roll share the same current-time probabilities.
    const caughtSet = new Set((saveState.bestiary && saveState.bestiary.caught_species) || []);
    const allEnc = (this.registry.raw && this.registry.raw.wildEncounters) || [];
    const zoneRows = allEnc.filter((row) => row.zone_id === z.zone_id && row.encounter_method !== 'static_boss');

    const BUCKET_META = {
      land: { ...ENCOUNTER_GROUPS.land, order: 1 },
      water: { ...ENCOUNTER_GROUPS.water, order: 2 },
      static_legendary: { icon: '👑', label: 'จุดท้าตำนาน', short: '👑 ตำนาน', order: 3, color: '#fde047' },
    };

    const odds = new Map();
    for (const group of Object.keys(ENCOUNTER_GROUPS)) {
      for (const entry of this.world.getWildEncounterPool(z.zone_id, group, saveState.world.in_game_minutes)) {
        odds.set(`${group}:${entry.speciesId}`, entry.probability * 100);
      }
    }
    const bucketSpeciesSets = new Map();
    for (const row of zoneRows) {
      const bk = row.encounter_method;
      if (!bucketSpeciesSets.has(bk)) bucketSpeciesSets.set(bk, new Set());
      bucketSpeciesSets.get(bk).add(row.species_id);
    }

    const availableBuckets = Array.from(bucketSpeciesSets.keys())
      .sort((a, b) => ((BUCKET_META[a]?.order || 99) - (BUCKET_META[b]?.order || 99)));
    const activeFilter = (methodFilter !== 'all' && bucketSpeciesSets.has(methodFilter)) ? methodFilter : 'all';

    const bySpecies = new Map();
    const tierOrder = { Legendary: 5, 'Ultra Rare': 4, Epic: 3, Rare: 2, Common: 1 };
    for (const row of zoneRows) {
      const bk = row.encounter_method;
      if (activeFilter !== 'all' && bk !== activeFilter) continue;
      const spObj = this.registry.monstersById.get(row.species_id);
      const rarity = (spObj && spObj.rarity) || 'Common';
      const rowPct = odds.get(`${bk}:${row.species_id}`) ?? null;
      const cur = bySpecies.get(row.species_id);
      if (!cur) {
        bySpecies.set(row.species_id, {
          species_id: row.species_id,
          stage: Number(row.stage || 1),
          minLv: Number(row.min_level || z.min_level),
          maxLv: Number(row.max_level || z.max_level),
          rate: Number(row.encounter_rate || 5),
          pct: rowPct,
          rarity,
          tribe: spObj ? spObj.tribe : 'Beast',
          buckets: new Set([bk]),
          primaryBucket: bk,
        });
      } else {
        cur.minLv = Math.min(cur.minLv, Number(row.min_level || cur.minLv));
        cur.maxLv = Math.max(cur.maxLv, Number(row.max_level || cur.maxLv));
        if (rowPct !== null && (cur.pct === null || rowPct > cur.pct)) {
          cur.pct = rowPct;
          cur.primaryBucket = bk;
        }
        cur.rate = Math.max(cur.rate, Number(row.encounter_rate || 0));
        cur.buckets.add(bk);
      }
    }

    const allZoneSpecies = new Set(zoneRows.map((r) => r.species_id));
    const speciesList = Array.from(bySpecies.values()).sort((a, b) => {
      const da = tierOrder[a.rarity] || 1;
      const db = tierOrder[b.rarity] || 1;
      if (db !== da) return db - da;
      if ((a.tribe === 'Dragon') !== (b.tribe === 'Dragon')) return a.tribe === 'Dragon' ? -1 : 1;
      return b.rate - a.rate;
    });
    const dragonCount = speciesList.filter((s) => s.tribe === 'Dragon').length;
    const ultraCount = speciesList.filter((s) => s.rarity === 'Ultra Rare' || s.rarity === 'Legendary').length;
    const caughtInZone = Array.from(allZoneSpecies).filter((id) => caughtSet.has(id)).length;

    const filterChipsHtml = availableBuckets.length > 0 ? `
      <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px;align-items:center;">
        <span style="font-size:10px;color:#94a3b8;font-weight:700;" title="เปอร์เซ็นต์คิดจากอสูรที่พบได้ ณ เวลาปัจจุบันเมื่อสุ่มเจอ">กลุ่มที่พบ:</span>
        <button data-wmap-method="all" style="padding:2px 8px;border-radius:99px;font-size:10px;font-weight:800;cursor:pointer;
          background:${activeFilter === 'all' ? '#1d4ed8' : '#0f172a'};border:1px solid ${activeFilter === 'all' ? '#60a5fa' : '#334155'};color:${activeFilter === 'all' ? '#fff' : '#cbd5e1'};">
          ทั้งหมด (${allZoneSpecies.size})
        </button>
        ${availableBuckets.map((bk) => {
          const bm = BUCKET_META[bk] || { icon: '🌿', label: bk, color: '#94a3b8' };
          const cnt = bucketSpeciesSets.get(bk).size;
          const isAct = activeFilter === bk;
          return `<button data-wmap-method="${bk}" style="padding:2px 8px;border-radius:99px;font-size:10px;font-weight:800;cursor:pointer;
            background:${isAct ? '#1e3a8a' : '#0f172a'};border:1px solid ${isAct ? '#fde047' : `${bm.color}66`};color:${isAct ? '#fef08a' : bm.color};">
            ${bm.icon} ${bm.label} (${cnt})
          </button>`;
        }).join('')}
      </div>` : '';

    const monGalleryHtml = allZoneSpecies.size > 0
      ? `
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid #1e293b;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:#93c5fd;font-weight:800;margin-bottom:5px;">
            <span style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>🐾 อสูรป่า (${speciesList.length}/${allZoneSpecies.size} สายพันธุ์)</span>
              ${ultraCount > 0 ? `<span style="background:linear-gradient(90deg,#881337,#be123c);border:1px solid #fb7185;color:#ffe4e6;padding:1px 7px;border-radius:99px;font-size:10px;">✦ Ultra/Legend ${ultraCount} ตัว</span>` : ''}
              ${dragonCount > 0 ? `<span style="background:#7f1d1d;border:1px solid #f87171;color:#fecaca;padding:1px 7px;border-radius:99px;font-size:10px;">🐉 มังกร ${dragonCount} ตัว</span>` : ''}
            </span>
            <span style="color:#4ade80;">จับครบแล้ว ${caughtInZone} / ${allZoneSpecies.size}</span>
          </div>
          ${filterChipsHtml}
          <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;">
            ${speciesList.map((s) => {
              const sp = this.registry.monstersById.get(s.species_id);
              const st = this.registry.getStageInfo(s.species_id, s.stage) || (sp && sp.stages && sp.stages[0]);
              const isCaught = caughtSet.has(s.species_id);
              const rm = RARITY_META[s.rarity] || RARITY_META.Common;
              const isHigh = s.rarity === 'Legendary' || s.rarity === 'Ultra Rare' || s.rarity === 'Epic';
              const isDragon = s.tribe === 'Dragon';
              const showBk = activeFilter !== 'all' ? activeFilter : s.primaryBucket;
              const bm = BUCKET_META[showBk] || { short: '🌿 หญ้า', label: showBk };
              const allTileLabels = Array.from(s.buckets).map((b) => (BUCKET_META[b]?.label || b)).join(', ');
              const pctTxt = s.pct !== null ? ` · ${s.pct < 0.1 ? s.pct.toFixed(2) : s.pct < 1 ? s.pct.toFixed(1) : Math.round(s.pct)}%`
                : showBk === 'static_legendary' ? '' : ' · ต่างเวลา';
              const monName = st ? st.name : `#${s.species_id}`;
              const cardBg = s.rarity === 'Legendary'
                ? 'linear-gradient(180deg, rgba(133,77,14,0.55) 0%, #0f172a 80%)'
                : s.rarity === 'Ultra Rare'
                  ? 'linear-gradient(180deg, rgba(136,19,55,0.55) 0%, #0f172a 80%)'
                  : s.rarity === 'Epic'
                    ? 'linear-gradient(180deg, rgba(88,28,135,0.45) 0%, #0f172a 80%)'
                    : '#0f172a';
              const cardBorder = isHigh ? rm.border : (isCaught ? '#22c55e' : (s.rarity === 'Rare' ? '#3b82f6' : '#334155'));
              const cardGlow = rm.glow && rm.glow !== 'none' ? `box-shadow:0 0 10px ${rm.glow};` : '';
              return `
                <div title="#${s.species_id} ${escapeHtml(monName)} [${s.rarity} · ${s.tribe}] (Lv.${s.minLv}–${s.maxLv}) | พบได้ที่: ${escapeHtml(allTileLabels)}"
                  style="flex:0 0 auto;width:98px;background:${cardBg};border:1.5px solid ${cardBorder};border-radius:9px;padding:4px 5px;text-align:center;position:relative;${cardGlow}">
                  <div style="display:flex;justify-content:space-between;align-items:center;min-height:14px;margin-bottom:1px;">
                    <span style="font-size:9px;">${isCaught ? '✅' : (isDragon ? '🐉' : '')}</span>
                    ${renderRarityBadge(s.rarity, true)}
                  </div>
                  <img src="assets/sprites/monsters/${s.species_id}_s${s.stage}_front.png" alt="${escapeHtml(monName)}"
                    style="width:42px;height:42px;object-fit:contain;image-rendering:pixelated;display:block;margin:1px auto 0;border-radius:5px;" />
                  <div style="font-size:9.5px;font-weight:800;color:${isHigh ? rm.text : '#f8fafc'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${isDragon ? '🐉 ' : ''}${escapeHtml(monName)}</div>
                  <div style="font-size:8.5px;color:#fde047;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${bm.short}${pctTxt}</div>
                  <div style="font-size:8px;color:#94a3b8;">Lv.${s.minLv}–${s.maxLv}${s.buckets.size > 1 && activeFilter === 'all' ? ` (+${s.buckets.size - 1})` : ''}</div>
                </div>`;
            }).join('')}
          </div>
        </div>`
      : `<div style="margin-top:7px;padding-top:6px;border-top:1px solid #1e293b;font-size:11px;color:#64748b;">🏛️ เขตเมืองปลอดภัย — ไม่มีอสูรป่าโจมตี (ตกปลาที่บ่อน้ำได้!)</div>`;

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div style="flex:1;min-width:260px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <b style="color:#fde047;font-size:14.5px;">${escapeHtml(z.name_th)}</b>
            <span style="font-size:11.5px;color:#93c5fd;">Act ${z.act_id} · Lv.${z.min_level}–${z.max_level}</span>
            ${statusBadge}
          </div>
          <div style="font-size:11.5px;color:#cbd5e1;margin-top:4px;">${escapeHtml(access.allowed ? (z.description || '') : (access.reason || '').replace(/\n/g, ' '))}</div>
          <div style="font-size:11px;color:#94a3b8;margin-top:3px;">🔗 เชื่อมต่อกับ: ${escapeHtml(conns || '—')}</div>
        </div>
        ${canTravel ? `<button data-wmap-travel="${z.zone_id}" class="hud-btn" style="background:#1d4ed8;border-color:#60a5fa;white-space:nowrap;">✈️ วาร์ปไปเมืองนี้</button>` : ''}
      </div>
      ${monGalleryHtml}`;
  }
}
