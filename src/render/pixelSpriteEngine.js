// SOULBOUND — Component C4 (v2): High-Detail 64x64 Dark-Fantasy 16-Bit Pixel Art Engine
// Dynamic 3/4 asymmetric poses, 6-tone directional cel-shading, elemental fantasy motifs (flames, crystals,
// antlers, layered wings, runic halos), articulated Idle Animation, Shiny Sparkle Intro, 4-Dir Characters & Map Tiles/Props.

export function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Color manipulation for rich 6-tone Dark Fantasy shading ramps
function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
function shadeHex(hex, factor, tintRgb = null, tintAmt = 0) {
  let [r, g, b] = hexToRgb(hex);
  r *= factor; g *= factor; b *= factor;
  if (tintRgb && tintAmt > 0) {
    r = r * (1 - tintAmt) + tintRgb[0] * tintAmt;
    g = g * (1 - tintAmt) + tintRgb[1] * tintAmt;
    b = b * (1 - tintAmt) + tintRgb[2] * tintAmt;
  }
  return rgbToHex(r, g, b);
}

// Build rich 14-color indexed palette from [primary, secondary, accent, outline]
function buildFantasyPalette(pal4, isShiny) {
  const [c1, c2, c3, cOut] = pal4;
  const coolShadow = [24, 16, 48];
  const warmLight = [255, 248, 220];
  return [
    null,                                            // 0: empty
    shadeHex(cOut, 0.72, coolShadow, 0.3),           // 1: deep dark-fantasy outline
    shadeHex(c1, 0.58, coolShadow, 0.28),            // 2: primary deep shadow
    shadeHex(c1, 0.80, coolShadow, 0.14),            // 3: primary mid shadow
    c1,                                              // 4: primary base
    shadeHex(c1, 1.24, warmLight, 0.18),             // 5: primary highlight
    shadeHex(c2, 0.62, coolShadow, 0.22),            // 6: secondary shadow
    c2,                                              // 7: secondary base
    shadeHex(c2, 1.28, warmLight, 0.22),             // 8: secondary highlight
    shadeHex(c3, 0.78),                              // 9: accent mid / glow outer
    c3,                                              // 10: accent bright / rune / flame core
    '#ffffff',                                       // 11: pure specular / eye glint
    isShiny ? '#ffffff' : '#fef08a',                 // 12: glowing eye core
    '#1f172a'                                        // 13: dark horn / claw / armor metal
  ];
}

// Crisp 64x64 pixel raster buffer with volumetric shading
class PixelBuffer {
  constructor(size = 64) {
    this.N = size;
    this.buf = new Uint8Array(size * size);
    this.zbuf = new Int8Array(size * size);
    this.zbuf.fill(-128);
  }
  px(x, y, col, z = 0) {
    const rx = Math.round(x), ry = Math.round(y);
    if (rx < 2 || rx >= this.N - 2 || ry < 2 || ry >= this.N - 2) return;
    const idx = ry * this.N + rx;
    if (z >= this.zbuf[idx]) {
      this.buf[idx] = col;
      this.zbuf[idx] = z;
    }
  }
  // Shaded 3D-lit sphere/ellipse (top-left light source!)
  shadedEllipse(cx, cy, rx, ry, baseIdx, z = 0, dither = true) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / Math.max(0.5, rx);
        const ny = (y - cy) / Math.max(0.5, ry);
        const d2 = nx * nx + ny * ny;
        if (d2 > 1.0) continue;
        // Directional light dot product from top-left (-0.6, -0.75)
        const nz = Math.sqrt(Math.max(0, 1 - d2));
        const light = (-nx * 0.55 - ny * 0.65 + nz * 0.55);
        const bayer = dither ? (((x & 1) ^ (y & 1)) * 0.08 - 0.04) : 0;
        const lv = light + bayer;
        let col = baseIdx; // baseIdx=4 for primary (2,3,4,5), baseIdx=7 for secondary (6,7,8)
        if (baseIdx === 4) {
          col = lv > 0.66 ? 5 : lv > 0.20 ? 4 : lv > -0.18 ? 3 : 2;
        } else if (baseIdx === 7) {
          col = lv > 0.55 ? 8 : lv > 0.02 ? 7 : 6;
        }
        this.px(x, y, col, z);
      }
    }
  }
  // Tapered organic limb / tail / horn / wing bone via quadratic Bezier!
  bezierTube(x0, y0, cx, cy, x1, y1, r0, r1, baseIdx, z = 0, steps = 22) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const x = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
      const y = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
      const r = r0 + (r1 - r0) * t;
      this.shadedEllipse(x, y, r, r, baseIdx, z + Math.round(t * 2), true);
    }
  }
  // Jagged fantasy flame / feather / crystal spike polygon
  spike(x0, y0, x1, y1, width, colBase, colTip, z = 0) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.max(1, Math.hypot(dx, dy));
    const px = -dy / len, py = dx / len;
    const steps = Math.ceil(len * 1.5);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const w = width * (1 - t);
      const bx = x0 + dx * t, by = y0 + dy * t;
      const col = t > 0.68 ? colTip : colBase;
      for (let s = -w; s <= w; s += 0.65) {
        this.px(bx + px * s, by + py * s, col, z);
      }
    }
  }
  // Crisp 1px colored outline pass around all opaque pixels
  applyOutline() {
    const N = this.N;
    const out = new Uint8Array(this.buf);
    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        const idx = y * N + x;
        if (this.buf[idx] !== 0) continue;
        if (this.buf[idx - 1] > 1 || this.buf[idx + 1] > 1 || this.buf[idx - N] > 1 || this.buf[idx + N] > 1) {
          out[idx] = 1;
        }
      }
    }
    this.buf = out;
  }
}

// Resolve fine-grained Dark Fantasy archetype from species metadata
export function resolveFantasyArchetype(spec) {
  const sid = Number(spec.species_id);
  const bt = spec.body_template || 'quadruped';
  if (sid === 3) return 'stag_beast';
  if (sid === 359) return 'dragon_drake';
  if (sid === 365 || sid === 44 || sid === 357 || sid === 364) return 'avian_valkyr';
  if (sid === 356) return 'moth_cursed';
  if (bt === 'heavy_beast') return 'heavy_colossus';
  if (bt === 'armored') return 'armored_wyrm';
  if (bt === 'drake') return 'dragon_drake';
  if (bt === 'serpent') return 'serpent_hydra';
  if (bt === 'winged') return spec.tribe === 'Cursed' || spec.tribe === 'Insectoid' ? 'moth_cursed' : 'avian_valkyr';
  if (bt === 'arachnid') return 'insect_monarch';
  if (bt === 'aquatic') return 'leviathan_aquatic';
  if (bt === 'spectral') return 'wraith_cursed';
  return (spec.elements && spec.elements.includes('Plant')) ? 'stag_beast' : 'wolf_canid';
}

const hiResCache = new Map();

export function generateHighDetailMonster(spec, stageNum, frameIdx = 0) {
  const f = frameIdx % 6; // 6-frame articulated idle cycle!
  const key = `${spec.species_id}_s${stageNum}_f${f}`;
  if (hiResCache.has(key)) return hiResCache.get(key);

  const N = 64;
  const pb = new PixelBuffer(N);
  const rng = mulberry32(hashStr(`hd_${spec.species_id}_${stageNum}`));
  const arch = resolveFantasyArchetype(spec);
  const els = spec.elements || ['Fire'];
  const isLeg = Number(spec.species_id) >= 355;
  const sc = isLeg ? 1.08 : (0.70 + Math.min(stageNum, 5) * 0.085);

  // Smooth articulated idle phases (6 frames = full breathing / wing / tail loop!)
  const phase = (f / 6) * Math.PI * 2;
  const breathe = Math.sin(phase) * 1.4;
  const wingFlap = Math.sin(phase) * 6.5;
  const tailWave = Math.cos(phase) * 4.2;
  const floatBob = Math.sin(phase) * 2.5;
  const flameFlicker = (f % 2 === 0) ? 1.2 : -1.0;

  // Dynamic 3/4 Stance Center (facing left-forward like classic Pokémon!)
  const cx = 33, cy = 36 + (arch === 'wraith_cursed' || arch === 'moth_cursed' ? floatBob : 0);

  // =========================================================================
  // DRAW BY FANTASY ARCHETYPE (Rich layered 3/4 anatomy!)
  // =========================================================================
  if (arch === 'wolf_canid' || arch === 'stag_beast') {
    const isStag = arch === 'stag_beast';
    // Sweeping dark-fantasy tail (flaming / leafy / shadowed!)
    pb.bezierTube(cx + 11 * sc, cy + 1, cx + 22 * sc, cy - 8 + tailWave, cx + 19 * sc, cy - 18 * sc + tailWave, 4.2 * sc, 1.5, 7, -4);
    if (stageNum >= 3 || isLeg) {
      pb.spike(cx + 19 * sc, cy - 16 * sc + tailWave, cx + 25 * sc, cy - 24 * sc + flameFlicker, 3.2, 9, 10, -3);
      pb.spike(cx + 17 * sc, cy - 13 * sc + tailWave, cx + 24 * sc, cy - 17 * sc - flameFlicker, 2.6, 8, 10, -3);
    }
    // Back legs (darker shadow layer z=-3)
    pb.bezierTube(cx + 9 * sc, cy + 5, cx + 13 * sc, cy + 12, cx + 12 * sc, cy + 19, 3.6 * sc, 2.1, 4, -3);
    pb.bezierTube(cx - 5 * sc, cy + 6, cx - 7 * sc, cy + 13, cx - 5 * sc, cy + 19, 3.2 * sc, 2.0, 4, -3);
    // Muscular 3/4 torso & ribcage
    pb.shadedEllipse(cx + 3 * sc, cy + 2 + breathe * 0.4, 12.5 * sc, 7.5 * sc, 4, 0);
    pb.shadedEllipse(cx - 4 * sc, cy + 1 + breathe * 0.5, 8.5 * sc, 7.5 * sc, 4, 2);
    // Dramatic Fantasy Chest Mane / Fur Ruff
    for (let i = 0; i < 4 + stageNum; i++) {
      const ang = -0.8 + i * 0.45;
      pb.spike(cx - 6 * sc, cy - 1 + breathe * 0.6, cx - 6 * sc + Math.cos(ang) * 11 * sc, cy - 1 + Math.sin(ang) * 11 * sc + flameFlicker * 0.5, 2.6 * sc, 7, 10, 4);
    }
    // Front legs with claws / armored greaves
    pb.bezierTube(cx - 8 * sc, cy + 5, cx - 11 * sc, cy + 13, cx - 12 * sc, cy + 19.5, 3.8 * sc, 2.2, 4, 5);
    pb.bezierTube(cx + 6 * sc, cy + 6, cx + 7 * sc, cy + 13, cx + 6 * sc, cy + 19.5, 3.8 * sc, 2.2, 4, 4);
    pb.px(cx - 14 * sc, cy + 20, 11, 6); pb.px(cx - 12 * sc, cy + 20, 11, 6); // claws
    // Neck + Fierce 3/4 Head + Snout
    const hx = cx - 11 * sc, hy = cy - 9 * sc + breathe;
    pb.bezierTube(cx - 5 * sc, cy - 2, cx - 8 * sc, cy - 7, hx + 2, hy + 2, 5.2 * sc, 4.2 * sc, 4, 5);
    pb.shadedEllipse(hx, hy, 6.8 * sc, 5.6 * sc, 4, 7);
    pb.shadedEllipse(hx - 6.2 * sc, hy + 1.8 * sc, 4.2 * sc, 2.6 * sc, 4, 8); // wolf/stag muzzle
    pb.px(hx - 9 * sc, hy + 3.2 * sc, 11, 9); // gleaming fang
    // Ears / Branching Fantasy Antlers (Stag) or Flame/Crystal Horns (Wolf)
    if (isStag) {
      pb.bezierTube(hx + 1, hy - 4 * sc, hx - 4 * sc, hy - 14 * sc, hx - 10 * sc, hy - 19 * sc, 1.8, 0.9, 7, 9);
      pb.bezierTube(hx + 4, hy - 4 * sc, hx + 8 * sc, hy - 14 * sc, hx + 13 * sc, hy - 18 * sc, 1.8, 0.9, 7, 9);
      pb.spike(hx - 5 * sc, hy - 12 * sc, hx - 12 * sc, hy - 12 * sc, 1.4, 8, 10, 9);
      pb.spike(hx + 7 * sc, hy - 12 * sc, hx + 14 * sc, hy - 11 * sc, 1.4, 8, 10, 9);
      if (stageNum >= 3) { pb.px(hx - 10 * sc, hy - 19 * sc, 10, 10); pb.px(hx + 13 * sc, hy - 18 * sc, 10, 10); }
    } else {
      pb.spike(hx + 2, hy - 4 * sc, hx + 6 * sc, hy - 12 * sc, 2.5, 4, 8, 8);
      pb.spike(hx - 2, hy - 4 * sc, hx - 1 * sc, hy - 11 * sc, 2.2, 4, 8, 8);
      if (stageNum >= 4 || isLeg) {
        pb.spike(hx + 1, hy - 5 * sc, hx + 9 * sc, hy - 15 * sc, 2.0, 9, 10, 9);
      }
    }
    // Fierce Glowing Eye + Forehead Soulbound Rune
    pb.px(hx - 2.8 * sc, hy - 0.5, 13, 10); pb.px(hx - 3.6 * sc, hy - 0.5, 12, 11); pb.px(hx - 2.8 * sc, hy - 1.2, 11, 11);
    if (stageNum >= 4 || isLeg) pb.px(hx - 1, hy - 3 * sc, 10, 11);

  } else if (arch === 'dragon_drake') {
    // Sweeping Spiked Dragon Tail
    pb.bezierTube(cx + 10 * sc, cy + 5, cx + 22 * sc, cy + 12, cx + 24 * sc, cy - 6 + tailWave, 5 * sc, 1.6, 4, -4);
    pb.spike(cx + 24 * sc, cy - 6 + tailWave, cx + 28 * sc, cy - 12 + tailWave, 3.2, 7, 10, -3);
    // Back Dragon Wing (spread wide & flapping!)
    pb.bezierTube(cx + 2, cy - 4, cx + 16 * sc, cy - 18 * sc + wingFlap, cx + 25 * sc, cy - 12 * sc + wingFlap, 2.4, 1.0, 13, -5);
    for (let w = 0; w < 4; w++) {
      pb.spike(cx + 5 + w * 4 * sc, cy - 9 + wingFlap * 0.5, cx + 12 + w * 4.5 * sc, cy - 22 * sc + wingFlap + w * 3, 3.6 * sc, 6, 7, -6);
    }
    // Front Wing
    pb.bezierTube(cx - 2, cy - 4, cx + 8 * sc, cy - 22 * sc + wingFlap, cx + 20 * sc, cy - 24 * sc + wingFlap, 2.6, 1.0, 13, 3);
    for (let w = 0; w < 4; w++) {
      pb.spike(cx + 1 + w * 4 * sc, cy - 10 + wingFlap * 0.6, cx + 6 + w * 5 * sc, cy - 26 * sc + wingFlap + w * 3.5, 4.0 * sc, 7, 9, 2);
    }
    // Armored Dragon Torso + Glowing Chest Plates
    pb.shadedEllipse(cx, cy + 3 + breathe * 0.5, 11 * sc, 10.5 * sc, 4, 1);
    pb.shadedEllipse(cx - 3 * sc, cy + 5 + breathe * 0.5, 6.5 * sc, 7.5 * sc, 7, 3); // armored belly
    // Legs
    pb.bezierTube(cx - 6 * sc, cy + 10, cx - 10 * sc, cy + 15, cx - 11 * sc, cy + 20, 4.2 * sc, 2.8, 4, 4);
    pb.bezierTube(cx + 6 * sc, cy + 10, cx + 10 * sc, cy + 15, cx + 11 * sc, cy + 20, 4.2 * sc, 2.8, 4, 4);
    // S-Curved Dragon Neck + Horned Head + Fiery Jaw
    const hx = cx - 12 * sc, hy = cy - 12 * sc + breathe;
    pb.bezierTube(cx - 4 * sc, cy - 3, cx - 9 * sc, cy - 9, hx + 2, hy + 2, 5.0 * sc, 3.8 * sc, 4, 5);
    pb.shadedEllipse(hx, hy, 6.5 * sc, 5.0 * sc, 4, 7);
    pb.shadedEllipse(hx - 6.5 * sc, hy + 1.5, 4.5 * sc, 2.8 * sc, 4, 8);
    // Twin Swept Horns + Dorsal Spines
    pb.spike(hx + 2, hy - 3 * sc, hx + 12 * sc, hy - 12 * sc, 2.4, 13, 10, 9);
    pb.spike(hx, hy - 4 * sc, hx + 8 * sc, hy - 14 * sc, 2.0, 13, 10, 9);
    pb.px(hx - 3 * sc, hy - 1, 12, 11); pb.px(hx - 2 * sc, hy - 1, 11, 11);
    // Breath ember spark
    pb.px(hx - 11 * sc, hy + 2 + flameFlicker, 10, 11);

  } else if (arch === 'avian_valkyr' || arch === 'moth_cursed') {
    const isMoth = arch === 'moth_cursed';
    // Majestic Layered Wings (Left & Right swept in dynamic 3/4 perspective!)
    for (let layer = 0; layer < 2; layer++) {
      const col = layer === 0 ? 7 : 4;
      const tip = layer === 0 ? 10 : 8;
      // Right/Far Wing
      for (let fIdx = 0; fIdx < 5; fIdx++) {
        pb.spike(cx + 3, cy - 2 - layer * 2, cx + (14 + fIdx * 3.2) * sc, cy - (16 - fIdx * 4.5) * sc + wingFlap, (4.2 - layer * 0.8) * sc, col, tip, -2 + layer);
      }
      // Left/Near Wing (sweeps dramatically upward-left!)
      for (let fIdx = 0; fIdx < 5; fIdx++) {
        pb.spike(cx - 3, cy - 2 - layer * 2, cx - (14 + fIdx * 3.2) * sc, cy - (17 - fIdx * 4.2) * sc + wingFlap, (4.5 - layer * 0.8) * sc, col, tip, 4 + layer);
      }
    }
    if (isMoth) {
      // Glowing eye-spots on Moth wings!
      pb.shadedEllipse(cx - 15 * sc, cy - 5 * sc + wingFlap * 0.5, 3.2, 3.2, 7, 8);
      pb.px(cx - 15 * sc, cy - 5 * sc + wingFlap * 0.5, 10, 9);
      pb.shadedEllipse(cx + 15 * sc, cy - 5 * sc + wingFlap * 0.5, 3.2, 3.2, 7, 8);
      pb.px(cx + 15 * sc, cy - 5 * sc + wingFlap * 0.5, 10, 9);
    }
    // Tail Feathers / Plume
    for (let t = -1; t <= 1; t++) {
      pb.spike(cx + 2, cy + 8, cx + (6 + t * 5) * sc, cy + 20 * sc + tailWave * 0.5, 3.0 * sc, 7, 10, -3);
    }
    // Torso & Armored Breastplate
    pb.shadedEllipse(cx, cy + 2 + breathe * 0.5, 8.2 * sc, 10.5 * sc, 4, 3);
    pb.shadedEllipse(cx - 1, cy + 3 + breathe * 0.5, 5.2 * sc, 7.0 * sc, 7, 5);
    // Raptor / Owl Head + Plumed Crown
    const hx = cx - 3 * sc, hy = cy - 11 * sc + breathe;
    pb.shadedEllipse(hx, hy, 6.2 * sc, 5.8 * sc, 4, 7);
    pb.spike(hx - 4 * sc, hy + 1, hx - 10 * sc, hy + 3.5, 2.2, 10, 11, 9); // sharp beak
    pb.spike(hx + 2, hy - 4 * sc, hx + 8 * sc, hy - 12 * sc, 2.4, 7, 10, 8); // crown plume
    pb.spike(hx - 2, hy - 4 * sc, hx - 7 * sc, hy - 11 * sc, 2.2, 7, 10, 8);
    pb.px(hx - 3 * sc, hy - 1, 12, 10); pb.px(hx + 1, hy - 1, 12, 10);
    // Sharp Talons
    pb.spike(cx - 4, cy + 11, cx - 7, cy + 19, 1.8, 13, 10, 6);
    pb.spike(cx + 2, cy + 11, cx + 4, cy + 19, 1.8, 13, 10, 6);

  } else if (arch === 'armored_wyrm' || arch === 'heavy_colossus') {
    const isShell = arch === 'armored_wyrm';
    // Massive Fortress Body / Craggy Shell
    pb.shadedEllipse(cx + 2, cy + 2 + breathe * 0.4, 16.5 * sc, 12.5 * sc, isShell ? 7 : 4, 2);
    pb.shadedEllipse(cx + 2, cy + 5 + breathe * 0.4, 13.5 * sc, 8.5 * sc, 4, 4);
    // Fortress Spires / Runic Crystal Plates on back!
    for (let s = -2; s <= 2; s++) {
      pb.spike(cx + 2 + s * 5 * sc, cy - 6 * sc + breathe * 0.4, cx + 3 + s * 6 * sc, cy - (16 - Math.abs(s) * 2) * sc, 3.4 * sc, 13, 10, 3);
    }
    // Thick Pillar Legs
    for (const lx of [-11, -3, 7, 13]) {
      pb.bezierTube(cx + lx * sc, cy + 8, cx + lx * sc, cy + 14, cx + (lx - 1) * sc, cy + 20, 4.2 * sc, 3.2 * sc, 4, lx < 0 ? 6 : 1);
    }
    // Armored Head / Snapping Beak or Tusks
    const hx = cx - 14 * sc, hy = cy + 2 + breathe;
    pb.shadedEllipse(hx, hy, 7.2 * sc, 6.2 * sc, 4, 7);
    pb.spike(hx - 5 * sc, hy + 2, hx - 12 * sc, hy - 3, 2.4, 11, 10, 9); // massive tusk / jaw hook
    pb.px(hx - 3 * sc, hy - 1.5, 12, 10); pb.px(hx - 2 * sc, hy - 1.5, 11, 10);
    // Heavy Clubbed / Spiked Tail
    pb.bezierTube(cx + 15 * sc, cy + 6, cx + 22 * sc, cy + 8, cx + 25 * sc, cy + 2 + tailWave * 0.6, 3.8 * sc, 2.0, 4, 0);

  } else if (arch === 'serpent_hydra') {
    // Towering S-Coiled Runic Cobra / Thunder Serpent
    pb.bezierTube(cx + 12 * sc, cy + 17, cx + 20 * sc, cy + 10, cx - 2, cy + 14, 4.5 * sc, 5.2 * sc, 4, 0);
    pb.bezierTube(cx - 2, cy + 14, cx - 16 * sc, cy + 10, cx + 6 * sc, cy + 2, 5.2 * sc, 4.6 * sc, 4, 2);
    pb.bezierTube(cx + 6 * sc, cy + 2, cx + 14 * sc, cy - 8, cx - 4 * sc, cy - 13 * sc + breathe, 4.6 * sc, 4.0 * sc, 4, 4);
    // Flared Fantasy Hood with glowing rune pattern!
    const hx = cx - 5 * sc, hy = cy - 13 * sc + breathe;
    pb.shadedEllipse(hx + 3 * sc, hy + 2, 9.5 * sc, 7.5 * sc, 7, 5);
    pb.shadedEllipse(hx - 2 * sc, hy, 6.2 * sc, 4.5 * sc, 4, 7);
    pb.spike(hx + 3, hy - 4, hx + 10 * sc, hy - 12 * sc, 2.2, 9, 10, 6);
    pb.px(hx - 4 * sc, hy - 1, 12, 10); pb.px(hx - 10 * sc, hy + 2 + flameFlicker * 0.5, 10, 10); // energy fang/tongue

  } else if (arch === 'insect_monarch') {
    // Arched Venomous Scorpion / Chitin Monarch Tail
    pb.bezierTube(cx + 10 * sc, cy + 4, cx + 24 * sc, cy - 8 + tailWave * 0.6, cx + 8 * sc, cy - 20 * sc + tailWave * 0.5, 4.5 * sc, 2.4, 7, 3);
    pb.spike(cx + 8 * sc, cy - 20 * sc + tailWave * 0.5, cx - 2, cy - 17 * sc + tailWave * 0.5, 2.8, 9, 10, 5); // glowing stinger!
    // Armored Thorax & 6 Articulated Chitin Legs
    pb.shadedEllipse(cx + 3 * sc, cy + 5, 11 * sc, 6.8 * sc, 4, 2);
    pb.shadedEllipse(cx - 6 * sc, cy + 4 + breathe * 0.5, 7.5 * sc, 6.0 * sc, 7, 4);
    for (let l = 0; l < 3; l++) {
      const lx = cx - 4 + l * 6 * sc;
      const lift = ((f + l) % 2) * 1.5;
      pb.bezierTube(lx, cy + 8, lx + 3, cy + 14 - lift, lx + 1, cy + 20 - lift, 2.2, 1.1, 13, 5);
    }
    // Giant Twin Pincers
    pb.bezierTube(cx - 10 * sc, cy + 3, cx - 18 * sc, cy - 2, cx - 20 * sc, cy + 7, 3.0 * sc, 4.2 * sc, 7, 7);
    pb.spike(cx - 20 * sc, cy + 7, cx - 25 * sc, cy + 3, 2.2, 4, 10, 8);
    pb.px(cx - 10 * sc, cy + 2, 12, 9); pb.px(cx - 8 * sc, cy + 2, 12, 9);

  } else if (arch === 'leviathan_aquatic') {
    // Sleek Deep-Sea Abyssal Leviathan curving across 64x64 frame!
    pb.bezierTube(cx + 18 * sc, cy + 12 + tailWave, cx + 8 * sc, cy + 16, cx - 10 * sc, cy - 2 + breathe, 3.5 * sc, 9.5 * sc, 4, 2);
    // Sweeping Crescent Tail Fin & Dorsal Sail
    pb.spike(cx + 18 * sc, cy + 12 + tailWave, cx + 26 * sc, cy + 2 + tailWave, 4.0 * sc, 7, 10, 1);
    pb.spike(cx + 18 * sc, cy + 12 + tailWave, cx + 25 * sc, cy + 20 + tailWave, 3.8 * sc, 7, 10, 1);
    for (let d = 0; d < 4; d++) {
      pb.spike(cx - 6 + d * 6 * sc, cy - 4 + d * 3, cx - 1 + d * 6 * sc, cy - 16 * sc + d * 3, 3.2 * sc, 7, 10, 0);
    }
    // Bioluminescent Deep-Sea Spots + Head Crest
    pb.shadedEllipse(cx - 12 * sc, cy - 3 + breathe, 8.2 * sc, 6.2 * sc, 4, 5);
    pb.px(cx - 15 * sc, cy - 4 + breathe, 12, 9);
    for (let b = 0; b < 4; b++) pb.px(cx - 4 + b * 5, cy + 2 + b * 2, 10, 8);

  } else {
    // wraith_cursed: Cloaked Dark Fantasy Phantom with Floating Horned Mask & Spirit Lanterns
    pb.shadedEllipse(cx, cy + 5, 11 * sc, 14 * sc, 4, 1);
    // Tattered floating shadow tendrils at base
    for (let t = -3; t <= 3; t++) {
      pb.spike(cx + t * 3.5 * sc, cy + 13, cx + t * 4.2 * sc + Math.sin(phase + t) * 2.5, cy + 23, 2.4, 2, 7, 2);
    }
    // Floating Skull/Mask Hood + Cursed Horns
    const hx = cx - 2, hy = cy - 9 * sc + breathe;
    pb.shadedEllipse(hx, hy, 8.0 * sc, 7.2 * sc, 7, 5);
    pb.shadedEllipse(hx - 1, hy + 1, 5.2 * sc, 5.0 * sc, 10, 6);
    pb.spike(hx - 5 * sc, hy - 4, hx - 12 * sc, hy - 14 * sc, 2.6, 13, 9, 7);
    pb.spike(hx + 5 * sc, hy - 4, hx + 12 * sc, hy - 14 * sc, 2.6, 13, 9, 7);
    pb.px(hx - 3, hy, 13, 9); pb.px(hx + 1, hy, 13, 9);
    pb.px(hx - 3, hy, 12, 10); pb.px(hx + 1, hy, 12, 10);
    // Orbiting Spectral Wisps
    const ox = cx + Math.cos(phase) * 20 * sc, oy = cy - 4 + Math.sin(phase) * 9;
    pb.shadedEllipse(ox, oy, 2.8, 2.8, 7, 9); pb.px(ox, oy, 11, 10);
  }

  // =========================================================================
  // DARK FANTASY ELEMENTAL & ASCENSION STAGE 4-5 ORNAMENTS
  // =========================================================================
  // Species-unique pixel rune tattoos / crest sparks
  for (let m = 0; m < 4 + stageNum * 2; m++) {
    const rx = Math.round(cx - 12 + rng() * 24), ry = Math.round(cy - 10 + rng() * 18);
    if (pb.buf[ry * N + rx] === 4) pb.px(rx, ry, rng() > 0.55 ? 10 : 8, 8);
  }

  // Floating Golden / Arcane Runic Halo for Stage 4, Stage 5 Mythics & Legendaries!
  if (stageNum >= 4 || isLeg) {
    const haloR = (stageNum === 5 || isLeg) ? 21 : 16;
    const haloY = cy - 10;
    const pts = (stageNum === 5 || isLeg) ? 12 : 8;
    for (let i = 0; i < pts; i++) {
      const a = (Math.PI * 2 * i) / pts + phase * 0.5;
      const hx = cx + Math.cos(a) * haloR;
      const hy = haloY + Math.sin(a) * (haloR * 0.45);
      pb.px(hx, hy, i % 2 === 0 ? 10 : 9, -8);
      if (stageNum === 5 || isLeg) pb.px(hx + 1, hy, 11, -8);
    }
  }

  // Elemental ambient sparks around silhouette
  if (els.includes('Fire') || els.includes('Lightning') || els.includes('Light') || els.includes('Dark')) {
    for (let e = 0; e < 3 + stageNum; e++) {
      const a = phase + e * 1.65;
      const ex = cx + Math.cos(a) * (17 + (e % 3) * 4);
      const ey = cy - 4 + Math.sin(a * 1.3) * 14 - ((f + e) % 3);
      pb.px(ex, ey, e % 2 === 0 ? 10 : 11, 10);
    }
  }

  pb.applyOutline();
  const res = { N, buf: pb.buf };
  hiResCache.set(key, res);
  return res;
}

export function drawPixelStar(ctx, x, y, p, color) {
  const rx = Math.round(x), ry = Math.round(y);
  ctx.fillStyle = color;
  ctx.fillRect(rx - p, ry, p * 3, p);
  ctx.fillRect(rx, ry - p, p, p * 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rx, ry, p, p);
}

export function drawMonsterPixelArt(ctx, spec, stageNum, cx, cy, pixelSize = 3, options = {}) {
  const { isShiny = false, timeSec = 0, flipX = false, flashWhite = false } = options;
  const stInfo = spec.stages.find(s => s.stage === stageNum) || spec.stages[0];
  const fps = (stInfo.idle_fps || 4) + 2;
  const frameIdx = Math.floor(timeSec * fps) % 6;
  const { N, buf } = generateHighDetailMonster(spec, stageNum, frameIdx);
  const pal = buildFantasyPalette(isShiny ? spec.shiny_palette : spec.normal_palette, isShiny);

  const totalW = N * pixelSize;
  const startX = Math.round(cx - totalW / 2);
  const startY = Math.round(cy - totalW / 2);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Ground shadow + Stage 5 / Legendary Domain Runic Floor Sigil
  const floorY = Math.round(cy + totalW * 0.34);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(cx, floorY, totalW * 0.30, pixelSize * 3.0, 0, 0, Math.PI * 2);
  ctx.fill();

  if (stInfo.has_domain_ring || stageNum === 5 || Number(spec.species_id) >= 355) {
    ctx.strokeStyle = isShiny ? spec.shiny_sparkle_color : pal[10];
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.ellipse(cx, floorY, totalW * 0.42, pixelSize * 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Render crisp 64x64 pixel buffer
  for (let y = 0; y < N; y++) {
    const rowOff = y * N;
    for (let x = 0; x < N; x++) {
      const code = buf[rowOff + x];
      if (code === 0) continue;
      ctx.fillStyle = flashWhite ? '#ffffff' : pal[code];
      const dx = flipX ? (startX + (N - 1 - x) * pixelSize) : (startX + x * pixelSize);
      ctx.fillRect(dx, startY + y * pixelSize, pixelSize, pixelSize);
    }
  }

  // Subtle Shiny Idle Shimmer
  if (isShiny && Math.floor(timeSec * 3) % 3 === 0) {
    const sx = cx + Math.cos(timeSec * 4) * (totalW * 0.36);
    const sy = cy - totalW * 0.22 + Math.sin(timeSec * 5) * (totalW * 0.14);
    drawPixelStar(ctx, sx, sy, Math.max(2, pixelSize), spec.shiny_sparkle_color);
  }
  ctx.restore();
}

// ============================================================================
// 1B. REAL STYLE-A SPRITE IMAGE ANIMATOR (CHROMA-KEY + GEN 5 IDLE + SHINY SWAP)
// ============================================================================
const processedSpriteCache = new Map();

// Removes flat #0f172a navy-slate background & generates optional Shiny alternate-color version
export function prepareStyleASpriteCanvas(img, isShiny = false, shinyHueShift = 150) {
  const key = `${img.src}_${isShiny ? 'sh' + shinyHueShift : 'nm'}`;
  if (processedSpriteCache.has(key)) return processedSpriteCache.get(key);

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const off = document.createElement('canvas');
  off.width = w; off.height = h;
  const octx = off.getContext('2d');
  octx.imageSmoothingEnabled = false;
  octx.drawImage(img, 0, 0);

  const imgData = octx.getImageData(0, 0, w, h);
  const d = imgData.data;
  // Sample corner background color for clean tolerance chroma-key removal
  const bgR = d[0], bgG = d[1], bgB = d[2];

  // Flood-fill background from corners so interior dark fur/outlines are NEVER erased!
  const visited = new Uint8Array(w * h);
  const queue = [0, w - 1, (h - 1) * w, h * w - 1];
  const isBg = (idx) => {
    const r = d[idx * 4], g = d[idx * 4 + 1], b = d[idx * 4 + 2];
    return Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB) < 58;
  };
  while (queue.length > 0) {
    const p = queue.pop();
    if (visited[p]) continue;
    visited[p] = 1;
    if (!isBg(p)) continue;
    d[p * 4 + 3] = 0;
    const x = p % w, y = (p - x) / w;
    if (x > 0 && !visited[p - 1]) queue.push(p - 1);
    if (x < w - 1 && !visited[p + 1]) queue.push(p + 1);
    if (y > 0 && !visited[p - w]) queue.push(p - w);
    if (y < h - 1 && !visited[p + w]) queue.push(p + w);
  }

  // Real-time Shiny hue rotation on non-transparent sprite pixels
  if (isShiny) {
    const rad = (shinyHueShift * Math.PI) / 180;
    const cosA = Math.cos(rad), sinA = Math.sin(rad);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      // Preserve very dark outlines, rotate vibrant colors cleanly!
      if (r + g + b < 55) continue;
      const nr = r * (0.213 + cosA * 0.787 - sinA * 0.213) + g * (0.715 - cosA * 0.715 - sinA * 0.715) + b * (0.072 - cosA * 0.072 + sinA * 0.928);
      const ng = r * (0.213 - cosA * 0.213 + sinA * 0.143) + g * (0.715 + cosA * 0.285 + sinA * 0.140) + b * (0.072 - cosA * 0.072 - sinA * 0.283);
      const nb = r * (0.213 - cosA * 0.213 - sinA * 0.787) + g * (0.715 - cosA * 0.715 + sinA * 0.715) + b * (0.072 + cosA * 0.928 + sinA * 0.072);
      d[i] = Math.max(0, Math.min(255, nr * 1.08));
      d[i + 1] = Math.max(0, Math.min(255, ng * 1.08));
      d[i + 2] = Math.max(0, Math.min(255, nb * 1.08));
    }
  }

  octx.putImageData(imgData, 0, 0);
  processedSpriteCache.set(key, off);
  return off;
}

// Renders any real Style A sprite with Pokémon Gen 5 B2W2-style stepped Idle Animation!
export function drawStyleASpriteWithIdle(ctx, img, spec, stageNum, cx, cy, drawSize = 180, options = {}) {
  const { isShiny = false, timeSec = 0, flipX = false } = options;
  const stInfo = spec.stages.find(s => s.stage === stageNum) || spec.stages[0];
  const idle = stInfo.idle_anim || 'feral_bob';
  const fps = stInfo.idle_fps || 6;
  // Crisp stepped 6-frame Pokémon Gen 5 animation clock!
  const stepFrame = Math.floor(timeSec * fps) % 6;
  const phase = (stepFrame / 6) * Math.PI * 2;

  const bobPx = (idle === 'float_pulse' || idle === 'wing_flap') ? Math.round(Math.sin(phase) * 6) : Math.round(Math.sin(phase) * 2.5);
  const scaleY = 1 + Math.sin(phase) * (idle === 'heavy_breathe' ? 0.055 : 0.038);
  const scaleX = 1 - Math.sin(phase) * 0.025;
  const tilt = (idle === 'serpent_coil' || idle === 'wave_sway') ? Math.sin(phase) * 0.045 : Math.sin(phase) * 0.018;

  const hueShift = ((hashStr('sh_' + spec.species_id) % 5) + 1) * 55;
  const spriteCanvas = prepareStyleASpriteCanvas(img, isShiny, hueShift);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Ground shadow & Stage 5 / Legendary Domain ring
  const floorY = Math.round(cy + drawSize * 0.38);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(cx, floorY, drawSize * (0.32 - bobPx * 0.004), drawSize * 0.065, 0, 0, Math.PI * 2);
  ctx.fill();

  if (stInfo.has_domain_ring || stageNum === 5 || Number(spec.species_id) >= 355) {
    ctx.strokeStyle = isShiny ? spec.shiny_sparkle_color : (spec.normal_palette?.[2] || '#fde047');
    ctx.lineWidth = 2; ctx.setLineDash([7, 4]);
    ctx.beginPath(); ctx.ellipse(cx, floorY, drawSize * 0.44, drawSize * 0.095, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Transform anchored at monster's feet for authentic Gen 5 breathing!
  ctx.translate(cx, floorY + bobPx);
  ctx.rotate(tilt);
  ctx.scale((flipX ? -1 : 1) * scaleX, scaleY);
  ctx.drawImage(spriteCanvas, -drawSize / 2, -drawSize * 0.88, drawSize, drawSize);
  ctx.restore();

  // Rising elemental pixel sparks + periodic Shiny glint
  const pCol = isShiny ? spec.shiny_sparkle_color : (spec.normal_palette?.[1] || '#f59e0b');
  for (let i = 0; i < 3; i++) {
    const pPhase = ((timeSec * 1.4 + i * 0.33) % 1);
    const px = cx + Math.sin(i * 2.4 + pPhase * 4) * (drawSize * 0.30);
    const py = floorY - pPhase * (drawSize * 0.72);
    ctx.fillStyle = pCol;
    ctx.globalAlpha = 1 - pPhase;
    ctx.fillRect(Math.round(px), Math.round(py), 4, 4);
  }
  ctx.globalAlpha = 1;

  if (isShiny && Math.floor(timeSec * 3) % 3 === 0) {
    drawPixelStar(ctx, cx + Math.cos(timeSec * 4) * drawSize * 0.32, cy - drawSize * 0.18 + Math.sin(timeSec * 5) * 18, 4, spec.shiny_sparkle_color);
  }
}

// ============================================================================
// 2. SHINY SPARKLE INTRO ANIMATION (2-WAVE ORBITING STAR BURST!)
// ============================================================================
export function drawShinySparkleIntro(ctx, cx, cy, progress, sparkleColor = '#fde047') {
  if (progress <= 0 || progress >= 1) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (progress < 0.45) {
    const p = progress / 0.45;
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = sparkleColor;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 22 + p * 74, 0, Math.PI * 2); ctx.stroke();
  }
  for (let wave = 0; wave < 2; wave++) {
    const wp = (progress - wave * 0.22) / 0.78;
    if (wp <= 0 || wp >= 1) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, wp < 0.2 ? wp / 0.2 : (1 - wp) / 0.8));
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + wp * 2.5 + wave * 0.4;
      const dist = 16 + wp * (66 + wave * 20);
      drawPixelStar(ctx, cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.8, i % 2 === 0 ? 4 : 3, i % 2 === 0 ? sparkleColor : '#ffffff');
    }
  }
  ctx.restore();
}

// ============================================================================
// 3. 4-DIRECTION PIXEL ART OVERWORLD CHARACTERS + 28 MAP TILES + 22 PROPS
// ============================================================================
export function drawCharacterPixelArt(ctx, charSpec, x, y, scale = 2, dir = 'down', walkFrame = 0) {
  const pal = charSpec.palette || { cloak:'#2563eb', hair:'#1e293b', trim:'#38bdf8', skin:'#f3cfb6' };
  const p = scale;
  const bob = (walkFrame === 1 || walkFrame === 2) ? -1 : 0;
  const legL = walkFrame === 1 ? -1 : (walkFrame === 2 ? 1 : 0);
  const legR = -legL;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  const ox = Math.round(x - 8 * p), oy = Math.round(y - 16 * p);
  const px = (gx, gy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(ox + gx * p, oy + (gy + bob) * p, w * p, h * p); };
  ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fillRect(ox + 3 * p, oy + 20 * p, 10 * p, 2 * p);
  px(4, 17 + legL, 3, 3, '#1e1b18'); px(9, 17 + legR, 3, 3, '#1e1b18');
  px(3, 10, 10, 7, pal.cloak); px(4, 10, 8, 1, pal.trim); px(7, 11, 2, 5, pal.trim);
  if (dir === 'left' || dir === 'right') { px(6, 11 + legL, 4, 4, pal.cloak); px(6, 15 + legL, 3, 2, pal.skin); }
  else { px(2, 11 + legR, 2, 4, pal.cloak); px(12, 11 + legL, 2, 4, pal.cloak); }
  px(4, 3, 8, 7, pal.skin); px(3, 2, 10, 3, pal.hair);
  if (dir === 'up') px(3, 3, 10, 7, pal.hair);
  else if (dir === 'left') { px(5, 3, 7, 5, pal.hair); px(5, 6, 1, 2, '#0f172a'); }
  else if (dir === 'right') { px(4, 3, 7, 5, pal.hair); px(10, 6, 1, 2, '#0f172a'); }
  else { px(3, 3, 2, 4, pal.hair); px(11, 3, 2, 4, pal.hair); px(5, 6, 1, 2, '#0f172a'); px(10, 6, 1, 2, '#0f172a'); }
  ctx.restore();
}

export function drawPixelTile(ctx, tileId, sx, sy, size = 32, biomePal = null, timeSec = 0, isNight = false) {
  const b = biomePal || { ground:'#6e9a55', road:'#c4a77b', tree:'#1f4d31', grass:'#2d7a4f', water:'#2b6cb0' };
  const p = size / 16, wave = Math.floor(timeSec * 3) % 2;
  const px = (gx, gy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(sx + gx * p), Math.round(sy + gy * p), Math.ceil(w * p), Math.ceil(h * p)); };
  ctx.save(); ctx.imageSmoothingEnabled = false;
  const baseMap = {
    0:b.ground,1:b.ground,2:b.road,3:'#9ca3af',4:b.grass,5:'#312054',6:b.water,7:'#8c5e35',
    8:'#7f1d1d',9:'#cbd5e1',10:'#451a03',11:'#a16207',12:'#374151',13:'#1f2937',14:b.ground,
    15:'#ca8a04',16:b.road,17:'#64748b',18:'#475569',19:'#cbd5e1',20:'#3f3842',21:'#4a5d3f',
    22:'#2e1065',23:'#3b82f6',24:b.ground,25:'#bae6fd',26:'#1e1b26',27:b.ground
  };
  px(0, 0, 16, 16, baseMap[tileId] || b.ground);
  if (tileId === 1) { px(6,13,4,3,'#4a2e19'); px(2,9,12,4,'#133320'); px(3,6,10,4,b.tree); px(5,3,6,4,'#2d6a4f'); }
  else if (tileId === 4) { for (const gx of [2,6,10,13]) { px(gx+wave,5,2,8,'#14532d'); px(gx,7,2,7,'#4ade80'); } }
  else if (tileId === 5) { px(2,4,4,9,'#1e1038'); px(8,3,5,10,'#1e1038'); px(3+wave,6,2,2,'#c084fc'); px(10-wave,9,2,2,'#a855f7'); }
  else if (tileId === 6 || tileId === 23) { px(2+wave*2,4,5,1,'#93c5fd'); px(8-wave*2,11,5,1,'#bae6fd'); }
  else if (tileId === 7) { for (let y=0;y<16;y+=4) px(0,y,16,1,'#5c3a1e'); }
  else if (tileId === 8) { for (let y=0;y<16;y+=4) px(0,y,16,1,'#450a0a'); }
  else if (tileId === 9) { px(5,4,6,6,isNight?'#fde047':'#38bdf8'); }
  else if (tileId === 10) { px(4,3,8,12,'#92400e'); px(10,8,2,2,'#fde047'); }
  else if (tileId === 11) { px(0,12,16,4,'#713f12'); px(7,4,2,5,'#fef08a'); px(5,7,6,2,'#fef08a'); }
  else if (tileId === 14) { px(3,4,2,2,'#fde047'); px(10,9,2,2,'#f472b6'); }
  else if (tileId === 15) { px(3,3,10,10,'#fef08a'); px(5,5,6,6,'#f59e0b'); }
  else if (tileId === 16) { px(4,11,8,3,'#5c3a1e'); px(5,5+wave,6,6,'#f97316'); px(6,6+wave,4,4,'#fef08a'); }
  else if (tileId === 22) { px(2,2,12,12,'#4c1d95'); px(4+wave,5,3,3,'#e879f9'); px(9-wave,9,3,3,'#38bdf8'); }
  else if (tileId === 24) { px(6,9,4,7,'#3f3f46'); px(2,4,12,3,'#27272a'); }
  else if (tileId === 25) { px(4,2,8,13,'#38bdf8'); px(6,1,4,12,'#e0f2fe'); }
  else if (tileId === 26) { px(5,2,6,13,'#0f0d15'); px(6,4,2,8,'#6366f1'); }
  else if (tileId === 27) { px(0,5,16,2,'#475569'); px(2,2,2,12,'#94a3b8'); px(12,2,2,12,'#94a3b8'); }
  if (isNight) { ctx.fillStyle='rgba(10,15,42,0.28)'; ctx.fillRect(sx,sy,size,size); }
  ctx.restore();
}

export function drawPixelProp(ctx, propId, sx, sy, size = 32, timeSec = 0, isNight = false) {
  const p = size / 16, fl = Math.floor(timeSec * 6) % 2;
  const px = (gx, gy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(sx + gx * p), Math.round(sy + gy * p), Math.ceil(w * p), Math.ceil(h * p)); };
  ctx.save(); ctx.imageSmoothingEnabled = false;
  if (propId==='prop_pine_giant'||propId==='prop_frost_pine') { const sn=propId==='prop_frost_pine'; px(6,12,4,4,'#4a2e19'); px(1,8,14,5,sn?'#475569':'#14532d'); px(3,4,10,5,sn?'#94a3b8':'#166534'); px(5,1,6,4,sn?'#f8fafc':'#22c55e'); }
  else if (propId==='prop_ancient_oak') { px(6,10,4,6,'#5c3a1e'); px(2,2,12,9,'#15803d'); px(4,3,8,5,'#4ade80'); px(5,6,2,2,'#facc15'); }
  else if (propId==='prop_dead_willow') { px(6,9,4,7,'#3f3f46'); px(2,3,12,4,'#52525b'); px(2,7,2,5,'#71717a'); px(12,7,2,5,'#71717a'); }
  else if (propId==='prop_glowing_mushroom') { px(6,10,4,5,'#cbd5e1'); px(3,6,10,5,'#7e22ce'); px(5,7,2,2,'#f0abfc'); px(9,8,2,2,'#38bdf8'); }
  else if (propId==='prop_thorn_briar') { px(2,6,12,8,'#14532d'); px(4,4,2,3,'#ef4444'); px(10,5,2,3,'#ef4444'); }
  else if (propId==='prop_desert_ribs') { px(2,11,12,3,'#e2e8f0'); px(3,5,2,7,'#f8fafc'); px(7,4,2,8,'#f8fafc'); px(11,5,2,7,'#f8fafc'); }
  else if (propId==='prop_mossy_boulder') { px(2,6,12,8,'#64748b'); px(4,5,8,3,'#94a3b8'); px(3,6,5,3,'#22c55e'); }
  else if (propId==='prop_crystal_cluster'||propId==='prop_ice_crystal') { const cA=propId==='prop_ice_crystal'?'#38bdf8':'#a855f7',cB=propId==='prop_ice_crystal'?'#e0f2fe':'#38bdf8'; px(6,2,4,12,cA); px(3,6,3,8,cB); px(10,5,3,9,cB); px(7,3,2,4,'#fff'); }
  else if (propId==='prop_obsidian_monolith'||propId==='prop_runic_pillar') { const rn=propId==='prop_obsidian_monolith'?'#ef4444':'#38bdf8'; px(4,1,8,14,'#1e293b'); px(5,2,6,12,'#334155'); px(7,4+fl,2,2,rn); px(7,9-fl,2,2,rn); }
  else if (propId==='prop_cursed_iron_pin') { px(3,10,10,5,'#475569'); px(6,2,4,10,'#18181b'); px(7,3,2,7,fl?'#ef4444':'#fca5a5'); }
  else if (propId==='prop_broken_statue') { px(3,11,10,4,'#475569'); px(4,4,8,7,'#94a3b8'); px(5,2,4,3,'#cbd5e1'); }
  else if (propId==='prop_wooden_sign') { px(7,9,2,6,'#5c3a1e'); px(2,3,12,7,'#92400e'); px(4,5,8,1,'#fef3c7'); px(4,7,6,1,'#fef3c7'); }
  else if (propId==='prop_street_lantern') { px(7,6,2,9,'#1e293b'); px(5,2,6,5,'#334155'); px(6,3,4,3,isNight?'#fde047':'#fbbf24'); }
  else if (propId==='prop_campfire') { px(3,11,10,3,'#5c3a1e'); px(5,5+fl,6,6,'#f97316'); px(6,7-fl,4,4,'#fef08a'); }
  else if (propId==='prop_fountain') { px(2,8,12,7,'#94a3b8'); px(3,9,10,5,'#38bdf8'); px(7,3+fl,2,6,'#bae6fd'); }
  else if (propId==='prop_bounty_board') { px(2,11,2,4,'#5c3a1e'); px(12,11,2,4,'#5c3a1e'); px(1,3,14,9,'#78350f'); px(3,5,3,4,'#fef3c7'); px(7,5,3,4,'#fecaca'); px(11,5,2,3,'#fef08a'); }
  else if (propId==='prop_market_stall') { px(1,2,14,5,'#b91c1c'); px(3,2,3,5,'#fef3c7'); px(9,2,3,5,'#fef3c7'); px(2,9,12,6,'#78350f'); px(4,7,2,2,'#38bdf8'); }
  else if (propId==='prop_ritual_altar') { px(2,4,12,10,'#312e81'); px(4,6,8,6,'#f59e0b'); px(6,7,4,4,fl?'#fef08a':'#c084fc'); }
  else if (propId==='prop_dock_boat') { px(1,9,14,5,'#78350f'); px(7,2,2,8,'#451a03'); px(9,3,5,5,'#f8fafc'); }
  ctx.restore();
}
