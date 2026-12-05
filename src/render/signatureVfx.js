/**
 * SOULBOUND — Unique Signature & Domain Skill VFX Choreographies (All 53 Signature/Domain Moves)
 * Every single `domain_*` and `sig_*` skill has its own distinct visual identity, custom color palette,
 * and multi-phase 60 FPS Canvas2D animation!
 */

export const SIGNATURE_VFX_CONFIG = {
  // === 9 DOMAIN SKILLS ===
  domain_solbound_fang:       { kind: 'eclipse_fang',       impactAt: 0.34, duration: 1.05, pal: { core: '#fff7ed', mid: '#f97316', dark: '#991b1b', glow: '#facc15' } },
  domain_terrashell_bastion:  { kind: 'ocean_bastion',      impactAt: 0.34, duration: 1.05, pal: { core: '#e0f2fe', mid: '#0284c7', dark: '#0c4a6e', glow: '#38bdf8' } },
  domain_verdant_oath:        { kind: 'sovereign_grove',    impactAt: 0.34, duration: 1.05, pal: { core: '#f0fdf4', mid: '#22c55e', dark: '#14532d', glow: '#fde047' } },
  domain_feral_hunt:          { kind: 'bloodmoon_hunt',     impactAt: 0.30, duration: 1.02, pal: { core: '#ffe4e6', mid: '#e11d48', dark: '#4c0519', glow: '#fb7185' } },
  domain_draconic_throne:     { kind: 'draconic_throne',    impactAt: 0.34, duration: 1.05, pal: { core: '#fef3c7', mid: '#d97706', dark: '#451a03', glow: '#f97316' } },
  domain_tempest_crown:       { kind: 'tempest_crown',      impactAt: 0.32, duration: 1.02, pal: { core: '#ecfdf5', mid: '#14b8a6', dark: '#134e4a', glow: '#fde047' } },
  domain_hive_dominion:       { kind: 'hive_dominion',      impactAt: 0.32, duration: 1.02, pal: { core: '#f7fee7', mid: '#84cc16', dark: '#4c1d95', glow: '#c084fc' } },
  domain_abyss_maelstrom:     { kind: 'abyss_maelstrom',    impactAt: 0.34, duration: 1.05, pal: { core: '#cffafe', mid: '#0369a1', dark: '#0f172a', glow: '#22d3ee' } },
  domain_necropolis_veil:     { kind: 'necropolis_veil',    impactAt: 0.34, duration: 1.05, pal: { core: '#f3e8ff', mid: '#9333ea', dark: '#1e1b4b', glow: '#e879f9' } },

  // === 10 LEGENDARY / CALAMITY PILLAR SIGNATURES ===
  sig_glaciapard_zero:        { kind: 'permafrost_pillar',  impactAt: 0.30, duration: 1.05, pal: { core: '#f8fafc', mid: '#38bdf8', dark: '#0c4a6e', glow: '#a5f3fc' } },
  sig_necromoth_requiem:      { kind: 'plague_pillar',      impactAt: 0.32, duration: 1.04, pal: { core: '#f5d0fe', mid: '#a855f7', dark: '#3b0764', glow: '#4ade80' } },
  sig_heliosecre_verdict:     { kind: 'radiance_pillar',    impactAt: 0.28, duration: 1.04, pal: { core: '#ffffff', mid: '#fde047', dark: '#b45309', glow: '#fef08a' } },
  sig_ourocaiman_tecton:      { kind: 'ouroboros_pillar',   impactAt: 0.32, duration: 1.05, pal: { core: '#fef3c7', mid: '#ca8a04', dark: '#451a03', glow: '#34d399' } },
  sig_vritra_cataclysm:       { kind: 'unbound_dragonfire', impactAt: 0.32, duration: 1.08, pal: { core: '#fffbeb', mid: '#ef4444', dark: '#7f1d1d', glow: '#fbbf24' } },
  sig_rift_sunder:            { kind: 'dimensional_rift',   impactAt: 0.28, duration: 1.05, pal: { core: '#fae8ff', mid: '#d946ef', dark: '#1e1b4b', glow: '#38bdf8' } },
  sig_primordial_gorgon:      { kind: 'petrify_quake',      impactAt: 0.34, duration: 1.08, pal: { core: '#ecfccb', mid: '#a3e635', dark: '#78350f', glow: '#f59e0b' } },
  sig_primordial_abyss:       { kind: 'leviathan_trench',   impactAt: 0.34, duration: 1.08, pal: { core: '#e0f2fe', mid: '#0284c7', dark: '#020617', glow: '#67e8f9' } },
  sig_primordial_valkyr:      { kind: 'sky_annihilation',   impactAt: 0.30, duration: 1.08, pal: { core: '#ffffff', mid: '#34d399', dark: '#065f46', glow: '#fde047' } },
  sig_aethel_genesis:         { kind: 'genesis_valdoria',   impactAt: 0.36, duration: 1.15, pal: { core: '#ffffff', mid: '#fde047', dark: '#6366f1', glow: '#f472b6' } },

  // === 34 SPECIES SIGNATURE MOVES ===
  sig_solbound_inferno:       { kind: 'solbound_fang',      impactAt: 0.28, duration: 0.96, pal: { core: '#fff7ed', mid: '#fb923c', dark: '#b91c1c', glow: '#fde047' } },
  sig_terrashell_fortress:    { kind: 'tectonic_shell',     impactAt: 0.30, duration: 0.96, pal: { core: '#e0f2fe', mid: '#0ea5e9', dark: '#78350f', glow: '#38bdf8' } },
  sig_cernunnos_requiem:      { kind: 'forest_sovereign',   impactAt: 0.32, duration: 0.98, pal: { core: '#dcfce7', mid: '#10b981', dark: '#064e3b', glow: '#67e8f9' } },
  sig_aether_prism_beam:      { kind: 'aether_prism',       impactAt: 0.28, duration: 0.98, pal: { core: '#ffffff', mid: '#38bdf8', dark: '#6366f1', glow: '#f472b6' } },
  sig_glacier_bulwark:        { kind: 'cryo_aegis',         impactAt: 0.25, duration: 0.95, pal: { core: '#f0f9ff', mid: '#67e8f9', dark: '#0369a1', glow: '#e0f2fe' }, isStatus: true },
  sig_chrono_rewind:          { kind: 'chrono_rewind',      impactAt: 0.25, duration: 1.00, pal: { core: '#ffffff', mid: '#fde047', dark: '#0284c7', glow: '#67e8f9' }, isStatus: true },
  sig_polaris_flux:           { kind: 'polaris_flux',       impactAt: 0.30, duration: 0.96, pal: { core: '#ffffff', mid: '#38bdf8', dark: '#c026d3', glow: '#fde047' } },
  sig_spiral_maelstrom:       { kind: 'spiral_maelstrom',   impactAt: 0.32, duration: 0.98, pal: { core: '#e0f2fe', mid: '#06b6d4', dark: '#1e3a8a', glow: '#f5d0fe' } },
  sig_raptor_rend:            { kind: 'raptor_frenzy',      impactAt: 0.24, duration: 0.92, pal: { core: '#ecfdf5', mid: '#34d399', dark: '#065f46', glow: '#a7f3d0' } },
  sig_bastion_impact:         { kind: 'volcanic_bastion',   impactAt: 0.32, duration: 0.98, pal: { core: '#fef3c7', mid: '#f97316', dark: '#7c2d12', glow: '#ef4444' } },
  sig_thunder_horn_charge:    { kind: 'volt_horn_charge',   impactAt: 0.26, duration: 0.94, pal: { core: '#ffffff', mid: '#facc15', dark: '#854d0e', glow: '#38bdf8' } },
  sig_quetzal_tempest:        { kind: 'sky_sovereign_gale', impactAt: 0.30, duration: 0.96, pal: { core: '#ecfdf5', mid: '#10b981', dark: '#0f766e', glow: '#facc15' } },
  sig_abyssal_glacier:        { kind: 'kronoloch_cryo',     impactAt: 0.32, duration: 0.98, pal: { core: '#f0f9ff', mid: '#22d3ee', dark: '#1e3a8a', glow: '#a5f3fc' } },
  sig_calamity_jaws:          { kind: 'calamity_jaws',      impactAt: 0.28, duration: 0.98, pal: { core: '#fff7ed', mid: '#dc2626', dark: '#450a0a', glow: '#fb923c' } },
  sig_abyss_maelstrom:        { kind: 'abyssal_spine',      impactAt: 0.28, duration: 0.96, pal: { core: '#e9d5ff', mid: '#6366f1', dark: '#0f172a', glow: '#22d3ee' } },
  sig_oni_cursed_iaido:       { kind: 'cursed_iaido',       impactAt: 0.26, duration: 0.98, pal: { core: '#ffe4e6', mid: '#f43f5e', dark: '#3b0764', glow: '#fda4af' } },
  sig_celestial_nova:         { kind: 'starlight_symphony', impactAt: 0.32, duration: 1.02, pal: { core: '#ffffff', mid: '#fde047', dark: '#7c3aed', glow: '#f472b6' } },
  sig_eclipse_judgment:       { kind: 'eclipse_judgment',   impactAt: 0.32, duration: 1.02, pal: { core: '#fef08a', mid: '#a855f7', dark: '#09090b', glow: '#facc15' } },
  sig_eternity_rift:          { kind: 'eternity_rift',      impactAt: 0.32, duration: 1.02, pal: { core: '#e0e7ff', mid: '#818cf8', dark: '#1e1b4b', glow: '#c084fc' } },
  sig_glaciapard_prism:       { kind: 'radiant_frostfang',  impactAt: 0.28, duration: 0.96, pal: { core: '#ffffff', mid: '#67e8f9', dark: '#0284c7', glow: '#f472b6' } },
  sig_necromoth_plague:       { kind: 'plague_wings',       impactAt: 0.30, duration: 0.98, pal: { core: '#f7fee7', mid: '#a3e635', dark: '#581c87', glow: '#c084fc' } },
  sig_helio_corona:           { kind: 'solar_corona',       impactAt: 0.30, duration: 1.00, pal: { core: '#ffffff', mid: '#f59e0b', dark: '#b91c1c', glow: '#fef08a' } },
  sig_ouro_devour:            { kind: 'ouroboros_jaw',      impactAt: 0.30, duration: 0.98, pal: { core: '#ccfbf1', mid: '#14b8a6', dark: '#0f172a', glow: '#38bdf8' } },
  sig_fenrir_fimbul:          { kind: 'fimbul_fang',        impactAt: 0.28, duration: 0.98, pal: { core: '#e0f2fe', mid: '#818cf8', dark: '#1e1b4b', glow: '#38bdf8' } },
  sig_rift_voltage:           { kind: 'abyssal_voltage',    impactAt: 0.26, duration: 0.96, pal: { core: '#ffffff', mid: '#c084fc', dark: '#3b0764', glow: '#fde047' } },
  sig_gorgon_quake:           { kind: 'gorgon_quake',       impactAt: 0.32, duration: 0.98, pal: { core: '#fef3c7', mid: '#d97706', dark: '#451a03', glow: '#a3e635' } },
  sig_abyssaloth_tide:        { kind: 'tidal_oblivion',     impactAt: 0.32, duration: 1.00, pal: { core: '#cffafe', mid: '#0284c7', dark: '#020617', glow: '#818cf8' } },
  sig_valkyr_storm:           { kind: 'valkyrie_dive',      impactAt: 0.26, duration: 0.96, pal: { core: '#ffffff', mid: '#38bdf8', dark: '#0f766e', glow: '#fde047' } },
  sig_aethel_omen:            { kind: 'astral_omen',        impactAt: 0.32, duration: 1.00, pal: { core: '#ffffff', mid: '#a78bfa', dark: '#1e1b4b', glow: '#fde047' } },
  sig_cerber_tri_flare:       { kind: 'tri_core_flare',     impactAt: 0.28, duration: 0.98, pal: { core: '#fffbeb', mid: '#ef4444', dark: '#7c2d12', glow: '#38bdf8' } },
  sig_dreadnought_salvo:      { kind: 'dreadnought_salvo',  impactAt: 0.30, duration: 1.04, pal: { core: '#ffe4e6', mid: '#e11d48', dark: '#1e1b4b', glow: '#a855f7' } },
  sig_excali_sacred_edge:     { kind: 'excalibur_soul',     impactAt: 0.30, duration: 1.02, pal: { core: '#ffffff', mid: '#facc15', dark: '#b45309', glow: '#38bdf8' } },
  sig_kyuubi_nine_flames:     { kind: 'nine_tail_fire',     impactAt: 0.32, duration: 1.04, pal: { core: '#fffbeb', mid: '#f97316', dark: '#991b1b', glow: '#fef08a' } },
  sig_bellseraph_requiem:     { kind: 'seraphic_toll',      impactAt: 0.26, duration: 1.02, pal: { core: '#ffffff', mid: '#fde047', dark: '#d97706', glow: '#bae6fd' }, isStatus: true },
};

function drawStar(ctx, cx, cy, spikes, outerR, innerR, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rot + (i * Math.PI) / spikes;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawJawPair(ctx, tx, ty, gap, s, fillCol, edgeCol, count = 5) {
  for (const dir of [-1, 1]) {
    ctx.fillStyle = fillCol;
    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = 2.5;
    for (let i = -Math.floor(count / 2); i <= Math.floor(count / 2); i++) {
      const fx = tx + i * 20 * s;
      const fy = ty + dir * (gap + Math.abs(i) * 5 * s);
      const h = (30 - Math.abs(i) * 3.5) * s;
      ctx.beginPath();
      ctx.moveTo(fx - 9 * s, fy);
      ctx.lineTo(fx, fy - dir * h);
      ctx.lineTo(fx + 9 * s, fy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

// Layered columns taper into a tip and curl with the cast, rather than
// holding the same hard rectangular silhouette at every point in the frame.
function drawEnergyColumn(ctx, x, top, base, width, bend, pal) {
  if (width <= 0 || base <= top) return;
  const h = base - top;
  for (let i = 0; i < 3; i++) {
    const w = width * (i === 0 ? 1 : i === 1 ? 0.65 : 0.24);
    ctx.fillStyle = i === 0 ? pal.dark : i === 1 ? pal.mid : pal.core;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.bezierCurveTo(x + bend + w, top + h * 0.32, x - bend + w, base - h * 0.3, x + w * 0.68, base);
    ctx.lineTo(x - w * 0.68, base);
    ctx.bezierCurveTo(x - bend - w, base - h * 0.3, x + bend - w, top + h * 0.32, x, top);
    ctx.closePath();
    ctx.fill();
  }
}

function drawJaggedBolt(ctx, x1, y1, x2, y2, seed, jitter, width, col) {
  ctx.strokeStyle = col;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  const segs = 7;
  for (let i = 1; i < segs; i++) {
    const u = i / segs;
    const px = x1 + (x2 - x1) * u + Math.sin(seed + i * 4.7) * jitter;
    const py = y1 + (y2 - y1) * u + Math.cos(seed + i * 3.3) * jitter * 0.6;
    ctx.lineTo(px, py);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/**
 * Render any of the 53 unique Signature / Domain VFX choreographies.
 * @param {import('./battleVfxEngine.js').BattleVfxEngine} eng
 */
export function drawSignatureVfx(eng, fx) {
  const { ctx } = eng;
  const { kind, pal, ax, ay, tx, ty, age, duration, scale = 1.25, seed = 1 } = fx;
  const t = Math.min(1, age / duration);
  const tr = Math.min(1, age / Math.max(0.01, fx.impactAt));
  const pT = Math.max(0, (age - fx.impactAt) / Math.max(0.01, duration - fx.impactAt));
  const fade = Math.max(0, 1 - Math.max(0, t - 0.72) / 0.28);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  switch (kind) {
    // 1. ECLIPSE FANG: Build the corona, snap the jaws at impact, then scatter embers.
    case 'eclipse_fang': {
      const sinceImpact = age - fx.impactAt;
      const charge = tr * tr;
      const release = Math.min(1, Math.max(0, sinceImpact / 0.28));
      const corona = Math.min(1, 1 - release);
      const sunY = ty - 26;
      const discRadius = (24 + charge * 12) * scale;

      if (corona > 0) {
        ctx.globalAlpha = (0.22 + charge * 0.5) * corona;
        eng._drawGlowOrb(tx, sunY, (43 + charge * 23) * scale, pal.glow, pal.mid, pal.dark);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#09090b';
        ctx.beginPath(); ctx.arc(tx, sunY, discRadius, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = pal.glow;
        ctx.lineWidth = (1 + charge * 2) * scale;
        ctx.beginPath(); ctx.arc(tx, sunY, discRadius + 2 * scale, 0, Math.PI * 2); ctx.stroke();

        ctx.globalAlpha = (0.48 + charge * 0.48) * corona;
        const gap = sinceImpact < 0 ? 72 - charge * 44 : 28 + release * 32;
        drawJawPair(ctx, tx, ty, gap * scale, scale, pal.core, pal.mid, 5);
      }

      if (sinceImpact >= 0 && sinceImpact < 0.48) {
        const pixel = Math.max(1, Math.round(2 * scale));
        const drift = (1 - Math.exp(-4 * sinceImpact)) / 4;
        const trailTime = Math.max(0, sinceImpact - 0.026);
        const trailDrift = (1 - Math.exp(-4 * trailTime)) / 4;
        const gravity = 315;
        for (let i = 0; i < 14; i++) {
          const angle = seed + i * Math.PI * 2 / 14 + Math.sin(seed + i * 4.13) * 0.18;
          const speed = 175 + (i * 47) % 210;
          const life = 0.18 + ((i * 83) % 300) / 1000;
          const cool = sinceImpact / life;
          if (cool >= 1) continue;

          const vx = Math.cos(angle) * speed;
          const vy = Math.sin(angle) * speed * 0.68 - 100;
          const originX = tx + Math.cos(angle) * 12 * scale;
          const originY = ty + Math.sin(angle) * 7 * scale;
          const x = Math.round((originX + vx * drift * scale) / pixel) * pixel;
          const y = Math.round((originY + (vy * drift + gravity * sinceImpact ** 2) * scale) / pixel) * pixel;
          const opacity = (1 - cool) ** 1.35;
          const size = i % 3 === 0 && cool < 0.46 ? 2 * pixel : pixel;

          const tailX = Math.round((originX + vx * trailDrift * scale) / pixel) * pixel;
          const tailY = Math.round((originY + (vy * trailDrift + gravity * trailTime ** 2) * scale) / pixel) * pixel;
          if (sinceImpact > 0.026 && (tailX !== x || tailY !== y)) {
            ctx.globalAlpha = opacity * 0.34;
            ctx.fillStyle = cool < 0.54 ? pal.mid : pal.dark;
            ctx.fillRect(tailX, tailY, pixel, pixel);
          }
          ctx.globalAlpha = opacity;
          ctx.fillStyle = cool < 0.2 ? pal.core : cool < 0.48 ? pal.glow : cool < 0.75 ? pal.mid : pal.dark;
          ctx.fillRect(x, y, size, size);
        }
      }
      break;
    }

    // 2. OCEAN BASTION: Armored sapphire shell runes + 3 rising tsunami pillars
    case 'ocean_bastion': {
      ctx.globalAlpha = fade;
      eng._drawMagicCircle(tx, ty + 34, 78 * scale, pal.glow, age * 4, fade, 0.38);
      for (let i = -1; i <= 1; i++) {
        const px = tx + i * 44 * scale;
        const h = (145 - Math.abs(i) * 28) * Math.sin(Math.min(1, t * 1.4) * Math.PI) * scale;
        const base = ty + 36;
        drawEnergyColumn(ctx, px, base - h, base, 19 * scale, Math.sin(age * 12 + i) * 17 * scale, pal);
        if (h > 28) {
          ctx.strokeStyle = pal.glow;
          ctx.lineWidth = 2 * scale;
          ctx.beginPath();
          ctx.ellipse(px, base - h * 0.2, 20 * scale, 6 * scale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      break;
    }

    // 3. SOVEREIGN GROVE: Spiraling world-tree roots + golden crown seal + emerald petals
    case 'sovereign_grove': {
      ctx.globalAlpha = fade;
      eng._drawMagicCircle(tx, ty + 38, 84 * scale, pal.mid, -age * 5, fade, 0.36);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + age * 4;
        const r = (54 - tr * 22) * scale;
        ctx.strokeStyle = i % 2 === 0 ? pal.mid : pal.glow;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tx + Math.cos(a) * r, ty + 44);
        ctx.quadraticCurveTo(tx + Math.cos(a + 1.2) * (r * 0.5), ty - 10, tx + Math.cos(a + 2.2) * 18, ty - 64 * tr);
        ctx.stroke();
      }
      if (fx.impacted) {
        drawStar(ctx, tx, ty - 48, 5, 28 * scale * fade, 12 * scale * fade, age * 2);
        ctx.fillStyle = pal.glow; ctx.fill();
      }
      break;
    }

    // 4. BLOODMOON HUNT: Giant crimson moon + 5 multi-angle feral claw slashes
    case 'bloodmoon_hunt': {
      ctx.globalAlpha = fade * 0.9;
      eng._drawGlowOrb(tx, ty - 46, 66 * scale, '#fda4af', pal.mid, pal.dark);
      const angles = [-0.7, 0.7, -0.2, 1.15, -1.25];
      angles.forEach((ang, idx) => {
        const st = Math.max(0, Math.min(1, (t - idx * 0.09) * 3.8));
        if (st <= 0 || st >= 1) return;
        eng._drawTaperedArc(tx, ty, (48 + idx * 8) * scale, ang - 0.9, ang - 0.9 + st * 1.9, 13 * scale, pal.core, pal.mid);
      });
      break;
    }

    // 5. DRACONIC THRONE: 4 magma pillars slamming sequentially around golden throne sigil
    case 'draconic_throne': {
      ctx.globalAlpha = fade;
      eng._drawMagicCircle(tx, ty + 36, 90 * scale, pal.glow, age * 3.5, fade, 0.38);
      for (let i = 0; i < 4; i++) {
        const u = Math.max(0, Math.min(1, (t - i * 0.08) * 2.8));
        if (u <= 0) continue;
        const px = tx + (i - 1.5) * 40 * scale;
        const topY = ty - 150 + (1 - u) * -80;
        const h = 190 * Math.sin(u * Math.PI * 0.85);
        drawEnergyColumn(ctx, px, topY, topY + h, 22 * scale * Math.sin(u * Math.PI * 0.83), Math.sin(age * 19 + i) * 12 * scale, pal);
      }
      break;
    }

    // 6. TEMPEST CROWN: Twin counter-rotating cyclones + floating jade-gold crown
    case 'tempest_crown': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 8; i++) {
        const ry = ty + 48 - i * 18 * scale;
        const rw = (22 + i * 10) * scale;
        const wobble = Math.sin(age * 14 + i) * 14;
        ctx.strokeStyle = i % 2 === 0 ? pal.core : pal.mid;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(tx + wobble, ry, rw, rw * 0.25, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = pal.glow; ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(tx - 34, ty - 68); ctx.lineTo(tx - 22, ty - 92); ctx.lineTo(tx, ty - 74);
      ctx.lineTo(tx + 22, ty - 92); ctx.lineTo(tx + 34, ty - 68); ctx.closePath(); ctx.stroke();
      break;
    }

    // 7. HIVE DOMINION: Hexagonal toxic grid + 9 converging stinger darts
    case 'hive_dominion': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 7; i++) {
        const hx = tx + (i === 0 ? 0 : Math.cos((i / 6) * Math.PI * 2) * 44);
        const hy = ty + (i === 0 ? 0 : Math.sin((i / 6) * Math.PI * 2) * 32);
        ctx.strokeStyle = i === 0 ? pal.glow : pal.mid;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const x = hx + Math.cos(a) * 20; const y = hy + Math.sin(a) * 18;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.stroke();
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + seed;
        const d = (1 - tr) * 120 * scale;
        const sx = tx + Math.cos(a) * d; const sy = ty + Math.sin(a) * d * 0.7;
        eng._drawGlowOrb(sx, sy, 9 * scale, pal.core, pal.mid, pal.glow);
      }
      break;
    }

    // 8. ABYSS MAELSTROM: Deep indigo vortex rings + bioluminescent spiral arms
    case 'abyss_maelstrom': {
      ctx.globalAlpha = fade;
      for (let r = 0; r < 6; r++) {
        const rad = (24 + r * 18) * scale;
        ctx.strokeStyle = r % 2 === 0 ? pal.glow : pal.mid;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(tx, ty + 24, rad, rad * 0.36, age * (r % 2 === 0 ? 5 : -5), 0, Math.PI * 1.45);
        ctx.stroke();
      }
      eng._drawGlowOrb(tx, ty, 54 * scale * fade, pal.core, pal.mid, pal.dark);
      break;
    }

    // 9. NECROPOLIS VEIL: 6 ghostly spirit orbs orbiting gothic runes
    case 'necropolis_veil': {
      ctx.globalAlpha = fade;
      eng._drawMagicCircle(tx, ty + 32, 86 * scale, pal.mid, -age * 4.5, fade, 0.40);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + age * 6;
        const r = (74 * (1 - pT * 0.5)) * scale;
        const wx = tx + Math.cos(a) * r;
        const wy = ty + Math.sin(a) * r * 0.55 - pT * 36;
        eng._drawGlowOrb(wx, wy, 15 * scale, pal.core, pal.glow, pal.dark);
      }
      break;
    }

    // 10. PERMAFROST PILLAR: Giant falling ice obelisk + 12 frost shards
    case 'permafrost_pillar': {
      ctx.globalAlpha = fade;
      const dropY = ty - 200 * (1 - tr);
      ctx.fillStyle = pal.mid;
      ctx.beginPath();
      ctx.moveTo(tx, dropY + 58 * scale);
      ctx.lineTo(tx - 34 * scale, dropY - 20 * scale);
      ctx.lineTo(tx - 18 * scale, dropY - 115 * scale);
      ctx.lineTo(tx + 18 * scale, dropY - 115 * scale);
      ctx.lineTo(tx + 34 * scale, dropY - 20 * scale);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = pal.core; ctx.lineWidth = 3; ctx.stroke();
      if (fx.impacted) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const d = (24 + pT * 95) * scale;
          drawStar(ctx, tx + Math.cos(a) * d, ty + Math.sin(a) * d * 0.65, 4, 14 * fade, 4 * fade, a);
          ctx.fillStyle = i % 2 === 0 ? pal.core : pal.glow; ctx.fill();
        }
      }
      break;
    }

    // 11. PLAGUE PILLAR: Toxic spore column + pulsing biohazard rings
    case 'plague_pillar': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 5; i++) {
        const ry = ty + 40 - ((age * 160 + i * 36) % 150);
        const rw = (34 + Math.sin(age * 8 + i) * 18) * scale;
        ctx.strokeStyle = i % 2 === 0 ? pal.glow : pal.mid;
        ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.ellipse(tx, ry, rw, rw * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      }
      eng._drawGlowOrb(tx, ty - 10, 58 * scale * fade, pal.core, pal.mid, pal.dark);
      break;
    }

    // 12. RADIANCE PILLAR: Heavenly golden cross + triple concentric halo beams
    case 'radiance_pillar': {
      ctx.globalAlpha = fade;
      const bw = 42 * scale * Math.sin(Math.min(1, t * 1.4) * Math.PI);
      drawEnergyColumn(ctx, tx, -32 * scale, ty + 48, bw, 0, pal);
      drawStar(ctx, tx, ty - 20, 4, 84 * scale * fade, Math.max(0.1, 8 * scale * fade), 0);
      ctx.fillStyle = pal.core; ctx.fill();
      for (let h = 0; h < 3; h++) {
        ctx.strokeStyle = h === 0 ? pal.core : pal.glow; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(tx, ty - 75 + h * 36, (52 - h * 10) * scale, 14, 0, 0, Math.PI * 2); ctx.stroke();
      }
      break;
    }

    // 13. OUROBOROS PILLAR: Coiling infinity-serpent emerald/gold ring + earth pillar
    case 'ouroboros_pillar': {
      ctx.globalAlpha = fade;
      ctx.strokeStyle = pal.glow; ctx.lineWidth = 8 * scale;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2 + age * 4;
        const x = tx + Math.sin(a) * 76 * scale;
        const y = ty + Math.sin(a * 2) * 30 * scale;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      eng._drawGlowOrb(tx, ty, 52 * scale * fade, pal.core, pal.mid, pal.dark);
      break;
    }

    // 14. UNBOUND DRAGONFIRE: Twin-helix crimson-gold beam + lava dome burst
    case 'unbound_dragonfire': {
      ctx.globalAlpha = fade;
      const ang = Math.atan2(ty - ay, tx - ax);
      const dist = Math.hypot(tx - ax, ty - ay) * Math.min(1, tr * 1.3);
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
      for (const sgn of [-1, 1]) {
        ctx.strokeStyle = sgn > 0 ? pal.mid : pal.glow; ctx.lineWidth = 9 * scale;
        ctx.beginPath();
        for (let x = 0; x <= dist; x += 14) {
          const y = Math.sin(x * 0.055 - age * 24) * 26 * sgn;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
      if (fx.impacted) eng._drawGlowOrb(tx, ty, (84 + pT * 52) * scale * fade, pal.core, pal.mid, pal.dark);
      break;
    }

    // 15. DIMENSIONAL RIFT: Jagged diagonal space tear + reality shards
    case 'dimensional_rift': {
      ctx.globalAlpha = fade;
      drawJaggedBolt(ctx, tx - 95 * scale, ty - 75 * scale, tx + 95 * scale, ty + 75 * scale, seed, 22, 16 * scale * fade, pal.dark);
      drawJaggedBolt(ctx, tx - 95 * scale, ty - 75 * scale, tx + 95 * scale, ty + 75 * scale, seed, 22, 7 * scale * fade, pal.mid);
      drawJaggedBolt(ctx, tx - 95 * scale, ty - 75 * scale, tx + 95 * scale, ty + 75 * scale, seed, 22, 3 * scale * fade, pal.core);
      if (fx.impacted) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + seed;
          const d = (20 + pT * 92) * scale;
          ctx.fillStyle = i % 2 === 0 ? pal.glow : pal.mid;
          ctx.fillRect(tx + Math.cos(a) * d - 6, ty + Math.sin(a) * d - 6, 12, 12);
        }
      }
      break;
    }

    // 16. PETRIFY QUAKE: Emerald-gold Gorgon gaze rings + erupting stone slabs
    case 'petrify_quake': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 0 ? pal.mid : pal.glow; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(tx, ty - 14, (32 + i * 24) * scale * tr, (16 + i * 10) * scale * tr, 0, 0, Math.PI * 2); ctx.stroke();
      }
      for (let i = -2; i <= 2; i++) {
        const lift = 1 - (1 - Math.min(1, Math.max(0, tr * 1.35 - Math.abs(i) * 0.14))) ** 3;
        const h = (88 - Math.abs(i) * 14) * lift * scale;
        const x = tx + i * 26 * scale;
        const y = ty + 46;
        const w = 12 * scale;
        ctx.fillStyle = pal.dark; ctx.strokeStyle = pal.mid; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - w, y); ctx.lineTo(x - w * 0.76, y - h * 0.62);
        ctx.lineTo(x + i * 3, y - h); ctx.lineTo(x + w * 0.68, y - h * 0.46);
        ctx.lineTo(x + w, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      break;
    }

    // 17. LEVIATHAN TRENCH: Pitch-blue sea abyss + vertical hydro-dragon eruption
    case 'leviathan_trench': {
      ctx.globalAlpha = fade;
      eng._drawMagicCircle(tx, ty + 44, 96 * scale, pal.glow, age * 6, fade, 0.34);
      const w = 52 * scale * Math.sin(Math.min(1, t * 1.4) * Math.PI);
      const base = ty + 46;
      for (let i = -1; i <= 1; i++) {
        const crest = (145 + (i === 0 ? 61 : 0)) * scale * Math.min(1, tr * 1.2);
        drawEnergyColumn(ctx, tx + i * w * 0.7, base - crest, base, w * (i === 0 ? 0.78 : 0.44), Math.sin(age * 12 + i * 1.8) * w * 0.4, pal);
      }
      break;
    }

    // 18. SKY ANNIHILATION: Golden valkyrie wings + 7 descending sky-lance beams
    case 'sky_annihilation': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 7; i++) {
        const u = Math.max(0, Math.min(1, (t - i * 0.05) * 3.2));
        if (u <= 0) continue;
        const lx = tx + (i - 3) * 26 * scale;
        ctx.strokeStyle = i % 2 === 0 ? pal.glow : pal.mid; ctx.lineWidth = 7 * fade;
        ctx.beginPath(); ctx.moveTo(lx - 45, 0); ctx.lineTo(lx, ty + 32 * u); ctx.stroke();
        ctx.strokeStyle = pal.core; ctx.lineWidth = 2.5 * fade; ctx.stroke();
      }
      break;
    }

    // 19. GENESIS OF VALDORIA: Full prismatic creation mandala + orbiting stars + white-gold pillar
    case 'genesis_valdoria': {
      ctx.globalAlpha = fade;
      const rainbow = ['#fde047', '#38bdf8', '#f472b6', '#4ade80', '#c084fc'];
      rainbow.forEach((col, i) => {
        eng._drawMagicCircle(tx, ty, (42 + i * 22) * scale, col, age * (i % 2 === 0 ? 4 : -4), fade * 0.85, 0.72);
      });
      const bw = 38 * scale * Math.sin(Math.min(1, t * 1.35) * Math.PI);
      drawEnergyColumn(ctx, tx, -28 * scale, ty + 55, bw, Math.sin(age * 7) * 6 * scale, pal);
      drawStar(ctx, tx, ty, 8, (92 * scale * fade), (28 * scale * fade), age * 3);
      ctx.fillStyle = pal.mid; ctx.fill();
      break;
    }

    // 20. SOLBOUND FANG: Chained solar wolf-fang lunge
    case 'solbound_fang': {
      ctx.globalAlpha = fade;
      drawJawPair(ctx, tx, ty, (48 - Math.sin(Math.min(1, t * 1.7) * Math.PI) * 42) * scale, scale * 0.95, pal.core, pal.glow, 4);
      eng._drawGlowOrb(tx, ty, 44 * scale * fade, pal.core, pal.mid, pal.dark);
      break;
    }

    // 21. TECTONIC SHELL: Spinning armored fortress shell slam
    case 'tectonic_shell': {
      ctx.globalAlpha = fade;
      const cx = ax + (tx - ax) * tr;
      const cy = ay + (ty - ay) * tr - Math.sin(tr * Math.PI) * 55;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(age * 16);
      drawStar(ctx, 0, 0, 6, 36 * scale, 26 * scale, 0);
      ctx.fillStyle = pal.mid; ctx.fill();
      ctx.strokeStyle = pal.core; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
      if (fx.impacted) eng._drawMagicCircle(tx, ty + 32, (52 + pT * 58) * scale, pal.glow, age * 4, fade, 0.38);
      break;
    }

    // 22. FOREST SOVEREIGN: Antlered emerald spirit glow + soul siphon streams
    case 'forest_sovereign': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 6; i++) {
        const u = Math.max(0, Math.min(1, pT * 1.5 - i * 0.08));
        const ox = tx + (ax - tx) * u;
        const oy = ty + (ay - ty) * u - Math.sin(u * Math.PI) * (42 + i * 9);
        eng._drawGlowOrb(ox, oy, 12 * scale, pal.core, pal.mid, pal.glow);
      }
      eng._drawMagicCircle(tx, ty + 32, 68 * scale, pal.mid, -age * 4, fade, 0.38);
      break;
    }

    // 23. AETHER PRISM: Crystal prism refracting 5 rainbow laser beams
    case 'aether_prism': {
      ctx.globalAlpha = fade;
      const mx = (ax + tx) * 0.5; const my = (ay + ty) * 0.5 - 38;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8 * scale * fade;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(mx, my); ctx.stroke();
      drawStar(ctx, mx, my, 4, 24 * scale, 10 * scale, age * 4);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      const cols = ['#ef4444', '#facc15', '#4ade80', '#38bdf8', '#c084fc'];
      cols.forEach((c, i) => {
        ctx.strokeStyle = c; ctx.lineWidth = 5 * scale * fade;
        ctx.beginPath(); ctx.moveTo(mx, my);
        ctx.quadraticCurveTo(mx + (tx - mx) * 0.5, my + (i - 2) * 28, tx, ty + (i - 2) * 6);
        ctx.stroke();
      });
      break;
    }

    // 24. CRYO AEGIS (Status): Rotating crystalline 6-petal frost barrier around caster
    case 'cryo_aegis': {
      ctx.globalAlpha = Math.sin(t * Math.PI);
      const r = (58 + t * 14) * scale;
      ctx.strokeStyle = pal.core; ctx.fillStyle = 'rgba(103,232,249,0.22)'; ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + age * 2.4;
        const x = tx + Math.cos(a) * r; const y = ty + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - age * 2.4;
        drawStar(ctx, tx + Math.cos(a) * r, ty + Math.sin(a) * r, 4, 12, 4, a);
        ctx.fillStyle = pal.core; ctx.fill();
      }
      break;
    }

    // 25. CHRONO REWIND (Status): Giant glowing golden clockface spinning backwards!
    case 'chrono_rewind': {
      ctx.globalAlpha = Math.sin(t * Math.PI);
      const r = 64 * scale;
      ctx.strokeStyle = pal.mid; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = pal.glow; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(tx, ty, r * 0.82, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(tx + Math.cos(a) * r * 0.82, ty + Math.sin(a) * r * 0.82);
        ctx.lineTo(tx + Math.cos(a) * r, ty + Math.sin(a) * r);
        ctx.stroke();
      }
      // Clock hands spinning counter-clockwise!
      const hAng = -age * 9;
      const mAng = -age * 22;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(hAng) * r * 0.5, ty + Math.sin(hAng) * r * 0.5); ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(mAng) * r * 0.76, ty + Math.sin(mAng) * r * 0.76); ctx.stroke();
      break;
    }

    // 26. POLARIS FLUX: Twin North/South magnetic poles arcing aurora bolts
    case 'polaris_flux': {
      ctx.globalAlpha = fade;
      eng._drawGlowOrb(tx - 68, ty, 24 * scale, '#ffffff', '#38bdf8', '#0284c7');
      eng._drawGlowOrb(tx + 68, ty, 24 * scale, '#ffffff', '#e879f9', '#c026d3');
      for (let i = -2; i <= 2; i++) {
        ctx.strokeStyle = i % 2 === 0 ? '#38bdf8' : '#fde047'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(tx - 68, ty);
        ctx.quadraticCurveTo(tx, ty + i * 32 + Math.sin(age * 20 + i) * 10, tx + 68, ty);
        ctx.stroke();
      }
      break;
    }

    // 27. SPIRAL MAELSTROM: Nautilus Fibonacci spiral vortex
    case 'spiral_maelstrom': {
      ctx.globalAlpha = fade;
      ctx.strokeStyle = pal.mid; ctx.lineWidth = 5 * scale;
      ctx.beginPath();
      for (let i = 0; i < 64; i++) {
        const a = i * 0.28 + age * 8;
        const r = i * 1.45 * scale * (1 - pT * 0.35);
        const x = tx + Math.cos(a) * r; const y = ty + Math.sin(a) * r * 0.68;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      eng._drawGlowOrb(tx, ty, 38 * scale * fade, pal.core, pal.glow, pal.dark);
      break;
    }

    // 28. RAPTOR FRENZY: Ultra-fast 6-hit emerald zigzag blitz slashes
    case 'raptor_frenzy': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 6; i++) {
        const u = Math.max(0, Math.min(1, (t - i * 0.08) * 4.5));
        if (u <= 0 || u >= 1) continue;
        const a = (i * 1.1) + 0.3;
        eng._drawTaperedArc(tx + Math.sin(i * 2) * 16, ty + Math.cos(i * 2) * 14, 54 * scale, a - 1, a + 1.2 * u, 11 * scale, pal.core, pal.mid);
      }
      break;
    }

    // 29. VOLCANIC BASTION: Falling magma-cracked meteor boulder + lava shockwave
    case 'volcanic_bastion': {
      ctx.globalAlpha = fade;
      const mx = tx - 140 * (1 - tr); const my = ty - 210 * (1 - tr);
      if (tr < 1) {
        eng._drawGlowOrb(mx, my, 46 * scale, pal.core, pal.mid, pal.dark);
      } else {
        eng._drawGlowOrb(tx, ty, (86 + pT * 36) * scale * fade, pal.core, pal.mid, pal.dark);
        eng._drawMagicCircle(tx, ty + 34, (48 + pT * 66) * scale, pal.glow, age * 3, fade, 0.36);
      }
      break;
    }

    // 30. VOLT HORN CHARGE: Electrified golden spear charge + shock-cone
    case 'volt_horn_charge': {
      ctx.globalAlpha = fade;
      const cx = ax + (tx - ax) * tr; const cy = ay + (ty - ay) * tr;
      drawJaggedBolt(ctx, ax, ay, cx, cy, seed + age * 30, 14, 6 * scale, pal.mid);
      drawJaggedBolt(ctx, ax, ay, cx, cy, seed + age * 30, 8, 2.5 * scale, pal.core);
      if (fx.impacted) {
        eng._drawGlowOrb(tx, ty, 78 * scale * fade, pal.core, pal.mid, pal.glow);
      }
      break;
    }

    // 31. SKY SOVEREIGN GALE: Iridescent feathered figure-8 wind ribbons
    case 'sky_sovereign_gale': {
      ctx.globalAlpha = fade;
      for (let k = 0; k < 2; k++) {
        ctx.strokeStyle = k === 0 ? pal.mid : pal.glow; ctx.lineWidth = 6 * scale;
        ctx.beginPath();
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * Math.PI * 2 + age * 7 + k * 1.5;
          const x = tx + Math.sin(a) * 82 * scale;
          const y = ty + Math.sin(a * 2) * 34 * scale;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }

    // 32. KRONOLOCH CRYO: 5 jagged abyssal icebergs erupting from below
    case 'kronoloch_cryo': {
      ctx.globalAlpha = fade;
      for (let i = -2; i <= 2; i++) {
        const px = tx + i * 28 * scale;
        const h = (118 - Math.abs(i) * 20) * Math.sin(Math.min(1, t * 1.5) * Math.PI) * scale;
        ctx.fillStyle = i % 2 === 0 ? pal.mid : pal.dark;
        ctx.beginPath(); ctx.moveTo(px - 16, ty + 46); ctx.lineTo(px, ty + 46 - h); ctx.lineTo(px + 16, ty + 46); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = pal.core; ctx.lineWidth = 2; ctx.stroke();
      }
      break;
    }

    // 33. CALAMITY JAWS: Colossal flaming T-Rex jaws snapping shut
    case 'calamity_jaws': {
      ctx.globalAlpha = fade;
      const clamp = Math.sin(Math.min(1, t * 1.6) * Math.PI);
      drawJawPair(ctx, tx, ty, (66 - clamp * 58) * scale, scale * 1.15, pal.core, pal.mid, 5);
      eng._drawGlowOrb(tx, ty, 64 * scale * clamp, pal.core, pal.glow, pal.dark);
      break;
    }

    // 34. ABYSSAL SPINE: Dark dorsal fin slicing + void-water uppercut eruption
    case 'abyssal_spine': {
      ctx.globalAlpha = fade;
      const sx = ax + (tx - ax) * tr; const sy = ty + 34;
      ctx.fillStyle = pal.mid;
      ctx.beginPath(); ctx.moveTo(sx - 24, sy); ctx.lineTo(sx + 16, sy - 42 * scale); ctx.lineTo(sx + 24, sy); ctx.closePath(); ctx.fill();
      if (fx.impacted) {
        eng._drawTaperedArc(tx, ty, 68 * scale, Math.PI * 0.7, -Math.PI * 0.5, 16 * scale, pal.core, pal.glow);
      }
      break;
    }

    // 35. CURSED IAIDO: Razor-thin crimson katana flash line across screen + delayed petal burst!
    case 'cursed_iaido': {
      ctx.globalAlpha = fade;
      if (t < 0.34) {
        const u = t / 0.34;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(tx - 150 * u, ty + 35 * u); ctx.lineTo(tx + 150 * u, ty - 35 * u); ctx.stroke();
      } else {
        ctx.strokeStyle = pal.mid; ctx.lineWidth = 14 * scale * fade;
        ctx.beginPath(); ctx.moveTo(tx - 170, ty + 40); ctx.lineTo(tx + 170, ty - 40); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4 * fade; ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + age * 2;
          const d = pT * 88 * scale;
          eng._drawGlowOrb(tx + Math.cos(a) * d, ty + Math.sin(a) * d * 0.6, 8 * fade, '#ffffff', pal.glow, pal.mid);
        }
      }
      break;
    }

    // 36. STARLIGHT SYMPHONY: Musical staff arcs + glowing star bursts
    case 'starlight_symphony': {
      ctx.globalAlpha = fade;
      for (let l = -1; l <= 1; l++) {
        ctx.strokeStyle = pal.glow; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ax, ay + l * 10);
        ctx.quadraticCurveTo((ax + tx) / 2, (ay + ty) / 2 - 55 + l * 12, tx, ty + l * 10);
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const u = Math.max(0, Math.min(1, t * 1.4 - i * 0.08));
        const sx = ax + (tx - ax) * u;
        const sy = ay + (ty - ay) * u - Math.sin(u * Math.PI) * 55 + Math.sin(i * 2.5) * 14;
        drawStar(ctx, sx, sy, 5, 14 * scale, 6 * scale, age * 5 + i);
        ctx.fillStyle = i % 2 === 0 ? pal.mid : pal.glow; ctx.fill();
      }
      break;
    }

    // 37. ECLIPSE JUDGMENT: Seal the target, align the eclipse, then drop twin pillars.
    case 'eclipse_judgment': {
      const sinceImpact = age - fx.impactAt;
      const charge = tr * tr * (3 - 2 * tr);
      const sunY = ty - 78 * scale;
      const sunR = (24 + 19 * charge) * scale;
      const eclipseAlpha = (0.36 + 0.64 * charge) * Math.max(0, 1 - Math.max(0, sinceImpact) / 0.36);
      const sealY = ty + 30 * scale;

      if (eclipseAlpha > 0) {
        eng._drawMagicCircle(tx, sealY, (42 + 38 * charge) * scale, pal.mid, age * 2, eclipseAlpha * 0.72, 0.31);
        ctx.globalAlpha = eclipseAlpha * 0.7;
        eng._drawGlowOrb(tx, sunY, sunR * 1.8, pal.glow, pal.mid, pal.dark);
        ctx.save();
        ctx.globalAlpha = eclipseAlpha;
        ctx.beginPath(); ctx.arc(tx, sunY, sunR, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = pal.glow;
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = pal.dark;
        ctx.beginPath(); ctx.arc(tx + (1 - charge) * sunR * 1.55, sunY, sunR - 2 * scale, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        // Broken solar halo stays local to the target rather than flashing the screen.
        ctx.globalAlpha = eclipseAlpha * (0.22 + 0.56 * charge);
        ctx.lineWidth = 1.7 * scale;
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4 - age * 0.9;
          const haloR = sunR + (7 + (i % 2) * 5) * scale;
          ctx.strokeStyle = i % 2 ? pal.mid : pal.glow;
          ctx.beginPath(); ctx.arc(tx, sunY, haloR, a, a + 0.48); ctx.stroke();
        }

        const flareX = tx - sunR * 0.7;
        ctx.globalAlpha = eclipseAlpha * charge;
        ctx.fillStyle = pal.core;
        drawStar(ctx, flareX, sunY + sunR * 0.7, 4, (11 + charge * 8) * scale, 2.5 * scale, 0);
        ctx.fill();
      }

      if (sinceImpact >= 0 && sinceImpact < 0.3) {
        const fall = Math.min(1, sinceImpact / 0.09);
        const pillarAlpha = 1 - Math.min(1, Math.max(0, (sinceImpact - 0.075) / 0.225));
        const top = sunY - 18 * scale + 28 * scale * fall;
        for (const side of [-1, 1]) {
          const x = tx + side * (37 + 10 * fall) * scale;
          const bottom = sealY + side * 9 * scale;
          const w = (21 - 12 * fall) * scale;
          ctx.globalAlpha = pillarAlpha * 0.76;
          ctx.fillStyle = side < 0 ? pal.mid : pal.glow;
          ctx.beginPath();
          ctx.moveTo(x - w * 0.28, top);
          ctx.lineTo(x + w * 0.28, top);
          ctx.lineTo(x + w, bottom - 10 * scale);
          ctx.lineTo(x + w, bottom - 2 * scale);
          ctx.lineTo(x, bottom + 4 * scale);
          ctx.lineTo(x - w, bottom - 2 * scale);
          ctx.lineTo(x - w, bottom - 10 * scale);
          ctx.closePath(); ctx.fill();
          ctx.globalAlpha = pillarAlpha * 0.44;
          ctx.strokeStyle = side < 0 ? '#c084fc' : '#fbbf24';
          ctx.lineWidth = 4 * scale;
          ctx.stroke();
          ctx.globalAlpha = pillarAlpha * 0.9;
          ctx.strokeStyle = side < 0 ? '#e9d5ff' : pal.core;
          ctx.lineWidth = Math.max(1, 5 * scale * (1 - fall * 0.7));
          ctx.beginPath(); ctx.moveTo(x, top + 8 * scale); ctx.lineTo(x, bottom); ctx.stroke();
        }
      }

      // Two shallow ground ripples keep the center and damage text readable.
      for (let i = 0; i < 2; i++) {
        const u = (sinceImpact - i * 0.07) / 0.46;
        if (u < 0 || u >= 1) continue;
        const r = (29 + (1 - (1 - u) ** 2) * (i ? 106 : 121)) * scale;
        ctx.globalAlpha = (i ? 0.54 : 0.84) * (1 - u) ** 1.3;
        ctx.strokeStyle = i ? pal.mid : pal.glow;
        ctx.lineWidth = (1 + 3 * (1 - u)) * scale;
        ctx.beginPath(); ctx.ellipse(tx, sealY, r, r * 0.25, 0, 0, Math.PI * 2); ctx.stroke();
      }

      if (sinceImpact >= 0 && sinceImpact < 0.49) {
        const px = Math.max(1, Math.round(2 * scale));
        for (let i = 0; i < 24; i++) {
          const life = 0.21 + ((i * 43) % 270) / 1000;
          const u = sinceImpact / life;
          if (u >= 1) continue;
          const a = seed + i * 2.4;
          const x = tx + (Math.cos(a) * (24 + u * (38 + (i % 5) * 9))) * scale;
          const y = sealY + (Math.sin(a) * 13 - Math.sin(u * Math.PI) * (14 + (i % 4) * 12)) * scale;
          ctx.globalAlpha = (1 - u) ** 1.2 * 0.84;
          ctx.fillStyle = i % 3 === 0 ? pal.mid : u < 0.36 ? pal.core : pal.glow;
          ctx.fillRect(Math.round(x / px) * px, Math.round(y / px) * px, i % 4 === 0 && u < 0.4 ? 2 * px : px, px);
        }
      }
      break;
    }

    // 38. ETERNITY RIFT: Rotating hourglass void portal + chronal laser rain
    case 'eternity_rift': {
      ctx.globalAlpha = fade;
      ctx.strokeStyle = pal.glow; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(tx - 34, ty - 78); ctx.lineTo(tx + 34, ty - 78); ctx.lineTo(tx - 34, ty - 18); ctx.lineTo(tx + 34, ty - 18); ctx.closePath(); ctx.stroke();
      for (let i = -2; i <= 2; i++) {
        ctx.strokeStyle = i % 2 === 0 ? pal.core : pal.mid; ctx.lineWidth = 4 * fade;
        ctx.beginPath(); ctx.moveTo(tx + i * 16, ty - 18); ctx.lineTo(tx + i * 24, ty + 48 * tr); ctx.stroke();
      }
      break;
    }

    // 39. RADIANT FROSTFANG: Prismatic diamond-ice jaws + rainbow frost shards
    case 'radiant_frostfang': {
      ctx.globalAlpha = fade;
      const clamp = Math.sin(Math.min(1, t * 1.65) * Math.PI);
      drawJawPair(ctx, tx, ty, (52 - clamp * 44) * scale, scale, pal.core, pal.mid, 5);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + age * 4;
        const d = (20 + pT * 74) * scale;
        drawStar(ctx, tx + Math.cos(a) * d, ty + Math.sin(a) * d * 0.65, 4, 12, 4, a);
        ctx.fillStyle = i % 2 === 0 ? pal.mid : pal.glow; ctx.fill();
      }
      break;
    }

    // 40. PLAGUE WINGS: Giant spectral moth wings + swirling toxic dust wave
    case 'plague_wings': {
      ctx.globalAlpha = fade;
      const flap = Math.sin(age * 18) * 18;
      for (const sgn of [-1, 1]) {
        ctx.fillStyle = pal.mid;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(ax + sgn * 72, ay - 62 + flap, ax + sgn * 84, ay - 8 + flap);
        ctx.quadraticCurveTo(ax + sgn * 48, ay + 28, ax, ay + 8);
        ctx.closePath(); ctx.fill();
      }
      const wx = ax + (tx - ax) * tr; const wy = ay + (ty - ay) * tr;
      eng._drawGlowOrb(wx, wy, 56 * scale * fade, pal.core, pal.mid, pal.glow);
      break;
    }

    // 41. SOLAR CORONA: Blazing golden sun-crown + 12 scorching flare arcs
    case 'solar_corona': {
      ctx.globalAlpha = fade;
      eng._drawGlowOrb(tx, ty - 12, 62 * scale * fade, pal.core, pal.mid, pal.dark);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + age * 2.5;
        ctx.strokeStyle = i % 2 === 0 ? pal.glow : pal.mid; ctx.lineWidth = 4 * fade;
        ctx.beginPath();
        ctx.moveTo(tx + Math.cos(a) * 28, ty - 12 + Math.sin(a) * 28);
        ctx.lineTo(tx + Math.cos(a) * (92 * scale), ty - 12 + Math.sin(a) * (66 * scale));
        ctx.stroke();
      }
      break;
    }

    // 42. OUROBOROS JAW: Coiling sea-serpent jaws biting in circular crush
    case 'ouroboros_jaw': {
      ctx.globalAlpha = fade;
      eng._drawMagicCircle(tx, ty, 64 * scale, pal.mid, age * 7, fade, 0.78);
      const clamp = Math.sin(Math.min(1, t * 1.65) * Math.PI);
      drawJawPair(ctx, tx, ty, (54 - clamp * 46) * scale, scale, pal.core, pal.glow, 4);
      break;
    }

    // 43. FIMBUL FANG: Frozen shadow-wolf spectral fangs + howling blizzard mist
    case 'fimbul_fang': {
      ctx.globalAlpha = fade;
      const clamp = Math.sin(Math.min(1, t * 1.65) * Math.PI);
      drawJawPair(ctx, tx, ty, (56 - clamp * 48) * scale, scale * 1.05, pal.core, pal.mid, 5);
      for (let i = 0; i < 5; i++) {
        const rx = tx - 80 + ((age * 320 + i * 38) % 160);
        ctx.strokeStyle = pal.glow; ctx.lineWidth = 3 * fade;
        ctx.beginPath(); ctx.moveTo(rx, ty - 40 + i * 16); ctx.lineTo(rx + 42, ty - 30 + i * 16); ctx.stroke();
      }
      break;
    }

    // 44. ABYSSAL VOLTAGE: 4 jagged void-violet & gold lightning bolts simultaneously
    case 'abyssal_voltage': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 4; i++) {
        const sx = tx + (i - 1.5) * 58;
        drawJaggedBolt(ctx, sx, 0, tx, ty, seed + i * 13 + Math.floor(age * 24), 20, 8 * fade, i % 2 === 0 ? pal.mid : pal.glow);
        drawJaggedBolt(ctx, sx, 0, tx, ty, seed + i * 13 + Math.floor(age * 24), 12, 3 * fade, pal.core);
      }
      break;
    }

    // 45. GORGON QUAKE: Twin colossal ivory-gold tusks thrusting up + stone shockwaves
    case 'gorgon_quake': {
      ctx.globalAlpha = fade;
      const thrust = Math.sin(Math.min(1, t * 1.5) * Math.PI);
      for (const sgn of [-1, 1]) {
        ctx.fillStyle = pal.core; ctx.strokeStyle = pal.mid; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tx + sgn * 48, ty + 48);
        ctx.quadraticCurveTo(tx + sgn * 56, ty - 16 * thrust, tx + sgn * 10, ty - 68 * thrust * scale);
        ctx.quadraticCurveTo(tx + sgn * 28, ty + 6, tx + sgn * 24, ty + 48);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      break;
    }

    // 46. TIDAL OBLIVION: Midnight tidal wave with glowing cyan foam crest
    case 'tidal_oblivion': {
      ctx.globalAlpha = fade;
      const wx = ax + (tx - ax + 60) * tr;
      ctx.fillStyle = pal.dark;
      ctx.beginPath(); ctx.arc(wx, ty + 34, 82 * scale, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = pal.core; ctx.lineWidth = 8 * scale;
      ctx.beginPath(); ctx.arc(wx, ty + 34, 82 * scale, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      break;
    }

    // 47. VALKYRIE DIVE: Angelic lightning-feathered sky dive + electric impact cross
    case 'valkyrie_dive': {
      ctx.globalAlpha = fade;
      const sx = tx - 160; const sy = 0;
      const cx = sx + (tx - sx) * tr; const cy = sy + (ty - sy) * tr;
      ctx.strokeStyle = pal.mid; ctx.lineWidth = 14 * scale * fade;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(cx, cy); ctx.stroke();
      ctx.strokeStyle = pal.core; ctx.lineWidth = 5 * fade; ctx.stroke();
      if (fx.impacted) {
        ctx.fillStyle = pal.glow;
        ctx.fillRect(tx - 78 * scale, ty - 6, 156 * scale, 12 * fade);
        ctx.fillRect(tx - 6, ty - 78 * scale, 12 * fade, 156 * scale);
      }
      break;
    }

    // 48. ASTRAL OMEN: 7-star constellation connecting & firing zodiac beams
    case 'astral_omen': {
      ctx.globalAlpha = fade;
      const pts = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 - Math.PI / 2 + age * 0.8;
        pts.push([tx + Math.cos(a) * 82 * scale, ty - 14 + Math.sin(a) * 58 * scale]);
      }
      ctx.strokeStyle = pal.mid; ctx.lineWidth = 2.5;
      ctx.beginPath();
      pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.closePath(); ctx.stroke();
      pts.forEach(([x, y], i) => {
        drawStar(ctx, x, y, 4, 10, 4, age * 3 + i);
        ctx.fillStyle = pal.glow; ctx.fill();
        if (fx.impacted) {
          ctx.strokeStyle = pal.core; ctx.lineWidth = 2.5 * fade;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke();
        }
      });
      break;
    }

    // 49. TRI-CORE FLARE: 3 mechanical plasma cores firing triple converging beams!
    case 'tri_core_flare': {
      ctx.globalAlpha = fade;
      const offsets = [-34, 0, 34];
      const cols = ['#ef4444', '#facc15', '#38bdf8'];
      offsets.forEach((oy, i) => {
        eng._drawGlowOrb(ax + 12, ay + oy, 16 * scale, '#ffffff', cols[i], pal.dark);
        ctx.strokeStyle = cols[i]; ctx.lineWidth = 10 * scale * fade;
        ctx.beginPath(); ctx.moveTo(ax + 12, ay + oy); ctx.lineTo(ax + (tx - ax) * tr, ay + oy + (ty - ay - oy) * tr); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5 * fade; ctx.stroke();
      });
      if (fx.impacted) eng._drawGlowOrb(tx, ty, 78 * scale * fade, '#ffffff', pal.mid, pal.dark);
      break;
    }

    // 50. DREADNOUGHT SALVO: 6 sequential battleship artillery blasts raining diagonally!
    case 'dreadnought_salvo': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 6; i++) {
        const u = Math.max(0, Math.min(1, (t - i * 0.08) * 3.0));
        if (u <= 0) continue;
        const ox = tx + ((i % 3) - 1) * 44; const oy = ty + (Math.floor(i / 3) - 0.5) * 32;
        if (u < 0.45) {
          const v = u / 0.45;
          ctx.strokeStyle = pal.mid; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(ox - 120 * (1 - v), oy - 160 * (1 - v)); ctx.lineTo(ox, oy); ctx.stroke();
        } else {
          const b = (u - 0.45) / 0.55;
          eng._drawGlowOrb(ox, oy, (44 * Math.sin(b * Math.PI)) * scale, pal.core, pal.mid, pal.dark);
        }
      }
      break;
    }

    // 51. EXCALIBUR SOUL: Giant radiant golden broadsword materializing & cleaving straight down!
    case 'excalibur_soul': {
      ctx.globalAlpha = fade;
      const drop = Math.min(1, t * 2.2);
      const sy = ty - 140 + drop * 115;
      // Golden blade
      ctx.fillStyle = pal.mid;
      ctx.beginPath(); ctx.moveTo(tx - 16 * scale, sy - 90 * scale); ctx.lineTo(tx + 16 * scale, sy - 90 * scale);
      ctx.lineTo(tx + 12 * scale, sy + 28 * scale); ctx.lineTo(tx, sy + 56 * scale); ctx.lineTo(tx - 12 * scale, sy + 28 * scale); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(tx - 4 * scale, sy - 86 * scale, 8 * scale, 126 * scale);
      // Crossguard & hilt
      ctx.fillStyle = pal.glow; ctx.fillRect(tx - 38 * scale, sy - 96 * scale, 76 * scale, 12 * scale);
      ctx.fillRect(tx - 6 * scale, sy - 124 * scale, 12 * scale, 30 * scale);
      if (fx.impacted) {
        drawEnergyColumn(ctx, tx, -20 * scale, ty + 64, 19 * scale * fade, 0, pal);
      }
      break;
    }

    // 52. NINE-TAIL ASTRAL FIRE: 9 foxfire spirit-orbs fanning out then converging on target!
    case 'nine_tail_fire': {
      ctx.globalAlpha = fade;
      for (let i = 0; i < 9; i++) {
        const fanAng = ((i - 4) / 4) * 1.15;
        const fanX = ax + Math.cos(fanAng - Math.PI / 2) * 72;
        const fanY = ay - 22 + Math.sin(fanAng - Math.PI / 2) * 58;
        const u = Math.max(0, Math.min(1, (t - 0.14 - Math.abs(i - 4) * 0.03) * 2.4));
        const ox = fanX + (tx - fanX) * u;
        const oy = fanY + (ty - fanY) * u - Math.sin(u * Math.PI) * 34;
        eng._drawGlowOrb(ox, oy, (15 + (u >= 1 ? 14 * fade : 0)) * scale, pal.core, i % 2 === 0 ? pal.mid : pal.glow, pal.dark);
      }
      break;
    }

    // 53. SERAPHIC TOLL (Status): Giant glowing golden celestial bell + 3 expanding sound waves!
    case 'seraphic_toll': {
      ctx.globalAlpha = Math.sin(t * Math.PI);
      const sway = Math.sin(age * 16) * 0.16;
      ctx.save(); ctx.translate(tx, ty - 54); ctx.rotate(sway);
      ctx.fillStyle = pal.mid; ctx.strokeStyle = pal.core; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-16, -24); ctx.quadraticCurveTo(-24, 14, -34, 24);
      ctx.lineTo(34, 24); ctx.quadraticCurveTo(24, 14, 16, -24);
      ctx.quadraticCurveTo(0, -36, -16, -24); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = pal.core; ctx.beginPath(); ctx.arc(0, 26, 7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      for (let r = 0; r < 3; r++) {
        const u = (age * 1.5 + r * 0.33) % 1;
        ctx.strokeStyle = r % 2 === 0 ? pal.mid : pal.glow; ctx.lineWidth = 3.5 * (1 - u);
        ctx.beginPath(); ctx.ellipse(tx, ty - 26, (28 + u * 96) * scale, (14 + u * 44) * scale, 0, 0, Math.PI * 2); ctx.stroke();
      }
      break;
    }

    default:
      eng._drawGlowOrb(tx, ty, 64 * scale * fade, pal.core, pal.mid, pal.dark);
  }

  ctx.restore();
}
