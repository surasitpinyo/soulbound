/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Main Playable Web RPG Controller
 *
 * Connects:
 *  - Title Screen (Default-focused CONTINUE when any save exists, NEW GAME, LOAD SLOT)
 *  - 30-Zone Overworld with all 88 real 16-bit PNGs + dynamic Day/Dusk/Night lighting
 *  - All 1,237 Style A-Clean v2 Monster Sprites (live transparentized)
 *  - Pokémon-style Turn-Based 1v1 & 2v2 Battle (Speed/Priority, Hidden EV, Scaled EXP,
 *    Zone-Matched Battle Arenas, 60 FPS BattleVfxEngine, BattleTurnDirector smooth delays)
 *  - 8-Tab Pokémon Pause Menu (Soul-Dex 365, Party 6 + EV Judge, Pact Grimoire PC Box, Bag, Quests, World Map, Save/Load, Options)
 *  - 8 Regional Shops (Buy/Sell 40%) & 16-bit Web Audio SoundEngine
 */

import { createSoulboundCore } from './engine/index.js?v=1.16.18';
import { questBattleIds, questTimeMatches } from './engine/storyEngine.js';
import { buildNpcDialog, getNpcConversation } from './engine/npcConversations.js';
import { recordAchievementBattle } from './engine/achievements.js';
import {
  TOWER_SIZE, TOWER_ZONE_ID, buildEndlessFloorConfig, buildEndlessTowerBattle, buildTowerBattle,
  getTowerProgress, getTowerTeam, isEndlessUnlocked, recordEndlessTowerWin, recordTowerWin,
  resetEndlessTowerRun, resetTowerRun,
} from './engine/tower.js';
import {
  APOTHECARY_RECIPES, APOTHECARY_RESTORED, AWAKEN_COSTS, EV_DRILL_COSTS, MASTER_GOLD_FORGE_COSTS,
  SOUL_FORGE_COSTS, SOUL_FORGE_RESTORED, TOWN_PROSPERITY_LEVELS, TRAINING_RESTORED,
  canCraftRecipe, craftApothecaryRecipe, donateTownProsperity, expeditionDuration,
  forgeAwakenGoldOnly, forgeAwakenMonster, forgeRefineIv, forgeRefineIvGoldOnly,
  forgeReforgeNature, forgeResetEv, getExpedition, getTownProsperity, projectMaterials,
  resolveExpedition, startExpedition, trainEvDrill,
} from './engine/townProjects.js';
import { applyHuntChainIvBonus, getHuntChainState, onZoneChangedForChain, recordWildHuntResult } from './engine/huntChain.js';
import {
  BOUNTY_REFRESH_COST, addGuildPoints, claimGuildBounty, ensureGuildBountiesState,
  getGuildRankInfo, recordBountyEvent, refreshGuildBounties,
} from './engine/guildBounties.js';
import { getActiveRift, recordRiftProgress, syncDailyRiftOutbreak } from './engine/riftOutbreak.js';
import { claimBondMilestone, getClaimableBondMilestones, getTownNpcDynamicRemark } from './engine/bondEvents.js';
import { ACCELERATE_EGG_COST, ADOPT_EGG_COST, MAX_SOUL_EGGS, accelerateSoulEggs, ensureSoulEggs, grantSoulEgg, hatchReadySoulEgg } from './engine/soulEggs.js';
import {
  PvpRoomClient, applyBattleSyncToGuest, clonePartyForPvp, decodeTeamCode,
  deserializePartyForPvp, encodeTeamCode, flipActionsToEnemy, flipEventsForGuest,
  serializeBattleSyncForGuest, serializePartyForPvp, validatePvpParty,
} from './engine/pvpSystem.js';
import {
  STAR_AURA_META, getAwakenStars, getRareTrait, renderAwakenStarAura, renderStarString,
} from './engine/soulAwakening.js';
import {
  SOUL_RELICS, ensureRelicState, getRelicBonuses, buySoulRelic,
} from './engine/soulRelics.js';
import {
  SKILL_SCROLL_RECIPES, teachSkillScrollToMonster,
} from './engine/skillScrolls.js';
import {
  getActiveLunarEvent, getLunarBonuses, getCurrentNightId,
} from './engine/lunarEvents.js';
import {
  TradeRoomClient, packMonsterForTrade, unpackTradedMonster,
  ensureOriginUid, validateTradeOffer, validateIncomingTrade, recordSentOriginUid, unrecordSentOriginUid,
} from './engine/tradeSystem.js';
import { SoundEngine } from './audio/soundEngine.js?v=1.16.14';
import { OverworldRenderer, getTransparentMonsterCanvas, getPropFootprint } from './render/overworldRenderer.js';
import { renderBattleArena, preloadBattleArenaBg } from './render/battleArenaRenderer.js';
import { getBattleIdleCanvas } from './render/battleIdleRenderer.js';
import { PACT_SUMMON_SECONDS, PACT_SUMMON_STAGGER, pactSummonPose, drawPactSummon } from './render/pactSummon.js';
import { BattleVfxEngine } from './render/battleVfxEngine.js?v=1.16.14';
import { BattleTurnDirector } from './render/battleTurnDirector.js';
import { playEvolutionCutscene } from './render/evolutionCutscene.js';
import { PokemonMenuController, formatPlaytime } from './ui/pokemonMenuSystem.js?v=1.16.18';
import { MinimapAndWorldMap } from './ui/worldMapWidget.js?v=1.16.16';
import { renderBattleHudPlate, renderMoveButton, renderTypeBadges, renderTribeBadge, renderRarityBadge, renderStatusBadge, ELEMENT_META, STATUS_META, escapeHtml } from './ui/uiComponents.js';

const STARTER_IDS = ['001', '002', '003'];
const BATTLE_SCENE_WIDTH = 1040;
const BATTLE_SCENE_HEIGHT = 464;

const app = {
  core: null,
  sound: new SoundEngine(),
  owRenderer: null,
  minimap: null,
  minimapMode: 'local', // 'local' | 'world'
  worldMapOpen: false,
  pvpModalOpen: false,
  pvpTab: 'live', // 'live' | 'code'
  pvpFormat: '1v1',
  pvpLevelRule: 'flat50',
  pvpRoomStatus: '',
  pvp: {
    client: new PvpRoomClient(),
    active: false,
    role: null, // 'host' | 'guest'
    waitingPeer: false,
    localActions: null,
    peerActions: null,
    turnExpected: 1,
  },
  trade: {
    client: new TradeRoomClient(),
    connected: false,
    peerName: '',
    status: '',
    myBoxIdx: null,
    myOffer: null,
    peerOffer: null,
    myConfirmed: false,
    peerConfirmed: false,
  },
  trackedQuestId: null,
  vfx: null,
  director: null,
  menuCtrl: null,
  save: null,
  activeSaveSlot: 1,
  screen: 'title', // 'title' | 'overworld' | 'battle'
  titleFocusIdx: 0,
  mostRecentSlot: null,
  pickedStarterId: '001',
  menuOpen: false,
  dialogOpen: false,
  shopOpen: false,
  workshopOpen: false,
  workshopMode: null, // 'soul_forge' | 'apothecary'
  forgeSelectedUid: null,
  victoryModalOpen: false,
  activeShop: null,
  shopMode: 'buy',
  battleState: null,
  battleVisual: null,
  battleCutsceneActive: false,
  battleSubMenu: 'root', // 'root' | 'moves' | 'capture' | 'items' | 'switch'
  battleBusy: false,
  battlePendingActions: [],
  battleAnim: { playerLunge: 0, enemyLunge: 0, playerFlash: 0, enemyFlash: 0, introProgress: 1, summonAge: Infinity },
  keys: {},
  codes: {},
  pad: { up: false, down: false, left: false, right: false },
  playtimeAccum: 0,
};

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(app._toastTimer);
  app._toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function setScreen(name) {
  app.screen = name;
  if (name !== 'battle') {
    closeBattleInspector();
    app.battleInspectMoveMode = false;
    const rb = $('battleRareBanner');
    if (rb) rb.style.display = 'none';
  }
  ['titleScreen', 'overworldScreen', 'battleScreen'].forEach((id) => {
    $(id).classList.toggle('active', id === `${name}Screen`);
  });
}

const ZONE_BGM_MAP = {
  zone_border_town:             'bgm_border_town',
  zone_mistwood_outskirts:      'bgm_mistwood_route',
  zone_mistwood_meadow:         'bgm_mistwood_route',
  zone_mistwood_depths:         'bgm_dungeon_crypt',
  zone_silver_river:            'bgm_silver_river',
  zone_silver_falls_basin:      'bgm_silver_river',
  zone_deep_coral_trench:       'bgm_silver_river',
  zone_iron_highlands:          'bgm_iron_empire',
  zone_iron_caldera:            'bgm_iron_empire',
  zone_solar_plains:            'bgm_solar_plains',
  zone_zephyr_sun_cliffs:       'bgm_solar_plains',
  zone_sunfire_sanctum:         'bgm_solar_plains',
  zone_sacred_covenant_woods:   'bgm_sacred_woods',
  zone_luminous_spore_glade:    'bgm_sacred_woods',
  zone_uncharted_wilds:         'bgm_sacred_woods',
  zone_valdoria_safari_isle:    'bgm_sacred_woods',
  zone_whispering_bramble:      'bgm_mistwood',
  zone_clockwork_foundry:       'bgm_iron_empire',
  zone_emerald_canopy_ridge:    'bgm_sacred_woods',
  zone_sunbaked_mesa:           'bgm_obsidian_desert',
  zone_catacomb_crypts:         'bgm_dungeon_crypt',
  zone_sunken_kelp_grotto:      'bgm_silver_river',
  zone_astral_observatory:      'bgm_abyssal_rift',
  zone_primordial_highlands:    'bgm_solar_plains',
  zone_frost_pillar_valley:     'bgm_frost_glacier',
  zone_glacier_crystal_shelf:   'bgm_frost_glacier',
  zone_obsidian_desert:         'bgm_obsidian_desert',
  zone_scorpion_oasis_canyon:   'bgm_obsidian_desert',
  zone_ancients_necropolis:     'bgm_dungeon_crypt',
  zone_nocturne_mire:           'bgm_dungeon_crypt',
  zone_eclipse_willow_fen:      'bgm_dungeon_crypt',
  zone_abyssal_caverns:         'bgm_dungeon_crypt',
  zone_monolith_3_spire:        'bgm_abyssal_core',
  zone_abyssal_spire_rim:       'bgm_abyssal_core',
  zone_core_chasm:              'bgm_abyssal_core',
  zone_dimensional_rift_depths: 'bgm_abyssal_core',
  zone_western_port:            'bgm_western_port',
  zone_forgotten_moon_tower:    'bgm_moon_tower',
  zone_covenant_tower:          'bgm_moon_tower',
};

function playZoneBgm(zoneId) {
  if (ZONE_BGM_MAP[zoneId]) {
    app.sound.playZoneBgm(zoneId, ZONE_BGM_MAP[zoneId]);
    return;
  }
  const z = app.core.registry.zonesById.get(zoneId);
  if (!z) return;
  if (z.zone_type === 'town') app.sound.playBgm('bgm_border_town');
  else if (z.zone_type === 'dungeon' || z.zone_type === 'raid_dungeon' || z.zone_type === 'pillar_dungeon') app.sound.playBgm('bgm_dungeon_crypt');
  else app.sound.playBgm('bgm_mistwood_route');
}

function syncMobileUiClass() {
  const ua = navigator.userAgent || '';
  const isAndroidApp = ua.includes('SoulboundAndroidApp');
  const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const isMobile = isAndroidApp || isMobileUa || (isTouchDevice && window.innerWidth <= 1280) || window.innerWidth <= 960;
  document.documentElement.classList.toggle('mobile-ui', isMobile);
  document.documentElement.classList.toggle('android-app', isAndroidApp);
}

function enableAndroidFullscreenLayout() {
  const sides = ['left', 'top', 'right', 'bottom'];
  window.soulboundApplySafeArea = (insets) => {
    sides.forEach((side, i) => document.documentElement.style.setProperty(`--android-cutout-${side}`, `${insets[i]}px`));
  };
  const insets = window.SoulboundAndroid?.getDisplayCutout?.();
  if (insets) window.soulboundApplySafeArea(JSON.parse(insets));

  const world = $('owCanvas');
  const battle = $('battleCanvas');
  const observer = new ResizeObserver((entries) => {
    for (const { target, contentRect: { width, height } } of entries) {
      if (!width || !height) continue;
      const scale = target === world
        ? Math.max(width / 1040, height / 650)
        : Math.min(width / BATTLE_SCENE_WIDTH, height / BATTLE_SCENE_HEIGHT);
      const canvasWidth = Math.round(width / scale);
      const canvasHeight = Math.round(height / scale);
      if (target.width !== canvasWidth) target.width = canvasWidth;
      if (target.height !== canvasHeight) target.height = canvasHeight;
    }
  });
  observer.observe(world);
  observer.observe(battle);
}

// =========================================================================
// 1. BOOT & TITLE SCREEN (DEFAULT AT CONTINUE WHEN SAVE EXISTS!)
// =========================================================================
async function boot() {
  syncMobileUiClass();
  if (document.documentElement.classList.contains('android-app')) enableAndroidFullscreenLayout();
  window.addEventListener('resize', syncMobileUiClass);
  window.addEventListener('orientationchange', syncMobileUiClass);
  try {
    app.core = await createSoulboundCore({ baseUrl: './' });
    app.owRenderer = new OverworldRenderer($('owCanvas'), app.core.registry);
    app.minimap = new MinimapAndWorldMap(app.core.registry, app.core.world);
    app.vfx = new BattleVfxEngine($('battleCanvas'), {
      onSfx: () => app.sound.playSfx('sfx_hit_normal'),
    });
    app.director = new BattleTurnDirector(buildDirectorHooks(), 'normal');
    app.menuCtrl = new PokemonMenuController({
      registry: app.core.registry,
      progression: app.core.progression,
      story: app.core.story,
      getSave: () => app.save,
      getTimeOfDay: (save) => app.core.world.getTimeOfDay(save?.world?.in_game_minutes ?? 540),
      onTabChange: () => app.sound.playSfx('sfx_ui_select'),
      onSaveChanged: () => { refreshOverworldHud(); },
      onSaveAchievement: (save) => app.core.story.saveToSlot(save, app.activeSaveSlot),
      onLoadSave: async (loaded) => {
        closeMenu();
        await enterGameWithSave(loaded, app.activeSaveSlot);
      },
      onFastTravel: async (zoneId) => {
        closeMenu();
        await transitionToZone(zoneId);
        showToast(`✈️ เดินทางไปยัง ${app.core.registry.zonesById.get(zoneId)?.name_th || zoneId}`);
      },
      onSettingsChanged: (settings, silent = false) => {
        app.director.setPreset(settings.battle_speed || 'normal');
        app.director.setSpeedMult(settings.battle_speed_mult || 1);
        if (settings.bgm_volume !== undefined) app.sound.setBgmVolume(Number(settings.bgm_volume));
        if (settings.sfx_volume !== undefined) app.sound.setSfxVolume(Number(settings.sfx_volume));
        syncBattleSpeedUi();
        if (!silent) showToast('บันทึกการตั้งค่าแล้ว');
      },
      getTrackedQuestId: () => app.trackedQuestId,
      getQuestRoute: (q) => app.minimap?.computeQuestGuide(q.quest_id, app.core.world.currentMap, app.core.world.player, app.save)?.routeNames || [],
      onTrackQuest: (questId, openMapAfter = false) => {
        app.trackedQuestId = questId || null;
        if (questId) app.trackedHunt = null;
        if (questId) {
          const q = app.core.registry.questsById.get(questId);
          closeMenu();
          refreshQuestGuideHud();
          showToast(`🧭 เปิดนำทางภารกิจ: ${q ? (q.title_th || q.title) : questId}`);
          if (openMapAfter) openWorldMapModal();
        } else {
          refreshQuestGuideHud();
          showToast('ปิดการนำทางภารกิจแล้ว');
        }
      },
      onTrackHunt: async (target, warpNow = false) => {
        if (!target || !target.zoneId) return;
        app.trackedQuestId = null;
        app.trackedHunt = target;
        const z = app.core.registry.zonesById.get(target.zoneId);
        const zName = z ? z.name_th : target.zoneId;
        closeMenu();
        if (warpNow) {
          if (target.zoneId === 'zone_astral_observatory') {
            const access = app.core.world.checkZoneAccess(app.save, target.zoneId);
            if (!access.allowed) {
              openOverworldDialog(access.title, access.reason);
              return;
            }
          }
          await transitionToZone(target.zoneId);
          refreshQuestGuideHud();
          showToast(`✈️ วาร์ปมาตามหา ${target.speciesName} ที่ ${zName} แล้ว!`);
        } else {
          refreshQuestGuideHud();
          showToast(`🎯 เริ่มนำทางไปจับ ${target.speciesName} ที่ ${zName}`);
          openWorldMapModal();
          refreshWorldMapDetail(target.zoneId);
        }
      },
      onRequestEvolve: async (monster, rule, consumedItemId = null) => {
        closeMenu();
        await runEvolutionSequence(monster, rule, consumedItemId);
      },
      onToast: showToast,
    });
    app.menuCtrl.onClose = () => closeMenu(true);

    refreshTitleScreen();
    renderTitleShowcaseSprites();
    bindGlobalEvents();
    requestAnimationFrame(mainLoop);
  } catch (err) {
    $('titleStatus').textContent = `เกิดข้อผิดพลาดในการโหลดเกม: ${err.message} (กรุณาเปิดผ่าน PLAY_SOULBOUND.bat / localhost)`;
    console.error(err);
  }
}

function refreshTitleScreen() {
  const slots = app.core.story.listSaveSlots();
  const filled = slots.filter((s) => !s.empty && !s.corrupt);
  filled.sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());

  const btnCont = $('btnContinue');
  const btnNew = $('btnNewGame');
  const preview = $('titleSavePreview');
  const speciesCount = app.core.registry.monstersById.size;

  if (filled.length > 0) {
    const latest = filled[0];
    app.mostRecentSlot = latest.slot;
    btnCont.disabled = false;
    btnCont.classList.add('primary');
    btnNew.classList.remove('primary');
    $('continueTag').textContent = `ช่อง ${latest.slot} · ${latest.playerName}`;
    preview.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <b style="color:#fde047;">💾 เซฟล่าสุด (ช่อง ${latest.slot}): ${escapeHtml(latest.playerName)}</b>
        <span>⏱ ${formatPlaytime(latest.playtimeSeconds)}</span>
      </div>
      <div style="margin-top:3px;color:#cbd5e1;">📍 ${escapeHtml(latest.zoneNameTh)} · 💰 ${Number(latest.gold).toLocaleString()} G · 📖 ${latest.caughtCount}/${speciesCount}</div>
    `;
    preview.classList.add('visible');
    app.titleFocusIdx = 0; // Default selection on CONTINUE!
  } else {
    app.mostRecentSlot = null;
    btnCont.disabled = true;
    btnCont.classList.remove('primary');
    btnNew.classList.add('primary');
    $('continueTag').textContent = 'ยังไม่มีเซฟ';
    preview.classList.remove('visible');
    app.titleFocusIdx = 1; // Default to NEW GAME when no save exists
  }
  updateTitleSelectionUi();
  $('titleStatus').textContent = `พร้อมออกผจญภัย! ใช้ลูกศร ↑/↓ + Enter หรือคลิกปุ่มด้านบน · ${speciesCount} สายพันธุ์ · ${app.core.registry.zonesById.size} แผนที่`;
}

function updateTitleSelectionUi() {
  const btns = [$('btnContinue'), $('btnNewGame'), $('btnLoadSlot')];
  btns.forEach((b, i) => b.classList.toggle('selected', i === app.titleFocusIdx));
  if (btns[app.titleFocusIdx] && !btns[app.titleFocusIdx].disabled) {
    btns[app.titleFocusIdx].focus();
  }
}

function renderTitleShowcaseSprites() {
  const ids = ['001', '002', '003'];
  const canvases = [$('titleMon1'), $('titleMon2'), $('titleMon3')];
  const drawCheck = () => {
    let pending = false;
    ids.forEach((sid, i) => {
      const mc = getTransparentMonsterCanvas(sid, 1, false);
      const cv = canvases[i];
      if (!cv) return;
      if (mc.ready && mc.canvas) {
        const g = cv.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, cv.width, cv.height);
        g.drawImage(mc.canvas, 0, 0, cv.width, cv.height);
      } else {
        pending = true;
      }
    });
    if (pending) setTimeout(drawCheck, 120);
  };
  drawCheck();
}

// =========================================================================
// 2. NEW GAME (STARTER SELECTION) & CONTINUE / LOAD SLOT
// =========================================================================
function openStarterModal() {
  app.sound.playSfx('sfx_ui_open');
  const grid = $('starterGrid');
  grid.innerHTML = '';

  STARTER_IDS.forEach((sid) => {
    const sp = app.core.registry.monstersById.get(sid);
    const st = sp && sp.stages[0];
    const bs = app.core.registry.getBaseStats(sid, 1);
    const card = document.createElement('div');
    card.className = `starter-card${app.pickedStarterId === sid ? ' picked' : ''}`;
    card.innerHTML = `
      <canvas id="stCv_${sid}" width="128" height="128"></canvas>
      <div style="font-weight:900;color:#fde047;font-size:15px;margin-top:4px;">#${sid} ${escapeHtml(st ? st.name : sid)}</div>
      <div style="font-size:11.5px;color:#93c5fd;margin:3px 0;">${sp.tribe} · ${sp.elements.join(' / ')}</div>
      <div style="font-size:10.5px;color:#94a3b8;">HP ${bs.hp} · ATK ${bs.atk} · SPA ${bs.spa} · SPE ${bs.spe}</div>
      <div style="font-size:11px;color:#cbd5e1;margin-top:6px;line-height:1.4;">${escapeHtml((st?.description || '').slice(0, 88))}...</div>
    `;
    card.onclick = () => {
      app.pickedStarterId = sid;
      app.sound.playSfx('sfx_ui_select');
      grid.querySelectorAll('.starter-card').forEach((c) => c.classList.remove('picked'));
      card.classList.add('picked');
    };
    grid.appendChild(card);

    const drawSt = () => {
      const mc = getTransparentMonsterCanvas(sid, 1, false);
      const cv = $(`stCv_${sid}`);
      if (cv && mc.ready && mc.canvas) {
        const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, 128, 128); g.drawImage(mc.canvas, 0, 0, 128, 128);
      } else if (cv) setTimeout(drawSt, 100);
    };
    drawSt();
  });
  $('starterModal').classList.add('open');
}

async function startNewGame() {
  app.sound.playSfx('sfx_ui_confirm');
  const name = ($('playerNameInput').value || 'Soul-Binder').trim();
  const save = app.core.story.createNewSave(name);
  save.player.gold = 600;
  save.world.current_zone_id = 'zone_border_town';
  save.world.x = 26;
  save.world.y = 20;

  const starter = app.core.progression.createMonsterInstance(app.pickedStarterId, {
    stage: 1,
    level: 5,
    isStarter: true,
    trust: 90,
    caught_zone_id: 'zone_border_town',
    caught_with_item_id: 'pact_resonance_ring',
  });
  app.core.progression.addMonsterToRoster(save, starter);
  save.quests.story_flags.act1_started = true;
  save.quests.story_flags.starter_chosen = true;
  save.quests.completed_quest_ids = ['mq_a1_01_awakening', 'mq_a1_02_starter'];
  save.quests.active_quest_ids = ['mq_a1_03_binding'];
  if (!save.world.unlocked_zones.includes('zone_mistwood_outskirts')) {
    save.world.unlocked_zones.push('zone_mistwood_outskirts');
  }

  // Auto-save into first empty slot (or slot 1) so Continue is immediately available next visit!
  const slots = app.core.story.listSaveSlots();
  const emptySlot = slots.find((s) => s.empty);
  const targetSlot = emptySlot ? emptySlot.slot : 1;
  app.core.story.saveToSlot(save, targetSlot);

  $('starterModal').classList.remove('open');
  await enterGameWithSave(save, targetSlot);
  openOverworldDialog('🏛️ หัวหน้าสมาคมวาร์เรน', `ยินดีต้อนรับ ${save.player.name}! เจ้าได้ทำพันธสัญญากับคู่หูตนแรกแล้ว — ออกสำรวจเมืองชายแดนป่าสนหมอก คุยกับป้ามาเรน/คลาร่า/ช่างเหล็กทอร์ฟ หรือเดินออกประตูทิศตะวันออกเพื่อล่าจับอสูรได้เลย! (กด M หรือ Esc เพื่อเปิดเมนูหลัก)`);
}

function openLoadSlotModal() {
  app.sound.playSfx('sfx_ui_open');
  const slots = app.core.story.listSaveSlots();
  const list = $('loadSlotList');
  list.innerHTML = slots.map((s) => {
    if (s.empty) {
      return `<div style="background:#0f172a;border:1px dashed #334155;border-radius:10px;padding:12px;color:#64748b;">ช่องเซฟที่ ${s.slot} — ว่างเปล่า</div>`;
    }
    return `
      <div style="background:#0f172a;border:1.5px solid #475569;border-radius:10px;padding:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
        <div>
          <b style="color:#fde047;">ช่องที่ ${s.slot}: ${escapeHtml(s.playerName)} (${s.guildRank})</b>
          <div style="font-size:12px;color:#cbd5e1;">📍 ${escapeHtml(s.zoneNameTh)} · ⏱ ${formatPlaytime(s.playtimeSeconds)} · 💰 ${Number(s.gold).toLocaleString()} G · 📖 ${s.caughtCount}/365</div>
        </div>
        <button data-title-load="${s.slot}" class="hud-btn" style="background:#1d4ed8;border-color:#60a5fa;">▶ เล่นช่องนี้</button>
      </div>`;
  }).join('');

  list.querySelectorAll('[data-title-load]').forEach((btn) => {
    btn.onclick = async () => {
      const slot = Number(btn.dataset.titleLoad);
      const loaded = app.core.story.loadFromSlot(slot);
      if (loaded) {
        $('loadSlotModal').classList.remove('open');
        await enterGameWithSave(loaded, slot);
      }
    };
  });
  $('loadSlotModal').classList.add('open');
}

async function enterGameWithSave(save, slot = 1) {
  if (app.zoneLoading) return;
  app.core.story.reconcileQuestProgress(save);
  app.crestBonuses = app.core.story.getCrestProgress(save).bonuses;
  app.save = save;
  app.activeSaveSlot = slot;
  app.director.setPreset((save.settings && save.settings.battle_speed) || 'normal');
  app.director.setSpeedMult((save.settings && save.settings.battle_speed_mult) || 1);
  if (save.settings && save.settings.bgm_volume !== undefined) app.sound.setBgmVolume(Number(save.settings.bgm_volume));
  if (save.settings && save.settings.sfx_volume !== undefined) app.sound.setSfxVolume(Number(save.settings.sfx_volume));
  syncBattleSpeedUi();
  await transitionToZone(save.world.current_zone_id || 'zone_border_town', save.world.x, save.world.y, save.world.facing);
  // Auto-track first active quest when entering game so Quest Guide is ready immediately!
  app.trackedQuestId = (save.quests && save.quests.active_quest_ids && save.quests.active_quest_ids[0]) || null;
  setScreen('overworld');
  refreshOverworldHud();
  refreshQuestGuideHud();
}

async function transitionToZone(zoneId, spawnX = null, spawnY = null, facing = null) {
  app.zoneLoading = true;
  try {
    const map = await app.core.world.enterZone(app.save, zoneId, spawnX, spawnY, facing);
    const chainReset = onZoneChangedForChain(app.save, zoneId);
    if (chainReset.reset && chainReset.prevCount >= 5) {
      showToast(`💨 เปลี่ยนพื้นที่ — Hunt Chain ×${chainReset.prevCount} รีเซ็ตแล้ว`);
    }
    const riftCheck = syncDailyRiftOutbreak(app.save, app.core.registry);
    if (riftCheck.spawned && riftCheck.rift) {
      showToast(`🌀 ตรวจพบรอยแยกสุ่มที่「${riftCheck.rift.zone_name}」!`);
    }
    if (zoneId === TOWER_ZONE_ID && app.trackedQuestId === TOWER_ZONE_ID) {
      app.trackedQuestId = app.save.quests.active_quest_ids[0] || null;
    }
    app.owRenderer.snapPartnerToHero(app.core.world.player.x, app.core.world.player.y);
    playZoneBgm(zoneId);
    refreshOverworldHud();
    refreshQuestGuideHud();
    return map;
  } finally {
    app.zoneLoading = false;
  }
}

// =========================================================================
// 3. OVERWORLD HUD, INTERACTIONS, SHOPS & PAUSE MENU
// =========================================================================
function refreshOverworldHud() {
  if (!app.save) return;
  $('btnTowerGuide').hidden = app.save.world.current_zone_id !== 'zone_border_town';
  const retTownBtn = $('btnReturnTown');
  if (retTownBtn) retTownBtn.hidden = app.save.world.current_zone_id === 'zone_border_town' || app.save.world.current_zone_id === TOWER_ZONE_ID;
  $('btnLeaveTower').hidden = app.save.world.current_zone_id !== TOWER_ZONE_ID;
  const z = app.core.registry.zonesById.get(app.save.world.current_zone_id);
  $('hudZone').textContent = z ? `${z.name_th} (Lv.${z.min_level}–${z.max_level})` : app.save.world.current_zone_id;
  $('hudGold').textContent = Number(app.save.player.gold || 0).toLocaleString();
  $('hudDex').textContent = (app.save.bestiary.caught_species || []).length;

  const mins = app.save.world.in_game_minutes ?? 540;
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  const icon = (mins >= 1170 || mins < 330) ? '🌙' : (mins >= 1080 ? '🌅' : '☀️');
  const lunarEv = getActiveLunarEvent(app.save);
  const clockEl = $('hudClock');
  if (clockEl) {
    if (lunarEv) {
      clockEl.textContent = `${lunarEv.icon} ${hh}:${mm} ${lunarEv.short_th}`;
      clockEl.style.color = lunarEv.color;
      clockEl.title = `${lunarEv.icon} ${lunarEv.name_th}: ${lunarEv.summary_th} (แตะเพื่อดูรายละเอียด)`;
      const lunarKey = `${getCurrentNightId(app.save)}:${lunarEv.id}`;
      if (app._lastAnnouncedLunarKey !== lunarKey) {
        app._lastAnnouncedLunarKey = lunarKey;
        showToast(`${lunarEv.icon} ${lunarEv.name_th} มาเยือนแล้ว! (${lunarEv.summary_th})`);
      }
    } else {
      clockEl.textContent = `${icon} ${hh}:${mm}`;
      clockEl.style.color = '';
      clockEl.title = 'เวลาในโลก Valdoria (กลางคืน 19:30–05:30 มีโอกาสเกิดคืนจันทราสีเลือด / แสงออโรร่า)';
    }
    clockEl.style.cursor = 'pointer';
    if (!clockEl._lunarBound) {
      clockEl._lunarBound = true;
      clockEl.onclick = () => {
        const curEv = getActiveLunarEvent(app.save);
        if (curEv) {
          showToast(`${curEv.icon} ${curEv.name_th}: ${curEv.summary_th}`);
        } else {
          showToast('☀️ คืนปกติ — ช่วงกลางคืน (19:30–05:30) มีโอกาสเกิด 🩸 คืนจันทราสีเลือด หรือ 🌌 คืนแสงออโรร่า!');
        }
      };
    }
  }

  const repelBadge = $('hudRepelBadge');
  const repelStepsEl = $('hudRepelSteps');
  const rSteps = Number((app.save.world && app.save.world.repel_steps) || 0);
  if (repelBadge && repelStepsEl) {
    repelBadge.style.display = rSteps > 0 ? 'inline-block' : 'none';
    if (rSteps > 0) repelStepsEl.textContent = rSteps;
  }
  refreshHuntChainBadge();
  refreshGroundBadge();
  if (app.minimap && app.minimapMode === 'local' && app.core.world.currentMap) {
    $('owMinimapFoot').textContent = app.minimap.getMapTileLegend(app.core.world.currentMap);
  }

  const strip = $('owPartyStrip');
  strip.innerHTML = '';
  (app.save.party || []).forEach((m, idx) => {
    const stats = app.core.progression.calculateStats(m);
    const expP = app.core.progression.getExpProgress(m);
    const pct = Math.max(0, Math.min(100, (m.current_hp / Math.max(1, stats.hp)) * 100));
    const col = pct > 50 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444';
    const div = document.createElement('div');
    div.className = 'mini-mon';
    div.title = `HP ${m.current_hp}/${stats.hp} · EXP ${expP.expInLevel}/${expP.expForLevel} (${expP.pct.toFixed(0)}%) — คลิกดูสกิลและรายละเอียด`;
    div.onclick = () => { if (app.menuCtrl) app.menuCtrl.selectedPartyIdx = idx; openMenu('party'); };
    div.innerHTML = `
      <canvas id="miniM_${idx}" width="64" height="64"></canvas>
      <div style="flex:1;min-width:0;">
        <div style="font-size:10.5px;font-weight:800;color:${idx === 0 ? '#fde047' : '#f1f5f9'};">Lv.${m.level}</div>
        <div style="height:5px;background:#1e293b;border-radius:99px;overflow:hidden;margin-top:2px;">
          <div style="width:${pct.toFixed(0)}%;height:100%;background:${col};"></div>
        </div>
        <div style="height:3.5px;background:#0b1324;border-radius:99px;overflow:hidden;margin-top:2px;">
          <div style="width:${expP.pct.toFixed(1)}%;height:100%;background:linear-gradient(90deg,#0284c7,#38bdf8);"></div>
        </div>
      </div>`;
    strip.appendChild(div);
    const drawMini = () => {
      const mc = getTransparentMonsterCanvas(m.species_id, m.stage, m.is_shiny);
      const cv = $(`miniM_${idx}`);
      if (cv && mc.ready && mc.canvas) {
        const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, 64, 64); g.drawImage(mc.canvas, 0, 0, 64, 64);
      } else if (cv) setTimeout(drawMini, 120);
    };
    drawMini();
  });
}

function openOverworldDialog(speaker, text, choices = null) {
  app.dialogOpen = true;
  app.sound.playSfx('sfx_ui_dialog');
  $('owDialogSpk').textContent = speaker;
  $('owDialogTxt').textContent = text;
  const chBox = $('owDialogChoices');
  chBox.innerHTML = '';
  if (Array.isArray(choices) && choices.length > 0) {
    choices.forEach((c) => {
      const b = document.createElement('button');
      b.textContent = c.label;
      b.onclick = () => { closeOverworldDialog(); c.onClick(); };
      chBox.appendChild(b);
    });
  } else {
    const ok = document.createElement('button');
    ok.textContent = 'ตกลง (Space / E)';
    ok.onclick = () => closeOverworldDialog(true);
    chBox.appendChild(ok);
  }
  $('owDialog').classList.add('open');
  $('owDialog').scrollTop = 0;
}

function openNpcDialog(npc, speaker, notice, choices = null) {
  const conversation = getNpcConversation(
    app.core.registry.raw.dialogue, app.save.world.current_zone_id, npc, app.save,
  );
  buildNpcDialog(conversation, speaker, notice, choices, openOverworldDialog)();
}

function closeOverworldDialog(withSound = false) {
  if (withSound && app.dialogOpen) app.sound.playSfx('sfx_ui_back');
  app.dialogOpen = false;
  $('owDialog').classList.remove('open');
}

function legendaryBattleHint(species, minLevel, maxLevel = minLevel) {
  if (species?.rarity !== 'Legendary') return '';
  const weaknesses = Object.entries(ELEMENT_META)
    .filter(([element]) => app.core.registry.getTypeMultiplier(element, species.elements) > 1)
    .map(([, meta]) => meta.th);
  const level = minLevel === maxLevel ? minLevel : `${minLevel}–${maxLevel}`;
  return ` [Lv.${level}${weaknesses.length ? ` · แพ้ธาตุ ${weaknesses.join(', ')}` : ''}]`;
}

const QUEST_HOURS = {
  Day: { label: '06:00–17:59', start: 360, wait: 'รอถึงรุ่งเช้า' },
  Night: { label: '18:00–05:59', start: 1080, wait: 'รอถึงค่ำ' },
  Midnight: { label: '00:00–00:59', start: 0, wait: 'รอถึงเที่ยงคืน' },
};

function waitForQuestTime(requirement, onReady = null) {
  const hours = QUEST_HOURS[requirement];
  return [
    { label: hours.wait, onClick: () => {
      app.save.world.in_game_minutes = hours.start;
      refreshOverworldHud();
      onReady?.();
    } },
    { label: 'ไว้คราวหน้า', onClick: () => {} },
  ];
}

function playQuestScene(sceneId) {
  const story = app.core.story;
  const render = (entry) => {
    const advance = (choiceId) => {
      const result = story.advanceDialogue(app.save, choiceId);
      if (result.done) result.questUpdates?.completed.forEach(announceQuestCompletion);
      else render(result.next);
    };
    if (!entry) return;
    const { node, speaker } = entry;
    const choices = node.choices?.map((choice) => ({
      label: choice.label, onClick: () => advance(choice.choice_id),
    })) || [{ label: 'ถัดไป', onClick: () => advance(null) }];
    openOverworldDialog(speaker.name, node.text, choices);
  };
  render(story.startScene(sceneId));
}

function acceptBountyQuest(quest) {
  if (quest.completion?.deliver_items) {
    const next = structuredClone(app.save);
    if (!next.quests.active_quest_ids.includes(quest.quest_id)) next.quests.active_quest_ids.push(quest.quest_id);
    if (!persistSaveChange(next)) return;
  }
  if (!app.save.quests.active_quest_ids.includes(quest.quest_id)) {
    app.save.quests.active_quest_ids.push(quest.quest_id);
  }
  app.trackedQuestId = quest.quest_id;
  if (questBattleIds(quest).length && tryCompleteQuest(quest.quest_id)) return;
  app.sound.playSfx('sfx_ui_confirm');
  refreshQuestGuideHud();
  showToast(`📌 รับภารกิจ: ${quest.title}`);
}

function openExpeditionBoard() {
  const title = 'กระดานสำรวจสมาคม';
  const { story, registry } = app.core;
  const current = getExpedition(app.save);
  if (current) {
    const quest = registry.questsById.get(current.quest_id);
    const name = getMonsterDisplayName(current.monster);
    const ready = current.steps_left === 0;
    const finish = (cancel) => {
      const next = structuredClone(app.save);
      const resolved = resolveExpedition(next, story, cancel);
      if (!resolved || !persistSaveChange(next)) return;
      if (app.trackedQuestId === resolved.quest_id) app.trackedQuestId = null;
      refreshOverworldHud();
      refreshQuestGuideHud();
      const reward = cancel ? '' : ` · ได้ ${quest.reward_gold} G และ ${expeditionRewardNames(quest, registry)}`;
      openOverworldDialog(title, `${name} กลับเข้ากล่องอสูรแล้ว${reward}`);
    };
    openOverworldDialog(title,
      `${quest.title} · ${name} · ${ready ? 'กลับมาถึงแล้ว พร้อมรับอสูรและรางวัล' : `เหลืออีก ${current.steps_left} ก้าว`}`,
      [
        ready ? { label: 'รับอสูรและของที่หาได้', onClick: () => finish(false) }
          : { label: 'เรียกอสูรกลับ (สละรางวัล)', onClick: () => finish(true) },
        { label: 'ดูเควสกู้ภัยอสูร', onClick: openRescueBoard },
        { label: 'ไว้ทีหลัง', onClick: () => {} },
      ]);
    return;
  }
  const jobs = [...registry.questsById.values()].filter(q => q.completion?.expedition && story.prerequisitesMet(app.save, q));
  if (!jobs.length) {
    openOverworldDialog(title, 'เลือกอสูรคู่หูตัวแรกก่อน แล้วกลับมารับงานสำรวจได้');
    return;
  }
  openOverworldDialog(title, 'ส่งอสูรที่ยังแข็งแรงจากกล่องได้ครั้งละ 1 ตัว ความคืบหน้านับจากก้าวเดินของคุณ อสูรเผ่าที่เหมาะกับงานใช้ก้าวเพียงครึ่งเดียว', [
    ...jobs.map(quest => ({ label: quest.title, onClick: () => chooseExpeditionMonster(quest) })),
    { label: 'ดูเควสกู้ภัยอสูร', onClick: openRescueBoard },
    { label: 'ไว้ทีหลัง', onClick: () => {} },
  ]);
}

function openRescueBoard() {
  const { registry, story } = app.core;
  const title = 'เควสกู้ภัยอสูร';
  const choices = [];
  const quests = [...registry.questsById.values()].filter(quest => quest.completion?.rescue);
  for (const quest of quests) {
    if (!story.prerequisitesMet(app.save, quest) || app.save.quests.completed_quest_ids.includes(quest.quest_id)) continue;
    const active = story.isQuestActive(app.save, quest.quest_id);
    const ready = story.canCompleteQuest(app.save, quest);
    choices.push({ label: `${ready ? 'ส่งงาน' : active ? 'นำทาง' : 'รับงาน'} · ${quest.title}`, onClick: () => {
      if (ready) {
        const next = structuredClone(app.save);
        if (story.completeQuest(next, quest.quest_id) && persistSaveChange(next)) {
          announceQuestCompletion(quest.quest_id);
          openOverworldDialog(title, `${quest.completion.rescue.name} ปลอดภัยแล้ว · ได้ ${quest.reward_gold} G และ ${expeditionRewardNames(quest, registry)}`);
        }
      } else {
        if (!active) {
          const next = structuredClone(app.save);
          next.quests.active_quest_ids.push(quest.quest_id);
          if (!persistSaveChange(next)) return;
        }
        app.trackedQuestId = quest.quest_id;
        refreshQuestGuideHud();
        const zone = registry.zonesById.get(quest.completion.rescue.zone_id);
        openOverworldDialog(quest.title, `${zone.name_th} · ${quest.objective}`);
      }
    } });
  }
  const message = choices.length ? 'รับงานแล้วพาทีมหลักไปช่วยอสูรในพื้นที่ เมื่อช่วยได้ให้กลับมารายงานที่นี่'
    : 'ยังไม่มีงานกู้ภัยใหม่ ลองกลับมาหลังผ่านบทฝึกจับอสูรที่ชายป่าสนหมอก';
  choices.push({ label: 'กลับไปกระดานสำรวจ', onClick: openExpeditionBoard });
  openOverworldDialog(title, message, choices);
}

function markRescueSafe(questId, treatment = false) {
  const next = structuredClone(app.save);
  if (!app.core.story.secureRescue(next, questId, treatment) || !persistSaveChange(next)) return false;
  app.trackedQuestId = questId;
  refreshQuestGuideHud();
  return true;
}

function openRescueVictim(npc) {
  const questId = npc.rescue_quest_id;
  const { registry, story } = app.core;
  const quest = registry.questsById.get(questId);
  const rescue = quest.completion.rescue;
  if (!story.canRescue(app.save, quest)) {
    openNpcDialog(npc, rescue.name, app.save.quests.story_flags[rescue.safe_flag]
      ? 'อสูรตัวนี้ปลอดภัยแล้ว' : 'รับเควสกู้ภัยของอสูรตัวนี้ที่กระดานสำรวจในเมืองชายแดน');
    return;
  }
  const stock = app.save.inventory.find(item => item.item_id === rescue.treatment_item)?.qty || 0;
  const medicine = registry.itemsById.get(rescue.treatment_item).name_th;
  const choices = [{ label: rescue.battle_label, onClick: () => startRescueBattle(quest) }];
  if (stock) choices.push({ label: rescue.treatment_label, onClick: () => {
    if (markRescueSafe(questId, true)) openNpcDialog(npc, rescue.name, 'ช่วยอสูรสำเร็จแล้ว กลับไปรายงานที่กระดานสำรวจ');
  } });
  choices.push({ label: 'กลับมาใหม่', onClick: () => {} });
  openNpcDialog(npc, rescue.name, `${rescue.hint} · ทางรักษาใช้ ${medicine} ×1 (มี ${stock})`, choices);
}

function getMonsterDisplayName(monster) {
  return monster.nickname || app.core.registry.getStageInfo(monster.species_id, monster.stage)?.name || monster.species_id;
}

function expeditionRewardNames(quest, registry) {
  const counts = new Map();
  for (const id of quest.reward_items) counts.set(id, (counts.get(id) || 0) + 1);
  return [...counts].map(([id, count]) => {
    const name = registry.itemsById.get(id)?.name_th || id;
    return count > 1 ? `${name} ×${count}` : name;
  }).join(', ');
}

function chooseExpeditionMonster(quest, page = 0) {
  const { area, tribe, steps } = quest.completion.expedition;
  const { story, registry } = app.core;
  const available = app.save.storage_box.filter(monster => monster.current_hp > 0)
    .map(monster => ({ monster, steps: expeditionDuration(quest, monster, registry) }))
    .sort((a, b) => a.steps - b.steps);
  const title = quest.title;
  const size = 5;
  const choices = available.slice(page * size, (page + 1) * size).map(({ monster, steps }) => ({
    label: `${getMonsterDisplayName(monster)} · Lv.${monster.level} · ${steps} ก้าว`,
    onClick: () => {
      const next = structuredClone(app.save);
      if (!startExpedition(next, quest, monster.uid, story) || !persistSaveChange(next)) return;
      app.trackedQuestId = quest.quest_id;
      refreshQuestGuideHud();
      openOverworldDialog(title, `${getMonsterDisplayName(monster)} ออกไป${area}แล้ว เดินอีก ${steps} ก้าวแล้วกลับมาที่กระดาน`);
    },
  }));
  if (page > 0) choices.push({ label: 'หน้าก่อน', onClick: () => chooseExpeditionMonster(quest, page - 1) });
  if ((page + 1) * size < available.length) choices.push({ label: 'หน้าถัดไป', onClick: () => chooseExpeditionMonster(quest, page + 1) });
  choices.push({ label: 'กลับไปเลือกงาน', onClick: openExpeditionBoard });
  const rewards = expeditionRewardNames(quest, registry);
  openOverworldDialog(title, available.length
    ? `${area} · ${steps} ก้าว หรือ ${Math.ceil(steps / 2)} ก้าวสำหรับเผ่า ${tribe} · รางวัล ${quest.reward_gold} G และ ${rewards}`
    : 'ยังไม่มีอสูรพร้อมออกสำรวจในกล่อง ย้ายอสูรสำรองที่มี HP จากทีมไปไว้ในกล่องก่อน', choices);
}

function refreshHuntChainBadge() {
  const badge = $('hudChainBadge');
  const numEl = $('hudChainCount');
  if (!badge || !numEl || !app.save) return;
  const info = getHuntChainState(app.save, app.save.world?.current_zone_id);
  if (info.count > 0) {
    badge.style.display = 'inline-block';
    numEl.textContent = info.count;
    badge.classList.toggle('tier-2', info.tier === 2);
    badge.classList.toggle('tier-3', info.tier >= 3);
    badge.title = `🔥 Hunt Chain ×${info.count} (${info.label}) · EXP +${Math.round((info.expMult - 1) * 100)}% · ทอง +${Math.round((info.goldMult - 1) * 100)}%`;
  } else {
    badge.style.display = 'none';
  }
  refreshRiftBadge();
}

function refreshRiftBadge() {
  const rb = $('hudRiftBadge');
  if (!rb || !app.save) return;
  const rift = getActiveRift(app.save);
  if (!rift) {
    rb.style.display = 'none';
    return;
  }
  const here = app.save.world?.current_zone_id === rift.zone_id;
  rb.style.display = 'inline-block';
  rb.classList.toggle('here', here);
  rb.textContent = here ? `🌀 รอยแยก (${rift.progress}/${rift.target})` : `🌀 ${rift.zone_name}`;
  rb.title = `รอยแยกสุ่มที่ ${rift.zone_name} (${rift.progress}/${rift.target}) · คลิกดูรายละเอียด`;
}

function openRiftInfo() {
  if (!app.save) return;
  const rift = getActiveRift(app.save);
  if (!rift) {
    openOverworldDialog('🌀 รอยแยกสุ่มบนแผนที่โลก', 'วันนี้ยังไม่มีรอยแยกเกิดขึ้นบนแผนที่โลก (โอกาสเกิด 35% ต่อวันในเกม)');
    return;
  }
  const here = app.save.world?.current_zone_id === rift.zone_id;
  openOverworldDialog(
    `🌀 รอยแยกสุ่ม · ${rift.zone_name}`,
    `ความคืบหน้าผนึกรอยแยก: ${rift.progress}/${rift.target} · ในโซนนี้มีโอกาสพบอสูรอัลฟ่าแห่งรอยแยก (15% · ดรอปวัสดุ+ทอง+GP) และเพิ่มโอกาส Soul-Glint +1 รอบ\n${here ? '✅ คุณอยู่ในเขตรอยแยกแล้ว เดินสำรวจเพื่อปราบหรือจับอสูรได้เลย!' : `📍 เดินทางไปยัง「${rift.zone_name}」เพื่อสำรวจและผนึกรอยแยกวันนี้`}`,
    [{ label: 'รับทราบ', onClick: () => {} }],
  );
}

function openGuildBountyBoard() {
  if (!app.save) return;
  ensureGuildBountiesState(app.save, app.core.registry);
  app.workshopMode = 'guild_bounty';
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  renderGuildBountyBoard();
  $('townWorkshopModal').classList.add('open');
}

function renderGuildBountyBoard() {
  const st = ensureGuildBountiesState(app.save, app.core.registry);
  const rank = getGuildRankInfo(st.gp);
  $('workshopTitle').textContent = `📜 กระดานล่าค่าหัวสมาคม · แรงก์ ${rank.rank}`;
  $('workshopResources').textContent = `💰 ${Number(app.save.player.gold || 0).toLocaleString()} G · ⭐ ${rank.gp} GP`;
  const body = $('workshopBody');
  const nextTxt = rank.nextRank
    ? `อีก ${rank.gpToNext} GP → แรงก์ ${rank.nextRank.rank} (${rank.nextRank.title})`
    : '👑 แรงก์สูงสุดแห่งสมาคมวัลโดเรียแล้ว!';

  const cards = st.contracts.map((c) => {
    const done = c.progress >= c.target;
    const itemName = app.core.registry.itemsById.get(c.item_id)?.name_th || c.item_id;
    const bonusGold = Math.round(c.gold * (1 + (rank.goldBonusPct || 0) / 100));
    return `
      <div style="padding:11px 13px;border-radius:10px;border:1px solid ${done ? '#4ade80' : '#334155'};background:${done ? 'rgba(20,83,45,0.34)' : 'rgba(15,23,42,0.82)'};display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="flex:1;min-width:210px;">
          <div style="font-size:13px;font-weight:900;color:${done ? '#86efac' : '#f8fafc'};">${escapeHtml(c.title)}</div>
          <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">${escapeHtml(c.desc)}</div>
          <div style="font-size:11px;color:#fde68a;margin-top:4px;">รางวัล: 💰 ${bonusGold.toLocaleString()} G · ⭐ +${c.gp} GP · 🎁 ${escapeHtml(itemName)} ×${c.item_qty || 1}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:12px;font-weight:800;color:${done ? '#4ade80' : '#94a3b8'};margin-bottom:5px;">${c.progress} / ${c.target}</div>
          <button class="hud-btn btn-claim-bounty" data-cid="${c.id}" ${done ? '' : 'disabled'} style="background:${done ? '#15803d' : '#1e293b'};border-color:${done ? '#4ade80' : '#475569'};">
            ${done ? '🎁 รับรางวัล' : 'กำลังทำ'}
          </button>
        </div>
      </div>`;
  }).join('');

  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:10px 12px;border-radius:10px;background:rgba(30,41,59,0.75);border:1px solid #475569;margin-bottom:12px;">
      <div>
        <div style="font-size:13px;font-weight:900;color:${rank.color};">🏅 แรงก์ ${rank.rank} · ${escapeHtml(rank.title)} (${rank.gp} GP)</div>
        <div style="font-size:11px;color:#cbd5e1;margin-top:2px;">โบนัสรางวัลทอง +${rank.goldBonusPct}% · สำเร็จแล้ว ${st.completed_count} สัญญา · ${escapeHtml(nextTxt)}</div>
      </div>
      <button id="btnRefreshBounties" class="hud-btn" style="background:#1e3a5f;border-color:#38bdf8;">🔄 รีเฟรชสัญญา (${BOUNTY_REFRESH_COST} G)</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">${cards}</div>`;

  body.querySelectorAll('.btn-claim-bounty').forEach((btn) => {
    btn.onclick = () => {
      const res = claimGuildBounty(app.save, btn.dataset.cid, app.core.progression, app.core.registry);
      if (!res.ok) { showToast(res.error); return; }
      app.sound.playSfx('sfx_ui_confirm');
      const itemName = app.core.registry.itemsById.get(res.item_id)?.name_th || res.item_id;
      showToast(`📜 รับรางวัลสัญญาแล้ว! +${res.gold.toLocaleString()} G · +${res.gp} GP · ${itemName} ×${res.item_qty}`);
      if (res.rankedUp) {
        showToast(`🏅 เลื่อนแรงก์สมาคมเป็น「${res.newRank.rank} · ${res.newRank.title}」!`);
      }
      refreshOverworldHud();
      renderGuildBountyBoard();
    };
  });
  const btnRef = $('btnRefreshBounties');
  if (btnRef) {
    btnRef.onclick = () => {
      const res = refreshGuildBounties(app.save, app.core.registry);
      if (!res.ok) { app.sound.playSfx('sfx_ui_cancel'); showToast(res.error); return; }
      app.sound.playSfx('sfx_ui_select');
      showToast('🔄 สุ่มสัญญาภารกิจชุดใหม่แล้ว!');
      refreshOverworldHud();
      renderGuildBountyBoard();
    };
  }
}

function openPartnerBondMenu() {
  if (!app.save) return;
  const ready = getClaimableBondMilestones(app.save);
  if (!ready.length) {
    const lead = (app.save.party || [])[0];
    const trust = lead ? Number(lead.trust || 0) : 0;
    openOverworldDialog(
      '💛 สายสัมพันธ์อสูรคู่หู',
      `ยังไม่มีเหตุการณ์สายสัมพันธ์ใหม่ที่พร้อมปลดล็อก (คู่หูนำทีมมี Trust ${trust}/255)\nเดินทางและร่วมต่อสู้กับอสูรในทีมเพื่อปลดล็อกเรื่องราวพิเศษและรางวัลที่ Trust 100 / 200 / 255!`,
    );
    return;
  }
  const choices = ready.slice(0, 4).map(({ monster, milestone }) => {
    const stg = app.core.registry.getStageInfo(monster.species_id, monster.stage);
    const mName = monster.nickname || stg?.name || `#${monster.species_id}`;
    return {
      label: `${milestone.badge} ${mName} · ${milestone.title}`,
      onClick: () => {
        const res = claimBondMilestone(app.save, monster, milestone.tier, app.core.progression, app.core.registry);
        if (!res.ok) { showToast(res.error); return; }
        const gpRes = addGuildPoints(app.save, res.gp);
        app.sound.playSfx('sfx_heal');
        const itemName = app.core.registry.itemsById.get(res.item_id)?.name_th || res.item_id;
        refreshOverworldHud();
        openOverworldDialog(
          `${milestone.badge} ${res.monsterName} · ${milestone.title}`,
          `${res.storyText}\n\n🎁 รางวัลสายสัมพันธ์: 💰 ${res.gold.toLocaleString()} G · ⭐ +${res.gp} GP · ${itemName} ×${res.item_qty}${gpRes.rankedUp ? `\n🏅 เลื่อนแรงก์สมาคมเป็น ${gpRes.rank.rank}!` : ''}`,
        );
      },
    };
  });
  choices.push({ label: 'ไว้ทีหลัง', onClick: () => {} });
  openOverworldDialog('💛 สายสัมพันธ์อสูรคู่หู', `มีเหตุการณ์สายสัมพันธ์พร้อมปลดล็อก ${ready.length} รายการ! เลือกอสูรเพื่อรับชมและรับรางวัล:`, choices);
}

function openQuickGuideModal() {
  app.workshopMode = 'quick_guide';
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  $('workshopTitle').textContent = '📖 คู่มือผู้ผูกวิญญาณฉบับสมบูรณ์ (SOULBOUND v1.11)';
  $('workshopResources').textContent = '409 สายพันธุ์ · 39 แมพ · 263 สกิล';
  const sec = (title, color, lines) => `
    <div style="padding:10px 12px;border-radius:9px;background:rgba(15,23,42,0.88);border:1px solid #334155;">
      <div style="font-size:12.5px;font-weight:900;color:${color};margin-bottom:4px;">${title}</div>
      <div style="font-size:11.5px;color:#cbd5e1;line-height:1.6;">${lines.map((l) => `• ${l}`).join('<br/>')}</div>
    </div>`;
  $('workshopBody').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${sec('📘 สกิล 263 ท่า, คัมภีร์สกิล & ทบทวนท่าเก่า', '#7dd3fc', [
        '<b>เรียนท่าเก่า / ท่าใหม่ / ท่าประจำตัว (300 G):</b> คุยกับ <b>ปรมาจารย์เซน</b> ที่จัตุรัสเมืองชายแดนป่าสนหมอก (มีทั้งหมด <b>263 สกิล</b> รวมสายบัฟ/ดีบัฟ/สถานะ 90 ท่า และท่าประจำตัว 44 ท่า)',
        '<b>📜 หลอมคัมภีร์สกิลพิเศษ (ลิเลียน่า):</b> ใช้ Soul + ทอง หลอมคัมภีร์สกิลสาย PvP 12 ท่า (เช่น Tailwind, Reflect, Trick Room, Parting Hex, Fake Out) สอนให้มอนสเตอร์ในทีมได้อิสระ',
        '<b>ท่าจับอสูรพิเศษ:</b> <b>คมดาบออมมือ (800 G)</b> เหลือ HP อย่างน้อย 1 เสมอ · <b>เขี้ยวแบ่งวิญญาณ (1,200 G)</b> ลดไม่เกิน 50% ของ HP ปัจจุบัน · <b>🏃 โอกาสหนีมอนป่า:</b> คำนวณตามค่า SPE (เร็วกว่าหนี 100%, ช้ากว่าโอกาสเพิ่ม +20% ทุกครั้งที่ลอง)',
      ])}
      ${sec('📖 สารานุกรม 409 สายพันธุ์, Bestiary Tracker & ป้ายจับแล้ว', '#86efac', [
        '<b>Bestiary Tracker:</b> เปิดเมนู → สารานุกรม → กดตัวกรอง <b>🆕 ยังไม่จับ</b> เพื่อดูแมพที่เกิด + อัตราเจอ (%) ของทุกสายพันธุ์ พร้อมปุ่ม <b>📍 นำทางไปจับ</b> และ <b>✈️ วาร์ปไปเลย</b>',
        '<b>สถานะตอนต่อสู้:</b> เจอตัวที่เคยจับแล้วใน <b>สายวิวัฒนาการเดียวกัน</b> จะขึ้นป้าย <b>💍 จับแล้ว</b> ทันที และตัวป่าใหม่จะขึ้น <b>🆕 ยังไม่เคยจับ</b>',
      ])}
      ${sec('✨ Soul Sacrifice, ปลุกพลัง ★1–★5, 65 Rare Abilities & ผสมพันธุ์', '#c084fc', [
        '<b>Soul Sacrifice (PC Box):</b> ย่อยอสูรที่ไม่ใช้รับ <b>Soul</b> เพื่อนำมา <b>ปลุกพลัง ★1–★5</b> (ปลดล็อกออร่า 5 ระดับในสนามสู้และเพิ่มสเตตัสตามระดับหายาก)',
        '<b>65 Rare Personal Abilities:</b> ความสามารถแรร์ช่องที่ 2 (สุ่มติด 18% · Shiny 65%) และสามารถหลอม/รีโรลใหม่ได้ในหน้าข้อมูลอสูร',
        '<b>🥚 ผสมพันธุ์ & ตู้อบไข่:</b> จับคู่พ่อ-แม่ใน PC Box (10,000 G + 15 Soul) เพื่อสืบทอด 3 IV สูงสุด + โอกาสสืบทอด Rare Ability 50–70% + โอกาส Shiny สูงสุด 10×',
      ])}
      ${sec('⚔️ ลานประลอง PvP, แลกเปลี่ยนมอนสเตอร์ & ระบบกันโคลน', '#f9a8d4', [
        '<b>PvP สด & รหัสทีม:</b> สร้างห้อง 6 หลักดวลสด 1v1/2v2 (Lv.50 หรือ Free) · <b>กฎเหล็ก Legendary สูงสุด 1 ตัว/ทีม</b> · <b>จับเวลา 30 วิ/เทิร์น</b> · ปุ่มยอมแพ้ต้องกดยืนยัน 2 ครั้งป้องกันพลาด',
        '<b>แลกมอนสเตอร์กับเพื่อน:</b> ใช้รหัสห้อง 6 หลัก + ยืนยัน 2 ขั้น (2-Phase Commit) พร้อม <b>รหัส DNA (origin_uid)</b> ป้องกันการปั้มและห้ามใช้ตัวโคลนซ้ำใน PvP',
      ])}
      ${sec('🗺️ โลก Valdoria 39 แมพ, คืนพิเศษ, เครื่องรางทีม & หอคอยไร้สิ้นสุด', '#fde047', [
        '<b>🔮 เครื่องรางประจำทีม (Soul Relics · 8 ชิ้น):</b> ซื้อได้ที่ <b>ร้านคลาร่า (เมืองชายแดน)</b> และสวมใส่ได้ 1 ชิ้นในหน้าเมนู <b>ปาร์ตี้</b> (EXP +10%, ทอง +12%, จับ +8%, ฟักไข่ไว +35%, Soul +12%, ฮีลหลังสู้ 8%, Shiny +25%, ขยายโบนัสคืนพิเศษ 1.4×)',
        '<b>🩸 คืนจันทราสีเลือด & 🌌 คืนแสงออโรร่า:</b> สุ่มเกิดช่วงกลางคืน (19:30–05:30) — แตะที่นาฬิกาด้านบนเพื่อดูโบนัส (EXP/ทอง +20%, +1 Soul จากอสูรป่า, โอกาส Shiny +1 รอบ)',
        '<b>39 แมพ & Hunt Chain:</b> สำรวจครบ 39 โซน พร้อมเผ่า <b>⚙️ Construct</b>, <b>🦴 Ancient Fossils</b> และ <b>✨ Spirit</b> · ล่าต่อเนื่อง 10 / 25 / 50+ รับโบนัส IV/Shiny',
      ])}
      ${sec('🔄 ระบบอัพเดทแพทช์อัตโนมัติ (OTA Patch)', '#38bdf8', [
        '<b>อัพเดทง่ายไม่ต้องลง APK ใหม่:</b> กดปุ่ม <b>🔄 อัพเดทแพทช์</b> ที่หน้า Title Screen เพื่อโหลดไฟล์แพทช์ล่าสุดจาก GitHub Pages ได้ทันที (เซฟเดิมอยู่ครบ 100%)',
      ])}
      <div style="display:flex;justify-content:flex-end;margin-top:4px;">
        <button id="btnQuickGuideCloseBottom" class="hud-btn" style="background:#334155;border-color:#94a3b8;padding:7px 18px;font-weight:800;">✕ ปิดคู่มือ</button>
      </div>
    </div>`;
  const closeBottom = $('btnQuickGuideCloseBottom');
  if (closeBottom) closeBottom.onclick = closeWorkshopModal;
  const modal = $('townWorkshopModal');
  modal.style.zIndex = '1200';
  modal.classList.add('open');
}

function openTypeChartModal(selectedEl = null) {
  const tc = app.core?.registry?.raw?.typeChart;
  if (!tc || !tc.elements || !tc.matrix) return;
  app.workshopMode = 'type_chart';
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  renderTypeChartModal(selectedEl || tc.elements[0]);
  const modal = $('townWorkshopModal');
  modal.style.zIndex = '1200';
  modal.classList.add('open');
}

function renderTypeChartModal(selectedEl) {
  const tc = app.core.registry.raw.typeChart;
  const elements = tc.elements || [];
  const matrix = tc.matrix || {};
  const activeEl = elements.includes(selectedEl) ? selectedEl : elements[0];
  $('workshopTitle').textContent = '📊 ตารางแพ้-ชนะ 10 ธาตุ & สถานะผิดปกติ';
  $('workshopResources').textContent = 'แตะเลือกธาตุเพื่อไฮไลต์';
  const body = $('workshopBody');

  const pill = (el, isBtn = false) => {
    const m = ELEMENT_META[el] || ELEMENT_META.Neutral;
    const sel = isBtn && el === activeEl;
    if (isBtn) {
      return `<button class="btn-tc-el" data-tc-el="${el}" style="padding:4px 9px;border-radius:99px;font-size:11.5px;font-weight:800;cursor:pointer;background:${m.bg};color:${m.text};border:${sel ? '2px solid #fde047' : `1px solid ${m.border}`};box-shadow:${sel ? '0 0 8px rgba(253,224,71,0.5)' : 'none'};">${m.th}</button>`;
    }
    return `<span style="display:inline-block;padding:2px 7px;border-radius:99px;font-size:11px;font-weight:800;background:${m.bg};color:${m.text};border:1px solid ${m.border};">${m.th}</span>`;
  };

  const strongAtk = elements.filter((def) => Number(matrix[activeEl]?.[def] ?? 1) > 1);
  const weakAtk = elements.filter((def) => Number(matrix[activeEl]?.[def] ?? 1) < 1);
  const weakDef = elements.filter((atk) => Number(matrix[atk]?.[activeEl] ?? 1) > 1);
  const resistDef = elements.filter((atk) => Number(matrix[atk]?.[activeEl] ?? 1) < 1);

  const fmtList = (arr) => arr.length ? arr.map((e) => pill(e)).join(' ') : '<span style="color:#64748b;font-size:11px;">ไม่มี</span>';

  const headerCells = elements.map((el) => {
    const m = ELEMENT_META[el] || ELEMENT_META.Neutral;
    return `<th style="padding:4px 3px;font-size:10px;background:${el === activeEl ? '#1e3a8a' : '#0f172a'};color:${m.text};border:1px solid #1e293b;min-width:34px;">${m.th}</th>`;
  }).join('');

  const rowsHtml = elements.map((atk) => {
    const am = ELEMENT_META[atk] || ELEMENT_META.Neutral;
    const isRow = atk === activeEl;
    const cells = elements.map((def) => {
      const v = Number(matrix[atk]?.[def] ?? 1);
      const isCol = def === activeEl;
      const bg = v > 1 ? 'rgba(22,163,74,0.36)' : v < 1 ? 'rgba(220,38,38,0.30)' : (isRow || isCol ? 'rgba(51,65,85,0.45)' : 'transparent');
      const col = v > 1 ? '#86efac' : v < 1 ? '#fca5a5' : '#64748b';
      const txt = v > 1 ? '2×' : v < 1 ? '½' : '·';
      return `<td style="text-align:center;padding:4px 2px;font-size:11px;font-weight:${v !== 1 ? '900' : '400'};background:${bg};color:${col};border:1px solid #1e293b;">${txt}</td>`;
    }).join('');
    return `<tr><th style="padding:4px 6px;font-size:10.5px;text-align:left;background:${isRow ? '#1e3a8a' : '#0f172a'};color:${am.text};border:1px solid #1e293b;white-space:nowrap;">${am.th}</th>${cells}</tr>`;
  }).join('');

  const statusHtml = (tc.status_conditions || []).slice(0, 6).map((sc) =>
    `<div style="font-size:11px;color:#cbd5e1;"><b style="color:#fde68a;">${escapeHtml(sc.name_th)}</b>: ${escapeHtml(sc.effect_summary)}</div>`
  ).join('');

  body.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;">
      ${elements.map((e) => pill(e, true)).join('')}
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-bottom:10px;padding:9px 11px;border-radius:9px;background:rgba(15,23,42,0.85);border:1px solid #334155;">
      <div><div style="font-size:11px;font-weight:800;color:#86efac;margin-bottom:4px;">⚔️ ${ELEMENT_META[activeEl].th} โจมตีแรง (2×):</div><div style="display:flex;flex-wrap:wrap;gap:4px;">${fmtList(strongAtk)}</div></div>
      <div><div style="font-size:11px;font-weight:800;color:#fca5a5;margin-bottom:4px;">🛡️ ${ELEMENT_META[activeEl].th} โจมตีเบา (0.5×):</div><div style="display:flex;flex-wrap:wrap;gap:4px;">${fmtList(weakAtk)}</div></div>
      <div><div style="font-size:11px;font-weight:800;color:#fb7185;margin-bottom:4px;">⚠️ ${ELEMENT_META[activeEl].th} แพ้ทางเมื่อโดนตี (2×):</div><div style="display:flex;flex-wrap:wrap;gap:4px;">${fmtList(weakDef)}</div></div>
      <div><div style="font-size:11px;font-weight:800;color:#7dd3fc;margin-bottom:4px;">💪 ${ELEMENT_META[activeEl].th} ทนทานเมื่อโดนตี (0.5×):</div><div style="display:flex;flex-wrap:wrap;gap:4px;">${fmtList(resistDef)}</div></div>
    </div>
    <div style="overflow-x:auto;margin-bottom:10px;">
      <table style="width:100%;border-collapse:collapse;background:#0b1222;">
        <thead><tr><th style="padding:4px 6px;font-size:10px;color:#94a3b8;border:1px solid #1e293b;background:#0f172a;">ตี \\ รับ</th>${headerCells}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div style="padding:8px 10px;border-radius:8px;background:rgba(15,23,42,0.7);border:1px solid #1e293b;display:flex;flex-direction:column;gap:3px;">
      <div style="font-size:11.5px;font-weight:800;color:#38bdf8;margin-bottom:2px;">🧪 สรุปสถานะผิดปกติหลัก</div>
      ${statusHtml}
    </div>`;

  body.querySelectorAll('.btn-tc-el').forEach((btn) => {
    btn.onclick = () => {
      app.sound.playSfx('sfx_ui_select');
      renderTypeChartModal(btn.dataset.tcEl);
    };
  });
}

function openHuntChainInfo() {
  if (!app.save) return;
  const info = getHuntChainState(app.save, app.save.world?.current_zone_id);
  const expPct = Math.round((info.expMult - 1) * 100);
  const goldPct = Math.round((info.goldMult - 1) * 100);
  const ivTxt = info.highIvCount > 0 ? `การันตี ${info.highIvCount} IV ≥ ${info.minIvFloor}` : 'เริ่มทำงานที่ Chain ×10';
  const shinyTxt = info.extraShinyRolls > 0 ? `+${info.extraShinyRolls} รอบสุ่ม Soul-Glint` : 'เริ่มทำงานที่ Chain ×50';
  openOverworldDialog(
    `🔥 Hunt Chain ×${info.count} (${info.label})`,
    `สถิติสูงสุด: ×${info.best_count} · โบนัสปัจจุบัน: EXP +${expPct}%, ทอง +${goldPct}%, ${ivTxt}, ${shinyTxt}\n(ชนะหรือจับอสูรป่าต่อเนื่องในโซนเดิมเพื่อเพิ่มระดับ 10 / 25 / 50+ · การหนี แพ้ หรือย้ายโซนจะรีเซ็ตเชน)`,
  );
}

function openTrainingYard() {
  const title = 'ลานฝึกของทอร์ฟ';
  if (!app.save.quests.story_flags[TRAINING_RESTORED]) {
    openOverworldDialog(title, 'ลานฝึกยังปิดซ่อม ไปคุยกับทอร์ฟหน้าโรงตีเครื่องรางเพื่อรับเควสฟื้นฟูเมือง');
    return;
  }
  openOverworldDialog(title, 'เลือกฝึกซ้อมประลอง หรือจ่ายทองเข้าคอร์สฝึกค่า EV แบบเร่งด่วนสำหรับอสูรในทีม', [
    { label: '⚔️ ลองท่าที่ลานฝึก (ฟรี)', onClick: startYardPractice },
    { label: '🏋️ ฝึกค่า EV แบบเร่งด่วน (ใช้ทอง)', onClick: openEvDrillModal },
    { label: 'ไว้ทีหลัง', onClick: () => {} },
  ]);
}

function openEvDrillModal() {
  if (!app.save || !(app.save.party || []).length) return;
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  app.workshopMode = 'ev_drill';
  app._evDrillMonUid = app.save.party[0].uid;
  renderEvDrillModal();
  $('townWorkshopModal').classList.add('open');
}

function renderEvDrillModal() {
  const party = app.save.party || [];
  let mon = party.find((m) => m.uid === app._evDrillMonUid) || party[0];
  if (!mon) { closeWorkshopModal(); return; }
  app._evDrillMonUid = mon.uid;
  const registry = app.core.registry;
  const progression = app.core.progression;
  const stats = progression.calculateStats(mon);
  const evTotal = Object.values(mon.evs || {}).reduce((a, b) => a + Number(b || 0), 0);
  $('workshopTitle').textContent = '🏋️ คอร์สฝึกค่า EV เร่งด่วน · ลานฝึกของทอร์ฟ';
  $('workshopResources').textContent = `💰 ${Number(app.save.player.gold || 0).toLocaleString()} G · EV ${evTotal}/510`;
  const body = $('workshopBody');

  const monTabs = party.map((m) => {
    const stg = registry.getStageInfo(m.species_id, m.stage);
    const nm = m.nickname || stg?.name || `#${m.species_id}`;
    const sel = m.uid === mon.uid;
    return `<button class="hud-btn btn-ev-mon" data-mon-uid="${m.uid}" style="background:${sel ? '#1e3a8a' : '#0f172a'};border-color:${sel ? '#fde047' : '#334155'};">${escapeHtml(nm)} (Lv.${m.level})</button>`;
  }).join('');

  const statList = [['hp', 'HP'], ['atk', 'ATK'], ['def', 'DEF'], ['spa', 'SPA'], ['spd', 'SPD'], ['spe', 'SPE']];
  const cards = statList.map(([k, lbl]) => {
    const ev = Number(mon.evs?.[k] || 0);
    const maxed = ev >= 252 || evTotal >= 510;
    return `
      <div style="padding:9px 10px;border-radius:9px;background:#0f172a;border:1px solid ${ev >= 252 ? '#4ade80' : '#334155'};">
        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;margin-bottom:6px;">
          <span style="color:#f8fafc;">${lbl} (${stats[k]})</span>
          <span style="color:${ev >= 252 ? '#4ade80' : '#fde047'};">EV ${ev}/252</span>
        </div>
        <div style="display:flex;gap:5px;">
          <button class="hud-btn btn-ev-train" data-stat="${k}" data-large="0" ${maxed ? 'disabled' : ''} style="flex:1;padding:5px 4px;font-size:10.5px;background:#1e3a8a;border-color:#38bdf8;opacity:${maxed ? '0.45' : '1'};">+${EV_DRILL_COSTS.smallGain} (${EV_DRILL_COSTS.smallGold.toLocaleString()}G)</button>
          <button class="hud-btn btn-ev-train" data-stat="${k}" data-large="1" ${maxed ? 'disabled' : ''} style="flex:1;padding:5px 4px;font-size:10.5px;background:#6b21a8;border-color:#c084fc;opacity:${maxed ? '0.45' : '1'};">+${EV_DRILL_COSTS.largeGain} (${EV_DRILL_COSTS.largeGold.toLocaleString()}G)</button>
        </div>
      </div>`;
  }).join('');

  body.innerHTML = `
    <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:8px;">เลือกอสูรเพื่อฝึกค่า EV ทันที (สูงสุด 252 ต่อค่า · รวม 510 · ปั้นเต็ม 1 ตัวใช้ ~163,000 G):</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">${monTabs}</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;">${cards}</div>`;

  body.querySelectorAll('.btn-ev-mon').forEach((b) => {
    b.onclick = () => { app._evDrillMonUid = b.dataset.monUid; renderEvDrillModal(); };
  });
  body.querySelectorAll('.btn-ev-train').forEach((b) => {
    b.onclick = () => {
      const next = structuredClone(app.save);
      const res = trainEvDrill(next, mon.uid, b.dataset.stat, b.dataset.large === '1', progression);
      if (res.ok && persistSaveChange(next)) {
        app.sound.playSfx('sfx_level_up');
        showToast(res.message);
        refreshOverworldHud();
        renderEvDrillModal();
      } else {
        app.sound.playSfx('sfx_ui_cancel');
        showToast(`⚠️ ${res.message}`);
      }
    };
  });
}

function openTownProsperityModal() {
  if (!app.save) return;
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  app.workshopMode = 'town_prosperity';
  renderTownProsperityModal();
  $('townWorkshopModal').classList.add('open');
}

function renderTownProsperityModal() {
  const info = getTownProsperity(app.save);
  $('workshopTitle').textContent = `🏛️ กองทุนพัฒนาเมืองชายแดน (Lv.${info.level}/5)`;
  $('workshopResources').textContent = `💰 ${Number(app.save.player.gold || 0).toLocaleString()} G`;
  const body = $('workshopBody');

  const rows = TOWN_PROSPERITY_LEVELS.map((tier) => {
    const done = info.level >= tier.level;
    const isNext = info.next && info.next.level === tier.level;
    return `
      <div style="padding:9px 12px;border-radius:9px;border:1px solid ${done ? '#4ade80' : (isNext ? '#fde047' : '#334155')};background:${done ? 'rgba(20,83,45,0.34)' : 'rgba(15,23,42,0.84)'};display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div>
          <div style="font-size:12.5px;font-weight:900;color:${done ? '#86efac' : '#f8fafc'};">${done ? '✅ ' : (isNext ? '⭐ ' : '🔒 ')}${escapeHtml(tier.title)}</div>
          <div style="font-size:11px;color:#cbd5e1;margin-top:2px;">โบนัสถาวร: ส่วนลดร้านค้า <b>-${tier.shopDiscountPct}%</b> · EXP <b>+${tier.expBonusPct}%</b> · Trust <b>+${tier.trustBonusPct}%</b></div>
        </div>
        ${isNext
          ? `<button id="btnDonateTown" class="hud-btn" style="background:#854d0e;border-color:#fde047;">💰 บริจาค ${tier.cost.toLocaleString()} G</button>`
          : `<span style="font-size:11px;font-weight:800;color:${done ? '#4ade80' : '#64748b'};">${done ? 'บรรลุแล้ว' : `${tier.cost.toLocaleString()} G`}</span>`}
      </div>`;
  }).join('');

  body.innerHTML = `
    <div style="padding:9px 11px;border-radius:9px;background:rgba(30,41,59,0.75);border:1px solid #475569;margin-bottom:10px;font-size:11.5px;color:#e2e8f0;">
      สถานะปัจจุบัน: <b style="color:#fde047;">${escapeHtml(info.title)}</b> · บริจาคสะสมแล้ว 💰 <b>${info.donated.toLocaleString()} G</b>
    </div>
    <div style="display:flex;flex-direction:column;gap:7px;">${rows}</div>`;

  const dBtn = $('btnDonateTown');
  if (dBtn) {
    dBtn.onclick = () => {
      const next = structuredClone(app.save);
      const res = donateTownProsperity(next);
      if (res.ok && persistSaveChange(next)) {
        app.sound.playSfx('sfx_level_up');
        showToast(res.message);
        refreshOverworldHud();
        renderTownProsperityModal();
      } else {
        app.sound.playSfx('sfx_ui_cancel');
        showToast(`⚠️ ${res.message}`);
      }
    };
  }
}

function closeWorkshopModal(withSound = false) {
  if (withSound && app.workshopOpen) app.sound.playSfx('sfx_ui_back');
  app.workshopOpen = false;
  app.workshopMode = null;
  const modal = $('townWorkshopModal');
  modal.classList.remove('open');
  modal.style.zIndex = '';
}

function openApothecaryModal() {
  if (!app.save?.quests?.story_flags?.[APOTHECARY_RESTORED]) {
    openOverworldDialog('⚗️ โรงปรุงยาขั้นสูงของป้ามาเรน', 'โรงปรุงยาขั้นสูงยังปิดซ่อม คุยกับป้ามาเรนเพื่อรับเควสฟื้นฟูเมือง (ใช้ไม้สนหมอก ×3 และหินฐาน ×2)');
    return;
  }
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  app.workshopMode = 'apothecary';
  renderWorkshopModal();
  $('townWorkshopModal').classList.add('open');
}

function openSoulForgeModal() {
  if (!app.save?.quests?.story_flags?.[SOUL_FORGE_RESTORED]) {
    openOverworldDialog('🔮 แท่นหลอมพันธสัญญา', 'แท่นหลอมพันธสัญญายังไม่เปิดใช้งาน คุยกับลิเลียน่าในเมืองชายแดนเพื่อรับเควสฟื้นฟูเมือง (ใช้ไม้สนหมอก ×4 และหินฐาน ×4)');
    return;
  }
  if (!app.forgeSelectedUid || !(app.save.party || []).some((m) => m.uid === app.forgeSelectedUid)) {
    app.forgeSelectedUid = app.save.party?.[0]?.uid || null;
  }
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  app.workshopMode = 'soul_forge';
  renderWorkshopModal();
  $('townWorkshopModal').classList.add('open');
}

function renderWorkshopModal() {
  if (!app.save || !app.workshopOpen) return;
  const { registry, progression } = app.core;
  const invQty = (id) => (app.save.inventory || []).find((i) => i.item_id === id)?.qty || 0;
  const timber = invQty('material_mistwood_timber');
  const stone = invQty('material_foundation_stone');
  const gold = Number(app.save.player.gold || 0);
  $('workshopResources').innerHTML = `💰 <b style="color:#fde047;">${gold.toLocaleString()} G</b> · 🪵 ไม้ <b>${timber}</b> · 🪨 หิน <b>${stone}</b>`;
  const body = $('workshopBody');

  if (app.workshopMode === 'apothecary') {
    $('workshopTitle').textContent = '⚗️ โรงปรุงยาขั้นสูงของป้ามาเรน (คราฟต์ไอเทมจากวัสดุสำรวจ)';
    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${APOTHECARY_RECIPES.map((rec) => {
          const outDef = registry.itemsById.get(rec.output_item_id);
          const ok = canCraftRecipe(app.save, rec);
          const matText = Object.entries(rec.materials).map(([mid, req]) => {
            const mDef = registry.itemsById.get(mid);
            const have = invQty(mid);
            const col = have >= req ? '#4ade80' : '#f87171';
            return `<span style="color:${col};">${escapeHtml(mDef?.name_th || mid)} ${have}/${req}</span>`;
          }).join(' · ');
          const goldCol = gold >= rec.gold ? '#fde047' : '#f87171';
          return `
            <div style="background:#0f172a;border:1px solid ${ok ? '#4ade8066' : '#1e293b'};border-radius:9px;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div style="flex:1;min-width:220px;">
                <div style="font-weight:800;font-size:13px;color:#f8fafc;">${escapeHtml(outDef?.name_th || rec.output_item_id)} <span style="color:#94a3b8;font-size:11px;">(มี ${invQty(rec.output_item_id)})</span></div>
                <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${escapeHtml(outDef?.description || '')}</div>
                <div style="font-size:11px;margin-top:4px;">วัตถุดิบ: ${matText} · <span style="color:${goldCol};">💰 ${rec.gold.toLocaleString()} G</span></div>
              </div>
              <button data-craft-recipe="${rec.id}" ${ok ? '' : 'disabled'} class="hud-btn" style="background:${ok ? '#166534' : '#1e293b'};border-color:${ok ? '#4ade80' : '#334155'};opacity:${ok ? '1' : '0.45'};">⚗️ ปรุงทันที</button>
            </div>`;
        }).join('')}
      </div>`;
    body.querySelectorAll('[data-craft-recipe]').forEach((btn) => {
      btn.onclick = () => {
        const next = structuredClone(app.save);
        const res = craftApothecaryRecipe(next, btn.dataset.craftRecipe, progression);
        if (res.ok && persistSaveChange(next)) {
          app.sound.playSfx('sfx_level_up');
          showToast(res.message);
          refreshOverworldHud();
          renderWorkshopModal();
        } else {
          app.sound.playSfx('sfx_ui_cancel');
          showToast(`⚠️ ${res.message}`);
        }
      };
    });
    return;
  }

  // Soul Forge UI
  $('workshopTitle').textContent = '🔮 แท่นหลอมพันธสัญญา (เปลี่ยนนิสัย · ขัดเกลา IV · ล้าง EV)';
  const party = app.save.party || [];
  if (!party.length) {
    body.innerHTML = '<div style="color:#94a3b8;padding:18px;text-align:center;">ยังไม่มีอสูรในทีม</div>';
    return;
  }
  const mon = party.find((m) => m.uid === app.forgeSelectedUid) || party[0];
  app.forgeSelectedUid = mon.uid;
  const stats = progression.calculateStats(mon);
  const curNat = registry.naturesById.get(mon.nature_id);
  const crystals = invQty('train_pact_reforger');
  const evTotal = Object.values(mon.evs || {}).reduce((a, b) => a + Number(b || 0), 0);
  const allNatures = Array.from(registry.naturesById.values());

  const partyTabs = party.map((m) => {
    const sel = m.uid === mon.uid;
    return `<button data-forge-mon="${m.uid}" style="padding:5px 9px;border-radius:7px;font-size:11.5px;font-weight:800;cursor:pointer;
      background:${sel ? '#1e3a8a' : '#0f172a'};border:1.5px solid ${sel ? '#fde047' : '#334155'};color:#f8fafc;">
      ${m.is_shiny ? '✨ ' : ''}${escapeHtml(getMonsterDisplayName(m))} Lv.${m.level}
    </button>`;
  }).join('');

  const statList = [
    ['hp', 'HP'], ['atk', 'ATK'], ['def', 'DEF'], ['spa', 'SPA'], ['spd', 'SPD'], ['spe', 'SPE'],
  ];

  body.innerHTML = `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">${partyTabs}</div>

    <div style="background:#0f172a;border:1px solid #312e81;border-radius:10px;padding:10px 12px;margin-bottom:10px;">
      <div style="font-size:12.5px;font-weight:900;color:#c084fc;margin-bottom:6px;">🧠 1. ปรับเปลี่ยนนิสัยอสูร (ปัจจุบัน: ${escapeHtml(curNat?.name_th || mon.nature_id)}${curNat?.boost_stat ? ` +${curNat.boost_stat.toUpperCase()}/-${curNat.nerf_stat.toUpperCase()}` : ' สมดุล'})</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <select id="forgeNatureSelect" style="flex:1;min-width:190px;background:#070c18;border:1px solid #475569;color:#f8fafc;border-radius:7px;padding:6px 8px;font-size:12px;">
          ${allNatures.map((n) => {
            const eff = n.boost_stat && n.nerf_stat ? ` (+${n.boost_stat.toUpperCase()} / -${n.nerf_stat.toUpperCase()})` : ' (สมดุล)';
            return `<option value="${n.nature_id}" ${n.nature_id === mon.nature_id ? 'selected' : ''}>${escapeHtml(n.name_th)}${eff}</option>`;
          }).join('')}
        </select>
        <button id="btnForgeNatureGold" class="hud-btn" style="background:#3730a3;border-color:#818cf8;">🔮 หลอม (${SOUL_FORGE_COSTS.natureGold.toLocaleString()} G + หิน ×${SOUL_FORGE_COSTS.natureStone})</button>
        <button id="btnForgeNatureCrystal" class="hud-btn" ${crystals < 1 ? 'disabled' : ''} style="background:#854d0e;border-color:#fde047;opacity:${crystals < 1 ? '0.45' : '1'};">✨ ใช้ผลึกปรับนิสัย (มี ${crystals})</button>
      </div>
    </div>

    <div style="background:#0f172a;border:1px solid #1e3a8a;border-radius:10px;padding:10px 12px;margin-bottom:10px;">
      <div style="font-size:12.5px;font-weight:900;color:#38bdf8;margin-bottom:4px;">💎 2. ขัดเกลาค่า IV (+${SOUL_FORGE_COSTS.ivGain} IV ต่อครั้ง · สูงสุด 31)</div>
      <div style="font-size:11px;color:#94a3b8;margin-bottom:7px;">ปกติ: 💰 ${SOUL_FORGE_COSTS.ivGold.toLocaleString()} G + 🪨 ×${SOUL_FORGE_COSTS.ivStone} · หรือจ่ายทองล้วน: +${SOUL_FORGE_COSTS.ivGain} IV (${MASTER_GOLD_FORGE_COSTS.ivStepGold.toLocaleString()} G) / เต็ม 31 (${MASTER_GOLD_FORGE_COSTS.ivMaxGold.toLocaleString()} G)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:6px;">
        ${statList.map(([k, lbl]) => {
          const iv = Number(mon.ivs?.[k] ?? 15);
          const maxed = iv >= 31;
          return `
            <div style="padding:7px 8px;border-radius:8px;background:${maxed ? '#052e16' : '#111827'};border:1.5px solid ${maxed ? '#22c55e' : '#334155'};color:#f8fafc;">
              <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:800;margin-bottom:5px;">
                <span>${lbl} (${stats[k]})</span>
                <span style="color:${maxed ? '#4ade80' : '#fde047'};">IV ${iv}/31</span>
              </div>
              ${maxed
                ? '<div style="font-size:10px;color:#86efac;">✅ เต็มพิกัดแล้ว</div>'
                : `<div style="display:flex;gap:4px;flex-wrap:wrap;">
                    <button data-forge-iv="${k}" style="flex:1;padding:4px;border-radius:6px;background:#1e3a8a;border:1px solid #38bdf8;color:#fff;font-size:9.5px;cursor:pointer;">🪨 +${SOUL_FORGE_COSTS.ivGain}</button>
                    <button data-forge-iv-gold="${k}" style="flex:1;padding:4px;border-radius:6px;background:#713f12;border:1px solid #facc15;color:#fef08a;font-size:9.5px;cursor:pointer;">💰 15k</button>
                    <button data-forge-iv-max="${k}" style="flex:1;padding:4px;border-radius:6px;background:#6b21a8;border:1px solid #c084fc;color:#f3e8ff;font-size:9.5px;cursor:pointer;">👑 31 (65k)</button>
                  </div>`}
            </div>`;
        }).join('')}
      </div>
    </div>

    <div style="background:#0f172a;border:1px solid #166534;border-radius:10px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <div>
        <div style="font-size:12.5px;font-weight:900;color:#4ade80;">🌿 3. ล้างค่า EV แฝงเพื่อปั้นสายใหม่ (ปัจจุบัน: ${evTotal}/510 EV)</div>
        <div style="font-size:11px;color:#94a3b8;">ค่าใช้จ่าย: 💰 ${SOUL_FORGE_COSTS.evResetGold.toLocaleString()} G + 🪵 ไม้สนหมอก ×${SOUL_FORGE_COSTS.evResetTimber}</div>
      </div>
      <button id="btnForgeResetEv" ${evTotal <= 0 ? 'disabled' : ''} class="hud-btn" style="background:#14532d;border-color:#4ade80;opacity:${evTotal <= 0 ? '0.45' : '1'};">🌿 ล้างค่า EV ทั้งหมด</button>
    </div>
    <div style="background:#0f172a;border:1px solid ${mon.awakened ? '#c084fc' : '#475569'};border-radius:10px;padding:11px;margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <div>
        <div style="font-size:12.5px;font-weight:900;color:#e9d5ff;">🌟 4. ปลุกพลังอสูรร่างสูงสุด (✦ Awakening Mastery · +6% ทุกสเตตัสถาวร)</div>
        <div style="font-size:11px;color:#94a3b8;">เงื่อนไข: ร่างสูงสุด · Lv.${AWAKEN_COSTS.minLevel}+ · Trust ${AWAKEN_COSTS.minTrust}+ · ใช้วัสดุ (${AWAKEN_COSTS.gold.toLocaleString()}G + 🪨×3 + 🪵×3) หรือทองล้วน (${MASTER_GOLD_FORGE_COSTS.awakenGold.toLocaleString()}G)</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button id="btnForgeAwaken" ${mon.awakened ? 'disabled' : ''} class="hud-btn" style="background:${mon.awakened ? '#3b0764' : '#6b21a8'};border-color:#c084fc;opacity:${mon.awakened ? '0.7' : '1'};">
          ${mon.awakened ? '✦ ปลุกพลังแล้ว' : '🌟 ปลุกพลัง (วัสดุ)'}
        </button>
        ${mon.awakened ? '' : `<button id="btnForgeAwakenGold" class="hud-btn" style="background:#854d0e;border-color:#fde047;">💰 ปลุกพลัง (${MASTER_GOLD_FORGE_COSTS.awakenGold.toLocaleString()} G)</button>`}
      </div>
    </div>
  `;

  body.querySelectorAll('[data-forge-mon]').forEach((b) => {
    b.onclick = () => { app.forgeSelectedUid = b.dataset.forgeMon; renderWorkshopModal(); };
  });
  const runForge = (fn) => {
    const next = structuredClone(app.save);
    const res = fn(next);
    if (res.ok && persistSaveChange(next)) {
      app.sound.playSfx('sfx_level_up');
      showToast(res.message);
      refreshOverworldHud();
      renderWorkshopModal();
    } else {
      app.sound.playSfx('sfx_ui_cancel');
      showToast(`⚠️ ${res.message}`);
    }
  };
  const natBtnG = $('btnForgeNatureGold');
  if (natBtnG) natBtnG.onclick = () => runForge((next) => forgeReforgeNature(next, mon.uid, $('forgeNatureSelect').value, progression, false));
  const natBtnC = $('btnForgeNatureCrystal');
  if (natBtnC) natBtnC.onclick = () => runForge((next) => forgeReforgeNature(next, mon.uid, $('forgeNatureSelect').value, progression, true));
  body.querySelectorAll('[data-forge-iv]').forEach((b) => {
    b.onclick = () => runForge((next) => forgeRefineIv(next, mon.uid, b.dataset.forgeIv, progression));
  });
  body.querySelectorAll('[data-forge-iv-gold]').forEach((b) => {
    b.onclick = () => runForge((next) => forgeRefineIvGoldOnly(next, mon.uid, b.dataset.forgeIvGold, false, progression));
  });
  body.querySelectorAll('[data-forge-iv-max]').forEach((b) => {
    b.onclick = () => runForge((next) => forgeRefineIvGoldOnly(next, mon.uid, b.dataset.forgeIvMax, true, progression));
  });
  const evBtn = $('btnForgeResetEv');
  if (evBtn) evBtn.onclick = () => runForge((next) => forgeResetEv(next, mon.uid, progression));
  const awBtn = $('btnForgeAwaken');
  if (awBtn) awBtn.onclick = () => runForge((next) => forgeAwakenMonster(next, mon.uid, progression, registry));
  const awGoldBtn = $('btnForgeAwakenGold');
  if (awGoldBtn) awGoldBtn.onclick = () => runForge((next) => forgeAwakenGoldOnly(next, mon.uid, progression, registry));
}

function openSkillScrollForgeModal() {
  if (!app.save || !(app.save.party || []).length) {
    openOverworldDialog('📜 แท่นหลอมคัมภีร์สกิล', 'ต้องมีอสูรในทีมอย่างน้อย 1 ตัวก่อนจึงจะหลอมและสอนคัมภีร์สกิลได้!');
    return;
  }
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  app.workshopMode = 'skill_scrolls';
  app._scrollMonUid = app.save.party[0].uid;
  app._scrollPendingSkillId = null;
  renderSkillScrollForgeModal();
  $('townWorkshopModal').classList.add('open');
}

function renderSkillScrollForgeModal() {
  const party = app.save?.party || [];
  let mon = party.find((m) => m.uid === app._scrollMonUid) || party[0];
  if (!mon) { closeWorkshopModal(); return; }
  app._scrollMonUid = mon.uid;
  const registry = app.core.registry;
  const soulNow = Number(app.save.soul_essence || 0);
  const goldNow = Number(app.save.player?.gold || 0);
  $('workshopTitle').textContent = '📜 แท่นหลอมคัมภีร์สกิลพิเศษ · ลิเลียน่า';
  $('workshopResources').textContent = `✨ ${soulNow.toLocaleString()} Soul · 💰 ${goldNow.toLocaleString()} G`;
  const body = $('workshopBody');

  const monTabs = party.map((m) => {
    const stg = registry.getStageInfo(m.species_id, m.stage);
    const nm = m.nickname || stg?.name || `#${m.species_id}`;
    const sel = m.uid === mon.uid;
    return `<button class="hud-btn btn-scroll-mon" data-mon-uid="${m.uid}" style="background:${sel ? '#4c1d95' : '#0f172a'};border-color:${sel ? '#fde047' : '#334155'};">${escapeHtml(nm)} (Lv.${m.level})</button>`;
  }).join('');

  const curMoves = Array.isArray(mon.moves) ? mon.moves : [];
  const knows = (sid) => curMoves.some((mv) => mv.skill_id === sid);

  let pendingHtml = '';
  if (app._scrollPendingSkillId) {
    const skDef = registry.skillsById.get(app._scrollPendingSkillId);
    const rec = SKILL_SCROLL_RECIPES.find((r) => r.skill_id === app._scrollPendingSkillId);
    const slotBtns = curMoves.map((mv, idx) => {
      const oldSk = registry.skillsById.get(mv.skill_id);
      return `<button class="hud-btn btn-scroll-replace" data-slot-idx="${idx}" style="background:#7c2d12;border-color:#fb923c;text-align:left;">
        🔄 แทนที่ช่อง ${idx + 1}: <b>${escapeHtml(oldSk?.name_th || mv.skill_id)}</b>
      </button>`;
    }).join('');
    pendingHtml = `
      <div style="margin-top:10px;padding:11px;border-radius:10px;background:rgba(88,28,135,0.35);border:1.5px solid #c084fc;">
        <div style="font-size:12.5px;font-weight:900;color:#fde047;margin-bottom:6px;">
          เลือกท่าเดิมที่จะลบเพื่อเรียนคัมภีร์「${escapeHtml(skDef?.name_th || app._scrollPendingSkillId)}」(${rec?.soul || 0} Soul + ${(rec?.gold || 0).toLocaleString()} G):
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:7px;">${slotBtns}</div>
        <div style="margin-top:7px;"><button id="btnScrollCancelReplace" class="hud-btn" style="background:#334155;">ยกเลิก</button></div>
      </div>`;
  }

  const cardsHtml = SKILL_SCROLL_RECIPES.map((rec) => {
    const sk = registry.skillsById.get(rec.skill_id);
    if (!sk) return '';
    const already = knows(rec.skill_id);
    const canAfford = soulNow >= rec.soul && goldNow >= rec.gold;
    return `
      <div style="padding:9px 11px;border-radius:9px;border:1px solid ${already ? '#4ade80' : '#334155'};background:rgba(15,23,42,0.88);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div style="flex:1;min-width:210px;">
          <div style="font-size:12.5px;font-weight:800;color:#f8fafc;">
            ${rec.icon} ${escapeHtml(sk.name_th || sk.name)}
            <span style="background:#312e81;color:#c7d2fe;border-radius:4px;padding:1px 5px;font-size:10px;margin-left:4px;">${escapeHtml(rec.tag)}</span>
            <span style="font-size:10.5px;color:#94a3b8;"> · ${sk.category} · PP ${sk.pp}</span>
          </div>
          <div style="font-size:10.5px;color:#cbd5e1;margin-top:2px;">${escapeHtml(sk.description || '')}</div>
        </div>
        <button class="hud-btn btn-scroll-craft" data-skill-id="${rec.skill_id}" ${already || !canAfford ? 'disabled' : ''} style="background:${already ? '#14532d' : '#6d28d9'};border-color:${already ? '#4ade80' : '#c084fc'};opacity:${already || !canAfford ? '0.55' : '1'};white-space:nowrap;">
          ${already ? '✅ เรียนแล้ว' : `📜 ${rec.soul} Soul + ${rec.gold.toLocaleString()} G`}
        </button>
      </div>`;
  }).join('');

  body.innerHTML = `
    <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:7px;">เลือกอสูรในทีมที่จะสอนคัมภีร์สกิลพิเศษ (สอนได้ทุกสายพันธุ์):</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">${monTabs}</div>
    <div style="display:flex;flex-direction:column;gap:7px;max-height:320px;overflow-y:auto;">${cardsHtml}</div>
    ${pendingHtml}`;

  body.querySelectorAll('.btn-scroll-mon').forEach((b) => {
    b.onclick = () => { app._scrollMonUid = b.dataset.monUid; app._scrollPendingSkillId = null; renderSkillScrollForgeModal(); };
  });
  body.querySelectorAll('.btn-scroll-craft').forEach((b) => {
    b.onclick = () => {
      const sid = b.dataset.skillId;
      const res = teachSkillScrollToMonster(app.save, mon, sid, null, registry, app.core.progression);
      if (res.needsSlot) {
        app._scrollPendingSkillId = sid;
        renderSkillScrollForgeModal();
        return;
      }
      if (res.ok) {
        persistSaveChange(app.save);
        app.sound.playSfx('sfx_level_up');
        refreshOverworldHud();
        showToast(res.message);
      } else {
        showToast('⚠️ ' + res.message);
      }
      app._scrollPendingSkillId = null;
      renderSkillScrollForgeModal();
    };
  });
  body.querySelectorAll('.btn-scroll-replace').forEach((b) => {
    b.onclick = () => {
      const slot = Number(b.dataset.slotIdx);
      const res = teachSkillScrollToMonster(app.save, mon, app._scrollPendingSkillId, slot, registry, app.core.progression);
      if (res.ok) {
        persistSaveChange(app.save);
        app.sound.playSfx('sfx_level_up');
        refreshOverworldHud();
        showToast(res.message);
      } else {
        showToast('⚠️ ' + res.message);
      }
      app._scrollPendingSkillId = null;
      renderSkillScrollForgeModal();
    };
  });
  const cancelBtn = $('btnScrollCancelReplace');
  if (cancelBtn) cancelBtn.onclick = () => { app._scrollPendingSkillId = null; renderSkillScrollForgeModal(); };
}

const TUTOR_SKILLS = [
  { skill_id: 'tutor_mercy_slash', gold: 800, badge: '🗡️', highlight: 'ตียังไง HP เป้าหมายก็ไม่ต่ำกว่า 1 เสมอ (False Swipe)' },
  { skill_id: 'tutor_soul_halve', gold: 1200, badge: '🟣', highlight: 'ทำดาเมจได้ไม่เกิน 50% ของ HP ปัจจุบันเสมอ (ไม่ทำให้หมดสติ)' },
  { skill_id: 'tutor_paralyze_pulse', gold: 900, badge: '⚡', highlight: 'ติดสถานะ Shock แม่นยำ 100% โดยไม่ทำดาเมจ (เพิ่มโอกาสจับ 1.5×)' },
  { skill_id: 'tutor_curse_bind', gold: 1200, badge: '🌑', highlight: 'ติดสถานะ Curse โดยไม่ทำดาเมจตรง (เพิ่มโอกาสจับ 2.0×)' },
];
const RELEARN_SKILL_COST = 300;

function openMoveTutorModal() {
  if (!app.save || !(app.save.party || []).length) {
    openOverworldDialog('📘 ปรมาจารย์เซน', 'ต้องมีอสูรในทีมอย่างน้อย 1 ตัวก่อนจึงจะฝึกหรือทบทวนท่าได้!');
    return;
  }
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  app.workshopMode = 'move_tutor';
  app._tutorTab = 'special'; // 'special' | 'relearn'
  app._tutorMonUid = app.save.party[0].uid;
  app._tutorPendingSkill = null;
  renderMoveTutorModal();
  $('townWorkshopModal').classList.add('open');
}

function renderMoveTutorModal() {
  const party = app.save.party || [];
  let mon = party.find((m) => m.uid === app._tutorMonUid) || party[0];
  if (!mon) { closeWorkshopModal(); return; }
  app._tutorMonUid = mon.uid;
  const registry = app.core.registry;
  const tab = app._tutorTab || 'special';
  $('workshopTitle').textContent = '📘 สำนักสอนท่า & ทบทวนวิชา · ปรมาจารย์เซน';
  $('workshopResources').textContent = `💰 ${Number(app.save.player.gold || 0).toLocaleString()} G`;
  const body = $('workshopBody');

  const monTabs = party.map((m) => {
    const stg = registry.getStageInfo(m.species_id, m.stage);
    const nm = m.nickname || stg?.name || `#${m.species_id}`;
    const sel = m.uid === mon.uid;
    return `<button class="hud-btn btn-tutor-mon" data-mon-uid="${m.uid}" style="background:${sel ? '#1e3a8a' : '#0f172a'};border-color:${sel ? '#fde047' : '#334155'};">${escapeHtml(nm)} (Lv.${m.level})</button>`;
  }).join('');

  const curMoves = Array.isArray(mon.moves) ? mon.moves : [];
  const knows = (sid) => curMoves.some((mv) => mv.skill_id === sid);
  const learnableList = app.core.progression.getLearnableSkills ? app.core.progression.getLearnableSkills(mon) : [];

  let pendingHtml = '';
  if (app._tutorPendingSkill) {
    const ps = app._tutorPendingSkill;
    const skDef = registry.skillsById.get(ps.skill_id);
    const slotBtns = curMoves.map((mv, idx) => {
      const oldSk = registry.skillsById.get(mv.skill_id);
      return `<button class="hud-btn btn-tutor-replace" data-slot-idx="${idx}" style="background:#7c2d12;border-color:#fb923c;text-align:left;">
        🔄 แทนที่ช่อง ${idx + 1}: <b>${escapeHtml(oldSk?.name_th || mv.skill_id)}</b>
      </button>`;
    }).join('');
    pendingHtml = `
      <div style="margin-top:10px;padding:11px;border-radius:10px;background:rgba(124,45,18,0.28);border:1.5px solid #fb923c;">
        <div style="font-size:12.5px;font-weight:900;color:#fde047;margin-bottom:6px;">
          เลือกท่าเดิมที่จะลบเพื่อเรียน「${escapeHtml(skDef?.name_th || ps.skill_id)}」(${ps.gold.toLocaleString()} G):
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:7px;">${slotBtns}</div>
        <div style="margin-top:7px;"><button id="btnTutorCancelReplace" class="hud-btn" style="background:#334155;">ยกเลิก</button></div>
      </div>`;
  }

  let listCards = '';
  if (tab === 'special') {
    listCards = TUTOR_SKILLS.map((ts) => {
      const sk = registry.skillsById.get(ts.skill_id);
      if (!sk) return '';
      const already = knows(ts.skill_id);
      const canAfford = Number(app.save.player.gold || 0) >= ts.gold;
      return `
        <div style="padding:10px 12px;border-radius:10px;border:1px solid ${already ? '#4ade80' : '#334155'};background:rgba(15,23,42,0.85);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div style="flex:1;min-width:220px;">
            <div style="font-size:13px;font-weight:900;color:#f8fafc;">${ts.badge} ${escapeHtml(sk.name_th || sk.name)} <span style="font-size:11px;color:#93c5fd;">(${sk.category} · PP ${sk.pp} · แม่นยำ ${sk.accuracy}%)</span></div>
            <div style="font-size:11.5px;color:#fde68a;margin-top:2px;">${escapeHtml(ts.highlight)}</div>
          </div>
          <button class="hud-btn btn-tutor-learn" data-skill-id="${ts.skill_id}" data-cost="${ts.gold}" ${already || !canAfford ? 'disabled' : ''} style="background:${already ? '#14532d' : '#1e3a8a'};border-color:${already ? '#4ade80' : '#38bdf8'};opacity:${already || !canAfford ? '0.6' : '1'};">
            ${already ? '✅ เรียนแล้ว' : `📘 เรียน (${ts.gold.toLocaleString()} G)`}
          </button>
        </div>`;
    }).join('');
  } else {
    const catTh = { Physical: 'กายภาพ', Special: 'เวท', Status: 'สถานะ' };
    listCards = learnableList.map((row) => {
      const sk = row.skill;
      const already = knows(sk.skill_id);
      const canAfford = Number(app.save.player.gold || 0) >= RELEARN_SKILL_COST;
      const isSig = String(sk.skill_id || '').startsWith('sig_');
      const sigBadge = isSig ? '<span style="background:#78350f;color:#fde047;border:1px solid #f59e0b;border-radius:4px;padding:0 5px;font-size:10px;margin-right:4px;">👑 ประจำตัว</span>' : '';
      const catBadge = `<span style="background:#1e293b;color:#cbd5e1;border-radius:4px;padding:0 5px;font-size:10px;">${catTh[sk.category] || sk.category}</span>`;
      return `
        <div style="padding:9px 11px;border-radius:9px;border:1px solid ${already ? '#4ade80' : (isSig ? '#f59e0b' : '#334155')};background:rgba(15,23,42,0.85);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div style="flex:1;min-width:200px;">
            <div style="font-size:12.5px;font-weight:800;color:#f8fafc;">${sigBadge}${escapeHtml(sk.name_th || sk.name)} ${catBadge} <span style="font-size:10.5px;color:#94a3b8;">(Lv.${row.learn_level} · ${sk.element_id || 'Neutral'} · พลัง ${sk.power > 0 ? sk.power : '—'} · PP ${sk.pp})</span></div>
            ${sk.description ? `<div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">${escapeHtml(sk.description)}</div>` : ''}
          </div>
          <button class="hud-btn btn-tutor-learn" data-skill-id="${sk.skill_id}" data-cost="${RELEARN_SKILL_COST}" ${already || !canAfford ? 'disabled' : ''} style="background:${already ? '#14532d' : '#0369a1'};border-color:${already ? '#4ade80' : '#38bdf8'};opacity:${already || !canAfford ? '0.6' : '1'};">
            ${already ? '✅ ใช้อยู่' : `🔄 เรียนท่า (${RELEARN_SKILL_COST} G)`}
          </button>
        </div>`;
    }).join('') || '<div style="color:#94a3b8;font-size:12px;padding:12px;">ยังไม่มีท่าเก่าให้ทบทวนสำหรับอสูรตัวนี้</div>';
  }

  body.innerHTML = `
    <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:7px;">เลือกอสูรในทีม:</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">${monTabs}</div>
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
      <button id="btnTutorTabSpecial" class="hud-btn" style="background:${tab === 'special' ? '#3730a3' : '#1e293b'};border-color:${tab === 'special' ? '#818cf8' : '#334155'};">📘 ท่าจับอสูรพิเศษ (4 ท่า)</button>
      <button id="btnTutorTabRelearn" class="hud-btn" style="background:${tab === 'relearn' ? '#0369a1' : '#1e293b'};border-color:${tab === 'relearn' ? '#38bdf8' : '#334155'};">🔄 ทบทวนท่าเก่า (${learnableList.length} ท่า · ${RELEARN_SKILL_COST} G)</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:7px;max-height:310px;overflow-y:auto;">${listCards}</div>
    ${pendingHtml}`;

  const finishLearn = (ps, replaceIdx = null) => {
    const sk = registry.skillsById.get(ps.skill_id);
    if (!sk) return;
    if (Number(app.save.player.gold || 0) < ps.gold) {
      app.sound.playSfx('sfx_ui_cancel');
      showToast(`ต้องใช้ ${ps.gold.toLocaleString()} G`);
      return;
    }
    app.save.player.gold -= ps.gold;
    const newEntry = { skill_id: sk.skill_id, pp: sk.pp, max_pp: sk.pp };
    if (!Array.isArray(mon.moves)) mon.moves = [];
    if (replaceIdx !== null && replaceIdx >= 0 && replaceIdx < mon.moves.length) {
      mon.moves[replaceIdx] = newEntry;
    } else {
      mon.moves.push(newEntry);
    }
    app._tutorPendingSkill = null;
    app.sound.playSfx('sfx_level_up');
    const stg = registry.getStageInfo(mon.species_id, mon.stage);
    const nm = mon.nickname || stg?.name || `#${mon.species_id}`;
    showToast(`📘 ${nm} เรียนรู้ท่า「${sk.name_th}」แล้ว!`);
    refreshOverworldHud();
    renderMoveTutorModal();
  };

  const tabSp = $('btnTutorTabSpecial');
  if (tabSp) tabSp.onclick = () => { app._tutorTab = 'special'; app._tutorPendingSkill = null; renderMoveTutorModal(); };
  const tabRl = $('btnTutorTabRelearn');
  if (tabRl) tabRl.onclick = () => { app._tutorTab = 'relearn'; app._tutorPendingSkill = null; renderMoveTutorModal(); };
  body.querySelectorAll('.btn-tutor-mon').forEach((b) => {
    b.onclick = () => { app._tutorMonUid = b.dataset.monUid; app._tutorPendingSkill = null; renderMoveTutorModal(); };
  });
  body.querySelectorAll('.btn-tutor-learn').forEach((b) => {
    b.onclick = () => {
      const ps = { skill_id: b.dataset.skillId, gold: Number(b.dataset.cost || RELEARN_SKILL_COST) };
      if (curMoves.length < 4) {
        finishLearn(ps, null);
      } else {
        app._tutorPendingSkill = ps;
        renderMoveTutorModal();
      }
    };
  });
  body.querySelectorAll('.btn-tutor-replace').forEach((b) => {
    b.onclick = () => {
      if (app._tutorPendingSkill) finishLearn(app._tutorPendingSkill, Number(b.dataset.slotIdx));
    };
  });
  const cancelBtn = $('btnTutorCancelReplace');
  if (cancelBtn) cancelBtn.onclick = () => { app._tutorPendingSkill = null; renderMoveTutorModal(); };
}

function openSoulEggHatchery() {
  if (!app.save) return;
  if (!app.workshopOpen) app.sound.playSfx('sfx_ui_open');
  app.workshopOpen = true;
  app.workshopMode = 'egg_hatchery';
  renderSoulEggHatchery();
  $('townWorkshopModal').classList.add('open');
}

function renderSoulEggHatchery() {
  const eggs = ensureSoulEggs(app.save);
  const freeEggAvailable = !app.save.quests?.story_flags?.first_free_egg_claimed;
  $('workshopTitle').textContent = `🥚 ตู้อบไข่อสูรพันธสัญญา (${eggs.length}/${MAX_SOUL_EGGS})`;
  $('workshopResources').textContent = `💰 ${Number(app.save.player.gold || 0).toLocaleString()} G`;
  const body = $('workshopBody');

  const eggCards = eggs.map((e) => {
    const pct = Math.max(0, Math.min(100, Math.round(((e.steps_total - e.steps_left) / Math.max(1, e.steps_total)) * 100)));
    const ready = e.steps_left <= 0;
    return `
      <div style="padding:10px 12px;border-radius:10px;border:1px solid ${ready ? '#fde047' : '#334155'};background:${ready ? 'rgba(113,63,18,0.35)' : 'rgba(15,23,42,0.82)'};display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="flex:1;min-width:200px;">
          <div style="font-size:13px;font-weight:900;color:${ready ? '#fde047' : '#f8fafc'};">${escapeHtml(e.name)}</div>
          <div style="font-size:11px;color:#cbd5e1;margin-top:2px;">${ready ? '🐣 พร้อมฟักตัวแล้ว!' : `เดินอีก ${e.steps_left} ก้าว (${pct}%)`}</div>
          <div style="height:6px;border-radius:99px;background:#1e293b;margin-top:5px;overflow:hidden;"><div style="height:100%;width:${pct}%;background:${ready ? '#fde047' : '#38bdf8'};"></div></div>
        </div>
        ${ready ? `<button class="hud-btn btn-hatch-egg" style="background:#854d0e;border-color:#fde047;">🐣 ฟักไข่เลย!</button>` : ''}
      </div>`;
  }).join('');

  body.innerHTML = `
    <div style="padding:10px 12px;border-radius:10px;background:rgba(30,41,59,0.75);border:1px solid #475569;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
      <div style="font-size:11.5px;color:#cbd5e1;flex:1;min-width:220px;">
        <b>ไข่อสูรลึกลับ</b> สุ่มทุกเกรด (Common 74% · Rare 22% · Epic 3.2% · Ultra Rare 0.8%) แต่มีโอกาสฟักเป็น <b>✨ Shiny สูงกว่าหาเอง ~5 เท่า (~1/102)</b> + การันตี 2 IV ≥ 24!<br/>
        <span style="color:#94a3b8;">(ไข่อสูรรอยแยกดรอปยากมาก 8% จากรอยแยก · ไข่มังกรบรรพกาลดรอปยากมากๆ 5% จากบอสหอคอยไร้สิ้นสุด)</span>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button id="btnAdoptEgg" class="hud-btn" ${eggs.length >= MAX_SOUL_EGGS ? 'disabled' : ''} style="background:${freeEggAvailable ? '#15803d' : '#1e3a8a'};border-color:${freeEggAvailable ? '#4ade80' : '#38bdf8'};">
          ${freeEggAvailable ? '🎁 รับไข่ฟองแรกฟรี!' : `🥚 ไข่อสูรลึกลับ (${ADOPT_EGG_COST.toLocaleString()} G)`}
        </button>
        ${eggs.some((e) => e.steps_left > 0) ? `<button id="btnAccelEgg" class="hud-btn" style="background:#854d0e;border-color:#fde047;">🔥 เร่งตู้อบลดก้าวครึ่ง (${ACCELERATE_EGG_COST.toLocaleString()} G)</button>` : ''}
      </div>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${eggCards || '<div style="text-align:center;color:#94a3b8;padding:18px;font-size:12.5px;">ยังไม่มีไข่อสูรในตู้อบ กดรับไข่อสูรลึกลับด้านบนได้เลย!</div>'}
    </div>`;

  const accelBtn = $('btnAccelEgg');
  if (accelBtn) {
    accelBtn.onclick = () => {
      const res = accelerateSoulEggs(app.save);
      if (!res.ok) { app.sound.playSfx('sfx_ui_cancel'); showToast(res.error); return; }
      app.sound.playSfx('sfx_level_up');
      showToast('🔥 เร่งความร้อนตู้อบแล้ว! ลดก้าวฟักไข่ทั้งหมดลงครึ่งหนึ่ง!');
      refreshOverworldHud();
      renderSoulEggHatchery();
    };
  }

  const adoptBtn = $('btnAdoptEgg');
  if (adoptBtn) {
    adoptBtn.onclick = () => {
      if (!freeEggAvailable && Number(app.save.player.gold || 0) < ADOPT_EGG_COST) {
        app.sound.playSfx('sfx_ui_cancel');
        showToast(`ต้องใช้ ${ADOPT_EGG_COST.toLocaleString()} G เพื่อรับไข่อสูร`);
        return;
      }
      const res = grantSoulEgg(app.save, 'wild_egg', app.core.registry);
      if (!res.ok) { showToast(res.error); return; }
      if (freeEggAvailable) {
        app.save.quests.story_flags.first_free_egg_claimed = true;
      } else {
        app.save.player.gold -= ADOPT_EGG_COST;
      }
      app.sound.playSfx('sfx_ui_confirm');
      showToast(`🥚 ได้รับ ${res.egg.name}! เดินครบ ${res.egg.steps_total} ก้าวเพื่อฟักตัว`);
      refreshOverworldHud();
      renderSoulEggHatchery();
    };
  }
  body.querySelectorAll('.btn-hatch-egg').forEach((b) => {
    b.onclick = () => {
      closeWorkshopModal();
      triggerSoulEggHatch();
    };
  });
}

function triggerSoulEggHatch() {
  const res = hatchReadySoulEgg(app.save, app.core.progression, app.core.registry, app.crestBonuses?.shinyOdds);
  if (!res) return;
  app.sound.playSfx('sfx_level_up');
  refreshOverworldHud();
  const destTxt = res.destination === 'party' ? 'เข้าร่วมทีมหลักแล้ว!' : 'เก็บเข้าสมุดพันธสัญญาแล้ว!';
  openOverworldDialog(
    res.isShiny ? '✨ ไข่อสูรฟักเป็น SHINY!' : '🐣 ไข่อสูรฟักตัวแล้ว!',
    `${res.egg.name} ฟักตัวออกมาเป็น ${res.isShiny ? '✨ ' : ''}<b>${escapeHtml(res.displayName)}</b> (Lv.1 · IV สูงพิเศษ · Trust 80) — ${destTxt}`,
  );
  showToast(`🐣 ฟักได้ ${res.isShiny ? '✨ ' : ''}${res.displayName}!`);
}

function handleOverworldInteract() {
  if (app.zoneLoading || !app.core.world.currentMap) return;
  if (app.dialogOpen) {
    const chBtns = $('owDialogChoices').querySelectorAll('button');
    if (chBtns.length === 1) chBtns[0].click();
    return;
  }
  const hit = app.core.world.interactFront(app.save);
  if (!hit) {
    // Also check building door directly in front
    const p = app.core.world.player;
    const dm = { up:[0,-1], down:[0,1], left:[-1,0], right:[1,0] }[p.facing] || [0,1];
    const fx = p.x + dm[0], fy = p.y + dm[1];
    const bld = (app.core.world.currentMap.buildings || []).find((b) => b.door_x === fx && b.door_y === fy);
    if (bld && bld.shop_id) { openShopModal(bld.shop_id); return; }
    return;
  }

  app.sound.playSfx('sfx_ui_confirm');

  if (hit.type === 'chest_opened') {
    app.sound.playSfx('sfx_level_up');
    const it = hit.chest.item_id ? app.core.registry.itemsById.get(hit.chest.item_id) : null;
    const parts = [];
    if (hit.chest.item_id) parts.push(`🎁 ${it ? (it.name_th || it.name) : hit.chest.item_id} ×${hit.chest.qty || 1}`);
    if (hit.chest.gold) parts.push(`💰 ${Number(hit.chest.gold).toLocaleString()} Gold`);
    const rewardTxt = parts.length > 0 ? `ได้รับ ${parts.join(' และ ')}!` : 'เปิดหีบสมบัติเรียบร้อยแล้ว!';
    openOverworldDialog('✨ เปิดหีบสมบัติ!', rewardTxt);
    showToast(`✨ ${rewardTxt}`);
    refreshOverworldHud();
    return;
  }

  if (hit.type === 'chest_empty') {
    openOverworldDialog('📦 หีบสมบัติว่างเปล่า', 'หีบสมบัติใบนี้ถูกเปิดเก็บของไปแล้ว');
    return;
  }

  if (hit.type === 'campfire_heal') {
    app.sound.playSfx('sfx_heal');
    openOverworldDialog('🔥 กองไฟจุดพักแรม', 'พักผ่อนรอบกองไฟแล้ว! ฟื้นฟู HP, PP และล้างสถานะผิดปกติให้อสูรทั้งทีมครบ 100%');
    refreshOverworldHud();
    return;
  }

  if (hit.type === 'prop') {
    if (hit.prop.landmark === 'expedition_board') {
      openExpeditionBoard();
    } else if (hit.prop.prop_id === 'prop_bounty_board' && app.save.world.current_zone_id === 'zone_border_town') {
      openGuildBountyBoard();
    } else if (hit.prop.landmark === 'training_yard') {
      openTrainingYard();
    } else if (hit.prop.landmark === 'apothecary_table') {
      openApothecaryModal();
    } else if (hit.prop.landmark === 'soul_forge') {
      openSoulForgeModal();
    } else if (hit.prop.landmark === 'tower_gate') {
      const gate = app.core.world.currentMap.warps.find(warp => warp.to_zone_id === TOWER_ZONE_ID);
      transitionToZone(gate.to_zone_id, gate.to_x, gate.to_y, gate.to_facing);
    } else if (app.save.world.current_zone_id === TOWER_ZONE_ID && hit.prop.prop_id === 'prop_runic_pillar') {
      openTowerPillar();
    } else if (hit.prop.prop_id === 'prop_fountain') {
      app.core.progression.healParty(app.save);
      app.sound.playSfx('sfx_heal');
      openOverworldDialog('⛲ น้ำพุกลางจัตุรัส', 'สายน้ำใสเย็นฟื้นฟูพลังชีวิตและ PP ของอสูรทั้งทีมเต็ม 100% แล้ว!');
      refreshOverworldHud();
    } else {
      openOverworldDialog(hit.def?.name_th || 'สำรวจ', hit.prop.text || hit.def?.visual || 'สิ่งปลูกสร้างโบราณแห่ง Valdoria');
    }
    return;
  }

  if (hit.type === 'water_facing') {
    const rodItem = (app.save.inventory || []).find((i) => i.item_id.includes('rod'));
    const curZid = app.save.world.current_zone_id;
    const tryFish = () => {
      const chainInfo = getHuntChainState(app.save, curZid);
      const wild = app.core.world.rollWildEncounter(curZid, 'water', app.save.world.in_game_minutes, 1 + (chainInfo.extraShinyRolls || 0), app.crestBonuses.shinyOdds);
      if (wild) {
        applyHuntChainIvBonus(wild.monster, chainInfo, app.core.progression, app.core.world.rng);
        app.sound.playSfx('sfx_ui_confirm');
        showToast('🎣 ปลาฮุบเบ็ดแล้ว! อสูรน้ำพุ่งขึ้นมาจากผิวน้ำ!');
        startWildBattle({ ...wild, method: 'fishing_old', arena: null });
      } else {
        showToast('🎣 ช่วงนี้ยังไม่พบอสูรน้ำที่จุดตกปลานี้');
      }
    };

    openOverworldDialog(
      '🎣 จุดตกปลา (แหล่งอสูรน้ำ)',
      rodItem
        ? 'ผิวน้ำกระเพื่อมเบาๆ เหมือนมีอสูรน้ำแหวกว่ายอยู่! ต้องการเหวี่ยงเบ็ดตกปลาหรือไม่?'
        : 'ผิวน้ำกระเพื่อมเห็นเงาอสูรน้ำแหวกว่ายใกล้ตลิ่ง! ต้องการใช้เบ็ดไม้พื้นฐานเหวี่ยงตกอสูรน้ำหรือไม่?',
      [
        { label: '🎣 เหวี่ยงเบ็ดตกปลา!', onClick: tryFish },
        { label: 'ยกเลิก', onClick: () => {} },
      ]
    );
    return;
  }

  if (hit.type === 'npc') {
    const npc = hit.npc;
    if (npc.rescue_quest_id) {
      openRescueVictim(npc);
      return;
    }
    const curZid = app.save.world.current_zone_id;
    const activeSet = new Set(app.save.quests.active_quest_ids || []);
    const doneSet = new Set(app.save.quests.completed_quest_ids || []);
    const story = app.core.story;
    const allQuests = Array.from(app.core.registry.questsById.values());
    const hasConversation = Boolean(getNpcConversation(app.core.registry.raw.dialogue, curZid, npc, app.save));

    // Find active quests or newly acceptable bounty quests linked to this NPC!
    const activeForNpc = allQuests.filter((q) =>
      !q.completion?.expedition && !q.completion?.rescue && activeSet.has(q.quest_id) && q.giver_npc_id === npc.npc_id && (q.zone_id === curZid || q.quest_type !== 'main')
    );
    const offerableBounties = allQuests.filter((q) => {
      if (q.quest_type === 'main' || q.auto_start || q.completion?.expedition || q.completion?.rescue) return false;
      if (activeSet.has(q.quest_id) || doneSet.has(q.quest_id)) return false;
      if (q.giver_npc_id !== npc.npc_id) return false;
      return story.prerequisitesMet(app.save, q);
    });

    // 1. Static Legendary / Boss Monster Sprite on Overworld
    if (npc.species_id) {
      const sp = app.core.registry.monstersById.get(npc.species_id);
      const st = sp?.stages?.[0];
      const entries = app.core.registry.encountersByZoneMethod.get(`${curZid}::static_legendary`) || [];
      const encounter = entries.find((entry) => entry.species_id === npc.species_id);
      const time = encounter?.time_of_day;
      const fallbackLevel = app.core.registry.zonesById.get(curZid)?.max_level ?? 50;
      if (!questTimeMatches({ time_requirement: time }, app.save.world.in_game_minutes)) {
        openNpcDialog(npc, st?.name || npc.label, `อสูรตนนี้จะปรากฏในช่วง ${QUEST_HOURS[time].label}`, waitForQuestTime(time));
        return;
      }
      const hint = legendaryBattleHint(sp, encounter?.min_level ?? fallbackLevel, encounter?.max_level ?? fallbackLevel);
      openNpcDialog(npc, `★ ${st ? st.name : npc.species_id}`, `พลังออร่าบรรพกาลแผ่ซ่านรอบตัว! พร้อมเข้าท้าสู้และทำพันธสัญญาจับหรือไม่?${hint}`, [
        {
          label: '⚔️ เข้าปะทะอสูรตำนาน!',
          onClick: () => {
            const level = app.core.world.rollEncounterLevel(encounter, fallbackLevel);
            const mon = app.core.progression.createMonsterInstance(npc.species_id, { stage: encounter?.stage ?? 1, level, shinyOdds: app.crestBonuses.shinyOdds });
            const ctx = app.core.world.getCurrentBattleContext(app.save, 'static_legendary');
            startWildBattle({ ...ctx, method: 'static_legendary', monster: mon, is_shiny: mon.is_shiny, is_rare: true });
          },
        },
        { label: 'ถอยก่อน', onClick: () => {} },
      ]);
      return;
    }

    // 2. Trainer / Boss Battle NPC (also highlights if it completes an active quest!)
    if (npc.battle_id) {
      const def = app.core.registry.npcTeamsById.get(npc.battle_id);
      const alreadyWon = (app.save.world.defeated_battles || []).includes(npc.battle_id);
      const linked = allQuests.filter((q) => questBattleIds(q).includes(npc.battle_id));
      const linkedQ = linked.find((q) => activeSet.has(q.quest_id));
      const crest = (app.core.registry.raw.quests.soul_crests || []).find((c) => c.battle_id === npc.battle_id);
      const blocked = linked.find((q) => (q.quest_type === 'main' || q.auto_start) && !doneSet.has(q.quest_id) && !activeSet.has(q.quest_id));
      const wrongTime = linked.find((q) => !questTimeMatches(q, app.save.world.in_game_minutes));
      if (blocked || wrongTime) {
        openNpcDialog(npc, def?.name_th || npc.label, blocked
          ? 'ผ่านภารกิจก่อนหน้าตามบันทึกเรื่องราวก่อนเข้าท้าประลอง'
          : `กลับมาท้าประลองในช่วงเวลา ${QUEST_HOURS[wrongTime.time_requirement].label}`,
          blocked ? null : waitForQuestTime(wrongTime.time_requirement));
        return;
      }
      const qNote = linkedQ ? ` [ภารกิจ: ${linkedQ.title}]` : '';
      const legendarySlot = def?.team?.find((slot) => app.core.registry.monstersById.get(slot.species_id)?.rarity === 'Legendary');
      const hint = legendarySlot
        ? legendaryBattleHint(app.core.registry.monstersById.get(legendarySlot.species_id), legendarySlot.level)
        : '';
      const choices = [
        { label: linkedQ ? '⚔️ เข้าสู้เพื่อผ่านภารกิจ!' : '⚔️ เข้าสู่การต่อสู้!', onClick: () => startTrainerBattle(npc.battle_id, alreadyWon) },
      ];
      for (const quest of offerableBounties.slice(0, 2)) {
        choices.push({ label: `รับภารกิจ: ${quest.title}`, onClick: () => acceptBountyQuest(quest) });
      }
      if (crest && story.getCrestProgress(app.save).master) {
        choices.push({ label: '⚔️ ศึกท้าซ้ำระดับตำนาน (2v2)', onClick: () => startTrainerBattle(crest.rematch_battle_id, app.save.world.defeated_battles.includes(crest.rematch_battle_id)) });
      }
      const ending = app.save.quests.story_flags.ending_choice;
      if (npc.battle_id === 'battle_act4_final_malkor' && doneSet.has('mq_a4_03_final_malkor')
        && (!ending || ending === 'none')) {
        choices.push({ label: 'เลือกชะตาแห่งวัลโดเรีย', onClick: openEndingChoice });
      }
      choices.push({ label: 'ขอเตรียมตัวก่อน', onClick: () => {} });
      openNpcDialog(
        npc, `⚔️ ${def ? def.name_th : npc.label}${qNote}`,
        (alreadyWon
          ? (hasConversation ? 'ประลองซ้ำเพื่อฝึกฝีมือได้ (รางวัลเงิน 35%)' : 'เจ้าเคยเอาชนะข้ามาแล้ว! อยากดวลซ้ำฝึกฝีมือไหม? (รางวัลเงิน Rematch 35%)')
          : `${def?.strategy_note || (hasConversation ? '' : 'เตรียมรับมือพลังของทีมข้าให้ดี! ')} [รูปแบบ ${def?.battle_format || '1v1'}]`) + hint,
        choices
      );
      return;
    }

    // 3. Shopkeeper / Quest Giver / Story NPC — Build Unified Choices (Quests + Heal + Shop)!
    const choices = [];
    const npcName = app.core.registry.charactersById.get(npc.npc_id)?.name || npc.name || npc.label || npc.npc_id;
    let greeting = hasConversation ? '' : 'ยินดีต้อนรับนักผูกวิญญาณ! มีอะไรให้ข้าช่วยหรือไม่?';

    // Handle active non-battle quests on this NPC
    for (const q of activeForNpc) {
      if (q.quest_id === 'mq_a1_03_binding') {
        if (story.canCompleteQuest(app.save, q)) {
          greeting = 'เจ้าจับอสูรป่าที่ชายป่าสนหมอกได้แล้ว กลับไปพบป้ามาเรนที่เมืองชายแดนได้เลย';
          choices.push({ label: `✅ ส่งภารกิจ: ${q.title}`, onClick: () => tryCompleteQuest(q.quest_id) });
        } else {
          greeting = 'ลด HP อสูรป่าที่ชายป่าสนหมอก แล้วใช้ม้วนคัมภีร์ทำพันธสัญญาให้สำเร็จ 1 ครั้ง';
          const hasRing = (app.save.inventory || []).some((i) => i.item_id.startsWith('pact_'));
          if (!hasRing) {
            choices.push({
              label: '🎁 รับวงแหวนพันธสัญญาฟรี ×3',
              onClick: () => { app.core.progression.addItem(app.save, 'pact_basic_ring', 3); showToast('🎁 ลิเลียน่ามอบ Basic Pact Ring ×3!'); },
            });
          }
        }
      } else if (q.completion?.deliver_items) {
        const materials = projectMaterials(app.save, q, app.core.registry);
        greeting = `${q.title} ต้องใช้ ${materials.map(item => `${item.name} ${Math.min(item.owned, item.required)}/${item.required}`).join(' และ ')} · หาได้จากหีบชายป่าสนหมอก เควสกู้ภัย หรือส่งคู่หูออกสำรวจ`;
        if (story.canCompleteQuest(app.save, q)) {
          const doneMsg = q.quest_id === 'sq_border_apothecary'
            ? 'โรงปรุงยาขั้นสูงเปิดใช้งานแล้ว! กดปรุงยา/ม้วนจับได้ที่ป้ายข้างร้านหรือคุยกับป้ามาเรนได้เลย'
            : q.quest_id === 'sq_border_soul_forge'
              ? 'แท่นหลอมพันธสัญญาเปิดใช้งานแล้ว! เปลี่ยนนิสัย ขัดเกลา IV และล้าง EV ได้ที่เสาหลอมทางใต้จัตุรัสหรือคุยกับลิเลียน่า'
              : 'ลานฝึกเปิดแล้ว! ไปที่ป้ายลานฝึกทางใต้ของน้ำพุเพื่อลองท่าได้เลย';
          choices.push({ label: `✅ ส่งวัสดุ · ${q.title}`, onClick: () => {
            const next = structuredClone(app.save);
            if (story.completeQuest(next, q.quest_id) && persistSaveChange(next)) {
              announceQuestCompletion(q.quest_id);
              openOverworldDialog(npcName, doneMsg);
            }
          } });
        }
      } else if (q.completion?.scene_id && !story.canCompleteQuest(app.save, q)) {
        greeting = 'ผู้นำทั้งสามพร้อมแล้ว เจ้าเข้าร่วมโต๊ะเจรจาได้เลย';
        choices.push({ label: 'เข้าร่วมโต๊ะเจรจา', onClick: () => playQuestScene(q.completion.scene_id) });
      } else if (story.canCompleteQuest(app.save, q)) {
        greeting = `📜 ภารกิจ "${q.title}": ${q.objective}`;
        choices.push({
          label: `✅ ส่งภารกิจ: ${q.title}`,
          onClick: () => {
            if (tryCompleteQuest(q.quest_id)) openOverworldDialog(npcName, `สำเร็จภารกิจ "${q.title}" แล้ว!`);
          },
        });
      } else {
        greeting = `📜 ภารกิจ "${q.title}" กำลังดำเนินการอยู่: ${q.objective}`;
      }
    }

    // Offer available Side/Bounty Quests!
    for (const bq of offerableBounties.sort((a, b) => Number(Boolean(b.completion?.deliver_items)) - Number(Boolean(a.completion?.deliver_items))).slice(0, 2)) {
      choices.push({
        label: `📌 รับภารกิจเสริม: ${bq.title}`,
        onClick: () => acceptBountyQuest(bq),
      });
    }
    if (npc.npc_id === 'tutor_zen') {
      openNpcDialog(
        npc, '📘 ปรมาจารย์เซน (อาจารย์สอนท่า & ทบทวนสกิล)',
        'อยากทบทวนสกิลเก่า เรียนสกิลใหม่/ท่าประจำตัวที่ปลดล็อกแล้ว หรือฝึกวิชาจับอสูรพิเศษอย่าง「คมดาบออมมือ」และ「เขี้ยวแบ่งวิญญาณ」ให้อสูรในทีมเจ้าใช่ไหม?',
        [
          { label: '🔄 ทบทวนท่าเก่า / เรียนสกิลใหม่ (300 G)', onClick: () => { openMoveTutorModal(); app._tutorTab = 'relearn'; renderMoveTutorModal(); } },
          { label: '📘 ฝึกท่าจับอสูรพิเศษ (4 ท่า)', onClick: openMoveTutorModal },
          { label: 'ไว้คราวหน้า', onClick: () => {} },
        ],
      );
      return;
    }
    if (npc.npc_id === 'clara') {
      choices.push({ label: '📜 กระดานล่าค่าหัว & แรงก์สมาคม', onClick: openGuildBountyBoard });
      choices.push({ label: 'ดูงานสำรวจสมาคม', onClick: openExpeditionBoard });
    }
    if (npc.npc_id === 'torv' && app.save.quests.story_flags[TRAINING_RESTORED]) {
      choices.push({ label: 'ลานฝึกของทอร์ฟ', onClick: openTrainingYard });
    }
    if (npc.npc_id === 'maren' && app.save.quests.story_flags[APOTHECARY_RESTORED]) {
      choices.push({ label: '⚗️ เปิดโรงปรุงยาขั้นสูง (คราฟต์)', onClick: openApothecaryModal });
    }
    if (npc.npc_id === 'liliana') {
      if (app.save.quests.story_flags[SOUL_FORGE_RESTORED]) {
        choices.push({ label: '🔮 เปิดแท่นหลอมพันธสัญญา (นิสัย/IV/EV)', onClick: openSoulForgeModal });
      }
      choices.push({ label: '📜 หลอมคัมภีร์สกิลพิเศษ (12 ท่า · Soul + ทอง)', onClick: openSkillScrollForgeModal });
      const readyBonds = getClaimableBondMilestones(app.save).length;
      choices.push({
        label: readyBonds > 0 ? `💛 สายสัมพันธ์อสูรคู่หู (${readyBonds} ใหม่!)` : '💛 ตรวจสายสัมพันธ์อสูรคู่หู',
        onClick: openPartnerBondMenu,
      });
      const eggCount = ensureSoulEggs(app.save).length;
      choices.push({
        label: `🥚 ตู้อบไข่อสูร (${eggCount}/${MAX_SOUL_EGGS})`,
        onClick: openSoulEggHatchery,
      });
      if (app.save.quests.story_flags.act5_endgame_unlocked && !app.save.quests.story_flags.epilogue_echo_cleared) {
        choices.push({ label: '🌙 บทเสริม I: ท้าสู้เงาผู้คุมเสียงสะท้อน (2v2)', onClick: () => startTrainerBattle('battle_epilogue_rift_echo') });
      } else if (app.save.quests.story_flags.epilogue_sentinels_cleared && !app.save.quests.story_flags.epilogue_rift_cleared) {
        choices.push({ label: '👑 บทเสริม III: ท้าชิงจักรพรรดิแห่งรอยแยก (Superboss)', onClick: () => startTrainerBattle('battle_epilogue_rift_sovereign') });
      } else if (app.save.quests.story_flags.epilogue_rift_cleared) {
        choices.push({ label: '👑 ท้าซ้ำ: จักรพรรดิแห่งรอยแยก (Superboss)', onClick: () => startTrainerBattle('battle_epilogue_rift_sovereign', true) });
      }
    }
    if (npc.npc_id === 'varran') {
      const prosp = getTownProsperity(app.save);
      choices.push({ label: `🏛️ กองทุนพัฒนาเมืองชายแดน (Lv.${prosp.level}/5)`, onClick: openTownProsperityModal });
      if (app.save.quests.story_flags.epilogue_echo_cleared && !app.save.quests.story_flags.epilogue_sentinels_cleared) {
        choices.push({ label: '🌙 บทเสริม II: ท้าดวลผู้เฝ้าประตูบรรพกาล (2v2)', onClick: () => startTrainerBattle('battle_epilogue_ancient_sentinels') });
      }
    }

    // Healing for Aunt Maren & Liliana
    if (npc.npc_id === 'maren' || npc.npc_id === 'liliana') {
      if (npc.npc_id === 'maren') {
        tryCompleteQuest('mq_a1_04_maren');
        if (!hasConversation && activeForNpc.length === 0) greeting = 'ยินดีต้อนรับจ้า! อยากให้ป้าช่วยรักษาทีมอสูรให้ฟรี หรืออยากเลือกซื้อสมุนไพรดีล่ะ?';
      } else if (activeForNpc.length === 0) {
        const curMain = allQuests.find((q) => q.quest_type === 'main' && activeSet.has(q.quest_id));
        greeting = curMain
          ? `เป้าหมายตอนนี้คือ "${curMain.title}" — ${curMain.objective} (กดปุ่มนำทางในเมนูภารกิจได้เลย!)`
          : (hasConversation ? '' : 'สายลมแห่ง Valdoria กำลังเปลี่ยนทิศ พักรักษาอสูรกับข้าก่อนออกเดินทางต่อไหม?');
      }
      choices.push({
        label: '💚 รักษาทีมอสูรเต็ม 100% (ฟรี)',
        onClick: () => { app.core.progression.healParty(app.save); app.sound.playSfx('sfx_heal'); refreshOverworldHud(); showToast('💚 รักษาทีมอสูรเต็ม 100% แล้ว!'); },
      });
    }

    if (npc.shop_id) {
      choices.push({ label: '🛒 เปิดร้านค้า', onClick: () => openShopModal(npc.shop_id) });
    }

    if (!hasConversation && choices.length === 0) {
      const curMain = allQuests.find((q) => activeSet.has(q.quest_id));
      greeting = curMain
        ? `เป้าหมายถัดไปของเจ้าคือ "${curMain.title}" — ${curMain.objective} ขอให้โชคดีในการเดินทาง!`
        : 'จงฝึกฝนคู่หูให้แข็งแกร่ง โลก Valdoria ยังมีความลับอีกมากรอเจ้าค้นพบ!';
      choices.push({ label: 'ตกลง (Space / E)', onClick: () => {} });
    } else {
      choices.push({ label: 'ไว้คราวหน้า', onClick: () => {} });
    }

    const dynamicRemark = getTownNpcDynamicRemark(npc.npc_id, app.save);
    const finalGreeting = [greeting, dynamicRemark].filter(Boolean).join('\n\n');
    openNpcDialog(npc, `💬 ${npcName}`, finalGreeting, choices);
    return;
  }
}

function openShopModal(shopId) {
  const shop = app.core.registry.shopsById.get(shopId);
  if (!shop) return;
  app.activeShop = shop;
  app.shopMode = 'buy';
  app.shopOpen = true;
  app.sound.playSfx('sfx_ui_open');
  renderShopModal();
  $('shopModal').classList.add('open');
}

function closeShopModal() {
  if (app.shopOpen) app.sound.playSfx('sfx_ui_back');
  app.shopOpen = false;
  $('shopModal').classList.remove('open');
}

function renderShopModal() {
  const shop = app.activeShop;
  if (!shop) return;
  $('shopTitle').textContent = `🛒 ${shop.name_th || shop.name}`;
  $('shopGold').textContent = Number(app.save.player.gold || 0).toLocaleString();
  const list = $('shopList');

  if (app.shopMode === 'buy') {
    const itemsHtml = (shop.items || []).map((iid) => {
      const it = app.core.registry.itemsById.get(iid);
      if (!it || it.price_gold <= 0) return '';
      const canBuy = app.save.player.gold >= it.price_gold;
      const owned = (app.save.inventory.find((x) => x.item_id === iid) || { qty: 0 }).qty;
      return `
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:9px;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-weight:800;font-size:13px;color:#f8fafc;">${escapeHtml(it.name_th || it.name)} <span style="font-size:11px;color:#94a3b8;">(มี ${owned})</span></div>
            <div style="font-size:11px;color:#94a3b8;">${escapeHtml(it.description || '')}</div>
          </div>
          <button data-buy-item="${iid}" ${canBuy ? '' : 'disabled'} class="hud-btn" style="white-space:nowrap;${canBuy ? 'background:#166534;border-color:#4ade80;' : 'opacity:0.4;'}">ซื้อ ${it.price_gold.toLocaleString()} G</button>
        </div>`;
    }).join('');
    let relicsHtml = '';
    if (shop.shop_id === 'shop_guild_supply') {
      const rSt = ensureRelicState(app.save);
      relicsHtml = `
        <div style="margin-top:10px;padding-top:8px;border-top:1px solid #334155;">
          <div style="font-size:13px;font-weight:900;color:#c084fc;margin-bottom:6px;">🔮 เครื่องรางประจำทีม (Soul Relics · ซื้อครั้งเดียวถาวร สวมใส่ในหน้าปาร์ตี้)</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${SOUL_RELICS.map((r) => {
              const hasIt = rSt.owned.includes(r.id);
              const canBuy = !hasIt && (app.save.player.gold || 0) >= r.price_gold;
              return `
                <div style="background:#0f172a;border:1px solid ${hasIt ? '#4ade80' : '#334155'};border-radius:9px;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div>
                    <div style="font-weight:800;font-size:13px;color:${r.color};">${r.icon} ${escapeHtml(r.name_th)} <span style="font-size:10.5px;color:#94a3b8;">(${escapeHtml(r.name)})</span></div>
                    <div style="font-size:11px;color:#cbd5e1;">${escapeHtml(r.summary_th)}</div>
                  </div>
                  <button data-buy-relic="${r.id}" ${canBuy ? '' : 'disabled'} class="hud-btn" style="white-space:nowrap;${hasIt ? 'background:#14532d;border-color:#4ade80;opacity:0.75;' : (canBuy ? 'background:#6d28d9;border-color:#c084fc;' : 'opacity:0.4;')}">
                    ${hasIt ? '✅ มีแล้ว' : `ซื้อ ${r.price_gold.toLocaleString()} G`}
                  </button>
                </div>`;
            }).join('')}
          </div>
        </div>`;
    }
    list.innerHTML = itemsHtml + relicsHtml;
    list.querySelectorAll('[data-buy-item]').forEach((b) => {
      b.onclick = () => {
        const res = app.core.progression.buyItem(app.save, b.dataset.buyItem, 1);
        if (res.ok) { app.sound.playSfx('sfx_ui_confirm'); refreshOverworldHud(); renderShopModal(); showToast(`ซื้อสำเร็จ (-${res.cost.toLocaleString()} G)`); }
      };
    });
    list.querySelectorAll('[data-buy-relic]').forEach((b) => {
      b.onclick = () => {
        const res = buySoulRelic(app.save, b.dataset.buyRelic);
        if (res.ok) {
          persistSaveChange(app.save);
          app.sound.playSfx('sfx_level_up');
          refreshOverworldHud();
          renderShopModal();
          showToast(res.message);
        } else {
          showToast('⚠️ ' + res.message);
        }
      };
    });
  } else {
    const sellables = (app.save.inventory || []).map((s) => ({ ...s, it: app.core.registry.itemsById.get(s.item_id) })).filter((x) => x.it && x.it.price_gold > 0);
    list.innerHTML = sellables.map((x) => {
      const val = Math.max(1, Math.floor(x.it.price_gold * 0.4));
      return `
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:9px;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;">
          <div><b>${escapeHtml(x.it.name_th || x.it.name)}</b> ×${x.qty}</div>
          <button data-sell-item="${x.item_id}" class="hud-btn" style="background:#78350f;border-color:#f59e0b;">ขาย 1 ชิ้น (+${val.toLocaleString()} G)</button>
        </div>`;
    }).join('') || '<div style="color:#64748b;padding:18px;text-align:center;">ไม่มีไอเทมที่ขายได้</div>';
    list.querySelectorAll('[data-sell-item]').forEach((b) => {
      b.onclick = () => {
        const res = app.core.progression.sellItem(app.save, b.dataset.sellItem, 1);
        if (res.ok) { app.sound.playSfx('sfx_ui_confirm'); refreshOverworldHud(); renderShopModal(); showToast(`ขายได้ +${res.earned.toLocaleString()} G`); }
      };
    });
  }
}

function getActiveQuestGuide() {
  if (!app.minimap || !app.save || !app.core.world.currentMap) return null;
  const { currentMap, player } = app.core.world;
  if (app.trackedHunt) {
    return app.minimap.computeHuntGuide(app.trackedHunt, currentMap, player, app.save);
  }
  if (!app.trackedQuestId) return null;
  if (app.trackedQuestId === TOWER_ZONE_ID && currentMap.zone_id === 'zone_border_town') {
    const warp = currentMap.warps.find(entry => entry.to_zone_id === TOWER_ZONE_ID);
    const title = 'หอคอยพันธสัญญา';
    return { title, label: title, tx: warp.x1, ty: warp.y1, kind: 'warp',
      dist: Math.round(Math.hypot(warp.x1 - player.x, warp.y1 - player.y)),
      pathIds: [currentMap.zone_id, TOWER_ZONE_ID], nextZoneId: TOWER_ZONE_ID, targetZoneId: TOWER_ZONE_ID,
      stepText: 'เดินไปยังวงรูนระหว่างเสาคู่ ทางขวาล่างของน้ำพุ' };
  }
  return app.minimap.computeQuestGuide(app.trackedQuestId, currentMap, player, app.save);
}

function refreshQuestGuideHud() {
  const box = $('owQuestGuide');
  if (!box) return;
  const g = getActiveQuestGuide();
  if (!g) {
    box.classList.remove('visible');
    return;
  }
  $('owQuestGuideTitle').textContent = `🧭 ${g.title}`;
  $('owQuestGuideStep').textContent = g.stepText;
  box.classList.add('visible');
}

function openWorldMapModal() {
  if (!app.save || !app.minimap) return;
  app.worldMapOpen = true;
  app.minimap.selectedZoneId = app.save.world.current_zone_id;
  app.sound.playSfx('sfx_ui_open');
  refreshWorldMapDetail(app.save.world.current_zone_id);
  $('worldMapModal').classList.add('open');
}

function closeWorldMapModal(withSound = false) {
  if (withSound && app.worldMapOpen) app.sound.playSfx('sfx_ui_back');
  app.worldMapOpen = false;
  $('worldMapModal').classList.remove('open');
}

function refreshGroundBadge() {
  const el = $('hudGroundBadge');
  if (!el || !app.core || !app.core.world || !app.core.world.currentMap) return;
  const info = app.core.world.getStandingTileInfo(app.save);
  if (info.isEncounterTile) {
    el.textContent = `${info.icon} ${info.label}${info.speciesCount > 0 ? ` (${info.speciesCount})` : ''}`;
    el.classList.add('wild-active');
    el.style.borderColor = info.color;
    el.style.color = info.color;
    el.title = `กำลังยืนบน ${info.label} (พบอสูรได้ ${info.speciesCount} สายพันธุ์) — คลิกเพื่อเปิดแผนที่ดูรายชื่ออสูร`;
  } else {
    el.textContent = '🛡️ พื้นปลอดภัย';
    el.classList.remove('wild-active');
    el.style.borderColor = '#334155';
    el.style.color = '#94a3b8';
    el.title = 'ทางเดินปลอดภัย (ไม่เจอมอนสเตอร์ป่า) — เดินเข้าพงหญ้า/ป่ามืด/พื้นถ้ำ/หน้าผา/รอยแยกเพื่อพบอสูร';
  }
}

function refreshWorldMapDetail(zoneId, methodFilter = 'all') {
  if (!app.save || !app.minimap) return;
  app.minimap.selectedZoneId = zoneId;
  const box = $('worldMapDetail');
  box.innerHTML = app.minimap.renderZoneDetailBar(zoneId, app.save, methodFilter);
  box.querySelectorAll('[data-wmap-method]').forEach((btn) => {
    btn.onclick = () => {
      app.sound.playSfx('sfx_ui_select');
      refreshWorldMapDetail(zoneId, btn.dataset.wmapMethod);
    };
  });
  const travelBtn = box.querySelector('[data-wmap-travel]');
  if (travelBtn) {
    travelBtn.onclick = async () => {
      const dstId = travelBtn.dataset.wmapTravel;
      closeWorldMapModal();
      await transitionToZone(dstId);
      showToast(`✈️ เดินทางไปยัง ${app.core.registry.zonesById.get(dstId)?.name_th || dstId}`);
    };
  }
}

function setMinimapMode(mode) {
  app.minimapMode = mode;
  $('btnMiniLocal').classList.toggle('active', mode === 'local');
  $('btnMiniWorld').classList.toggle('active', mode === 'world');
  $('owMinimapFoot').textContent = mode === 'local'
    ? (app.minimap && app.core.world.currentMap ? app.minimap.getMapTileLegend(app.core.world.currentMap) : '🟡 คุณ · 🟨 วาร์ป · 🟧 หีบ')
    : '🟡 อยู่ตรงนี้ · 🟢 ปลดล็อก · 🔒 ล็อก';
}

function openMenu(tab = null) {
  if (!app.save || app.screen !== 'overworld') return;
  if (tab) app.menuCtrl.activeTab = tab;
  app.menuOpen = true;
  app.sound.playSfx('sfx_ui_open');
  app.menuCtrl.renderInto($('menuMount'));
  $('menuOverlay').classList.add('open');
}

function closeMenu(withSound = false) {
  if (withSound && app.menuOpen) app.sound.playSfx('sfx_ui_back');
  app.menuOpen = false;
  $('menuOverlay').classList.remove('open');
  refreshOverworldHud();
  refreshQuestGuideHud();
}

// =========================================================================
// 4. TURN-BASED BATTLE (SPEED ORDER + VFX + STAGED HP DRAIN & FAINT TIMING)
// =========================================================================
function initBattleVisual(bs) {
  const byUid = new Map();
  for (const side of ['player', 'enemy']) {
    for (const m of (bs.teams[side] || [])) {
      const expP = (side === 'player' && m.instance) ? app.core.progression.getExpProgress(m.instance) : null;
      byUid.set(m.uid, {
        hp: m.hp,
        targetHp: m.hp,
        maxHp: m.maxHp,
        drainRate: 0,
        fainting: false,
        faintProgress: 0,
        fainted: m.hp <= 0,
        status: m.primaryStatus,
        volatiles: { ...(m.volatiles || {}) },
        stages: { ...(m.stages || {}) },
        level: m.level,
        expPct: expP ? expP.pct : undefined,
        targetExpPct: expP ? expP.pct : undefined,
        expPendingWrapPct: null,
        expRate: 65,
        expInLevel: expP ? expP.expInLevel : null,
        expForLevel: expP ? expP.expForLevel : null,
      });
    }
  }
  app.battleVisual = {
    active: {
      player: [...bs.active.player],
      enemy: [...bs.active.enemy],
    },
    byUid,
  };
}

function snapshotBattleVisualBeforeTurn(bs) {
  if (!app.battleVisual) { initBattleVisual(bs); return; }
  app.battleVisual.active.player = [...bs.active.player];
  app.battleVisual.active.enemy = [...bs.active.enemy];
  for (const side of ['player', 'enemy']) {
    for (const m of (bs.teams[side] || [])) {
      const expP = (side === 'player' && m.instance) ? app.core.progression.getExpProgress(m.instance) : null;
      const existing = app.battleVisual.byUid.get(m.uid);
      if (existing) {
        existing.hp = m.hp;
        existing.targetHp = m.hp;
        existing.maxHp = m.maxHp;
        existing.fainting = false;
        existing.faintProgress = m.hp <= 0 ? 1 : 0;
        existing.fainted = m.hp <= 0;
        existing.status = m.primaryStatus;
        existing.volatiles = { ...(m.volatiles || {}) };
        existing.stages = { ...(m.stages || {}) };
        existing.level = m.level;
        if (expP) {
          existing.expPct = expP.pct;
          existing.targetExpPct = expP.pct;
          existing.expPendingWrapPct = null;
          existing.expInLevel = expP.expInLevel;
          existing.expForLevel = expP.expForLevel;
        }
      } else {
        app.battleVisual.byUid.set(m.uid, {
          hp: m.hp, targetHp: m.hp, maxHp: m.maxHp, drainRate: 0,
          fainting: false, faintProgress: m.hp <= 0 ? 1 : 0, fainted: m.hp <= 0,
          status: m.primaryStatus, level: m.level,
          expPct: expP ? expP.pct : undefined,
          targetExpPct: expP ? expP.pct : undefined,
          expPendingWrapPct: null,
          expRate: 65,
          expInLevel: expP ? expP.expInLevel : null,
          expForLevel: expP ? expP.expForLevel : null,
        });
      }
    }
  }
}

function resolveVisualEntry(ev) {
  const bs = app.battleState;
  if (!bs || !app.battleVisual) return null;
  if (ev.targetUid && app.battleVisual.byUid.has(ev.targetUid)) {
    return app.battleVisual.byUid.get(ev.targetUid);
  }
  const side = ev.side || 'enemy';
  if (ev.teamIndex !== undefined && bs.teams[side][ev.teamIndex]) {
    return app.battleVisual.byUid.get(bs.teams[side][ev.teamIndex].uid) || null;
  }
  const activeIdx = app.battleVisual.active[side][0];
  const mon = bs.teams[side][activeIdx];
  return mon ? (app.battleVisual.byUid.get(mon.uid) || null) : null;
}

function getBattleSlotCoords(side, slot = 0, isDoubles = false) {
  if (side === 'enemy') {
    if (!isDoubles) return { x: 750, y: 175 };
    return slot === 0 ? { x: 682, y: 172 } : { x: 854, y: 196 };
  }
  if (!isDoubles) return { x: 280, y: 305 };
  return slot === 0 ? { x: 222, y: 302 } : { x: 392, y: 324 };
}

function getAliveActiveSlots(bs, side) {
  if (!bs || !bs.active || !bs.active[side]) return [];
  return bs.active[side]
    .map((teamIdx, slot) => ({ slot, teamIdx, mon: bs.teams[side][teamIdx] }))
    .filter((x) => x.mon && x.mon.hp > 0);
}

function resolveVisualSlot(side, ev) {
  const bs = app.battleState;
  const bv = app.battleVisual;
  if (!bs) return 0;
  const list = bv ? bv.active[side] : bs.active[side];
  if (ev && ev.targetUid) {
    const idx = list.findIndex((ti) => bs.teams[side][ti] && bs.teams[side][ti].uid === ev.targetUid);
    if (idx >= 0) return idx;
  }
  if (ev && ev.teamIndex !== undefined) {
    const idx = list.indexOf(ev.teamIndex);
    if (idx >= 0) return idx;
  }
  if (ev && ev.targetSlot !== undefined) return Math.max(0, Math.min(list.length - 1, ev.targetSlot));
  return 0;
}

function buildDirectorHooks() {
  return {
    onDialog: (text) => { $('battleDialogText').textContent = text; },
    onMoveVfx: (ev) => {
      const bs = app.battleState;
      const isDoubles = Boolean(bs && (bs.format === '2v2' || (bs.active.enemy.length > 1) || (bs.active.player.length > 1)));
      const fromPlayer = ev.side === 'player';
      const actorSlot = ev.actorSlot || 0;
      const targetSide = ev.targetSide || (fromPlayer ? 'enemy' : 'player');
      const targetSlot = ev.targetSlot || 0;
      const aPos = getBattleSlotCoords(fromPlayer ? 'player' : 'enemy', actorSlot, isDoubles);
      const tPos = getBattleSlotCoords(targetSide, targetSlot, isDoubles);
      const ax = aPos.x, ay = aPos.y;
      // For spread moves in 2v2, aim cleanly between both enemy targets!
      const isSpread = ev.target_type === 'all_enemies' || ev.target_type === 'all_others';
      let tx = tPos.x, ty = tPos.y;
      if (isSpread && isDoubles) {
        const p0 = getBattleSlotCoords(targetSide, 0, true);
        const p1 = getBattleSlotCoords(targetSide, 1, true);
        tx = (p0.x + p1.x) / 2;
        ty = (p0.y + p1.y) / 2;
      }
      const meta = {
        skillId: ev.skill_id || '',
        skillName: ev.skill_name || '',
        skillNameTh: ev.skill_name_th || '',
        power: ev.power || 0,
        category: ev.category || 'Physical',
        targetType: ev.target_type || 'single_enemy',
        fromPlayer,
      };
      const isStatus = ev.category === 'Status' || ev.power === 0;
      const isSelf = ev.target_type === 'self' || ev.target_type === 'ally_side' || ev.target_type === 'field';
      if (isStatus) {
        app.vfx.playSupportAura(isSelf ? ax : tx, isSelf ? ay : ty, ev.element_id || 'Light', isSelf ? 'buff' : 'debuff', meta);
        return;
      }
      if (fromPlayer) app.battleAnim.playerLunge = 1;
      else app.battleAnim.enemyLunge = 1;
      app.sound.playAttackCast(ev.element_id);
      app.vfx.playSkillAnimation(ev.element_id || 'Neutral', ax, ay, tx, ty, () => {
        if (fromPlayer) app.battleAnim.enemyFlash = 1;
        else app.battleAnim.playerFlash = 1;
        app.vfx.triggerShake(ev.power >= 100 ? 13 : (ev.power >= 80 ? 10 : 8), 0.26);
      }, { ...meta, playCastSound: false });
    },
    onDamage: (ev, durationMs) => {
      if (ev.damage > 0 && app.core.registry.skillsById.has(ev.source)) {
        app.sound.playAttackImpact(ev.effectiveness, ev.crit);
      }
      // Only fires AFTER skill animation finishes! Smoothly drains HP while monster stays visible!
      const vis = resolveVisualEntry(ev);
      if (vis) {
        const nextHp = Math.max(0, Number(ev.hpLeft ?? 0));
        vis.maxHp = ev.maxHp || vis.maxHp;
        vis.targetHp = nextHp;
        const sec = Math.max(0.22, (durationMs || 500) / 1000 * 0.85);
        vis.drainRate = Math.max(1, Math.abs(vis.hp - nextHp) / sec);
      }
      const bs = app.battleState;
      const isDoubles = Boolean(bs && (bs.format === '2v2' || bs.active.enemy.length > 1 || bs.active.player.length > 1));
      const hitSlot = resolveVisualSlot(ev.side, ev);
      const pos = getBattleSlotCoords(ev.side, hitSlot, isDoubles);
      const col = ev.crit ? '#fde047' : ev.effectiveness >= 2 ? '#fb923c' : '#ffffff';
      app.vfx.spawnFloatingText(pos.x, pos.y - 32, `-${ev.damage}`, col, ev.crit ? 'CRIT!' : '', ev.crit || ev.effectiveness >= 2);
      renderBattleHudPlates();
    },
    onHeal: (ev, durationMs) => {
      const vis = resolveVisualEntry(ev);
      if (vis) {
        const nextHp = Math.min(vis.maxHp, Number(ev.hpLeft ?? vis.maxHp));
        vis.targetHp = nextHp;
        const sec = Math.max(0.22, (durationMs || 450) / 1000 * 0.85);
        vis.drainRate = Math.max(1, Math.abs(vis.hp - nextHp) / sec);
      }
      app.sound.playSfx('sfx_heal');
      renderBattleHudPlates();
    },
    onStatus: (ev) => {
      const vis = resolveVisualEntry(ev);
      if (vis && ev.status) {
        if (ev.statusType === 'volatile' || ['Soaked', 'Root', 'Sunder', 'Stagger', 'Blind', 'Bleed'].includes(ev.status)) {
          if (!vis.volatiles) vis.volatiles = {};
          vis.volatiles[ev.status] = 3;
        } else {
          vis.status = ev.status;
        }
      }
      renderBattleHudPlates();
    },
    onStatusExpired: (ev) => {
      const vis = resolveVisualEntry(ev);
      if (vis && vis.volatiles && ev.status) {
        delete vis.volatiles[ev.status];
      }
      renderBattleHudPlates();
    },
    onStatChange: (ev) => {
      const vis = resolveVisualEntry(ev);
      if (vis && ev.stat) {
        if (!vis.stages) vis.stages = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
        vis.stages[ev.stat] = ev.stage;
      }
      renderBattleHudPlates();
    },
    onFaint: (ev) => {
      // Only fires AFTER HP bar finished draining to 0! Start smooth sink + fade-out now!
      const vis = resolveVisualEntry(ev);
      if (vis) {
        vis.hp = 0;
        vis.targetHp = 0;
        vis.fainting = true;
        vis.faintProgress = 0;
      }
      app.sound.playSfx('sfx_faint');
      renderBattleHudPlates();
    },
    onExp: (ev, durationMs) => {
      if (app.battleState && app.battleVisual) {
        const mon = app.battleState.teams.player[ev.teamIndex];
        const vis = mon && app.battleVisual.byUid.get(mon.uid);
        if (vis && mon) {
          const sec = Math.max(0.35, (durationMs || 700) / 1000 * 0.9);
          if (ev.beforePct !== undefined) vis.expPct = ev.beforePct;
          vis.expInLevel = ev.expInLevel ?? vis.expInLevel;
          vis.expForLevel = ev.expForLevel ?? vis.expForLevel;
          if (ev.leveledUp) {
            vis.targetExpPct = 100;
            vis.expPendingWrapPct = ev.afterPct ?? 0;
            vis.expRate = Math.max(45, ((100 - (vis.expPct || 0)) + (ev.afterPct || 0)) / sec);
            vis.pendingLevel = ev.newLevel || mon.level;
            vis.pendingMaxHp = mon.maxHp;
            vis.pendingHp = mon.hp;
          } else {
            vis.targetExpPct = ev.afterPct ?? vis.expPct;
            vis.expPendingWrapPct = null;
            vis.expRate = Math.max(25, Math.abs((ev.afterPct || 0) - (vis.expPct || 0)) / sec);
          }
        }
      }
      renderBattleHudPlates();
    },
    onSendOut: (ev) => {
      if (app.battleState && app.battleVisual && ev.teamIndex !== undefined) {
        const side = ev.side;
        const arr = app.battleVisual.active[side];
        if (!arr.includes(ev.teamIndex)) {
          if (ev.slot !== undefined && ev.slot >= 0 && ev.slot < arr.length) {
            arr[ev.slot] = ev.teamIndex;
          } else {
            const deadSlot = arr.findIndex((idx) => {
              const m = app.battleState.teams[side][idx];
              const v = m && app.battleVisual.byUid.get(m.uid);
              return !v || v.fainted || v.fainting || v.hp <= 0;
            });
            arr[deadSlot >= 0 ? deadSlot : 0] = ev.teamIndex;
          }
        }
        const mon = app.battleState.teams[side][ev.teamIndex];
        if (mon) {
          const vis = app.battleVisual.byUid.get(mon.uid);
          if (vis) {
            vis.fainted = false; vis.fainting = false; vis.faintProgress = 0;
          }
        }
      }
      renderBattleHudPlates();
    },
    onShinyIntro: (ev) => { app.vfx.playShinyIntro(ev.side === 'enemy' ? 750 : 280, ev.side === 'enemy' ? 185 : 320); },
    onCapture: (ev, step) => {
      if (step === 'throw') {
        app.sound.playSfx('sfx_pact_throw');
        app.vfx.playCaptureSequence(280, 320, 750, 185, () => {});
      } else if (step === 'shake') app.sound.playSfx('sfx_pact_shake');
      else if (step === 'caught') app.sound.playSfx('sfx_pact_sealed');
      else if (step === 'break') app.sound.playSfx('sfx_pact_break');
    },
    onSfx: (id) => app.sound.playSfx(id),
  };
}

function markSpeciesSeen(speciesId) {
  if (!app.save || !speciesId) return;
  if (!app.save.bestiary) app.save.bestiary = { seen_species: [], caught_species: [], shiny_species: [] };
  if (!Array.isArray(app.save.bestiary.seen_species)) app.save.bestiary.seen_species = [];
  if (!app.save.bestiary.seen_species.includes(speciesId)) {
    app.save.bestiary.seen_species.push(speciesId);
  }
}

function getEffectivePveBonuses() {
  const base = app.crestBonuses || {};
  const relicB = getRelicBonuses(app.save);
  const lunarB = getLunarBonuses(app.save, relicB.lunarBonusMult);
  return {
    ...base,
    exp: (base.exp || 1) * relicB.expMult * lunarB.expMult,
    gold: (base.gold || 1) * relicB.goldMult * lunarB.goldMult,
    capture: (base.capture || 1) * relicB.catchMult,
  };
}

function startWildBattle(wild) {
  if (wild && wild.monster) markSpeciesSeen(wild.monster.species_id);
  const ctx = app.core.world.getCurrentBattleContext(app.save, wild.battleSurface || wild.method);
  app.battleState = app.core.battle.createBattle({
    format: '1v1',
    isWild: true,
    playerParty: app.save.party,
    enemyParty: [wild.monster],
    zoneId: ctx.zone_id,
    encounterMethod: wild.method,
    timeOfDay: ctx.time_of_day,
    arena: wild.arena || ctx.arena,
    weather: ctx.weather,
    isNightOrRift: ctx.is_night_or_rift,
    battleMeta: {
      expShare: app.save.settings.exp_share !== false,
      crestBonuses: getEffectivePveBonuses(),
      huntChainBonuses: wild.method !== 'static_legendary' ? getHuntChainState(app.save, ctx.zone_id) : null,
      isRiftOutbreak: Boolean(wild.is_rift_outbreak),
      isRiftAlpha: Boolean(wild.is_rift_alpha),
    },
  });
  app.sound.playBgm(wild.method === 'static_legendary' || wild.is_rift_alpha
    ? 'bgm_battle_boss' : 'bgm_battle_wild');
  const isFishing = String(wild.method || '').startsWith('fishing');
  app.battleState.isRareWild = Boolean(wild.is_rare);
  const intro = wild.is_rift_alpha
    ? '🌀 อสูรอัลฟ่าแห่งรอยแยกปรากฏตัว!'
    : (isFishing ? '🎣 ตกได้อสูรน้ำ!' : wild.method === 'water' ? '🌊 อสูรน้ำปรากฏตัว!' : '🌿 อสูรป่าปรากฏตัว!');
  enterBattleScreen(wild.is_rare ? `${intro} ★ พบอสูรหายาก` : intro);
}

function persistSaveChange(save) {
  try {
    app.core.story.saveToSlot(save, app.activeSaveSlot);
    Object.assign(app.save, save);
    return true;
  } catch (error) {
    console.error('Save failed:', error);
    showToast('บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง');
    return false;
  }
}

async function leaveTower() {
  if (app.zoneLoading || app.save?.world.current_zone_id !== TOWER_ZONE_ID) return;
  const exit = app.core.world.currentMap.warps.find(warp => warp.to_zone_id === 'zone_border_town');
  closeOverworldDialog();
  clearInputState();
  try {
    await transitionToZone(exit.to_zone_id, exit.to_x, exit.to_y, exit.to_facing);
    if (persistSaveChange(app.save)) {
      const progress = getTowerProgress(app.save);
      showToast(progress.run_cleared === TOWER_SIZE
        ? 'บันทึกแล้ว · พิชิตครบ 20 ชั้น'
        : `บันทึกแล้ว · กลับมาท้าชั้น ${progress.run_cleared + 1} ได้`);
    }
  } catch (error) {
    console.error('Tower exit failed:', error);
    playZoneBgm(app.save.world.current_zone_id);
    showToast('ออกจากหอคอยไม่สำเร็จ กรุณาลองอีกครั้ง');
  }
}

function requestTowerBattleExit() {
  const bs = app.battleState;
  if (!bs?.battleMeta?.towerFloor || bs.leaveTowerRequested) return;
  bs.leaveTowerRequested = true;
  $('btnLeaveTowerBattle').disabled = true;
  if (!app.battleBusy) finishBattle(bs);
  else if (!app.battleCutsceneActive) app.director.cancel();
}

function openTowerPillar() {
  const progress = getTowerProgress(app.save);
  const endlessReady = isEndlessUnlocked(app.save);
  const nextEndless = Math.max(TOWER_SIZE, progress.endless_floor) + 1;
  if (progress.run_cleared === TOWER_SIZE) {
    const endlessBestTxt = progress.best_endless_floor > TOWER_SIZE
      ? ` · สถิติไร้สิ้นสุดสูงสุด: ชั้น ${progress.best_endless_floor}`
      : '';
    const choices = [
      { label: `🌀 โหมดไร้สิ้นสุด · ท้าชั้น ${nextEndless}`, onClick: startEndlessTowerBattle },
      { label: 'เริ่มรอบปกติใหม่ (ชั้น 1)', onClick: () => {
        const next = structuredClone(app.save);
        if (resetTowerRun(next) && persistSaveChange(next)) openTowerPillar();
      } },
    ];
    if (progress.endless_floor > TOWER_SIZE) {
      choices.push({ label: 'รีเซ็ตโหมดไร้สิ้นสุดกลับชั้น 21', onClick: () => {
        const next = structuredClone(app.save);
        if (resetEndlessTowerRun(next) && persistSaveChange(next)) openTowerPillar();
      } });
    }
    choices.push({ label: 'ไว้ทีหลัง', onClick: () => {} });
    choices.push({ label: 'กลับเมือง', onClick: leaveTower });
    openOverworldDialog(
      'เสาเวทมนตร์แห่งพันธสัญญา',
      `พิชิตครบ ${TOWER_SIZE} ชั้นแล้ว · ผ่านครบ ${progress.completed_runs} รอบ${endlessBestTxt}\nเลือกท้าโหมดไร้สิ้นสุด (ชั้น 21+ สเกลโหดขึ้นเรื่อยๆ + บอสทุก 5 ชั้น) หรือเริ่มรอบปกติจากชั้น 1 ได้`,
      choices,
    );
    return;
  }
  const floorNumber = progress.run_cleared + 1;
  const floor = app.core.registry.raw.towerFloors[floorNumber - 1];
  const levels = getTowerTeam(floor, progress).map(([, , level]) => level);
  const min = Math.min(...levels);
  const max = Math.max(...levels);
  const weatherNames = { Blizzard: 'พายุหิมะ', Scorch: 'แดดแผดเผา', Deluge: 'ฝนหนัก', Thunderstorm: 'พายุสายฟ้า', Ashstorm: 'พายุเถ้าถ่าน' };
  const rules = [
    floor.weather && `${weatherNames[floor.weather]} 5 เทิร์น`,
    floor.trick_room_turns && `Trick Room ${floor.trick_room_turns} เทิร์น ให้อสูรที่ช้ากว่าได้ออกท่าก่อนเมื่อท่ามีลำดับเท่ากัน`,
    floor.enemy_tailwind_turns && `ฝั่งผู้คุมได้ Tailwind เพิ่มความเร็ว ${floor.enemy_tailwind_turns} เทิร์น`,
    floor.player_hazards?.includes('obsidian_spikes') && 'หนามออบซิเดียนทำความเสียหายเมื่ออสูรฝ่ายเราลงสนาม',
    floor.player_hazards?.includes('venom_caltrops') && 'กับดักพิษอาจติดสถานะเมื่ออสูรฝ่ายเราลงสนาม',
  ].filter(Boolean);
  const format = floor.format === '2v2' ? 'ศึกคู่ 2v2 · ต้องมีอสูรอย่างน้อย 2 ตัว' : 'ศึกเดี่ยว 1v1';
  const pillarChoices = [{ label: 'เริ่มท้าประลอง', onClick: startTowerBattle }];
  if (endlessReady) {
    pillarChoices.push({ label: `🌀 โหมดไร้สิ้นสุด · ชั้น ${nextEndless}`, onClick: startEndlessTowerBattle });
  }
  pillarChoices.push({ label: 'ไว้ทีหลัง', onClick: () => {} });
  pillarChoices.push({ label: 'กลับเมือง', onClick: leaveTower });
  openOverworldDialog(
    `เสาเวทมนตร์ · ชั้น ${floorNumber}/${TOWER_SIZE} · ${floor.name}`,
    `${format} · คู่ต่อสู้ Lv.${min}${min === max ? '' : `–${max}`} · ใช้อสูร ${floor.party_limit} ตัวแรกตามลำดับทีม เริ่มด้วย HP และ PP เต็ม ใช้ยาในสนามไม่ได้${rules.length ? ` · ${rules.join(' · ')}` : ''}`,
    pillarChoices,
  );
}

function startEndlessTowerBattle() {
  const built = buildEndlessTowerBattle(app.save, app.core.registry, app.core.progression);
  if (built.error) {
    openOverworldDialog('เสาเวทมนตร์ · โหมดไร้สิ้นสุด', built.error);
    return;
  }
  const { floor, floorNumber, playerParty, enemyParty } = built;
  const ctx = app.core.world.getCurrentBattleContext(app.save);
  const particles = { Deluge: 'water_droplets', Ashstorm: 'ash', Blizzard: 'snow', Thunderstorm: 'lightning' };
  app.battleState = app.core.battle.createBattle({
    format: floor.format,
    isWild: false,
    playerParty,
    enemyParty,
    zoneId: TOWER_ZONE_ID,
    timeOfDay: ctx.time_of_day,
    arena: particles[floor.weather] && ctx.arena ? { ...ctx.arena, ambient_particles: particles[floor.weather] } : ctx.arena,
    weather: floor.weather || null,
    battleMeta: {
      towerFloor: floorNumber,
      towerEndless: true,
      towerRules: floor,
      npcDef: {
        battle_type: 'raid_boss',
        name_th: `โหมดไร้สิ้นสุด · ชั้น ${floorNumber}`,
        reward_gold: 0,
      },
    },
  });
  app.sound.playBgm(floor.is_boss ? 'bgm_battle_final' : 'bgm_battle_champion');
  enterBattleScreen(`🌀 ชั้น ${floorNumber} · ${floor.name}`);
}

function startTowerBattle() {
  const built = buildTowerBattle(app.save, app.core.registry.raw.towerFloors, app.core.progression);
  if (built.error) {
    openOverworldDialog('เสาเวทมนตร์แห่งพันธสัญญา', built.error);
    return;
  }
  const { floor, floorNumber, playerParty, enemyParty } = built;
  const ctx = app.core.world.getCurrentBattleContext(app.save);
  const particles = { Deluge: 'water_droplets', Ashstorm: 'ash', Blizzard: 'snow', Thunderstorm: 'lightning' };
  app.battleState = app.core.battle.createBattle({
    format: floor.format,
    isWild: false,
    playerParty,
    enemyParty,
    zoneId: TOWER_ZONE_ID,
    timeOfDay: ctx.time_of_day,
    arena: particles[floor.weather] && ctx.arena ? { ...ctx.arena, ambient_particles: particles[floor.weather] } : ctx.arena,
    weather: floor.weather || null,
    battleMeta: {
      towerFloor: floorNumber,
      towerRules: floor,
      npcDef: {
        battle_type: floorNumber >= 11 ? 'raid_boss' : floorNumber <= 5 ? 'field_challenger' : 'trainer',
        name_th: `เสาเวทมนตร์ · ชั้น ${floorNumber}`,
        reward_gold: 0,
      },
    },
  });
  app.sound.playBgm(floorNumber === TOWER_SIZE ? 'bgm_battle_final' : floorNumber >= 11 ? 'bgm_battle_champion' : 'bgm_battle_trainer');
  enterBattleScreen(`⚔️ ชั้น ${floorNumber} · ${floor.name}`);
}

function startRescueBattle(quest) {
  if (!app.core.story.canRescue(app.save, quest)) return;
  const { rescue } = quest.completion;
  startPracticeBattle({
    title: `คุ้มกัน ${rescue.name}`,
    species: rescue.enemy_species_id,
    level: rescue.enemy_level,
    rescueQuestId: quest.quest_id,
  });
}

function startYardPractice() {
  startPracticeBattle({ title: 'ลานฝึกของทอร์ฟ', species: '005' });
}

function startPracticeBattle({ title, species, level, rescueQuestId }) {
  if (!app.save.party.length) {
    showToast('จัดอสูรอย่างน้อย 1 ตัวเพื่อเริ่มต่อสู้');
    return;
  }
  const playerParty = structuredClone(rescueQuestId ? app.save.party : app.save.party.slice(0, 1));
  const { progression } = app.core;
  progression.healParty({ party: playerParty });
  const enemy = progression.createMonsterInstance(species, { level: level ?? playerParty[0].level, is_shiny: false });
  const ctx = app.core.world.getCurrentBattleContext(app.save);
  app.battleState = app.core.battle.createBattle({
    format: '1v1', isWild: false, playerParty, enemyParty: [enemy],
    zoneId: ctx.zone_id, arena: ctx.arena, timeOfDay: ctx.time_of_day, weather: null,
    battleMeta: { practice: true, rescueQuestId, npcDef: { battle_type: 'field_challenger', name_th: title } },
  });
  app.sound.playBgm('bgm_battle_trainer');
  enterBattleScreen(title);
}

// ============================================================================
// PvP ARENA SYSTEM (Dual-Mode: Real-time P2P Room + Offline Friend Team Code)
// ============================================================================

function cleanupLivePvpSession() {
  stopPvpTurnTimer();
  app.pvp.active = false;
  app.pvp.role = null;
  app.pvp.waitingPeer = false;
  app.pvp.localActions = null;
  app.pvp.peerActions = null;
  app.pvp.localReplace = null;
  app.pvp.peerReplace = null;
  app.pvp.localReplace = null;
  app.pvp.peerReplace = null;
  app.pvp.client.close();
}

function forfeitLivePvp() {
  const bs = app.battleState;
  if (!bs || !bs.battleMeta?.isPvp) return;
  stopPvpTurnTimer();
  app.pvpForfeitConfirmUntil = 0;
  if (bs.battleMeta.isLivePvp) {
    app.pvp.client.send({ type: 'pvp_forfeit' });
  }
  bs.finished = true;
  bs.winner = 'enemy';
  app.pvp.waitingPeer = false;
  app.battleBusy = false;
  finishBattle(bs);
}

const PVP_TURN_LIMIT_SEC = 30;

function stopPvpTurnTimer() {
  if (app.pvpTimerInterval) {
    clearInterval(app.pvpTimerInterval);
    app.pvpTimerInterval = null;
  }
  app.pvpTimerKey = null;
  app.pvpTimerDeadline = 0;
  updateBattleTurnMetaText();
}

function updateBattleTurnMetaText() {
  const el = $('battleTurnMeta');
  const bs = app.battleState;
  if (!el || !bs) return;
  const floorLabel = bs.battleMeta?.towerFloor ? `ชั้น ${bs.battleMeta.towerFloor} · ` : '';
  const baseText = `${floorLabel}Turn ${bs.turn + 1} · ${bs.field.weather || 'Clear'}${bs.field.trickRoomTurns > 0 ? ' · Trick Room' : ''}`;
  if (bs.battleMeta?.isPvp && app.pvpTimerDeadline > 0 && !app.battleBusy && !app.pvp.waitingPeer && !bs.finished) {
    const remSec = Math.max(0, Math.ceil((app.pvpTimerDeadline - Date.now()) / 1000));
    const col = remSec <= 5 ? '#f87171' : (remSec <= 10 ? '#fde047' : '#7dd3fc');
    el.innerHTML = `${escapeHtml(baseText)} · <span style="color:${col};font-weight:900;">⏱ ${remSec}s</span>`;
  } else {
    el.textContent = baseText;
  }
}

async function autoSubmitPvpTurnOnTimeout(bs) {
  if (!bs || app.battleState !== bs || bs.finished || app.battleBusy || app.pvp.waitingPeer) return;
  const replacement = app.core.battle.getPlayerReplacementOptions(bs);
  if (replacement && replacement.benchIndices && replacement.benchIndices.length > 0) {
    const pickIdx = replacement.benchIndices[0];
    app.battleSubMenu = 'root';
    showToast('⏱️ หมดเวลา 30 วิ — ส่งอสูรสำรองลงสนามอัตโนมัติ!');
    submitLivePvpReplacement(bs, pickIdx);
    return;
  }
  const alivePlayerSlots = getAliveActiveSlots(bs, 'player');
  const aliveEnemySlots = getAliveActiveSlots(bs, 'enemy');
  const firstEnemySlot = aliveEnemySlots[0] ? aliveEnemySlots[0].slot : 0;
  if (alivePlayerSlots.length === 0) return;

  showToast('⏱️ หมดเวลา 30 วิ — ออกท่าอัตโนมัติ!');
  while (app.battlePendingActions.length < alivePlayerSlots.length) {
    const entry = alivePlayerSlots[app.battlePendingActions.length];
    if (!entry) break;
    const actor = entry.mon;
    const moves = actor.moves || [];
    const chosen = moves.find((m) => (m.pp ?? 1) > 0) || moves[0];
    const skillId = chosen ? (chosen.skill_id || chosen.id) : null;
    await queuePlayerAction({
      side: 'player',
      actorSlot: entry.slot,
      actorUid: actor.uid,
      type: 'skill',
      skillId,
      targetSide: 'enemy',
      targetSlot: firstEnemySlot,
    });
    if (app.battleBusy || app.pvp.waitingPeer || bs.finished) break;
  }
}

function syncPvpTurnTimer(bs, phaseKey) {
  if (!bs || !bs.battleMeta?.isPvp || bs.finished || app.battleBusy || app.pvp.waitingPeer) {
    stopPvpTurnTimer();
    return;
  }
  if (app.pvpTimerKey === phaseKey && app.pvpTimerInterval) {
    updateBattleTurnMetaText();
    return;
  }
  if (app.pvpTimerInterval) {
    clearInterval(app.pvpTimerInterval);
    app.pvpTimerInterval = null;
  }
  app.pvpTimerKey = phaseKey;
  app.pvpTimerDeadline = Date.now() + PVP_TURN_LIMIT_SEC * 1000;
  updateBattleTurnMetaText();
  app.pvpTimerInterval = setInterval(() => {
    if (!app.battleState || app.battleState !== bs || bs.finished || app.battleBusy || app.pvp.waitingPeer) {
      stopPvpTurnTimer();
      return;
    }
    updateBattleTurnMetaText();
    if (Date.now() >= app.pvpTimerDeadline) {
      stopPvpTurnTimer();
      autoSubmitPvpTurnOnTimeout(bs);
    }
  }, 250);
}

function bindPvpForfeitConfirm(btn, defaultLabel) {
  if (!btn) return;
  const isArmed = () => (app.pvpForfeitConfirmUntil || 0) > Date.now();
  const applyVisual = () => {
    if (isArmed()) {
      btn.style.background = '#b91c1c';
      btn.style.borderColor = '#fde047';
      btn.style.color = '#fef08a';
      btn.textContent = '⚠️ กดอีกครั้งเพื่อยืนยันยอมแพ้';
    } else {
      btn.style.background = '#7f1d1d';
      btn.style.borderColor = '#f87171';
      btn.style.color = '';
      btn.textContent = defaultLabel;
    }
  };
  applyVisual();
  btn.onclick = () => {
    if (!isArmed()) {
      app.sound.playSfx('sfx_ui_select');
      app.pvpForfeitConfirmUntil = Date.now() + 5000;
      applyVisual();
      showToast('⚠️ กดปุ่มยอมแพ้อีกครั้งภายใน 5 วินาที เพื่อยืนยันการยอมแพ้ PvP');
      setTimeout(() => {
        if (!isArmed() && btn.isConnected) applyVisual();
      }, 5100);
      return;
    }
    forfeitLivePvp();
  };
}

async function resolveHostPvpTurn() {
  const bs = app.battleState;
  if (!bs || !bs.battleMeta?.isLivePvp || app.pvp.role !== 'host') return;
  if (!app.pvp.localActions || !app.pvp.peerActions) return;
  const hostActs = app.pvp.localActions;
  const guestActs = app.pvp.peerActions;
  app.pvp.localActions = null;
  app.pvp.peerActions = null;
  app.pvp.localReplace = null;
  app.pvp.peerReplace = null;
  app.pvp.waitingPeer = false;

  await playBattleStep(bs, () => {
    const enemyActs = flipActionsToEnemy(guestActs);
    const evts = app.core.battle.resolveTurn(bs, hostActs, enemyActs);
    const guestEvents = flipEventsForGuest(evts);
    const guestSync = serializeBattleSyncForGuest(bs);
    app.pvp.client.send({ type: 'pvp_turn_result', turn: bs.turn, events: guestEvents, sync: guestSync });
    return evts;
  });
}

async function resolveHostPvpReplacements() {
  const bs = app.battleState;
  if (!bs || !bs.battleMeta?.isLivePvp || app.pvp.role !== 'host') return;
  const needHost = !!app.core.battle.getSideReplacementOptions(bs, 'player');
  const needGuest = !!app.core.battle.getSideReplacementOptions(bs, 'enemy');
  if (!needHost && !needGuest) return;
  if ((needHost && app.pvp.localReplace == null) || (needGuest && app.pvp.peerReplace == null)) return;

  const hostIdx = app.pvp.localReplace;
  const guestIdx = app.pvp.peerReplace;
  app.pvp.localReplace = null;
  app.pvp.peerReplace = null;
  app.pvp.waitingPeer = false;

  await playBattleStep(bs, () => {
    const evts = [];
    if (needHost && hostIdx != null) {
      evts.push(...app.core.battle.replaceFaintedOnSide(bs, 'player', hostIdx));
    }
    if (needGuest && guestIdx != null) {
      evts.push(...app.core.battle.replaceFaintedOnSide(bs, 'enemy', guestIdx));
    }
    const guestEvents = flipEventsForGuest(evts);
    const guestSync = serializeBattleSyncForGuest(bs);
    app.pvp.client.send({ type: 'pvp_turn_result', turn: bs.turn, events: guestEvents, sync: guestSync });
    return evts;
  });
}

async function submitLivePvpReplacement(bs, teamIndex) {
  if (!bs || app.battleState !== bs || app.battleBusy) return;
  stopPvpTurnTimer();
  app.battleSubMenu = 'root';
  if (!bs.battleMeta?.isLivePvp) {
    await playBattleStep(bs, () => app.core.battle.replaceFaintedPlayer(bs, teamIndex));
    return;
  }
  if (app.pvp.role === 'guest') {
    app.pvp.waitingPeer = true;
    app.pvp.client.send({ type: 'pvp_replace', teamIndex });
    renderBattleCommands();
    return;
  }
  // Host side
  app.pvp.localReplace = teamIndex;
  const needGuest = !!app.core.battle.getSideReplacementOptions(bs, 'enemy');
  if (needGuest && app.pvp.peerReplace == null) {
    app.pvp.waitingPeer = true;
    renderBattleCommands();
    return;
  }
  await resolveHostPvpReplacements();
}

async function handleLivePvpMessage(msg) {
  const bs = app.battleState;
  if (!msg || !bs || !bs.battleMeta?.isLivePvp) return;

  if (msg.type === 'pvp_forfeit') {
    showToast('🏆 คู่ต่อสู้ยอมแพ้ — คุณชนะศึก PvP!');
    bs.finished = true;
    bs.winner = 'player';
    app.pvp.waitingPeer = false;
    app.battleBusy = false;
    await finishBattle(bs);
    return;
  }

  if (msg.type === 'pvp_replace' && app.pvp.role === 'host') {
    app.pvp.peerReplace = Number(msg.teamIndex);
    await resolveHostPvpReplacements();
    return;
  }

  if (msg.type === 'pvp_actions' && app.pvp.role === 'host') {
    app.pvp.peerActions = msg.actions || [];
    if (app.pvp.localActions) {
      await resolveHostPvpTurn();
    }
    return;
  }

  if (msg.type === 'pvp_turn_result' && app.pvp.role === 'guest') {
    app.pvp.localActions = null;
    app.pvp.localReplace = null;
    app.pvp.peerReplace = null;
    app.pvp.waitingPeer = false;
    await playBattleStep(bs, () => {
      applyBattleSyncToGuest(bs, msg.sync);
      return msg.events || [];
    });
  }
}

function startPvpBattle({ format = '1v1', levelRule = 'flat50', opponentName = 'เพื่อนนักพันธสัญญา', opponentParty = [], isLivePvp = false, role = null }) {
  if (!app.save || !app.save.party.length) {
    showToast('จัดอสูรอย่างน้อย 1 ตัวในทีมหลักก่อนลงลาน PvP');
    return;
  }
  const { progression, registry } = app.core;
  const myCheck = validatePvpParty(app.save.party, registry);
  if (!myCheck.ok) {
    showToast(myCheck.message);
    return;
  }
  const oppCheck = validatePvpParty(opponentParty, registry);
  if (!oppCheck.ok) {
    showToast(`ทีมคู่ต่อสู้ผิดกฎ PvP: ${oppCheck.message}`);
    if (isLivePvp) cleanupLivePvpSession();
    return;
  }
  const pvpPlayerParty = clonePartyForPvp(app.save.party, progression, registry, levelRule);
  const effectiveFormat = (format === '2v2' && pvpPlayerParty.length >= 2 && opponentParty.length >= 2) ? '2v2' : '1v1';
  const ctx = app.core.world.getCurrentBattleContext(app.save);
  const title = isLivePvp
    ? `🌐 PvP สด · ${opponentName} (${effectiveFormat} · ${levelRule === 'flat50' ? 'Lv.50' : 'Free'})`
    : `⚔️ ดวลทีมเพื่อน · ${opponentName} (${effectiveFormat} · ${levelRule === 'flat50' ? 'Lv.50' : 'Free'})`;

  closePvpModal(false);
  app.pvp.active = Boolean(isLivePvp);
  app.pvp.role = role;
  app.pvp.waitingPeer = false;
  app.pvp.localActions = null;
  app.pvp.peerActions = null;
  app.pvp.localReplace = null;
  app.pvp.peerReplace = null;

  app.battleState = app.core.battle.createBattle({
    format: effectiveFormat,
    isWild: false,
    playerParty: pvpPlayerParty,
    enemyParty: opponentParty,
    zoneId: ctx.zone_id,
    arena: ctx.arena,
    timeOfDay: ctx.time_of_day,
    weather: null,
    battleMeta: {
      practice: true,
      isPvp: true,
      isLivePvp: Boolean(isLivePvp),
      pvpRole: role,
      pvpRule: levelRule,
      pvpOpponentName: opponentName,
      npcDef: { battle_type: 'pvp', name_th: title },
    },
  });
  app.sound.playBgm('bgm_battle_pvp');
  enterBattleScreen(title);
}

function openPvpModal() {
  if (!app.save || app.screen !== 'overworld') return;
  if (!app.save.party.length) {
    showToast('จัดอสูรอย่างน้อย 1 ตัวในทีมหลักก่อนเปิดลาน PvP');
    return;
  }
  app.pvpModalOpen = true;
  clearInputState();
  $('pvpModal').classList.add('open');
  renderPvpModal();
}

function closePvpModal(cancelRoom = true) {
  app.pvpModalOpen = false;
  $('pvpModal')?.classList.remove('open');
  if (cancelRoom && !app.pvp.active) {
    app.pvp.client.close();
    app.pvpRoomStatus = '';
  }
  if (cancelRoom) {
    app.trade.client.close();
    app.trade.connected = false;
    app.trade.myBoxIdx = null;
    app.trade.myOffer = null;
    app.trade.peerOffer = null;
    app.trade.myConfirmed = false;
    app.trade.peerConfirmed = false;
    app.trade.status = '';
  }
}

function resetTradeRoundState(tr) {
  tr.myBoxIdx = null;
  tr.myOffer = null;
  tr.peerOffer = null;
  tr.myConfirmed = false;
  tr.peerConfirmed = false;
  tr.committing = false;
  tr.localCommitted = false;
  tr.peerCommitted = false;
  tr.pendingReceived = null;
  tr.pendingTradeId = null;
  tr.peerTradeId = null;
  tr.escrowMon = null;
}

function finalizeTwoPhaseP2pTrade() {
  const tr = app.trade;
  if (!tr.localCommitted || !tr.peerCommitted || !tr.pendingReceived) return;
  if (!tr.pendingTradeId || tr.pendingTradeId !== tr.peerTradeId) return;

  const received = tr.pendingReceived;
  if (!Array.isArray(app.save.storage_box)) app.save.storage_box = [];
  app.save.storage_box.push(received);
  if (app.save.bestiary) {
    if (!app.save.bestiary.seen_species.includes(received.species_id)) app.save.bestiary.seen_species.push(received.species_id);
    if (!app.save.bestiary.caught_species.includes(received.species_id)) app.save.bestiary.caught_species.push(received.species_id);
  }
  persistSaveChange(app.save);

  const stg = app.core.registry.getStageInfo(received.species_id, received.stage);
  const rName = received.nickname || stg?.name || `#${received.species_id}`;
  app.sound.playSfx('sfx_level_up');
  showToast(`🤝 แลกเปลี่ยนสำเร็จ! ได้รับ ${received.is_shiny ? '✨ ' : ''}${rName} (Lv.${received.level}) เข้า PC Box แล้ว!`);
  resetTradeRoundState(tr);
  tr.status = `แลกเปลี่ยนสำเร็จ! ได้รับ ${rName} เข้าสมุดพันธสัญญาแล้ว (เลือกตัวใหม่เพื่อแลกต่อได้)`;
  refreshOverworldHud();
  if (app.pvpModalOpen) renderPvpModal();
}

function beginTwoPhaseP2pTrade() {
  const tr = app.trade;
  if (!tr.connected || !tr.myOffer || !tr.peerOffer || tr.myBoxIdx === null || tr.localCommitted) return;

  const box = app.save.storage_box || [];
  const localMon = box[tr.myBoxIdx];
  if (!localMon || ensureOriginUid(localMon) !== String(tr.myOffer.origin_uid || '')) {
    const reason = 'ไม่พบอสูรที่เลือกไว้ใน PC Box (ข้อมูลไม่ตรงกัน)';
    tr.client.send({ type: 'trade_abort', reason });
    tr.myConfirmed = false; tr.peerConfirmed = false;
    showToast('⚠️ ' + reason);
    if (app.pvpModalOpen) renderPvpModal();
    return;
  }

  const offerCheck = validateTradeOffer(localMon);
  if (!offerCheck.ok) {
    tr.client.send({ type: 'trade_abort', reason: offerCheck.message });
    tr.myConfirmed = false; tr.peerConfirmed = false;
    showToast(offerCheck.message);
    if (app.pvpModalOpen) renderPvpModal();
    return;
  }

  const incomingCheck = validateIncomingTrade(tr.peerOffer, app.save, tr.myOffer);
  if (!incomingCheck.ok) {
    tr.client.send({ type: 'trade_abort', reason: incomingCheck.message });
    tr.myConfirmed = false; tr.peerConfirmed = false;
    showToast(incomingCheck.message);
    if (app.pvpModalOpen) renderPvpModal();
    return;
  }

  const received = unpackTradedMonster(tr.peerOffer, app.core.progression, app.core.registry);
  if (!received) {
    const reason = 'ข้อมูลอสูรจากเพื่อนไม่ถูกต้อง';
    tr.client.send({ type: 'trade_abort', reason });
    tr.myConfirmed = false; tr.peerConfirmed = false;
    showToast('⚠️ ' + reason);
    if (app.pvpModalOpen) renderPvpModal();
    return;
  }

  // Phase 1 Commit: remove local monster, record its DNA in device trade ledger, and persist save BEFORE acknowledging peer
  const tradeId = [String(tr.myOffer.origin_uid), String(tr.peerOffer.origin_uid)].sort().join('|');
  const [escrowMon] = box.splice(tr.myBoxIdx, 1);
  recordSentOriginUid(tr.myOffer.origin_uid);
  persistSaveChange(app.save);

  tr.committing = true;
  tr.localCommitted = true;
  tr.escrowMon = escrowMon || null;
  tr.pendingReceived = received;
  tr.pendingTradeId = tradeId;
  tr.status = '🔒 ล็อกและบันทึกฝั่งคุณแล้ว — กำลังรอฝั่งเพื่อนยืนยันการบันทึก...';
  tr.client.send({ type: 'trade_committed', tradeId });

  if (tr.peerCommitted && tr.peerTradeId === tradeId) {
    finalizeTwoPhaseP2pTrade();
  } else if (app.pvpModalOpen) {
    renderPvpModal();
  }
}

function renderPvpModal() {
  const body = $('pvpBody');
  if (!body || !app.save) return;
  const trainerName = app.save.player?.name || 'Soul-Binder';
  const pvpCheck = validatePvpParty(app.save.party, app.core.registry);
  const myCode = encodeTeamCode(app.save.party, trainerName);
  const legBannerHtml = pvpCheck.ok
    ? `<div style="margin-bottom:8px;padding:6px 10px;border-radius:8px;background:#1e1b4b;border:1px solid #6366f1;color:#c7d2fe;font-size:11.5px;">👑 <b>กฎเหล็ก PvP:</b> ใส่ Legendary ได้สูงสุด <b>1 ตัวต่อทีม</b> เท่านั้น (ทีมของคุณตอนนี้: <b style="color:#4ade80;">${pvpCheck.legendaries}/1 ผ่านเกณฑ์</b>)</div>`
    : `<div style="margin-bottom:8px;padding:7px 10px;border-radius:8px;background:#7f1d1d;border:1.5px solid #f87171;color:#fef2f2;font-size:12px;font-weight:800;">${escapeHtml(pvpCheck.message)}</div>`;
  const tabStyle = (active) => active
    ? 'background:#6d28d9;border:1px solid #c084fc;color:#fff;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer;'
    : 'background:#1e293b;border:1px solid #334155;color:#cbd5e1;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;';
  const selStyle = 'background:#0f172a;color:#f8fafc;border:1px solid #475569;border-radius:7px;padding:6px 8px;font-size:12px;';

  const rulesHtml = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#0f172a;border:1px solid #334155;border-radius:9px;padding:8px 10px;margin-bottom:10px;">
      <span style="font-size:12px;color:#fde047;font-weight:800;">⚙️ กติกา:</span>
      <select id="pvpSelFormat" style="${selStyle}">
        <option value="1v1" ${app.pvpFormat === '1v1' ? 'selected' : ''}>⚔️ 1v1 Single</option>
        <option value="2v2" ${app.pvpFormat === '2v2' ? 'selected' : ''}>⚔️⚔️ 2v2 Doubles</option>
      </select>
      <select id="pvpSelRule" style="${selStyle}">
        <option value="flat50" ${app.pvpLevelRule === 'flat50' ? 'selected' : ''}>⚖️ Lv.50 ยุติธรรม (แนะนำ)</option>
        <option value="free" ${app.pvpLevelRule === 'free' ? 'selected' : ''}>🔥 ไม่จำกัดเลเวล (ใช้ Lv จริง)</option>
      </select>
      <span style="font-size:11px;color:#94a3b8;margin-left:auto;">ทีมของคุณ: ${app.save.party.length} ตัว (ไม่เสีย HP จริง)</span>
    </div>`;

  const liveHtml = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
      <div style="background:#0f172a;border:1px solid #4c1d95;border-radius:10px;padding:12px;">
        <div style="font-size:13px;font-weight:900;color:#e9d5ff;margin-bottom:6px;">🏠 สร้างห้อง PvP (เป็นหัวห้อง)</div>
        <div style="font-size:11.5px;color:#94a3b8;margin-bottom:8px;">สร้างรหัสห้อง 6 ตัว ส่งให้เพื่อนในแชท/LINE เพื่อสู้สดพร้อมกันแบบ Real-time</div>
        ${app.pvp.client.roomCode && app.pvp.client.role === 'host'
          ? `<div style="background:#1e1b4b;border:2px dashed #c084fc;border-radius:10px;padding:10px;text-align:center;margin-bottom:8px;">
               <div style="font-size:11px;color:#c4b5fd;">รหัสห้องของคุณ</div>
               <div style="font-size:24px;font-weight:900;letter-spacing:4px;color:#fde047;">${escapeHtml(app.pvp.client.roomCode)}</div>
             </div>
             <div style="display:flex;gap:6px;">
               <button id="btnCopyRoomCode" class="hud-btn" style="flex:1;background:#1d4ed8;border-color:#60a5fa;">📋 คัดลอกรหัสห้อง</button>
               <button id="btnCancelRoom" class="hud-btn" style="background:#7f1d1d;border-color:#f87171;">✕ ยกเลิก</button>
             </div>`
          : `<button id="btnHostPvp" class="hud-btn" style="width:100%;background:#6d28d9;border-color:#c084fc;padding:9px;font-size:13px;">🏠 สร้างห้อง PvP ออนไลน์</button>`
        }
      </div>

      <div style="background:#0f172a;border:1px solid #1e3a8a;border-radius:10px;padding:12px;">
        <div style="font-size:13px;font-weight:900;color:#bae6fd;margin-bottom:6px;">🔗 เข้าร่วมห้องเพื่อน</div>
        <div style="font-size:11.5px;color:#94a3b8;margin-bottom:8px;">กรอกรหัสห้อง 6 ตัวที่เพื่อนส่งมา แล้วกดเข้าร่วมเพื่อเริ่มสู้สดทันที</div>
        <div style="display:flex;gap:6px;">
          <input id="pvpJoinCode" maxlength="8" placeholder="เช่น 4K9M2P" style="flex:1;background:#020617;color:#fde047;border:1px solid #475569;border-radius:7px;padding:7px 10px;font-size:14px;font-weight:900;letter-spacing:2px;text-transform:uppercase;" />
          <button id="btnJoinPvp" class="hud-btn" style="background:#0369a1;border-color:#38bdf8;padding:7px 14px;">▶ เข้าห้อง</button>
        </div>
      </div>
    </div>
    ${app.pvpRoomStatus ? `<div style="margin-top:10px;padding:8px 10px;border-radius:8px;background:#1e293b;border:1px solid #475569;color:#fde047;font-size:12px;">📡 ${escapeHtml(app.pvpRoomStatus)}</div>` : ''}
    <div style="margin-top:8px;font-size:11px;color:#64748b;">💡 ใช้ระบบ P2P ผ่านอินเทอร์เน็ตโดยตรง ไม่ต้องตั้งเซิร์ฟเวอร์ · หากไม่มีเน็ตสามารถสลับไปแท็บ "ดวลรหัสทีม" ได้ 100%</div>`;

  const codeHtml = `
    <div style="display:grid;gap:10px;">
      <div style="background:#0f172a;border:1px solid #334155;border-radius:10px;padding:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span style="font-size:12.5px;font-weight:800;color:#86efac;">📤 รหัสทีมของคุณ (ส่งให้เพื่อนท้าสู้ได้แม้ออฟไลน์)</span>
          <button id="btnCopyMyTeamCode" class="hud-btn" style="background:#14532d;border-color:#4ade80;padding:4px 10px;font-size:11.5px;">📋 คัดลอกโค้ดทีม</button>
        </div>
        <textarea id="pvpMyTeamCode" readonly rows="2" style="width:100%;background:#020617;color:#cbd5e1;border:1px solid #334155;border-radius:6px;padding:6px;font-family:monospace;font-size:11px;resize:none;">${escapeHtml(myCode)}</textarea>
      </div>

      <div style="background:#0f172a;border:1px solid #334155;border-radius:10px;padding:10px;">
        <div style="font-size:12.5px;font-weight:800;color:#fde047;margin-bottom:6px;">📥 วางรหัสทีมของเพื่อน (SLB1-...) เพื่อท้าดวลทันที</div>
        <textarea id="pvpFriendTeamCode" rows="3" placeholder="วางโค้ด SLB1-... ที่เพื่อนส่งมาที่นี่" style="width:100%;background:#020617;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:6px;font-family:monospace;font-size:11.5px;resize:vertical;"></textarea>
        <div style="margin-top:8px;display:flex;justify-content:flex-end;">
          <button id="btnFightTeamCode" class="hud-btn" style="background:#991b1b;border-color:#f87171;padding:7px 16px;font-size:13px;">⚔️ ท้าดวลทีมเพื่อนทันที!</button>
        </div>
      </div>
    </div>`;

  const renderTradeCard = (offer, label) => {
    if (!offer) {
      return `<div style="background:#020617;border:1px dashed #334155;border-radius:8px;padding:12px;text-align:center;color:#64748b;font-size:11.5px;">${label}: ยังไม่ได้เลือกอสูร</div>`;
    }
    const sp = app.core.registry.monstersById.get(String(offer.species_id));
    const st = app.core.registry.getStageInfo(String(offer.species_id), offer.stage || 1);
    const rt = offer.rare_trait_id && offer.rare_trait_id !== 'none' ? getRareTrait(offer.rare_trait_id) : null;
    const ivs = offer.ivs || {};
    const ivTot = (ivs.hp || 0) + (ivs.atk || 0) + (ivs.def || 0) + (ivs.spa || 0) + (ivs.spd || 0) + (ivs.spe || 0);
    return `
      <div style="background:#0f172a;border:1px solid #6366f1;border-radius:8px;padding:8px;display:flex;gap:8px;align-items:center;">
        <img src="assets/sprites/monsters/${offer.species_id}_s${offer.stage || 1}_front.png" width="52" height="52" style="object-fit:contain;image-rendering:pixelated;" />
        <div style="font-size:11px;min-width:0;flex:1;">
          <div style="color:#94a3b8;font-size:10px;">${label}</div>
          <div style="font-weight:900;color:#fde047;">${offer.is_shiny ? '✨ ' : ''}${escapeHtml(offer.nickname || st?.name || offer.species_id)} ${offer.awaken_stars ? renderStarString(offer.awaken_stars) : ''}</div>
          <div style="color:#cbd5e1;">Lv.${offer.level} · IV ${ivTot}/186 · ${sp ? sp.rarity : ''}</div>
          ${rt ? `<div style="color:#f0abfc;font-size:10px;">🌟 ${rt.icon} ${escapeHtml(rt.name_th)}</div>` : ''}
        </div>
      </div>`;
  };

  const tr = app.trade;
  const boxList = app.save.storage_box || [];
  const tradeHtml = !tr.connected ? `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;">
      <div style="background:#0f172a;border:1px solid #0f766e;border-radius:10px;padding:12px;">
        <div style="font-size:13px;font-weight:900;color:#5eead4;margin-bottom:6px;">🏠 สร้างห้องแลกมอนสเตอร์</div>
        <div style="font-size:11.5px;color:#94a3b8;margin-bottom:8px;">สร้างรหัสห้อง 6 ตัว ส่งให้เพื่อนเข้ามาร่วมห้องเพื่อแลกอสูรจาก PC Box</div>
        ${tr.client.roomCode && tr.client.role === 'host'
          ? `<div style="background:#134e4a;border:2px dashed #5eead4;border-radius:10px;padding:10px;text-align:center;margin-bottom:8px;">
               <div style="font-size:11px;color:#99f6e4;">รหัสห้องแลกของคุณ</div>
               <div style="font-size:24px;font-weight:900;letter-spacing:4px;color:#fde047;">${escapeHtml(tr.client.roomCode)}</div>
             </div>
             <div style="display:flex;gap:6px;">
               <button id="btnCopyTradeCode" class="hud-btn" style="flex:1;background:#0d9488;border-color:#5eead4;">📋 คัดลอกรหัส</button>
               <button id="btnCancelTrade" class="hud-btn" style="background:#7f1d1d;border-color:#f87171;">✕ ยกเลิก</button>
             </div>`
          : `<button id="btnHostTrade" class="hud-btn" style="width:100%;background:#0f766e;border-color:#5eead4;padding:9px;font-size:13px;">🤝 สร้างห้องแลกเปลี่ยน</button>`}
      </div>
      <div style="background:#0f172a;border:1px solid #1e3a8a;border-radius:10px;padding:12px;">
        <div style="font-size:13px;font-weight:900;color:#bae6fd;margin-bottom:6px;">🔗 เข้าร่วมห้องแลกของเพื่อน</div>
        <div style="font-size:11.5px;color:#94a3b8;margin-bottom:8px;">กรอกรหัสห้องแลก 6 ตัวที่เพื่อนส่งมา (ต้องเก็บอสูรที่จะแลกลง PC Box ก่อน)</div>
        <div style="display:flex;gap:6px;">
          <input id="tradeJoinCode" maxlength="8" placeholder="เช่น 7K2P9M" style="flex:1;background:#020617;color:#fde047;border:1px solid #475569;border-radius:7px;padding:7px 10px;font-size:14px;font-weight:900;letter-spacing:2px;text-transform:uppercase;" />
          <button id="btnJoinTrade" class="hud-btn" style="background:#0369a1;border-color:#38bdf8;padding:7px 14px;">▶ เข้าห้อง</button>
        </div>
      </div>
    </div>
    ${tr.status ? `<div style="margin-top:10px;padding:8px 10px;border-radius:8px;background:#1e293b;border:1px solid #475569;color:#fde047;font-size:12px;">📡 ${escapeHtml(tr.status)}</div>` : ''}` : `
    <div style="background:#0f172a;border:1px solid #14b8a6;border-radius:10px;padding:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:12.5px;font-weight:900;color:#5eead4;">🤝 เชื่อมต่อกับ ${escapeHtml(tr.peerName || 'เพื่อน')} แล้ว!</span>
        <button id="btnLeaveTrade" class="hud-btn" style="background:#7f1d1d;border-color:#f87171;padding:3px 9px;font-size:11px;">✕ ออกจากห้อง</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        ${renderTradeCard(tr.myOffer, '📤 ข้อเสนอของคุณ')}
        ${renderTradeCard(tr.peerOffer, `📥 ข้อเสนอของ ${escapeHtml(tr.peerName || 'เพื่อน')}`)}
      </div>
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap;">
        <select id="selTradeMon" style="${selStyle}flex:1;" ${tr.committing ? 'disabled' : ''}>
          <option value="">-- เลือกอสูรจาก PC Box (${boxList.length} ตัว) เพื่อเสนอแลก --</option>
          ${boxList.map((m, idx) => {
            const st = app.core.registry.getStageInfo(m.species_id, m.stage);
            const nm = m.nickname || st?.name || m.species_id;
            const check = validateTradeOffer(m);
            const lockTag = !check.ok ? (m.is_traded ? ' [🤝 แลกแล้ว]' : ' [🚫 ห้ามแลกซ้ำ]') : '';
            return `<option value="${idx}" ${tr.myBoxIdx === idx ? 'selected' : ''} ${!check.ok ? 'disabled' : ''}>#${m.species_id} ${m.is_shiny ? '✨' : ''}${escapeHtml(nm)} (Lv.${m.level}${getAwakenStars(m) ? ` ★${getAwakenStars(m)}` : ''}${getRareTrait(m) ? ' 🌟' : ''})${lockTag}</option>`;
          }).join('')}
        </select>
        <button id="btnConfirmTrade" class="hud-btn" ${(!tr.myOffer || !tr.peerOffer || tr.myConfirmed || tr.committing) ? 'disabled' : ''} style="background:${tr.myConfirmed ? '#14532d' : '#16a34a'};border-color:#4ade80;padding:6px 14px;">
          ${tr.committing ? '🔒 กำลังบันทึกการแลก...' : (tr.myConfirmed ? '✅ ยืนยันแล้ว (รอเพื่อน...)' : '✅ ยืนยันแลกเปลี่ยน')}
        </button>
      </div>
      <div style="font-size:11px;color:#94a3b8;">สถานะยืนยัน: คุณ ${tr.myConfirmed ? '✅' : '⏳'} · เพื่อน ${tr.peerConfirmed ? '✅' : '⏳'} (หากเปลี่ยนตัวเสนอ ระบบจะรีเซ็ตการยืนยันทั้ง 2 ฝ่ายเพื่อความปลอดภัย)</div>
      ${tr.status ? `<div style="margin-top:6px;font-size:11.5px;color:#fde047;">📡 ${escapeHtml(tr.status)}</div>` : ''}
    </div>`;

  body.innerHTML = `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
      <button id="pvpTabLive" style="${tabStyle(app.pvpTab === 'live')}">🌐 PvP สด (P2P)</button>
      <button id="pvpTabCode" style="${tabStyle(app.pvpTab === 'code')}">📋 ดวลรหัสทีม</button>
      <button id="pvpTabTrade" style="${tabStyle(app.pvpTab === 'trade')}">🤝 แลกมอนสเตอร์กับเพื่อน</button>
    </div>
    ${app.pvpTab !== 'trade' ? `${legBannerHtml}${rulesHtml}` : ''}
    ${app.pvpTab === 'live' ? liveHtml : (app.pvpTab === 'code' ? codeHtml : tradeHtml)}`;

  $('pvpTabLive').onclick = () => { app.pvpTab = 'live'; renderPvpModal(); };
  $('pvpTabCode').onclick = () => { app.pvpTab = 'code'; renderPvpModal(); };
  $('pvpTabTrade').onclick = () => { app.pvpTab = 'trade'; renderPvpModal(); };
  if ($('pvpSelFormat')) $('pvpSelFormat').onchange = (e) => { app.pvpFormat = e.target.value; };
  if ($('pvpSelRule')) $('pvpSelRule').onchange = (e) => { app.pvpLevelRule = e.target.value; };

  const makeLiveCallbacks = () => ({
    onStatus: (txt) => {
      app.pvpRoomStatus = txt;
      if (app.pvpModalOpen) renderPvpModal();
    },
    onError: (txt) => {
      app.pvpRoomStatus = '⚠️ ' + txt;
      showToast('⚠️ ' + txt);
      if (app.pvpModalOpen) renderPvpModal();
    },
    onDisconnect: () => {
      const bs = app.battleState;
      if (bs && bs.battleMeta?.isLivePvp && !bs.finished) {
        showToast('🏆 คู่ต่อสู้หลุดการเชื่อมต่อ — คุณชนะศึก PvP!');
        bs.finished = true;
        bs.winner = 'player';
        app.pvp.waitingPeer = false;
        app.battleBusy = false;
        finishBattle(bs);
      } else {
        app.pvpRoomStatus = 'การเชื่อมต่อถูกปิดแล้ว';
        if (app.pvpModalOpen) renderPvpModal();
      }
    },
    onMessage: (msg) => handleLivePvpMessage(msg),
    onMatchReady: ({ role, format, levelRule, opponentName, opponentSlots }) => {
      const oppParty = deserializePartyForPvp(opponentSlots, app.core.progression, app.core.registry, levelRule);
      if (!oppParty.length) {
        showToast('⚠️ ข้อมูลทีมของคู่ต่อสู้ไม่ถูกต้อง');
        cleanupLivePvpSession();
        return;
      }
      startPvpBattle({ format, levelRule, opponentName, opponentParty: oppParty, isLivePvp: true, role });
    },
  });

  if (app.pvpTab === 'live') {
    const btnHost = $('btnHostPvp');
    if (btnHost) {
      btnHost.onclick = async () => {
        if (!pvpCheck.ok) { showToast(pvpCheck.message); return; }
        app.pvpRoomStatus = 'กำลังสร้างห้อง PvP...';
        renderPvpModal();
        try {
          await app.pvp.client.hostRoom({
            trainerName,
            partySlots: serializePartyForPvp(app.save.party),
            format: app.pvpFormat,
            levelRule: app.pvpLevelRule,
            callbacks: makeLiveCallbacks(),
          });
          renderPvpModal();
        } catch (err) {
          app.pvpRoomStatus = '⚠️ ' + err.message;
          showToast('⚠️ ' + err.message);
          renderPvpModal();
        }
      };
    }
    const btnCopyRoom = $('btnCopyRoomCode');
    if (btnCopyRoom) {
      btnCopyRoom.onclick = async () => {
        try {
          await navigator.clipboard.writeText(app.pvp.client.roomCode || '');
          showToast(`📋 คัดลอกรหัสห้อง ${app.pvp.client.roomCode} แล้ว!`);
        } catch {
          showToast(`รหัสห้องของคุณคือ: ${app.pvp.client.roomCode}`);
        }
      };
    }
    const btnCancelRoom = $('btnCancelRoom');
    if (btnCancelRoom) {
      btnCancelRoom.onclick = () => {
        app.pvp.client.close();
        app.pvpRoomStatus = 'ยกเลิกห้องแล้ว';
        renderPvpModal();
      };
    }
    const btnJoin = $('btnJoinPvp');
    if (btnJoin) {
      btnJoin.onclick = async () => {
        if (!pvpCheck.ok) { showToast(pvpCheck.message); return; }
        const code = ($('pvpJoinCode')?.value || '').trim();
        app.pvpRoomStatus = `กำลังเชื่อมต่อห้อง ${code.toUpperCase()}...`;
        renderPvpModal();
        try {
          await app.pvp.client.joinRoom({
            roomCode: code,
            trainerName,
            partySlots: serializePartyForPvp(app.save.party),
            callbacks: makeLiveCallbacks(),
          });
        } catch (err) {
          app.pvpRoomStatus = '⚠️ ' + err.message;
          showToast('⚠️ ' + err.message);
          renderPvpModal();
        }
      };
    }
  } else if (app.pvpTab === 'code') {
    const btnCopyTeam = $('btnCopyMyTeamCode');
    if (btnCopyTeam) {
      btnCopyTeam.onclick = async () => {
        if (!pvpCheck.ok) { showToast(pvpCheck.message); return; }
        const ta = $('pvpMyTeamCode');
        try {
          await navigator.clipboard.writeText(myCode);
          showToast('📋 คัดลอกรหัสทีมของคุณแล้ว! ส่งให้เพื่อนวางท้าสู้ได้เลย');
        } catch {
          ta?.select();
          document.execCommand?.('copy');
          showToast('📋 คัดลอกรหัสทีมแล้ว!');
        }
      };
    }
    const btnFight = $('btnFightTeamCode');
    if (btnFight) {
      btnFight.onclick = () => {
        const raw = $('pvpFriendTeamCode')?.value || '';
        try {
          const decoded = decodeTeamCode(raw, app.core.progression, app.core.registry, app.pvpLevelRule);
          startPvpBattle({
            format: app.pvpFormat,
            levelRule: app.pvpLevelRule,
            opponentName: decoded.trainerName,
            opponentParty: decoded.party,
            isLivePvp: false,
            role: null,
          });
        } catch (err) {
          showToast('⚠️ ' + err.message);
        }
      };
    }
  } else if (app.pvpTab === 'trade') {
    const makeTradeCallbacks = () => ({
      onStatus: (txt) => { tr.status = txt; if (app.pvpModalOpen) renderPvpModal(); },
      onError: (txt) => { tr.status = '⚠️ ' + txt; showToast('⚠️ ' + txt); if (app.pvpModalOpen) renderPvpModal(); },
      onConnected: (name) => {
        tr.connected = true;
        tr.peerName = name;
        tr.status = 'เชื่อมต่อห้องแลกเปลี่ยนสำเร็จ! เลือกอสูรจาก PC Box เพื่อเสนอแลก';
        if (app.pvpModalOpen) renderPvpModal();
      },
      onDisconnect: () => {
        tr.connected = false;
        resetTradeRoundState(tr);
        tr.status = 'เพื่อนออกจากห้องแลกเปลี่ยนแล้ว';
        if (app.pvpModalOpen) renderPvpModal();
      },
      onMessage: (msg) => {
        if (!msg) return;
        if (msg.type === 'trade_hello') {
          tr.peerName = msg.trainerName || 'เพื่อนนักพันธสัญญา';
          if (app.pvpModalOpen) renderPvpModal();
        } else if (msg.type === 'trade_offer') {
          if (tr.committing || tr.localCommitted) return;
          tr.peerOffer = msg.offer || null;
          tr.myConfirmed = false;
          tr.peerConfirmed = false;
          if (app.pvpModalOpen) renderPvpModal();
        } else if (msg.type === 'trade_confirm') {
          if (tr.committing || tr.localCommitted) return;
          tr.peerConfirmed = true;
          if (tr.myConfirmed && tr.peerConfirmed) {
            beginTwoPhaseP2pTrade();
          } else if (app.pvpModalOpen) {
            renderPvpModal();
          }
        } else if (msg.type === 'trade_committed') {
          tr.peerCommitted = true;
          tr.peerTradeId = msg.tradeId || null;
          if (tr.localCommitted && tr.pendingTradeId === tr.peerTradeId) {
            finalizeTwoPhaseP2pTrade();
          } else if (tr.myConfirmed && tr.peerConfirmed && !tr.localCommitted) {
            beginTwoPhaseP2pTrade();
          }
        } else if (msg.type === 'trade_abort') {
          if (tr.localCommitted && !tr.peerCommitted && tr.escrowMon) {
            if (!Array.isArray(app.save.storage_box)) app.save.storage_box = [];
            app.save.storage_box.push(tr.escrowMon);
            unrecordSentOriginUid(tr.escrowMon.origin_uid || tr.escrowMon.uid);
            persistSaveChange(app.save);
          }
          resetTradeRoundState(tr);
          const reason = msg.reason || 'การแลกเปลี่ยนไม่ผ่านการตรวจสอบความปลอดภัย';
          tr.status = '⚠️ ' + reason;
          showToast('⚠️ ' + reason);
          if (app.pvpModalOpen) renderPvpModal();
        }
      },
    });
    if ($('btnHostTrade')) {
      $('btnHostTrade').onclick = async () => {
        tr.status = 'กำลังสร้างห้องแลกเปลี่ยน...';
        renderPvpModal();
        try {
          await tr.client.hostRoom({ trainerName, callbacks: makeTradeCallbacks() });
          renderPvpModal();
        } catch (err) {
          tr.status = '⚠️ ' + err.message; showToast('⚠️ ' + err.message); renderPvpModal();
        }
      };
    }
    if ($('btnCopyTradeCode')) {
      $('btnCopyTradeCode').onclick = async () => {
        try { await navigator.clipboard.writeText(tr.client.roomCode || ''); showToast(`📋 คัดลอกรหัสห้องแลก ${tr.client.roomCode} แล้ว!`); }
        catch { showToast(`รหัสห้องแลก: ${tr.client.roomCode}`); }
      };
    }
    if ($('btnCancelTrade')) {
      $('btnCancelTrade').onclick = () => { tr.client.close(); tr.status = 'ยกเลิกห้องแลกแล้ว'; renderPvpModal(); };
    }
    if ($('btnJoinTrade')) {
      $('btnJoinTrade').onclick = async () => {
        const code = ($('tradeJoinCode')?.value || '').trim();
        tr.status = `กำลังเชื่อมต่อห้องแลก ${code.toUpperCase()}...`;
        renderPvpModal();
        try {
          await tr.client.joinRoom({ roomCode: code, trainerName, callbacks: makeTradeCallbacks() });
        } catch (err) {
          tr.status = '⚠️ ' + err.message; showToast('⚠️ ' + err.message); renderPvpModal();
        }
      };
    }
    if ($('btnLeaveTrade')) {
      $('btnLeaveTrade').onclick = () => {
        tr.client.close(); tr.connected = false; resetTradeRoundState(tr); tr.status = 'ออกจากห้องแลกแล้ว'; renderPvpModal();
      };
    }
    if ($('selTradeMon')) {
      $('selTradeMon').onchange = (e) => {
        if (tr.committing || tr.localCommitted) return;
        const val = e.target.value;
        tr.myConfirmed = false;
        tr.peerConfirmed = false;
        if (val === '') {
          tr.myBoxIdx = null;
          tr.myOffer = null;
        } else {
          const pickedIdx = Number(val);
          const check = validateTradeOffer(boxList[pickedIdx]);
          if (!check.ok) {
            showToast(check.message);
            renderPvpModal();
            return;
          }
          tr.myBoxIdx = pickedIdx;
          tr.myOffer = packMonsterForTrade(boxList[pickedIdx]);
        }
        tr.client.send({ type: 'trade_offer', offer: tr.myOffer });
        renderPvpModal();
      };
    }
    if ($('btnConfirmTrade')) {
      $('btnConfirmTrade').onclick = () => {
        if (!tr.myOffer || !tr.peerOffer || tr.myConfirmed || tr.committing) return;
        const incomingCheck = validateIncomingTrade(tr.peerOffer, app.save, tr.myOffer);
        if (!incomingCheck.ok) {
          showToast(incomingCheck.message);
          tr.status = incomingCheck.message;
          renderPvpModal();
          return;
        }
        tr.myConfirmed = true;
        tr.client.send({ type: 'trade_confirm' });
        if (tr.myConfirmed && tr.peerConfirmed) beginTwoPhaseP2pTrade();
        else renderPvpModal();
      };
    }
  }
}

function startTrainerBattle(battleId, isRematch = false) {
  const built = app.core.battle.buildNpcTeam(battleId);
  const crest = (app.core.registry.raw.quests.soul_crests || []).find((c) => c.battle_id === battleId || c.rematch_battle_id === battleId);
  const canDouble = app.save.party.filter((m) => m.current_hp > 0).length >= 2;
  if (crest?.rematch_battle_id === battleId && !canDouble) {
    openOverworldDialog(crest.warden, 'ศึกนี้ต้องใช้อสูรที่พร้อมต่อสู้อย่างน้อย 2 ตัว');
    return;
  }
  (built.party || []).forEach((m) => markSpeciesSeen(m.species_id));
  const ctx = app.core.world.getCurrentBattleContext(app.save, built.def.battle_type);
  const arena = built.arena || ctx.arena;
  const particles = { Deluge: 'water_droplets', Ashstorm: 'ash', Blizzard: 'snow', Thunderstorm: 'lightning' };
  app.battleState = app.core.battle.createBattle({
    format: built.def.battle_format === '2v2' && canDouble ? '2v2' : '1v1',
    isWild: false,
    playerParty: app.save.party,
    enemyParty: built.party,
    zoneId: built.zone_id,
    timeOfDay: ctx.time_of_day,
    arena: crest?.weather && arena ? { ...arena, ambient_particles: particles[crest.weather] } : arena,
    weather: crest?.weather || ctx.weather,
    isNightOrRift: ctx.is_night_or_rift,
    battleMeta: { npcDef: built.def, isRematch, expShare: app.save.settings.exp_share !== false, crestBonuses: getEffectivePveBonuses() },
  });
  const bType = String(built.def.battle_type || '').toLowerCase();
  const raid = ['raid_boss', 'story_boss', 'legendary_trial', 'mythical_boss', 'boss'].includes(bType);
  const champion = ['champion', 'elite_four', 'warden', 'warden_boss', 'gym_leader', 'rival', 'postgame_boss'].includes(bType);
  const battleBgm = bType === 'final_boss' || built.def.battle_id === 'battle_epilogue_rift_sovereign'
    ? 'bgm_battle_final'
    : raid ? 'bgm_battle_boss'
      : champion ? 'bgm_battle_champion' : 'bgm_battle_trainer';
  app.sound.playBgm(battleBgm);
  enterBattleScreen(`⚔️ เข้าปะทะ ${built.def.name_th}!`);
}

function clearInputState() {
  Object.keys(app.keys).forEach((k) => { app.keys[k] = false; });
  Object.keys(app.codes).forEach((k) => { app.codes[k] = false; });
  Object.keys(app.pad).forEach((k) => { app.pad[k] = false; });
  if (app.core && app.core.world && app.core.world.player) {
    app.core.world.player.moving = false;
    app.core.world.player.jumping = false;
    app.core.world.player.renderX = app.core.world.player.x;
    app.core.world.player.renderY = app.core.world.player.y;
  }
}

function syncBattleSpeedUi() {
  const spd = app.director ? app.director.getSpeedMult() : 1;
  const btn = $('btnBattleSpeed');
  if (!btn) return;
  btn.textContent = `⚡ ${spd}×`;
  btn.classList.toggle('spd-2x', spd === 2);
  btn.classList.toggle('spd-3x', spd === 3);
}

function cycleBattleSpeed() {
  const cur = app.director ? app.director.getSpeedMult() : 1;
  const next = cur === 1 ? 2 : (cur === 2 ? 3 : 1);
  if (app.director) app.director.setSpeedMult(next);
  if (app.save) {
    if (!app.save.settings) app.save.settings = {};
    app.save.settings.battle_speed_mult = next;
  }
  syncBattleSpeedUi();
  app.sound.playSfx('sfx_ui_select');
  showToast(`⚡ ความเร็วต่อสู้: ${next}×`);
}

function playBattleIntroCutscene({ isWild = true, isBoss = false, rareTier = null, title = '', subtitle = '', onSwitchScreen = null }) {
  return new Promise((resolve) => {
    const cv = $('cutsceneCanvas');
    if (!cv) {
      if (onSwitchScreen) onSwitchScreen();
      return resolve();
    }
    app.battleCutsceneActive = true;
    cv.style.display = 'block';
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const isSpecialRare = Boolean(rareTier);
    const totalMs = isSpecialRare ? 1280 : (isWild ? 980 : 1220);
    const switchAt = isSpecialRare ? 0.68 : (isWild ? 0.62 : 0.68);
    const start = performance.now();
    let switched = false;

    const accent = rareTier === 'shiny'
      ? '#fde047'
      : (rareTier === 'legendary'
        ? '#facc15'
        : (rareTier === 'ultra'
          ? '#fb7185'
          : (isBoss ? '#ef4444' : (isWild ? '#fde047' : '#38bdf8'))));
    const stripeDark = rareTier === 'legendary'
      ? '#1c1204'
      : (rareTier === 'ultra'
        ? '#200712'
        : (isBoss ? '#1c0914' : '#060b18'));
    const stripeMid = rareTier === 'legendary'
      ? '#422006'
      : (rareTier === 'ultra'
        ? '#4c0519'
        : (isBoss ? '#450a1e' : '#172554'));

    app.sound.playSfx(isSpecialRare ? 'sfx_shiny_sparkle' : 'sfx_battle_enter');

    const step = (now) => {
      const elapsed = now - start;
      const p = Math.min(1, elapsed / totalMs);
      ctx.clearRect(0, 0, W, H);

      // Phase 1 (0..0.24): Classic RPG Double Encounter Flash + Exclamation Impact!
      if (p < 0.24) {
        const sub = p / 0.24;
        const flashAlpha = Math.abs(Math.sin(sub * Math.PI * 2)) * 0.82;
        ctx.fillStyle = isBoss ? `rgba(254,202,202,${flashAlpha.toFixed(2)})` : `rgba(255,255,255,${flashAlpha.toFixed(2)})`;
        ctx.fillRect(0, 0, W, H);

        // Exclamation Pop Banner at center
        const scale = 0.6 + Math.sin(Math.min(1, sub * 1.4) * Math.PI * 0.5) * 0.55;
        ctx.save();
        ctx.translate(W / 2, H / 2 - 20);
        ctx.scale(scale, scale);
        ctx.fillStyle = '#070c18ee';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-38, -38, 76, 76, 16);
        ctx.fill();
        ctx.stroke();
        ctx.font = '900 44px "Segoe UI", sans-serif';
        ctx.fillStyle = accent;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isWild ? '!' : '⚔', 0, 2);
        ctx.restore();
      }
      // Phase 2 (0.24..switchAt): Dramatic 16-Bit Alternating Speed-Bar Shutter Slam + VS Slash Banner!
      else if (p < switchAt) {
        const sub = (p - 0.24) / (switchAt - 0.24);
        const ease = 1 - Math.pow(1 - Math.min(1, sub * 1.15), 3);
        const rows = 10;
        const rh = Math.ceil(H / rows);

        for (let i = 0; i < rows; i++) {
          const fromLeft = (i % 2 === 0);
          const barW = Math.ceil(W * ease);
          const bx = fromLeft ? 0 : (W - barW);
          ctx.fillStyle = (i % 2 === 0) ? stripeDark : stripeMid;
          ctx.fillRect(bx, i * rh, barW, rh + 1);
          // Leading glowing blade edge on each shutter bar
          ctx.fillStyle = accent;
          const edgeX = fromLeft ? (barW - 5) : bx;
          ctx.fillRect(edgeX, i * rh, 5, rh + 1);
        }

        // Dramatic VS / Encounter Title Ribbon across center once shutters close > 45%
        if (sub > 0.35) {
          const rAlpha = Math.min(1, (sub - 0.35) / 0.25);
          ctx.save();
          ctx.globalAlpha = rAlpha;
          ctx.fillStyle = 'rgba(5, 9, 20, 0.94)';
          ctx.fillRect(0, H / 2 - 58, W, 116);
          ctx.fillStyle = accent;
          ctx.fillRect(0, H / 2 - 58, W, 3);
          ctx.fillRect(0, H / 2 + 55, W, 3);

          // Speedlines inside ribbon
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          for (let k = 0; k < 7; k++) {
            const sx = ((elapsed * 1.8 + k * 190) % (W + 240)) - 200;
            ctx.fillRect(sx, H / 2 - 46 + k * 15, 160, 2);
          }

          ctx.font = '900 30px "Segoe UI", sans-serif';
          ctx.fillStyle = accent;
          ctx.textAlign = 'center';
          ctx.fillText(title || (isWild ? '🌿 WILD ENCOUNTER!' : '⚔️ CHALLENGER APPROACHES!'), W / 2, H / 2 - 4);
          if (subtitle) {
            ctx.font = '700 15px "Segoe UI", sans-serif';
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(subtitle, W / 2, H / 2 + 28);
          }
          ctx.restore();
        }
      }
      // Phase 3 (switchAt..1.0): Switch to Battle Screen & Blast Open Radial Curtain Reveal!
      else {
        if (!switched) {
          switched = true;
          app.battleAnim.introProgress = 0;
          if (onSwitchScreen) onSwitchScreen();
        }
        const sub = (p - switchAt) / (1 - switchAt);
        const ease = sub * sub;
        const maxR = Math.hypot(W / 2, H / 2) + 40;
        const openR = maxR * ease;

        // Draw dark curtain with expanding circular hole at center
        ctx.save();
        ctx.fillStyle = stripeDark;
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.arc(W / 2, H / 2, openR, 0, Math.PI * 2, true);
        ctx.fill();

        // Glowing golden shockwave ring around opening iris
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(1, (1 - sub) * 8);
        ctx.globalAlpha = Math.max(0, 1 - sub);
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, openR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, W, H);
        cv.style.display = 'none';
        app.battleCutsceneActive = false;
        resolve();
      }
    };

    requestAnimationFrame(step);
  });
}

async function enterBattleScreen(introLine) {
  clearInputState();
  closeOverworldDialog();
  app.battleSubMenu = 'root';
  app.battleBusy = true;
  app.battlePendingActions = [];

  // Pre-warm enemy & player transparent monster canvases + painted fantasy battle backdrop during the cutscene!
  const bs = app.battleState;
  preloadBattleArenaBg(bs.arena || { zone_id: bs.zoneId });
  for (const side of ['enemy', 'player']) {
    for (const m of (bs.teams[side] || [])) {
      getTransparentMonsterCanvas(m.species_id, m.stage, m.is_shiny);
      getBattleIdleCanvas(m, 0);
    }
  }

  const firstEnemy = bs.teams.enemy[bs.active.enemy[0]];
  const isBoss = Boolean(!bs.isWild && bs.battleMeta?.npcDef && ['raid_boss', 'story_boss', 'final_boss', 'champion', 'elite_four', 'warden', 'warden_boss'].includes(bs.battleMeta.npcDef.battle_type));
  const isAlphaWild = Boolean(bs.isWild && bs.battleMeta?.isRiftAlpha);
  const eRarity = firstEnemy ? (firstEnemy.rarity || 'Common') : 'Common';
  const isSpecialWild = Boolean(bs.isWild && firstEnemy && (firstEnemy.is_shiny || isAlphaWild || eRarity === 'Legendary' || eRarity === 'Ultra Rare'));
  const rareTier = !isSpecialWild ? null : (firstEnemy.is_shiny ? 'shiny' : (isAlphaWild ? 'alpha' : (eRarity === 'Legendary' ? 'legendary' : 'ultra')));
  app.battleState.rareTier = rareTier;
  app.battleRunConfirm = false;

  const cutTitle = bs.isWild
    ? (rareTier === 'shiny'
      ? `✨ พบอสูร SHINY ${firstEnemy.name}!`
      : (rareTier === 'legendary'
        ? `👑 พบอสูรในตำนาน ${firstEnemy.name}!`
        : (rareTier === 'ultra'
          ? `✦ พบอสูรกึ่งตำนาน ${firstEnemy.name}!`
          : `🌿 พบอสูรป่า ${firstEnemy ? firstEnemy.name : ''}!`)))
    : `⚔️ ${bs.battleMeta?.npcDef?.name_th || 'ผู้ท้าชิงเข้าปะทะ!'}`;
  const cutSub = bs.isWild
    ? (firstEnemy ? `Lv.${firstEnemy.level} · ${firstEnemy.tribe} · ${eRarity}${firstEnemy.is_shiny ? ' · ✨ SHINY!' : ''}` : '')
    : `รูปแบบการต่อสู้ ${bs.format.toUpperCase()} · เตรียมทีมอสูรให้พร้อม!`;

  // The partner stays hidden behind the iris until the pact seal is visible.
  const summonDuration = PACT_SUMMON_SECONDS + PACT_SUMMON_STAGGER * Math.max(0, bs.active.player.length - 1);
  const reduceSummonMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  app.battleAnim.summonAge = reduceSummonMotion ? Infinity : -1;
  // Play dramatic 16-bit RPG battle transition cutscene!
  await playBattleIntroCutscene({
    isWild: bs.isWild,
    isBoss,
    rareTier,
    title: cutTitle,
    subtitle: cutSub,
    onSwitchScreen: () => {
      setScreen('battle');
      $('btnLeaveTowerBattle').hidden = !bs.battleMeta?.towerFloor;
      $('btnLeaveTowerBattle').disabled = false;
      closeBattleInspector();
      syncBattleSpeedUi();
      const ar = bs.arena;
      $('battleZonePill').textContent = `⚔️ ${ar ? ar.name_th : bs.zoneId} · ${bs.format.toUpperCase()}`;
      const rb = $('battleRareBanner');
      if (rb) {
        if (rareTier) {
          const cfg = rareTier === 'shiny'
            ? { txt: '✨ SHINY ENCOUNTER! อสูรสีหายากสุดขีด — ระวังอย่าเผลอกดหนี!', bg: 'linear-gradient(90deg,#854d0e,#0284c7)', bd: '#fde047', col: '#fef9c3' }
            : (rareTier === 'alpha'
              ? { txt: '🌀 RIFT ALPHA! อสูรอัลฟ่าแห่งรอยแยก (การันตี 2 IV สูง + ดรอปวัสดุ!)', bg: 'linear-gradient(90deg,#581c87,#9d174d)', bd: '#e9d5ff', col: '#faf5ff' }
              : (rareTier === 'legendary'
                ? { txt: '👑 LEGENDARY ENCOUNTER! อสูรในตำนานปรากฏตัว (การันตี 3 IV สูง!)', bg: 'linear-gradient(90deg,#713f12,#ca8a04)', bd: '#fde047', col: '#fef9c3' }
                : { txt: '✦ ULTRA RARE ENCOUNTER! อสูรกึ่งตำนานหายากปรากฏตัว (การันตี 2 IV สูง!)', bg: 'linear-gradient(90deg,#881337,#be123c)', bd: '#fb7185', col: '#ffe4e6' }));
          rb.textContent = cfg.txt;
          rb.style.background = cfg.bg;
          rb.style.border = `1.5px solid ${cfg.bd}`;
          rb.style.color = cfg.col;
          rb.style.display = 'block';
        } else {
          rb.style.display = 'none';
        }
      }
      initBattleVisual(bs);
      renderBattleHudPlates();
      renderBattleCommands();
      const introTier = rareTier || (isBoss ? 'boss' : null);
      if (introTier && app.vfx && firstEnemy) {
        const enemyEl = (firstEnemy.elements && firstEnemy.elements[0]) || firstEnemy.element || 'Light';
        app.vfx.playElementalIntro(enemyEl, 750, 185, introTier);
      }
    },
  });

  const summonStarted = performance.now();
  if (!reduceSummonMotion) app.battleAnim.summonAge = 0;

  if (bs.leaveTowerRequested) {
    await finishBattle(bs);
    return;
  }
  try {
    await app.director.playTurnEvents(bs.events);
    bs.events = [];
    if (!bs.leaveTowerRequested) await app.director.say(introLine, 550, app.director._abortToken);
    if (!reduceSummonMotion && !bs.leaveTowerRequested) {
      const remaining = summonDuration * 1000 / app.director.getSpeedMult() - (performance.now() - summonStarted);
      if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
      app.battleAnim.summonAge = Infinity;
    }
  } catch (err) {
    console.error('Battle intro error:', err);
  } finally {
    if (bs.leaveTowerRequested) await finishBattle(bs);
    else {
      app.battleBusy = false;
      renderBattleCommands();
    }
  }
}

function closeBattleInspector() {
  const pop = $('battleInspectorPopover');
  if (pop) {
    pop.style.display = 'none';
    pop.innerHTML = '';
  }
  app.battleInspectorOpen = false;
}

function openBattleInspectorForCombatant(uid, side) {
  const bs = app.battleState;
  const pop = $('battleInspectorPopover');
  if (!bs || !pop) return;
  const list = side === 'player' ? bs.teams.player : bs.teams.enemy;
  const mon = (list || []).find((m) => m.uid === uid);
  if (!mon) return;

  const vis = app.battleVisual && app.battleVisual.byUid.get(mon.uid);
  const hpNow = vis ? Math.max(0, Math.round(vis.hp)) : mon.hp;
  const maxHp = vis ? vis.maxHp : mon.maxHp;
  const hpPct = Math.round((hpNow / Math.max(1, maxHp)) * 100);
  const statusNow = vis ? vis.status : mon.primaryStatus;
  const stagesNow = (vis && vis.stages) || mon.stages || {};

  // Compute full elemental weaknesses & resistances from type chart!
  const allEls = ['Fire', 'Water', 'Plant', 'Earth', 'Wind', 'Ice', 'Lightning', 'Poison', 'Light', 'Dark'];
  const weak4 = [], weak2 = [], resist = [], immune = [];
  allEls.forEach((el) => {
    const mult = app.core.registry.getTypeMultiplier(el, mon.elements || []);
    if (mult >= 4) weak4.push(el);
    else if (mult >= 2) weak2.push(el);
    else if (mult === 0) immune.push(el);
    else if (mult < 1) resist.push(el);
  });

  const stageNames = { atk: 'ATK', def: 'DEF', spa: 'SPA', spd: 'SPD', spe: 'SPE' };
  const stagePills = Object.entries(stageNames).map(([k, lbl]) => {
    const v = Number(stagesNow[k] || 0);
    const col = v > 0 ? '#4ade80' : (v < 0 ? '#f87171' : '#64748b');
    const bg = v !== 0 ? '#0f172a' : 'transparent';
    return `<span style="padding:2px 6px;border-radius:5px;border:1px solid ${col}66;background:${bg};color:${col};font-size:10.5px;font-weight:800;">${lbl} ${v > 0 ? '+' : ''}${v}</span>`;
  }).join('');

  const stMeta = statusNow ? (STATUS_META[statusNow] || { th: statusNow }) : null;
  const volKeys = Object.keys(mon.volatiles || {}).filter((v) => v !== 'Protect' && v !== 'Redirect');
  const ab = mon.ability;

  pop.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;border-bottom:1px solid #1e293b;padding-bottom:6px;">
      <div>
        <div style="font-size:14.5px;font-weight:900;color:#fde047;">
          ${mon.is_shiny ? '✨ ' : ''}${escapeHtml(mon.name)} <span style="font-size:11.5px;color:#93c5fd;">Lv.${mon.level} · Stage ${mon.stage}</span>
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;align-items:center;">
          ${renderRarityBadge(mon.rarity || 'Common', true)}
          ${renderTribeBadge(mon.tribe)}
          ${renderTypeBadges(mon.elements || [])}
          ${statusNow ? renderStatusBadge(statusNow) : ''}
          ${volKeys.map((v) => renderStatusBadge(v)).join('')}
        </div>
      </div>
      <button id="btnCloseBattleInspector" class="hud-btn" style="padding:3px 8px;font-size:11px;background:#7f1d1d;border-color:#ef4444;">✕</button>
    </div>

    <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:8px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
      <span>❤️ พลังชีวิต: <b style="color:#4ade80;">${side === 'player' ? `${hpNow} / ${maxHp} HP (${hpPct}%)` : `${hpPct}% HP`}</b></span>
      ${stMeta ? `<span style="color:#fca5a5;">⚡ สถานะ: <b>${escapeHtml(stMeta.th)}</b></span>` : '<span style="color:#94a3b8;">⚡ สถานะ: ปกติ</span>'}
    </div>

    <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:7px 9px;margin-bottom:8px;">
      <div style="font-size:11px;font-weight:800;color:#fde047;margin-bottom:5px;">🎯 การแพ้ทางธาตุ (Type Matchups)</div>
      <div style="display:flex;flex-direction:column;gap:4px;font-size:10.5px;">
        ${weak4.length ? `<div><span style="color:#fde047;font-weight:900;">🔥 แพ้หนัก 4×:</span> ${renderTypeBadges(weak4)}</div>` : ''}
        ${weak2.length ? `<div><span style="color:#4ade80;font-weight:800;">⚔️ แพ้ทาง 2×:</span> ${renderTypeBadges(weak2)}</div>` : ''}
        ${resist.length ? `<div><span style="color:#94a3b8;font-weight:700;">🛡️ ต้านทาน 0.5×:</span> ${renderTypeBadges(resist)}</div>` : ''}
        ${immune.length ? `<div><span style="color:#f87171;font-weight:700;">✖ ไม่เข้า 0×:</span> ${renderTypeBadges(immune)}</div>` : ''}
      </div>
    </div>

    <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:7px 9px;margin-bottom:8px;">
      <div style="font-size:11px;font-weight:800;color:#38bdf8;margin-bottom:5px;">📊 ค่าบัฟ / ดีบัฟในสนาม (Stat Stages)</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">${stagePills}</div>
    </div>

    ${ab ? `
      <div style="background:#0f172a;border:1px solid #312e81;border-radius:8px;padding:7px 9px;margin-bottom:6px;">
        <div style="font-size:11px;font-weight:800;color:#93c5fd;">🔹 Ability ทั่วไป: ${escapeHtml(ab.name_th || ab.name)}</div>
        <div style="font-size:10.5px;color:#cbd5e1;margin-top:2px;line-height:1.4;">${escapeHtml(ab.effect_summary || '')}</div>
      </div>` : ''}
    ${(() => {
      const rt = mon.rareTrait || getRareTrait(mon.instance || mon);
      const stars = getAwakenStars(mon.instance || mon);
      const aura = stars > 0 ? STAR_AURA_META[stars] : null;
      return `
        ${rt ? `
          <div style="background:#1e1b4b;border:1px solid #c084fc;border-radius:8px;padding:7px 9px;margin-bottom:${stars > 0 ? '6px' : '0'};">
            <div style="font-size:11px;font-weight:800;color:#fde047;">🌟 Ability หายาก: ${rt.icon} ${escapeHtml(rt.name_th)}</div>
            <div style="font-size:10.5px;color:#f3e8ff;margin-top:2px;line-height:1.4;">${escapeHtml(rt.desc_th)}</div>
          </div>` : ''}
        ${stars > 0 ? `
          <div style="background:#0f172a;border:1px solid ${aura?.primary || '#facc15'};border-radius:8px;padding:6px 9px;font-size:11px;color:#fde047;font-weight:800;">
            ⭐ ปลุกพลังดาว ${renderStarString(stars)} (${stars}/5) · ออร่า「${escapeHtml(aura?.name_th || '')}」
          </div>` : ''}`;
    })()}
  `;
  pop.style.display = 'block';
  app.battleInspectorOpen = true;
  app.sound.playSfx('sfx_ui_select');
  const closeBtn = $('btnCloseBattleInspector');
  if (closeBtn) closeBtn.onclick = closeBattleInspector;
}

function openBattleInspectorForMove(skillId, moveSlot, actor, primaryEnemy) {
  const bs = app.battleState;
  const pop = $('battleInspectorPopover');
  const sk = app.core.registry.skillsById.get(skillId);
  if (!bs || !pop || !sk) return;

  const catTh = { Physical: 'กายภาพ (Physical)', Special: 'เวทมนตร์ (Special)', Status: 'สถานะ/สนับสนุน (Status)' };
  const targetTh = {
    single_enemy: 'ศัตรูเดี่ยว',
    all_enemies: 'ศัตรูทั้งหมด',
    all_others: 'ทุกตัวในสนาม (ยกเว้นผู้ใช้)',
    self: 'ตัวเอง',
    ally_side: 'ฝั่งตัวเองทั้งหมด',
    field: 'ทั้งสนามรบ',
  };
  const effPreview = (primaryEnemy && sk.category !== 'Status')
    ? app.core.battle.calculateDamage(bs, actor, primaryEnemy, sk, false)
    : null;
  const effLabel = effPreview
    ? (effPreview.effectiveness >= 4 ? '🔥 4× แพ้ทางหนัก!' : effPreview.effectiveness >= 2 ? '🔥 2× แพ้ทาง' : effPreview.effectiveness === 0 ? '✖ 0× ไม่เข้า' : effPreview.effectiveness < 1 ? '💧 0.5× ต้านทาน' : '• 1× ปกติ')
    : '—';

  pop.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;border-bottom:1px solid #1e293b;padding-bottom:6px;">
      <div>
        <div style="font-size:14.5px;font-weight:900;color:#fde047;">📖 ${escapeHtml(sk.name_th || sk.name)} <span style="font-size:11px;color:#94a3b8;">(${escapeHtml(sk.name)})</span></div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;align-items:center;">
          ${renderTypeBadges([sk.element_id || 'Neutral'])}
          <span style="background:#1e293b;color:#cbd5e1;padding:1px 6px;border-radius:4px;font-size:10.5px;">${catTh[sk.category] || sk.category}</span>
          ${sk.tribe_bane ? `<span style="background:#7f1d1d;color:#fecaca;border:1px solid #f59e0b;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:800;">⚔️ สังหารเผ่า ${escapeHtml(sk.tribe_bane)}</span>` : ''}
          ${sk.status_effect ? `<span style="background:#4c1d95;color:#e9d5ff;padding:1px 6px;border-radius:4px;font-size:10px;">⚡ ${escapeHtml(sk.status_effect)} ${sk.status_chance || 100}%</span>` : ''}
        </div>
      </div>
      <button id="btnCloseBattleInspector" class="hud-btn" style="padding:3px 8px;font-size:11px;background:#7f1d1d;border-color:#ef4444;">✕</button>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:8px 10px;font-size:11px;margin-bottom:8px;">
      <div>💥 พลังโจมตี: <b style="color:#fde047;">${sk.power > 0 ? sk.power : '—'}</b></div>
      <div>🎯 ความแม่นยำ: <b style="color:#38bdf8;">${sk.accuracy || 100}%</b></div>
      <div>🔋 PP คงเหลือ: <b style="color:#7dd3fc;">${moveSlot ? `${moveSlot.pp}/${moveSlot.max_pp}` : `${sk.pp}/${sk.pp}`}</b></div>
      <div>⚡ ลำดับออกท่า: <b style="color:#c084fc;">Priority ${sk.priority > 0 ? `+${sk.priority}` : (sk.priority || 0)}</b></div>
      <div>🧭 เป้าหมาย: <b style="color:#e2e8f0;">${targetTh[sk.target_type] || 'ศัตรูเดี่ยว'}</b></div>
      <div>⚔️ ผลต่อศัตรูหลัก: <b style="color:#4ade80;">${effLabel}</b></div>
    </div>

    <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:8px 10px;font-size:11.5px;color:#e2e8f0;line-height:1.5;">
      ${escapeHtml(sk.description || 'ท่าต่อสู้พื้นฐานของอสูร')}
    </div>
  `;
  pop.style.display = 'block';
  app.battleInspectorOpen = true;
  app.sound.playSfx('sfx_ui_select');
  const closeBtn = $('btnCloseBattleInspector');
  if (closeBtn) closeBtn.onclick = closeBattleInspector;
}

function renderBattleHudPlates() {
  if (!app.battleState) return;
  const bs = app.battleState;
  const bv = app.battleVisual;
  const toVis = (mon) => {
    const v = bv && bv.byUid.get(mon.uid);
    if (!v) return mon;
    return {
      ...mon,
      hp: Math.max(0, Math.round(v.hp)),
      maxHp: v.maxHp,
      primaryStatus: v.status,
      volatiles: v.volatiles || mon.volatiles,
      stages: v.stages || mon.stages,
      level: v.level,
      expPct: v.expPct,
      expInLevel: v.expInLevel,
      expForLevel: v.expForLevel,
    };
  };
  const caughtSpeciesSet = new Set((app.save?.bestiary?.caught_species || []).map(Number));
  for (const m of (app.save?.party || [])) {
    if (m && m.species_id != null) caughtSpeciesSet.add(Number(m.species_id));
  }
  for (const m of (app.save?.storage_box || app.save?.storage || [])) {
    if (m && m.species_id != null) caughtSpeciesSet.add(Number(m.species_id));
  }
  const isWildBattle = !!bs.isWild;
  const eList = bv ? bv.active.enemy : bs.active.enemy;
  const pList = bv ? bv.active.player : bs.active.player;
  $('battleHudEnemy').innerHTML = eList.map((i) => {
    const mon = toVis(bs.teams.enemy[i]);
    const sid = Number(mon.species_id ?? mon.instance?.species_id);
    return renderBattleHudPlate({
      ...mon,
      alreadyCaught: Number.isFinite(sid) && caughtSpeciesSet.has(sid),
      isWildEncounter: isWildBattle,
    }, false);
  }).join('');
  $('battleHudPlayer').innerHTML = pList.map((i) => renderBattleHudPlate(toVis(bs.teams.player[i]), true)).join('');
  document.querySelectorAll('.sb-hud-plate[data-inspect-uid]').forEach((el) => {
    el.onclick = () => openBattleInspectorForCombatant(el.dataset.inspectUid, el.dataset.inspectSide);
  });
  updateBattleTurnMetaText();
}

function renderBattleCommands() {
  const panel = $('battleCmdPanel');
  const bs = app.battleState;
  if (!bs || app.battleBusy) {
    stopPvpTurnTimer();
    app.battleHoverTargetSlot = null;
    panel.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#94a3b8;font-size:13px;">⏳ กำลังดำเนินเทิร์นการต่อสู้...</div>';
    return;
  }
  if (bs.battleMeta?.isLivePvp && app.pvp.waitingPeer) {
    stopPvpTurnTimer();
    app.battleHoverTargetSlot = null;
    panel.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:8px;text-align:center;">
        <div style="color:#e9d5ff;font-size:13px;font-weight:800;">🌐 ส่งคำสั่งแล้ว — กำลังรอเพื่อนเลือกท่า...</div>
        <button data-pvp-forfeit="1" class="hud-btn" style="background:#7f1d1d;border-color:#f87171;padding:4px 12px;font-size:11.5px;">🏳️ ยอมแพ้ (Forfeit)</button>
      </div>`;
    const fb = panel.querySelector('[data-pvp-forfeit]');
    if (fb) bindPvpForfeitConfirm(fb, '🏳️ ยอมแพ้ (Forfeit)');
    return;
  }

  const replacement = app.core.battle.getPlayerReplacementOptions(bs);
  if (replacement) {
    syncPvpTurnTimer(bs, `${bs.turn}:rep_${replacement.slot}`);
    app.battleSubMenu = 'forced-switch';
    const { slot, benchIndices } = replacement;
    const fainted = bs.teams.player[bs.active.player[slot]];
    const position = bs.format === '2v2' ? (slot === 0 ? 'ช่องซ้าย' : 'ช่องขวา') : '';
    panel.innerHTML = `
      <div class="battle-replacement-title" role="status">
        ${escapeHtml(fainted.name)} หมดสภาพ · เลือกอสูรสำรอง${position ? `ลง${position}` : 'ลงสนาม'}
      </div>
      <div class="cmd-grid battle-replacement-grid">
        ${benchIndices.map((index) => {
          const mon = bs.teams.player[index];
          return `<button type="button" class="cmd-btn" data-forced-switch="${index}">
            ${escapeHtml(mon.name)} · Lv.${mon.level}<small>HP ${mon.hp}/${mon.maxHp}</small>
          </button>`;
        }).join('')}
      </div>`;
    for (const button of panel.querySelectorAll('[data-forced-switch]')) {
      button.onclick = () => {
        if (app.battleBusy || app.battleState !== bs) return;
        submitLivePvpReplacement(bs, Number(button.dataset.forcedSwitch));
      };
    }
    panel.querySelector('[data-forced-switch]').focus({ preventScroll: true });
    return;
  }

  if (bs.battleMeta?.isLivePvp && app.core.battle.getSideReplacementOptions(bs, 'enemy')) {
    stopPvpTurnTimer();
    app.battleHoverTargetSlot = null;
    panel.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:8px;text-align:center;">
        <div style="color:#e9d5ff;font-size:13px;font-weight:800;">🌐 อสูรของเพื่อนหมดสภาพ — กำลังรอเพื่อนเลือกอสูรสำรองลงสนาม...</div>
        <button data-pvp-forfeit="1" class="hud-btn" style="background:#7f1d1d;border-color:#f87171;padding:4px 12px;font-size:11.5px;">🏳️ ยอมแพ้ (Forfeit)</button>
      </div>`;
    const fb = panel.querySelector('[data-pvp-forfeit]');
    if (fb) bindPvpForfeitConfirm(fb, '🏳️ ยอมแพ้ (Forfeit)');
    return;
  }

  syncPvpTurnTimer(bs, `${bs.turn}:cmd`);

  const alivePlayerSlots = getAliveActiveSlots(bs, 'player');
  const aliveEnemySlots = getAliveActiveSlots(bs, 'enemy');
  const curTurnIdx = app.battlePendingActions.length;
  const actorEntry = alivePlayerSlots[curTurnIdx];
  if (!actorEntry) return;

  const slotIdx = actorEntry.slot;
  const actor = actorEntry.mon;
  const primaryEnemy = aliveEnemySlots[0] ? aliveEnemySlots[0].mon : null;
  const canUndoPrev = curTurnIdx > 0 && app.battlePendingActions[curTurnIdx - 1]?.type !== 'item';
  const undoBtnHtml = canUndoPrev
    ? '<button data-bundo="1" class="hud-btn" style="padding:3px 8px;font-size:11px;background:#1e293b;border-color:#94a3b8;">↶ แก้ตัวที่ 1</button>'
    : '';
  const bindUndo = () => {
    const ub = panel.querySelector('[data-bundo]');
    if (ub) ub.onclick = () => {
      app.battlePendingActions.pop();
      app.battlePendingSkill = null;
      app.battleHoverTargetSlot = null;
      app.battleSubMenu = 'root';
      renderBattleCommands();
    };
  };

  if (app.battleSubMenu === 'root') {
    app.battlePendingSkill = null;
    app.battleHoverTargetSlot = null;
    const slotTag = alivePlayerSlots.length > 1 ? ` [${slotIdx === 0 ? 'ซ้าย' : 'ขวา'} · ${curTurnIdx + 1}/${alivePlayerSlots.length}]` : '';
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <span style="font-size:11.5px;color:#fde047;font-weight:700;">สั่งการให้ ${escapeHtml(actor.name)}${slotTag}:</span>
        ${undoBtnHtml}
      </div>
      <div class="cmd-grid">
        <button class="cmd-btn" data-bcmd="moves" style="background:#7f1d1d;border-color:#f87171;">⚔️ ต่อสู้ (Moves)</button>
        <button class="cmd-btn" data-bcmd="capture" ${bs.isWild ? '' : 'disabled'} style="background:#312e81;border-color:#818cf8;">📜 ทำพันธสัญญา (Scroll)</button>
        <button class="cmd-btn" data-bcmd="items" ${bs.battleMeta?.towerFloor || bs.battleMeta?.practice ? 'disabled' : ''} style="background:#14532d;border-color:#4ade80;">🧪 ไอเทมรักษา</button>
        <button class="cmd-btn" data-bcmd="switch">🔄 สลับตัว / 🏃 หนี</button>
      </div>`;
    bindUndo();
    panel.querySelectorAll('[data-bcmd]').forEach((b) => {
      b.onclick = () => { if (!b.disabled) { app.battleSubMenu = b.dataset.bcmd; renderBattleCommands(); } };
    });
    return;
  }

  if (app.battleSubMenu === 'moves') {
    app.battleHoverTargetSlot = null;
    const anyPpLeft = actor.moves.some((mv) => mv.pp > 0);
    const moveBtns = anyPpLeft
      ? actor.moves.map((mv) => {
          const sk = app.core.registry.skillsById.get(mv.skill_id);
          if (!sk) return '';
          let prev = {};
          if (aliveEnemySlots.length === 1 && primaryEnemy) {
            prev = app.core.battle.calculateDamage(bs, actor, primaryEnemy, sk, false);
          } else if (aliveEnemySlots.length >= 2) {
            // In 2v2, preview the best effectiveness across active enemies so players immediately see 2×/4× matchups!
            for (const en of aliveEnemySlots) {
              const p = app.core.battle.calculateDamage(bs, actor, en.mon, sk, false);
              if (prev.effectiveness === undefined || (p.effectiveness || 0) > (prev.effectiveness || 0)) {
                prev = p;
              }
            }
          }
          prev = { ...prev, isStab: Array.isArray(actor.elements) && actor.elements.includes(sk.element_id) };
          return renderMoveButton(mv, sk, prev);
        }).join('')
      : `<button data-skill-id="neutral_feral_strike" class="cmd-btn" style="grid-column:1/-1;background:#7f1d1d;border-color:#fca5a5;">💥 ดิ้นรนโจมตี (PP หมดทุกท่า! — ใช้ขวดอีเธอร์หรือกลับไปพักฟื้น)</button>`;
    const inspectOn = Boolean(app.battleInspectMoveMode);
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <span style="font-size:11.5px;color:${inspectOn ? '#38bdf8' : '#fde047'};">
          ${inspectOn ? '🔍 แตะปุ่มสกิลเพื่อดูคำอธิบายเต็ม:' : `เลือกท่าของ ${escapeHtml(actor.name)}${aliveEnemySlots.length >= 2 ? ' (เลือกเป้าหมายขั้นถัดไป)' : ''}:`}
        </span>
        <div style="display:flex;gap:5px;">
          <button data-binspect="1" class="hud-btn" style="padding:3px 8px;font-size:11px;background:${inspectOn ? '#0369a1' : '#1e293b'};border-color:${inspectOn ? '#38bdf8' : '#475569'};">🔍 ${inspectOn ? 'กำลังดูสกิล' : 'ดูสกิล'}</button>
          <button data-bback="1" class="hud-btn" style="padding:3px 8px;font-size:11px;">← กลับ</button>
        </div>
      </div>
      <div class="cmd-grid">${moveBtns}</div>`;
    panel.querySelector('[data-binspect]').onclick = () => {
      app.battleInspectMoveMode = !app.battleInspectMoveMode;
      app.sound.playSfx('sfx_ui_select');
      renderBattleCommands();
    };
    panel.querySelector('[data-bback]').onclick = () => {
      app.battleInspectMoveMode = false;
      closeBattleInspector();
      app.battleSubMenu = 'root';
      renderBattleCommands();
    };
    panel.querySelectorAll('[data-skill-id]').forEach((b) => {
      const skillId = b.dataset.skillId;
      const mvSlot = actor.moves.find((m) => m.skill_id === skillId) || null;
      let lpTimer = null;
      let lpFired = false;
      b.addEventListener('pointerdown', () => {
        lpFired = false;
        lpTimer = setTimeout(() => {
          lpFired = true;
          openBattleInspectorForMove(skillId, mvSlot, actor, primaryEnemy);
        }, 420);
      });
      const clearLp = () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } };
      b.addEventListener('pointerup', clearLp);
      b.addEventListener('pointerleave', clearLp);
      b.addEventListener('pointercancel', clearLp);
      b.oncontextmenu = (e) => {
        e.preventDefault();
        openBattleInspectorForMove(skillId, mvSlot, actor, primaryEnemy);
      };
      b.onclick = () => {
        if (lpFired) { lpFired = false; return; }
        if (app.battleInspectMoveMode) {
          openBattleInspectorForMove(skillId, mvSlot, actor, primaryEnemy);
          return;
        }
        closeBattleInspector();
        const sk = app.core.registry.skillsById.get(skillId);
        const tType = (sk && sk.target_type) || 'single_enemy';
        const needsTargetPick = aliveEnemySlots.length >= 2 && !['all_enemies', 'all_others', 'self', 'ally_side', 'field'].includes(tType);
        if (needsTargetPick) {
          app.battlePendingSkill = { skillId, actorSlot: slotIdx, actorUid: actor.uid };
          app.battleSubMenu = 'target';
          renderBattleCommands();
        } else {
          const defaultTargetSlot = aliveEnemySlots[0] ? aliveEnemySlots[0].slot : 0;
          queuePlayerAction({ side: 'player', actorSlot: slotIdx, actorUid: actor.uid, type: 'move', skillId, targetSide: 'enemy', targetSlot: defaultTargetSlot });
        }
      };
    });
    return;
  }

  if (app.battleSubMenu === 'target' && app.battlePendingSkill) {
    const sk = app.core.registry.skillsById.get(app.battlePendingSkill.skillId);
    const skName = sk ? (sk.name_th || sk.name) : app.battlePendingSkill.skillId;
    const targetBtns = aliveEnemySlots.map((en) => {
      const m = en.mon;
      const preview = sk ? app.core.battle.calculateDamage(bs, actor, m, sk, false) : {};
      let effTag = '';
      if (sk && sk.category !== 'Status') {
        if (preview.effectiveness >= 2) effTag = '<span style="color:#4ade80;font-weight:900;">🔥 ได้ผลดีเยี่ยม ×2</span>';
        else if (preview.effectiveness > 0 && preview.effectiveness < 1) effTag = '<span style="color:#94a3b8;">💧 ไม่ค่อยได้ผล</span>';
        else if (preview.effectiveness === 0) effTag = '<span style="color:#ef4444;">✖ ไม่เข้า</span>';
        else effTag = '<span style="color:#cbd5e1;">• ปกติ</span>';
        if (preview.tribeBane) effTag += ' <span style="color:#fde047;font-weight:900;">⚔️BANE</span>';
      }
      const hpPct = Math.round((m.hp / Math.max(1, m.maxHp)) * 100);
      const posLabel = en.slot === 0 ? '[1] ศัตรูซ้าย' : '[2] ศัตรูขวา';
      return `
        <button data-target-slot="${en.slot}" class="cmd-btn" style="text-align:left;padding:8px 10px;background:#1e1b4b;border-color:#f59e0b;display:flex;flex-direction:column;gap:3px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span style="color:#fde047;font-size:11px;font-weight:900;">🎯 ${posLabel}</span>
            <span style="font-size:10.5px;color:#93c5fd;">Lv.${m.level}</span>
          </div>
          <div style="font-size:13px;font-weight:900;color:#fff;">${escapeHtml(m.name)}</div>
          <div style="font-size:10.5px;color:#cbd5e1;">HP ${m.hp}/${m.maxHp} (${hpPct}%) · ${m.elements.join('/')}</div>
          ${effTag ? `<div style="font-size:10.5px;">${effTag}</div>` : ''}
        </button>`;
    }).join('');

    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:11.5px;color:#fde047;">🎯 เลือกเป้าหมายสำหรับท่า <b>${escapeHtml(skName)}</b>:</span>
        <button data-bback="1" class="hud-btn" style="padding:3px 8px;font-size:11px;">← เปลี่ยนท่า</button>
      </div>
      <div class="cmd-grid">${targetBtns}</div>`;
    panel.querySelector('[data-bback]').onclick = () => {
      app.battlePendingSkill = null;
      app.battleHoverTargetSlot = null;
      app.battleSubMenu = 'moves';
      renderBattleCommands();
    };
    panel.querySelectorAll('[data-target-slot]').forEach((b) => {
      const tSlot = Number(b.dataset.targetSlot);
      b.onpointerenter = () => { app.battleHoverTargetSlot = tSlot; };
      b.onpointerleave = () => { app.battleHoverTargetSlot = null; };
      b.onclick = () => {
        const ps = app.battlePendingSkill;
        app.battlePendingSkill = null;
        app.battleHoverTargetSlot = null;
        queuePlayerAction({
          side: 'player',
          actorSlot: ps.actorSlot,
          actorUid: ps.actorUid,
          type: 'move',
          skillId: ps.skillId,
          targetSide: 'enemy',
          targetSlot: tSlot,
        });
      };
    });
    return;
  }

  if (app.battleSubMenu === 'capture') {
    const rings = (app.save.inventory || []).map((i) => ({ ...i, def: app.core.registry.itemsById.get(i.item_id) })).filter((x) => x.def && x.def.category === 'capture');
    const targetMon = primaryEnemy;
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:11.5px;color:#fde047;">📜 เลือกม้วนพันธสัญญา (ลดเลือด/ติดสถานะช่วยจับง่ายขึ้น!):</span>
        <button data-bback="1" class="hud-btn" style="padding:3px 8px;font-size:11px;">← กลับ</button>
      </div>
      <div class="cmd-grid">${rings.map((r) => {
        const pct = (targetMon && app.core.battle.estimateCaptureChance)
          ? Math.round(app.core.battle.estimateCaptureChance(bs, targetMon, r.item_id) * 100)
          : null;
        const pctTag = pct !== null ? ` · <span style="color:${pct >= 70 ? '#4ade80' : pct >= 40 ? '#fde047' : '#f87171'};">~${pct}%</span>` : '';
        return `<button data-ring="${r.item_id}" class="cmd-btn" style="font-size:11.5px;">📜 ${escapeHtml(r.def.name_th || r.def.name)} (×${r.qty})${pctTag}</button>`;
      }).join('') || '<div style="color:#94a3b8;font-size:12px;">ไม่มีม้วนพันธสัญญาในกระเป๋า!</div>'}</div>`;
    panel.querySelector('[data-bback]').onclick = () => { app.battleSubMenu = 'root'; renderBattleCommands(); };
    panel.querySelectorAll('[data-ring]').forEach((b) => {
      b.onclick = () => {
        if (!app.core.progression.consumeItem(app.save, b.dataset.ring, 1)) return;
        const tSlot = aliveEnemySlots[0] ? aliveEnemySlots[0].slot : 0;
        queuePlayerAction({ side: 'player', actorSlot: slotIdx, actorUid: actor.uid, type: 'capture', itemId: b.dataset.ring, targetSlot: tSlot });
      };
    });
    return;
  }

  if (app.battleSubMenu === 'items' && !bs.battleMeta?.towerFloor && !bs.battleMeta?.practice) {
    const meds = (app.save.inventory || []).map((i) => ({ ...i, def: app.core.registry.itemsById.get(i.item_id) })).filter((x) => x.def && x.def.category === 'medicine');
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:11.5px;color:#fde047;">ใช้ยารักษาให้ ${escapeHtml(actor.name)}:</span>
        <button data-bback="1" class="hud-btn" style="padding:3px 8px;font-size:11px;">← กลับ</button>
      </div>
      <div class="cmd-grid">${meds.map((m) => `<button data-med="${m.item_id}" class="cmd-btn" style="font-size:11.5px;">🧪 ${escapeHtml(m.def.name_th || m.def.name)} (×${m.qty})</button>`).join('') || '<div style="color:#94a3b8;font-size:12px;">ไม่มียารักษาในกระเป๋า!</div>'}</div>`;
    panel.querySelector('[data-bback]').onclick = () => { app.battleSubMenu = 'root'; renderBattleCommands(); };
    panel.querySelectorAll('[data-med]').forEach((b) => {
      b.onclick = () => {
        const res = app.core.progression.useMedicineOnMonster(app.save, b.dataset.med, actor.instance, actor);
        if (!res.ok) {
          app.sound.playSfx('sfx_ui_cancel');
          showToast(`⚠️ ${res.message}`);
          return;
        }
        const vis = app.battleVisual && app.battleVisual.byUid.get(actor.uid);
        if (vis) { vis.hp = actor.hp; vis.targetHp = actor.hp; vis.status = actor.primaryStatus; }
        app.sound.playSfx('sfx_heal');
        showToast(`💚 ${res.message}`);
        renderBattleHudPlates();
        queuePlayerAction({ side: 'player', actorSlot: slotIdx, actorUid: actor.uid, type: 'item', itemId: b.dataset.med });
      };
    });
    return;
  }

  if (app.battleSubMenu === 'switch') {
    const alreadyQueuedSwitches = new Set(app.battlePendingActions.filter((a) => a.type === 'switch').map((a) => a.switchToIndex));
    const bench = bs.teams.player
      .map((m, i) => ({ m, i }))
      .filter(({ m, i }) => m.hp > 0 && !bs.active.player.includes(i) && !alreadyQueuedSwitches.has(i));
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:11.5px;color:#fde047;">สลับอสูรลงสนาม หรือหลบหนี:</span>
        <button data-bback="1" class="hud-btn" style="padding:3px 8px;font-size:11px;">← กลับ</button>
      </div>
      <div class="cmd-grid">
        ${bench.map(({ m, i }) => `<button data-sw="${i}" class="cmd-btn" style="font-size:11.5px;">🔄 ${escapeHtml(m.name)} (Lv.${m.level} · ${m.hp}/${m.maxHp})</button>`).join('') || (!bs.isWild && !bs.battleMeta?.isPvp ? '<div style="color:#94a3b8;font-size:12px;">ไม่มีอสูรสำรองที่พร้อมลงสนาม</div>' : '')}
        ${bs.isWild ? (() => {
          const runPct = Math.round((app.core.battle.calculateRunChance(bs) || 0) * 100);
          return `<button data-run="1" class="cmd-btn" style="background:#334155;">🏃 หลบหนี (${runPct > 0 ? `${runPct}%` : 'ติด Root'})</button>`;
        })() : ''}
        ${bs.battleMeta?.isPvp ? '<button data-pvp-forfeit="1" class="cmd-btn" style="background:#7f1d1d;border-color:#f87171;">🏳️ ยอมแพ้ / ออก PvP</button>' : ''}
      </div>`;
    panel.querySelector('[data-bback]').onclick = () => { app.battleSubMenu = 'root'; renderBattleCommands(); };
    panel.querySelectorAll('[data-sw]').forEach((b) => {
      b.onclick = () => queuePlayerAction({ side: 'player', actorSlot: slotIdx, actorUid: actor.uid, type: 'switch', switchToIndex: Number(b.dataset.sw) });
    });
    const pvpForfeitBtn = panel.querySelector('[data-pvp-forfeit]');
    if (pvpForfeitBtn) bindPvpForfeitConfirm(pvpForfeitBtn, '🏳️ ยอมแพ้ / ออก PvP');
    const runBtn = panel.querySelector('[data-run]');
    if (runBtn) {
      if (bs.rareTier && app.battleRunConfirm) {
        runBtn.style.background = '#991b1b';
        runBtn.style.borderColor = '#fde047';
        runBtn.textContent = '⚠️ ตัวแรร์หายาก! กดอีกครั้งเพื่อยืนยันหนี';
      }
      runBtn.onclick = () => {
        if (bs.rareTier && !app.battleRunConfirm) {
          app.battleRunConfirm = true;
          app.sound.playSfx('sfx_ui_cancel');
          showToast('⚠️ นี่คืออสูรหายาก! กดปุ่มหนีอีกครั้งหากต้องการหนีจริงๆ');
          renderBattleCommands();
          return;
        }
        app.battleRunConfirm = false;
        queuePlayerAction({ side: 'player', actorSlot: slotIdx, actorUid: actor.uid, type: 'run' });
      };
    }
  }
}

async function queuePlayerAction(act) {
  const bs = app.battleState;
  app.battlePendingActions.push(act);
  app.battleSubMenu = 'root';
  app.battlePendingSkill = null;
  app.battleHoverTargetSlot = null;

  const alivePlayerSlots = getAliveActiveSlots(bs, 'player');
  if (act.type !== 'run' && act.type !== 'capture' && app.battlePendingActions.length < alivePlayerSlots.length) {
    renderBattleCommands();
    return;
  }

  const actions = app.battlePendingActions;
  app.battlePendingActions = [];
  stopPvpTurnTimer();

  if (bs.battleMeta?.isLivePvp) {
    const turnNum = bs.turn + 1;
    app.pvp.localActions = actions;
    app.pvp.waitingPeer = true;
    app.pvp.turnExpected = turnNum;
    app.pvp.client.send({ type: 'pvp_actions', turn: turnNum, actions });
    renderBattleCommands();
    if (app.pvp.role === 'host' && app.pvp.peerActions) {
      await resolveHostPvpTurn();
    }
    return;
  }

  await playBattleStep(bs, () => app.core.battle.resolveTurn(bs, actions));
}

async function playBattleStep(bs, applyStep) {
  app.battleBusy = true;
  renderBattleCommands();
  try {
    // Capture pre-turn HP & active slots so skill VFX plays BEFORE HP drops and monster NEVER vanishes before HP hits 0!
    snapshotBattleVisualBeforeTurn(bs);
    await app.director.playTurnEvents(applyStep());
    snapshotBattleVisualBeforeTurn(bs);
    renderBattleHudPlates();

    if (bs.finished || bs.leaveTowerRequested) {
      await finishBattle(bs);
    } else {
      app.battleBusy = false;
      renderBattleCommands();
    }
  } catch (err) {
    console.error('Battle step error:', err);
    app.battleBusy = false;
    if (bs?.finished || bs?.leaveTowerRequested) await finishBattle(bs);
    else renderBattleCommands();
  }
}

function tryCompleteQuest(questId) {
  if (!app.save || !app.core.story.completeQuest(app.save, questId)) return false;
  const completed = [questId];
  app.core.story.refreshAvailableQuests(app.save, completed);
  completed.forEach(announceQuestCompletion);
  return true;
}

function announceQuestCompletion(questId) {
  const q = app.core.registry.questsById.get(questId);
  const crest = (app.core.registry.raw.quests.soul_crests || []).find((c) => c.quest_id === questId);
  const progress = app.core.story.getCrestProgress(app.save);
  app.crestBonuses = progress.bonuses;
  app.sound.playSfx('sfx_level_up');
  const titleUnlocked = crest && progress.master ? ' · ปลดล็อก Grand Soul-Binder' : '';
  showToast(crest ? `ได้รับ${crest.name} · ${crest.blessing}${titleUnlocked}` : `🏆 สำเร็จภารกิจ: ${q.title}!`);
  if (app.trackedQuestId === questId) {
    const active = app.save.quests.active_quest_ids;
    app.trackedQuestId = active.find((id) => app.core.registry.questsById.get(id)?.quest_type === 'main') || active[0] || null;
  }
  refreshOverworldHud();
  refreshQuestGuideHud();
}

function showVictoryExpModal(expEntries, rewardGold = 0) {
  return new Promise((resolve) => {
    app.victoryModalOpen = true;
    $('victoryGoldBadge').textContent = `💰 +${Number(rewardGold || 0).toLocaleString()} G`;
    const list = $('victoryExpList');
    list.innerHTML = expEntries.map((e, i) => {
      const lvBadge = e.leveledUp
        ? `<span style="background:#854d0e;border:1px solid #fde047;color:#fef08a;padding:1px 7px;border-radius:99px;font-size:11px;font-weight:900;">🎉 LEVEL UP! Lv.${e.startLevel} → Lv.${e.endLevel}</span>`
        : `<span style="color:#cbd5e1;font-size:12px;font-weight:800;">Lv.${e.endLevel}</span>`;
      return `
        <div style="background:#0f172a;border:1.5px solid ${e.leveledUp ? '#facc15' : '#334155'};border-radius:10px;padding:10px;display:flex;align-items:center;gap:12px;">
          <canvas id="vicMon_${i}" width="56" height="56" style="width:52px;height:52px;background:#070c18;border:1px solid #1e293b;border-radius:8px;flex-shrink:0;"></canvas>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <b style="color:#f8fafc;font-size:13.5px;">${e.is_shiny ? '✨ ' : ''}${escapeHtml(e.name)}</b>
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="color:#38bdf8;font-weight:900;font-size:12.5px;">+${Number(e.totalExpGained).toLocaleString()} EXP</span>
                ${lvBadge}
              </div>
            </div>
            <div style="margin-top:6px;">
              <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#7dd3fc;margin-bottom:3px;">
                <span>EXP ${Number(e.expInLevel).toLocaleString()} / ${Number(e.expForLevel).toLocaleString()}</span>
                <span id="vicPct_${i}">${Math.round(e.startPct)}%</span>
              </div>
              <div style="width:100%;height:9px;background:#070c18;border:1px solid #1e3a5f;border-radius:999px;overflow:hidden;">
                <div id="vicBar_${i}" style="width:${e.startPct.toFixed(1)}%;height:100%;background:linear-gradient(90deg,#0284c7,#38bdf8,#7dd3fc);box-shadow:0 0 8px #38bdf8aa;transition:width 0.65s cubic-bezier(.22,.9,.36,1);"></div>
              </div>
            </div>
          </div>
        </div>`;
    }).join('');

    // Draw transparent monster sprites & smoothly animate each EXP bar (with 100% -> 0% wrap on Level-Up!)
    expEntries.forEach((e, i) => {
      const drawSpr = () => {
        const mc = getTransparentMonsterCanvas(e.species_id, e.stage, e.is_shiny);
        const cv = $(`vicMon_${i}`);
        if (cv && mc.ready && mc.canvas) {
          const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
          g.clearRect(0, 0, 56, 56); g.drawImage(mc.canvas, 0, 0, 56, 56);
        } else if (cv) setTimeout(drawSpr, 90);
      };
      drawSpr();

      setTimeout(() => {
        const bar = $(`vicBar_${i}`);
        const pctEl = $(`vicPct_${i}`);
        if (!bar) return;
        if (e.leveledUp) {
          bar.style.width = '100%';
          if (pctEl) pctEl.textContent = '100% 🎉';
          setTimeout(() => {
            if (!$(`vicBar_${i}`)) return;
            bar.style.transition = 'none';
            bar.style.width = '0%';
            void bar.offsetWidth;
            bar.style.transition = 'width 0.55s cubic-bezier(.22,.9,.36,1)';
            bar.style.width = `${e.endPct.toFixed(1)}%`;
            if (pctEl) pctEl.textContent = `${Math.round(e.endPct)}%`;
          }, 700);
        } else {
          bar.style.width = `${e.endPct.toFixed(1)}%`;
          if (pctEl) pctEl.textContent = `${Math.round(e.endPct)}%`;
        }
      }, 140);
    });

    const closeModal = () => {
      if (!app.victoryModalOpen) return;
      app.victoryModalOpen = false;
      $('victoryExpModal').classList.remove('open');
      $('btnCloseVictoryExp').onclick = null;
      app._closeVictoryModal = null;
      resolve();
    };
    app._closeVictoryModal = closeModal;
    $('btnCloseVictoryExp').onclick = closeModal;
    $('victoryExpModal').classList.add('open');
  });
}

function promptMoveReplaceModal(monster, newSkillId) {
  return new Promise((resolve) => {
    const newSk = app.core.registry.skillsById.get(newSkillId);
    if (!monster || !newSk || (monster.moves || []).some((m) => m.skill_id === newSkillId)) {
      return resolve(false);
    }
    if ((monster.moves || []).length < 4) {
      app.core.progression.replaceMonsterMove(monster, -1, newSkillId);
      showToast(`✨ เรียนรู้ท่าใหม่ ${newSk.name_th || newSk.name} แล้ว!`);
      return resolve(true);
    }

    const st = app.core.registry.getStageInfo(monster.species_id, monster.stage);
    const monName = monster.nickname || (st ? st.name : `#${monster.species_id}`);
    const catTh = { Physical: 'กายภาพ', Special: 'เวท', Status: 'สถานะ' };

    $('mlTitle').textContent = `✨ ${monName} (Lv.${monster.level}) กำลังเรียนรู้ท่าใหม่!`;
    $('mlSubtitle').textContent = 'สกิลครบ 4 ท่าแล้ว — แตะเลือกท่าเดิมที่ต้องการแทนที่ หรือกดข้าม (สลับคืนได้ทีหลังในหน้าทีมอสูร)';

    const drawSpr = () => {
      const mc = getTransparentMonsterCanvas(monster.species_id, monster.stage, monster.is_shiny);
      const cv = $('mlMonCanvas');
      if (cv && mc.ready && mc.canvas) {
        const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, 52, 52); g.drawImage(mc.canvas, 0, 0, 52, 52);
      } else if (cv && $('moveLearnModal').classList.contains('open')) {
        setTimeout(drawSpr, 90);
      }
    };

    const renderSkillCardContent = (sk, ppStr, isNew) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <span style="font-weight:900;font-size:12.5px;color:${isNew ? '#fef08a' : '#f8fafc'};">${isNew ? '🆕 ' : ''}${escapeHtml(sk.name_th || sk.name)}</span>
        <span style="font-family:ui-monospace,monospace;font-size:10.5px;color:#7dd3fc;">PP ${ppStr}</span>
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:3px;font-size:10px;">
        <span style="background:#1e293b;border:1px solid #475569;color:#e2e8f0;padding:1px 5px;border-radius:4px;font-weight:700;">${escapeHtml(sk.element_id || 'Neutral')}</span>
        <span style="color:#cbd5e1;">${catTh[sk.category] || sk.category}</span>
        <span style="color:#fde047;">พลัง <b>${sk.power > 0 ? sk.power : '—'}</b></span>
        <span style="color:#94a3b8;">แม่นยำ <b>${sk.accuracy || 100}%</b></span>
        ${sk.tribe_bane ? `<span style="background:#7f1d1d;color:#fecaca;padding:0px 4px;border-radius:4px;font-weight:800;">⚔️ ${escapeHtml(sk.tribe_bane)}</span>` : ''}
        ${sk.status_effect ? `<span style="background:#4c1d95;color:#e9d5ff;padding:0px 4px;border-radius:4px;">⚡ ${escapeHtml(sk.status_effect)}</span>` : ''}
      </div>
      ${sk.description ? `<div style="font-size:10px;color:#94a3b8;margin-top:3px;line-height:1.35;">${escapeHtml(sk.description)}</div>` : ''}
    `;

    $('mlNewMoveBox').innerHTML = `
      <div style="background:linear-gradient(135deg, rgba(133,77,14,0.35), #0f172a);border:2px solid #fde047;border-radius:10px;padding:9px 11px;">
        ${renderSkillCardContent(newSk, `${newSk.pp}/${newSk.pp}`, true)}
      </div>`;

    const grid = $('mlCurrentGrid');
    grid.innerHTML = (monster.moves || []).map((mv, idx) => {
      const sk = app.core.registry.skillsById.get(mv.skill_id);
      if (!sk) return '';
      return `
        <button data-ml-replace="${idx}" style="text-align:left;background:#0f172a;border:1.5px solid #475569;border-radius:9px;padding:8px 9px;cursor:pointer;color:#f8fafc;">
          ${renderSkillCardContent(sk, `${mv.pp}/${mv.max_pp}`, false)}
          <div style="margin-top:5px;font-size:10px;color:#fbbf24;font-weight:800;">🔄 แตะเพื่อแทนที่ท่านี้</div>
        </button>`;
    }).join('');

    app.victoryModalOpen = true;
    const finish = (replaced) => {
      app.victoryModalOpen = false;
      app._closeMoveLearnModal = null;
      $('moveLearnModal').classList.remove('open');
      resolve(replaced);
    };
    app._closeMoveLearnModal = () => finish(false);

    grid.querySelectorAll('[data-ml-replace]').forEach((btn) => {
      btn.onclick = () => {
        const slot = Number(btn.dataset.mlReplace);
        const res = app.core.progression.replaceMonsterMove(monster, slot, newSkillId);
        if (res.ok) {
          app.sound.playSfx('sfx_level_up');
          const oldNm = res.oldSkill ? (res.oldSkill.name_th || res.oldSkill.name) : 'ท่าเดิม';
          showToast(`✨ ${monName} ลืม ${oldNm} และเรียนรู้ ${newSk.name_th || newSk.name}!`);
        }
        finish(true);
      };
    });
    $('btnSkipMoveLearn').onclick = () => {
      app.sound.playSfx('sfx_ui_cancel');
      showToast(`เก็บ 4 ท่าเดิมของ ${monName} ไว้ (สลับท่าใหม่ได้ในหน้าทีมอสูร)`);
      finish(false);
    };

    $('moveLearnModal').classList.add('open');
    drawSpr();
  });
}

async function runEvolutionSequence(monster, rule, consumedItemId = null) {
  if (!monster || !rule) return;
  if (consumedItemId && !app.core.progression.consumeItem(app.save, consumedItemId, 1)) {
    showToast('⚠️ ไอเทมวิวัฒนาการไม่เพียงพอ');
    return;
  }
  const oldStage = monster.stage;
  const oldInfo = app.core.registry.getStageInfo(monster.species_id, oldStage);
  const oldName = monster.nickname || (oldInfo ? oldInfo.name : `#${monster.species_id}`);
  const res = app.core.progression.evolveMonster(monster, rule);
  if (!res) return;
  const newInfo = app.core.registry.getStageInfo(monster.species_id, monster.stage);
  const newName = monster.nickname || (newInfo ? newInfo.name : res.to_name || `Stage ${monster.stage}`);

  app.victoryModalOpen = true; // Pause Overworld movement cleanly during Evolution Cutscene!
  clearInputState();
  await playEvolutionCutscene({
    speciesId: monster.species_id,
    oldStage,
    newStage: monster.stage,
    oldName,
    newName,
    isShiny: monster.is_shiny,
    statDelta: res.statDelta,
    unlockedMoves: res.unlockedMoves || [],
    sound: app.sound,
  });
  app.victoryModalOpen = false;
  clearInputState();
  refreshOverworldHud();
  showToast(`✨ ${oldName} วิวัฒนาการเป็น ${newName} แล้ว!`);

  // Prompt move replacement if evolution unlocked new moves while all 4 slots were full!
  for (const sid of (res.pendingMovePrompts || [])) {
    await promptMoveReplaceModal(monster, sid);
  }
}

async function finishBattle(bs) {
  if (app.battleState !== bs) return;
  let expSummaryList = [];
  let earnedGold = 0;
  let endingUnlocked = false;

  if (bs.battleMeta?.towerFloor) {
    const floorNumber = bs.battleMeta.towerFloor;
    if (bs.winner === 'player') {
      const next = structuredClone(app.save);
      if (bs.battleMeta.towerEndless) {
        const res = recordEndlessTowerWin(next, floorNumber, app.core.progression);
        if (res) {
          const gpRes = addGuildPoints(next, res.gp);
          recordAchievementBattle(next, bs);
          recordBountyEvent(next, 'tower_win', { floor: floorNumber }, app.core.registry);
          if (persistSaveChange(next)) {
            const itemName = res.rewardItem && app.core.registry.itemsById.get(res.rewardItem.item)?.name_th;
            const itemTxt = res.rewardItem ? ` · ${itemName || res.rewardItem.item} ×${res.rewardItem.quantity}` : '';
            const eggDrop = res.isBoss && Math.random() < 0.05 ? grantSoulEgg(app.save, 'dragon_egg', app.core.registry) : null;
            if (eggDrop?.ok) persistSaveChange(app.save);
            showToast(`🌀 ผ่านโหมดไร้สิ้นสุด ชั้น ${floorNumber}! +${res.gold.toLocaleString()} G · +${res.gp} GP${itemTxt}${eggDrop?.ok ? ` · ได้ ${eggDrop.egg.name}!` : ''}`);
            if (gpRes.rankedUp) showToast(`🏅 เลื่อนแรงก์สมาคมเป็น「${gpRes.rank.rank} · ${gpRes.rank.title}」!`);
          }
        }
      } else {
        const result = recordTowerWin(next, floorNumber, app.core.progression);
        if (result) {
          recordAchievementBattle(next, bs);
          recordBountyEvent(next, 'tower_win', { floor: floorNumber }, app.core.registry);
          if (persistSaveChange(next)) {
            const { reward } = result;
            const itemName = reward && app.core.registry.itemsById.get(reward.item)?.name_th;
            const rewardText = reward ? ` · ได้ ${reward.gold.toLocaleString()} G และ ${itemName || reward.item} ×${reward.quantity}` : '';
            showToast(`${result.complete ? '🏆 พิชิตหอคอยพันธสัญญา' : 'ผ่านชั้น'} ${floorNumber}/${TOWER_SIZE}${rewardText}`);
          }
        }
      }
    } else if (!bs.leaveTowerRequested) {
      showToast(`ลองชั้น ${floorNumber} อีกครั้งได้ที่เสาเวทมนตร์`);
    }
  } else if (bs.battleMeta?.rescueQuestId) {
    if (bs.winner === 'player') {
      if (markRescueSafe(bs.battleMeta.rescueQuestId)) showToast('ช่วยอสูรสำเร็จแล้ว กลับไปรายงานที่กระดานสำรวจ');
    } else {
      showToast('ภารกิจกู้ภัยยังไม่สำเร็จ กลับมาลองใหม่หรือเลือกใช้ยารักษาได้');
    }
  } else if (bs.battleMeta?.isPvp) {
    cleanupLivePvpSession();
    const oppName = bs.battleMeta.pvpOpponentName || 'เพื่อน';
    if (bs.winner === 'player') {
      app.sound.playBgm('bgm_victory_fanfare');
      showToast(`🏆 ชนะศึก PvP กับ ${oppName}! (ทีมหลักไม่เสีย HP)`);
    } else {
      showToast(`⚔️ จบศึก PvP กับ ${oppName} — ปรับแผนแล้วท้าดวลใหม่ได้เลย!`);
    }
  } else if (bs.battleMeta?.practice) {
    showToast('จบการฝึกแล้ว กลับมาลองท่าใหม่ได้ที่ลานฝึก');
  } else if (bs.winner === 'captured' && bs.capturedMonster) {
    bs.capturedMonster.caught_zone_id = bs.zoneId;
    const dest = app.core.progression.addMonsterToRoster(app.save, bs.capturedMonster);
    showToast(dest.destination === 'party' ? '🐾 เข้าร่วมทีมหลักแล้ว!' : '📚 ทีมเต็ม — เก็บเข้าสมุดพันธสัญญาแล้ว!');
    app.core.story.recordCapture(app.save, bs.capturedMonster, bs.zoneId, bs.encounterMethod);
    if (app.trackedHunt && String(app.trackedHunt.speciesId) === String(bs.capturedMonster.species_id)) {
      const doneName = app.trackedHunt.speciesName || `#${bs.capturedMonster.species_id}`;
      app.trackedHunt = null;
      refreshQuestGuideHud();
      showToast(`🎉 จับ ${doneName} ตามเป้าหมายสำเร็จแล้ว!`);
    }
    tryCompleteQuest('mq_a1_03_binding');
    const readyB = recordBountyEvent(app.save, 'capture', { zoneId: bs.zoneId }, app.core.registry);
    if (readyB.length) showToast(`📜 สัญญาล่าค่าหัวสำเร็จแล้ว! แวะรับรางวัลที่กระดานคลาร่า`);
  } else if (bs.winner === 'player') {
    recordAchievementBattle(app.save, bs);
    app.sound.playBgm('bgm_victory_fanfare');
    earnedGold = bs.earnedGold || 0;
    if (earnedGold > 0) app.save.player.gold += earnedGold;
    if (bs.expSummary) expSummaryList = Object.values(bs.expSummary);
    const readyB = recordBountyEvent(app.save, 'battle_win', { zoneId: bs.zoneId }, app.core.registry);
    if (readyB.length) showToast(`📜 สัญญาล่าค่าหัวสำเร็จแล้ว! แวะรับรางวัลที่กระดานคลาร่า`);
    if (!bs.isWild && bs.battleMeta && bs.battleMeta.npcDef) {
      const { battle_id: bid, reward_items: rewards } = bs.battleMeta.npcDef;
      const firstMythicWin = bid.startsWith('battle_crest_rematch_') && !app.save.world.defeated_battles.includes(bid);
      const { completed } = app.core.story.onBattleWon(app.save, bid);
      if (firstMythicWin) {
        for (const item of rewards) app.core.progression.addItem(app.save, item, 1);
      }
      if (bid === 'battle_epilogue_rift_sovereign') {
        const gpRes = addGuildPoints(app.save, 120);
        showToast(`👑 พิชิตจักรพรรดิแห่งรอยแยก! +120 GP${gpRes.rankedUp ? ` · เลื่อนแรงก์เป็น ${gpRes.rank.rank}!` : ''}`);
      }
      completed.forEach(announceQuestCompletion);
      endingUnlocked = completed.includes('mq_a4_03_final_malkor');
    }
    if ((bs.winner === 'player' || bs.winner === 'captured') && !bs.battleMeta?.isPvp && !bs.battleMeta?.practice) {
      const relicB = getRelicBonuses(app.save);
      const lunarB = getLunarBonuses(app.save, relicB.lunarBonusMult);
      if (relicB.postBattleHealFrac > 0) {
        for (const pm of (app.save.party || [])) {
          if (pm && (pm.current_hp || 0) > 0) {
            const st = app.core.progression.calculateStats(pm);
            pm.current_hp = Math.min(st.hp, pm.current_hp + Math.max(1, Math.round(st.hp * relicB.postBattleHealFrac)));
          }
        }
      }
      let bonusSoul = 0;
      if (bs.isWild && lunarB.wildSoulBonus > 0) bonusSoul += lunarB.wildSoulBonus;
      if (!bs.isWild && bs.winner === 'player' && relicB.trainerSoulBonus > 0) bonusSoul += relicB.trainerSoulBonus;
      if (bonusSoul > 0) {
        app.save.soul_essence = Number(app.save.soul_essence || 0) + bonusSoul;
        showToast(`✨ ได้รับ +${bonusSoul} Soul เพิ่มเติม${lunarB.event?.id === 'blood_moon' && bs.isWild ? ' (คืนจันทราสีเลือด)' : ' (โคมเก็บวิญญาณ)'}!`);
      }
    }
  } else if (bs.winner === 'enemy') {
    const pen = app.core.progression.applyDefeatPenalty(app.save);
    showToast(`🌑 ถอยกลับเมืองชายแดนเพื่อรักษาทีม (-${pen.goldLost.toLocaleString()} G)`);
    app.save.world.current_zone_id = 'zone_border_town';
    app.save.world.x = 26;
    app.save.world.y = 20;
    await app.core.world.enterZone(app.save, 'zone_border_town', 26, 20, 'down');
    app.owRenderer.snapPartnerToHero(26, 20);
  }

  if (bs.isWild && bs.encounterMethod === 'static_legendary') {
    const speciesId = bs.teams.enemy[0]?.species_id;
    const { completed } = app.core.story.recordStaticLegendaryResult(app.save, bs.zoneId, speciesId, bs.winner);
    completed.forEach(announceQuestCompletion);
  } else if (bs.isWild && !bs.battleMeta?.practice && !bs.battleMeta?.towerFloor) {
    const chainRes = recordWildHuntResult(app.save, bs.zoneId, bs.winner);
    if (chainRes.count > 0) {
      const readyC = recordBountyEvent(app.save, 'hunt_chain', { streak: chainRes.count }, app.core.registry);
      if (readyC.length) showToast(`📜 สัญญา Hunt Chain สำเร็จแล้ว! แวะรับรางวัลที่กระดานคลาร่า`);
    }
    if (chainRes.tierUp) {
      showToast(`🔥 Hunt Chain ×${chainRes.count} (${chainRes.label})! EXP/ทอง +${Math.round((chainRes.expMult - 1) * 100)}% · โอกาส IV สูง/Shiny เพิ่ม!`);
    } else if (chainRes.reset && chainRes.prevCount >= 5) {
      showToast(`💨 Hunt Chain ×${chainRes.prevCount} สิ้นสุดลง`);
    }
    if ((bs.winner === 'player' || bs.winner === 'captured') && bs.battleMeta?.isRiftOutbreak) {
      recordBountyEvent(app.save, 'rift_encounter', { zoneId: bs.zoneId }, app.core.registry);
      const riftRes = recordRiftProgress(app.save, bs.zoneId, Boolean(bs.battleMeta.isRiftAlpha), app.core.progression);
      if (riftRes?.alphaDrop) {
        addGuildPoints(app.save, riftRes.alphaDrop.gp);
        const dropName = app.core.registry.itemsById.get(riftRes.alphaDrop.item_id)?.name_th || riftRes.alphaDrop.item_id;
        showToast(`🌀 ปราบอสูรอัลฟ่าแห่งรอยแยก! ได้ ${dropName} ×1 · +${riftRes.alphaDrop.gold} G · +${riftRes.alphaDrop.gp} GP`);
      }
      if (riftRes?.stabilized && riftRes.clearReward) {
        const gpRes = addGuildPoints(app.save, riftRes.clearReward.gp);
        const eggDrop = Math.random() < 0.08 ? grantSoulEgg(app.save, 'rift_egg', app.core.registry) : null;
        showToast(`✨ ผนึกรอยแยกวันนี้สำเร็จ! +${riftRes.clearReward.gold} G · +${riftRes.clearReward.gp} GP · 🪵×1 🪨×1${eggDrop?.ok ? ` · ได้ ${eggDrop.egg.name}!` : ''}${gpRes.rankedUp ? ` · เลื่อนแรงก์เป็น ${gpRes.rank.rank}!` : ''}`);
      }
    }
  }

  // Show Post-Battle Animated EXP Summary Modal when player won & earned EXP!
  if (expSummaryList.length > 0) {
    await showVictoryExpModal(expSummaryList, earnedGold);
  }

  // Trigger Full-Screen Evolution Cutscene automatically for any party monster ready to evolve!
  const pendingEvos = (bs && Array.isArray(bs.pendingEvolutions)) ? bs.pendingEvolutions : [];
  for (const pev of pendingEvos) {
    if (pev && pev.monster && pev.rule && pev.monster.stage === Number(pev.rule.from_stage)) {
      await runEvolutionSequence(pev.monster, pev.rule, null);
    }
  }

  // Trigger Move Replacement Modal for any party monster that leveled up & unlocked a 5th+ skill!
  const pendingMoves = (bs && Array.isArray(bs.pendingMoveLearns)) ? bs.pendingMoveLearns : [];
  for (const pm of pendingMoves) {
    if (pm && pm.monster && pm.skillId) {
      await promptMoveReplaceModal(pm.monster, pm.skillId);
    }
  }

  app.battleState = null;
  app.battleVisual = null;
  app.battleBusy = false;
  app.menuOpen = false;
  app.shopOpen = false;
  closeOverworldDialog();
  clearInputState();
  setScreen('overworld');
  if (bs.leaveTowerRequested) {
    await leaveTower();
    return;
  }
  playZoneBgm(app.save.world.current_zone_id);
  refreshOverworldHud();
  refreshQuestGuideHud();
  if (endingUnlocked) openEndingChoice();
}

function openEndingChoice() {
  const choose = (ending, message) => {
    app.save.quests.story_flags.ending_choice = ending;
    openOverworldDialog('ชะตาแห่งวัลโดเรีย', message);
  };
  openOverworldDialog('ชะตาแห่งวัลโดเรีย', 'เมื่อมัลคอร์พ่ายแพ้ เจ้าจะจัดการกับพลังมานาอย่างไร?', [
    { label: 'ผนึกมานาตลอดกาล', onClick: () => choose('seal_eternal', 'เสาหลักปิดผนึกพลังมานาอีกครั้ง') },
    { label: 'หลอมรวมพันธสัญญาใหม่', onClick: () => choose('new_covenant', 'มานาไหลกลับคืนสู่แผ่นดิน พันธสัญญาใหม่ได้เริ่มต้นขึ้น') },
  ]);
}

const GIANT_ANIMAL_RE = /ช้าง|วาฬ|แมมมอธ|หมี|แรด|ฮิปโป|กอริลลา|ไททัน|ยักษ์|กระทิง|ควาย|ฉลาม|หมึกยักษ์|จระเข้|เต่า|โกเลม|มังกร|ไวเวิร์น|บาซิลิสก์|ไฮดรา|เลวีอาธาน|กริฟฟิน|ฟีนิกซ์|ป้อมปราการ|มหานาวา|เทวรูป|ทูตสวรรค์|ออโตมาตอน/;
const SMALL_ANIMAL_RE = /ผึ้ง|มด|ผีเสื้อ|ด้วง|ตั๊กแตน|แมงป่อง|แมงมุม|กบ|คางคก|หนู|กระรอก|กระต่าย|นกกระจอก|นกฮัมมิ่ง|ค้างคาว|ปู|กุ้ง|ม้าน้ำ|จิ้งจก|ตุ๊กแก|เม่น|พังพอน|แมว|หิ่งห้อย|แมลง|ตะเกียง|ผลึก|โดรน|ลูกตุ้ม|แม่เหล็ก/;

function getBattleMonsterScale(mon, isDoubles) {
  if (!mon) return 1.0;
  const st = Math.max(1, Number(mon.stage || 1));

  // 1. Dragons: colossal progressive scale (Stage 3 towers near HP bar!)
  if (mon.tribe === 'Dragon') {
    if (st >= 3) return isDoubles ? 1.55 : 1.95;
    if (st === 2) return isDoubles ? 1.22 : 1.45;
    return isDoubles ? 0.95 : 1.00;
  }

  // 2. Legendaries: imposing apex presence
  if (mon.rarity === 'Legendary') {
    return isDoubles ? 1.32 : 1.58;
  }

  // 3. Natural size class by base_animal & tribe + evolution stage (floor >= 0.82 so details stay crisp!)
  const sp = app.core?.registry?.monstersById?.get(mon.species_id);
  const animal = String(sp?.base_animal || '');
  const isGiant = mon.tribe === 'Wyrm' || GIANT_ANIMAL_RE.test(animal);
  const isSmall = !isGiant && (mon.tribe === 'Insectoid' || SMALL_ANIMAL_RE.test(animal));

  const table = isGiant
    ? [0.96, 1.12, 1.28, 1.44, 1.58]
    : (isSmall
      ? [0.82, 0.92, 1.04, 1.16, 1.28]
      : [0.88, 1.00, 1.14, 1.28, 1.42]);

  const rawScale = table[Math.min(table.length - 1, st - 1)];
  if (!isDoubles) return rawScale;
  return rawScale > 1 ? +(1 + (rawScale - 1) * 0.62).toFixed(2) : Math.max(0.82, rawScale);
}

function renderBattleCanvasFrame(dt, t) {
  const cv = $('battleCanvas');
  const ctx = cv.getContext('2d');
  const bs = app.battleState;
  if (!bs) return;

  ctx.save();
  // Camera screen shake from BattleVfxEngine
  if (app.vfx.shakeTime > 0) {
    const sx = (Math.random() - 0.5) * app.vfx.shakeMag * 2;
    const sy = (Math.random() - 0.5) * app.vfx.shakeMag * 2;
    ctx.translate(sx, sy);
  }

  // 1. Zone-Matched Battle Arena Backdrop (30 Zones + Day/Night + 7 Surfaces!)
  const arenaCfg = bs.arena || app.core.registry.resolveBattleArena(bs.zoneId);
  const sceneX = (cv.width - BATTLE_SCENE_WIDTH) / 2;
  const sceneY = (cv.height - BATTLE_SCENE_HEIGHT) / 2;
  renderBattleArena(ctx, cv.width, cv.height, arenaCfg, t, {
    enemyPos: { x: 750 + sceneX, y: 235 + sceneY },
    playerPos: { x: 280 + sceneX, y: 365 + sceneY },
  });
  app.vfx.renderDomainBackdrop(t);
  ctx.translate(sceneX, sceneY);

  const spdMult = app.director ? app.director.getSpeedMult() : 1;
  const bdt = Math.min(0.12, dt * spdMult);

  // Decay lunge / hit flash & advance dramatic battle entrance slide-in!
  app.battleAnim.playerLunge = Math.max(0, app.battleAnim.playerLunge - bdt * 5);
  app.battleAnim.enemyLunge = Math.max(0, app.battleAnim.enemyLunge - bdt * 5);
  app.battleAnim.playerFlash = Math.max(0, app.battleAnim.playerFlash - bdt * 4);
  app.battleAnim.enemyFlash = Math.max(0, app.battleAnim.enemyFlash - bdt * 4);
  app.battleAnim.introProgress = Math.min(1, (app.battleAnim.introProgress ?? 1) + bdt / 0.58);
  const introSlide = Math.pow(1 - app.battleAnim.introProgress, 3); // Smooth cubic ease-out!
  if (app.battleAnim.summonAge >= 0 && Number.isFinite(app.battleAnim.summonAge)) {
    app.battleAnim.summonAge += bdt;
  }


  // Smoothly interpolate staged HP bars, glowing EXP bars & post-0-HP faint drop animations!
  let hudDirty = false;
  if (app.battleVisual) {
    for (const v of app.battleVisual.byUid.values()) {
      if (v.hp !== v.targetHp) {
        const step = Math.max(12, v.drainRate || 40) * bdt;
        if (v.hp > v.targetHp) v.hp = Math.max(v.targetHp, v.hp - step);
        else v.hp = Math.min(v.targetHp, v.hp + step);
        hudDirty = true;
      }
      if (v.expPct !== undefined && v.targetExpPct !== undefined && v.expPct !== v.targetExpPct) {
        const estep = Math.max(22, v.expRate || 65) * bdt;
        v.expPct = Math.min(v.targetExpPct, v.expPct + estep);
        if (v.expPct >= 100 && v.expPendingWrapPct !== null) {
          v.expPct = 0;
          v.targetExpPct = v.expPendingWrapPct;
          v.expPendingWrapPct = null;
          if (v.pendingLevel) { v.level = v.pendingLevel; v.pendingLevel = null; }
          if (v.pendingMaxHp) { v.maxHp = v.pendingMaxHp; v.hp = v.pendingHp; v.targetHp = v.pendingHp; v.pendingMaxHp = null; }
        }
        hudDirty = true;
      }
      if (v.fainting && !v.fainted) {
        v.faintProgress = Math.min(1, v.faintProgress + bdt / 0.50);
        if (v.faintProgress >= 1) v.fainted = true;
      }
    }
    if (hudDirty) renderBattleHudPlates();
  }

  // 2. Draw Active Enemy Sprites (stays visible during skill & HP drain, drops & fades ONLY AFTER HP hits 0!)
  const enemyActiveList = app.battleVisual ? app.battleVisual.active.enemy : bs.active.enemy;
  const playerActiveList = app.battleVisual ? app.battleVisual.active.player : bs.active.player;
  const isDoubles = bs.format === '2v2' || enemyActiveList.length > 1 || playerActiveList.length > 1;
  const alivePlayersNow = !app.battleBusy && app.battleSubMenu !== 'forced-switch' ? getAliveActiveSlots(bs, 'player') : [];
  const activeCommandSlot = alivePlayersNow[app.battlePendingActions.length]?.slot ?? null;
  const isPickingTarget = !app.battleBusy && app.battleSubMenu === 'target';

  enemyActiveList.forEach((teamIdx, slot) => {
    const mon = bs.teams.enemy[teamIdx];
    if (!mon) return;
    const vis = app.battleVisual && app.battleVisual.byUid.get(mon.uid);
    if (vis ? vis.fainted : mon.hp <= 0) return;
    const fProg = vis && vis.fainting ? vis.faintProgress : 0;
    const useRestPose = introSlide > 0 || vis?.fainting || app.battleAnim.enemyLunge > 0 || app.battleAnim.enemyFlash > 0;
    const idle = getBattleIdleCanvas(mon, useRestPose ? 0 : t * 1000);
    const sprite = idle ?? getTransparentMonsterCanvas(mon.species_id, mon.stage, mon.is_shiny).canvas;
    if (!sprite) return;
    const basePos = getBattleSlotCoords('enemy', slot, isDoubles);
    const ex = basePos.x - app.battleAnim.enemyLunge * 28 + introSlide * 240;
    const ey = basePos.y + (fProg > 0 ? fProg * 72 : idle ? 0 : Math.sin(t * 3.6 + slot) * 4);
    ctx.save();
    let alpha = Math.max(0, 1 - fProg);
    if (fProg === 0 && app.battleAnim.enemyFlash > 0 && Math.floor(t * 30) % 2 === 0) alpha *= 0.35;
    ctx.globalAlpha = alpha;
    const baseSz = isDoubles ? 156 : 172;
    const monScale = getBattleMonsterScale(mon, isDoubles);
    const sprSz = Math.round(baseSz * monScale);
    const footLift = Math.round((sprSz - baseSz) * 0.16);
    const stars = getAwakenStars(mon.instance || mon);
    if (stars > 0 && fProg === 0) {
      renderAwakenStarAura(ctx, ex, ey + sprSz * 0.36 - footLift, sprSz, sprSz, stars, t, 'back');
    }
    if (idle) ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, ex - sprSz / 2, ey - sprSz / 2 - footLift, sprSz, sprSz);
    if (stars > 0 && fProg === 0) {
      renderAwakenStarAura(ctx, ex, ey + sprSz * 0.36 - footLift, sprSz, sprSz, stars, t, 'front');
    }

    // 2v2 Target Selection Crosshair & [1]/[2] Marker!
    if (isDoubles && fProg === 0 && mon.hp > 0) {
      const focused = isPickingTarget && (app.battleHoverTargetSlot === slot || app.battleHoverTargetSlot === null);
      if (isPickingTarget) {
        const pulse = 54 + Math.sin(t * 8 + slot) * 6;
        ctx.strokeStyle = app.battleHoverTargetSlot === slot ? '#fde047' : '#fb923c';
        ctx.lineWidth = app.battleHoverTargetSlot === slot ? 3.2 : 2;
        ctx.beginPath();
        ctx.ellipse(ex, ey + 46, pulse, pulse * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isPickingTarget || focused) {
        const badgeY = ey - sprSz / 2 - 8 + Math.sin(t * 6 + slot) * 3;
        ctx.fillStyle = app.battleHoverTargetSlot === slot ? '#ca8a04' : 'rgba(15,23,42,0.92)';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(ex - 22, badgeY - 11, 44, 20, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef9c3';
        ctx.font = '900 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(slot === 0 ? '🎯 1' : '🎯 2', ex, badgeY - 1);
      }
    }
    ctx.restore();
  });

  // 3. Draw Active Player Sprites (with glowing active-command ring in 2v2 so you know which ally is acting!)
  playerActiveList.forEach((teamIdx, slot) => {
    const mon = bs.teams.player[teamIdx];
    if (!mon) return;
    const vis = app.battleVisual && app.battleVisual.byUid.get(mon.uid);
    if (vis ? vis.fainted : mon.hp <= 0) return;
    const fProg = vis && vis.fainting ? vis.faintProgress : 0;
    const summon = pactSummonPose(app.battleAnim.summonAge, slot);
    const useRestPose = summon.active || vis?.fainting || app.battleAnim.playerLunge > 0 || app.battleAnim.playerFlash > 0;
    const idle = getBattleIdleCanvas(mon, useRestPose ? 0 : t * 1000);
    const sprite = idle ?? getTransparentMonsterCanvas(mon.species_id, mon.stage, mon.is_shiny).canvas;
    const basePos = getBattleSlotCoords('player', slot, isDoubles);
    const px = basePos.x + app.battleAnim.playerLunge * 28;
    const py = basePos.y + (fProg > 0 ? fProg * 72 : idle || summon.active ? 0 : Math.sin(t * 3.2 + 1 + slot) * 4);
    const baseSz = isDoubles ? 166 : 184;
    const monScale = getBattleMonsterScale(mon, isDoubles);
    const sprSz = Math.round(baseSz * monScale);
    const footLift = Math.round((sprSz - baseSz) * 0.16);
    const feet = sprSz * 0.36 - footLift;
    const primaryElement = mon.elements?.[0];
    if (summon.active) drawPactSummon(ctx, px, py + feet, sprSz, summon, primaryElement, 'back');
    ctx.save();
    // Highlight the currently commanded ally in 2v2!
    if (isDoubles && !app.battleBusy && activeCommandSlot === slot && fProg === 0) {
      const ringR = 62 + Math.sin(t * 6) * 5;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(px, py + 58, ringR, ringR * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.translate(px, py + feet - summon.lift);
    ctx.scale(-summon.scale, summon.scale);
    ctx.translate(0, -feet);
    let alpha = Math.max(0, 1 - fProg) * summon.alpha;
    if (fProg === 0 && app.battleAnim.playerFlash > 0 && Math.floor(t * 30) % 2 === 0) alpha *= 0.35;
    ctx.globalAlpha = alpha;
    const stars = getAwakenStars(mon.instance || mon);
    if (stars > 0 && fProg === 0) {
      renderAwakenStarAura(ctx, 0, sprSz * 0.36 - footLift, sprSz, sprSz, stars, t, 'back');
    }
    if (idle) ctx.imageSmoothingEnabled = false;
    if (sprite && alpha > 0) ctx.drawImage(sprite, -sprSz / 2, -sprSz / 2 - footLift, sprSz, sprSz);
    if (stars > 0 && fProg === 0) {
      renderAwakenStarAura(ctx, 0, sprSz * 0.36 - footLift, sprSz, sprSz, stars, t, 'front');
    }
    ctx.restore();
    if (summon.active) drawPactSummon(ctx, px, py + feet, sprSz, summon, primaryElement, 'front');
  });

  // 4. 60 FPS Battle VFX Foreground Overlay (correct BattleVfxEngine method!)
  app.vfx.update(bdt);
  app.vfx.renderForeground(t, sceneX, sceneY);
  ctx.restore();
}

// =========================================================================
// 5. ADAPTIVE BATTERY-SMART GAME LOOP & GLOBAL INPUT BINDING
// =========================================================================
function isPowerSaverEnabled() {
  if (app.save && app.save.settings && app.save.settings.power_saver !== undefined) {
    return Boolean(app.save.settings.power_saver);
  }
  return document.documentElement.classList.contains('mobile-ui');
}

function autoSaveOnBackground() {
  if (!app.save || app.screen === 'title' || !app.core?.story) return;
  try {
    app.core.story.saveToSlot(app.save, app.activeSaveSlot || 1);
  } catch (err) {
    console.warn('Background auto-save skipped:', err);
  }
}

document.addEventListener('visibilitychange', () => {
  if (app.sound && app.sound.setPaused) app.sound.setPaused(document.hidden);
  if (document.hidden) {
    clearInputState();
    autoSaveOnBackground();
  } else {
    lastTime = performance.now();
  }
});

window.addEventListener('pagehide', () => {
  if (app.sound && app.sound.setPaused) app.sound.setPaused(true);
  clearInputState();
  autoSaveOnBackground();
});

let lastTime = performance.now();
let lastMiniDrawMs = 0;
let lastWmapDrawMs = 0;
function mainLoop(now) {
  requestAnimationFrame(mainLoop); // Always schedule next frame FIRST so loop can NEVER die!
  if (document.hidden) { lastTime = now; return; }

  // Adaptive FPS: Eco 30 FPS on mobile during exploration/idle, full 60 FPS during active Battle VFX!
  const eco = isPowerSaverEnabled();
  const inActiveVfx = Boolean(app.screen === 'battle' && (app.battleBusy || (app.vfx && (app.vfx.shakeTime > 0 || (app.vfx.particles && app.vfx.particles.length > 0) || (app.vfx.effects && app.vfx.effects.length > 0)))));
  const minFrameMs = (eco && !inActiveVfx) ? 32 : 0;
  if (minFrameMs > 0 && (now - lastTime) < minFrameMs) return;

  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const t = now / 1000;

  try {
    if (app.save && app.screen !== 'title') {
      app.playtimeAccum += dt;
      if (app.playtimeAccum >= 1) {
        const s = Math.floor(app.playtimeAccum);
        app.playtimeAccum -= s;
        app.save.playtime_seconds = (app.save.playtime_seconds || 0) + s;
      }
    }

    if (app.screen === 'overworld' && app.save && app.core.world.currentMap) {
      // Zero GPU work on Overworld when covered by Pause Menu, Shop, Workshop, Victory/Move Modal, or Cutscene!
      if (app.menuOpen || app.shopOpen || app.workshopOpen || app.victoryModalOpen || app.battleCutsceneActive) {
        return;
      }

      const questGuide = getActiveQuestGuide();

      // When full World Map modal is open, skip Overworld rendering and throttle World Map to ~10 FPS!
      if (app.worldMapOpen) {
        if (app.minimap && (now - lastWmapDrawMs) >= 100) {
          lastWmapDrawMs = now;
          app.minimap.renderWorldMapCanvas($('worldMapCanvas'), app.save, t, { full: true, guide: questGuide });
        }
        return;
      }

      const canControl = !app.dialogOpen && !app.zoneLoading;
      if (canControl && !app.core.world.player.moving) {
        let dir = null;
        if (app.codes['KeyW'] || app.codes['ArrowUp'] || app.pad.up) dir = 'up';
        else if (app.codes['KeyS'] || app.codes['ArrowDown'] || app.pad.down) dir = 'down';
        else if (app.codes['KeyA'] || app.codes['ArrowLeft'] || app.pad.left) dir = 'left';
        else if (app.codes['KeyD'] || app.codes['ArrowRight'] || app.pad.right) dir = 'right';
        if (dir) {
          const running = Boolean(app.codes['ShiftLeft'] || app.codes['ShiftRight'] || app.mobileSprint);
          app.core.world.tryMove(app.save, dir, { running, canSurf: false });
        }
      }

      const expeditionSteps = getExpedition(app.save)?.steps_left;
      const evt = app.core.world.update(dt, app.save, { clockSpeed: canControl ? 0.5 : 0, shinyOdds: app.crestBonuses.shinyOdds });
      if (expeditionSteps === 1 && getExpedition(app.save)?.steps_left === 0) {
        showToast('อสูรสำรวจกลับมาแล้ว รับอสูรและรางวัลที่กระดานสำรวจสมาคม');
      }
      if (evt && evt.type === 'warp') {
        const access = app.core.world.checkZoneAccess(app.save, evt.warp.to_zone_id);
        if (app.save.world.current_zone_id === TOWER_ZONE_ID && evt.warp.to_zone_id === 'zone_border_town') {
          leaveTower();
        } else if (!access.allowed) {
          // Gently step player back 1 tile off the warp gate so they never get stuck in a loop!
          const p = app.core.world.player;
          const back = { up:[0,1], down:[0,-1], left:[1,0], right:[-1,0] }[p.facing] || [0,0];
          const bx = p.x + back[0], by = p.y + back[1];
          if (app.core.world.canStepInto(bx, by, p.facing, false).ok) {
            p.x = bx; p.y = by; p.renderX = bx; p.renderY = by;
            app.save.world.x = bx; app.save.world.y = by;
          }
          clearInputState();
          app.sound.playSfx('sfx_ui_cancel');
          const { to_zone_id, to_x, to_y, to_facing } = evt.warp;
          const choices = access.waitFor
            ? waitForQuestTime(access.waitFor, () => transitionToZone(to_zone_id, to_x, to_y, to_facing || null))
            : null;
          openOverworldDialog(access.title || '⚠️ พื้นที่นี้อันตรายเกินไป!', access.reason, choices);
        } else {
          app.sound.playSfx('sfx_warp_door');
          transitionToZone(evt.warp.to_zone_id, evt.warp.to_x, evt.warp.to_y, evt.warp.to_facing || null);
        }
      } else if (evt && evt.type === 'wild_encounter') {
        if (evt.repelExpired) showToast('💨 ฤทธิ์ธูปไล่อสูรหมดลงแล้ว');
        startWildBattle(evt.encounter);
      } else if (evt && evt.type === 'step_complete' && canControl) {
        const { x, y } = app.core.world.player;
        if (app.core.world.getTileDef(x, y)?.flags?.includes('rustle_fx')) app.sound.playSfx('sfx_step_grass');
        refreshGroundBadge();
        if (evt.eggReady) {
          clearInputState();
          triggerSoulEggHatch();
          return;
        }
        // Update live Repel counter badge when active or prompt quick reuse when expired!
        const rBadge = $('hudRepelBadge');
        const rStepsEl = $('hudRepelSteps');
        const curR = Number((app.save.world && app.save.world.repel_steps) || 0);
        if (rBadge && rStepsEl) {
          rBadge.style.display = curR > 0 ? 'inline-block' : 'none';
          if (curR > 0) rStepsEl.textContent = curR;
        }
        if (evt.repelExpired) {
          const lastId = app.save.world.last_repel_item_id;
          const availRepels = (app.save.inventory || [])
            .filter((s) => s.qty > 0)
            .map((s) => ({ ...s, def: app.core.registry.itemsById.get(s.item_id) }))
            .filter((x) => x.def && x.def.category === 'field' && x.def.effect && x.def.effect.repel_steps);
          const pick = availRepels.find((x) => x.item_id === lastId) || availRepels[0] || null;
          if (pick) {
            clearInputState();
            openOverworldDialog(
              '💨 ธูปไล่อสูรหมดฤทธิ์แล้ว',
              `ฤทธิ์ธูปไล่อสูรหมดลงแล้ว! ต้องการจุด ${pick.def.name_th || pick.def.name} (เหลือ ×${pick.qty}) ต่อเลยไหม?`,
              [
                {
                  label: `🛡️ จุดใช้ต่อ (${pick.def.effect.repel_steps} ก้าว)`,
                  onClick: () => {
                    const res = app.core.progression.useFieldItem(app.save, pick.item_id);
                    app.sound.playSfx(res.ok ? 'sfx_ui_confirm' : 'sfx_ui_cancel');
                    showToast(res.message);
                    refreshOverworldHud();
                  },
                },
                { label: 'ไม่ใช้ต่อ', onClick: () => {} },
              ]
            );
            return;
          } else {
            showToast('💨 ฤทธิ์ธูปไล่อสูรหมดลงแล้ว!');
          }
        }
        // Seamless zero-hitch continuous stride when holding movement key!
        let holdDir = null;
        if (app.codes['KeyW'] || app.codes['ArrowUp'] || app.pad.up) holdDir = 'up';
        else if (app.codes['KeyS'] || app.codes['ArrowDown'] || app.pad.down) holdDir = 'down';
        else if (app.codes['KeyA'] || app.codes['ArrowLeft'] || app.pad.left) holdDir = 'left';
        else if (app.codes['KeyD'] || app.codes['ArrowRight'] || app.pad.right) holdDir = 'right';
        if (holdDir) {
          const running = Boolean(app.codes['ShiftLeft'] || app.codes['ShiftRight'] || app.mobileSprint);
          app.core.world.tryMove(app.save, holdDir, { running, canSurf: false });
        }
      }

      if (questGuide && evt && evt.type === 'step_complete') refreshQuestGuideHud();

      // Detect if player is facing fishable water (shows "🎣 ตกปลา" bubble on water + transforms Mobile A button!)
      let facingPrompt = null;
      if (canControl && !app.core.world.player.moving) {
        const p = app.core.world.player;
        const deltas = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
        const [ddx, ddy] = deltas[p.facing] || [0, 1];
        const fx = p.x + ddx, fy = p.y + ddy;
        const map = app.core.world.currentMap;
        const hasNpc = (map.npcs || []).some((n) => n.x === fx && n.y === fy);
        const hasChest = (map.chests || []).some((c) => c.x === fx && c.y === fy);
        if (!hasNpc && !hasChest) {
          const ft = app.core.world.getTileDef(fx, fy);
          if (ft && ft.flags && ft.flags.includes('fishable')) {
            facingPrompt = { type: 'fish', tx: fx, ty: fy };
          }
        }
      }
      const isFacingFish = Boolean(facingPrompt);
      if (app._lastFacingFish !== isFacingFish) {
        app._lastFacingFish = isFacingFish;
        const mobA = $('btnMobileA');
        if (mobA) {
          mobA.classList.toggle('fishing-ready', isFacingFish);
          mobA.innerHTML = isFacingFish ? '🎣<span>ตกปลา</span>' : 'A<span>โต้ตอบ</span>';
        }
        const padI = $('btnPadInteract');
        if (padI) padI.textContent = isFacingFish ? '🎣' : '💬';
      }

      app.owRenderer.render(app.core.world.currentMap, app.core.world.player, app.save, dt, t, questGuide, facingPrompt);

      // Render Corner Minimap at ~6 FPS (and skip completely when collapsed!) — saves ~90% minimap CPU!
      const miniBox = $('owMinimapBox');
      const miniVisible = miniBox && !miniBox.classList.contains('collapsed');
      if (app.minimap && miniVisible && ((now - lastMiniDrawMs) >= 165 || (evt && evt.type === 'step_complete'))) {
        lastMiniDrawMs = now;
        const miniCv = $('owMinimapCanvas');
        if (app.minimapMode === 'world') {
          app.minimap.renderWorldMapCanvas(miniCv, app.save, t, { full: false, guide: questGuide });
        } else {
          app.minimap.renderLocalMinimap(miniCv, app.core.world.currentMap, app.core.world.player, app.save, t, questGuide);
        }
      }
    } else if (app.screen === 'battle' && app.battleState) {
      if (!app.victoryModalOpen) {
        renderBattleCanvasFrame(dt, t);
      }
    }
  } catch (err) {
    console.error('Main loop frame error:', err);
  }
}

function bindGlobalEvents() {
  // Browsers require a user gesture before title audio can start.
  const unlockTitleAudio = () => {
    if (app.screen !== 'title') return;
    window.removeEventListener('pointerdown', unlockTitleAudio, true);
    window.removeEventListener('keydown', unlockTitleAudio, true);
    app.sound.playBgm('bgm_title');
  };
  window.addEventListener('pointerdown', unlockTitleAudio, true);
  window.addEventListener('keydown', unlockTitleAudio, true);
  // Title buttons
  $('btnContinue').onclick = async () => {
    if (app.mostRecentSlot == null) return;
    app.sound.playSfx('sfx_ui_confirm');
    const loaded = app.core.story.loadFromSlot(app.mostRecentSlot);
    if (loaded) await enterGameWithSave(loaded, app.mostRecentSlot);
  };
  $('btnNewGame').onclick = openStarterModal;
  const closeTitleModal = (id) => {
    if (!$(id).classList.contains('open')) return false;
    app.sound.playSfx('sfx_ui_back');
    $(id).classList.remove('open');
    return true;
  };
  $('btnLoadSlot').onclick = openLoadSlotModal;
  $('btnCloseLoadSlot').onclick = () => closeTitleModal('loadSlotModal');

  // === OTA Patch Update System (GitHub Pages + Android Overlay) ===
  initPatchSystem();

  // Native Android Save Import UTF-8 Base64 Callback (called by MainActivity.kt)
  window.soulboundOnAndroidImport = (base64Str) => {
    try {
      const bin = atob(base64Str);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const text = new TextDecoder('utf-8').decode(bytes);
      if (typeof window._pendingAndroidImportHandler === 'function') {
        const fn = window._pendingAndroidImportHandler;
        window._pendingAndroidImportHandler = null;
        fn(text);
      }
    } catch (err) {
      showToast('⚠️ อ่านไฟล์เซฟไม่สำเร็จ: ' + err.message);
    }
  };

  // Title Screen Import Save (.json) — lets you transfer PC <-> Mobile save immediately!
  const titleImpBtn = $('btnTitleImportSave');
  const titleImpIn = $('titleImportSaveInput');
  if (titleImpBtn && titleImpIn) {
    const handleTitleImport = async (rawText) => {
      try {
        const loaded = app.core.story.importSaveJson(rawText);
        app.core.story.saveToSlot(loaded, 1);
        $('loadSlotModal').classList.remove('open');
        showToast('⬆️ นำเข้าไฟล์เซฟสำเร็จ! กำลังเข้าสู่เกม...');
        await enterGameWithSave(loaded, 1);
      } catch (err) {
        showToast('⚠️ ไฟล์เซฟไม่ถูกต้อง: ' + err.message);
      }
    };
    titleImpBtn.onclick = () => {
      if (window.SoulboundAndroid && typeof window.SoulboundAndroid.importSaveJson === 'function') {
        window._pendingAndroidImportHandler = handleTitleImport;
        window.SoulboundAndroid.importSaveJson();
      } else {
        titleImpIn.click();
      }
    };
    titleImpIn.onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => handleTitleImport(r.result);
      r.readAsText(f);
      titleImpIn.value = '';
    };
  }
  $('btnCancelStarter').onclick = () => closeTitleModal('starterModal');
  $('btnConfirmStarter').onclick = startNewGame;

  // Overworld HUD & Minimap / World Map buttons
  const btnQh = $('btnQuickHealOw');
  if (btnQh) {
    btnQh.onclick = () => {
      if (!app.save || app.screen !== 'overworld') return;
      const res = app.core.progression.quickHealParty(app.save);
      app.sound.playSfx(res.ok ? 'sfx_heal' : 'sfx_ui_cancel');
      showToast(res.message);
      if (res.ok) refreshOverworldHud();
    };
  }
  const btnBSpd = $('btnBattleSpeed');
  if (btnBSpd) btnBSpd.onclick = cycleBattleSpeed;
  $('btnLeaveTowerBattle').onclick = requestTowerBattleExit;
  $('btnLeaveTower').onclick = leaveTower;
  const bCanvas = $('battleCanvas');
  if (bCanvas) bCanvas.onclick = () => { if (app.battleInspectorOpen) closeBattleInspector(); };
  $('btnOpenMenu').onclick = () => (app.menuOpen ? closeMenu(true) : openMenu());
  const btnPvp = $('btnOpenPvp');
  if (btnPvp) btnPvp.onclick = () => (app.pvpModalOpen ? closePvpModal() : openPvpModal());
  const btnClosePvp = $('btnClosePvp');
  if (btnClosePvp) btnClosePvp.onclick = () => closePvpModal();
  $('btnOpenWorldMap').onclick = () => (app.worldMapOpen ? closeWorldMapModal(true) : openWorldMapModal());
  $('hudZoneBtn').onclick = () => openWorldMapModal();
  const gBadge = $('hudGroundBadge');
  if (gBadge) gBadge.onclick = () => {
    openWorldMapModal();
    if (app.save && app.core && app.core.world) {
      const info = app.core.world.getStandingTileInfo(app.save);
      if (info && info.isEncounterTile && info.method) {
        refreshWorldMapDetail(app.save.world.current_zone_id, info.method);
      }
    }
  };
  $('btnMiniLocal').onclick = () => setMinimapMode('local');
  $('btnMiniWorld').onclick = () => setMinimapMode('world');
  $('btnMiniExpand').onclick = () => openWorldMapModal();
  $('owMinimapCanvas').onclick = () => openWorldMapModal();
  $('btnGuideMap').onclick = () => openWorldMapModal();
  $('btnTowerGuide').onclick = () => {
    app.trackedQuestId = TOWER_ZONE_ID;
    refreshQuestGuideHud();
  };
  $('btnGuideStop').onclick = () => {
    const wasHunt = !!app.trackedHunt;
    app.trackedQuestId = null;
    app.trackedHunt = null;
    refreshQuestGuideHud();
    showToast(wasHunt ? 'ปิดการนำทางตามหามอนสเตอร์แล้ว' : 'ปิดการนำทางภารกิจแล้ว');
  };
  $('btnCloseWorldMap').onclick = () => closeWorldMapModal(true);
  $('worldMapCanvas').onclick = (e) => {
    if (!app.minimap) return;
    const picked = app.minimap.pickZoneAt($('worldMapCanvas'), e.clientX, e.clientY);
    if (picked) {
      app.sound.playSfx('sfx_ui_select');
      refreshWorldMapDetail(picked);
    }
  };
  $('btnQuickSave').onclick = () => {
    if (!app.save) return;
    app.core.story.saveToSlot(app.save, app.activeSaveSlot);
    app.sound.playSfx('sfx_ui_confirm');
    showToast(`💾 บันทึกเกมลงช่องที่ ${app.activeSaveSlot} เรียบร้อยแล้ว!`);
  };
  $('btnToggleMute').onclick = () => {
    app.sound.setMuted(!app.sound.muted);
    $('btnToggleMute').innerHTML = app.sound.muted ? '🔇 <span class="hud-lbl">ปิดเสียง</span>' : '🔊 <span class="hud-lbl">เสียง</span>';
  };
  const btnMiniToggle = $('btnToggleMinimap');
  if (btnMiniToggle) {
    btnMiniToggle.onclick = () => {
      const box = $('owMinimapBox');
      if (box) box.classList.toggle('collapsed');
      app.sound.playSfx('sfx_ui_select');
    };
  }
  $('btnPadInteract').onclick = handleOverworldInteract;

  const btnMobA = $('btnMobileA');
  if (btnMobA) {
    btnMobA.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handleOverworldInteract();
    });
  }
  const btnMobRun = $('btnMobileRun');
  const btnHudRun = $('btnToggleRunHud');
  const syncSprintButtons = () => {
    const on = Boolean(app.mobileSprint);
    if (btnMobRun) {
      btnMobRun.classList.toggle('active', on);
      btnMobRun.textContent = on ? '⚡ วิ่ง: เปิด' : '⚡ วิ่ง';
    }
    if (btnHudRun) {
      btnHudRun.style.background = on ? '#854d0e' : '';
      btnHudRun.style.borderColor = on ? '#fde047' : '';
      btnHudRun.style.color = on ? '#fef08a' : '';
      btnHudRun.innerHTML = on
        ? '⚡ <span class="hud-lbl">วิ่ง: เปิด (R)</span>'
        : '⚡ <span class="hud-lbl">วิ่ง (R)</span>';
    }
  };
  const toggleSprintMode = () => {
    app.mobileSprint = !app.mobileSprint;
    syncSprintButtons();
    app.sound.playSfx('sfx_ui_select');
  };
  if (btnMobRun) btnMobRun.onclick = toggleSprintMode;
  if (btnHudRun) btnHudRun.onclick = toggleSprintMode;
  syncSprintButtons();

  // Smooth Thumb-Slide D-Pad (supports holding & sliding thumb across Up/Down/Left/Right!)
  const dpadEl = $('owDpad');
  const setDpadDir = (activeDir) => {
    ['up', 'down', 'left', 'right'].forEach((d) => {
      app.pad[d] = (d === activeDir);
    });
    document.querySelectorAll('[data-pad]').forEach((btn) => {
      btn.classList.toggle('pressed', btn.dataset.pad === activeDir);
    });
  };
  if (dpadEl) {
    let activePointerId = null;
    const resolveDirFromPoint = (clientX, clientY) => {
      const rect = dpadEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      if (Math.hypot(dx, dy) < 12) return null;
      return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    };
    dpadEl.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('[data-pad]');
      if (!btn) return;
      e.preventDefault();
      activePointerId = e.pointerId;
      try { dpadEl.setPointerCapture(e.pointerId); } catch (_) {}
      setDpadDir(btn.dataset.pad);
    });
    dpadEl.addEventListener('pointermove', (e) => {
      if (activePointerId !== e.pointerId) return;
      e.preventDefault();
      const dir = resolveDirFromPoint(e.clientX, e.clientY);
      if (dir) setDpadDir(dir);
    });
    const releaseDpad = (e) => {
      if (activePointerId !== null && e.pointerId !== undefined && activePointerId !== e.pointerId) return;
      activePointerId = null;
      setDpadDir(null);
    };
    dpadEl.addEventListener('pointerup', releaseDpad);
    dpadEl.addEventListener('pointercancel', releaseDpad);
    dpadEl.addEventListener('lostpointercapture', releaseDpad);
  }

  // Android Hardware/Gesture Back Button Bridge (called by native Kotlin WebView)
  window.soulboundHandleBack = () => {
    if ($('patchModal') && $('patchModal').classList.contains('open')) { $('patchModal').classList.remove('open'); return true; }
    if (closeTitleModal('starterModal') || closeTitleModal('loadSlotModal')) return true;
    if (app._closeMoveLearnModal) { app._closeMoveLearnModal(); return true; }
    if (app.victoryModalOpen && app._closeVictoryModal) { app._closeVictoryModal(); return true; }
    if (app.pvpModalOpen) { closePvpModal(); return true; }
    if (app.worldMapOpen) { closeWorldMapModal(true); return true; }
    if (app.workshopOpen) { closeWorkshopModal(true); return true; }
    if (app.shopOpen) { closeShopModal(); return true; }
    if (app.dialogOpen) { closeOverworldDialog(true); return true; }
    if (app.menuOpen) { closeMenu(true); return true; }
    if (app.screen === 'battle') {
      if (app.battleInspectorOpen) { closeBattleInspector(); return true; }
      if (app.battleSubMenu === 'target') {
        app.battlePendingSkill = null;
        app.battleHoverTargetSlot = null;
        app.battleSubMenu = 'moves';
        renderBattleCommands();
        return true;
      }
      if (app.battleSubMenu !== 'root') { app.battleInspectMoveMode = false; app.battleSubMenu = 'root'; renderBattleCommands(); return true; }
      return true; // Prevent accidental app exit mid-battle
    }
    return false;
  };

  // Shop & Workshop Modal buttons
  const switchShopTab = (mode) => {
    if (app.shopMode !== mode) app.sound.playSfx('sfx_ui_select');
    app.shopMode = mode;
    renderShopModal();
  };
  $('btnShopBuyTab').onclick = () => switchShopTab('buy');
  $('btnShopSellTab').onclick = () => switchShopTab('sell');
  $('btnCloseShop').onclick = closeShopModal;
  const btnCloseWs = $('btnCloseWorkshop');
  if (btnCloseWs) btnCloseWs.onclick = () => closeWorkshopModal(true);
  const wsModal = $('townWorkshopModal');
  if (wsModal) {
    wsModal.onclick = (e) => {
      if (e.target === wsModal && (app.workshopMode === 'quick_guide' || app.workshopMode === 'type_chart')) {
        closeWorkshopModal();
      }
    };
  }
  const chainBadge = $('hudChainBadge');
  if (chainBadge) chainBadge.onclick = openHuntChainInfo;
  const riftBadge = $('hudRiftBadge');
  if (riftBadge) riftBadge.onclick = openRiftInfo;
  const btnBattleTc = $('btnBattleTypeChart');
  if (btnBattleTc) btnBattleTc.onclick = () => openTypeChartModal();
  const btnRetTown = $('btnReturnTown');
  if (btnRetTown) {
    btnRetTown.onclick = () => {
      if (!app.save || app.screen !== 'overworld' || app.zoneLoading) return;
      if (app.save.world.current_zone_id === 'zone_border_town' || app.save.world.current_zone_id === TOWER_ZONE_ID) return;
      openOverworldDialog(
        '🏠 วาร์ปกลับเมืองชายแดน',
        'ต้องการเดินทางกลับไปยัง「เมืองชายแดนป่าสนหมอก」ทันทีหรือไม่?',
        [
          { label: '🏠 วาร์ปกลับเมืองเลย', onClick: () => transitionToZone('zone_border_town', 26, 20, 'down') },
          { label: 'ยกเลิก', onClick: () => {} },
        ],
      );
    };
  }
  window.openSoulboundTypeChart = (el) => openTypeChartModal(el);
  window.openSoulboundQuickGuide = () => openQuickGuideModal();

  // Battle dialog nudge on click
  $('battleDialogBox').onclick = () => app.director.nudge();

  // Keyboard (Thai-layout safe via e.code!)
  window.addEventListener('keydown', (e) => {
    app.keys[e.key.toLowerCase()] = true;
    app.codes[e.code] = true;

    if (app.screen === 'title' && !$('starterModal').classList.contains('open') && !$('loadSlotModal').classList.contains('open')) {
      const btns = [$('btnContinue'), $('btnNewGame'), $('btnLoadSlot')];
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        do { app.titleFocusIdx = (app.titleFocusIdx + 1) % 3; } while (btns[app.titleFocusIdx].disabled);
        app.sound.playSfx('sfx_ui_select');
        updateTitleSelectionUi();
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        do { app.titleFocusIdx = (app.titleFocusIdx + 2) % 3; } while (btns[app.titleFocusIdx].disabled);
        app.sound.playSfx('sfx_ui_select');
        updateTitleSelectionUi();
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        btns[app.titleFocusIdx].click();
      }
      return;
    }

    if (app.victoryModalOpen) {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        if (app._closeVictoryModal) app._closeVictoryModal();
      }
      return;
    }

    if (app.screen === 'battle') {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        const choice = e.target.closest?.('[data-forced-switch]');
        if (choice && !app.battleBusy) {
          if (!e.repeat) choice.click();
        } else {
          app.director.nudge();
        }
      }
      return;
    }

    if (app.screen === 'overworld') {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.code === 'Escape' && app.pvpModalOpen) closePvpModal();
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.code === 'Tab') {
        if (app.dialogOpen) {
          const buttons = Array.from($('owDialogChoices').querySelectorAll('button'));
          const i = buttons.indexOf(document.activeElement);
          const next = i < 0 ? (e.shiftKey ? buttons.length - 1 : 0)
            : (i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
          buttons[next]?.focus();
          return;
        }
        if (!app.menuOpen && !app.shopOpen && !app.workshopOpen && !app.dialogOpen && !app.pvpModalOpen) {
          if (app.worldMapOpen) closeWorldMapModal(true);
          else openWorldMapModal();
        }
      } else if (e.code === 'Escape' || e.code === 'KeyM') {
        if (app.pvpModalOpen) closePvpModal();
        else if (app.worldMapOpen) closeWorldMapModal(true);
        else if (app.workshopOpen) closeWorkshopModal(true);
        else if (app.shopOpen) closeShopModal();
        else if (app.dialogOpen) closeOverworldDialog(true);
        else if (app.menuOpen) closeMenu(true);
        else openMenu();
      } else if ((e.code === 'Space' || e.code === 'KeyE') && !app.menuOpen && !app.shopOpen && !app.workshopOpen && !app.worldMapOpen && !app.pvpModalOpen) {
        if (app.dialogOpen && e.code === 'Space' && $('owDialogChoices').contains(document.activeElement)) {
          document.activeElement.click();
        } else {
          handleOverworldInteract();
        }
      } else if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !e.altKey && !app.menuOpen && !app.shopOpen && !app.workshopOpen && !app.worldMapOpen && !app.pvpModalOpen && !app.dialogOpen) {
        toggleSprintMode();
      } else if (e.ctrlKey && e.code === 'KeyS') {
        e.preventDefault();
        $('btnQuickSave').click();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    app.keys[e.key.toLowerCase()] = false;
    app.codes[e.code] = false;
  });

  window.addEventListener('blur', () => {
    Object.keys(app.keys).forEach((k) => { app.keys[k] = false; });
    Object.keys(app.codes).forEach((k) => { app.codes[k] = false; });
    Object.keys(app.pad).forEach((k) => { app.pad[k] = false; });
  });
}

function initPatchSystem() {
  const btnOpen = $('btnPatchUpdate');
  const btnClose = $('btnClosePatch');
  const modal = $('patchModal');
  const body = $('patchBody');
  const tag = $('patchBtnTag');
  if (!btnOpen || !modal || !body) return;

  const hasAndroidPatcher = !!(window.SoulboundAndroid && typeof window.SoulboundAndroid.getPatchStatus === 'function');
  const patchState = {
    status: null,
    checking: false,
    downloading: false,
    checkResult: null,
    progress: null,
    error: '',
    webManifest: null,
    silentCheck: false,
  };

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(2) + ' MB';
    if (n >= 1024) return (n / 1024).toFixed(1) + ' KB';
    return n + ' B';
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function refreshAndroidStatus() {
    if (!hasAndroidPatcher) return null;
    try {
      patchState.status = JSON.parse(window.SoulboundAndroid.getPatchStatus());
      if (tag && patchState.status && !patchState.checkResult?.hasUpdate) {
        tag.textContent = 'v' + (patchState.status.currentVersion || '1.9.0');
      }
      return patchState.status;
    } catch {
      return null;
    }
  }

  function renderPatchModal() {
    if (!hasAndroidPatcher) {
      const m = patchState.webManifest;
      body.innerHTML = `
        <div style="background:rgba(15,23,42,0.85);border:1px solid #334155;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:14px;color:#e2e8f0;">
            🌐 <b>โหมดเว็บเบราว์เซอร์ (GitHub Pages)</b>
          </div>
          <div style="font-size:13px;color:#cbd5e1;">
            เวอร์ชันปัจจุบัน: <b style="color:#7dd3fc;">v${escHtml(m?.version || '1.9.0')}</b>
            ${m?.fileCount ? ` · ${m.fileCount} ไฟล์` : ''}
          </div>
          ${m?.notes ? `<div style="font-size:12px;color:#94a3b8;background:rgba(2,6,23,0.6);padding:8px 10px;border-radius:8px;white-space:pre-line;">${escHtml(m.notes)}</div>` : ''}
          <div style="font-size:12px;color:#94a3b8;">
            ฝั่งเว็บจะอัปเดตอัตโนมัติทุกครั้งที่มีแพทช์ใหม่บน GitHub Pages — กดปุ่มด้านล่างเพื่อรีโหลดไฟล์ล่าสุด (เซฟไม่หาย)
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            <button id="btnWebHardReload" class="hud-btn" style="background:#0369a1;border-color:#38bdf8;">🔄 โหลดเวอร์ชันล่าสุด</button>
          </div>
        </div>
      `;
      const btnReload = $('btnWebHardReload');
      if (btnReload) {
        btnReload.onclick = () => {
          const base = window.location.origin + window.location.pathname;
          window.location.replace(`${base}?v=${Date.now()}`);
        };
      }
      return;
    }

    const st = refreshAndroidStatus() || { currentVersion: '1.9.0', baseVersion: '1.9.0', patchBaseUrl: '', patchedFileCount: 0 };
    const chk = patchState.checkResult;
    const prog = patchState.progress;
    const pct = prog && prog.bytesTotal > 0 ? Math.min(100, Math.round((prog.bytesDone / prog.bytesTotal) * 100)) : 0;

    let resultHtml = '';
    if (patchState.checking) {
      resultHtml = `<div style="padding:10px 12px;border-radius:8px;background:rgba(3,105,161,0.25);border:1px solid #38bdf8;color:#bae6fd;font-size:13px;">⏳ กำลังเชื่อมต่อ GitHub Pages เพื่อตรวจสอบแพทช์…</div>`;
    } else if (patchState.downloading && prog) {
      resultHtml = `
        <div style="padding:12px;border-radius:10px;background:rgba(20,83,45,0.28);border:1px solid #4ade80;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;font-size:13px;color:#bbf7d0;font-weight:700;">
            <span>⬇️ กำลังดาวน์โหลดแพทช์…</span>
            <span>${prog.done}/${prog.total} ไฟล์ (${pct}%)</span>
          </div>
          <div style="height:10px;background:#0f172a;border-radius:999px;overflow:hidden;border:1px solid #334155;">
            <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#22c55e,#38bdf8);transition:width 0.15s;"></div>
          </div>
          <div style="font-size:11px;color:#94a3b8;word-break:break-all;">
            ${formatBytes(prog.bytesDone)} / ${formatBytes(prog.bytesTotal)} · ${escHtml(prog.currentFile || '')}
          </div>
        </div>
      `;
    } else if (patchState.error) {
      resultHtml = `<div style="padding:10px 12px;border-radius:8px;background:rgba(127,29,29,0.35);border:1px solid #f87171;color:#fecaca;font-size:13px;">⚠️ ${escHtml(patchState.error)}</div>`;
    } else if (chk) {
      if (chk.hasUpdate) {
        resultHtml = `
          <div style="padding:12px;border-radius:10px;background:rgba(20,83,45,0.3);border:1px solid #4ade80;display:flex;flex-direction:column;gap:8px;">
            <div style="font-size:14px;font-weight:900;color:#86efac;">🆕 พบแพทช์ใหม่ v${escHtml(chk.remoteVersion)}!</div>
            <div style="font-size:12px;color:#e2e8f0;">
              เปลี่ยนแปลง <b>${chk.changedFiles} ไฟล์</b> · ขนาดดาวน์โหลด <b>${formatBytes(chk.totalBytes)}</b>
            </div>
            ${chk.notes ? `<div style="font-size:12px;color:#cbd5e1;background:rgba(2,6,23,0.6);padding:8px 10px;border-radius:8px;white-space:pre-line;">${escHtml(chk.notes)}</div>` : ''}
            <button id="btnPatchDownloadNow" class="hud-btn" style="background:#15803d;border-color:#4ade80;font-weight:800;padding:8px 14px;">⬇️ ดาวน์โหลดและติดตั้งแพทช์ทันที (เซฟไม่หาย)</button>
          </div>
        `;
      } else {
        resultHtml = `
          <div style="padding:10px 12px;border-radius:8px;background:rgba(15,23,42,0.8);border:1px solid #4ade80;color:#86efac;font-size:13px;">
            ✅ เกมของคุณเป็นเวอร์ชันล่าสุดแล้ว (v${escHtml(chk.remoteVersion)})
          </div>
        `;
      }
    }

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div style="background:rgba(15,23,42,0.85);border:1px solid #334155;border-radius:10px;padding:12px;display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;color:#cbd5e1;">
          <div>เวอร์ชันปัจจุบัน: <b style="color:#7dd3fc;">v${escHtml(st.currentVersion)}</b></div>
          <div>เวอร์ชันใน APK: <b>v${escHtml(st.baseVersion)}</b></div>
          <div style="grid-column:1/-1;">ไฟล์แพทช์ที่ติดตั้งในเครื่อง: <b style="color:#fde047;">${st.patchedFileCount || 0} ไฟล์</b></div>
        </div>

        <div style="background:rgba(15,23,42,0.85);border:1px solid #334155;border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;">
          <label for="patchUrlInput" style="font-size:12px;color:#94a3b8;font-weight:700;">🔗 ลิงก์ GitHub Pages ของเกม (ตั้งค่าครั้งเดียว)</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <input id="patchUrlInput" type="url" value="${escHtml(st.patchBaseUrl || '')}" placeholder="https://ชื่อผู้ใช้.github.io/soulbound" style="flex:1;min-width:200px;background:#020617;color:#f8fafc;border:1px solid #475569;border-radius:8px;padding:7px 10px;font-size:12px;" />
            <button id="btnSavePatchUrl" class="hud-btn" style="background:#1e3a8a;border-color:#60a5fa;">💾 บันทึก</button>
          </div>
        </div>

        ${resultHtml}

        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;">
          <button id="btnPatchCheckNow" class="hud-btn" style="background:#0369a1;border-color:#38bdf8;" ${patchState.checking || patchState.downloading ? 'disabled' : ''}>🔍 ตรวจหาแพทช์ใหม่</button>
          <button id="btnPatchReset" class="hud-btn" style="background:#7f1d1d;border-color:#f87171;" ${patchState.checking || patchState.downloading || !(st.patchedFileCount > 0) ? 'disabled' : ''}>♻️ ล้างแพทช์กลับค่า APK</button>
        </div>
      </div>
    `;

    const urlInput = $('patchUrlInput');
    const btnSave = $('btnSavePatchUrl');
    const btnCheck = $('btnPatchCheckNow');
    const btnDownload = $('btnPatchDownloadNow');
    const btnReset = $('btnPatchReset');

    if (btnSave && urlInput) {
      btnSave.onclick = () => {
        const saved = window.SoulboundAndroid.setPatchUrl(urlInput.value || '');
        patchState.error = '';
        patchState.checkResult = null;
        showToast(saved ? '💾 บันทึกลิงก์แพทช์แล้ว!' : 'ลบค่าลิงก์แพทช์แล้ว');
        renderPatchModal();
      };
    }
    if (btnCheck) {
      btnCheck.onclick = () => {
        if (urlInput && urlInput.value.trim() !== (st.patchBaseUrl || '')) {
          window.SoulboundAndroid.setPatchUrl(urlInput.value.trim());
        }
        patchState.silentCheck = false;
        patchState.error = '';
        patchState.checking = true;
        renderPatchModal();
        window.SoulboundAndroid.checkForPatch();
      };
    }
    if (btnDownload) {
      btnDownload.onclick = () => {
        patchState.error = '';
        patchState.downloading = true;
        patchState.progress = { done: 0, total: chk?.changedFiles || 1, bytesDone: 0, bytesTotal: chk?.totalBytes || 1, currentFile: 'กำลังเริ่มดาวน์โหลด…' };
        renderPatchModal();
        window.SoulboundAndroid.applyPatch();
      };
    }
    if (btnReset) {
      btnReset.onclick = () => {
        if (!confirm('ล้างไฟล์แพทช์ทั้งหมดเพื่อกลับไปใช้เวอร์ชันใน APK หรือไม่? (เซฟเกมไม่หาย)')) return;
        patchState.error = '';
        window.SoulboundAndroid.resetPatch();
      };
    }
  }

  window.soulboundOnPatchEvent = (base64Str) => {
    try {
      const bin = atob(base64Str);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const ev = JSON.parse(new TextDecoder('utf-8').decode(bytes));
      if (ev.type === 'checking') {
        patchState.checking = true;
        patchState.error = '';
      } else if (ev.type === 'check_done') {
        patchState.checking = false;
        patchState.error = '';
        patchState.checkResult = ev;
        if (tag) {
          if (ev.hasUpdate) {
            tag.textContent = '🆕 v' + ev.remoteVersion;
            tag.style.color = '#86efac';
            if (patchState.silentCheck) {
              showToast(`🆕 มีแพทช์ใหม่ v${ev.remoteVersion} (${ev.changedFiles} ไฟล์) กดปุ่ม อัพเดทแพทช์ ได้เลย!`);
            }
          } else {
            tag.textContent = 'v' + ev.currentVersion;
          }
        }
        patchState.silentCheck = false;
      } else if (ev.type === 'progress') {
        patchState.downloading = true;
        patchState.progress = ev;
      } else if (ev.type === 'apply_done') {
        patchState.downloading = false;
        patchState.progress = null;
        patchState.checkResult = null;
        showToast(`✅ ติดตั้งแพทช์ v${ev.version} สำเร็จ! กำลังรีโหลดเกม…`);
      } else if (ev.type === 'reset_done') {
        patchState.downloading = false;
        patchState.progress = null;
        patchState.checkResult = null;
        showToast('♻️ ล้างแพทช์แล้ว กำลังรีโหลดเกม…');
      } else if (ev.type === 'error') {
        patchState.checking = false;
        patchState.downloading = false;
        if (!patchState.silentCheck) {
          patchState.error = ev.message || 'เกิดข้อผิดพลาด';
        }
        patchState.silentCheck = false;
      }
      if (modal.classList.contains('open')) renderPatchModal();
    } catch {
      // ignore malformed event
    }
  };

  btnOpen.onclick = async () => {
    app.sound.playSfx('sfx_ui_confirm');
    modal.classList.add('open');
    if (!hasAndroidPatcher && !patchState.webManifest) {
      try {
        const res = await fetch('./patch_manifest.json?t=' + Date.now(), { cache: 'no-store' });
        if (res.ok) patchState.webManifest = await res.json();
      } catch {
        // running locally without manifest
      }
    }
    renderPatchModal();
  };
  if (btnClose) btnClose.onclick = () => modal.classList.remove('open');

  if (hasAndroidPatcher) {
    const st = refreshAndroidStatus();
    if (st && st.patchBaseUrl) {
      patchState.silentCheck = true;
      setTimeout(() => {
        try { window.SoulboundAndroid.checkForPatch(); } catch {}
      }, 1500);
    }
  } else {
    fetch('./patch_manifest.json?t=' + Date.now(), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        if (m) {
          patchState.webManifest = m;
          if (tag && m.version) tag.textContent = 'v' + m.version;
        }
      })
      .catch(() => {});
  }
}

boot();
