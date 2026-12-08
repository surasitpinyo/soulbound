/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Classic Pokémon-Style Pause / Start Menu System
 *
 * Provides the complete 8-tab RPG Menu Drawer & Modal views:
 *   1. สารานุกรมอสูร (Soul-Dex / Pokédex 365) — Full Caught/Seen/Shiny Dossier, Evolution Stages & Habitats
 *   2. ทีมอสูร (Party 6) — Reorder Lead, Stats, Moves, Trust, Hidden EV Judge, Held Item
 *   3. สมุดพันธสัญญา (Pact Grimoire / Pokémon PC Box) — All captured monsters, Deposit/Withdraw/Swap/Rename/Release
 *   4. กระเป๋าไอเทม (Bag) — Categorized Soul Seals, Medicine, Held Items, Evolution & Training Items
 *   5. ภารกิจ (Quests) — Active & Completed quests across Acts 1–5
 *   6. แผนที่โลก (World Map) — Unlocked Zones & Fast Travel to visited towns
 *   7. บันทึกเกม (Save / Load) — 3 Pokémon-style Save Cards + Export/Import JSON Backup
 *   8. ตั้งค่า & บัตรผู้ผูกวิญญาณ (Options / Trainer Card / ETC) — Battle Delay Speed, Audio, Exp-Share, Fog of War
 */

import { escapeHtml, renderTypeBadges, renderTribeBadge, renderRarityBadge, renderHpBar, renderExpBar } from './uiComponents.js';
import { SOUL_RELICS, RELIC_BY_ID, ensureRelicState, getEquippedRelic, getRelicBonuses, equipSoulRelic } from '../engine/soulRelics.js';
import { questBattleIds } from '../engine/storyEngine.js';
import { dragonIdleHolds } from '../render/dragonIdleTiming.js';
import { claimAchievement, getAchievements, setAchievementDecoration } from '../engine/achievements.js';
import {
  STAR_AURA_META, awakenMonsterStar, forgeRareTrait, getAwakenStars, getNextStarCost,
  getRareTrait, getRareTraitForgeCost, getSacrificeSoulYield, getSoulEssence, getStarStatMultiplier,
  renderStarString, sacrificeBoxMonster,
} from '../engine/soulAwakening.js';
import { BREED_GOLD_COST, BREED_SOUL_COST, breedMonstersIntoEgg } from '../engine/soulEggs.js';
import { getExpedition, projectMaterials } from '../engine/townProjects.js';
import { ensureGuildBountiesState, getGuildRankInfo } from '../engine/guildBounties.js';
import { computeTeamTribeSynergy } from '../engine/tribeSynergy.js';
import {
  cloudAuth, cloudSignOut, fetchCloudSaveMetaAndData, getCloudSession, getFirebaseConfig,
  isCloudAutoSyncEnabled, isCloudConfigured, setCloudAutoSyncEnabled, setFirebaseConfig, uploadCloudSave,
} from '../engine/cloudSave.js';

export const MENU_TABS = [
  { id: 'dex',     icon: '📖', label: 'สารานุกรมอสูร', sub: 'Soul-Dex' },
  { id: 'party',   icon: '🐾', label: 'ทีมอสูร',       sub: 'Party (6)' },
  { id: 'box',     icon: '📚', label: 'สมุดพันธสัญญา',  sub: 'Pact Grimoire' },
  { id: 'bag',     icon: '🎒', label: 'กระเป๋าไอเทม',   sub: 'Bag' },
  { id: 'quests',  icon: '📜', label: 'ภารกิจ',         sub: 'Quests' },
  { id: 'crests',  icon: '🔮', label: 'ศิลาพันธสัญญา',   sub: 'Covenant Ring' },
  { id: 'achievements', icon: '🏆', label: 'ความสำเร็จ', sub: 'Achievements' },
  { id: 'map',     icon: '🗺️', label: 'แผนที่โลก',      sub: 'Valdoria' },
  { id: 'save',    icon: '💾', label: 'บันทึกเกม',      sub: 'Save / Load' },
  { id: 'options', icon: '⚙️', label: 'ตั้งค่า / ETC',  sub: 'Trainer & Config' },
];

export function formatPlaytime(seconds = 0) {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

const legendaryDexArt = 'assets/sprites/legendary-portraits';

function specialDexPortrait(speciesId, stage = 1, animated = false) {
  const id = Number(speciesId);
  const form = `${id}_s${stage}`;
  if (dragonIdleHolds[form]) {
    return `assets/sprites/dragon-idle/${form}_${animated ? 'idle' : 'rest'}.png?v=1.13.3`;
  }
  if (Number(stage) !== 1 || !Number.isInteger(id) || id < 355 || id > 365) return null;
  return animated ? `${legendaryDexArt}/${id}_idle.png` : `${legendaryDexArt}/${id}_s1_front_v2.png`;
}

export class PokemonMenuController {
  /**
   * @param {Object} deps { registry, progression, story, getSave, onSaveChanged, onLoadSave, onFastTravel, onSettingsChanged, onToast }
   */
  constructor(deps) {
    this.registry = deps.registry;
    this.progression = deps.progression;
    this.story = deps.story;
    this.getSave = deps.getSave;
    this.getTimeOfDay = deps.getTimeOfDay || (() => 'Day');
    this.onTabChange = deps.onTabChange || (() => {});
    this.onSaveChanged = deps.onSaveChanged || (() => {});
    this.onSaveAchievement = deps.onSaveAchievement || (() => {});
    this.onLoadSave = deps.onLoadSave || (() => {});
    this.onFastTravel = deps.onFastTravel || (() => {});
    this.onSettingsChanged = deps.onSettingsChanged || (() => {});
    this.onTrackQuest = deps.onTrackQuest || (() => {});
    this.onTrackHunt = deps.onTrackHunt || (() => {});
    this.onRequestEvolve = deps.onRequestEvolve || null;
    this.getTrackedQuestId = deps.getTrackedQuestId || (() => null);
    this.getQuestRoute = deps.getQuestRoute || (() => []);
    this.onToast = deps.onToast || (() => {});

    this.activeTab = 'dex';
    this.dexFilter = 'seen'; // 'all' | 'caught' | 'seen' | 'shiny' (show all seen + caught immediately!)
    this.dexSearch = '';
    this.selectedDexId = null;
    this.boxPage = 0;
    this.boxSearch = '';
    this.boxRarity = 'all';
    this.boxTribe = 'all';
    this.boxElement = 'all';
    this.boxSort = 'recent';
    this.boxTag = 'all'; // 'all' | 'fav' | 'pvp' | 'breed' | 'locked'
    this.boxBatchMode = false;
    this.boxBatchUids = new Set();
    this.selectedBoxIdx = null;
    this.selectedPartyIdx = 0;
    this.selectedQuestId = null;
    this.questFilter = 'active'; // 'active' | 'done' | 'all'
    this.bagCategory = 'medicine';
    this.showHiddenEv = false;
  }

  /** Render the complete Pokémon-style Pause Menu overlay HTML inside a container element */
  renderInto(container, opts = {}) {
    const save = this.getSave();
    if (!save || !container) return;

    // Preserve scroll positions across re-renders so clicking a monster in Soul-Dex / Party never jumps back to top!
    const prevMain = container.querySelector('.sb-menu-main');
    const prevDexList = container.querySelector('[data-dex-list="1"]');
    const prevTabs = container.querySelector('.sb-menu-tabs');
    const prevMainScroll = opts.resetScroll ? 0 : (prevMain ? prevMain.scrollTop : 0);
    const prevDexScroll = opts.resetScroll ? 0 : (prevDexList ? prevDexList.scrollTop : 0);
    const prevTabsScroll = prevTabs ? prevTabs.scrollLeft : 0;
    const activeEl = document.activeElement;
    const wasDexSearch = Boolean(activeEl && activeEl.getAttribute && activeEl.getAttribute('data-dex-search') === '1');
    const dexCursorPos = wasDexSearch ? activeEl.selectionStart : null;
    const wasBoxSearch = Boolean(activeEl && activeEl.getAttribute && activeEl.getAttribute('data-box-search') === '1');
    const boxCursorPos = wasBoxSearch ? activeEl.selectionStart : null;

    const tabsHtml = MENU_TABS.map((t) => {
      const active = t.id === this.activeTab;
      return `
        <button data-menu-tab="${t.id}" style="
          display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:9px 11px;border-radius:9px;cursor:pointer;
          background:${active ? '#312e81' : '#111827'};border:1.5px solid ${active ? '#818cf8' : '#1e293b'};color:#f8fafc;">
          <span style="font-size:16px;">${t.icon}</span>
          <div>
            <div style="font-weight:800;font-size:12.5px;color:${active ? '#fde047' : '#f1f5f9'};">${t.label}</div>
            <div style="font-size:10px;color:#94a3b8;">${t.sub}</div>
          </div>
        </button>`;
    }).join('');

    let bodyHtml = '';
    if (this.activeTab === 'dex') bodyHtml = this._renderSoulDex(save);
    else if (this.activeTab === 'party') bodyHtml = this._renderParty(save);
    else if (this.activeTab === 'box') bodyHtml = this._renderPactGrimoire(save);
    else if (this.activeTab === 'bag') bodyHtml = this._renderBag(save);
    else if (this.activeTab === 'quests') bodyHtml = this._renderQuests(save);
    else if (this.activeTab === 'crests') bodyHtml = this._renderCrests(save);
    else if (this.activeTab === 'achievements') bodyHtml = this._renderAchievements(save);
    else if (this.activeTab === 'map') bodyHtml = this._renderWorldMap(save);
    else if (this.activeTab === 'save') bodyHtml = this._renderSaveMenu(save);
    else bodyHtml = this._renderOptionsAndCard(save);

    container.innerHTML = `
      <div class="sb-pkmn-menu" style="display:flex;height:100%;background:#070c18;color:#e2e8f0;font-family:'Segoe UI',system-ui,sans-serif;border:2px solid #334155;border-radius:14px;overflow:hidden;">
        <aside class="sb-menu-aside" style="width:205px;background:#0b1120;border-right:1.5px solid #1e293b;padding:12px 10px;display:flex;flex-direction:column;gap:6px;flex-shrink:0;">
          <div class="sb-menu-hdr" style="padding:4px 6px 8px;border-bottom:1px solid #1e293b;margin-bottom:4px;">
            <div style="font-weight:900;color:#fde047;font-size:14px;">✦ SOULBOUND MENU</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px;">💰 ${Number(save.player.gold || 0).toLocaleString()} G · ⏱ ${formatPlaytime(save.playtime_seconds)}</div>
          </div>
          <div class="sb-menu-tabs" style="display:flex;flex-direction:column;gap:6px;overflow-y:auto;">${tabsHtml}</div>
          <div class="sb-menu-close-wrap" style="margin-top:auto;padding-top:8px;">
            <button data-menu-close="1" style="width:100%;padding:8px;border-radius:8px;background:#7f1d1d;border:1px solid #ef4444;color:#fef2f2;font-weight:800;cursor:pointer;">✕ ปิดเมนู (Esc)</button>
          </div>
        </aside>
        <main class="sb-menu-main" style="flex:1;overflow-y:auto;padding:14px 16px;-webkit-overflow-scrolling:touch;">${bodyHtml}</main>
      </div>
    `;

    this._bindEvents(container);

    // Restore scroll positions cleanly so list stays exactly where the player was browsing
    const nextMain = container.querySelector('.sb-menu-main');
    if (nextMain && prevMainScroll > 0) nextMain.scrollTop = prevMainScroll;
    const nextDexList = container.querySelector('[data-dex-list="1"]');
    if (nextDexList && prevDexScroll > 0) nextDexList.scrollTop = prevDexScroll;
    const nextTabs = container.querySelector('.sb-menu-tabs');
    if (nextTabs && prevTabsScroll > 0) nextTabs.scrollLeft = prevTabsScroll;
    if (wasDexSearch) {
      const nextSearch = container.querySelector('[data-dex-search="1"]');
      if (nextSearch) {
        nextSearch.focus();
        if (dexCursorPos !== null) {
          try { nextSearch.setSelectionRange(dexCursorPos, dexCursorPos); } catch (_) {}
        }
      }
    }
    if (wasBoxSearch) {
      const nextBoxSearch = container.querySelector('[data-box-search="1"]');
      if (nextBoxSearch) {
        nextBoxSearch.focus();
        if (boxCursorPos !== null) {
          try { nextBoxSearch.setSelectionRange(boxCursorPos, boxCursorPos); } catch (_) {}
        }
      }
    }
  }

  _renderSoulDex(save) {
    const caughtSet = new Set((save.bestiary && save.bestiary.caught_species) || []);
    const seenSet = new Set((save.bestiary && save.bestiary.seen_species) || []);
    const shinySet = new Set((save.bestiary && save.bestiary.shiny_species) || []);

    const all = Array.from(this.registry.monstersById.values()).sort((a, b) => Number(a.species_id) - Number(b.species_id));
    const q = this.dexSearch.trim().toLowerCase();
    const filtered = all.filter((sp) => {
      const isCaught = caughtSet.has(sp.species_id);
      const isSeen = isCaught || seenSet.has(sp.species_id);
      const isShiny = shinySet.has(sp.species_id);
      if (this.dexFilter === 'caught' && !isCaught) return false;
      if (this.dexFilter === 'uncaught' && isCaught) return false;
      if (this.dexFilter === 'seen' && !isSeen) return false;
      if (this.dexFilter === 'shiny' && !isShiny) return false;
      if (q) {
        const s1 = sp.stages && sp.stages[0] ? sp.stages[0].name.toLowerCase() : '';
        const rar = (sp.rarity || 'Common').toLowerCase();
        if (!sp.species_id.includes(q) && !s1.includes(q) && !sp.tribe.toLowerCase().includes(q) && !sp.elements.join(' ').toLowerCase().includes(q) && !rar.includes(q)) return false;
      }
      return true;
    });

    const seenUnionCount = new Set([...seenSet, ...caughtSet]).size;
    const uncaughtCount = Math.max(0, all.length - caughtSet.size);
    const filterBtns = [
      ['uncaught', `🆕 ยังไม่จับ (${uncaughtCount})`],
      ['seen',     `เคยพบ (${seenUnionCount})`],
      ['caught',   `จับแล้ว (${caughtSet.size})`],
      ['shiny',    `✨ Shiny (${shinySet.size})`],
      ['all',      `ทั้งหมด (${all.length})`],
    ].map(([k, lbl]) => `
      <button data-dex-filter="${k}" style="padding:5px 10px;border-radius:7px;font-size:11.5px;font-weight:700;cursor:pointer;
        background:${this.dexFilter === k ? '#3730a3' : '#1e293b'};border:1px solid ${this.dexFilter === k ? '#818cf8' : '#334155'};color:#f8fafc;">${lbl}</button>
    `).join('');

    let detailHtml = '<div style="color:#94a3b8;font-size:12.5px;padding:18px;text-align:center;">เลือกอสูรด้านซ้ายเพื่อดูข้อมูลสารานุกรม ร่างวิวัฒนาการ Base Stats และแหล่งที่พบ</div>';
    if (this.selectedDexId) {
      const entry = this.progression.getBestiaryEntry(save, this.selectedDexId);
      if (entry) {
        const stCards = entry.stages.map((st) => {
          const bs = st.base_stats || {};
          const portrait = specialDexPortrait(entry.species_id, st.stage);
          const size = portrait ? 96 : 64;
          const motionSource = portrait && entry.seen
            ? `<source media="(prefers-reduced-motion: no-preference)" srcset="${specialDexPortrait(entry.species_id, st.stage, true)}" />`
            : '';
          return `
            <div style="background:#0f172a;border:1px solid #334155;border-radius:9px;padding:8px;text-align:center;min-width:118px;">
              <picture>
                ${motionSource}
                <img src="${escapeHtml(portrait ?? st.sprite_path)}" width="${size}" height="${size}" alt="" style="object-fit:contain;image-rendering:pixelated;${entry.seen ? '' : 'filter:brightness(0);opacity:0.4;'}" />
              </picture>
              <div style="font-weight:800;font-size:11.5px;color:#fde047;">S${st.stage}: ${entry.seen ? escapeHtml(st.name) : '???'}</div>
              ${entry.caught ? `<div style="font-size:10px;color:#94a3b8;margin-top:3px;">HP ${bs.hp} · ATK ${bs.atk} · DEF ${bs.def}<br/>SPA ${bs.spa} · SPD ${bs.spd} · SPE ${bs.spe}</div>` : ''}
            </div>`;
        }).join('');
        const unlockedZones = new Set((save.world && save.world.unlocked_zones) || ['zone_border_town']);
        const methodLabels = {
          tall_grass: '🌿 พงหญ้า',
          forest_canopy: '🌲 ป่าลึก',
          cave_floor: '🪨 ถ้ำ',
          water_surface: '🌊 ผิวน้ำ',
          fishing: '🎣 ตกปลา',
          volcanic_crag: '🌋 หินลาวา',
          snow_drift: '❄️ ลานหิมะ',
          desert_sand: '🏜️ ทะเลทราย',
          ruin_shrine: '🏛️ ซากโบราณ',
          rift_anomaly: '🌀 รอยแยก',
        };
        const displaySpeciesName = entry.seen ? (entry.stages[0]?.name || `#${entry.species_id}`) : `อสูร #${entry.species_id}`;
        const habHtml = entry.habitats.slice(0, 8).map((h) => {
          const mLabel = methodLabels[h.method] || '🌿 พื้นที่เกิด';
          const isUnlocked = unlockedZones.has(h.zone_id);
          const rateTxt = h.rate_pct != null ? ` · โอกาส ${h.rate_pct}%` : '';
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;width:100%;background:#111827;border:1px solid #334155;border-radius:8px;padding:6px 8px;font-size:11.5px;">
              <div>
                <b style="color:#f8fafc;">📍 ${escapeHtml(h.zone_name_th)}</b>
                <span style="color:#94a3b8;font-size:11px;"> · ${mLabel} · Lv.${h.min_level}–${h.max_level}${rateTxt}</span>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button data-dex-hunt-zone="${escapeHtml(h.zone_id)}" data-dex-hunt-species="${escapeHtml(entry.species_id)}" data-dex-hunt-name="${escapeHtml(displaySpeciesName)}" data-dex-hunt-method="${escapeHtml(mLabel)}" data-dex-hunt-min="${h.min_level}" data-dex-hunt-max="${h.max_level}"
                  style="padding:4px 8px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;background:#0369a1;border:1px solid #38bdf8;color:#f0f9ff;">📍 นำทางไปจับ</button>
                ${isUnlocked ? `<button data-dex-warp-zone="${escapeHtml(h.zone_id)}" data-dex-hunt-species="${escapeHtml(entry.species_id)}" data-dex-hunt-name="${escapeHtml(displaySpeciesName)}" data-dex-hunt-method="${escapeHtml(mLabel)}" data-dex-hunt-min="${h.min_level}" data-dex-hunt-max="${h.max_level}"
                  style="padding:4px 8px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;background:#15803d;border:1px solid #4ade80;color:#f0fdf4;">✈️ วาร์ปไปเลย</button>` : ''}
              </div>
            </div>`;
        }).join('');
        detailHtml = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <div>
              <h3 style="color:#fde047;font-size:16px;">#${entry.species_id} ${entry.seen ? escapeHtml(entry.stages[0].name) : '???'} ${entry.shiny ? '✨' : ''}</h3>
              <div style="margin-top:4px;display:flex;gap:5px;flex-wrap:wrap;align-items:center;">${entry.seen ? renderRarityBadge(this.registry.monstersById.get(entry.species_id)?.rarity || 'Common') + ' ' + renderTribeBadge(entry.tribe) + ' ' + renderTypeBadges(entry.elements) : '<span style="color:#64748b">ยังไม่เคยพบ</span>'}</div>
            </div>
            <div style="font-size:11.5px;color:#94a3b8;text-align:right;">
              สถานะ: <b style="color:${entry.caught ? '#4ade80' : '#facc15'}">${entry.caught ? 'จับได้แล้ว' : entry.seen ? 'เคยพบเห็น' : 'ยังไม่เคยจับ'}</b><br/>
              ในครอบครอง: <b>${entry.ownedCount}</b> ตัว
            </div>
          </div>
          <div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;">${stCards}</div>
          ${entry.caught ? `
            <div style="margin-top:8px;font-size:12px;color:#cbd5e1;line-height:1.5;background:#0f172a;padding:9px;border-radius:8px;border:1px solid #1e293b;">
              ${escapeHtml(entry.stages[0].description || '')}
              ${entry.ev_yield ? `<div style="margin-top:5px;color:#93c5fd;">🎯 EV Yield: +${entry.ev_yield.amount} ${entry.ev_yield.stat.toUpperCase()} · EXP Group: ${entry.exp_group}</div>` : ''}
            </div>
          ` : ''}
          <div style="margin-top:8px;">
            <div style="font-size:11.5px;color:#7dd3fc;font-weight:700;margin-bottom:5px;">🗺️ แหล่งที่พบในโลก Valdoria (กดนำทางไปจับได้เลย):</div>
            <div style="display:flex;flex-direction:column;gap:5px;">${habHtml || '<span style="color:#94a3b8;font-size:11.5px;background:#0f172a;padding:7px 9px;border-radius:7px;border:1px solid #1e293b;">🏛️ ไม่พบในป่าทั่วไป (ได้รับจากเหตุการณ์พิเศษ / บอส / หอคอย / ฟักไข่)</span>'}</div>
          </div>
        `;
      }
    }

    const listHtml = filtered.map((sp) => {
      const isCaught = caughtSet.has(sp.species_id);
      const isSeen = isCaught || seenSet.has(sp.species_id);
      const s1 = sp.stages && sp.stages[0] ? sp.stages[0].name : sp.species_id;
      const sel = this.selectedDexId === sp.species_id;
      const src = specialDexPortrait(sp.species_id) ?? `assets/sprites/monsters/${sp.species_id}_s1_front.png`;
      return `
        <button data-dex-select="${sp.species_id}" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;text-align:left;cursor:pointer;
          background:${sel ? '#1e3a8a' : '#111827'};border:1px solid ${sel ? '#60a5fa' : '#1e293b'};color:#f8fafc;">
          <img src="${src}" width="34" height="34" loading="lazy" alt="" style="object-fit:contain;image-rendering:pixelated;${isSeen ? '' : 'filter:brightness(0);opacity:0.35;'}" />
          <div style="min-width:0;flex:1;">
            <div style="font-size:11.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">#${sp.species_id} ${isSeen ? escapeHtml(s1) : '???'}</div>
            <div style="display:flex;align-items:center;gap:4px;margin-top:2px;">
              ${renderRarityBadge(sp.rarity || 'Common', true)}
              <span style="font-size:9.5px;color:${isCaught ? '#4ade80' : '#64748b'};">${isCaught ? '🔮 จับแล้ว' : isSeen ? '👁 เคยพบ' : ''}</span>
            </div>
          </div>
        </button>`;
    }).join('');

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <h2 style="font-size:16px;color:#fde047;">📖 สารานุกรมอสูร (Soul-Dex: ${caughtSet.size} / ${all.length})</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${filterBtns}</div>
      </div>
      <input data-dex-search="1" value="${escapeHtml(this.dexSearch)}" placeholder="🔍 ค้นหาชื่อ / หมายเลข #001 / ธาตุ / เผ่า..."
        style="width:100%;padding:7px 10px;border-radius:8px;background:#0f172a;border:1px solid #334155;color:#f8fafc;margin-bottom:10px;font-size:12.5px;" />
      <div style="display:grid;grid-template-columns:250px 1fr;gap:12px;">
        <div data-dex-list="1" style="display:flex;flex-direction:column;gap:5px;max-height:380px;overflow-y:auto;padding-right:4px;-webkit-overflow-scrolling:touch;">${listHtml || '<div style="color:#64748b;font-size:12px;padding:12px;">ยังไม่มีอสูรในหมวดนี้ — ออกไปจับในแผนที่กันเลย!</div>'}</div>
        <div style="background:#0b1222;border:1px solid #1e293b;border-radius:10px;padding:12px;">${detailHtml}</div>
      </div>
    `;
  }

  _isBatchSacrificeSafe(m) {
    if (!m) return false;
    const sp = this.registry.monstersById.get(m.species_id);
    const rar = (sp && sp.rarity) || 'Common';
    return !(m.is_locked || Boolean(m.box_tag) || m.is_shiny || getAwakenStars(m) > 0 || getRareTrait(m) || rar === 'Legendary');
  }

  _renderPactGrimoire(save) {
    const box = save.storage_box || [];
    const rarityRank = { Legendary: 5, 'Ultra Rare': 4, Epic: 3, Rare: 2, Common: 1 };
    const ivTotalOf = (m) => {
      const ivs = (m && m.ivs) || {};
      return (ivs.hp || 0) + (ivs.atk || 0) + (ivs.def || 0) + (ivs.spa || 0) + (ivs.spd || 0) + (ivs.spe || 0);
    };

    const q = (this.boxSearch || '').trim().toLowerCase();
    const indexed = box.map((m, realIdx) => {
      const sp = this.registry.monstersById.get(m.species_id);
      const st = this.registry.getStageInfo(m.species_id, m.stage);
      const rarity = (sp && sp.rarity) || 'Common';
      const tribe = (sp && sp.tribe) || 'Beast';
      const elements = (sp && sp.elements) || [];
      const dispName = m.nickname || (st ? st.name : m.species_id);
      return { m, realIdx, sp, st, rarity, tribe, elements, dispName, ivTotal: ivTotalOf(m) };
    });

    const filtered = indexed.filter((item) => {
      if (this.boxTag === 'locked' && !item.m.is_locked) return false;
      else if (this.boxTag !== 'all' && this.boxTag !== 'locked' && item.m.box_tag !== this.boxTag) return false;
      if (this.boxRarity === 'shiny' && !item.m.is_shiny) return false;
      else if (this.boxRarity === 'awakened' && !item.m.awakened) return false;
      else if (this.boxRarity === 'rare_trait' && !getRareTrait(item.m)) return false;
      else if (this.boxRarity !== 'all' && this.boxRarity !== 'shiny' && this.boxRarity !== 'awakened' && this.boxRarity !== 'rare_trait' && item.rarity !== this.boxRarity) return false;
      if (this.boxTribe !== 'all' && item.tribe !== this.boxTribe) return false;
      if (this.boxElement !== 'all' && !item.elements.includes(this.boxElement)) return false;
      if (q) {
        const hay = `${item.m.species_id} ${item.dispName} ${item.st ? item.st.name : ''} ${item.tribe} ${item.rarity} ${item.elements.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (this.boxSort === 'level_desc') {
      filtered.sort((a, b) => (b.m.level - a.m.level) || (rarityRank[b.rarity] - rarityRank[a.rarity]) || (b.ivTotal - a.ivTotal));
    } else if (this.boxSort === 'rarity_desc') {
      filtered.sort((a, b) => ((b.m.is_shiny ? 1 : 0) - (a.m.is_shiny ? 1 : 0)) || (rarityRank[b.rarity] - rarityRank[a.rarity]) || (b.m.level - a.m.level));
    } else if (this.boxSort === 'iv_desc') {
      filtered.sort((a, b) => (b.ivTotal - a.ivTotal) || (b.m.level - a.m.level));
    } else if (this.boxSort === 'dex_asc') {
      filtered.sort((a, b) => (Number(a.m.species_id) - Number(b.m.species_id)) || (b.m.level - a.m.level));
    } else {
      filtered.sort((a, b) => b.realIdx - a.realIdx);
    }

    const pageSize = 24;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    this.boxPage = Math.min(this.boxPage, totalPages - 1);
    const slice = filtered.slice(this.boxPage * pageSize, (this.boxPage + 1) * pageSize);

    const hasActiveFilter = Boolean(q || this.boxRarity !== 'all' || this.boxTribe !== 'all' || this.boxElement !== 'all' || this.boxSort !== 'recent');
    const selStyle = 'background:#0f172a;border:1px solid #334155;color:#f8fafc;border-radius:6px;padding:4px 7px;font-size:11px;cursor:pointer;';

    const isBatchSafe = (m) => this._isBatchSacrificeSafe(m);
    const tagIconMap = { fav: '⭐', pvp: '⚔️', breed: '🐣' };
    const tagTabsBar = `
      <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-bottom:6px;">
        ${[
          ['all',    `📦 ทั้งหมด (${box.length})`],
          ['fav',    `⭐ ตัวโปรด (${box.filter((m) => m.box_tag === 'fav').length})`],
          ['pvp',    `⚔️ ทีม PvP (${box.filter((m) => m.box_tag === 'pvp').length})`],
          ['breed',  `🐣 พ่อแม่พันธุ์ (${box.filter((m) => m.box_tag === 'breed').length})`],
          ['locked', `🔒 ล็อกแล้ว (${box.filter((m) => m.is_locked).length})`],
        ].map(([k, lbl]) => `
          <button data-box-tag="${k}" style="padding:4px 9px;border-radius:999px;font-size:11px;font-weight:700;cursor:pointer;
            background:${this.boxTag === k ? '#3730a3' : '#111827'};border:1px solid ${this.boxTag === k ? '#818cf8' : '#334155'};color:#f8fafc;">${lbl}</button>
        `).join('')}
        <button data-box-batch-toggle="1" style="margin-left:auto;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;cursor:pointer;
          background:${this.boxBatchMode ? '#7e22ce' : '#1e1b4b'};border:1px solid ${this.boxBatchMode ? '#facc15' : '#a855f7'};color:#fef08a;">
          ${this.boxBatchMode ? '✕ ออกจากโหมดย่อยหลายตัว' : '🕯️ ย่อยหลายตัว (Batch)'}
        </button>
      </div>`;

    let batchBarHtml = '';
    if (this.boxBatchMode) {
      // Prune stale or newly-protected UIDs from batch selection
      const boxByUid = new Map(box.map((m) => [m.uid, m]));
      for (const uid of Array.from(this.boxBatchUids)) {
        const bm = boxByUid.get(uid);
        if (!bm || !this._isBatchSacrificeSafe(bm)) this.boxBatchUids.delete(uid);
      }
      const relicSoulMult = getRelicBonuses(save).sacrificeSoulMult || 1;
      let batchSoulTotal = 0;
      for (const m of box) {
        if (this.boxBatchUids.has(m.uid)) {
          batchSoulTotal += Math.max(1, Math.round(getSacrificeSoulYield(m, this.registry) * relicSoulMult));
        }
      }
      batchBarHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;padding:8px 10px;border-radius:9px;background:rgba(88,28,135,0.35);border:1.5px solid #c084fc;">
          <div style="font-size:11.5px;color:#f3e8ff;">
            <b>🕯️ โหมดบูชายัญหลายตัว:</b> เลือกแล้ว <b style="color:#fde047;">${this.boxBatchUids.size} ตัว</b> · จะได้รับ <b style="color:#4ade80;">+${batchSoulTotal.toLocaleString()} Soul</b>
            <span style="color:#cbd5e1;font-size:10.5px;"> (ป้องกันอัตโนมัติ: ล็อก 🔒 / ติดแท็กทุกหมวด / Shiny / ★1+ / Rare Ability / Legendary)</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button data-box-batch-page="1" style="padding:5px 9px;border-radius:7px;background:#1e3a8a;border:1px solid #60a5fa;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">☑️ เลือกทั้งหน้านี้</button>
            <button data-box-batch-clear="1" style="padding:5px 8px;border-radius:7px;background:#334155;border:1px solid #64748b;color:#fff;font-size:11px;cursor:pointer;">ล้าง</button>
            <button data-box-batch-commit="1" ${this.boxBatchUids.size === 0 ? 'disabled' : ''} style="padding:5px 12px;border-radius:7px;background:#9333ea;border:1px solid #fde047;color:#fef08a;font-size:11.5px;font-weight:900;cursor:pointer;opacity:${this.boxBatchUids.size === 0 ? '0.45' : '1'};">🕯️ ย่อย ${this.boxBatchUids.size} ตัว (+${batchSoulTotal.toLocaleString()} Soul)</button>
          </div>
        </div>`;
    }

    const filterBar = tagTabsBar + batchBarHtml + `
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px;background:#0b1222;border:1px solid #1e293b;border-radius:9px;padding:7px 8px;">
        <input data-box-search="1" value="${escapeHtml(this.boxSearch || '')}" placeholder="🔍 ค้นหาชื่อ / #รหัส..." style="flex:1;min-width:130px;background:#0f172a;border:1px solid #334155;color:#f8fafc;border-radius:6px;padding:4px 8px;font-size:11.5px;" />
        <select data-box-rarity="1" style="${selStyle}">
          <option value="all" ${this.boxRarity === 'all' ? 'selected' : ''}>⭐ ทุกระดับ Rarity</option>
          <option value="Legendary" ${this.boxRarity === 'Legendary' ? 'selected' : ''}>👑 Legendary</option>
          <option value="Ultra Rare" ${this.boxRarity === 'Ultra Rare' ? 'selected' : ''}>✦ Ultra Rare</option>
          <option value="Epic" ${this.boxRarity === 'Epic' ? 'selected' : ''}>◆ Epic</option>
          <option value="Rare" ${this.boxRarity === 'Rare' ? 'selected' : ''}>● Rare</option>
          <option value="Common" ${this.boxRarity === 'Common' ? 'selected' : ''}>· Common</option>
          <option value="shiny" ${this.boxRarity === 'shiny' ? 'selected' : ''}>✨ เฉพาะ Shiny</option>
          <option value="awakened" ${this.boxRarity === 'awakened' ? 'selected' : ''}>✦ เฉพาะ Awakened</option>
          <option value="rare_trait" ${this.boxRarity === 'rare_trait' ? 'selected' : ''}>🌟 เฉพาะมี Rare Ability</option>
        </select>
        <select data-box-tribe="1" style="${selStyle}">
          <option value="all" ${this.boxTribe === 'all' ? 'selected' : ''}>🧬 ทุกเผ่า</option>
          <option value="Dragon" ${this.boxTribe === 'Dragon' ? 'selected' : ''}>🐉 Dragon</option>
          <option value="Beast" ${this.boxTribe === 'Beast' ? 'selected' : ''}>🐺 Beast</option>
          <option value="Wyrm" ${this.boxTribe === 'Wyrm' ? 'selected' : ''}>🦎 Wyrm</option>
          <option value="Avian" ${this.boxTribe === 'Avian' ? 'selected' : ''}>🦅 Avian</option>
          <option value="Insectoid" ${this.boxTribe === 'Insectoid' ? 'selected' : ''}>🪲 Insectoid</option>
          <option value="Aquatic" ${this.boxTribe === 'Aquatic' ? 'selected' : ''}>🦈 Aquatic</option>
          <option value="Cursed" ${this.boxTribe === 'Cursed' ? 'selected' : ''}>👁 Cursed</option>
          <option value="Construct" ${this.boxTribe === 'Construct' ? 'selected' : ''}>⚙️ Construct</option>
          <option value="Spirit" ${this.boxTribe === 'Spirit' ? 'selected' : ''}>✨ Spirit</option>
        </select>
        <select data-box-element="1" style="${selStyle}">
          <option value="all" ${this.boxElement === 'all' ? 'selected' : ''}>🔥 ทุกธาตุ</option>
          ${['Fire','Water','Plant','Earth','Wind','Ice','Lightning','Poison','Light','Dark'].map((el) => `<option value="${el}" ${this.boxElement === el ? 'selected' : ''}>${el}</option>`).join('')}
        </select>
        <select data-box-sort="1" style="${selStyle}">
          <option value="recent" ${this.boxSort === 'recent' ? 'selected' : ''}>เรียง: ล่าสุด</option>
          <option value="level_desc" ${this.boxSort === 'level_desc' ? 'selected' : ''}>เรียง: เลเวลสูง→ต่ำ</option>
          <option value="rarity_desc" ${this.boxSort === 'rarity_desc' ? 'selected' : ''}>เรียง: Rarity สูง→ต่ำ</option>
          <option value="iv_desc" ${this.boxSort === 'iv_desc' ? 'selected' : ''}>เรียง: IV รวมสูง→ต่ำ</option>
          <option value="dex_asc" ${this.boxSort === 'dex_asc' ? 'selected' : ''}>เรียง: หมายเลข #</option>
        </select>
        ${hasActiveFilter ? '<button data-box-reset="1" style="padding:4px 8px;border-radius:6px;background:#334155;border:1px solid #64748b;color:#f8fafc;font-size:11px;cursor:pointer;">↺ รีเซ็ต</button>' : ''}
      </div>`;

    const partyStrip = (save.party || []).map((m, idx) => {
      const st = this.registry.getStageInfo(m.species_id, m.stage);
      return `
        <div style="background:#111827;border:1px solid #334155;border-radius:8px;padding:6px;display:flex;align-items:center;gap:6px;">
          <img src="assets/sprites/monsters/${m.species_id}_s${m.stage}_front.png" style="width:36px;height:36px;image-rendering:pixelated;" />
          <div style="flex:1;min-width:0;">
            <div style="font-size:11px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${m.is_shiny ? '✨' : ''}${escapeHtml(m.nickname || (st ? st.name : m.species_id))}</div>
            <div style="font-size:10px;color:#94a3b8;">Lv.${m.level}</div>
          </div>
          <button data-box-deposit="${idx}" title="เก็บเข้าสมุดพันธสัญญา" style="padding:3px 6px;border-radius:5px;background:#1e293b;border:1px solid #475569;color:#fde047;font-size:10px;cursor:pointer;">📥 เก็บ</button>
        </div>`;
    }).join('');

    const grid = slice.map(({ m, realIdx, rarity, dispName, ivTotal }) => {
      const sel = this.selectedBoxIdx === realIdx;
      const inBatch = this.boxBatchMode && this.boxBatchUids.has(m.uid);
      const safe = isBatchSafe(m, rarity);
      const borderCol = inBatch ? '#c084fc' : (sel ? '#fde047' : (m.is_locked ? '#38bdf8' : (m.is_shiny ? '#f59e0b' : (rarity === 'Legendary' ? '#eab30888' : (rarity === 'Ultra Rare' ? '#fb718588' : '#1e293b')))));
      const bgCol = inBatch ? '#3b0764' : (sel ? '#1e3a8a' : '#0f172a');
      const badges = `${m.is_locked ? '🔒' : ''}${m.box_tag && tagIconMap[m.box_tag] ? tagIconMap[m.box_tag] : ''}${inBatch ? '✅' : ''}`;
      return `
        <button data-box-select="${realIdx}" style="position:relative;background:${bgCol};border:1.5px solid ${borderCol};
          border-radius:8px;padding:5px;text-align:center;cursor:pointer;color:#f8fafc;opacity:${this.boxBatchMode && !safe ? '0.45' : '1'};">
          ${badges ? `<div style="position:absolute;top:2px;right:4px;font-size:10px;">${badges}</div>` : ''}
          <div style="display:flex;justify-content:center;margin-bottom:2px;">${renderRarityBadge(rarity, true)}</div>
          <img src="assets/sprites/monsters/${m.species_id}_s${m.stage}_front.png" style="width:44px;height:44px;object-fit:contain;image-rendering:pixelated;" />
          <div style="font-size:10.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${m.is_shiny ? '✨' : ''}${getRareTrait(m) ? '🌟' : ''}${getAwakenStars(m) > 0 ? `<span style="color:#fde047;">★${getAwakenStars(m)}</span> ` : ''}${escapeHtml(dispName)}</div>
          <div style="font-size:9px;color:#94a3b8;">Lv.${m.level} · IV ${ivTotal}</div>
        </button>`;
    }).join('');

    let actionBar = '<div style="font-size:12px;color:#94a3b8;">คลิกเลือกอสูรในสมุดพันธสัญญาเพื่อถอนเข้าทีม / สลับตัว / เปลี่ยนชื่อ / ปล่อย</div>';
    if (this.selectedBoxIdx !== null && box[this.selectedBoxIdx]) {
      const bm = box[this.selectedBoxIdx];
      const sp = this.registry.monstersById.get(bm.species_id);
      const st = this.registry.getStageInfo(bm.species_id, bm.stage);
      const ivTot = ivTotalOf(bm);
      const bmStars = getAwakenStars(bm);
      const bmTrait = getRareTrait(bm);
      const sacSoul = getSacrificeSoulYield(bm, this.registry);
      const bmCombat = this.registry.combatById.get(bm.species_id);
      const bmAbId = bm.ability_id || (bmCombat?.abilities && (bmCombat.abilities[bm.ability_slot] || bmCombat.abilities.primary)) || null;
      const bmAb = bmAbId ? this.registry.abilitiesById.get(bmAbId) : null;
      const bmNat = this.registry.naturesById.get(bm.nature_id);
      const bmStats = this.progression.calculateStats(bm);
      const bmEvs = bm.evs || {};
      const bmEvTot = (bmEvs.hp || 0) + (bmEvs.atk || 0) + (bmEvs.def || 0) + (bmEvs.spa || 0) + (bmEvs.spd || 0) + (bmEvs.spe || 0);
      const bmNextStar = getNextStarCost(bm, this.registry);
      const bmTraitCost = getRareTraitForgeCost(bm, this.registry);
      const bmSpr = `assets/sprites/monsters/${bm.species_id}_s${bm.stage || 1}_front.png`;
      const bmMovesHtml = (bm.moves || []).map((mv) => {
        const sk = this.registry.skillsById.get(mv.skill_id);
        if (!sk) return '';
        return `<span style="background:#0f172a;border:1px solid #334155;border-radius:5px;padding:2px 6px;font-size:10.5px;color:#e2e8f0;">${escapeHtml(sk.name_th || sk.name)} <span style="color:#94a3b8;">(${sk.element_id}${sk.power ? ` · ${sk.power}` : ''})</span></span>`;
      }).join('');
      actionBar = `
        <div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap;">
          <img src="${bmSpr}" width="64" height="64" alt="" style="object-fit:contain;image-rendering:pixelated;background:#070c18;border:1px solid #334155;border-radius:8px;padding:3px;" />
          <div style="flex:1;min-width:240px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
              <div style="font-size:12.5px;display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                <b style="color:#fde047;">${bm.is_shiny ? '✨ ' : ''}${escapeHtml(bm.nickname || (st ? st.name : bm.species_id))}${bmStars ? ` <span style="color:#fbbf24;">${renderStarString(bmStars)}</span>` : ''}</b>
                <span style="color:#93c5fd;">Lv.${bm.level} · Stage ${bm.stage} · #${bm.species_id}</span>
                ${sp ? renderRarityBadge(sp.rarity || 'Common', true) + ' ' + renderTribeBadge(sp.tribe) + ' ' + renderTypeBadges(sp.elements) : ''}
              </div>
              <div style="font-size:11px;color:#cbd5e1;">🧠 <b>${escapeHtml(bmNat ? bmNat.name_th : (bm.nature_id || '-'))}</b> · IV <b>${ivTot}/186</b> · EV <b>${bmEvTot}/510</b></div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:10.5px;color:#e2e8f0;margin-bottom:6px;">
              <span style="background:#0f172a;border:1px solid #1e293b;padding:2px 6px;border-radius:4px;">HP <b style="color:#4ade80;">${bmStats.hp}</b></span>
              <span style="background:#0f172a;border:1px solid #1e293b;padding:2px 6px;border-radius:4px;">ATK <b style="color:#fca5a5;">${bmStats.atk}</b></span>
              <span style="background:#0f172a;border:1px solid #1e293b;padding:2px 6px;border-radius:4px;">DEF <b style="color:#fdba74;">${bmStats.def}</b></span>
              <span style="background:#0f172a;border:1px solid #1e293b;padding:2px 6px;border-radius:4px;">SPA <b style="color:#c4b5fd;">${bmStats.spa}</b></span>
              <span style="background:#0f172a;border:1px solid #1e293b;padding:2px 6px;border-radius:4px;">SPD <b style="color:#67e8f9;">${bmStats.spd}</b></span>
              <span style="background:#0f172a;border:1px solid #1e293b;padding:2px 6px;border-radius:4px;">SPE <b style="color:#fde047;">${bmStats.spe}</b></span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
              <div style="background:#0f172a;border:1px solid #312e81;border-radius:6px;padding:5px 7px;font-size:10.5px;">
                <div style="font-weight:800;color:#93c5fd;">🔹 Ability ทั่วไป: ${bmAb ? escapeHtml(bmAb.name_th || bmAb.name) : '-'}</div>
                <div style="color:#94a3b8;margin-top:1px;">${bmAb ? escapeHtml(bmAb.effect_summary || '') : ''}</div>
              </div>
              <div style="background:${bmTrait ? '#1e1b4b' : '#0f172a'};border:1px solid ${bmTrait ? '#c084fc' : '#334155'};border-radius:6px;padding:5px 7px;font-size:10.5px;">
                <div style="font-weight:800;color:${bmTrait ? '#fde047' : '#64748b'};">🌟 Ability หายาก: ${bmTrait ? `${bmTrait.icon} ${escapeHtml(bmTrait.name_th)}` : 'ไม่มี'}</div>
                <div style="color:${bmTrait ? '#f3e8ff' : '#64748b'};margin-top:1px;">${bmTrait ? escapeHtml(bmTrait.desc_th) : 'โอกาสติดตัว 18% เมื่อจับอสูร (Shiny 65%)'}</div>
              </div>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;">
              <span style="font-size:10.5px;color:#fde047;font-weight:800;">⚔️ ท่า:</span>
              ${bmMovesHtml || '<span style="font-size:10.5px;color:#64748b;">ไม่มีท่า</span>'}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button data-box-withdraw="${this.selectedBoxIdx}" style="padding:5px 10px;border-radius:7px;background:#166534;border:1px solid #4ade80;color:#fff;font-weight:700;cursor:pointer;">📤 ถอนเข้าทีม</button>
              <button data-box-swap="${this.selectedBoxIdx}" style="padding:5px 10px;border-radius:7px;background:#1d4ed8;border:1px solid #60a5fa;color:#fff;font-weight:700;cursor:pointer;">🔄 สลับกับตัวนำ</button>
              ${bmNextStar ? `<button data-box-awaken-star="${this.selectedBoxIdx}" style="padding:5px 10px;border-radius:7px;background:#4c1d95;border:1px solid #facc15;color:#fef08a;font-weight:800;cursor:pointer;">⭐ อัป ★${bmNextStar.nextStar} (${bmNextStar.soul} Soul)</button>` : ''}
              ${bmTraitCost ? `<button data-box-forge-trait="${this.selectedBoxIdx}" style="padding:5px 10px;border-radius:7px;background:#701a75;border:1px solid #f0abfc;color:#fdf4ff;font-weight:800;cursor:pointer;">🎲 ${bmTrait ? 'รีโรล' : 'ปลุก'} Rare Ability (${bmTraitCost.soul.toLocaleString()} Soul)</button>` : ''}
              <button data-box-breed-a="${this.selectedBoxIdx}" style="padding:5px 9px;border-radius:7px;background:#0f766e;border:1px solid #5eead4;color:#fff;font-weight:700;cursor:pointer;">🐣 พ่อพันธุ์ A (ได้สายพันธุ์นี้)</button>
              <button data-box-breed-b="${this.selectedBoxIdx}" style="padding:5px 9px;border-radius:7px;background:#0369a1;border:1px solid #38bdf8;color:#fff;font-weight:700;cursor:pointer;">🐣 แม่พันธุ์ B</button>
              <button data-box-lock="${this.selectedBoxIdx}" style="padding:5px 10px;border-radius:7px;background:${bm.is_locked ? '#0369a1' : '#1e293b'};border:1px solid ${bm.is_locked ? '#38bdf8' : '#475569'};color:#f8fafc;font-weight:700;cursor:pointer;">${bm.is_locked ? '🔒 ปลดล็อก' : '🔓 ล็อกตัวโปรด'}</button>
              <select data-box-set-tag="${this.selectedBoxIdx}" style="background:#0f172a;color:#f8fafc;border:1px solid #475569;border-radius:7px;padding:4px 7px;font-size:11px;cursor:pointer;">
                <option value="" ${!bm.box_tag ? 'selected' : ''}>🏷️ ไม่ติดแท็ก</option>
                <option value="fav" ${bm.box_tag === 'fav' ? 'selected' : ''}>⭐ ตัวโปรด</option>
                <option value="pvp" ${bm.box_tag === 'pvp' ? 'selected' : ''}>⚔️ ทีม PvP</option>
                <option value="breed" ${bm.box_tag === 'breed' ? 'selected' : ''}>🐣 พ่อแม่พันธุ์</option>
              </select>
              <button data-box-rename="${this.selectedBoxIdx}" style="padding:5px 10px;border-radius:7px;background:#334155;border:1px solid #64748b;color:#fff;font-weight:700;cursor:pointer;">✏️ เปลี่ยนชื่อ</button>
              <button data-box-sacrifice="${this.selectedBoxIdx}" ${bm.is_locked ? 'disabled title="ปลดล็อกก่อนจึงจะบูชายัญได้"' : ''} style="padding:5px 10px;border-radius:7px;background:#6d28d9;border:1px solid #c084fc;color:#fef08a;font-weight:800;cursor:pointer;opacity:${bm.is_locked ? '0.4' : '1'};">🕯️ บูชายัญ (+${sacSoul} Soul)</button>
              <button data-box-release="${this.selectedBoxIdx}" ${bm.is_locked ? 'disabled title="ปลดล็อกก่อนจึงจะปล่อยได้"' : ''} style="padding:5px 10px;border-radius:7px;background:#7f1d1d;border:1px solid #ef4444;color:#fff;font-weight:700;cursor:pointer;opacity:${bm.is_locked ? '0.4' : '1'};">🕊️ ปล่อย</button>
            </div>
          </div>
        </div>`;
    }

    const pA = this.breedParentAUid ? box.find((m) => m.uid === this.breedParentAUid) : null;
    const pB = this.breedParentBUid ? box.find((m) => m.uid === this.breedParentBUid) : null;
    const pName = (m) => {
      if (!m) return '— ยังไม่เลือก —';
      const st = this.registry.getStageInfo(m.species_id, m.stage);
      return `${m.is_shiny ? '✨' : ''}${m.nickname || st?.name || m.species_id} (Lv.${m.level}${getRareTrait(m) ? ' 🌟' : ''})`;
    };
    const breedBar = (pA || pB) ? `
      <div style="background:linear-gradient(90deg,#0f292e,#1e1b4b);border:1px solid #2dd4bf;border-radius:10px;padding:8px 10px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div style="font-size:11.5px;color:#e2e8f0;">
          <div style="font-weight:900;color:#5eead4;">🐣 แท่นผสมพันธุ์สืบทอดพลัง (Soul Breeding · สืบทอด 3 IV สูงสุด + โอกาส 50–70% สืบทอด Rare Ability)</div>
          <div style="margin-top:3px;">ตัวหลัก A (สายพันธุ์ลูก): <b style="color:#fde047;">${escapeHtml(pName(pA))}</b> · คู่ผสม B: <b style="color:#93c5fd;">${escapeHtml(pName(pB))}</b></div>
        </div>
        <div style="display:flex;gap:6px;">
          <button data-box-breed-go="1" ${(!pA || !pB) ? 'disabled' : ''} style="padding:6px 12px;border-radius:7px;background:#0d9488;border:1px solid #5eead4;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;">🥚 ผสมพันธุ์ (${BREED_GOLD_COST.toLocaleString()} G + ${BREED_SOUL_COST} Soul)</button>
          <button data-box-breed-clear="1" style="padding:6px 9px;border-radius:7px;background:#334155;border:1px solid #64748b;color:#fff;font-size:11px;cursor:pointer;">✕ ล้าง</button>
        </div>
      </div>` : '';

    const soulBal = getSoulEssence(save);
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <h2 style="font-size:16px;color:#fde047;">📚 สมุดพันธสัญญา — คลังอสูร (${filtered.length}/${box.length} ตัว)</h2>
          <span style="background:#3b0764;border:1px solid #c084fc;color:#fde047;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:800;">✨ Soul Essence: ${soulBal.toLocaleString()}</span>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <button data-box-page="${Math.max(0, this.boxPage - 1)}" style="padding:4px 8px;border-radius:6px;background:#1e293b;border:1px solid #334155;color:#fff;cursor:pointer;">◀</button>
          <span style="font-size:12px;">หน้า ${this.boxPage + 1} / ${totalPages}</span>
          <button data-box-page="${Math.min(totalPages - 1, this.boxPage + 1)}" style="padding:4px 8px;border-radius:6px;background:#1e293b;border:1px solid #334155;color:#fff;cursor:pointer;">▶</button>
        </div>
      </div>
      <div style="margin-bottom:8px;">
        <div style="font-size:11.5px;color:#94a3b8;margin-bottom:5px;">🐾 ทีมปัจจุบัน (${(save.party || []).length}/6) — กด "เก็บ" เพื่อย้ายลงสมุดพันธสัญญา:</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">${partyStrip}</div>
      </div>
      ${breedBar}
      ${filterBar}
      <div style="background:#0b1222;border:1px solid #1e293b;border-radius:10px;padding:10px;margin-bottom:10px;">${actionBar}</div>
      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:7px;">${grid || `<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:24px;">${box.length > 0 ? 'ไม่พบอสูรที่ตรงกับตัวกรอง (ลองกด ↺ รีเซ็ต)' : 'ยังไม่มีอสูรในสมุดพันธสัญญา (เมื่อจับอสูรเกิน 6 ตัวจะถูกเก็บเข้าสมุดนี้โดยอัตโนมัติ!)'}</div>`}</div>
    `;
  }

  _renderParty(save) {
    const party = save.party || [];
    if (this.selectedPartyIdx >= party.length) this.selectedPartyIdx = 0;

    const listHtml = party.map((m, idx) => {
      const st = this.registry.getStageInfo(m.species_id, m.stage);
      const stats = this.progression.calculateStats(m);
      const expP = this.progression.getExpProgress(m);
      const sel = idx === this.selectedPartyIdx;
      return `
        <button data-party-select="${idx}" style="width:100%;text-align:left;padding:8px 9px;border-radius:10px;cursor:pointer;
          background:${sel ? '#1e3a8a' : '#0f172a'};border:1.5px solid ${sel ? '#fde047' : (idx === 0 ? '#a16207' : '#1e293b')};color:#f8fafc;display:flex;gap:8px;align-items:center;">
          <img src="assets/sprites/monsters/${m.species_id}_s${m.stage}_front.png" style="width:46px;height:46px;object-fit:contain;image-rendering:pixelated;flex-shrink:0;" />
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
              <span style="font-weight:800;font-size:12px;color:${sel ? '#fef08a' : '#f8fafc'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${idx === 0 ? '👑 ' : ''}${m.is_shiny ? '✨ ' : ''}${escapeHtml(m.nickname || (st ? st.name : m.species_id))}
              </span>
              <span style="font-size:11px;font-weight:800;color:#fde047;">Lv.${m.level}</span>
            </div>
            <div style="margin-top:3px;">${renderHpBar(m.current_hp, stats.hp)}</div>
            <div style="display:flex;justify-content:space-between;font-size:9.5px;color:#cbd5e1;margin-top:2px;">
              <span>HP ${m.current_hp}/${stats.hp}</span>
              <span style="color:#7dd3fc;">EXP ${expP.pct.toFixed(0)}%</span>
            </div>
            ${renderExpBar(expP.pct, null, null, true)}
          </div>
        </button>`;
    }).join('');

    let detailHtml = '<div style="color:#64748b;padding:24px;text-align:center;">คลิกเลือกอสูรทางซ้ายเพื่อดูรายละเอียด สกิล ความสามารถ และสายวิวัฒนาการ</div>';
    const m = party[this.selectedPartyIdx];
    if (m) {
      const idx = this.selectedPartyIdx;
      const sp = this.registry.monstersById.get(m.species_id);
      const st = this.registry.getStageInfo(m.species_id, m.stage);
      const maxStage = (sp && sp.stages) ? sp.stages.length : 1;
      const stats = this.progression.calculateStats(m);
      const expP = this.progression.getExpProgress(m);
      const nat = this.registry.naturesById.get(m.nature_id);
      const evSum = this.progression.getHiddenEvSummary(m);
      const combat = this.registry.combatById.get(m.species_id);
      const abilityId = m.ability_id || (combat && combat.primary_ability_id) || null;
      const ability = abilityId ? this.registry.abilitiesById.get(abilityId) : null;
      const heldItem = m.held_item_id ? this.registry.itemsById.get(m.held_item_id) : null;
      const caughtZ = m.caught_zone_id ? this.registry.zonesById.get(m.caught_zone_id) : null;
      const evos = (this.registry.evolutionsBySpecies.get(m.species_id) || []).filter((e) => Number(e.from_stage) === Number(m.stage));
      const readyEvo = this.progression.checkEvolutionReady(m, { trigger: 'level_up', timeOfDay: this.getTimeOfDay(save), storyFlags: (save.quests && save.quests.story_flags) || {} });

      const natStatTxt = nat && nat.boost_stat && nat.nerf_stat
        ? ` (+${nat.boost_stat.toUpperCase()} / -${nat.nerf_stat.toUpperCase()})`
        : ' (สมดุล)';

      // Held items available in bag for 1-click equip
      const bagHeldItems = (save.inventory || [])
        .map((s) => ({ ...s, def: this.registry.itemsById.get(s.item_id) }))
        .filter((x) => x.def && x.def.category === 'held_item');

      const heldSelectHtml = `
        <select data-party-equip="${idx}" style="background:#0f172a;border:1px solid #475569;color:#f8fafc;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer;">
          <option value="">— ไม่สวมใส่อุปกรณ์ —</option>
          ${heldItem ? `<option value="${heldItem.item_id}" selected>🔮 ${escapeHtml(heldItem.name_th || heldItem.name)} (กำลังสวมใส่)</option>` : ''}
          ${bagHeldItems.map((b) => `<option value="${b.item_id}">🎒 ${escapeHtml(b.def.name_th || b.def.name)} (×${b.qty})</option>`).join('')}
        </select>`;

      // Active 4 Moves with full details (move swapping/relearning is handled by Move Tutor NPC in Border Town)
      const catTh = { Physical: 'กายภาพ', Special: 'เวท', Status: 'สถานะ' };
      const movesHtml = (m.moves || []).map((mv) => {
        const sk = this.registry.skillsById.get(mv.skill_id);
        if (!sk) return '';
        const ppLow = mv.pp <= Math.ceil(mv.max_pp * 0.25);
        return `
          <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:8px 9px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span style="font-weight:800;font-size:12px;color:#f8fafc;">${escapeHtml(sk.name_th || sk.name)} <span style="font-size:10px;color:#64748b;font-weight:600;">(${escapeHtml(sk.name)})</span></span>
              <span style="font-family:ui-monospace,monospace;font-size:11px;font-weight:800;color:${ppLow ? '#f87171' : '#7dd3fc'};">PP ${mv.pp}/${mv.max_pp}</span>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:4px;font-size:10.5px;">
              ${renderTypeBadges([sk.element_id || 'Neutral'])}
              <span style="background:#1e293b;color:#cbd5e1;padding:1px 6px;border-radius:4px;">${catTh[sk.category] || sk.category}</span>
              <span style="color:#fde047;">พลัง: <b>${sk.power > 0 ? sk.power : '—'}</b></span>
              <span style="color:#94a3b8;">แม่นยำ: <b>${sk.accuracy || 100}%</b></span>
              ${sk.priority ? `<span style="color:#38bdf8;">Priority ${sk.priority > 0 ? '+' : ''}${sk.priority}</span>` : ''}
              ${sk.tribe_bane ? `<span style="background:#7f1d1d;color:#fecaca;padding:1px 5px;border-radius:4px;font-size:9.5px;font-weight:800;">⚔️ สังหารเผ่า ${escapeHtml(sk.tribe_bane)}</span>` : ''}
              ${sk.status_effect ? `<span style="background:#4c1d95;color:#e9d5ff;padding:1px 5px;border-radius:4px;font-size:9.5px;">⚡ ${escapeHtml(sk.status_effect)} ${sk.status_chance || 100}%</span>` : ''}
            </div>
            ${sk.description ? `<div style="font-size:10.5px;color:#94a3b8;margin-top:4px;line-height:1.4;">${escapeHtml(sk.description)}</div>` : ''}
          </div>`;
      }).join('');
      const moveManagerHtml = `<div style="margin-top:6px;padding:7px 10px;border-radius:8px;background:rgba(3,105,161,0.18);border:1px solid #0284c7;font-size:11px;color:#bae6fd;">📘 ต้องการเรียนท่าเก่า / สกิลใหม่ / ท่าประจำตัว? ไปคุยกับ <b>ปรมาจารย์เซน</b> ที่จัตุรัสเมืองชายแดนป่าสนหมอก (300 G)</div>`;

      // 6 Stat Bars
      const statRows = [
        ['HP',  stats.hp,  '#22c55e', m.ivs?.hp ?? 15,  evSum.evs.hp],
        ['ATK', stats.atk, '#f97316', m.ivs?.atk ?? 15, evSum.evs.atk],
        ['DEF', stats.def, '#eab308', m.ivs?.def ?? 15, evSum.evs.def],
        ['SPA', stats.spa, '#a855f7', m.ivs?.spa ?? 15, evSum.evs.spa],
        ['SPD', stats.spd, '#14b8a6', m.ivs?.spd ?? 15, evSum.evs.spd],
        ['SPE', stats.spe, '#38bdf8', m.ivs?.spe ?? 15, evSum.evs.spe],
      ].map(([lbl, val, col, iv, ev]) => {
        const wPct = Math.min(100, Math.round((val / 260) * 100));
        return `
          <div style="display:grid;grid-template-columns:36px 36px 1fr ${this.showHiddenEv ? '84px' : '44px'};align-items:center;gap:6px;font-size:11px;">
            <span style="color:#94a3b8;font-weight:700;">${lbl}</span>
            <b style="color:#f8fafc;text-align:right;">${val}</b>
            <div style="height:6px;background:#0f172a;border-radius:99px;overflow:hidden;">
              <div style="width:${wPct}%;height:100%;background:${col};"></div>
            </div>
            <span style="font-size:10px;color:#94a3b8;text-align:right;">IV ${iv}${this.showHiddenEv ? ` · <span style="color:#c084fc;">EV ${ev}</span>` : ''}</span>
          </div>`;
      }).join('');

      // Evolution Info
      const evoHtml = evos.length > 0
        ? evos.map((ev) => {
            const reqIt = ev.required_item_id ? this.registry.itemsById.get(ev.required_item_id) : null;
            const conds = [];
            if (ev.min_level) conds.push(`Lv.${ev.min_level}+`);
            if (reqIt) conds.push(`ไอเทม: ${reqIt.name_th || reqIt.name}`);
            if (ev.min_trust) conds.push(`Trust ${ev.min_trust}+`);
            if (ev.time_of_day && ev.time_of_day !== 'Any') conds.push(`เวลา ${ev.time_of_day}`);
            return `<div style="font-size:11px;color:#cbd5e1;">➜ ร่างขั้น ${ev.to_stage}: <b style="color:#fde047;">${escapeHtml(ev.to_name || `Stage ${ev.to_stage}`)}</b> (${escapeHtml(conds.join(' · ') || ev.trigger_type)})</div>`;
          }).join('')
        : '<div style="font-size:11px;color:#64748b;">ถึงร่างวิวัฒนาการสูงสุดแล้ว</div>';

      detailHtml = `
        <div style="display:flex;gap:12px;align-items:center;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid #1e293b;">
          <div style="width:86px;height:86px;background:#0f172a;border:1.5px solid ${m.is_shiny ? '#f59e0b' : '#334155'};border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <img src="assets/sprites/monsters/${m.species_id}_s${m.stage}_front.png" style="width:76px;height:76px;object-fit:contain;image-rendering:pixelated;" />
          </div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
              <div>
                <b style="color:#fde047;font-size:16px;">${m.is_shiny ? '✨ ' : ''}#${m.species_id} ${escapeHtml(m.nickname || (st ? st.name : m.species_id))}</b>
                <span style="font-size:11px;color:#93c5fd;margin-left:6px;">Stage ${m.stage}/${maxStage}</span>
              </div>
              <span style="font-size:14px;font-weight:900;color:#fde047;">Lv.${m.level}</span>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin:4px 0;">
              ${sp ? renderRarityBadge(sp.rarity || 'Common') + ' ' + renderTribeBadge(sp.tribe) + ' ' + renderTypeBadges(sp.elements) : ''}
              ${m.primary_status ? `<span style="background:#7f1d1d;color:#fecaca;padding:1px 6px;border-radius:4px;font-size:10.5px;font-weight:800;">${escapeHtml(m.primary_status)}</span>` : ''}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
              ${idx > 0 ? `<button data-party-lead="${idx}" style="padding:4px 9px;border-radius:6px;background:#3730a3;border:1px solid #818cf8;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">⬆️ ตั้งเป็นตัวนำ</button>` : '<span style="font-size:11px;color:#fde047;padding:3px 0;">👑 ตัวนำทีม</span>'}
              <button data-party-rename="${idx}" style="padding:4px 9px;border-radius:6px;background:#1e293b;border:1px solid #475569;color:#e2e8f0;font-size:11px;cursor:pointer;">✏️ เปลี่ยนชื่อ</button>
              <button data-party-pet="${idx}" style="padding:4px 9px;border-radius:6px;background:#713f12;border:1px solid #facc15;color:#fef08a;font-size:11px;font-weight:800;cursor:pointer;">💛 ลูบหัว (+8 Trust)</button>
              ${readyEvo ? `<button data-party-evolve="${idx}" style="padding:4px 10px;border-radius:6px;background:#854d0e;border:1.5px solid #fde047;color:#fef08a;font-size:11px;font-weight:900;cursor:pointer;">✨ วิวัฒนาการตอนนี้!</button>` : ''}
            </div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
          <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:8px 10px;">
            <div style="font-size:11px;color:#94a3b8;margin-bottom:3px;">พลังชีวิต: <b style="color:#f8fafc;">${m.current_hp} / ${stats.hp} HP</b></div>
            ${renderHpBar(m.current_hp, stats.hp)}
            ${renderExpBar(expP.pct, expP.expInLevel, expP.expForLevel, false)}
            <div style="font-size:10px;color:#94a3b8;margin-top:4px;">${expP.isMax ? 'เลเวลสูงสุดแล้ว!' : `อีก ${(expP.expForLevel - expP.expInLevel).toLocaleString()} EXP เพื่อขึ้น Lv.${m.level + 1}`}</div>
          </div>
          <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:8px 10px;font-size:11px;color:#cbd5e1;display:flex;flex-direction:column;gap:4px;">
            <div>🧠 นิสัย: <b style="color:#fde047;">${escapeHtml(nat ? nat.name_th : m.nature_id)}</b><span style="color:#94a3b8;font-size:10px;">${natStatTxt}</span></div>
            <div>💛 ความสนิท (Trust): <b style="color:#fde047;">${m.trust || 0} / 255</b></div>
            <div>📍 แหล่งที่พบ: <b style="color:#93c5fd;">${escapeHtml(caughtZ ? caughtZ.name_th : (m.caught_zone_id || 'เมืองชายแดน'))}</b></div>
            <div style="display:flex;align-items:center;gap:6px;margin-top:2px;"><span>🔮 อุปกรณ์:</span> ${heldSelectHtml}</div>
          </div>
        </div>

        ${(() => {
          const rareTrait = getRareTrait(m);
          const stars = getAwakenStars(m);
          const starPct = Math.round((getStarStatMultiplier(m, this.registry) - 1) * 1000) / 10;
          const nextCost = getNextStarCost(m, this.registry);
          const traitCost = getRareTraitForgeCost(m, this.registry);
          const soulNow = getSoulEssence(save);
          const auraInfo = stars > 0 ? STAR_AURA_META[stars] : null;
          return `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
              <div style="background:#0f172a;border:1px solid #312e81;border-radius:8px;padding:7px 10px;">
                <div style="font-size:11px;font-weight:800;color:#93c5fd;">🔹 Ability ทั่วไป: ${ability ? escapeHtml(ability.name_th || ability.name) : '-'}</div>
                <div style="font-size:10.5px;color:#cbd5e1;margin-top:2px;line-height:1.4;">${ability ? escapeHtml(ability.effect_summary || '') : 'ไม่มีข้อมูล'}</div>
              </div>
              <div style="background:${rareTrait ? '#1e1b4b' : '#0f172a'};border:1px solid ${rareTrait ? '#c084fc' : '#334155'};border-radius:8px;padding:7px 10px;display:flex;flex-direction:column;justify-content:space-between;gap:5px;">
                <div>
                  <div style="font-size:11px;font-weight:800;color:${rareTrait ? '#fde047' : '#64748b'};">🌟 Ability หายาก: ${rareTrait ? `${rareTrait.icon} ${escapeHtml(rareTrait.name_th)}` : 'ยังไม่มี'}</div>
                  <div style="font-size:10.5px;color:${rareTrait ? '#f3e8ff' : '#64748b'};margin-top:2px;line-height:1.4;">${rareTrait ? escapeHtml(rareTrait.desc_th) : 'โอกาสติดตัว 18% เมื่อจับอสูร (Shiny 65%)'}</div>
                </div>
                ${traitCost ? `<button data-party-forge-trait="${this.selectedPartyIdx}" style="align-self:flex-start;padding:4px 9px;border-radius:6px;background:#701a75;border:1px solid #f0abfc;color:#fdf4ff;font-size:10.5px;font-weight:800;cursor:pointer;">🎲 ${rareTrait ? 'รีโรล' : 'หลอมปลุก'} Rare Ability · ${traitCost.soul.toLocaleString()} Soul + ${traitCost.gold.toLocaleString()} G</button>` : ''}
              </div>
            </div>
            <div style="background:linear-gradient(90deg,#1e1b4b,#0f172a);border:1px solid ${stars >= 4 ? '#facc15' : '#6366f1'};border-radius:9px;padding:8px 10px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <div style="font-size:12px;font-weight:900;color:#fde047;">⭐ ปลุกพลังดาว: ${stars > 0 ? `${renderStarString(stars)} (${stars}/5)` : 'ยังไม่ปลุกพลัง (0/5)'} ${starPct > 0 ? `<span style="color:#4ade80;">+${starPct}% ทุกสเตตัส</span>` : ''}</div>
                <div style="font-size:10.5px;color:#cbd5e1;margin-top:2px;">
                  ${auraInfo ? `✨ ออร่าต่อสู้: <b style="color:${auraInfo.primary};">${escapeHtml(auraInfo.name_th)}</b> · ` : ''}Soul ที่มี: <b style="color:#e9d5ff;">${soulNow.toLocaleString()} Soul</b> (ได้จากการบูชายัญใน PC Box)
                </div>
              </div>
              ${nextCost
                ? `<button data-party-awaken-star="${this.selectedPartyIdx}" style="padding:6px 11px;border-radius:7px;background:#6d28d9;border:1px solid #facc15;color:#fef08a;font-size:11.5px;font-weight:800;cursor:pointer;">⭐ อัปเป็น ★${nextCost.nextStar} (+${nextCost.perStarPct}%) · ${nextCost.soul} Soul + ${nextCost.gold.toLocaleString()} G</button>`
                : `<span style="padding:5px 10px;border-radius:7px;background:#854d0e;border:1px solid #fde047;color:#fef9c3;font-size:11px;font-weight:900;">👑 ปลุกพลังสูงสุด ★5 แล้ว!</span>`
              }
            </div>`;
        })()}

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
          <span style="font-size:12px;font-weight:800;color:#fde047;">⚔️ ท่าต่อสู้ทั้งหมด (${(m.moves || []).length}/4):</span>
          <span style="font-size:10.5px;color:#93c5fd;">📘 เรียน / ทบทวนท่าเก่าได้ที่ <b>ปรมาจารย์เซน</b> (เมืองชายแดน)</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">${movesHtml || '<div style="color:#64748b;font-size:11px;">ไม่มีท่าต่อสู้</div>'}</div>
        ${moveManagerHtml}

        <div style="display:grid;grid-template-columns:1.15fr 0.85fr;gap:10px;">
          <div style="background:#070c18;border:1px solid #1e293b;border-radius:8px;padding:8px 10px;">
            <div style="font-size:11.5px;font-weight:800;color:#93c5fd;margin-bottom:5px;">📊 ค่าพลังรบ (Stats${this.showHiddenEv ? ` · EV รวม ${evSum.total}/510` : ''})</div>
            <div style="display:flex;flex-direction:column;gap:4px;">${statRows}</div>
          </div>
          <div style="background:#070c18;border:1px solid #1e293b;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:11.5px;font-weight:800;color:#4ade80;">🧬 สายวิวัฒนาการ</div>
            ${evoHtml}
            ${st && st.description ? `<div style="font-size:10.5px;color:#94a3b8;margin-top:auto;padding-top:5px;border-top:1px solid #1e293b;line-height:1.4;">${escapeHtml(st.description)}</div>` : ''}
          </div>
        </div>
      `;
    }

    const relicSt = ensureRelicState(save);
    const activeRelic = getEquippedRelic(save);
    const ownedRelics = (relicSt.owned || []).map((id) => RELIC_BY_ID.get(id)).filter(Boolean);
    const relicBarHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:9px;padding:7px 10px;border-radius:9px;background:rgba(15,23,42,0.9);border:1px solid ${activeRelic ? activeRelic.color : '#334155'};">
        <div style="font-size:11.5px;color:#e2e8f0;">
          <b>🔮 เครื่องรางประจำทีม:</b>
          ${activeRelic
            ? `<span style="color:${activeRelic.color};font-weight:800;">${activeRelic.icon} ${escapeHtml(activeRelic.name_th)}</span> <span style="color:#94a3b8;">(${escapeHtml(activeRelic.summary_th)})</span>`
            : `<span style="color:#94a3b8;">ยังไม่ได้สวมใส่ ${ownedRelics.length === 0 ? '— หาซื้อได้ครบ 8 ชิ้นที่ร้านคลาร่า (เมืองชายแดน)' : ''}</span>`}
        </div>
        ${ownedRelics.length > 0 ? `
          <select data-party-relic="1" style="background:#020617;color:#f8fafc;border:1px solid #475569;border-radius:7px;padding:4px 8px;font-size:11.5px;cursor:pointer;">
            <option value="">— ถอดเครื่องราง —</option>
            ${ownedRelics.map((r) => `<option value="${r.id}" ${activeRelic?.id === r.id ? 'selected' : ''}>${r.icon} ${escapeHtml(r.name_th)}</option>`).join('')}
          </select>
        ` : `<span style="font-size:10.5px;color:#7dd3fc;">🛒 ร้านคลาร่า (${SOUL_RELICS.length} ชิ้น)</span>`}
      </div>`;

    const tribeSyn = computeTeamTribeSynergy(party, this.registry);
    const tribePillsHtml = tribeSyn.active.length > 0
      ? tribeSyn.active.map((s) => {
          const isTier2 = s.tierCount >= 4;
          return `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${isTier2 ? 'rgba(250,204,21,0.16)' : 'rgba(56,189,248,0.14)'};border:1px solid ${isTier2 ? '#facc15' : '#38bdf8'};color:${isTier2 ? '#fef08a' : '#bae6fd'};">${s.icon} ${escapeHtml(s.tribe)} (${s.count}) · ${escapeHtml(s.label)}</span>`;
        }).join('')
      : `<span style="color:#94a3b8;">ยังไม่มีโบนัสเผ่า — จัดอสูรเผ่าเดียวกัน 2 หรือ 4 ตัวในทีมเพื่อเปิดโบนัสทั้งทีม</span>`;
    const tribeSynergyBarHtml = `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:9px;padding:6px 10px;border-radius:9px;background:rgba(15,23,42,0.85);border:1px solid ${tribeSyn.active.length ? '#38bdf8' : '#334155'};font-size:11.5px;color:#e2e8f0;">
        <b>⚜️ โบนัสเผ่าในทีม:</b>
        ${tribePillsHtml}
      </div>`;

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <h2 style="font-size:16px;color:#fde047;">🐾 ทีมอสูรปัจจุบัน (${party.length}/6) — คลิกเพื่อดูสกิลและรายละเอียด</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button data-party-quickheal="1" style="padding:5px 10px;border-radius:7px;background:#14532d;border:1px solid #4ade80;color:#dcfce7;font-size:11.5px;font-weight:800;cursor:pointer;">
            ❤️‍🩹 ฮีลทั้งทีมด่วน
          </button>
          <button data-toggle-ev="1" style="padding:5px 10px;border-radius:7px;background:#1e293b;border:1px solid #a855f7;color:#e9d5ff;font-size:11.5px;cursor:pointer;">
            ${this.showHiddenEv ? '👁 ซ่อนค่า EV แฝง' : '🔍 ตรวจ Hidden EV (EV Judge)'}
          </button>
        </div>
      </div>
      ${relicBarHtml}
      ${tribeSynergyBarHtml}
      <div style="display:grid;grid-template-columns:238px 1fr;gap:12px;">
        <div style="display:flex;flex-direction:column;gap:6px;">${listHtml || '<div style="color:#64748b;">ยังไม่มีอสูรในทีม</div>'}</div>
        <div style="background:#0b1222;border:1px solid #1e293b;border-radius:10px;padding:12px;">${detailHtml}</div>
      </div>
    `;
  }

  _renderBag(save) {
    const inv = (save.inventory || []).map((slot) => ({ ...slot, def: this.registry.itemsById.get(slot.item_id) })).filter((x) => x.def);
    const cats = [['medicine','🧪 ยารักษา/ฟื้น PP'],['field','🛡️ สำรวจ/ไล่อสูร'],['capture','🔮 Soul Seal'],['held_item','⚔️ อุปกรณ์ถือ'],['evolution','✨ หินวิวัฒนาการ'],['training','📈 ฝึกฝน EV'],['material','🪵 วัสดุเควส']];
    const tabs = cats.map(([k, l]) => `<button data-bag-cat="${k}" style="padding:5px 10px;border-radius:7px;background:${this.bagCategory === k ? '#3730a3' : '#1e293b'};border:1px solid #334155;color:#fff;font-size:11.5px;cursor:pointer;">${l}</button>`).join('');

    const party = save.party || [];
    if (this.selectedPartyIdx >= party.length) this.selectedPartyIdx = 0;
    const targetMon = party[this.selectedPartyIdx] || null;

    const repelSteps = Number((save.world && save.world.repel_steps) || 0);
    const fieldStatusBanner = (this.bagCategory === 'field') ? `
      <div style="margin-bottom:8px;background:#0b1222;border:1px solid ${repelSteps > 0 ? '#818cf8' : '#1e293b'};border-radius:9px;padding:8px 10px;font-size:11.5px;color:${repelSteps > 0 ? '#c7d2fe' : '#94a3b8'};">
        ${repelSteps > 0
          ? `🛡️ <b>ธูปไล่อสูรกำลังทำงานอยู่!</b> คงเหลืออีก <b style="color:#fde047;">${repelSteps} ก้าว</b> (กันอสูรป่าที่เลเวลต่ำกว่าตัวนำทีม โดยไม่บล็อกตัว Shiny และ Legendary)`
          : '🛡️ ธูปไล่อสูรช่วยป้องกันอสูรป่าที่เลเวลต่ำกว่าตัวนำทีมระหว่างเดินข้ามแมพ (หาซื้อได้ตามร้านค้าทุกเมือง และไม่บล็อกตัว Shiny หรือ Legendary!)'}
      </div>` : '';

    const targetPicker = ((this.bagCategory === 'medicine' || this.bagCategory === 'evolution') && party.length > 0) ? `
      <div style="margin-bottom:8px;background:#0b1222;border:1px solid #1e293b;border-radius:9px;padding:7px 9px;">
        <div style="font-size:11px;color:#93c5fd;margin-bottom:5px;">🐾 เลือกอสูรเป้าหมาย (${this.bagCategory === 'evolution' ? 'ใช้หินวิวัฒนาการ' : 'ใช้ยารักษา / ฟื้นฟู PP'}):</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${party.map((m, idx) => {
            const st = this.registry.getStageInfo(m.species_id, m.stage);
            const stats = this.progression.calculateStats(m);
            const ppCur = (m.moves || []).reduce((a, mv) => a + Number(mv.pp || 0), 0);
            const ppMax = (m.moves || []).reduce((a, mv) => a + Number(mv.max_pp || 0), 0);
            const sel = idx === this.selectedPartyIdx;
            return `<button data-bag-target="${idx}" style="padding:4px 8px;border-radius:7px;font-size:11px;cursor:pointer;background:${sel ? '#1e3a8a' : '#0f172a'};border:1.5px solid ${sel ? '#fde047' : '#334155'};color:#f8fafc;">
              <b>${escapeHtml(m.nickname || (st ? st.name : m.species_id))}</b> · Lv.${m.level} S${m.stage} · HP ${m.current_hp}/${stats.hp} · PP ${ppCur}/${ppMax}
            </button>`;
          }).join('')}
        </div>
      </div>` : '';

    const list = inv.filter((x) => x.def.category === this.bagCategory).map((x) => `
      <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div>
          <div style="font-weight:800;font-size:12.5px;color:#f8fafc;">${escapeHtml(x.def.name_th || x.def.name)} <span style="color:#fde047;">×${x.qty}</span></div>
          <div style="font-size:11px;color:#94a3b8;">${escapeHtml(x.def.description || '')}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          ${this.bagCategory === 'medicine' && targetMon ? `<button data-bag-use="${x.item_id}" style="padding:5px 10px;border-radius:7px;background:#166534;border:1px solid #4ade80;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;white-space:nowrap;">🧪 ใช้ยา</button>` : ''}
          ${this.bagCategory === 'field' ? `<button data-bag-field="${x.item_id}" style="padding:5px 10px;border-radius:7px;background:#3730a3;border:1px solid #818cf8;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;white-space:nowrap;">🛡️ จุดใช้งาน</button>` : ''}
          ${this.bagCategory === 'evolution' && targetMon ? `<button data-bag-evo="${x.item_id}" style="padding:5px 10px;border-radius:7px;background:#854d0e;border:1px solid #fde047;color:#fef08a;font-weight:800;font-size:11.5px;cursor:pointer;white-space:nowrap;">✨ ใช้วิวัฒนาการ</button>` : ''}
          <div style="font-size:11px;color:#cbd5e1;white-space:nowrap;">ขายได้ ${Math.max(1, Math.floor((x.def.price_gold || 0) * 0.4))} G</div>
        </div>
      </div>`).join('');

    return `
      <h2 style="font-size:16px;color:#fde047;margin-bottom:8px;">🎒 กระเป๋าไอเทม (💰 ${Number(save.player.gold || 0).toLocaleString()} G)</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">${tabs}</div>
      ${fieldStatusBanner}
      ${targetPicker}
      <div style="display:flex;flex-direction:column;gap:6px;">${list || '<div style="color:#64748b;padding:16px;">ไม่มีไอเทมในหมวดนี้</div>'}</div>
    `;
  }

  _renderCrests(save) {
    const { crests, earned, master } = this.story.getCrestProgress(save);
    const claimed = new Set(earned.map((crest) => crest.id));
    const active = new Set(save.quests.active_quest_ids);
    const defeated = new Set(save.world.defeated_battles);
    const cards = crests.map((crest) => {
      const hasCrest = claimed.has(crest.id);
      const available = active.has(crest.quest_id);
      const zone = this.registry.zonesById.get(crest.zone_id)?.name_th || crest.zone_id;
      const state = hasCrest
        ? (defeated.has(crest.rematch_battle_id) ? 'ชนะศึกท้าซ้ำแล้ว' : 'ได้รับศิลาแล้ว')
        : (available ? 'พร้อมท้าประลอง' : 'ปลดล็อกตามเนื้อเรื่อง');
      return `<article class="crest-card${hasCrest ? ' crest-card-earned' : ''}">
        <div class="crest-card-status">${state}</div>
        <h3>${escapeHtml(crest.name)}</h3>
        <p>${escapeHtml(crest.warden)} · ${escapeHtml(zone)}</p>
        <p class="crest-card-blessing">${escapeHtml(crest.blessing)}</p>
        ${(available || master) ? `<button class="hud-btn" data-crest-track="${escapeHtml(crest.quest_id)}">นำทาง</button>` : ''}
      </article>`;
    }).join('');
    return `<section class="crest-section">
      <h2>วงแหวนพันธสัญญา <span>${earned.length}/${crests.length}</span></h2>
      ${master ? '<p class="crest-master">Grand Soul-Binder · กลับไปหาผู้พิทักษ์เพื่อท้าศึกตำนาน 2v2</p>' : ''}
      <div class="crest-grid">${cards}</div>
    </section>`;
  }

  _renderQuests(save) {
    const activeSet = new Set(save.quests.active_quest_ids || []);
    const doneSet = new Set((save.quests.completed_quest_ids || []).filter(id => !activeSet.has(id)));
    const allQuests = Array.from(this.registry.questsById.values()).sort((a, b) => (a.order_num || 99) - (b.order_num || 99));

    const visibleQuests = allQuests.filter((q) => {
      if (this.questFilter === 'active') return activeSet.has(q.quest_id);
      if (this.questFilter === 'done') return doneSet.has(q.quest_id);
      return true;
    });

    if (!this.selectedQuestId || !this.registry.questsById.has(this.selectedQuestId)) {
      const firstActive = allQuests.find((q) => activeSet.has(q.quest_id));
      this.selectedQuestId = (firstActive || visibleQuests[0] || allQuests[0])?.quest_id || null;
    }

    const filterBtns = [
      ['active', `📌 กำลังทำ (${activeSet.size})`],
      ['done',   `✅ สำเร็จแล้ว (${doneSet.size})`],
      ['all',    `📜 ทั้งหมด (${allQuests.length})`],
    ].map(([k, lbl]) => `
      <button data-quest-filter="${k}" style="padding:5px 10px;border-radius:7px;font-size:11.5px;font-weight:700;cursor:pointer;
        background:${this.questFilter === k ? '#3730a3' : '#1e293b'};border:1px solid ${this.questFilter === k ? '#818cf8' : '#334155'};color:#f8fafc;">${lbl}</button>
    `).join('');

    const trackedId = this.getTrackedQuestId();
    const listHtml = visibleQuests.map((q) => {
      const isAct = activeSet.has(q.quest_id);
      const isDone = doneSet.has(q.quest_id) && !isAct;
      const isTracked = trackedId === q.quest_id;
      const sel = this.selectedQuestId === q.quest_id;
      const typeTag = q.completion?.rescue ? 'กู้ภัย' : q.completion?.expedition ? 'สำรวจ · รับซ้ำได้' : q.quest_type === 'main' ? 'หลัก' : (q.quest_type === 'secret' ? 'ลับ' : 'รอง');
      return `
        <button data-quest-select="${q.quest_id}" style="width:100%;text-align:left;padding:9px 10px;border-radius:9px;cursor:pointer;
          background:${sel ? '#1e3a8a' : '#0f172a'};border:1.5px solid ${sel ? '#fde047' : (isTracked ? '#38bdf8' : (isDone ? '#166534' : '#1e293b'))};color:#f8fafc;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
            <span style="font-weight:800;font-size:12px;color:${isDone ? '#4ade80' : (isAct ? '#fde047' : '#cbd5e1')};">
              ${isTracked ? '🧭 ' : ''}${isDone ? '✅ ' : isAct ? '📌 ' : '🔒 '}${escapeHtml(q.title_th || q.title)}
            </span>
            <span style="font-size:9.5px;padding:1px 5px;border-radius:4px;background:#1e293b;color:#93c5fd;">Act ${q.act_id} · ${typeTag}</span>
          </div>
          <div style="font-size:10.5px;color:#94a3b8;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${escapeHtml(q.objective || q.summary || '')}
          </div>
        </button>`;
    }).join('');

    let detailHtml = '<div style="color:#94a3b8;font-size:12.5px;padding:20px;text-align:center;">คลิกเลือกภารกิจทางซ้ายเพื่อดูรายละเอียดสิ่งที่ต้องทำ พิกัดเป้าหมาย และของรางวัล</div>';
    if (this.selectedQuestId) {
      const q = this.registry.questsById.get(this.selectedQuestId);
      if (q) {
        const isAct = activeSet.has(q.quest_id);
        const isDone = doneSet.has(q.quest_id) && !isAct;
        const z = this.registry.zonesById.get(q.zone_id);
        const giver = this.registry.charactersById.get(q.giver_npc_id);
        const battleIds = questBattleIds(q);
        const btl = q.battle_id ? this.registry.npcTeamsById.get(q.battle_id) : null;
        const btlWon = battleIds.length > 0 && battleIds.every((id) => save.world.defeated_battles.includes(id));
        const inZone = save.world.current_zone_id === q.zone_id;
        const unlockedZone = (save.world.unlocked_zones || []).includes(q.zone_id);

        // Build concrete step-by-step action checklist!
        const steps = [];
        if (z) {
          steps.push({
            done: isDone || inZone || unlockedZone,
            text: `เดินทางไปยังพื้นที่: ${z.name_th} (แนะนำ Lv.${z.min_level}–${z.max_level})`,
          });
        }
        if (q.time_requirement && q.time_requirement !== 'Any') {
          steps.push({
            done: isDone,
            text: `เงื่อนไขเวลา: ต้องไปในช่วง ${q.time_requirement === 'Midnight' ? 'เที่ยงคืน (00:00–00:59)' : q.time_requirement}`,
          });
        }
        steps.push({
          done: isDone,
          text: q.objective || q.summary || 'ดำเนินการตามเนื้อเรื่องหลัก',
        });
        for (const item of projectMaterials(save, q, this.registry)) {
          steps.push({ done: isDone || item.owned >= item.required,
            text: `${item.name} ${isDone ? item.required : Math.min(item.owned, item.required)}/${item.required}` });
        }
        if (q.completion?.rescue) {
          const rescue = q.completion.rescue;
          const safe = save.quests.story_flags[rescue.safe_flag] === true;
          const field = this.registry.zonesById.get(rescue.zone_id);
          steps.push({ done: safe, text: `ช่วย ${rescue.name} ที่${field.name_th} ด้วยการรักษาหรือขับไล่อสูรที่ขวางทาง` });
          steps.push({ done: isDone, text: 'รายงานที่กระดานสำรวจสมาคมในเมืองชายแดน' });
        }
        if (q.completion?.expedition) {
          const { area, tribe, steps: normalSteps } = q.completion.expedition;
          const job = getExpedition(save);
          const working = job?.quest_id === q.quest_id;
          const monster = working && (job.monster.nickname || this.registry.getStageInfo(job.monster.species_id, job.monster.stage)?.name || job.monster.species_id);
          steps.push({ done: working && job.steps_left === 0, text: working
            ? `${monster} · ${job.steps_left ? `เหลืออีก ${job.steps_left} ก้าว` : 'พร้อมรับที่กระดานสำรวจ'}`
            : `${area} · ${normalSteps} ก้าว · เผ่า ${tribe} ใช้เวลาเดินครึ่งหนึ่ง` });
        }
        for (const id of battleIds) {
          const battle = this.registry.npcTeamsById.get(id);
          if (!battle) continue;
          steps.push({
            done: isDone || save.world.defeated_battles.includes(id),
            text: `เอาชนะ ${battle.name_th} [${battle.battle_format}]`,
          });
        }

        const stepsHtml = steps.map((st) => `
          <div style="display:flex;gap:8px;align-items:flex-start;padding:7px 9px;border-radius:7px;background:#0f172a;border:1px solid ${st.done ? '#166534' : '#1e293b'};font-size:12px;">
            <span style="font-size:13px;">${st.done ? '✅' : '⬜'}</span>
            <span style="color:${st.done ? '#86efac' : '#f1f5f9'};line-height:1.45;">${escapeHtml(st.text)}</span>
          </div>`).join('');

        const rewardItemsHtml = (q.reward_items || []).map((iid) => {
          const it = this.registry.itemsById.get(iid);
          return `<span style="background:#1e293b;border:1px solid #475569;border-radius:6px;padding:3px 8px;font-size:11px;color:#fef08a;">🎁 ${escapeHtml(it ? (it.name_th || it.name) : iid)}</span>`;
        }).join(' ');

        const unlockHtml = (q.unlocks_zones || []).map((zid) => {
          const uz = this.registry.zonesById.get(zid);
          return `<span style="background:#172554;border:1px solid #3b82f6;border-radius:6px;padding:3px 8px;font-size:11px;color:#bfdbfe;">🗺️ ปลดล็อก: ${escapeHtml(uz ? uz.name_th : zid)}</span>`;
        }).join(' ');

        const statusBadge = isDone
          ? '<span style="background:#166534;color:#bbf7d0;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:800;">✅ สำเร็จแล้ว</span>'
          : isAct
            ? '<span style="background:#854d0e;color:#fef08a;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:800;">📌 กำลังดำเนินการ</span>'
            : (q.completion?.expedition || q.completion?.rescue) && (q.prereq_flags || []).every(flag => save.quests.story_flags[flag] === true)
              ? '<span style="background:#0c4a6e;color:#e0f2fe;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:800;">รับที่กระดานสำรวจ</span>'
              : '<span style="background:#334155;color:#cbd5e1;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:800;">🔒 ยังไม่ปลดล็อก</span>';

        const isTracked = trackedId === q.quest_id;
        const routeNames = this.getQuestRoute(q) || [];
        const routeBanner = routeNames.length > 1
          ? `<div style="margin-bottom:10px;padding:7px 10px;border-radius:8px;background:#082f49;border:1px solid #0284c7;font-size:11.5px;color:#bae6fd;">
               🧭 <b>เส้นทางแนะนำ (${routeNames.length - 1} โซน):</b> ${escapeHtml(routeNames.join(' → '))}
             </div>`
          : (inZone
            ? `<div style="margin-bottom:10px;padding:7px 10px;border-radius:8px;background:#052e16;border:1px solid #16a34a;font-size:11.5px;color:#bbf7d0;">
                 📍 <b>คุณอยู่ในพื้นที่เป้าหมายแล้ว!</b> กดปุ่ม "นำทางไปหาเป้าหมาย" เพื่อให้ลูกศรชี้ไปหาเป้าหมายในแมพนี้
               </div>`
            : '');

        const guideControlsHtml = !isDone ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <button data-quest-track="${q.quest_id}" style="padding:7px 13px;border-radius:8px;background:${isTracked ? '#0369a1' : '#0284c7'};border:1.5px solid #7dd3fc;color:#ffffff;font-weight:800;font-size:12px;cursor:pointer;">
              ${isTracked ? '🧭 กำลังนำทางภารกิจนี้ (กดเพื่อกลับหน้าแมพ)' : '🧭 นำทางไปหาเป้าหมาย (Guide)'}
            </button>
            <button data-quest-map="${q.quest_id}" style="padding:7px 12px;border-radius:8px;background:#1e293b;border:1.5px solid #38bdf8;color:#e0f2fe;font-weight:700;font-size:12px;cursor:pointer;">
              🗺️ ดูเส้นทางบนแผนที่โลก
            </button>
            ${isTracked ? `<button data-quest-untrack="1" style="padding:7px 10px;border-radius:8px;background:#334155;border:1px solid #64748b;color:#e2e8f0;font-size:11.5px;cursor:pointer;">🛑 หยุดนำทาง</button>` : ''}
          </div>` : '';

        detailHtml = `
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
            <div>
              <div style="font-size:11px;color:#93c5fd;font-weight:700;">ACT ${q.act_id} · ${q.quest_type === 'main' ? 'ภารกิจเนื้อเรื่องหลัก' : (q.quest_type === 'secret' ? 'ภารกิจลับ' : 'ภารกิจรอง')}</div>
              <h3 style="color:#fde047;font-size:16px;margin-top:2px;">${escapeHtml(q.title_th || q.title)}</h3>
            </div>
            ${statusBadge}
          </div>

          ${guideControlsHtml}
          ${routeBanner}

          <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:11.5px;color:#cbd5e1;margin-bottom:10px;background:#0f172a;padding:7px 10px;border-radius:8px;border:1px solid #1e293b;">
            <span>👤 ผู้มอบภารกิจ: <b style="color:#f8fafc;">${escapeHtml(giver ? giver.name : (q.giver_npc_id || 'สมาคมผู้ผูกวิญญาณ'))}</b></span>
            <span>📍 เป้าหมาย: <b style="color:#38bdf8;">${escapeHtml(z ? z.name_th : q.zone_id)}</b></span>
          </div>

          <div style="font-size:12px;font-weight:800;color:#fde047;margin-bottom:6px;">📋 รายละเอียดสิ่งที่ต้องทำ:</div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">${stepsHtml}</div>

          <div style="font-size:12px;font-weight:800;color:#4ade80;margin-bottom:6px;">🏆 รางวัลเมื่อสำเร็จ:</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${q.reward_gold > 0 ? `<span style="background:#422006;border:1px solid #eab308;border-radius:6px;padding:3px 8px;font-size:11px;color:#fef08a;font-weight:800;">💰 ${Number(q.reward_gold).toLocaleString()} Gold</span>` : ''}
            ${rewardItemsHtml}
            ${unlockHtml}
          </div>
        `;
      }
    }

    const bountySt = ensureGuildBountiesState(save, this.registry);
    const gRank = getGuildRankInfo(bountySt?.gp || 0);
    const bountyChips = (bountySt?.contracts || []).map((c) => {
      const done = c.progress >= c.target;
      return `<div style="flex:1;min-width:170px;padding:6px 8px;border-radius:7px;background:${done ? 'rgba(20,83,45,0.45)' : '#0f172a'};border:1px solid ${done ? '#4ade80' : '#334155'};">
        <div style="font-size:11px;font-weight:800;color:${done ? '#86efac' : '#f1f5f9'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${done ? '🎁 ' : '📜 '}${escapeHtml(c.title)}</div>
        <div style="font-size:10px;color:${done ? '#bbf7d0' : '#94a3b8'};margin-top:2px;">${c.progress}/${c.target}${done ? ' · รับรางวัลที่คลาร่า!' : ` · +${c.gp} GP`}</div>
      </div>`;
    }).join('');
    const bountyBannerHtml = `
      <div style="margin-bottom:10px;padding:8px 10px;border-radius:9px;background:#0b1222;border:1px solid #334155;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <span style="font-size:12px;font-weight:900;color:${gRank.color};">🏅 สมาคมแรงก์ ${gRank.rank} · ${escapeHtml(gRank.title)} (${gRank.gp} GP)</span>
          <span style="font-size:10.5px;color:#94a3b8;">รับรางวัล/รีเฟรชสัญญาได้ที่กระดานคลาร่า (เมืองชายแดน)</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${bountyChips}</div>
      </div>`;

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <h2 style="font-size:16px;color:#fde047;">📜 บันทึกภารกิจ (คลิกที่ภารกิจเพื่อดูรายละเอียด)</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${filterBtns}</div>
      </div>
      ${bountyBannerHtml}
      <div style="display:grid;grid-template-columns:255px 1fr;gap:12px;">
        <div style="display:flex;flex-direction:column;gap:6px;max-height:420px;overflow-y:auto;padding-right:4px;">
          ${listHtml || '<div style="color:#64748b;font-size:12px;padding:14px;">ไม่มีภารกิจในหมวดนี้</div>'}
        </div>
        <div style="background:#0b1222;border:1px solid #1e293b;border-radius:10px;padding:13px;">
          ${detailHtml}
        </div>
      </div>
    `;
  }

  _renderWorldMap(save) {
    const unlocked = new Set((save.world && save.world.unlocked_zones) || []);
    const zones = Array.from(this.registry.zonesById.values());
    const rows = zones.map((z) => {
      const isCur = save.world.current_zone_id === z.zone_id;
      const isUnl = unlocked.has(z.zone_id);
      const badge = isCur ? '📍 ' : (isUnl ? '🔓 ' : '🔒 ');
      return `
        <div style="background:${isCur ? '#1e3a8a' : '#0f172a'};border:1px solid ${isCur ? '#fde047' : '#1e293b'};border-radius:8px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;opacity:${isUnl ? '1' : '0.52'};">
          <div>
            <div style="font-weight:800;font-size:12px;color:${isCur ? '#fde047' : '#f1f5f9'};">${badge}${escapeHtml(z.name_th)}</div>
            <div style="font-size:10.5px;color:#94a3b8;">Act ${z.act_id} · แนะนำ Lv.${z.min_level}–${z.max_level} · ${z.zone_type}</div>
          </div>
          ${(isUnl && !isCur && z.zone_type === 'town') ? `<button data-fast-travel="${z.zone_id}" style="padding:4px 9px;border-radius:6px;background:#0369a1;border:1px solid #38bdf8;color:#fff;font-size:11px;cursor:pointer;">✈️ วาร์ปไปเมืองนี้</button>` : ''}
        </div>`;
    }).join('');
    return `
      <h2 style="font-size:16px;color:#fde047;margin-bottom:8px;">🗺️ แผนที่โลก Valdoria (${unlocked.size} / ${zones.length} โซนที่ค้นพบ)</h2>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">${rows}</div>
    `;
  }

  _renderSaveMenu(save) {
    const slots = this.story.listSaveSlots();
    const cards = slots.map((s) => {
      if (s.empty) {
        return `
          <div style="background:#0f172a;border:1.5px dashed #334155;border-radius:10px;padding:12px;display:flex;justify-content:space-between;align-items:center;">
            <div><b style="color:#94a3b8;">ช่องเซฟที่ ${s.slot}</b> — <span style="color:#64748b;">ว่างเปล่า</span></div>
            <button data-save-slot="${s.slot}" style="padding:6px 12px;border-radius:7px;background:#166534;border:1px solid #4ade80;color:#fff;font-weight:800;cursor:pointer;">💾 บันทึกลงช่อง ${s.slot}</button>
          </div>`;
      }
      const icons = s.partyPreview.map((p) => `<img src="${escapeHtml(p.sprite_path)}" title="Lv.${p.level}" style="width:32px;height:32px;image-rendering:pixelated;" />`).join('');
      return `
        <div style="background:#0f172a;border:1.5px solid #334155;border-radius:10px;padding:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div>
              <div style="font-weight:800;color:#fde047;font-size:13.5px;">ช่องที่ ${s.slot}: ${escapeHtml(s.playerName)} (${s.guildRank})</div>
              <div style="font-size:11.5px;color:#cbd5e1;">📍 ${escapeHtml(s.zoneNameTh)} · ⏱ ${formatPlaytime(s.playtimeSeconds)} · 💰 ${Number(s.gold).toLocaleString()} G · 📖 ${s.caughtCount}/365</div>
              <div style="font-size:10px;color:#64748b;">บันทึกล่าสุด: ${new Date(s.savedAt).toLocaleString('th-TH')}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button data-save-slot="${s.slot}" style="padding:6px 10px;border-radius:7px;background:#166534;border:1px solid #4ade80;color:#fff;font-weight:700;cursor:pointer;">💾 เซฟทับ</button>
              <button data-load-slot="${s.slot}" style="padding:6px 10px;border-radius:7px;background:#1d4ed8;border:1px solid #60a5fa;color:#fff;font-weight:700;cursor:pointer;">📂 โหลด</button>
              <button data-del-slot="${s.slot}" style="padding:6px 8px;border-radius:7px;background:#7f1d1d;border:1px solid #ef4444;color:#fff;cursor:pointer;">🗑️</button>
            </div>
          </div>
          <div style="display:flex;gap:4px;margin-top:6px;">${icons}</div>
        </div>`;
    }).join('');

    const cloudConfigured = isCloudConfigured();
    const cloudSession = getCloudSession();
    const cloudAutoSync = isCloudAutoSyncEnabled();
    const fbCfg = getFirebaseConfig();
    const cloudStatusLine = this._cloudStatusMsg
      ? `<div style="margin-top:6px;font-size:11.5px;color:${this._cloudStatusErr ? '#fca5a5' : '#86efac'};">${escapeHtml(this._cloudStatusMsg)}</div>`
      : '';

    let cloudBodyHtml = '';
    if (!cloudConfigured) {
      cloudBodyHtml = `
        <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:8px;">
          ยังไม่ได้เชื่อมต่อ Firebase Project — ใส่ค่า <b>apiKey</b> และ <b>projectId</b> จาก Firebase Console เพื่อเปิดใช้งานเซฟออนไลน์ข้ามเครื่อง
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <input data-cloud-apikey="1" type="text" placeholder="Firebase apiKey" value="${escapeHtml(fbCfg.apiKey)}" style="flex:1;min-width:160px;padding:6px 8px;border-radius:6px;background:#020617;border:1px solid #334155;color:#f8fafc;font-size:11.5px;" />
          <input data-cloud-projectid="1" type="text" placeholder="Firebase projectId" value="${escapeHtml(fbCfg.projectId)}" style="flex:1;min-width:140px;padding:6px 8px;border-radius:6px;background:#020617;border:1px solid #334155;color:#f8fafc;font-size:11.5px;" />
          <button data-cloud-savecfg="1" style="padding:6px 12px;border-radius:7px;background:#0284c7;border:1px solid #38bdf8;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;">🔗 เชื่อมต่อ</button>
        </div>`;
    } else if (!cloudSession) {
      cloudBodyHtml = `
        <div style="font-size:11.5px;color:#94a3b8;margin-bottom:8px;">
          เข้าสู่ระบบหรือสมัครไอดีใหม่ด้วย <b>ชื่อไอดี (อังกฤษ/ตัวเลข 3+ ตัว) + รหัสผ่าน (6+ ตัว)</b> เพื่อซิงก์เซฟข้ามเว็บและมือถือ
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <input data-cloud-id="1" type="text" placeholder="ชื่อไอดี (เช่น hunter01) หรือ อีเมล" style="flex:1;min-width:155px;padding:6px 8px;border-radius:6px;background:#020617;border:1px solid #334155;color:#f8fafc;font-size:12px;" />
          <input data-cloud-pw="1" type="password" placeholder="รหัสผ่าน (6 ตัวขึ้นไป)" style="flex:1;min-width:135px;padding:6px 8px;border-radius:6px;background:#020617;border:1px solid #334155;color:#f8fafc;font-size:12px;" />
          <button data-cloud-login="1" style="padding:6px 11px;border-radius:7px;background:#1d4ed8;border:1px solid #60a5fa;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;">🔑 เข้าสู่ระบบ</button>
          <button data-cloud-signup="1" style="padding:6px 11px;border-radius:7px;background:#15803d;border:1px solid #4ade80;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;">✨ สมัครไอดีใหม่</button>
        </div>`;
    } else {
      const meta = this._cloudMetaCache;
      const metaHtml = meta
        ? `<div style="font-size:11px;color:#cbd5e1;margin-bottom:7px;padding:6px 8px;border-radius:7px;background:rgba(2,6,23,0.7);border:1px solid #1e293b;">
            ☁️ เซฟบนคลาวด์ล่าสุด: <b style="color:#fde047;">${escapeHtml(meta.playerName)}</b> · 📍 ${escapeHtml(meta.zoneName)} · ⏱ ${formatPlaytime(meta.playtimeSeconds)} · 💰 ${Number(meta.gold).toLocaleString()} G · 📖 ${meta.caughtCount}/409
            ${meta.updatedAt ? `<span style="color:#64748b;"> (${new Date(meta.updatedAt).toLocaleString('th-TH')})</span>` : ''}
          </div>`
        : '';
      cloudBodyHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div style="font-size:12px;color:#e2e8f0;">
            👤 ไอดีออนไลน์: <b style="color:#38bdf8;">${escapeHtml(cloudSession.displayId || cloudSession.email)}</b>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <label style="font-size:11.5px;color:#cbd5e1;display:inline-flex;align-items:center;gap:5px;cursor:pointer;">
              <input type="checkbox" data-cloud-autosync="1" ${cloudAutoSync ? 'checked' : ''} /> ซิงก์อัตโนมัติทุกครั้งที่เซฟ
            </label>
            <button data-cloud-logout="1" style="padding:4px 9px;border-radius:6px;background:#334155;border:1px solid #64748b;color:#f8fafc;font-size:11px;cursor:pointer;">ออกจากระบบ</button>
          </div>
        </div>
        ${metaHtml}
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button data-cloud-upload="1" style="padding:6px 12px;border-radius:7px;background:#0369a1;border:1px solid #38bdf8;color:#fff;font-weight:800;font-size:12px;cursor:pointer;">☁️ อัปโหลดเซฟปัจจุบันขึ้นคลาวด์</button>
          <button data-cloud-download="1" style="padding:6px 12px;border-radius:7px;background:#6d28d9;border:1px solid #a78bfa;color:#fff;font-weight:800;font-size:12px;cursor:pointer;">📥 ดึงเซฟจากคลาวด์มาเล่น</button>
        </div>`;
    }

    const cloudPanelHtml = `
      <div style="background:linear-gradient(135deg, rgba(14,26,52,0.95), rgba(15,23,42,0.95));border:1.5px solid ${cloudSession ? '#38bdf8' : '#334155'};border-radius:10px;padding:11px 12px;margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
          <div style="font-weight:800;font-size:13.5px;color:#38bdf8;">☁️ เซฟออนไลน์ข้ามเครื่อง (Firebase Cloud Save)</div>
          ${cloudConfigured ? `<span style="font-size:10.5px;color:#4ade80;">● เชื่อมต่อแล้ว (${escapeHtml(fbCfg.projectId)})</span>` : `<span style="font-size:10.5px;color:#fbbf24;">○ รอใส่ Firebase Config</span>`}
        </div>
        ${cloudBodyHtml}
        ${cloudStatusLine}
      </div>`;

    return `
      <h2 style="font-size:16px;color:#fde047;margin-bottom:10px;">💾 บันทึกเกมและสำรองข้อมูล (Save / Load)</h2>
      ${cloudPanelHtml}
      <div style="display:flex;flex-direction:column;gap:9px;margin-bottom:12px;">${cards}</div>
      <div style="background:#0b1222;border:1px solid #1e293b;border-radius:10px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <span style="font-size:12px;color:#94a3b8;">📁 สำรองไฟล์เซฟลงเครื่อง (.json) เพื่อเก็บถาวรหรือย้ายเครื่องเล่นต่อได้</span>
        <div style="display:flex;gap:7px;">
          <button data-export-save="1" style="padding:6px 11px;border-radius:7px;background:#334155;border:1px solid #64748b;color:#fff;font-weight:700;cursor:pointer;">⬇️ ดาวน์โหลดไฟล์เซฟ</button>
          <input type="file" data-import-save="1" accept=".json" style="display:none;" />
          <button data-import-btn="1" style="padding:6px 11px;border-radius:7px;background:#334155;border:1px solid #64748b;color:#fff;font-weight:700;cursor:pointer;">⬆️ นำเข้าไฟล์เซฟ</button>
        </div>
      </div>
    `;
  }

  _renderAchievements(save) {
    const list = getAchievements(save, this.story);
    const claimedCount = list.filter(entry => entry.claimed).length;
    return `
      <h2 class="achievement-heading">🏆 ความสำเร็จ <span>รับรางวัลแล้ว ${claimedCount}/${list.length}</span></h2>
      <div class="achievement-grid">${list.map(entry => {
        const rewards = [
          entry.gold && `${entry.gold.toLocaleString()} G`,
          ...Object.entries(entry.items || {}).map(([id, quantity]) => {
            const item = this.registry.itemsById.get(id);
            return `${item?.name_th || item?.name || id} ×${quantity}`;
          }),
          entry.title && `ฉายา ${entry.title}`, entry.frame, entry.badge, entry.hint && 'เบาะแสอสูรหายาก',
        ].filter(Boolean);
        const claim = entry.claimed ? 'รับแล้ว' : entry.complete
          ? `<button type="button" class="hud-btn" data-achievement-claim="${entry.id}">รับรางวัล</button>`
          : 'กำลังสะสม';
        return `
          <article class="achievement-card" data-achievement="${entry.id}">
            <h3>${escapeHtml(entry.name)}</h3>
            <p>${escapeHtml(entry.goal)}</p>
            <div class="achievement-progress"><progress value="${entry.progress}" max="${entry.target}" aria-label="${escapeHtml(entry.name)}"></progress><span>${entry.progress}/${entry.target}</span></div>
            <p class="achievement-reward">🎁 ${escapeHtml(rewards.join(' · '))}</p>
            ${entry.claimed && entry.hint ? `<p>${escapeHtml(entry.hint)}</p>` : ''}
            <div data-achievement-status>${claim}</div>
          </article>`;
      }).join('')}</div>`;
  }

  _renderOptionsAndCard(save) {
    const st = save.settings || {};
    const spd = st.battle_speed || 'normal';
    const rep = save.player.faction_rep || {};
    const { crests, earned, master } = this.story.getCrestProgress(save);
    const unlocked = getAchievements(save, this.story).filter(entry => entry.claimed);
    const decoration = (type) => unlocked.find(entry => entry.id === save.achievements?.[`equipped_${type}`])?.[type];
    const decorationSelect = (type, label) => {
      const choices = unlocked.filter(entry => entry[type]);
      if (!choices.length) return '';
      return `<label>${label}
        <select data-achievement-equip="${type}">
          <option value="">ค่าเริ่มต้น</option>
          ${choices.map(entry => `<option value="${entry.id}" ${decoration(type) === entry[type] ? 'selected' : ''}>${escapeHtml(entry[type])}</option>`).join('')}
        </select></label>`;
    };
    const title = decoration('title');
    const frame = decoration('frame');
    const badge = decoration('badge');
    return `
      <h2 style="font-size:16px;color:#fde047;margin-bottom:10px;">⚙️ บัตรผู้ผูกวิญญาณ & ตั้งค่าระบบ (Trainer Card / ETC)</h2>
      <div class="soulbinder-card${frame ? ' soulbinder-card-dragon' : ''}" data-soulbinder-card>
        <div style="font-weight:900;color:#fde047;font-size:14px;">🪪 ${escapeHtml(save.player.name)} · แรงก์สมาคม: ${escapeHtml(save.player.guild_rank)}</div>
        ${title ? `<div class="achievement-card-title">✦ ${escapeHtml(title)}</div>` : ''}
        ${badge ? `<div class="achievement-card-badge">🛡 ${escapeHtml(badge)}</div>` : ''}
        <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">
          💰 เงิน: ${Number(save.player.gold).toLocaleString()} G · ⏱ เวลาเล่น: ${formatPlaytime(save.playtime_seconds)} · 📖 สารานุกรม: ${(save.bestiary.caught_species||[]).length}/${this.registry.monstersById.size} · 📚 คลังอสูร: ${(save.storage_box||[]).length} ตัว
        </div>
        <div class="crest-card-blessing" style="font-size:12px;margin-top:4px;">ศิลาพันธสัญญา ${earned.length}/${crests.length}${master ? ' · Grand Soul-Binder' : ''}</div>
        <div style="font-size:11.5px;color:#94a3b8;margin-top:4px;">
          ⚖️ สายพันธสัญญา: ${save.player.pact_alignment} · จักรวรรดิเหล็ก: ${rep.iron_empire||0} · มหาวิหารสุริยัน: ${rep.solar_inquisition||0} · ภาคีพงไพร: ${rep.wild_covenant||0}
        </div>
        <div class="achievement-loadout">
          ${decorationSelect('title', 'ฉายา')}
          ${decorationSelect('frame', 'กรอบบัตร')}
          ${decorationSelect('badge', 'ตรา')}
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:9px;">
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;">
          <span>⏱️ ความเร็วข้อความการต่อสู้</span>
          <select data-opt="battle_speed" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:6px;padding:5px 8px;">
            <option value="relaxed" ${spd === 'relaxed' ? 'selected' : ''}>ช้าสบายตา (1.25×)</option>
            <option value="normal" ${spd === 'normal' ? 'selected' : ''}>มาตรฐาน (1.0×)</option>
            <option value="brisk" ${spd === 'brisk' ? 'selected' : ''}>กระชับ (0.72×)</option>
          </select>
        </div>
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;">
          <span>⚡ ตัวคูณความเร็วฉากต่อสู้ (ปรับในฉากสู้ได้ด้วย)</span>
          <select data-opt="battle_speed_mult" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:6px;padding:5px 8px;">
            <option value="1" ${Number(st.battle_speed_mult || 1) === 1 ? 'selected' : ''}>⚡ 1× ปกติ</option>
            <option value="2" ${Number(st.battle_speed_mult || 1) === 2 ? 'selected' : ''}>⚡ 2× เร็ว (แนะนำตอนฟาร์ม)</option>
            <option value="3" ${Number(st.battle_speed_mult || 1) === 3 ? 'selected' : ''}>⚡ 3× เทอร์โบ</option>
          </select>
        </div>
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <span>🎵 เสียงเพลงประกอบ (BGM): <b data-opt-val="bgm_volume" style="color:#7dd3fc;">${Math.round((st.bgm_volume ?? 0.34) * 100)}%</b></span>
          <input data-opt-range="bgm_volume" type="range" min="0" max="100" step="5" value="${Math.round((st.bgm_volume ?? 0.34) * 100)}" style="width:150px;accent-color:#38bdf8;cursor:pointer;" />
        </div>
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <span>🔊 เสียงเอฟเฟกต์ (SFX): <b data-opt-val="sfx_volume" style="color:#86efac;">${Math.round((st.sfx_volume ?? 0.65) * 100)}%</b></span>
          <input data-opt-range="sfx_volume" type="range" min="0" max="100" step="5" value="${Math.round((st.sfx_volume ?? 0.65) * 100)}" style="width:150px;accent-color:#4ade80;cursor:pointer;" />
        </div>
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;">
          <span>✨ แบ่ง EXP ให้ทีมสำรอง (Exp-Share 35%)</span>
          <button data-opt-toggle="exp_share" style="padding:5px 12px;border-radius:6px;background:${st.exp_share !== false ? '#166534' : '#334155'};color:#fff;border:none;cursor:pointer;">${st.exp_share !== false ? 'เปิด' : 'ปิด'}</button>
        </div>
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;">
          <span>🌫️ หมอกสำรวจแผนที่ (Fog of War)</span>
          <button data-opt-toggle="fog_of_war" style="padding:5px 12px;border-radius:6px;background:${st.fog_of_war ? '#166534' : '#334155'};color:#fff;border:none;cursor:pointer;">${st.fog_of_war ? 'เปิด' : 'ปิด'}</button>
        </div>
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;">
          <span>🔋 โหมดประหยัดแบต/ลดเครื่องร้อน (30 FPS · เอฟเฟกต์สู้ 60 FPS)</span>
          <button data-opt-toggle="power_saver" style="padding:5px 12px;border-radius:6px;background:${(st.power_saver !== undefined ? st.power_saver : document.documentElement.classList.contains('mobile-ui')) ? '#166534' : '#334155'};color:#fff;border:none;cursor:pointer;">${(st.power_saver !== undefined ? st.power_saver : document.documentElement.classList.contains('mobile-ui')) ? 'เปิด' : 'ปิด (60 FPS)'}</button>
        </div>
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;">
          <span>✨ เอฟเฟกต์แสงกลางคืนและหิ่งห้อย (ปิดได้เพื่อประหยัดแบตเพิ่ม)</span>
          <button data-opt-toggle="ambient_fx" style="padding:5px 12px;border-radius:6px;background:${st.ambient_fx !== false ? '#166534' : '#334155'};color:#fff;border:none;cursor:pointer;">${st.ambient_fx !== false ? 'เปิด' : 'ปิด (ประหยัดแบต)'}</button>
        </div>
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;">
          <span>📊 คู่มือตารางแพ้-ชนะ 10 ธาตุ & สถานะผิดปกติ</span>
          <button data-open-typechart="1" style="padding:5px 12px;border-radius:6px;background:#1e3a8a;border:1px solid #38bdf8;color:#fff;cursor:pointer;font-weight:700;">เปิดตารางธาตุ</button>
        </div>
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;">
          <span>📖 คู่มือผู้เล่นฉบับย่อ (สอนท่า, ฟักไข่, Awakening, รอยแยก)</span>
          <button data-open-guide="1" style="padding:5px 12px;border-radius:6px;background:#3730a3;border:1px solid #818cf8;color:#fff;cursor:pointer;font-weight:700;">เปิดคู่มือ</button>
        </div>
      </div>
    `;
  }

  _bindEvents(container) {
    const save = this.getSave();
    const rerender = () => this.renderInto(container);

    container.querySelectorAll('[data-menu-tab]').forEach((el) => {
      el.onclick = () => {
        const changed = this.activeTab !== el.dataset.menuTab;
        this.activeTab = el.dataset.menuTab;
        this.renderInto(container, { resetScroll: true });
        if (changed) this.onTabChange();
      };
    });
    const closeBtn = container.querySelector('[data-menu-close]');
    if (closeBtn) closeBtn.onclick = () => { if (this.onClose) this.onClose(); };

    const saveAchievement = (change) => {
      const next = structuredClone(save);
      const result = change(next);
      if (!result) return false;
      try {
        this.onSaveAchievement(next);
      } catch {
        this.onToast('บันทึกความสำเร็จไม่สำเร็จ กรุณาลองใหม่');
        return false;
      }
      Object.assign(save, next);
      this.onSaveChanged(save);
      return result;
    };
    container.querySelectorAll('[data-achievement-claim]').forEach(button => {
      button.onclick = () => {
        const entry = saveAchievement(next => claimAchievement(next, this.story, button.dataset.achievementClaim));
        if (entry) this.onToast(`🏆 รับรางวัล ${entry.name} แล้ว`);
        rerender();
      };
    });
    container.querySelectorAll('[data-achievement-equip]').forEach(select => {
      select.onchange = () => {
        saveAchievement(next => setAchievementDecoration(next, this.story, select.dataset.achievementEquip, select.value));
        rerender();
      };
    });

    // Soul-Dex events
    container.querySelectorAll('[data-dex-filter]').forEach((el) => {
      el.onclick = () => { this.dexFilter = el.dataset.dexFilter; this.renderInto(container, { resetScroll: true }); };
    });
    container.querySelectorAll('[data-dex-select]').forEach((el) => {
      el.onclick = () => { this.selectedDexId = el.dataset.dexSelect; rerender(); };
    });
    container.querySelectorAll('[data-dex-hunt-zone]').forEach((el) => {
      el.onclick = () => {
        this.onTrackHunt({
          speciesId: el.dataset.dexHuntSpecies,
          speciesName: el.dataset.dexHuntName,
          zoneId: el.dataset.dexHuntZone,
          methodLabel: el.dataset.dexHuntMethod || '🌿 พื้นที่เกิด',
          minLevel: Number(el.dataset.dexHuntMin || 1),
          maxLevel: Number(el.dataset.dexHuntMax || 1),
        }, false);
      };
    });
    container.querySelectorAll('[data-dex-warp-zone]').forEach((el) => {
      el.onclick = () => {
        this.onTrackHunt({
          speciesId: el.dataset.dexHuntSpecies,
          speciesName: el.dataset.dexHuntName,
          zoneId: el.dataset.dexWarpZone,
          methodLabel: el.dataset.dexHuntMethod || '🌿 พื้นที่เกิด',
          minLevel: Number(el.dataset.dexHuntMin || 1),
          maxLevel: Number(el.dataset.dexHuntMax || 1),
        }, true);
      };
    });
    const dexIn = container.querySelector('[data-dex-search]');
    if (dexIn) dexIn.oninput = (e) => { this.dexSearch = e.target.value; rerender(); };

    // Party events (select monster dossier, set lead, rename, equip held item, evolve, move manager, quick heal!)
    const relicSel = container.querySelector('[data-party-relic]');
    if (relicSel) {
      relicSel.onchange = (e) => {
        const res = equipSoulRelic(save, e.target.value || null);
        if (res.ok) {
          this.onSaveChanged();
          this.onToast(res.message);
          rerender();
        }
      };
    }
    const qhBtn = container.querySelector('[data-party-quickheal]');
    if (qhBtn) qhBtn.onclick = () => {
      const res = this.progression.quickHealParty(save);
      this.onToast(res.message);
      if (res.ok) this.onSaveChanged(save);
      rerender();
    };
    const evBtn = container.querySelector('[data-toggle-ev]');
    if (evBtn) evBtn.onclick = () => { this.showHiddenEv = !this.showHiddenEv; rerender(); };
    container.querySelectorAll('[data-party-select]').forEach((el) => {
      el.onclick = () => {
        this.selectedPartyIdx = Number(el.dataset.partySelect);
        this.pendingRelearnSkillId = null;
        rerender();
      };
    });
    const mmBtn = container.querySelector('[data-toggle-movemgr]');
    if (mmBtn) mmBtn.onclick = () => {
      this.moveManagerOpen = !this.moveManagerOpen;
      this.pendingRelearnSkillId = null;
      rerender();
    };
    container.querySelectorAll('[data-relearn-skill]').forEach((el) => {
      el.onclick = () => {
        const mon = (save.party || [])[this.selectedPartyIdx];
        const sid = el.dataset.relearnSkill;
        if (!mon || !sid) return;
        if ((mon.moves || []).length < 4) {
          const res = this.progression.replaceMonsterMove(mon, -1, sid);
          if (res.ok) {
            this.onSaveChanged(save);
            this.onToast(`✨ เพิ่มสกิล ${res.newSkill.name_th || res.newSkill.name} เรียบร้อย!`);
          }
          rerender();
        } else {
          this.pendingRelearnSkillId = (this.pendingRelearnSkillId === sid) ? null : sid;
          rerender();
        }
      };
    });
    container.querySelectorAll('[data-party-replace-slot]').forEach((el) => {
      el.onclick = () => {
        const mon = (save.party || [])[this.selectedPartyIdx];
        if (!mon || !this.pendingRelearnSkillId) return;
        const slot = Number(el.dataset.partyReplaceSlot);
        const res = this.progression.replaceMonsterMove(mon, slot, this.pendingRelearnSkillId);
        this.pendingRelearnSkillId = null;
        if (res.ok) {
          this.onSaveChanged(save);
          const oldNm = res.oldSkill ? (res.oldSkill.name_th || res.oldSkill.name) : 'ท่าเดิม';
          this.onToast(`✨ เปลี่ยน ${oldNm} → ${res.newSkill.name_th || res.newSkill.name} เรียบร้อย!`);
        }
        rerender();
      };
    });
    container.querySelectorAll('[data-party-lead]').forEach((el) => {
      el.onclick = () => {
        this.progression.swapPartyOrder(save, 0, Number(el.dataset.partyLead));
        this.selectedPartyIdx = 0;
        this.onSaveChanged(save);
        this.onToast('เปลี่ยนอสูรตัวนำทีมเรียบร้อย!');
        rerender();
      };
    });
    const rnParty = container.querySelector('[data-party-rename]');
    if (rnParty) rnParty.onclick = () => {
      const idx = Number(rnParty.dataset.partyRename);
      const mon = (save.party || [])[idx];
      if (!mon) return;
      const next = typeof prompt === 'function' ? prompt('ตั้งชื่อเล่นใหม่ (เว้นว่างเพื่อใช้ชื่อเดิม):', mon.nickname || '') : null;
      if (next !== null) { this.progression.setNickname(mon, next); this.onSaveChanged(save); rerender(); }
    };
    const petParty = container.querySelector('[data-party-pet]');
    if (petParty) petParty.onclick = () => {
      const idx = Number(petParty.dataset.partyPet);
      const mon = (save.party || [])[idx];
      if (!mon) return;
      if ((mon.trust || 0) >= 255) {
        this.onToast('💛 ความสนิทของอสูรตัวนี้เต็ม 255 แล้ว!');
        return;
      }
      const now = Date.now();
      if (!this._petCooldowns) this._petCooldowns = {};
      const last = this._petCooldowns[mon.uid] || 0;
      const waitSec = Math.ceil((20000 - (now - last)) / 1000);
      if (now - last < 20000) {
        this.onToast(`💛 ลูบหัวไปแล้ว รออีก ${waitSec} วินาทีนะ!`);
        return;
      }
      this._petCooldowns[mon.uid] = now;
      mon.trust = Math.min(255, (mon.trust || 0) + 8);
      this.onSaveChanged(save);
      const st = this.registry.getStageInfo(mon.species_id, mon.stage);
      const nm = mon.nickname || (st ? st.name : mon.species_id);
      this.onToast(`💛 ${nm} ดูมีความสุขมาก! (Trust ${mon.trust}/255)`);
      rerender();
    };
    const eqSel = container.querySelector('[data-party-equip]');
    if (eqSel) eqSel.onchange = () => {
      const idx = Number(eqSel.dataset.partyEquip);
      const mon = (save.party || [])[idx];
      if (!mon) return;
      const itemId = eqSel.value || null;
      if (this.progression.equipHeldItem(save, mon, itemId)) {
        this.onSaveChanged(save);
        this.onToast(itemId ? '🔮 สวมใส่อุปกรณ์เรียบร้อย!' : 'ถอดอุปกรณ์เก็บเข้ากระเป๋าแล้ว');
      }
      rerender();
    };
    const evoBtn = container.querySelector('[data-party-evolve]');
    if (evoBtn) evoBtn.onclick = () => {
      const idx = Number(evoBtn.dataset.partyEvolve);
      const mon = (save.party || [])[idx];
      if (!mon) return;
      const rule = this.progression.checkEvolutionReady(mon, { trigger: 'level_up', timeOfDay: this.getTimeOfDay(save), storyFlags: (save.quests && save.quests.story_flags) || {} });
      if (rule) {
        if (this.onRequestEvolve) {
          this.onRequestEvolve(mon, rule, null);
        } else {
          const res = this.progression.evolveMonster(mon, rule);
          if (res) {
            this.onSaveChanged(save);
            this.onToast(`✨ วิวัฒนาการสำเร็จ! กลายเป็น ${res.to_name || `Stage ${mon.stage}`}!`);
          }
          rerender();
        }
      }
    };

    // Pact Grimoire (PC Box) filter, sort & management events
    const boxSearchIn = container.querySelector('[data-box-search]');
    if (boxSearchIn) boxSearchIn.oninput = (e) => { this.boxSearch = e.target.value; this.boxPage = 0; rerender(); };
    const boxRaritySel = container.querySelector('[data-box-rarity]');
    if (boxRaritySel) boxRaritySel.onchange = (e) => { this.boxRarity = e.target.value; this.boxPage = 0; rerender(); };
    const boxTribeSel = container.querySelector('[data-box-tribe]');
    if (boxTribeSel) boxTribeSel.onchange = (e) => { this.boxTribe = e.target.value; this.boxPage = 0; rerender(); };
    const boxElemSel = container.querySelector('[data-box-element]');
    if (boxElemSel) boxElemSel.onchange = (e) => { this.boxElement = e.target.value; this.boxPage = 0; rerender(); };
    const boxSortSel = container.querySelector('[data-box-sort]');
    if (boxSortSel) boxSortSel.onchange = (e) => { this.boxSort = e.target.value; this.boxPage = 0; rerender(); };
    const boxResetBtn = container.querySelector('[data-box-reset]');
    if (boxResetBtn) boxResetBtn.onclick = () => {
      this.boxSearch = ''; this.boxRarity = 'all'; this.boxTribe = 'all'; this.boxElement = 'all'; this.boxSort = 'recent'; this.boxTag = 'all'; this.boxPage = 0;
      rerender();
    };
    container.querySelectorAll('[data-box-tag]').forEach((el) => {
      el.onclick = () => { this.boxTag = el.dataset.boxTag; this.boxPage = 0; this.selectedBoxIdx = null; rerender(); };
    });
    const batchTogBtn = container.querySelector('[data-box-batch-toggle]');
    if (batchTogBtn) batchTogBtn.onclick = () => {
      this.boxBatchMode = !this.boxBatchMode;
      if (!this.boxBatchMode) this.boxBatchUids.clear();
      rerender();
    };
    const batchClearBtn = container.querySelector('[data-box-batch-clear]');
    if (batchClearBtn) batchClearBtn.onclick = () => { this.boxBatchUids.clear(); rerender(); };
    const batchPageBtn = container.querySelector('[data-box-batch-page]');
    if (batchPageBtn) batchPageBtn.onclick = () => {
      container.querySelectorAll('[data-box-select]').forEach((el) => {
        const idx = Number(el.dataset.boxSelect);
        const m = save.storage_box[idx];
        if (m && this._isBatchSacrificeSafe(m)) this.boxBatchUids.add(m.uid);
      });
      rerender();
    };
    const batchCommitBtn = container.querySelector('[data-box-batch-commit]');
    if (batchCommitBtn) batchCommitBtn.onclick = () => {
      const uids = Array.from(this.boxBatchUids).filter((uid) => {
        const m = (save.storage_box || []).find((x) => x.uid === uid);
        return m && this._isBatchSacrificeSafe(m);
      });
      if (uids.length === 0) return;
      if (typeof confirm === 'function' && !confirm(`ยืนยันบูชายัญอสูรทั้งหมด ${uids.length} ตัว เพื่อแปลงเป็น Soul Essence หรือไม่? (ไม่สามารถย้อนกลับได้)`)) return;
      let count = 0;
      let totalSoul = 0;
      for (const uid of uids) {
        const m = (save.storage_box || []).find((x) => x.uid === uid);
        if (!m || !this._isBatchSacrificeSafe(m)) continue;
        const res = sacrificeBoxMonster(save, uid, this.registry);
        if (res.ok) { count++; totalSoul += res.gain; }
      }
      this.boxBatchUids.clear();
      this.selectedBoxIdx = null;
      if (count > 0) {
        this.onSaveChanged(save);
        this.onToast(`🕯️ บูชายัญสำเร็จ ${count} ตัว! ได้รับรวม +${totalSoul.toLocaleString()} Soul Essence!`);
      }
      rerender();
    };
    container.querySelectorAll('[data-box-page]').forEach((el) => {
      el.onclick = () => { this.boxPage = Number(el.dataset.boxPage); rerender(); };
    });
    container.querySelectorAll('[data-box-select]').forEach((el) => {
      el.onclick = () => {
        const idx = Number(el.dataset.boxSelect);
        if (this.boxBatchMode) {
          const m = save.storage_box[idx];
          if (!m) return;
          if (!this._isBatchSacrificeSafe(m)) {
            this.onToast('🛡️ ตัวนี้ได้รับการป้องกันอัตโนมัติ (ล็อก 🔒 / ติดแท็กทุกหมวด / Shiny / ★1+ / Rare Ability / Legendary)');
            return;
          }
          if (this.boxBatchUids.has(m.uid)) this.boxBatchUids.delete(m.uid);
          else this.boxBatchUids.add(m.uid);
          rerender();
          return;
        }
        this.selectedBoxIdx = idx;
        rerender();
      };
    });
    const lockBtn = container.querySelector('[data-box-lock]');
    if (lockBtn) lockBtn.onclick = () => {
      const m = save.storage_box[Number(lockBtn.dataset.boxLock)];
      if (!m) return;
      m.is_locked = !m.is_locked;
      if (m.is_locked) this.boxBatchUids.delete(m.uid);
      this.onSaveChanged(save);
      this.onToast(m.is_locked ? '🔒 ล็อกอสูรตัวนี้แล้ว (กันเผลอย่อย/ปล่อย/แลก)' : '🔓 ปลดล็อกอสูรแล้ว');
      rerender();
    };
    const tagSel = container.querySelector('[data-box-set-tag]');
    if (tagSel) tagSel.onchange = (e) => {
      const m = save.storage_box[Number(tagSel.dataset.boxSetTag)];
      if (!m) return;
      m.box_tag = e.target.value || null;
      if (m.box_tag) this.boxBatchUids.delete(m.uid);
      this.onSaveChanged(save);
      rerender();
    };
    container.querySelectorAll('[data-box-deposit]').forEach((el) => {
      el.onclick = () => {
        const res = this.progression.depositToBox(save, Number(el.dataset.boxDeposit));
        this.onToast(res.ok ? 'เก็บอสูรลงสมุดพันธสัญญาแล้ว!' : 'ต้องเหลืออสูรที่ยังมีแรงสู้อย่างน้อย 1 ตัวในทีม');
        if (res.ok) this.onSaveChanged(save);
        rerender();
      };
    });
    const wBtn = container.querySelector('[data-box-withdraw]');
    if (wBtn) wBtn.onclick = () => {
      const res = this.progression.withdrawFromBox(save, Number(wBtn.dataset.boxWithdraw));
      this.onToast(res.ok ? 'ถอนอสูรเข้าสู่ทีมเรียบร้อย!' : 'ทีมเต็ม 6 ตัวแล้ว (ลองใช้ปุ่มสลับตัว)');
      if (res.ok) { this.selectedBoxIdx = null; this.onSaveChanged(save); }
      rerender();
    };
    const swBtn = container.querySelector('[data-box-swap]');
    if (swBtn) swBtn.onclick = () => {
      const res = this.progression.swapPartyAndBox(save, 0, Number(swBtn.dataset.boxSwap));
      this.onToast(res.ok ? 'สลับอสูรเข้าทีมเรียบร้อย!' : 'ไม่สามารถสลับได้');
      if (res.ok) this.onSaveChanged(save);
      rerender();
    };
    const rnBtn = container.querySelector('[data-box-rename]');
    if (rnBtn) rnBtn.onclick = () => {
      const idx = Number(rnBtn.dataset.boxRename);
      const mon = save.storage_box[idx];
      const next = typeof prompt === 'function' ? prompt('ตั้งชื่อเล่นใหม่ (เว้นว่างเพื่อใช้ชื่อเดิม):', mon.nickname || '') : null;
      if (next !== null) { this.progression.setNickname(mon, next); this.onSaveChanged(save); rerender(); }
    };
    const brABtn = container.querySelector('[data-box-breed-a]');
    if (brABtn) brABtn.onclick = () => {
      const mon = save.storage_box[Number(brABtn.dataset.boxBreedA)];
      if (!mon) return;
      this.breedParentAUid = mon.uid;
      if (this.breedParentBUid === mon.uid) this.breedParentBUid = null;
      rerender();
    };
    const brBBtn = container.querySelector('[data-box-breed-b]');
    if (brBBtn) brBBtn.onclick = () => {
      const mon = save.storage_box[Number(brBBtn.dataset.boxBreedB)];
      if (!mon) return;
      this.breedParentBUid = mon.uid;
      if (this.breedParentAUid === mon.uid) this.breedParentAUid = null;
      rerender();
    };
    const brClearBtn = container.querySelector('[data-box-breed-clear]');
    if (brClearBtn) brClearBtn.onclick = () => { this.breedParentAUid = null; this.breedParentBUid = null; rerender(); };
    const brGoBtn = container.querySelector('[data-box-breed-go]');
    if (brGoBtn) brGoBtn.onclick = () => {
      const pA = save.storage_box.find((m) => m.uid === this.breedParentAUid);
      const pB = save.storage_box.find((m) => m.uid === this.breedParentBUid);
      const res = breedMonstersIntoEgg(save, pA, pB, this.registry);
      this.onToast(res.ok ? `🐣 ผสมพันธุ์สำเร็จ! ได้รับ ${res.egg.name} เข้าตู้อบไข่แล้ว (เดิน 70 ก้าวเพื่อฟัก!)` : res.error);
      if (res.ok) { this.breedParentAUid = null; this.breedParentBUid = null; this.onSaveChanged(save); }
      rerender();
    };
    const boxTraitBtn = container.querySelector('[data-box-forge-trait]');
    if (boxTraitBtn) boxTraitBtn.onclick = () => {
      const idx = Number(boxTraitBtn.dataset.boxForgeTrait);
      const mon = save.storage_box[idx];
      if (!mon) return;
      const cost = getRareTraitForgeCost(mon, this.registry);
      if (typeof confirm !== 'function' || confirm(`ยืนยันใช้ ${cost.soul.toLocaleString()} Soul + ${cost.gold.toLocaleString()} G เพื่อ${cost.hasExisting ? 'รีโรล' : 'หลอมปลุก'} 🌟 Rare Ability ใหม่หรือไม่?`)) {
        const res = forgeRareTrait(save, mon, this.registry);
        this.onToast(res.ok ? `🌟 หลอมสำเร็จ! ได้รับ Rare Ability「${res.trait.icon} ${res.trait.name_th}」` : res.message);
        if (res.ok) this.onSaveChanged(save);
        rerender();
      }
    };
    const partyTraitBtn = container.querySelector('[data-party-forge-trait]');
    if (partyTraitBtn) partyTraitBtn.onclick = () => {
      const idx = Number(partyTraitBtn.dataset.partyForgeTrait);
      const mon = (save.party || [])[idx];
      if (!mon) return;
      const cost = getRareTraitForgeCost(mon, this.registry);
      if (typeof confirm !== 'function' || confirm(`ยืนยันใช้ ${cost.soul.toLocaleString()} Soul + ${cost.gold.toLocaleString()} G เพื่อ${cost.hasExisting ? 'รีโรล' : 'หลอมปลุก'} 🌟 Rare Ability ใหม่หรือไม่?`)) {
        const res = forgeRareTrait(save, mon, this.registry);
        this.onToast(res.ok ? `🌟 หลอมสำเร็จ! ได้รับ Rare Ability「${res.trait.icon} ${res.trait.name_th}」` : res.message);
        if (res.ok) this.onSaveChanged(save);
        rerender();
      }
    };
    const boxStarBtn = container.querySelector('[data-box-awaken-star]');
    if (boxStarBtn) boxStarBtn.onclick = () => {
      const idx = Number(boxStarBtn.dataset.boxAwakenStar);
      const mon = save.storage_box[idx];
      if (!mon) return;
      const res = awakenMonsterStar(save, mon, this.registry, this.progression);
      this.onToast(res.ok ? `⭐ ปลุกพลังสำเร็จ! ระดับ ★${res.stars} (+${res.totalBonusPct}% ทุกสเตตัส · ออร่า「${res.auraName}」)` : res.message);
      if (res.ok) this.onSaveChanged(save);
      rerender();
    };
    const sacBtn = container.querySelector('[data-box-sacrifice]');
    if (sacBtn) sacBtn.onclick = () => {
      const idx = Number(sacBtn.dataset.boxSacrifice);
      const mon = save.storage_box[idx];
      if (!mon) return;
      const gain = getSacrificeSoulYield(mon, this.registry);
      if (typeof confirm !== 'function' || confirm(`ยืนยันบูชายัญอสูรตนนี้เพื่อสกัดเป็น +${gain} Soul Essence หรือไม่? (อสูรจะหายไปถาวร)`)) {
        const res = sacrificeBoxMonster(save, mon.uid, this.registry);
        this.onToast(res.ok ? `🕯️ บูชายัญ ${res.name} สำเร็จ! ได้รับ +${res.gain} Soul (รวม ${res.totalSoul} Soul)` : res.message);
        if (res.ok) { this.selectedBoxIdx = null; this.onSaveChanged(save); }
        rerender();
      }
    };
    const starBtn = container.querySelector('[data-party-awaken-star]');
    if (starBtn) starBtn.onclick = () => {
      const idx = Number(starBtn.dataset.partyAwakenStar);
      const mon = (save.party || [])[idx];
      if (!mon) return;
      const res = awakenMonsterStar(save, mon, this.registry, this.progression);
      this.onToast(res.ok ? `⭐ ปลุกพลังสำเร็จ! ระดับ ★${res.stars} (+${res.totalBonusPct}% ทุกสเตตัส · ออร่า「${res.auraName}」)` : res.message);
      if (res.ok) this.onSaveChanged(save);
      rerender();
    };
    const relBtn = container.querySelector('[data-box-release]');
    if (relBtn) relBtn.onclick = () => {
      const idx = Number(relBtn.dataset.boxRelease);
      const mon = save.storage_box[idx];
      if (!mon || mon.is_locked) {
        this.onToast('🔒 อสูรตัวนี้ถูกล็อกไว้ กรุณาปลดล็อกก่อนปล่อย');
        return;
      }
      if (typeof confirm !== 'function' || confirm('ยืนยันปล่อยอสูรตนนี้กลับสู่ธรรมชาติหรือไม่?')) {
        this.progression.releaseFromBox(save, idx);
        this.selectedBoxIdx = null;
        this.onSaveChanged(save);
        this.onToast('ปล่อยอสูรกลับสู่ธรรมชาติแล้ว');
        rerender();
      }
    };

    // Bag, Quests, Map, Save, Options events
    container.querySelectorAll('[data-quest-filter]').forEach((el) => {
      el.onclick = () => { this.questFilter = el.dataset.questFilter; this.selectedQuestId = null; rerender(); };
    });
    container.querySelectorAll('[data-quest-select]').forEach((el) => {
      el.onclick = () => { this.selectedQuestId = el.dataset.questSelect; rerender(); };
    });
    const qTrack = container.querySelector('[data-quest-track]');
    if (qTrack) qTrack.onclick = () => { this.onTrackQuest(qTrack.dataset.questTrack, false); };
    container.querySelectorAll('[data-crest-track]').forEach((button) => {
      button.onclick = () => this.onTrackQuest(button.dataset.crestTrack, false);
    });
    const qMap = container.querySelector('[data-quest-map]');
    if (qMap) qMap.onclick = () => { this.onTrackQuest(qMap.dataset.questMap, true); };
    const qUntrack = container.querySelector('[data-quest-untrack]');
    if (qUntrack) qUntrack.onclick = () => { this.onTrackQuest(null, false); rerender(); };
    container.querySelectorAll('[data-bag-cat]').forEach((el) => {
      el.onclick = () => { this.bagCategory = el.dataset.bagCat; rerender(); };
    });
    container.querySelectorAll('[data-bag-target]').forEach((el) => {
      el.onclick = () => { this.selectedPartyIdx = Number(el.dataset.bagTarget); rerender(); };
    });
    container.querySelectorAll('[data-bag-use]').forEach((el) => {
      el.onclick = () => {
        const mon = (save.party || [])[this.selectedPartyIdx];
        if (!mon) return;
        const res = this.progression.useMedicineOnMonster(save, el.dataset.bagUse, mon, null);
        this.onToast(res.ok ? `💚 ${res.message}` : `⚠️ ${res.message}`);
        if (res.ok) this.onSaveChanged(save);
        rerender();
      };
    });
    container.querySelectorAll('[data-bag-field]').forEach((el) => {
      el.onclick = () => {
        const res = this.progression.useFieldItem(save, el.dataset.bagField);
        this.onToast(res.ok ? res.message : `⚠️ ${res.message}`);
        if (res.ok) this.onSaveChanged(save);
        rerender();
      };
    });
    container.querySelectorAll('[data-bag-evo]').forEach((el) => {
      el.onclick = () => {
        const mon = (save.party || [])[this.selectedPartyIdx];
        if (!mon) return;
        const itemId = el.dataset.bagEvo;
        const rule = this.progression.checkEvolutionReady(mon, {
          trigger: 'item',
          itemId,
          timeOfDay: this.getTimeOfDay(save),
          storyFlags: (save.quests && save.quests.story_flags) || {},
        });
        if (!rule) {
          this.onToast('⚠️ อสูรตัวนี้ไม่สามารถใช้ไอเทมวิวัฒนาการชิ้นนี้ได้ (ตรวจเงื่อนไขในหน้าทีมอสูร)');
          return;
        }
        if (this.onRequestEvolve) this.onRequestEvolve(mon, rule, itemId);
      };
    });
    container.querySelectorAll('[data-fast-travel]').forEach((el) => {
      el.onclick = () => { this.onFastTravel(el.dataset.fastTravel); };
    });
    container.querySelectorAll('[data-save-slot]').forEach((el) => {
      el.onclick = () => {
        const slot = Number(el.dataset.saveSlot);
        this.story.saveToSlot(save, slot);
        this.onToast(`💾 บันทึกเกมลงช่องที่ ${slot} เรียบร้อยแล้ว!`);
        if (isCloudAutoSyncEnabled() && getCloudSession()) {
          uploadCloudSave(save, this.story, this.registry)
            .then((meta) => { this._cloudMetaCache = meta; this.onToast('☁️ ซิงก์เซฟขึ้นคลาวด์อัตโนมัติแล้ว!'); })
            .catch(() => {});
        }
        rerender();
      };
    });

    // Firebase Cloud Save handlers
    const saveCfgBtn = container.querySelector('[data-cloud-savecfg]');
    if (saveCfgBtn) {
      saveCfgBtn.onclick = () => {
        const ak = container.querySelector('[data-cloud-apikey]')?.value || '';
        const pid = container.querySelector('[data-cloud-projectid]')?.value || '';
        if (!ak.trim() || !pid.trim()) {
          this._cloudStatusErr = true;
          this._cloudStatusMsg = 'กรุณากรอกทั้ง apiKey และ projectId ให้ครบ';
          rerender();
          return;
        }
        setFirebaseConfig(ak, pid);
        this._cloudStatusErr = false;
        this._cloudStatusMsg = 'เชื่อมต่อ Firebase เรียบร้อย! สมัครหรือเข้าสู่ระบบได้เลย';
        rerender();
      };
    }
    const doCloudAuth = async (mode) => {
      const id = container.querySelector('[data-cloud-id]')?.value || '';
      const pw = container.querySelector('[data-cloud-pw]')?.value || '';
      this._cloudStatusErr = false;
      this._cloudStatusMsg = mode === 'signup' ? '⏳ กำลังสมัครไอดี...' : '⏳ กำลังเข้าสู่ระบบ...';
      rerender();
      try {
        const session = await cloudAuth(mode, id, pw);
        this._cloudMetaCache = await fetchCloudSaveMetaAndData().catch(() => null);
        this._cloudStatusErr = false;
        this._cloudStatusMsg = `เข้าสู่ระบบ ${session.displayId} สำเร็จ!`;
        this.onToast(`☁️ เข้าสู่ระบบ ${session.displayId} สำเร็จ!`);
      } catch (err) {
        this._cloudStatusErr = true;
        this._cloudStatusMsg = err?.message || 'เข้าสู่ระบบไม่สำเร็จ';
      }
      rerender();
    };
    const loginBtn = container.querySelector('[data-cloud-login]');
    if (loginBtn) loginBtn.onclick = () => doCloudAuth('signin');
    const signupBtn = container.querySelector('[data-cloud-signup]');
    if (signupBtn) signupBtn.onclick = () => doCloudAuth('signup');
    const logoutBtn = container.querySelector('[data-cloud-logout]');
    if (logoutBtn) logoutBtn.onclick = () => {
      cloudSignOut();
      this._cloudMetaCache = null;
      this._cloudStatusErr = false;
      this._cloudStatusMsg = 'ออกจากระบบ Cloud Save แล้ว';
      rerender();
    };
    const autoSyncChk = container.querySelector('[data-cloud-autosync]');
    if (autoSyncChk) autoSyncChk.onchange = () => {
      setCloudAutoSyncEnabled(autoSyncChk.checked);
      this.onToast(autoSyncChk.checked ? '☁️ เปิดซิงก์อัตโนมัติทุกครั้งที่เซฟแล้ว' : 'ปิดซิงก์อัตโนมัติแล้ว');
    };
    const cloudUpBtn = container.querySelector('[data-cloud-upload]');
    if (cloudUpBtn) cloudUpBtn.onclick = async () => {
      this._cloudStatusErr = false;
      this._cloudStatusMsg = '⏳ กำลังอัปโหลดเซฟขึ้นคลาวด์...';
      rerender();
      try {
        const meta = await uploadCloudSave(save, this.story, this.registry);
        this._cloudMetaCache = meta;
        this._cloudStatusErr = false;
        this._cloudStatusMsg = '☁️ อัปโหลดเซฟขึ้นคลาวด์เรียบร้อยแล้ว!';
        this.onToast('☁️ อัปโหลดเซฟขึ้นคลาวด์สำเร็จ!');
      } catch (err) {
        this._cloudStatusErr = true;
        this._cloudStatusMsg = err?.message || 'อัปโหลดเซฟไม่สำเร็จ';
      }
      rerender();
    };
    const cloudDownBtn = container.querySelector('[data-cloud-download]');
    if (cloudDownBtn) cloudDownBtn.onclick = async () => {
      this._cloudStatusErr = false;
      this._cloudStatusMsg = '⏳ กำลังดึงข้อมูลเซฟจากคลาวด์...';
      rerender();
      try {
        const remote = await fetchCloudSaveMetaAndData();
        if (!remote || !remote.saveJson) {
          this._cloudStatusErr = true;
          this._cloudStatusMsg = 'ยังไม่มีเซฟบนคลาวด์สำหรับไอดีนี้ (กรุณากดอัปโหลดก่อน)';
          rerender();
          return;
        }
        this._cloudMetaCache = remote;
        const when = remote.updatedAt ? new Date(remote.updatedAt).toLocaleString('th-TH') : '-';
        const ok = typeof confirm !== 'function' || confirm(
          `พบเซฟบนคลาวด์:\nตัวละคร: ${remote.playerName}\nพื้นที่: ${remote.zoneName}\nเวลาเล่น: ${formatPlaytime(remote.playtimeSeconds)} · เงิน: ${Number(remote.gold).toLocaleString()} G\nอัปเดตล่าสุด: ${when}\n\nต้องการโหลดเซฟนี้มาเล่นทับเซฟปัจจุบัน (และบันทึกลงช่องที่ 1) ใช่ไหม?`
        );
        if (!ok) {
          this._cloudStatusMsg = '';
          rerender();
          return;
        }
        const loaded = this.story.importSaveJson(remote.saveJson);
        this.story.saveToSlot(loaded, 1);
        this.onLoadSave(loaded);
        this._cloudStatusErr = false;
        this._cloudStatusMsg = '📥 โหลดเซฟจากคลาวด์เรียบร้อยแล้ว!';
        this.onToast('📥 โหลดเซฟจากคลาวด์สำเร็จ!');
      } catch (err) {
        this._cloudStatusErr = true;
        this._cloudStatusMsg = err?.message || 'โหลดเซฟจากคลาวด์ไม่สำเร็จ';
      }
      rerender();
    };
    container.querySelectorAll('[data-load-slot]').forEach((el) => {
      el.onclick = () => {
        const loaded = this.story.loadFromSlot(Number(el.dataset.loadSlot));
        if (loaded) { this.onLoadSave(loaded); this.onToast('📂 โหลดเกมเรียบร้อยแล้ว!'); rerender(); }
      };
    });
    container.querySelectorAll('[data-del-slot]').forEach((el) => {
      el.onclick = () => {
        if (typeof confirm !== 'function' || confirm('ต้องการลบข้อมูลเซฟช่องนี้ใช่ไหม?')) {
          this.story.deleteSaveSlot(Number(el.dataset.delSlot));
          rerender();
        }
      };
    });
    const expBtn = container.querySelector('[data-export-save]');
    if (expBtn) expBtn.onclick = () => {
      const jsonText = this.story.exportSaveJson(save);
      const filename = `soulbound_save_${Date.now()}.json`;
      if (window.SoulboundAndroid && typeof window.SoulboundAndroid.exportSaveJson === 'function') {
        window.SoulboundAndroid.exportSaveJson(filename, jsonText);
        this.onToast('📂 เลือกโฟลเดอร์สำหรับบันทึกไฟล์เซฟ (.json)');
        return;
      }
      const blob = new Blob([jsonText], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      this.onToast('⬇️ ดาวน์โหลดไฟล์เซฟ (.json) เรียบร้อยแล้ว!');
    };
    const impBtn = container.querySelector('[data-import-btn]');
    const impIn = container.querySelector('[data-import-save]');
    if (impBtn && impIn) {
      const applyImportedText = (rawText) => {
        try {
          const loaded = this.story.importSaveJson(rawText);
          this.story.saveToSlot(loaded, 1);
          this.onLoadSave(loaded);
          this.onToast('⬆️ นำเข้าไฟล์เซฟสำเร็จ และบันทึกลงช่องที่ 1 แล้ว!');
          rerender();
        } catch (err) {
          this.onToast('ไฟล์เซฟไม่ถูกต้อง: ' + err.message);
        }
      };
      impBtn.onclick = () => {
        if (window.SoulboundAndroid && typeof window.SoulboundAndroid.importSaveJson === 'function') {
          window._pendingAndroidImportHandler = applyImportedText;
          window.SoulboundAndroid.importSaveJson();
        } else {
          impIn.click();
        }
      };
      impIn.onchange = (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => applyImportedText(r.result);
        r.readAsText(f);
      };
    }
    const spdSel = container.querySelector('[data-opt="battle_speed"]');
    if (spdSel) spdSel.onchange = (e) => { save.settings.battle_speed = e.target.value; this.onSettingsChanged(save.settings); };
    const spdMultSel = container.querySelector('[data-opt="battle_speed_mult"]');
    if (spdMultSel) spdMultSel.onchange = (e) => { save.settings.battle_speed_mult = Number(e.target.value) || 1; this.onSettingsChanged(save.settings); };
    container.querySelectorAll('[data-opt-range]').forEach((el) => {
      const k = el.dataset.optRange;
      el.oninput = (e) => {
        const pct = Number(e.target.value || 0);
        save.settings[k] = Math.max(0, Math.min(1, pct / 100));
        const lbl = container.querySelector(`[data-opt-val="${k}"]`);
        if (lbl) lbl.textContent = `${pct}%`;
        this.onSettingsChanged(save.settings, true);
      };
      el.onchange = () => {
        this.onSettingsChanged(save.settings, false);
      };
    });
    const tcBtn = container.querySelector('[data-open-typechart]');
    if (tcBtn) tcBtn.onclick = () => { if (window.openSoulboundTypeChart) window.openSoulboundTypeChart(); };
    const gdBtn = container.querySelector('[data-open-guide]');
    if (gdBtn) gdBtn.onclick = () => { if (window.openSoulboundQuickGuide) window.openSoulboundQuickGuide(); };
    container.querySelectorAll('[data-opt-toggle]').forEach((el) => {
      el.onclick = () => {
        const k = el.dataset.optToggle;
        if (k === 'power_saver') {
          const cur = save.settings.power_saver !== undefined ? Boolean(save.settings.power_saver) : document.documentElement.classList.contains('mobile-ui');
          save.settings.power_saver = !cur;
        } else if (k === 'fog_of_war') {
          save.settings.fog_of_war = !Boolean(save.settings.fog_of_war);
        } else {
          save.settings[k] = !(save.settings[k] !== false);
        }
        this.onSettingsChanged(save.settings);
        rerender();
      };
    });
  }
}
