/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — 30-Zone 16-Bit Overworld Renderer
 *
 * Uses all 88 real imported Overworld PNGs (buildings, props, tiles, chests, 4-dir Hero, 25 human NPCs)
 * and live-chroma-keyed Style A-Clean v2 Monster PNGs (1,237 sprites) for partner followers & static bosses.
 * Automatically falls back to crisp procedural pixel art if any image is missing.
 */

import { questBattleIds } from '../engine/storyEngine.js';
import { APOTHECARY_RESTORED, SOUL_FORGE_RESTORED, TRAINING_RESTORED } from '../engine/townProjects.js';
import { getActiveLunarEvent } from '../engine/lunarEvents.js';

const TS = 32;
const NON_SOLID_PROPS = new Set(['prop_wild_ferns', 'prop_reed_cluster', 'prop_pebble_patch', 'prop_glowing_mushroom']);
const TWO_BY_ONE_PROPS = new Set(['prop_bounty_board', 'prop_wooden_bench', 'prop_supply_cart', 'prop_fallen_log', 'prop_market_stall', 'prop_desert_ribs']);
const TWO_BY_TWO_PROPS = new Set(['prop_fountain', 'prop_pine_giant', 'prop_ancient_oak', 'prop_dead_willow', 'prop_broken_statue', 'prop_ritual_altar']);
const ONE_BY_TWO_PROPS = new Set(['prop_frost_pine', 'prop_obsidian_monolith', 'prop_runic_pillar']);

export function getPropFootprint(pid) {
  if (pid === 'prop_dock_boat') return [3, 2];
  if (TWO_BY_TWO_PROPS.has(pid)) return [2, 2];
  if (TWO_BY_ONE_PROPS.has(pid)) return [2, 1];
  if (ONE_BY_TWO_PROPS.has(pid)) return [1, 2];
  return [1, 1];
}

const PROP_VISUAL = {
  prop_pine_giant:        { w: 96, maxH: 118, shadow: true },
  prop_ancient_oak:       { w: 98, maxH: 112, shadow: true },
  prop_dead_willow:       { w: 94, maxH: 110, shadow: true },
  prop_frost_pine:        { w: 58, maxH: 96,  shadow: true },
  prop_fountain:          { w: 80, maxH: 88,  shadow: true },
  prop_ritual_altar:      { w: 86, maxH: 82,  shadow: true },
  prop_broken_statue:     { w: 78, maxH: 96,  shadow: true },
  prop_dock_boat:         { w: 120, maxH: 88, shadow: true },
  prop_bounty_board:      { w: 70, maxH: 70,  shadow: true },
  prop_market_stall:      { w: 78, maxH: 72,  shadow: true },
  prop_supply_cart:       { w: 76, maxH: 64,  shadow: true },
  prop_wooden_bench:      { w: 66, maxH: 46,  shadow: true },
  prop_fallen_log:        { w: 66, maxH: 42,  shadow: true },
  prop_desert_ribs:       { w: 74, maxH: 52,  shadow: true },
  prop_obsidian_monolith: { w: 46, maxH: 84,  shadow: true },
  prop_runic_pillar:      { w: 44, maxH: 82,  shadow: true },
  prop_stone_well:        { w: 48, maxH: 58,  shadow: true },
  prop_street_lantern:    { w: 36, maxH: 66,  shadow: true },
  prop_torch_brazier:     { w: 38, maxH: 54,  shadow: true },
  prop_campfire:          { w: 38, maxH: 38,  shadow: true },
  prop_banner_post:       { w: 34, maxH: 62,  shadow: true },
  prop_wooden_sign:       { w: 34, maxH: 44,  shadow: true },
  prop_crate_stack:       { w: 38, maxH: 42,  shadow: true },
  prop_flower_box:        { w: 36, maxH: 36,  shadow: true },
  prop_mossy_boulder:     { w: 40, maxH: 38,  shadow: true },
  prop_crystal_cluster:   { w: 40, maxH: 48,  shadow: true },
  prop_ice_crystal:       { w: 38, maxH: 48,  shadow: true },
  prop_cursed_iron_pin:   { w: 38, maxH: 58,  shadow: true },
  prop_thorn_briar:       { w: 36, maxH: 34,  shadow: true },
  prop_bramble_arch:           { w: 86, maxH: 94,  shadow: true },
  prop_clockwork_gear_monument:{ w: 88, maxH: 96,  shadow: true },
  prop_emerald_totem:          { w: 68, maxH: 96,  shadow: true },
  prop_red_mesa_fossil:        { w: 94, maxH: 68,  shadow: true },
  prop_crypt_sarcophagus:      { w: 88, maxH: 92,  shadow: true },
  prop_coral_crystal_arch:     { w: 88, maxH: 94,  shadow: true },
  prop_astral_telescope:       { w: 78, maxH: 98,  shadow: true },
  prop_primordial_monolith:    { w: 74, maxH: 104, shadow: true },
  prop_tree_stump:        { w: 36, maxH: 36,  shadow: true },
  prop_wild_ferns:        { w: 30, maxH: 28,  shadow: false },
  prop_reed_cluster:      { w: 32, maxH: 40,  shadow: false },
  prop_pebble_patch:      { w: 30, maxH: 24,  shadow: false },
  prop_glowing_mushroom:  { w: 28, maxH: 28,  shadow: false },
};

/**
 * Shared live-chroma-key cache for all 1,237 Monster Sprites (removes solid #0f172a edge bg once per sprite).
 */
const monsterCanvasCache = new Map();

export function tintShinyMonsterPixel(pixels, offset) {
  pixels[offset] = Math.min(255, Math.round(pixels[offset] * 1.14 + 18));
  pixels[offset + 1] = Math.min(255, Math.round(pixels[offset + 1] * 1.06 + 10));
  pixels[offset + 2] = Math.max(0, Math.round(pixels[offset + 2] * 0.84));
}

export function getTransparentMonsterCanvas(speciesId, stage = 1, isShiny = false) {
  const key = `${speciesId}_s${stage}_${isShiny ? 'shiny' : 'norm'}`;
  if (monsterCanvasCache.has(key)) return monsterCanvasCache.get(key);

  const entry = { ready: false, canvas: null };
  monsterCanvasCache.set(key, entry);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    // Work at higher resolution (256x256) so thin 1px dark outlines are never lost before flood-fill!
    const size = Math.min(256, Math.max(img.naturalWidth || 256, img.naturalHeight || 256));
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0, size, size);

    try {
      const idata = g.getImageData(0, 0, size, size);
      const d = idata.data;

      // Sample solid background from top-left & top-right corners; skip flood-fill if PNG is already transparent!
      const c1 = (1 * size + 1) * 4;
      const c2 = (1 * size + (size - 2)) * 4;
      const alreadyTransparent = d[c1 + 3] < 20 && d[c2 + 3] < 20;
      if (!alreadyTransparent) {
        const bgR = Math.round((d[c1] + d[c2]) / 2);
        const bgG = Math.round((d[c1 + 1] + d[c2 + 1]) / 2);
        const bgB = Math.round((d[c1 + 2] + d[c2 + 2]) / 2);

        // Tight, outline-safe tolerance: removes flat #0f172a bg WITHOUT eating dark outlines or dark-blue bodies!
        const tolSq = 18 * 18;
        const maxChanDiff = 15;
        const visited = new Uint8Array(size * size);
        const queue = new Int32Array(size * size);
        let head = 0, tail = 0;

        const push = (idx) => {
          if (!visited[idx]) { visited[idx] = 1; queue[tail++] = idx; }
        };
        for (let x = 0; x < size; x++) { push(x); push((size - 1) * size + x); }
        for (let y = 1; y < size - 1; y++) { push(y * size); push(y * size + (size - 1)); }

        const isBgPixel = (p) => {
          if (d[p + 3] === 0) return true;
          const dr = Math.abs(d[p] - bgR);
          const dg = Math.abs(d[p + 1] - bgG);
          const db = Math.abs(d[p + 2] - bgB);
          if (dr > maxChanDiff || dg > maxChanDiff || db > maxChanDiff) return false;
          // Outline guard: dark charcoal/black outlines have noticeably lower brightness than #0f172a
          if (d[p + 2] < bgB - 10 && d[p] < bgR - 4) return false;
          return (dr * dr + dg * dg + db * db) <= tolSq;
        };

        while (head < tail) {
          const idx = queue[head++];
          const p = idx * 4;
          if (isBgPixel(p)) {
            d[p + 3] = 0;
            const cx = idx % size;
            const cy = (idx - cx) / size;
            if (cx > 0) push(idx - 1);
            if (cx < size - 1) push(idx + 1);
            if (cy > 0) push(idx - size);
            if (cy < size - 1) push(idx + size);
          }
        }
      }

      // Compute tight content bounding box (with gentle 4px padding) so monsters center & scale nicely without clipping!
      let minX = size, minY = size, maxX = 0, maxY = 0;
      let hasOpaque = false;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const p = (y * size + x) * 4;
          if (d[p + 3] > 20) {
            hasOpaque = true;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
            if (isShiny) tintShinyMonsterPixel(d, p);
          }
        }
      }
      g.putImageData(idata, 0, 0);

      if (hasOpaque && maxX > minX && maxY > minY) {
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const box = Math.max(bw, bh) + 8;
        const out = document.createElement('canvas');
        out.width = box;
        out.height = box;
        const og = out.getContext('2d');
        og.imageSmoothingEnabled = false;
        const ox = Math.floor((box - bw) / 2);
        const oy = Math.floor((box - bh) / 2);
        og.drawImage(cv, minX, minY, bw, bh, ox, oy, bw, bh);
        entry.canvas = out;
        entry.ready = true;
        return;
      }
    } catch {
      // Fallback: keep raw image if tainted
    }

    entry.canvas = cv;
    entry.ready = true;
  };
  img.src = `assets/sprites/monsters/${speciesId}_s${stage}_front.png`;
  return entry;
}

export class OverworldRenderer {
  constructor(canvas, registry) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.registry = registry;
    this.images = new Map();
    this.partner = { rx: 25, ry: 20, tx: 25, ty: 20, flip: false };
    this._lastHeroTile = null;
    this._camX = null;
    this._camY = null;
    this._lastMapId = null;
    this._walkCycle = 0;
    this._walkBlend = 0;
    this._stepDust = [];
    this._lastStepCount = 0;
    this._procTiles = this._buildRichProceduralTiles();
  }

  /** Rich 16x16->32x32 pixel-art textures for specialized tiles (cliff walls, mud, water, rift, sky ledge) so ZERO flat areas remain! */
  _buildRichProceduralTiles() {
    const mk = (fn) => {
      const c = document.createElement('canvas'); c.width = 16; c.height = 16;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      fn(g);
      return c;
    };
    const px = (g, x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

    return {
      cliff: mk((g) => {
        px(g, 0, 0, 16, 16, '#1e293b');
        // Carved stratified dark-fantasy cliff rock face
        px(g, 0, 0, 16, 4, '#475569'); px(g, 1, 0, 14, 2, '#64748b');
        px(g, 0, 4, 16, 1, '#0f172a');
        px(g, 1, 5, 6, 5, '#334155'); px(g, 8, 5, 7, 5, '#2b3648');
        px(g, 1, 5, 6, 1, '#475569'); px(g, 8, 5, 7, 1, '#475569');
        px(g, 0, 10, 16, 1, '#0f172a');
        px(g, 2, 11, 8, 4, '#273142'); px(g, 11, 11, 5, 4, '#334155');
        px(g, 4, 3, 2, 2, '#2f6e4c'); px(g, 12, 10, 2, 1, '#2f6e4c'); // tiny cliff moss
      }),
      mud: mk((g) => {
        px(g, 0, 0, 16, 16, '#3f472e');
        px(g, 1, 2, 5, 3, '#333b24'); px(g, 9, 1, 5, 4, '#4c5737');
        px(g, 3, 9, 6, 4, '#2d3622'); px(g, 10, 10, 5, 4, '#4c5737');
        // Marsh mud puddle glint & tiny grass tufts
        px(g, 4, 10, 4, 2, '#2a4a5e'); px(g, 5, 10, 2, 1, '#4c829e');
        px(g, 11, 3, 1, 2, '#65a34e'); px(g, 13, 4, 1, 1, '#65a34e');
        px(g, 2, 6, 2, 1, '#57534e');
      }),
      skyOverlook: mk((g) => {
        px(g, 0, 0, 16, 16, '#335c81');
        px(g, 0, 0, 16, 10, '#467aa6');
        px(g, 1, 2, 6, 2, '#7db2d9'); px(g, 9, 6, 6, 2, '#7db2d9');
        px(g, 2, 11, 12, 3, '#64748b'); px(g, 3, 10, 10, 2, '#94a3b8'); // windswept stone ledge rim
        px(g, 0, 14, 16, 2, '#1e3a5f');
      }),
      riftFloor: mk((g) => {
        px(g, 0, 0, 16, 16, '#1f103d');
        px(g, 1, 1, 6, 6, '#2e1659'); px(g, 9, 1, 6, 6, '#27124d');
        px(g, 1, 9, 6, 6, '#27124d'); px(g, 9, 9, 6, 6, '#341a66');
        px(g, 7, 0, 2, 16, '#6b21a8'); px(g, 0, 7, 16, 2, '#6b21a8');
        px(g, 7, 7, 2, 2, '#e879f9'); px(g, 3, 3, 1, 1, '#c084fc'); px(g, 12, 12, 1, 1, '#38bdf8');
      }),
      ledge: mk((g) => {
        px(g, 0, 0, 16, 16, 'rgba(0,0,0,0)');
        px(g, 0, 7, 16, 2, '#4a3222');
        px(g, 0, 9, 16, 5, '#6b4423');
        px(g, 1, 9, 6, 2, '#8b5a2b'); px(g, 9, 9, 6, 2, '#8b5a2b');
        px(g, 0, 14, 16, 2, 'rgba(10,16,28,0.55)');
        // Subtle downward chevron hint
        px(g, 7, 11, 2, 2, '#fde047');
      }),
    };
  }

  _getImg(relPath) {
    if (this.images.has(relPath)) {
      const im = this.images.get(relPath);
      return (im && im.complete && im.naturalWidth > 0) ? im : null;
    }
    const im = new Image();
    im.src = relPath;
    this.images.set(relPath, im);
    return null;
  }

  _drawAnchored(img, cx, bottomY, targetW, maxH) {
    const ar = img.naturalHeight / img.naturalWidth;
    let w = targetW;
    let h = Math.round(w * ar);
    if (maxH && h > maxH) {
      h = maxH;
      w = Math.round(h / ar);
    }
    this.ctx.drawImage(img, Math.round(cx - w / 2), Math.round(bottomY - h), w, h);
  }

  snapPartnerToHero(hx, hy) {
    this.partner.rx = Math.max(1, hx - 1);
    this.partner.ry = hy;
    this.partner.tx = this.partner.rx;
    this.partner.ty = this.partner.ry;
    this._lastHeroTile = `${hx},${hy}`;
  }

  render(map, player, saveState, dt, t, questGuide = null, facingPrompt = null) {
    if (!map) return;
    const ctx = this.ctx;
    const W = map.width;
    const H = map.height;

    // Update smooth follower partner behind hero
    const curKey = `${player.x},${player.y}`;
    if (this._lastHeroTile && this._lastHeroTile !== curKey) {
      const [px, py] = this._lastHeroTile.split(',').map(Number);
      if (Math.abs(px - player.x) + Math.abs(py - player.y) <= 2) {
        this.partner.tx = px;
        this.partner.ty = py;
        if (player.x > px) this.partner.flip = true;
        else if (player.x < px) this.partner.flip = false;
      } else {
        this.snapPartnerToHero(player.x, player.y);
      }
    }
    this._lastHeroTile = curKey;
    this.partner.rx += (this.partner.tx - this.partner.rx) * Math.min(1, dt * 10);
    this.partner.ry += (this.partner.ty - this.partner.ry) * Math.min(1, dt * 10);

    const targetCamX = Math.max(0, Math.min(W * TS - this.canvas.width, player.renderX * TS - this.canvas.width / 2 + TS / 2));
    const targetCamY = Math.max(0, Math.min(H * TS - this.canvas.height, player.renderY * TS - this.canvas.height / 2 + TS / 2));
    if (this._lastMapId !== map.zone_id || this._camX === null) {
      this._camX = targetCamX;
      this._camY = targetCamY;
      this._lastMapId = map.zone_id;
      this._stepDust = [];
      this._lastStepCount = player.stepCount || 0;
    } else {
      const lerp = Math.min(1, dt * 15);
      this._camX += (targetCamX - this._camX) * lerp;
      this._camY += (targetCamY - this._camY) * lerp;
    }
    const camX = Math.round(this._camX);
    const camY = Math.round(this._camY);

    // Smooth continuous walking stride cycle & footstep dust particles!
    if (player.moving) {
      const speedMul = (player.moveDuration && player.moveDuration < 0.13) ? 1.45 : 1.0;
      this._walkCycle += dt * 11.5 * speedMul;
      this._walkBlend = Math.min(1, this._walkBlend + dt * 14);
    } else {
      this._walkBlend = Math.max(0, this._walkBlend - dt * 10);
    }
    if ((player.stepCount || 0) !== this._lastStepCount) {
      this._lastStepCount = player.stepCount || 0;
      const curRow = Array.isArray(map.ground[player.y]) ? map.ground[player.y] : (map.ground[player.y]?.value || []);
      const underfoot = curRow[player.x] ?? 0;
      const isWater = underfoot === 6 || underfoot === 23;
      const isGrass = underfoot === 4 || underfoot === 5;
      for (let i = 0; i < 2; i++) {
        this._stepDust.push({
          wx: player.x * TS + 16 + (Math.random() - 0.5) * 10,
          wy: player.y * TS + 27 + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 14,
          vy: -6 - Math.random() * 10,
          life: 0.34,
          maxLife: 0.34,
          col: isWater ? '#bae6fd' : (isGrass ? '#86efac' : '#e2d4b7'),
          size: isWater ? 3.5 : 2.6,
        });
      }
    }
    for (let i = this._stepDust.length - 1; i >= 0; i--) {
      const d = this._stepDust[i];
      d.life -= dt;
      d.wx += d.vx * dt;
      d.wy += d.vy * dt;
      if (d.life <= 0) this._stepDust.splice(i, 1);
    }

    // Pre-fetch ALL 15+8 real 16-bit pixel-art ground & terrain PNG tiles (ZERO flat procedural blocks!)
    const imgGrass   = this._getImg('assets/overworld/tiles/tile_grass_base.png');
    const imgCobble  = this._getImg('assets/overworld/tiles/tile_cobble_plaza.png');
    const imgDirt    = this._getImg('assets/overworld/tiles/tile_dirt_path.png');
    const imgPier    = this._getImg('assets/overworld/tiles/tile_wood_bridge_pier.png');
    const imgSnow    = this._getImg('assets/overworld/tiles/tile_snow_ground.png');
    const imgObsSand = this._getImg('assets/overworld/tiles/tile_obsidian_sand.png');
    const imgRuins   = this._getImg('assets/overworld/tiles/tile_ancient_ruins_floor.png');
    const imgDeepW   = this._getImg('assets/overworld/tiles/tile_deep_water.png');
    const imgShalW   = this._getImg('assets/overworld/tiles/tile_shallow_water.png');
    const imgCliff   = this._getImg('assets/overworld/tiles/tile_cliff_rock_wall.png');
    const imgMud     = this._getImg('assets/overworld/tiles/tile_swamp_mud.png');
    const imgSkyOv   = this._getImg('assets/overworld/tiles/tile_sky_overlook.png');
    const imgRiftFl  = this._getImg('assets/overworld/tiles/tile_rift_crystal_floor.png');
    const imgLedge   = this._getImg('assets/overworld/tiles/tile_ledge_down.png');
    const imgWarp    = this._getImg('assets/overworld/tiles/tile_warp_sigil.png');

    const imgPine    = this._getImg('assets/overworld/tiles/tile_pine_tree.png');
    const imgDeadTr  = this._getImg('assets/overworld/tiles/tile_dead_cursed_tree.png');
    const imgIcePil  = this._getImg('assets/overworld/tiles/tile_ice_pillar.png');
    const imgObsSp   = this._getImg('assets/overworld/tiles/tile_obsidian_spire.png');
    const imgTallGr  = this._getImg('assets/overworld/tiles/tile_tall_grass.png');
    const imgDarkBr  = this._getImg('assets/overworld/tiles/tile_dark_forest_brush.png');
    const imgFlower  = this._getImg('assets/overworld/tiles/tile_flower_patch.png');
    const imgFence   = this._getImg('assets/overworld/tiles/tile_iron_fence.png');

    const biomeCol = (this.registry.raw.mapTileset && this.registry.raw.mapTileset.biomes && this.registry.raw.mapTileset.biomes[map.biome])
      || { ground: '#3a6b47', road: '#8b7355', tree: '#1e4a34', grass: '#265338', water: '#1b4965' };

    const x0 = Math.max(0, Math.floor(camX / TS));
    const x1 = Math.min(W - 1, Math.ceil((camX + this.canvas.width) / TS));
    const y0 = Math.max(0, Math.floor(camY / TS));
    const y1 = Math.min(H - 1, Math.ceil((camY + this.canvas.height) / TS));

    const overlayObstacles = [];
    const openedSet = new Set((saveState && saveState.world && saveState.world.opened_chests) || []);

    // 1. Draw Ground Layer
    for (let y = y0; y <= y1; y++) {
      const row = Array.isArray(map.ground[y]) ? map.ground[y] : (map.ground[y]?.value || []);
      for (let x = x0; x <= x1; x++) {
        const tid = row[x] ?? 0;
        const sx = x * TS - camX;
        const sy = y * TS - camY;

        if (tid === 6 || tid === 23) {
          const deep = tid === 6;
          const wImg = deep ? imgDeepW : imgShalW;
          if (wImg) {
            ctx.drawImage(wImg, sx, sy, TS, TS);
            // Subtle animated shimmer ripple overlay on top of the real 16-bit pixel water!
            const wave = Math.floor(t * 3.5 + x * 0.7 + y * 0.5) % 4;
            ctx.fillStyle = deep ? 'rgba(186,230,253,0.22)' : 'rgba(255,255,255,0.28)';
            ctx.fillRect(sx + 4 + wave * 3, sy + 9, 10, 2);
            ctx.fillRect(sx + 13 - wave * 2, sy + 22, 8, 2);
          } else {
            ctx.fillStyle = deep ? '#143c5c' : '#1f5e85';
            ctx.fillRect(sx, sy, TS, TS);
            const wave = Math.floor(t * 4 + x * 0.7 + y * 0.5) % 4;
            ctx.fillStyle = deep ? 'rgba(125,211,252,0.45)' : 'rgba(224,242,254,0.60)';
            ctx.fillRect(sx + 3 + wave * 3, sy + 8, 12, 3);
            ctx.fillRect(sx + 12 - wave * 2, sy + 20, 10, 3);
          }
          continue;
        }

        // Base ground texture (100% real 16-bit PNG artwork across every biome & special tile!)
        if (tid === 2 && imgDirt) ctx.drawImage(imgDirt, sx, sy, TS, TS);
        else if ((tid === 3 || tid === 8 || tid === 9 || tid === 10) && imgCobble) ctx.drawImage(imgCobble, sx, sy, TS, TS);
        else if (tid === 7 && imgPier) ctx.drawImage(imgPier, sx, sy, TS, TS);
        else if (tid === 19 && imgSnow) ctx.drawImage(imgSnow, sx, sy, TS, TS);
        else if (tid === 20 && imgObsSand) ctx.drawImage(imgObsSand, sx, sy, TS, TS);
        else if ((tid === 17 || tid === 12) && imgRuins) ctx.drawImage(imgRuins, sx, sy, TS, TS);
        else if (tid === 21) {
          if (imgMud) ctx.drawImage(imgMud, sx, sy, TS, TS);
          else ctx.drawImage(this._procTiles.mud, sx, sy, TS, TS);
        } else if (tid === 22) {
          if (imgRiftFl) ctx.drawImage(imgRiftFl, sx, sy, TS, TS);
          else ctx.drawImage(this._procTiles.riftFloor, sx, sy, TS, TS);
          ctx.fillStyle = `rgba(232,121,249,${0.12 + Math.sin(t * 4 + x + y) * 0.10})`;
          ctx.fillRect(sx + 4, sy + 4, TS - 8, TS - 8);
        } else if (tid === 18) {
          if (imgSkyOv) ctx.drawImage(imgSkyOv, sx, sy, TS, TS);
          else ctx.drawImage(this._procTiles.skyOverlook, sx, sy, TS, TS);
          ctx.fillStyle = 'rgba(224,242,254,0.28)';
          ctx.fillRect(sx + ((Math.floor(t * 20) + y * 9) % 20), sy + 10, 10, 2);
        } else if (tid === 13) {
          if (imgCliff) ctx.drawImage(imgCliff, sx, sy, TS, TS);
          else ctx.drawImage(this._procTiles.cliff, sx, sy, TS, TS);
        } else if (tid === 15) {
          if (imgWarp) {
            ctx.drawImage(imgWarp, sx, sy, TS, TS);
            ctx.fillStyle = `rgba(253,224,71,${0.10 + Math.sin(t * 4.5) * 0.08})`;
            ctx.fillRect(sx + 3, sy + 3, TS - 6, TS - 6);
          } else {
            if (imgCobble) ctx.drawImage(imgCobble, sx, sy, TS, TS);
            ctx.fillStyle = `rgba(253,224,71,${0.26 + Math.sin(t * 5) * 0.16})`;
            ctx.fillRect(sx + 4, sy + 4, TS - 8, TS - 8);
          }
        } else if (tid === 11 && imgLedge) {
          ctx.drawImage(imgLedge, sx, sy, TS, TS);
        } else if (map.biome === 'frost_valley' && imgSnow) {
          ctx.drawImage(imgSnow, sx, sy, TS, TS);
        } else if (map.biome === 'obsidian_desert' && imgObsSand) {
          ctx.drawImage(imgObsSand, sx, sy, TS, TS);
        } else if ((map.biome === 'necropolis' || map.biome === 'abyssal_core' || map.biome === 'moon_tower') && imgRuins) {
          ctx.drawImage(imgRuins, sx, sy, TS, TS);
        } else if (imgGrass) {
          ctx.drawImage(imgGrass, sx, sy, TS, TS);
          if (map.biome === 'solar_plains') { ctx.fillStyle = 'rgba(250,204,21,0.14)'; ctx.fillRect(sx, sy, TS, TS); }
          else if (map.biome === 'iron_empire') { ctx.fillStyle = 'rgba(71,85,105,0.28)'; ctx.fillRect(sx, sy, TS, TS); }
          else if (map.biome === 'river_marsh') { ctx.fillStyle = 'rgba(20,83,45,0.18)'; ctx.fillRect(sx, sy, TS, TS); }
        } else {
          ctx.fillStyle = biomeCol.ground;
          ctx.fillRect(sx, sy, TS, TS);
        }

        // Tile Overlays (Grass, Dark Forest, Flowers, Fence, Ledge fallback, Obstacles)
        if (tid === 4) {
          if (imgTallGr) this._drawAnchored(imgTallGr, sx + 16, sy + 31, 34, 34);
          else { ctx.fillStyle = biomeCol.grass; ctx.fillRect(sx + 2, sy + 6, TS - 4, TS - 8); }
        } else if (tid === 5) {
          if (imgDarkBr) this._drawAnchored(imgDarkBr, sx + 16, sy + 31, 34, 34);
          else { ctx.fillStyle = '#3b1d5e'; ctx.fillRect(sx + 2, sy + 6, TS - 4, TS - 8); }
        } else if (tid === 14) {
          if (imgFlower) this._drawAnchored(imgFlower, sx + 16, sy + 30, 30, 30);
        } else if (tid === 27) {
          if (imgFence) this._drawAnchored(imgFence, sx + 16, sy + 30, 34, 34);
        } else if (tid === 11 && !imgLedge) {
          ctx.drawImage(this._procTiles.ledge, sx, sy, TS, TS);
        } else if (tid === 1 || tid === 24 || tid === 25 || tid === 26) {
          overlayObstacles.push({ tid, x, y, sx, sy });
        }
      }
    }

    this._renderTownLandmarks(map, saveState, camX, camY, t);

    // 2. Non-solid walkable micro-decals
    for (const p of (map.props || [])) {
      if (!NON_SOLID_PROPS.has(p.prop_id)) continue;
      if (p.x < x0 - 2 || p.x > x1 + 2 || p.y < y0 - 2 || p.y > y1 + 2) continue;
      this._drawProp(p, camX, camY, t);
    }

    // 3. Y-Sorted Obstacles, Buildings, Chests, Solid Props, NPCs, Partner & Hero
    const drawables = [];

    for (const ob of overlayObstacles) {
      drawables.push({
        y: ob.y + 0.6,
        fn: () => {
          const im = ob.tid === 1 ? imgPine : ob.tid === 24 ? imgDeadTr : ob.tid === 25 ? imgIcePil : imgObsSp;
          if (im) {
            ctx.fillStyle = 'rgba(5,9,18,0.34)';
            ctx.beginPath(); ctx.ellipse(ob.sx + 16, ob.sy + 28, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
            this._drawAnchored(im, ob.sx + 16, ob.sy + 31, 42, 48);
          } else {
            ctx.fillStyle = biomeCol.tree; ctx.fillRect(ob.sx + 3, ob.sy + 2, TS - 6, TS - 4);
          }
        },
      });
    }

    for (const b of (map.buildings || [])) {
      drawables.push({
        y: b.y + b.h - 0.1,
        fn: () => this._drawBuilding(b, camX, camY, t),
      });
    }

    for (const ch of (map.chests || [])) {
      if (ch.x < x0 - 2 || ch.x > x1 + 2 || ch.y < y0 - 2 || ch.y > y1 + 2) continue;
      drawables.push({
        y: ch.y + 0.55,
        fn: () => {
          const sx = ch.x * TS - camX, sy = ch.y * TS - camY;
          const isOpen = openedSet.has(ch.chest_id);
          const im = this._getImg(`assets/overworld/props/${isOpen ? 'chest_opened' : 'chest_closed'}.png`);
          ctx.fillStyle = 'rgba(5,9,18,0.42)';
          ctx.beginPath(); ctx.ellipse(sx + 16, sy + 28, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
          if (im) this._drawAnchored(im, sx + 16, sy + 30, 34, 34);
          else { ctx.fillStyle = isOpen ? '#64748b' : '#f59e0b'; ctx.fillRect(sx + 5, sy + 9, 22, 16); }
        },
      });
    }

    for (const p of (map.props || [])) {
      if (NON_SOLID_PROPS.has(p.prop_id)) continue;
      if (p.x < x0 - 3 || p.x > x1 + 3 || p.y < y0 - 3 || p.y > y1 + 3) continue;
      const [, fh] = getPropFootprint(p.prop_id);
      drawables.push({ y: p.y + (fh > 1 ? fh - 0.35 : 0.6), fn: () => this._drawProp(p, camX, camY, t) });
    }

    const defeatedSet = new Set((saveState && saveState.world && saveState.world.defeated_battles) || []);
    const activeQuestIds = new Set((saveState && saveState.quests && saveState.quests.active_quest_ids) || []);
    for (const n of (map.npcs || [])) {
      if (n.x < x0 - 2 || n.x > x1 + 2 || n.y < y0 - 2 || n.y > y1 + 2) continue;
      // Check if this NPC has an active quest in this zone so we show a bright pulsing ❗ badge!
      let hasActiveQuest = false;
      for (const qid of activeQuestIds) {
        const q = this.registry.questsById.get(qid);
        if (!q) continue;
        if ((n.rescue_quest_id === qid && !saveState.quests.story_flags[q.completion.rescue.safe_flag])
            || (n.battle_id && !defeatedSet.has(n.battle_id) && questBattleIds(q).includes(n.battle_id))
            || (!n.battle_id && !q.completion?.rescue && q.zone_id === map.zone_id && q.giver_npc_id === n.npc_id)) {
          hasActiveQuest = true; break;
        }
      }
      drawables.push({
        y: n.y + 0.65,
        fn: () => this._drawNpc(n, camX, camY, t, defeatedSet, hasActiveQuest),
      });
    }

    // Lead Partner Monster following behind Hero!
    const leadMon = saveState && saveState.party && saveState.party.find((m) => m.current_hp > 0);
    if (leadMon) {
      drawables.push({
        y: this.partner.ry + 0.58,
        fn: () => {
          const mc = getTransparentMonsterCanvas(leadMon.species_id, leadMon.stage, leadMon.is_shiny);
          const px0 = this.partner.rx * TS - camX + 16;
          const py0 = this.partner.ry * TS - camY + 14;
          const hop = Math.abs(Math.sin(t * 5)) * -3.5;
          ctx.fillStyle = 'rgba(5,9,18,0.42)';
          ctx.beginPath(); ctx.ellipse(px0, py0 + 14, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
          if (mc.ready && mc.canvas) {
            ctx.save();
            ctx.translate(px0, py0 + hop);
            if (this.partner.flip) ctx.scale(-1, 1);
            ctx.drawImage(mc.canvas, -24, -26, 48, 48);
            ctx.restore();
          }
        },
      });
    }

    // Player Hero (Smooth 16-bit Animated Leg-Stride Walk Cycle + Footstep Dust!)
    drawables.push({
      y: player.renderY + 0.65,
      fn: () => this._drawAnimatedHero(player, camX, camY, t),
    });

    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();

    // Footstep dust / splash / grass rustle micro-particles
    if (this._stepDust.length > 0) {
      ctx.save();
      for (const d of this._stepDust) {
        const a = Math.max(0, d.life / d.maxLife) * 0.72;
        ctx.globalAlpha = a;
        ctx.fillStyle = d.col;
        ctx.fillRect(Math.round(d.wx - camX), Math.round(d.wy - camY), d.size, d.size);
      }
      ctx.restore();
    }

    // 4. Dynamic Day / Dusk / Night Lighting + Lantern / Brazier / Campfire / Window Glow!
    this._renderLightingAndAtmosphere(map, saveState, camX, camY, t);

    // 5. Crisp Directional Warp Gate Signposts so players always see which way leads where!
    this._renderTownSigns(map, saveState, camX, camY);
    this._renderWarpSignposts(map, camX, camY, t);

    // 6. Live Quest Navigation Guide (Floating Compass Arrow around Hero + Pulsing Target Beacon!)
    if (questGuide) {
      this._renderQuestGuideOverlay(questGuide, player, camX, camY, t);
    }

    // 7. Contextual Fishing Prompt Bubble over Water Tile ("🎣 ตกปลา")
    if (facingPrompt && facingPrompt.type === 'fish') {
      const ctx = this.ctx;
      const wx = facingPrompt.tx * TS - camX + 16;
      const wy = facingPrompt.ty * TS - camY + 16;
      const bob = Math.sin(t * 5.5) * 3.5;
      const ripple = 8 + ((t * 18) % 12);
      ctx.save();
      // Animated aqua water ripple where the fishing bobber will drop
      ctx.strokeStyle = `rgba(125, 211, 252, ${Math.max(0.15, 1 - (ripple - 8) / 12).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(wx, wy, ripple, ripple * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Floating "🎣 ตกปลา" pill badge
      const isMobile = document.documentElement.classList.contains('mobile-ui');
      const label = isMobile ? '🎣 ตกปลา' : '🎣 กด Space ตกปลา';
      ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
      const bw = ctx.measureText(label).width + 16;
      const bx = Math.round(wx - bw / 2);
      const by = Math.round(wy - 34 + bob);
      ctx.fillStyle = 'rgba(7, 22, 42, 0.94)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 22, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, Math.round(wx), by + 11);
      ctx.restore();
    }
  }

  _renderQuestGuideOverlay(guide, player, camX, camY, t) {
    const ctx = this.ctx;
    const txPx = guide.tx * TS - camX + 16;
    const tyPx = guide.ty * TS - camY + 16;
    const hxPx = player.renderX * TS - camX + 16;
    const hyPx = player.renderY * TS - camY + 12;

    // 1. Pulsing Beacon Ring & Bobbing Diamond Marker on Target Tile (when visible on screen)
    if (txPx > -40 && tyPx > -40 && txPx < this.canvas.width + 40 && tyPx < this.canvas.height + 40) {
      const r = 15 + Math.sin(t * 6) * 5;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(txPx, tyPx + 8, r, r * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();

      const bob = Math.sin(t * 7) * 5;
      const my = tyPx - 34 + bob;
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(txPx, my + 12);
      ctx.lineTo(txPx - 9, my);
      ctx.lineTo(txPx + 9, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // The warp signpost already provides the destination name.
      if (guide.kind !== 'warp') {
        ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
        const tag = `🧭 ${guide.label || 'เป้าหมาย'}`;
        const tw = ctx.measureText(tag).width + 12;
        ctx.fillStyle = 'rgba(7,16,32,0.92)';
        ctx.fillRect(Math.round(txPx - tw / 2), Math.round(my - 18), tw, 16);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(Math.round(txPx - tw / 2), Math.round(my - 18), tw, 16);
        ctx.fillStyle = '#e0f2fe';
        ctx.textAlign = 'center';
        ctx.fillText(tag, Math.round(txPx), Math.round(my - 6));
      }
      ctx.restore();
    }

    // 2. Floating Compass Pointer orbiting Hero pointing directly toward the Quest Objective!
    const dx = txPx - hxPx;
    const dy = tyPx - hyPx;
    const distPx = Math.hypot(dx, dy);
    if (distPx > 54) {
      const ang = Math.atan2(dy, dx);
      const orbitR = 42 + Math.sin(t * 6) * 3;
      const ax = hxPx + Math.cos(ang) * orbitR;
      const ay = hyPx + Math.sin(ang) * orbitR;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Smooth 16-bit Hero Renderer with independent Left/Right Leg Stride Animation,
   * subtle torso sway, jump arc on ledges, and dynamic contact shadow!
   */
  _drawAnimatedHero(player, camX, camY, t) {
    const ctx = this.ctx;
    const hx = player.renderX * TS - camX;
    const hy = player.renderY * TS - camY;
    const cx = hx + 16;
    const baseY = hy + 31;
    const facing = player.facing || 'down';
    const im = this._getImg(`assets/overworld/npcs/hero_${facing}.png`);

    const blend = this._walkBlend;
    const stride = Math.sin(this._walkCycle) * blend;        // -1 (left step) .. +1 (right step)
    const lift = Math.abs(Math.sin(this._walkCycle)) * blend; // 0 (contact) .. 1 (mid-stride apex)
    const jumpArc = player.jumping ? Math.sin((player.moveProgress || 0) * Math.PI) * -16 : 0;
    const idleBreath = blend < 0.05 ? Math.sin(t * 3.0) * 0.6 : 0;

    // Ground contact shadow (narrows slightly when airborne/mid-stride)
    ctx.fillStyle = 'rgba(5,9,18,0.46)';
    const shRx = Math.max(8, 12.5 - lift * 1.8 - (player.jumping ? 3 : 0));
    ctx.beginPath();
    ctx.ellipse(cx, hy + 29, shRx, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!im) {
      ctx.fillStyle = '#312e81';
      ctx.fillRect(hx + 7, hy + 8 - lift * 3 + jumpArc, 18, 20);
      return;
    }

    const iw = im.naturalWidth;
    const ih = im.naturalHeight;
    const ar = ih / iw;
    let dw = 40;
    let dh = Math.round(dw * ar);
    if (dh > 48) { dh = 48; dw = Math.round(dh / ar); }

    const topY = Math.round(baseY - dh + jumpArc);
    const leftX = Math.round(cx - dw / 2);

    // Split cleanly at the hip/boot seam (76% upper body + cloak, 24% legs/boots)
    const splitFrac = 0.76;
    const srcSplitY = Math.floor(ih * splitFrac);
    const dstSplitY = Math.round(dh * splitFrac);
    const srcLegH = ih - srcSplitY;
    const dstLegH = dh - dstSplitY;
    const srcHalfW = Math.floor(iw / 2);
    const dstHalfW = Math.round(dw / 2);

    const isSide = (facing === 'left' || facing === 'right');

    // 1. Draw Animated Left & Right Legs independently!
    if (isSide) {
      // Side profile: front & back legs scissor forward/backward and lift alternately!
      const frontDx = stride * 4.2;
      const frontDy = -Math.max(0, stride) * 2.6;
      const backDx  = -stride * 4.2;
      const backDy  = -Math.max(0, -stride) * 2.6;

      ctx.drawImage(im, 0, srcSplitY, srcHalfW, srcLegH,
        Math.round(leftX + backDx), Math.round(topY + dstSplitY + backDy), dstHalfW, dstLegH);
      ctx.drawImage(im, srcHalfW, srcSplitY, iw - srcHalfW, srcLegH,
        Math.round(leftX + dstHalfW + frontDx), Math.round(topY + dstSplitY + frontDy), dw - dstHalfW, dstLegH);
    } else {
      // Front/Back view: left boot and right boot step up & down alternately!
      const leftLegLift  = Math.max(0, stride) * 3.8;
      const rightLegLift = Math.max(0, -stride) * 3.8;
      const leftLegX     = Math.max(0, stride) * -0.8;
      const rightLegX    = Math.max(0, -stride) * 0.8;

      ctx.drawImage(im, 0, srcSplitY, srcHalfW, srcLegH,
        Math.round(leftX + leftLegX), Math.round(topY + dstSplitY - leftLegLift), dstHalfW, dstLegH);
      ctx.drawImage(im, srcHalfW, srcSplitY, iw - srcHalfW, srcLegH,
        Math.round(leftX + dstHalfW + rightLegX), Math.round(topY + dstSplitY - rightLegLift), dw - dstHalfW, dstLegH);
    }

    // 2. Draw Upper Body (Head, Hood, Cloak, Torso) with gentle natural stride bounce & sway!
    const bodyBob = -lift * 2.4 + idleBreath;
    const bodyTilt = stride * (isSide ? 0.045 : 0.038);
    ctx.save();
    ctx.translate(cx, topY + dstSplitY + bodyBob);
    ctx.rotate(bodyTilt);
    // Overlap 1px at seam so there is never a gap between torso and boots!
    ctx.drawImage(im, 0, 0, iw, srcSplitY + 2,
      Math.round(-dw / 2), -dstSplitY, dw, dstSplitY + 1);
    ctx.restore();
  }

  _renderWarpSignposts(map, camX, camY, t) {
    const ctx = this.ctx;
    const W = map.width, H = map.height;
    for (const wp of (map.warps || [])) {
      const mx = ((wp.x1 + wp.x2) / 2) * TS - camX + 16;
      const my = ((wp.y1 + wp.y2) / 2) * TS - camY + 16;
      if (mx < -160 || my < -100 || mx > this.canvas.width + 160 || my > this.canvas.height + 100) continue;

      const dst = this.registry.zonesById.get(wp.to_zone_id);
      const dstName = dst ? dst.name_th : wp.to_zone_id;
      let arrow = '✦', ox = 0, oy = 0;
      if (wp.x1 <= 2) { arrow = '←'; ox = 56; }
      else if (wp.x2 >= W - 3) { arrow = '→'; ox = -56; }
      else if (wp.y1 <= 2) { arrow = '↑'; oy = 32; }
      else if (wp.y2 >= H - 3) { arrow = '↓'; oy = -32; }

      const lx = Math.max(76, Math.min(this.canvas.width - 76, mx + ox));
      const towerGate = wp.landmark === 'tower_gate';
      const ly = Math.max(26, Math.min(this.canvas.height - 22, my + (towerGate ? -74 : oy)));
      const pulse = 0.72 + Math.sin(t * 4.2 + wp.x1) * 0.22;

      ctx.save();
      ctx.font = `bold ${towerGate ? 15 : 11}px "Segoe UI", sans-serif`;
      const label = towerGate ? '◆ ' + dstName + ' ◆' : `${arrow} ${dstName}`;
      const tw = ctx.measureText(label).width + (towerGate ? 30 : 16);
      const h = towerGate ? 26 : 20;
      ctx.fillStyle = towerGate ? '#302055' : 'rgba(10,16,29,0.88)';
      ctx.fillRect(Math.round(lx - tw / 2), Math.round(ly - h / 2), tw, h);
      ctx.strokeStyle = towerGate ? '#e9be64' : `rgba(250,204,21,${pulse.toFixed(2)})`;
      ctx.lineWidth = towerGate ? 2 : 1.4;
      ctx.strokeRect(Math.round(lx - tw / 2), Math.round(ly - h / 2), tw, h);
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(label, Math.round(lx), Math.round(ly + 4));
      ctx.restore();
    }
  }

  _renderTownLandmarks(map, save, camX, camY, time) {
    if (map.zone_id !== 'zone_border_town') return;
    const ctx = this.ctx;
    const flags = (save && save.quests && save.quests.story_flags) || {};
    const gate = map.warps.find(warp => warp.landmark === 'tower_gate');
    if (gate) {
      const x = gate.x1 * TS + TS / 2 - camX;
      const y = gate.y1 * TS + TS / 2 - camY;
      ctx.save();
      const gateGlow = this._getGlowSprite('rgba(173,127,255,0.62)', 47);
      ctx.drawImage(gateGlow, x - gateGlow.width / 2, y - gateGlow.height / 2);
      ctx.translate(x, y);
      ctx.scale(1, 0.54);
      for (const [radius, color, width] of [[27, '#44316d', 5], [27, '#dec088', 1.8], [21, '#bca1f9', 1.6]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let corner = 0; corner <= 8; corner++) {
          const angle = corner * Math.PI / 4;
          const point = [radius * Math.cos(angle), radius * Math.sin(angle)];
          if (corner === 0) ctx.moveTo(...point);
          else ctx.lineTo(...point);
        }
        ctx.stroke();
      }
      ctx.rotate(Math.PI / 4);
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(time * 3);
      ctx.fillStyle = '#fff0be';
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }

    const yard = map.props.find(prop => prop.landmark === 'training_yard');
    if (yard) {
      const restored = flags[TRAINING_RESTORED] === true;
      const x = (yard.x - 1) * TS + 4 - camX;
      const y = (yard.y - 2) * TS + 6 - camY;
      ctx.save();
      ctx.fillStyle = restored ? '#957251' : '#77715e';
      ctx.fillRect(x, y, 88, 58);
      ctx.strokeStyle = restored ? '#d4b274' : '#53493f';
      ctx.lineWidth = 3;
      if (!restored) ctx.setLineDash([9, 5]);
      ctx.strokeRect(x + 4, y + 4, 80, 50);
      ctx.setLineDash([]);
      if (restored) {
        ctx.fillStyle = '#715039';
        ctx.fillRect(x + 61, y + 18, 5, 22);
        ctx.fillStyle = '#474358';
        ctx.fillRect(x + 53, y + 12, 21, 17);
        ctx.fillStyle = '#dba561';
        ctx.fillRect(x + 56, y + 14, 15, 12);
        ctx.fillStyle = '#8d4244';
        ctx.fillRect(x + 60, y + 17, 7, 6);
        ctx.strokeStyle = '#d4b274';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 14, y + 15, 28, 28);
      } else {
        ctx.fillStyle = '#514635';
        ctx.fillRect(x + 50, y + 18, 25, 7);
        ctx.fillRect(x + 55, y + 29, 22, 6);
      }
      ctx.restore();
    }

    const forge = map.props.find(prop => prop.landmark === 'soul_forge');
    if (forge) {
      const restored = flags[SOUL_FORGE_RESTORED] === true;
      const fx = (forge.x + 0.5) * TS - camX;
      const fy = (forge.y + 1.55) * TS - camY;
      ctx.save();
      if (restored) {
        const forgeGlow = this._getGlowSprite('rgba(168,85,247,0.46)', 42);
        const pulse = 0.94 + 0.08 * Math.sin(time * 2.8);
        const dw = forgeGlow.width * pulse;
        ctx.drawImage(forgeGlow, fx - dw / 2, fy - dw / 2, dw, dw);
      }
      ctx.translate(fx, fy);
      ctx.scale(1, 0.56);
      ctx.strokeStyle = restored ? '#c084fc' : '#64748b';
      ctx.lineWidth = restored ? 2.2 : 1.6;
      if (!restored) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (restored) {
        ctx.rotate(time * 0.45);
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const a = i * Math.PI / 4;
          const px = 20 * Math.cos(a);
          const py = 20 * Math.sin(a);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = i * (Math.PI / 2) + time * 1.1;
          ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#67e8f9';
          ctx.fillRect(24 * Math.cos(a) - 2.5, 24 * Math.sin(a) - 2.5, 5, 5);
        }
      }
      ctx.restore();
    }

    const apoth = map.props.find(prop => prop.landmark === 'apothecary_table');
    if (apoth) {
      const restored = flags[APOTHECARY_RESTORED] === true;
      const ax = (apoth.x + 0.5) * TS - camX;
      const ay = (apoth.y + 0.72) * TS - camY;
      ctx.save();
      if (restored) {
        const apothGlow = this._getGlowSprite('rgba(52,211,153,0.40)', 36);
        const pulse = 0.94 + 0.08 * Math.sin(time * 2.4 + 1.2);
        const dw = apothGlow.width * pulse;
        ctx.drawImage(apothGlow, ax - dw / 2, ay - dw / 2, dw, dw);
      }
      ctx.fillStyle = restored ? 'rgba(16, 85, 62, 0.55)' : 'rgba(71, 68, 59, 0.45)';
      ctx.fillRect(ax - 22, ay - 12, 44, 24);
      ctx.strokeStyle = restored ? '#6ee7b7' : '#6b7280';
      ctx.lineWidth = 1.8;
      if (!restored) ctx.setLineDash([5, 4]);
      ctx.strokeRect(ax - 22, ay - 12, 44, 24);
      ctx.setLineDash([]);
      if (restored) {
        for (let i = 0; i < 3; i++) {
          const prog = (time * 0.65 + i * 0.33) % 1;
          const bx = ax + Math.sin(time * 2.2 + i * 2.1) * 11;
          const by = ay - 4 - prog * 26;
          ctx.globalAlpha = (1 - prog) * 0.85;
          ctx.fillStyle = i === 1 ? '#fde68a' : '#6ee7b7';
          ctx.fillRect(Math.round(bx - 1.5), Math.round(by - 1.5), 3, 3);
        }
      }
      ctx.restore();
    }
  }

  _renderTownSigns(map, save, camX, camY) {
    if (map.zone_id !== 'zone_border_town') return;
    const ctx = this.ctx;
    const flags = (save && save.quests && save.quests.story_flags) || {};
    for (const prop of map.props) {
      let x = 0, y = 0, label = null, border = '#887d6c';
      if (prop.landmark === 'expedition_board') {
        x = (prop.x + 1) * TS - camX;
        y = prop.y * TS - camY - 19;
        label = 'กระดานสำรวจสมาคม';
        border = '#89cce2';
      } else if (prop.landmark === 'training_yard') {
        const restored = flags[TRAINING_RESTORED] === true;
        x = (prop.x + 0.5) * TS - camX;
        y = prop.y * TS - camY - 10;
        label = restored ? 'ลานฝึกของทอร์ฟ' : 'ลานฝึกปิดซ่อม';
        border = restored ? '#e1b577' : '#887d6c';
      } else if (prop.landmark === 'soul_forge') {
        const restored = flags[SOUL_FORGE_RESTORED] === true;
        x = (prop.x + 0.5) * TS - camX;
        y = prop.y * TS - camY - 14;
        label = restored ? '🔮 แท่นหลอมพันธสัญญา' : 'แท่นหลอม (ปิดซ่อม)';
        border = restored ? '#c084fc' : '#887d6c';
      } else if (prop.landmark === 'apothecary_table') {
        const restored = flags[APOTHECARY_RESTORED] === true;
        x = (prop.x + 0.5) * TS - camX;
        y = prop.y * TS - camY - 12;
        label = restored ? '⚗️ โรงปรุงยาขั้นสูง' : 'โรงปรุงยา (ปิดซ่อม)';
        border = restored ? '#34d399' : '#887d6c';
      }
      if (!label) continue;
      ctx.save();
      ctx.font = 'bold 11px "Segoe UI", sans-serif';
      const width = ctx.measureText(label).width + 14;
      ctx.fillStyle = '#152339';
      ctx.fillRect(x - width / 2, y - 9, width, 18);
      ctx.strokeStyle = border;
      ctx.strokeRect(x - width / 2, y - 9, width, 18);
      ctx.fillStyle = '#fef3de';
      ctx.textAlign = 'center';
      ctx.fillText(label, x, y + 4);
      ctx.restore();
    }
  }

  _drawBuilding(b, camX, camY, t) {
    const ctx = this.ctx;
    const x = b.x * TS - camX, y = b.y * TS - camY;
    const w = b.w * TS, h = b.h * TS;
    const im = this._getImg(`assets/overworld/buildings/${b.id}.png`);

    ctx.fillStyle = 'rgba(5,9,18,0.44)';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h - 2, w * 0.49, 10, 0, 0, Math.PI * 2); ctx.fill();

    if (im) {
      this._drawAnchored(im, x + w / 2, y + h + 4, w + 16, h + 74);
    } else {
      ctx.fillStyle = '#475569'; ctx.fillRect(x, y, w, h);
    }

    ctx.save();
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    const tw = ctx.measureText(b.name_th).width + 16;
    const sy = im ? y - 66 : y - 22;
    ctx.fillStyle = 'rgba(10,16,29,0.88)';
    ctx.fillRect(x + w / 2 - tw / 2, sy, tw, 18);
    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.2;
    ctx.strokeRect(x + w / 2 - tw / 2, sy, tw, 18);
    ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center';
    ctx.fillText(b.name_th, x + w / 2, sy + 13);
    ctx.restore();
  }

  _drawProp(p, camX, camY, t) {
    const ctx = this.ctx;
    const [fw, fh] = getPropFootprint(p.prop_id);
    const x = p.x * TS - camX, y = p.y * TS - camY;
    const cx = x + (fw * TS) / 2, by = y + fh * TS;
    const im = this._getImg(`assets/overworld/props/${p.prop_id}.png`);
    const vis = PROP_VISUAL[p.prop_id] || { w: fw * TS + 4, maxH: fh * TS + 16, shadow: true };

    if (vis.shadow) {
      ctx.fillStyle = 'rgba(5,9,18,0.38)';
      ctx.beginPath(); ctx.ellipse(cx, by - 3, vis.w * 0.38, 6, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (im) {
      const sway = (p.prop_id === 'prop_reed_cluster' || p.prop_id === 'prop_banner_post') ? Math.sin(t * 3.2 + p.x) * 1.2 : 0;
      this._drawAnchored(im, cx + sway, by + 2, vis.w, vis.maxH);
    } else {
      ctx.fillStyle = NON_SOLID_PROPS.has(p.prop_id) ? '#2d7a4f' : '#64748b';
      ctx.fillRect(x + 4, y + 4, fw * TS - 8, fh * TS - 8);
    }
  }

  _drawNpc(n, camX, camY, t, defeatedSet, hasActiveQuest = false) {
    const ctx = this.ctx;
    const sx = n.x * TS - camX, sy = n.y * TS - camY;
    const cx = sx + 16, by = sy + 30;
    const bob = Math.abs(Math.sin(t * 2.4 + n.x)) * -2;
    ctx.fillStyle = 'rgba(5,9,18,0.44)';
    ctx.beginPath(); ctx.ellipse(cx, by - 1, 13, 5, 0, 0, Math.PI * 2); ctx.fill();

    // Static legendary / boss uses real Style A-Clean v2 monster sprite!
    if (n.species_id) {
      const mc = getTransparentMonsterCanvas(n.species_id, 1, false);
      if (mc.ready && mc.canvas) {
        ctx.drawImage(mc.canvas, cx - 28, by - 52 + bob, 56, 56);
      }
    } else {
      const sprKey = n.sprite_id || (n.npc_id === n.battle_id ? 'clara' : n.npc_id);
      const im = this._getImg(`assets/overworld/npcs/npc_${sprKey}.png`)
        || this._getImg('assets/overworld/npcs/npc_clara.png');
      if (im) this._drawAnchored(im, cx, by + 1 + bob, 40, 48);
      else { ctx.fillStyle = '#f43f5e'; ctx.fillRect(sx + 8, sy + 6, 16, 20); }
    }

    const done = n.battle_id && defeatedSet.has(n.battle_id);
    const label = n.rescue_quest_id ? this.registry.getStageInfo(n.species_id, 1)?.name : n.label;
    const shortLabel = (label || n.npc_id).split('(')[0].trim().slice(0, 22);
    ctx.save();
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const prefix = hasActiveQuest ? '❗ ' : (n.battle_id && !done ? '⚔️ ' : n.shop_id ? '🛒 ' : n.species_id ? '★ ' : '💬 ');
    const tag = prefix + shortLabel;
    const tw = ctx.measureText(tag).width + 10;
    ctx.fillStyle = hasActiveQuest ? 'rgba(113,63,18,0.94)' : 'rgba(9,14,26,0.84)';
    ctx.fillRect(cx - tw / 2, sy - 24, tw, 14);
    if (hasActiveQuest) {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - tw / 2, sy - 24, tw, 14);
      // Bobbing golden Quest Exclamation mark above NPC!
      const qBob = Math.sin(t * 7) * 4;
      ctx.font = '900 18px "Segoe UI", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText('!', cx, sy - 30 + qBob);
      ctx.font = 'bold 10px "Segoe UI", sans-serif';
    }
    ctx.fillStyle = hasActiveQuest ? '#fef08a' : (done ? '#94a3b8' : (n.battle_id ? '#fca5a5' : '#fde047'));
    ctx.fillText(tag, cx, sy - 13);
    ctx.restore();
  }

  _getGlowSprite(color, rad) {
    if (!this._glowCache) this._glowCache = new Map();
    const key = `${color}|${rad}`;
    if (this._glowCache.has(key)) return this._glowCache.get(key);
    const sz = rad * 2 + 8;
    const c = document.createElement('canvas');
    c.width = sz; c.height = sz;
    const g = c.getContext('2d');
    const cx = sz / 2;
    const gr = g.createRadialGradient(cx, cx, 4, cx, cx, rad);
    gr.addColorStop(0, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, sz, sz);
    this._glowCache.set(key, c);
    return c;
  }

  _renderLightingAndAtmosphere(map, saveState, camX, camY, t) {
    const ctx = this.ctx;
    const mins = (saveState && saveState.world && saveState.world.in_game_minutes) ?? 540;
    let tint = null;
    let glowStrength = 0;

    const lunarEvent = getActiveLunarEvent(saveState);
    if (mins >= 1080 && mins < 1170) { tint = 'rgba(74, 24, 38, 0.30)'; glowStrength = 0.65; } // Dusk
    else if (mins >= 1170 || mins < 330) {
      tint = lunarEvent ? lunarEvent.tint : 'rgba(6, 10, 28, 0.56)';
      glowStrength = 1.0;
    } // Night / Midnight (with Blood Moon or Aurora Night atmosphere!)
    else if (mins >= 330 && mins < 400) { tint = 'rgba(56, 36, 52, 0.22)'; glowStrength = 0.4; } // Dawn

    if (map.biome === 'abyssal_core' || map.biome === 'moon_tower' || map.biome === 'necropolis') {
      glowStrength = Math.max(glowStrength, 0.7);
    }

    if (tint) {
      ctx.save();
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      if (lunarEvent && saveState?.settings?.ambient_fx !== false) {
        const vw = this.canvas.width;
        const vh = this.canvas.height;
        if (lunarEvent.id === 'aurora_night') {
          const shift = Math.sin(t * 0.0008) * 60;
          const gr = ctx.createLinearGradient(0, 0, vw, vh * 0.42);
          gr.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
          gr.addColorStop(0.5, 'rgba(56, 189, 248, 0.14)');
          gr.addColorStop(1, 'rgba(168, 85, 247, 0.08)');
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, vw, vh * 0.45 + shift * 0.2);
        } else if (lunarEvent.id === 'blood_moon') {
          const pulse = 0.08 + 0.04 * Math.sin(t * 0.0015);
          const gr = ctx.createRadialGradient(vw * 0.82, vh * 0.14, 18, vw * 0.82, vh * 0.14, vw * 0.48);
          gr.addColorStop(0, `rgba(244, 63, 94, ${pulse + 0.12})`);
          gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, vw, vh);
        }
      }
      ctx.restore();
    }

    if (saveState?.settings?.ambient_fx === false) return;

    if (glowStrength > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gs = Math.round(glowStrength * 10) / 10; // Quantize slightly so cached sprites hit 100% of frames!
      const flags = (saveState && saveState.quests && saveState.quests.story_flags) || {};
      for (const p of (map.props || [])) {
        let color = null, rad = 90;
        if (p.landmark === 'soul_forge' && flags[SOUL_FORGE_RESTORED] === true) {
          color = `rgba(192,132,252,${(0.46 * gs).toFixed(2)})`; rad = 110;
        } else if (p.landmark === 'apothecary_table' && flags[APOTHECARY_RESTORED] === true) {
          color = `rgba(52,211,153,${(0.42 * gs).toFixed(2)})`; rad = 96;
        } else if (p.prop_id === 'prop_street_lantern' || p.prop_id === 'prop_torch_brazier' || p.prop_id === 'prop_campfire') {
          color = `rgba(253,186,116,${(0.42 * gs).toFixed(2)})`; rad = 105;
        } else if (p.prop_id === 'prop_crystal_cluster' || p.prop_id === 'prop_runic_pillar' || p.prop_id === 'prop_fountain') {
          color = `rgba(56,189,248,${(0.28 * gs).toFixed(2)})`; rad = 82;
        } else if (p.prop_id === 'prop_glowing_mushroom' || p.prop_id === 'prop_ritual_altar') {
          color = `rgba(192,132,252,${(0.32 * gs).toFixed(2)})`; rad = 72;
        } else if (p.prop_id === 'prop_cursed_iron_pin') {
          color = `rgba(244,63,94,${(0.38 * gs).toFixed(2)})`; rad = 90;
        }
        if (!color) continue;
        const lx = p.x * TS - camX + 16, ly = p.y * TS - camY + 8;
        if (lx < -rad || ly < -rad || lx > this.canvas.width + rad || ly > this.canvas.height + rad) continue;
        const glowSpr = this._getGlowSprite(color, rad);
        const flicker = 1 + Math.sin(t * 4.5 + p.x) * 0.04;
        const dw = glowSpr.width * flicker;
        ctx.drawImage(glowSpr, lx - dw / 2, ly - dw / 2, dw, dw);
      }
      ctx.restore();
    }

    // Lightweight zero-allocation night fireflies & biome rune/frost motes
    const biome = String(map.biome || '');
    const isMystic = biome === 'abyssal_core' || biome === 'moon_tower' || biome === 'necropolis' || biome === 'sacred_woods' || biome === 'covenant_tower';
    const isFrost = biome.includes('frost') || biome.includes('glacier') || biome.includes('snow');
    const moteAlpha = isMystic ? Math.max(0.55, glowStrength) : isFrost ? Math.max(0.42, glowStrength * 0.85) : glowStrength;
    if (moteAlpha > 0.05) {
      const vw = this.canvas.width;
      const vh = this.canvas.height;
      const spanX = vw + 96;
      const spanY = vh + 96;
      const count = isMystic ? 18 : 14;
      const haloColor = isMystic ? 'rgba(192,132,252,0.34)' : isFrost ? 'rgba(186,230,253,0.34)' : 'rgba(250,204,21,0.32)';
      const coreA = isMystic ? '#e9d5ff' : isFrost ? '#e0f2fe' : '#fef08a';
      const coreB = isMystic ? '#67e8f9' : isFrost ? '#bae6fd' : '#bef264';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < count; i++) {
        const seedX = (i * 197 + 53) % spanX;
        const seedY = (i * 131 + 29) % spanY;
        const driftX = isFrost ? t * (10 + (i % 4) * 3) + Math.sin(t * 1.1 + i) * 14 : Math.sin(t * (0.7 + (i % 5) * 0.14) + i * 1.9) * 24;
        const driftY = isMystic ? -t * (12 + (i % 4) * 3) : isFrost ? t * (14 + (i % 3) * 4) : Math.cos(t * (0.65 + (i % 4) * 0.16) + i * 2.3) * 18 - t * 4;
        const mx = ((((seedX + driftX - camX * 0.55) % spanX) + spanX) % spanX) - 48;
        const my = ((((seedY + driftY - camY * 0.55) % spanY) + spanY) % spanY) - 48;
        const blink = 0.22 + 0.78 * Math.max(0, Math.sin(t * (1.8 + (i % 5) * 0.35) + i * 2.17));
        const a = blink * moteAlpha;
        if (a < 0.08) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = haloColor;
        ctx.fillRect(Math.round(mx - 3), Math.round(my - 3), 7, 7);
        ctx.fillStyle = i % 2 === 0 ? coreA : coreB;
        ctx.fillRect(Math.round(mx - 1), Math.round(my - 1), 3, 3);
      }
      ctx.restore();
    }

    this._renderOverworldWeather(map, camX, camY, t, glowStrength);
  }

  _renderOverworldWeather(map, camX, camY, t, glowStrength) {
    const ctx = this.ctx;
    const vw = this.canvas.width;
    const vh = this.canvas.height;
    const biome = String(map.biome || '');
    const wd = String(map.weather_default || '');
    const spanX = vw + 80;
    const spanY = vh + 80;

    // 1. Rain (river_marsh or Deluge/Rain/Thunderstorm)
    if (biome === 'river_marsh' || wd === 'Deluge' || wd === 'Rain' || wd === 'Thunderstorm') {
      const count = wd === 'Deluge' || wd === 'Thunderstorm' ? 28 : 18;
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const sx = (i * 173 + 29) % spanX;
        const sy = (i * 113 + 47) % spanY;
        const rx = ((((sx - t * 95 - camX * 0.4) % spanX) + spanX) % spanX) - 40;
        const ry = ((((sy + t * 290 - camY * 0.4) % spanY) + spanY) % spanY) - 40;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 12);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 2. Snowfall (frost_valley or Blizzard)
    if (biome === 'frost_valley' || wd === 'Blizzard') {
      const count = wd === 'Blizzard' ? 30 : 22;
      ctx.save();
      ctx.fillStyle = 'rgba(240, 249, 255, 0.72)';
      for (let i = 0; i < count; i++) {
        const sx = (i * 157 + 19) % spanX;
        const sy = (i * 127 + 61) % spanY;
        const driftX = Math.sin(t * (1.2 + (i % 4) * 0.25) + i) * 20 - t * (wd === 'Blizzard' ? 48 : 14);
        const driftY = t * (32 + (i % 4) * 9);
        const fx = ((((sx + driftX - camX * 0.45) % spanX) + spanX) % spanX) - 40;
        const fy = ((((sy + driftY - camY * 0.45) % spanY) + spanY) % spanY) - 40;
        const sz = (i % 3 === 0) ? 3 : 2;
        ctx.fillRect(Math.round(fx), Math.round(fy), sz, sz);
      }
      ctx.restore();
      return;
    }

    // 3. Volcanic Ash & Embers (iron_empire, abyssal_core, Ashstorm/Scorch)
    if (biome === 'iron_empire' || biome === 'abyssal_core' || wd === 'Ashstorm' || wd === 'Scorch') {
      const isRift = biome === 'abyssal_core';
      ctx.save();
      for (let i = 0; i < 18; i++) {
        const sx = (i * 191 + 37) % spanX;
        const sy = (i * 139 + 23) % spanY;
        const driftX = Math.sin(t * 1.4 + i * 1.7) * 18 + t * 14;
        const driftY = -t * (22 + (i % 4) * 6);
        const ex = ((((sx + driftX - camX * 0.5) % spanX) + spanX) % spanX) - 40;
        const ey = ((((sy + driftY - camY * 0.5) % spanY) + spanY) % spanY) - 40;
        ctx.fillStyle = (i % 3 === 0)
          ? (isRift ? 'rgba(244, 63, 94, 0.72)' : 'rgba(251, 146, 60, 0.75)')
          : 'rgba(203, 213, 225, 0.35)';
        ctx.fillRect(Math.round(ex), Math.round(ey), 2, 2);
      }
      ctx.restore();
      return;
    }

    // 4. Black Sand Wind (obsidian_desert)
    if (biome === 'obsidian_desert') {
      ctx.save();
      ctx.fillStyle = 'rgba(214, 211, 209, 0.24)';
      for (let i = 0; i < 16; i++) {
        const sx = (i * 167 + 41) % spanX;
        const sy = (i * 107 + 17) % spanY;
        const wx = ((((sx - t * 165 - camX * 0.4) % spanX) + spanX) % spanX) - 40;
        const wy = ((((sy + Math.sin(t * 1.5 + i) * 8 + t * 18 - camY * 0.4) % spanY) + spanY) % spanY) - 40;
        ctx.fillRect(Math.round(wx), Math.round(wy), 10 + (i % 3) * 4, 1.5);
      }
      ctx.restore();
      return;
    }

    // 5. Drifting Mist (mistwood / covenant_woods)
    if (biome === 'mistwood' || biome === 'covenant_woods') {
      ctx.save();
      ctx.fillStyle = biome === 'covenant_woods' ? 'rgba(167, 243, 208, 0.06)' : 'rgba(226, 232, 240, 0.06)';
      for (let i = 0; i < 4; i++) {
        const bandW = 240 + (i % 2) * 80;
        const mx = ((((i * 270 + t * (12 + i * 3) - camX * 0.25) % (vw + bandW)) + (vw + bandW)) % (vw + bandW)) - bandW;
        const my = 60 + i * Math.floor((vh - 100) / 4) + Math.sin(t * 0.5 + i) * 10;
        ctx.fillRect(Math.round(mx), Math.round(my), bandW, 28);
      }
      ctx.restore();
      return;
    }

    // 6. Daytime Sun Motes (solar_plains)
    if (biome === 'solar_plains' && glowStrength < 0.3) {
      ctx.save();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.42)';
      for (let i = 0; i < 12; i++) {
        const sx = (i * 181 + 31) % spanX;
        const sy = (i * 137 + 53) % spanY;
        const mx = ((((sx + Math.sin(t * 0.8 + i) * 16 - camX * 0.5) % spanX) + spanX) % spanX) - 40;
        const my = ((((sy - t * 8 + Math.cos(t * 0.7 + i) * 10 - camY * 0.5) % spanY) + spanY) % spanY) - 40;
        ctx.fillRect(Math.round(mx), Math.round(my), 2, 2);
      }
      ctx.restore();
    }
  }
}
