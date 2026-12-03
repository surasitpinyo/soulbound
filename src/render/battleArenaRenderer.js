// SOULBOUND — Zone-Matched 16-Bit Dark-Fantasy JRPG Battle Arena Renderer
// Maps all 30 Valdoria zones to painted 16-bit fantasy battle backdrops + dynamic Day/Night atmosphere,
// volumetric light shafts, floating biome particles, and sleek grounded arcane battle rings.

const ZONE_BG_MAP = {
  // 1. Mistwood Ancient Forest Clearing
  zone_border_town:             'bg_mistwood_forest.jpg',
  zone_mistwood_outskirts:      'bg_mistwood_forest.jpg',
  zone_mistwood_meadow:         'bg_mistwood_forest.jpg',
  zone_mistwood_depths:         'bg_mistwood_forest.jpg',

  // 2. Silver River Gorge & Mystic Waterfalls
  zone_silver_river:            'bg_silver_river.jpg',
  zone_silver_falls_basin:      'bg_silver_river.jpg',
  zone_western_port:            'bg_silver_river.jpg',
  zone_deep_coral_trench:       'bg_silver_river.jpg',
  zone_abyssal_caverns:         'bg_silver_river.jpg',

  // 3. Iron Empire Volcanic Highlands & Forge Citadel
  zone_iron_highlands:          'bg_iron_highlands.jpg',
  zone_iron_caldera:            'bg_iron_highlands.jpg',

  // 4. Solar Plains & Radiant Cathedral Cliffs
  zone_solar_plains:            'bg_solar_plains.jpg',
  zone_zephyr_sun_cliffs:       'bg_solar_plains.jpg',
  zone_sunfire_sanctum:         'bg_solar_plains.jpg',

  // 5. Sacred Covenant Bioluminescent Woods & Lush Wilds
  zone_sacred_covenant_woods:   'bg_sacred_woods.jpg',
  zone_luminous_spore_glade:    'bg_sacred_woods.jpg',
  zone_uncharted_wilds:         'bg_sacred_woods.jpg',
  zone_valdoria_safari_isle:    'bg_sacred_woods.jpg',

  // 6. Frost Pillar Glacier Valley & Aurora
  zone_frost_pillar_valley:     'bg_frost_glacier.jpg',
  zone_glacier_crystal_shelf:   'bg_frost_glacier.jpg',

  // 7. Obsidian Desert, Ancients Necropolis & Cursed Mire
  zone_obsidian_desert:         'bg_obsidian_desert.jpg',
  zone_scorpion_oasis_canyon:   'bg_obsidian_desert.jpg',
  zone_ancients_necropolis:     'bg_obsidian_desert.jpg',
  zone_nocturne_mire:           'bg_obsidian_desert.jpg',
  zone_eclipse_willow_fen:      'bg_obsidian_desert.jpg',

  // 8. Abyssal Dimensional Rift & Celestial Moon Summit
  zone_monolith_3_spire:        'bg_abyssal_rift.jpg',
  zone_abyssal_spire_rim:       'bg_abyssal_rift.jpg',
  zone_core_chasm:              'bg_abyssal_rift.jpg',
  zone_dimensional_rift_depths: 'bg_abyssal_rift.jpg',
  zone_forgotten_moon_tower:    'bg_abyssal_rift.jpg',
};

const bgImageCache = new Map();

function resolveBackdropFile(cfg) {
  if (!cfg) return 'bg_mistwood_forest.jpg';
  if (cfg.zone_id && ZONE_BG_MAP[cfg.zone_id]) return ZONE_BG_MAP[cfg.zone_id];
  const st = cfg.horizon_style || cfg.biome_theme || '';
  if (st.includes('water') || st.includes('river') || st.includes('harbor') || st.includes('cavern')) return 'bg_silver_river.jpg';
  if (st.includes('iron') || st.includes('volcan')) return 'bg_iron_highlands.jpg';
  if (st.includes('solar') || st.includes('cathedral')) return 'bg_solar_plains.jpg';
  if (st.includes('sacred') || st.includes('jungle')) return 'bg_sacred_woods.jpg';
  if (st.includes('glacier') || st.includes('frost')) return 'bg_frost_glacier.jpg';
  if (st.includes('obsidian') || st.includes('necropolis') || st.includes('mire')) return 'bg_obsidian_desert.jpg';
  if (st.includes('rift') || st.includes('moon') || st.includes('monolith')) return 'bg_abyssal_rift.jpg';
  return 'bg_mistwood_forest.jpg';
}

function getArenaBgImage(cfg) {
  const file = resolveBackdropFile(cfg);
  const path = `assets/backgrounds/battle/${file}`;
  if (bgImageCache.has(path)) {
    const im = bgImageCache.get(path);
    return (im && im.complete && im.naturalWidth > 0) ? im : null;
  }
  const im = new Image();
  im.src = path;
  bgImageCache.set(path, im);
  return null;
}

/** Pre-warm the fantasy battle backdrop during the intro cutscene so it displays on Frame 1! */
export function preloadBattleArenaBg(arena) {
  getArenaBgImage(arena);
}

export function renderBattleArena(ctx, width, height, arena, timeSec = 0, opts = {}) {
  const cfg = arena || {
    sky: ['#0b1120', '#172038', '#0f172a'],
    horizon_style: 'pine_forest',
    ground_color: '#1e293b',
    ground_accent: '#334155',
    platform_color: '#1e293b',
    platform_border: '#64748b',
    ambient_particles: 'mist',
    ambient_color: '#cbd5e1',
    time_of_day: 'Day',
  };

  const bgImg = opts.bgImage || getArenaBgImage(cfg);
  const horizonY = Math.round(height * 0.58);

  // 1. Painted 16-bit Fantasy Battle Arena Artwork (cover-fit with ultra-subtle breathing motion!)
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    const pad = 10;
    const scale = Math.max((width + pad * 2) / bgImg.naturalWidth, (height + pad * 2) / bgImg.naturalHeight);
    const dw = bgImg.naturalWidth * scale;
    const dh = bgImg.naturalHeight * scale;
    const swayX = Math.sin(timeSec * 0.45) * 4;
    const ox = (width - dw) / 2 + swayX;
    const oy = (height - dh) * 0.56;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bgImg, Math.round(ox), Math.round(oy), Math.round(dw), Math.round(dh));
    ctx.restore();

    // Dynamic Day / Night / Midnight lighting atmosphere overlay
    const isNight = cfg.time_of_day === 'Night' || cfg.time_of_day === 'Midnight';
    if (isNight) {
      ctx.save();
      ctx.fillStyle = cfg.time_of_day === 'Midnight' ? 'rgba(6, 10, 34, 0.44)' : 'rgba(9, 16, 42, 0.30)';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else {
      // Soft fantasy atmospheric sunbeams from upper-left
      ctx.save();
      const rayGrad = ctx.createLinearGradient(0, 0, width * 0.55, height * 0.72);
      rayGrad.addColorStop(0, 'rgba(254, 243, 199, 0.14)');
      rayGrad.addColorStop(0.6, 'rgba(254, 243, 199, 0.03)');
      rayGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rayGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Subtle cinematic edge vignette so monster sprites & HUD pop cleanly!
    ctx.save();
    const vig = ctx.createRadialGradient(width * 0.5, height * 0.52, width * 0.24, width * 0.5, height * 0.52, width * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4,8,18,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else {
    // Crisp fallback while artwork loads
    const skyColors = cfg.sky || cfg.sky_day || ['#0b1120', '#172038', '#0f172a'];
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, skyColors[0]);
    skyGrad.addColorStop(0.55, skyColors[1] || skyColors[0]);
    skyGrad.addColorStop(1, skyColors[2] || skyColors[1] || skyColors[0]);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY);

    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    floorGrad.addColorStop(0, cfg.ground_accent || '#334155');
    floorGrad.addColorStop(1, cfg.ground_color || '#0f172a');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);
  }

  // 2. Ambient Fantasy Particles (fireflies, snow, embers, mist, mana motes, petals, ripples)
  _drawAmbientParticles(ctx, width, height, cfg.ambient_particles, cfg.ambient_color, timeSec);

  // 3. Grounded Translucent Arcane Battle Rings & Contact Shadows (blends naturally into painted floor!)
  const ePos = opts.enemyPos || { x: width * 0.74, y: height * 0.56 };
  const pPos = opts.playerPos || { x: width * 0.26, y: height * 0.84 };
  _drawGroundedRing(ctx, ePos.x, ePos.y, 108, 24, cfg.platform_border || '#93c5fd', timeSec, cfg.encounter_method);
  _drawGroundedRing(ctx, pPos.x, pPos.y, 126, 28, cfg.platform_border || '#fde047', timeSec + 1.4, cfg.encounter_method);
}

function _drawAmbientParticles(ctx, width, height, kind, color, t) {
  if (!kind || kind === 'none') return;
  ctx.save();
  const baseCol = color || '#e2e8f0';
  if (kind === 'lightning') {
    const flash = t % 4;
    if (flash < 0.20) {
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.65 * (1 - flash / 0.20);
      const x = width * 0.68;
      const y = height * 0.30;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 18, y * 0.52);
      ctx.lineTo(x + 2, y * 0.43);
      ctx.lineTo(x - 26, y);
      ctx.stroke();
    }
  } else if (kind === 'mist') {
    for (let i = 0; i < 6; i++) {
      const mx = ((t * 16 + i * 190) % (width + 260)) - 130;
      const my = height * 0.44 + (i % 3) * 34;
      const mg = ctx.createRadialGradient(mx + 90, my, 10, mx + 90, my, 110);
      mg.addColorStop(0, 'rgba(226,232,240,0.16)');
      mg.addColorStop(1, 'rgba(226,232,240,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(mx - 20, my - 35, 220, 70);
    }
    // Also add a few magical floating forest dust motes!
    ctx.fillStyle = '#fef9c3';
    for (let i = 0; i < 14; i++) {
      ctx.globalAlpha = 0.25 + Math.abs(Math.sin(t * 2.2 + i)) * 0.45;
      const px = ((i * 83 + Math.sin(t * 1.1 + i) * 24) % width + width) % width;
      const py = (height - ((t * (14 + (i % 3) * 6) + i * 41) % height));
      ctx.fillRect(Math.round(px), Math.round(py), 3, 3);
    }
  } else {
    ctx.fillStyle = baseCol;
    for (let i = 0; i < 26; i++) {
      const falling = (kind === 'snow' || kind === 'water_droplets' || kind === 'ash' || kind === 'petals');
      const px = ((i * 67 + Math.sin(t * 1.6 + i) * 22 + (falling ? t * 14 : 0)) % width + width) % width;
      const py = falling
        ? ((t * (36 + (i % 4) * 14) + i * 53) % height)
        : (height - ((t * (24 + (i % 3) * 12) + i * 47) % height));
      ctx.globalAlpha = 0.35 + Math.abs(Math.sin(t * 2.8 + i)) * 0.55;
      const sz = (kind === 'void_runes' || kind === 'fireflies' || kind === 'spores') ? 4 : 3;
      ctx.fillRect(Math.round(px / 2) * 2, Math.round(py / 2) * 2, sz, sz);
    }
  }
  ctx.restore();
}

function _drawGroundedRing(ctx, cx, cy, rx, ry, accentColor, t, method) {
  ctx.save();
  // Soft realistic ground contact shadow under combatant
  const sh = ctx.createRadialGradient(cx, cy, rx * 0.15, cx, cy, rx);
  sh.addColorStop(0, 'rgba(4, 8, 18, 0.58)');
  sh.addColorStop(0.75, 'rgba(4, 8, 18, 0.26)');
  sh.addColorStop(1, 'rgba(4, 8, 18, 0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.06, ry * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle glowing fantasy battle circle / water ripple rim
  const isWater = method && (method.startsWith('water') || method.startsWith('fishing'));
  const pulse = 0.26 + Math.sin(t * 3.0) * 0.10;
  ctx.globalAlpha = isWater ? 0.50 : pulse;
  ctx.strokeStyle = isWater ? '#7dd3fc' : (accentColor || '#fde047');
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.88, ry * 0.84, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = (isWater ? 0.32 : pulse * 0.65);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.62, ry * 0.58, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
