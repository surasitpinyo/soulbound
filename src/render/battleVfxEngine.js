// SOULBOUND — High-Impact 60 FPS Dark-Fantasy JRPG Battle VFX Engine
// Features: Caster Magic Charge Circles, Additive Luminescent Glow, Tapered Anime Blade Arcs,
// Branching Lightning, Spiraling Inferno/Tidal/Cyclone/Void/Celestial Spells, Expanding Shockwaves,
// Ultimate Power Scaling (power >= 85), Support/Buff Auras, Capture Relic Sequence & Camera Shake.

import { SIGNATURE_VFX_CONFIG, drawSignatureVfx } from './signatureVfx.js';
import { drawElementalAccent, skillVfxPower } from './elementalSkillVfx.js';

const isBespokeEclipse = kind => kind === 'eclipse_fang' || kind === 'eclipse_judgment';

export const ELEMENT_PALETTES = {
  Fire:      { core: '#fffbeb', mid: '#fb923c', dark: '#dc2626', glow: '#f97316', label: '🔥 Fire — เสาเพลิงสุริยคราส' },
  Water:     { core: '#f0f9ff', mid: '#38bdf8', dark: '#0369a1', glow: '#0ea5e9', label: '💧 Water — คลื่นสมุทรถล่ม' },
  Plant:     { core: '#f0fdf4', mid: '#4ade80', dark: '#15803d', glow: '#22c55e', label: '🌿 Plant — พายุใบมีดมรกต' },
  Earth:     { core: '#fef3c7', mid: '#f59e0b', dark: '#78350f', glow: '#d97706', label: '🪨 Earth — ศิลาพิภพทลาย' },
  Wind:      { core: '#ecfdf5', mid: '#6ee7b7', dark: '#0f766e', glow: '#2dd4bf', label: '🌪️ Wind — คมมีดวายุคลั่ง' },
  Lightning: { core: '#ffffff', mid: '#fde047', dark: '#ca8a04', glow: '#38bdf8', label: '⚡ Lightning — อัสนีฟาดฟ้า' },
  Ice:       { core: '#f8fafc', mid: '#67e8f9', dark: '#0e7490', glow: '#22d3ee', label: '❄️ Ice — หอกผลึกเยือกแข็ง' },
  Poison:    { core: '#faf5ff', mid: '#c084fc', dark: '#6b21a8', glow: '#4ade80', label: '☠️ Poison — พิษกรดมรณะ' },
  Dark:      { core: '#f5d0fe', mid: '#a855f7', dark: '#3b0764', glow: '#e11d48', label: '🌑 Dark — กรงเล็บเงาอเวจี' },
  Light:     { core: '#ffffff', mid: '#fde047', dark: '#d97706', glow: '#fef08a', label: '✨ Light — ลำแสงพิพากษา' },
  Neutral:   { core: '#ffffff', mid: '#fde047', dark: '#f97316', glow: '#fb923c', label: '⚔️ Physical — คมดาบไร้ธาตุ' },
};

export class BattleVfxEngine {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.pxSize = opts.pxSize || 4;
    this.particles = [];
    this.shockwaves = [];
    this.effects = [];
    this.floaters = [];
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.flashAlpha = 0;
    this.flashColor = '#ffffff';
    this.cinematicDim = 0;
    this.domainTheme = null;
    this.domainAlpha = 0;
    this.onSfx = opts.onSfx || null;
  }

  snap(v) {
    return Math.round(v / this.pxSize) * this.pxSize;
  }

  pxRect(x, y, w, h, color) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(this.snap(x), this.snap(y), Math.max(this.pxSize, this.snap(w)), Math.max(this.pxSize, this.snap(h)));
  }

  triggerShake(mag = 8, duration = 0.28) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  triggerFlash(color = '#ffffff', alpha = 0.65) {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  spawnShockwave(x, y, color, maxR = 110, duration = 0.42, tiltY = 0.45, lineW = 5) {
    this.shockwaves.push({ x, y, color, maxR, duration, age: 0, tiltY, lineW });
  }

  spawnFloatingText(x, y, text, color = '#ffffff', subText = '', big = false) {
    this.floaters.push({ x, y, text, color, subText, big, age: 0, life: 1.25 });
  }

  spawnParticles(x, y, count, colors, cfg = {}) {
    for (let i = 0; i < count; i++) {
      const ang = (cfg.minAng ?? 0) + Math.random() * ((cfg.maxAng ?? Math.PI * 2) - (cfg.minAng ?? 0));
      const spd = (cfg.minSpd ?? 70) + Math.random() * ((cfg.maxSpd ?? 260) - (cfg.minSpd ?? 70));
      this.particles.push({
        x: x + (Math.random() - 0.5) * (cfg.spreadX ?? 26),
        y: y + (Math.random() - 0.5) * (cfg.spreadY ?? 26),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + (cfg.biasY ?? 0),
        drag: cfg.drag ?? 0.96,
        gravity: cfg.gravity ?? 240,
        size: (cfg.size ?? (3 + Math.random() * 5)),
        color: colors[i % colors.length],
        glow: cfg.glow !== false,
        shape: cfg.shape || (i % 3 === 0 ? 'spark' : 'diamond'),
        age: 0,
        life: (cfg.life ?? 0.60) * (0.7 + Math.random() * 0.6),
      });
    }
  }

  /** Play any of the 10 elemental skill animations with Caster Charge Aura, Dynamic Travel & Impact Burst! */
  playElementSkill(element, ax, ay, tx, ty, onImpact, meta = {}) {
    const pal = ELEMENT_PALETTES[element] || ELEMENT_PALETTES.Fire;
    const power = Number(meta.power || 60);
    const vfxPower = skillVfxPower(power);
    const isUltimate = power >= 85;
    if (meta.playCastSound !== false) this.onSfx?.(element);

    // Caster charge shockwave + rising sparks
    this.spawnShockwave(ax, ay + 24, pal.mid, (isUltimate ? 95 : 68) * (0.74 + 0.43 * vfxPower), 0.34, 0.42, 4);
    this.spawnParticles(ax, ay + 12, isUltimate ? 18 : 11, [pal.core, pal.mid, pal.glow], {
      gravity: -160, biasY: -60, minSpd: 40, maxSpd: 140, life: 0.42, spreadX: 44,
    });
    if (isUltimate) this.cinematicDim = 0.35 + 0.15 * vfxPower;

    this.effects.push({
      type: 'element',
      vfxPower,
      element,
      pal,
      ax, ay, tx, ty,
      scale: (isUltimate ? 1.28 : 1.0) * (0.80 + 0.40 * vfxPower),
      isUltimate,
      age: 0,
      duration: element === 'Lightning' || element === 'Light' ? 0.78 : 0.92,
      impacted: false,
      impactAt: element === 'Lightning' ? 0.24 : 0.34,
      onImpact,
      seed: Math.random() * 999,
    });
  }

  /** Dramatic element-matched entrance VFX for Shiny, Rift Alpha, Ultra Rare, Legendary, and Boss encounters! */
  playElementalIntro(element = 'Light', x = 750, y = 185, tier = 'boss') {
    const pal = ELEMENT_PALETTES[element] || ELEMENT_PALETTES.Light;
    const intense = tier === 'shiny' || tier === 'legendary' || tier === 'boss' || tier === 'alpha';
    if (this.onSfx) this.onSfx(element);

    this.triggerFlash(tier === 'shiny' ? '#fef08a' : pal.mid, intense ? 0.50 : 0.36);
    this.triggerShake(intense ? 8 : 5, intense ? 0.28 : 0.18);
    if (intense) this.cinematicDim = Math.max(this.cinematicDim, 0.32);

    // Layered elemental shockwaves
    this.spawnShockwave(x, y + 26, pal.glow, intense ? 155 : 120, 0.52, 0.44, 6);
    this.spawnShockwave(x, y + 18, pal.mid, intense ? 115 : 88, 0.42, 0.46, 4);
    this.spawnShockwave(x, y + 10, pal.core, intense ? 78 : 60, 0.32, 0.50, 3);

    // Element-specific particle choreography
    const count = intense ? 30 : 20;
    const colors = [pal.core, pal.mid, pal.glow, pal.dark];
    if (element === 'Fire') {
      this.spawnParticles(x, y + 24, count, colors, { gravity: -220, biasY: -90, minSpd: 70, maxSpd: 240, spreadX: 60, life: 0.72, shape: 'spark' });
    } else if (element === 'Water') {
      this.spawnParticles(x, y + 16, count, colors, { gravity: 290, biasY: -120, minSpd: 90, maxSpd: 260, spreadX: 50, life: 0.68, shape: 'diamond' });
    } else if (element === 'Plant') {
      this.spawnParticles(x, y + 12, count, colors, { gravity: 35, biasY: -35, minSpd: 80, maxSpd: 220, spreadX: 70, life: 0.80, shape: 'diamond' });
    } else if (element === 'Earth') {
      this.spawnParticles(x, y + 32, count, colors, { gravity: 380, biasY: -150, minSpd: 80, maxSpd: 250, spreadX: 64, life: 0.66, shape: 'diamond' });
    } else if (element === 'Wind') {
      this.spawnParticles(x, y + 10, count, colors, { gravity: -25, biasY: -15, minSpd: 170, maxSpd: 340, spreadX: 70, life: 0.58, shape: 'spark' });
    } else if (element === 'Ice') {
      this.spawnParticles(x, y + 8, count, colors, { gravity: 45, biasY: -20, minSpd: 60, maxSpd: 210, spreadX: 65, life: 0.78, shape: 'diamond' });
    } else if (element === 'Lightning') {
      this.spawnParticles(x, y + 6, count + 6, colors, { gravity: 0, biasY: 0, minSpd: 180, maxSpd: 380, spreadX: 46, life: 0.46, shape: 'spark' });
    } else if (element === 'Poison') {
      this.spawnParticles(x, y + 26, count, colors, { gravity: -95, biasY: -50, minSpd: 45, maxSpd: 155, spreadX: 62, life: 0.82, shape: 'diamond' });
    } else if (element === 'Dark') {
      this.spawnParticles(x, y + 14, count, colors, { gravity: -55, biasY: -20, minSpd: 90, maxSpd: 250, spreadX: 56, life: 0.74, shape: 'spark' });
    } else {
      // Light / Neutral
      this.spawnParticles(x, y + 10, count, colors, { gravity: -40, biasY: -30, minSpd: 110, maxSpd: 280, spreadX: 52, life: 0.70, shape: 'spark' });
    }

    if (tier === 'shiny') {
      this.spawnParticles(x, y, 22, ['#ffffff', '#fef08a', '#38bdf8', '#f472b6'], {
        gravity: -40, minSpd: 100, maxSpd: 270, spreadX: 48, life: 0.85, shape: 'spark',
      });
      this.spawnFloatingText(x, y - 56, '✨ SHINY!', '#fef08a', pal.label || '', true);
    } else if (tier === 'alpha') {
      this.spawnShockwave(x, y + 20, '#c084fc', 170, 0.58, 0.45, 5);
      this.spawnFloatingText(x, y - 56, '🌀 RIFT ALPHA!', '#e9d5ff', pal.label || '', true);
    } else if (tier === 'legendary') {
      this.spawnFloatingText(x, y - 56, '👑 LEGENDARY!', '#fde047', pal.label || '', true);
    } else if (tier === 'boss') {
      this.spawnFloatingText(x, y - 56, '⚔️ BOSS!', pal.core, pal.label || '', true);
    } else if (tier === 'ultra') {
      this.spawnFloatingText(x, y - 52, '✦ ULTRA RARE!', '#fda4af', '', false);
    }
  }

  /** High-impact anime twin cross-slash + shockwave for Physical / Neutral moves! */
  playPhysicalSlash(tx, ty, onImpact, meta = {}) {
    const power = Number(meta.power || 50);
    const vfxPower = skillVfxPower(power);
    const isHeavy = power >= 75;
    if (this.onSfx) this.onSfx('Physical');
    if (isHeavy) this.cinematicDim = 0.32;
    this.effects.push({
      type: 'slash',
      vfxPower,
      tx, ty,
      isHeavy,
      scale: (isHeavy ? 1.25 : 1.0) * (0.84 + 0.34 * vfxPower),
      age: 0,
      duration: 0.56,
      impacted: false,
      impactAt: 0.14,
      onImpact,
    });
  }

  /** Map any of the 263 skills by skillId / English / Thai name into its iconic visual archetype! */
  resolveSkillArchetype(meta = {}, element = 'Neutral') {
    const key = `${meta.skillId || ''} ${meta.skillName || ''} ${meta.skillNameTh || ''}`.toLowerCase();
    if (/(meteor|comet|starfall|asteroid|moonfall|อุกกาบาต|ดาวตก|ถล่มฟ้า|พิโรธฟ้า)/.test(key)) return 'meteor';
    if (/(vortex|gravity|blackhole|singularity|abyss|spiral|แรงโน้มถ่วง|หลุมดำ|วังวน|เกลียว)/.test(key)) return 'vortex';
    if (/(flurry|barrage|fury|combo|frenzy|multi|volley|รัว|กระหน่ำ|พายุกรงเล็บ|ฟาดรัว)/.test(key)) return 'multi_slash';
    if (/(volt|spark|plasma|thunder|lightning|arc|chain|อัสนี|สายฟ้า|พลาสมา|ฟ้าผ่า|ประจุ)/.test(key)) return 'thunder_chain';
    if (/(frost|glacier|blizzard|crystal|permafrost|ice|หิมะ|น้ำแข็ง|เยือกแข็ง|ผลึก)/.test(key)) return 'frost_bloom';
    if (/(bite|fang|jaw|maul|crunch|เขี้ยว|กัด|กราม)/.test(key)) return 'bite';
    if (/(drain|leech|siphon|ดูดชีพ|ดูดเลือด|ดูด)/.test(key)) return 'drain';
    if (/(beam|cannon|ray|laser|pulse|torrent|verdict|flare|ลำแสง|ปืนใหญ่|ชีพจร)/.test(key)) return 'beam';
    if (/(spear|lance|dart|shot|spike|harpoon|arrow|clipper|horn|หอก|ศร|ฉมวก|หนาม|เขา)/.test(key)) return 'spear';
    if (/(dive|rush|charge|crash|slam|hammer|bash|shatter|tackle|pivot|impact|พุ่งชน|โฉบ|ทุบ|กระแทก)/.test(key)) return 'rush';
    if (/(claw|talon|slash|cleave|blade|rend|cut|lash|sunder|edge|iaido|กรงเล็บ|ฟัน|คมมีด|แส้|ฉีก|ดาบ)/.test(key)) return 'claw';
    if (/(nova|burst|overburn|quake|cataclysm|genesis|annihilation|eruption|ระเบิด|พิโรธ|ภัยพิบัติ|ปฐมกาล|โลกันตร์|ปะทุ)/.test(key)) return 'nova';
    if (/(wave|surge|deluge|storm|tempest|maelstrom|cyclone|gale|tide|คลื่น|พายุ|มรสุม)/.test(key)) return 'wave';
    if (/(ward|screen|barrier|shell|brace|wall|reflect|bastion|aegis|bulwark|โล่|ม่าน|ปราการ|ตั้งรับ)/.test(key)) return 'barrier';
    if (/(brand|curse|taunt|roar|howl|pollen|requiem|veil|hex|debuff|ตรา|คำสาป|คำราม|ล่อ|สะกด)/.test(key)) return 'brand';
    if (/(sky|rain|ashstorm|distortion|mist|purge|roots|bloom|mend|heal|wish|prayer|blessing|เรียก|บิดเบือน|หมอก|สมาน|ฟื้น|พร)/.test(key)) return 'field';
    if (element === 'Neutral') return 'claw';
    return 'element_default';
  }

  /** Unified Skill-Name-Driven Animation Launcher (supports all 263 skills + 53 unique Signature/Domain VFX!) */
  playSkillAnimation(element, ax, ay, tx, ty, onImpact, meta = {}) {
    const sigCfg = meta.skillId ? SIGNATURE_VFX_CONFIG[meta.skillId] : null;
    const pal = (sigCfg && sigCfg.pal) || ELEMENT_PALETTES[element] || ELEMENT_PALETTES.Neutral;
    const power = Number(meta.power || 60);
    const vfxPower = skillVfxPower(power);
    const bespokeEclipse = isBespokeEclipse(sigCfg?.kind);
    const isSignature = Boolean(sigCfg) || String(meta.skillId || '').startsWith('domain_') || String(meta.skillId || '').startsWith('sig_');
    const isUltimate = power >= 95 || isSignature;
    const archetype = this.resolveSkillArchetype(meta, element);

    if (meta.playCastSound !== false && archetype !== 'element_default') {
      this.onSfx?.(element === 'Neutral' ? 'Physical' : element);
    }

    // Caster charge shockwave + rising sparks
    this.spawnShockwave(ax, ay + 24, pal.mid, (isUltimate ? 108 : 68) * (bespokeEclipse ? 1 : 0.72 + 0.48 * vfxPower), 0.34, 0.42, 4);
    this.spawnParticles(ax, ay + 12, isUltimate ? 22 : 11, [pal.core, pal.mid, pal.glow], {
      gravity: -160, biasY: -60, minSpd: 40, maxSpd: 140, life: 0.42, spreadX: 44,
    });
    if (isUltimate) this.cinematicDim = bespokeEclipse ? 0.50 : 0.38 + 0.18 * vfxPower;

    // Dramatic Anime Cut-In Skill Name Banner for high-power / Domain / Signature moves!
    if ((isSignature || power >= 85) && (meta.skillNameTh || meta.skillName)) {
      this.effects.push({
        type: 'banner',
        text: meta.skillNameTh || meta.skillName,
        sub: meta.skillName || '',
        pal,
        fromPlayer: meta.fromPlayer !== false,
        age: 0,
        duration: 0.86,
      });
    }

    if (sigCfg) {
      this.effects.push({
        type: 'signature',
        kind: sigCfg.kind,
        vfxPower,
        element,
        pal,
        ax, ay, tx, ty,
        scale: 1.32 * (bespokeEclipse ? 1 : 0.88 + 0.25 * vfxPower),
        isUltimate: true,
        age: 0,
        duration: sigCfg.duration || 1.0,
        impacted: false,
        impactAt: sigCfg.impactAt || 0.30,
        onImpact,
        seed: Math.random() * 999,
      });
      return;
    }

    if (archetype === 'element_default') {
      return this.playElementSkill(element, ax, ay, tx, ty, onImpact, meta);
    }

    const impactMap = {
      bite: 0.24, claw: 0.20, spear: 0.24, beam: 0.26, rush: 0.26, drain: 0.28, wave: 0.30, nova: 0.30, brand: 0.22,
      meteor: 0.30, vortex: 0.30, multi_slash: 0.24, thunder_chain: 0.22, frost_bloom: 0.28,
    };
    this.effects.push({
      type: 'archetype',
      vfxPower,
      archetype,
      skillKey: `${meta.skillId || ''} ${meta.skillName || ''} ${meta.skillNameTh || ''}`.toLowerCase(),
      element,
      pal,
      ax, ay, tx, ty,
      scale: (isUltimate ? 1.30 : (power >= 75 ? 1.12 : 1.0)) * (0.76 + 0.49 * vfxPower),
      isUltimate,
      age: 0,
      duration: isUltimate ? 0.96 : 0.82,
      impacted: false,
      impactAt: impactMap[archetype] || 0.28,
      onImpact,
      seed: Math.random() * 999,
    });
  }

  /** Radiant Support / Heal / Barrier / Field / Curse Aura matched to skill name (and Signature Status VFX!) */
  playSupportAura(x, y, element = 'Light', kind = 'buff', meta = {}) {
    const sigCfg = meta.skillId ? SIGNATURE_VFX_CONFIG[meta.skillId] : null;
    const pal = (sigCfg && sigCfg.pal) || ELEMENT_PALETTES[element] || ELEMENT_PALETTES.Light;
    if (sigCfg) {
      if (this.onSfx) this.onSfx(element || 'Light');
      this.cinematicDim = 0.40;
      this.spawnShockwave(x, y + 26, pal.mid, 110, 0.50, 0.42, 5);
      this.spawnParticles(x, y + 12, 26, ['#ffffff', pal.mid, pal.glow], {
        gravity: -120, biasY: -60, minSpd: 40, maxSpd: 160, spreadX: 62, life: 0.72,
      });
      if (meta.skillNameTh || meta.skillName) {
        this.effects.push({
          type: 'banner',
          text: meta.skillNameTh || meta.skillName,
          sub: meta.skillName || '',
          pal,
          fromPlayer: meta.fromPlayer !== false,
          age: 0,
          duration: 0.86,
        });
      }
      this.effects.push({
        type: 'signature',
        kind: sigCfg.kind,
        element,
        pal,
        ax: x, ay: y, tx: x, ty: y,
        scale: 1.25,
        isUltimate: true,
        age: 0,
        duration: sigCfg.duration || 0.98,
        impacted: true,
        impactAt: sigCfg.impactAt || 0.25,
        seed: Math.random() * 999,
      });
      return;
    }

    const archetype = this.resolveSkillArchetype(meta, element);
    const key = `${meta.skillId || ''} ${meta.skillName || ''} ${meta.skillNameTh || ''}`.toLowerCase();
    const isHeal = kind === 'heal' || /(mend|bloom|heal|recover|wish|regen|restore|สมาน|ฟื้น|รักษา|เยียวยา)/.test(key);
    const col = archetype === 'barrier' ? (ELEMENT_PALETTES[element]?.mid || '#38bdf8') : (isHeal ? '#4ade80' : (kind === 'debuff' ? '#c084fc' : pal.mid));
    this.spawnShockwave(x, y + 32, col, 96, 0.52, 0.4, 4);
    this.spawnParticles(x, y + 20, 22, ['#ffffff', col, pal.core], {
      gravity: kind === 'debuff' ? 120 : -140, biasY: kind === 'debuff' ? 40 : -80, minSpd: 30, maxSpd: 130, spreadX: 60, life: 0.65,
    });
    this.effects.push({
      type: 'support',
      element,
      pal,
      archetype: isHeal ? 'heal' : archetype,
      x, y,
      color: col,
      core: '#ffffff',
      kind,
      age: 0,
      duration: 0.76,
    });
  }

  playShinyIntro(x, y) {
    if (this.onSfx) this.onSfx('Shiny');
    this.triggerFlash('#fef08a', 0.38);
    this.spawnShockwave(x, y, '#fde047', 110, 0.55, 0.72, 4);
    this.effects.push({ type: 'shiny', x, y, age: 0, duration: 1.25 });
  }

  playCaptureSequence(ax, ay, tx, ty, onPhase) {
    if (this.onSfx) this.onSfx('CaptureThrow');
    this.effects.push({
      type: 'capture',
      ax, ay, tx, ty,
      age: 0,
      duration: 3.1,
      phaseSent: 0,
      onPhase,
    });
  }

  toggleDomain(element) {
    if (this.domainTheme === element) {
      this.domainTheme = null;
      return false;
    }
    this.domainTheme = element;
    this.domainAlpha = 0;
    const pal = ELEMENT_PALETTES[element] || ELEMENT_PALETTES.Dark;
    this.triggerFlash(pal.mid, 0.48);
    this.triggerShake(10, 0.35);
    if (this.onSfx) this.onSfx('Domain');
    return true;
  }

  update(dt) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeMag = 0;
    }
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.5);
    if (this.cinematicDim > 0) this.cinematicDim = Math.max(0, this.cinematicDim - dt * 1.15);

    if (this.domainTheme) this.domainAlpha = Math.min(1, this.domainAlpha + dt * 2.0);
    else if (this.domainAlpha > 0) this.domainAlpha = Math.max(0, this.domainAlpha - dt * 2.5);

    // Update active effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      if (!fx.impacted && fx.impactAt !== undefined && fx.age >= fx.impactAt) {
        fx.impacted = true;
        this._spawnImpactBurst(fx);
        if (fx.onImpact) fx.onImpact();
      }
      if (fx.type === 'capture') {
        if (fx.phaseSent < 1 && fx.age >= 0.55) {
          fx.phaseSent = 1;
          this.triggerFlash('#38bdf8', 0.55);
          this.spawnShockwave(fx.tx, fx.ty, '#38bdf8', 110, 0.45, 0.85, 5);
          this.spawnParticles(fx.tx, fx.ty, 28, ['#ffffff', '#38bdf8', '#fde047'], { gravity: 40, minSpd: 90, maxSpd: 260 });
          if (fx.onPhase) fx.onPhase('absorb');
        } else if (fx.phaseSent < 2 && fx.age >= 1.15) {
          fx.phaseSent = 2;
          if (this.onSfx) this.onSfx('CaptureWiggle');
        } else if (fx.phaseSent < 3 && fx.age >= 1.75) {
          fx.phaseSent = 3;
          if (this.onSfx) this.onSfx('CaptureWiggle');
        } else if (fx.phaseSent < 4 && fx.age >= 2.35) {
          fx.phaseSent = 4;
          this.triggerFlash('#fde047', 0.48);
          this.spawnShockwave(fx.tx, fx.ty + 20, '#fde047', 120, 0.55, 0.6, 5);
          this.spawnParticles(fx.tx, fx.ty + 24, 38, ['#fde047', '#ffffff', '#fbbf24', '#38bdf8'], { gravity: 180, biasY: -120, minSpd: 100, maxSpd: 290 });
          if (this.onSfx) this.onSfx('CaptureSuccess');
          if (fx.onPhase) fx.onPhase('caught');
        }
      }
      if (fx.age >= fx.duration) {
        if (fx.type === 'capture' && fx.onPhase) fx.onPhase('done');
        this.effects.splice(i, 1);
      }
    }

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.age += dt;
      if (s.age >= s.duration) this.shockwaves.splice(i, 1);
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // Update floating damage text
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.age += dt;
      f.y -= (f.age < 0.25 ? 86 : 22) * dt;
      if (f.age >= f.life) this.floaters.splice(i, 1);
    }
  }

  _spawnImpactBurst(fx) {
    if (fx.type === 'slash') {
      const level = fx.vfxPower ?? 0.5;
      const mult = (fx.isHeavy ? 1.35 : 1.0) * (0.72 + 0.53 * level);
      this.triggerShake(9 * mult, 0.24);
      this.triggerFlash(level >= 0.8 ? '#ffffff' : '#fff0ce', 0.11 + 0.30 * level);
      this.spawnShockwave(fx.tx, fx.ty, '#fde047', 110 * mult, 0.34, 0.85, 5);
      this.spawnShockwave(fx.tx, fx.ty + 34, '#fb923c', 95 * mult, 0.40, 0.38, 3);
      this.spawnParticles(fx.tx, fx.ty, fx.isHeavy ? 32 : 22, ['#ffffff', '#fde047', '#fb923c'], {
        gravity: 200, minSpd: 140, maxSpd: 340, shape: 'spark',
      });
      return;
    }

    const { element, pal, tx, ty, scale, isUltimate } = fx;
    const cols = [pal.core, pal.mid, pal.glow, pal.dark];
    const cnt = isUltimate ? 44 : 30;

    const preserveEclipse = isBespokeEclipse(fx.kind);
    const level = fx.vfxPower ?? 0.5;
    const flashMix = preserveEclipse ? 1 : 0.38 + 0.62 * level;

    // Preserve the two bespoke eclipses' impact mix. Other effects have
    // shallower/richer silhouettes so the shared rings don't all look alike.
    if (preserveEclipse) {
      this.spawnShockwave(tx, ty, pal.core, 118 * scale, 0.38, 0.85, isUltimate ? 7 : 5);
      this.spawnShockwave(tx, ty + 38, pal.mid, 128 * scale, 0.48, 0.36, 4);
    } else if (element === 'Water' || element === 'Earth' || element === 'Poison') {
      this.spawnShockwave(tx, ty + 20, pal.glow, (element === 'Water' ? 112 : 89) * scale, 0.34, 0.32, 3);
      this.spawnShockwave(tx, ty + 38, pal.mid, (element === 'Poison' ? 104 : 146) * scale, 0.50, 0.27, 4);
    } else if (element === 'Wind' || element === 'Plant') {
      this.spawnShockwave(tx, ty + 9, pal.mid, 107 * scale, 0.34, 0.45, 2.5);
      this.spawnShockwave(tx, ty + 34, pal.glow, 136 * scale, 0.45, 0.32, 3.5);
    } else {
      this.spawnShockwave(tx, ty, pal.glow, 103 * scale, 0.34, 0.66, isUltimate ? 5 : 3);
      this.spawnShockwave(tx, ty + 35, pal.mid, 127 * scale, 0.42, 0.30, 3);
    }

    // Finishers get a broad, thin after-ring, not additional full-screen flashes.
    if (!preserveEclipse && level >= 0.8) {
      this.spawnShockwave(tx, ty + 38, pal.core, (135 + 29 * level) * scale, 0.49, 0.25, 2.5);
    }

    if (element === 'Fire') {
      this.triggerShake(10 * scale, 0.30);
      this.triggerFlash('#fb923c', 0.32 * flashMix);
      this.spawnParticles(tx, ty, cnt, cols, { gravity: -190, biasY: -90, spreadX: 52, spreadY: 26, maxSpd: 310 });
    } else if (element === 'Water') {
      this.triggerShake(8 * scale, 0.26);
      this.triggerFlash('#38bdf8', 0.28 * flashMix);
      this.spawnParticles(tx, ty, cnt, cols, { gravity: 340, biasY: -130, spreadX: 56, shape: 'orb' });
    } else if (element === 'Plant') {
      this.triggerShake(7 * scale, 0.24);
      this.triggerFlash('#4ade80', 0.22 * flashMix);
      this.spawnParticles(tx, ty, cnt, cols, { gravity: 90, biasY: -70, spreadX: 64 });
    } else if (element === 'Earth') {
      this.triggerShake(15 * scale, 0.40);
      this.triggerFlash('#f59e0b', 0.26 * flashMix);
      this.spawnParticles(tx, ty + 24, cnt + 8, ['#fef3c7', '#d97706', '#78350f', '#57534e'], { gravity: 560, biasY: -260, spreadX: 76, size: 7 });
    } else if (element === 'Wind') {
      this.triggerShake(7 * scale, 0.24);
      this.triggerFlash('#6ee7b7', 0.22 * flashMix);
      this.spawnParticles(tx, ty, cnt, cols, { gravity: -50, minSpd: 160, maxSpd: 360, spreadY: 54, shape: 'spark' });
    } else if (element === 'Lightning') {
      this.triggerShake(14 * scale, 0.34);
      this.triggerFlash('#fef08a', 0.65 * flashMix);
      this.spawnParticles(tx, ty, cnt + 8, ['#ffffff', '#fde047', '#38bdf8'], { gravity: 70, minSpd: 160, maxSpd: 380, shape: 'spark' });
    } else if (element === 'Ice') {
      this.triggerShake(9 * scale, 0.28);
      this.triggerFlash('#67e8f9', 0.42 * flashMix);
      this.spawnParticles(tx, ty, cnt, cols, { gravity: 240, biasY: -120, spreadX: 54, shape: 'diamond' });
    } else if (element === 'Poison') {
      this.triggerShake(7 * scale, 0.26);
      this.triggerFlash('#c084fc', 0.26 * flashMix);
      this.spawnParticles(tx, ty, cnt, ['#e9d5ff', '#c084fc', '#4ade80', '#7e22ce'], { gravity: -90, biasY: -60, spreadX: 58, shape: 'orb' });
    } else if (element === 'Dark') {
      this.triggerShake(12 * scale, 0.34);
      this.triggerFlash('#581c87', 0.52 * flashMix);
      this.spawnParticles(tx, ty, cnt + 6, ['#f5d0fe', '#a855f7', '#e11d48', '#1e1b4b'], { gravity: 0, minSpd: 120, maxSpd: 300, shape: 'spark' });
    } else if (element === 'Light') {
      this.triggerShake(10 * scale, 0.30);
      this.triggerFlash('#ffffff', 0.58 * flashMix);
      this.spawnParticles(tx, ty, cnt + 10, ['#ffffff', '#fef08a', '#fbbf24'], { gravity: -70, minSpd: 130, maxSpd: 340, shape: 'diamond' });
    }
  }

  getShakeOffset() {
    if (this.shakeTime <= 0) return { x: 0, y: 0 };
    return {
      x: Math.round((Math.random() - 0.5) * 2 * this.shakeMag),
      y: Math.round((Math.random() - 0.5) * 2 * this.shakeMag),
    };
  }

  renderDomainBackdrop(timeSec) {
    const { ctx, canvas } = this;
    if (this.cinematicDim > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(3, 6, 18, ${(this.cinematicDim * 0.72).toFixed(2)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    if (this.domainAlpha <= 0) return;
    const pal = ELEMENT_PALETTES[this.domainTheme || 'Dark'] || ELEMENT_PALETTES.Dark;
    ctx.save();
    ctx.globalAlpha = this.domainAlpha * 0.36;
    ctx.fillStyle = pal.dark;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = this.domainAlpha * 0.55;
    for (let i = 0; i < 18; i++) {
      const rx = (i * 73) % canvas.width;
      const ry = canvas.height - ((timeSec * (35 + (i % 4) * 14) + i * 61) % canvas.height);
      this.pxRect(rx, ry, 4, 4, i % 2 === 0 ? pal.core : pal.mid);
      if (i % 3 === 0) this.pxRect(rx - 4, ry + 4, 12, 4, pal.mid);
    }
    ctx.restore();
  }

  renderForeground(timeSec, sceneX = 0, sceneY = 0) {
    const { ctx, canvas } = this;

    // 1. Expanding Luminescent Shockwave Rings
    for (const s of this.shockwaves) {
      const u = Math.min(1, s.age / s.duration);
      const ease = 1 - Math.pow(1 - u, 3);
      const r = 12 + s.maxR * ease;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, (1 - u) * 0.85);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(1, s.lineW * (1 - u * 0.7));
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, r, r * s.tiltY, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Active Skill Animations
    for (const fx of this.effects) {
      if (fx.type === 'element') this._drawElementFx(fx);
      else if (fx.type === 'signature') drawSignatureVfx(this, fx);
      else if (fx.type === 'archetype') this._drawArchetypeFx(fx);
      else if (fx.type === 'banner') {
        ctx.save();
        ctx.translate(-sceneX, -sceneY);
        this._drawSkillBannerFx(fx);
        ctx.restore();
      }
      else if (fx.type === 'slash') this._drawSlashFx(fx);
      else if (fx.type === 'support') this._drawSupportFx(fx);
      else if (fx.type === 'shiny') this._drawShinyFx(fx);
      else if (fx.type === 'capture') this._drawCaptureFx(fx);

      // Bespoke eclipse effects already carry their own tuned accents.
      if (isBespokeEclipse(fx.kind)) continue;
      if (fx.type === 'element' || fx.type === 'archetype' || fx.type === 'signature' || fx.type === 'support'
          || (fx.type === 'slash' && fx.impacted)) {
        drawElementalAccent(ctx, fx, fx.pal || ELEMENT_PALETTES.Neutral);
      }
    }

    // 3. Glowing Sparks, Diamonds & Orbs
    for (const p of this.particles) {
      const a = Math.max(0, 1 - p.age / p.life);
      ctx.save();
      if (p.glow) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.shape === 'spark') {
        const ang = Math.atan2(p.vy, p.vx);
        const len = Math.min(26, Math.max(8, Math.hypot(p.vx, p.vy) * 0.065));
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.fillRect(-len / 2, -p.size * 0.35, len, Math.max(2, p.size * 0.7));
      } else if (p.shape === 'orb') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }

    // 4. Floating Combat Numbers (with crisp bounce pop-in!)
    for (const f of this.floaters) {
      const pop = f.age < 0.14 ? (0.65 + Math.sin((f.age / 0.14) * Math.PI * 0.5) * 0.55) : 1.0;
      const a = f.age > 0.80 ? Math.max(0, 1 - (f.age - 0.80) / 0.45) : 1;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.textAlign = 'center';
      ctx.font = f.big ? '900 32px "Segoe UI", sans-serif' : '900 24px "Segoe UI", sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#070b14';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      if (f.subText) {
        ctx.font = '900 14px "Segoe UI", sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeText(f.subText, 0, 20);
        ctx.fillStyle = '#fde047';
        ctx.fillText(f.subText, 0, 20);
      }
      ctx.restore();
    }

    // 5. Screen Flash Overlay
    if (this.flashAlpha > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flashAlpha * 0.72;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(-sceneX, -sceneY, canvas.width, canvas.height);
      ctx.restore();
    }
  }

  _drawGlowOrb(x, y, r, core, mid, glow) {
    const { ctx } = this;
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, core);
    g.addColorStop(0.45, mid);
    g.addColorStop(0.8, glow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // A small colored core and a soft perimeter preserve the target silhouette.
  _drawSkillHalo(x, y, r, pal, strength, powerLevel = 0.5) {
    if (r <= 0 || strength <= 0) return;
    const { ctx } = this;
    const finisher = Math.max(0, (powerLevel - 0.55) / 0.45);
    ctx.save();
    ctx.globalAlpha = Math.min(1, strength) * (0.28 + 0.59 * powerLevel);
    this._drawGlowOrb(x, y, r * (0.90 + 0.26 * powerLevel), finisher > 0.55 ? pal.core : pal.glow, pal.mid, pal.dark);
    if (finisher > 0) {
      ctx.globalAlpha *= finisher * 0.64;
      this._drawGlowOrb(x, y, r * 0.38, '#ffffff', pal.core, pal.mid);
    }
    ctx.restore();
  }

  _drawMagicCircle(x, y, r, color, rot, alpha = 0.85, tiltY = 0.42) {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(1, tiltY);
    ctx.rotate(rot);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
    ctx.stroke();
    // Inscribed hexagram rune star
    for (let s = 0; s < 2; s++) {
      ctx.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = (i / 3) * Math.PI * 2 + s * (Math.PI / 3);
        const px = Math.cos(a) * r * 0.76;
        const py = Math.sin(a) * r * 0.76;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawBladeArc(x, y, len, angle, prog, outerCol, coreCol) {
    const { ctx } = this;
    if (prog <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    ctx.rotate(angle);
    const startX = -len * 0.55;
    const endX = startX + len * Math.min(1, prog * 1.45);
    const midX = (startX + endX) / 2;
    const thick = (1 - Math.max(0, prog - 0.45) * 1.4) * 16;
    if (thick > 1) {
      // Outer glowing crescent slash
      ctx.fillStyle = outerCol;
      ctx.beginPath();
      ctx.moveTo(startX, 0);
      ctx.quadraticCurveTo(midX, -thick, endX, 0);
      ctx.quadraticCurveTo(midX, thick * 0.45, startX, 0);
      ctx.fill();
      // Razor white core
      ctx.fillStyle = coreCol;
      ctx.beginPath();
      ctx.moveTo(startX + 10, 0);
      ctx.quadraticCurveTo(midX, -thick * 0.48, endX, 0);
      ctx.quadraticCurveTo(midX, thick * 0.2, startX + 10, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawTaperedArc(x, y, radius, start, end, width, core, outer) {
    const { ctx } = this;
    const progress = (end - start) / 1.9;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, progress * 4) * (1 - progress ** 2);
    for (let layer = 0; layer < 2; layer++) {
      const half = width * (layer ? 0.17 : 0.5);
      ctx.fillStyle = layer ? core : outer;
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const u = i / 10;
        const a = start + (end - start) * u;
        const r = radius + Math.sin(Math.PI * u) * half;
        ctx[i === 0 ? 'moveTo' : 'lineTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      for (let i = 10; i >= 0; i--) {
        const u = i / 10;
        const a = start + (end - start) * u;
        const r = radius - Math.sin(Math.PI * u) * half;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  _drawElementFx(fx) {
    const { element, pal, ax, ay, tx, ty, age, duration, scale } = fx;
    const t = Math.min(1, age / duration);
    const { ctx } = this;
    const travelT = Math.min(1, age / (fx.impactAt || 0.34));
    const px = ax + (tx - ax) * travelT;
    const py = ay + (ty - ay) * travelT - Math.sin(travelT * Math.PI) * 44;

    // 1. Caster Arcane Charge Circle during windup (0..0.32s)
    if (age < 0.36) {
      const cA = Math.sin((age / 0.36) * Math.PI) * 0.85;
      this._drawMagicCircle(ax, ay + 34, 48 * scale, pal.mid, age * 5, cA, 0.42);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (element === 'Fire') {
      if (travelT < 1) {
        // Blazing comet fireball with curling glowing ember tail!
        for (let k = 6; k >= 0; k--) {
          const tt = Math.max(0, travelT - k * 0.045);
          const bx = ax + (tx - ax) * tt;
          const by = ay + (ty - ay) * tt - Math.sin(tt * Math.PI) * 44;
          const rad = (26 - k * 2.8) * scale;
          ctx.globalAlpha = (1 - k * 0.12);
          this._drawGlowOrb(bx, by, rad, pal.core, pal.mid, pal.dark);
        }
      } else {
        // Spiraling Inferno Pillars + Ground Fire Ring!
        const pT = (age - fx.impactAt) / (duration - fx.impactAt);
        const alpha = Math.max(0, 1 - pT * 0.92);
        this._drawMagicCircle(tx, ty + 42, (62 + pT * 36) * scale, pal.mid, -age * 6, alpha, 0.38);
        for (let f = -1; f <= 1; f++) {
          const fh = Math.sin(Math.min(1, pT * 1.35) * Math.PI) * (f === 0 ? 195 : 145) * scale;
          const fw = (1 - pT * 0.4) * (f === 0 ? 54 : 34) * scale;
          const fx0 = tx + f * 36 * scale + Math.sin(age * 24 + f * 2) * 8;
          ctx.globalAlpha = alpha;
          const fg = ctx.createLinearGradient(fx0, ty + 48, fx0, ty + 48 - fh);
          fg.addColorStop(0, pal.dark);
          fg.addColorStop(0.5, pal.mid);
          fg.addColorStop(1, pal.core);
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.moveTo(fx0 - fw * 0.5, ty + 48);
          ctx.quadraticCurveTo(fx0 - fw * 0.65, ty + 48 - fh * 0.55, fx0, ty + 48 - fh);
          ctx.quadraticCurveTo(fx0 + fw * 0.65, ty + 48 - fh * 0.55, fx0 + fw * 0.5, ty + 48);
          ctx.fill();
        }
      }
    } else if (element === 'Water') {
      // Twin Spiraling Aqua Streams -> Erupting Tidal Geyser Vortex!
      if (travelT < 1) {
        for (let s = 0; s < 2; s++) {
          for (let k = 0; k < 8; k++) {
            const tt = Math.max(0, travelT - k * 0.035);
            const wx = ax + (tx - ax) * tt;
            const wy = ay + (ty - ay) * tt + Math.sin(tt * Math.PI * 4 + s * Math.PI) * 18;
            ctx.globalAlpha = 1 - k * 0.1;
            this._drawGlowOrb(wx, wy, (18 - k * 1.6) * scale, pal.core, pal.mid, pal.dark);
          }
        }
      } else {
        const pT = (age - fx.impactAt) / (duration - fx.impactAt);
        const alpha = Math.max(0, 1 - pT * 0.9);
        ctx.globalAlpha = alpha;
        // Swirling translucent water vortex column
        for (let ring = 0; ring < 8; ring++) {
          const rw = (30 + ring * 12) * scale;
          const ry = ty + 48 - ring * 20 * scale * Math.min(1, pT * 2.5);
          ctx.strokeStyle = ring % 2 === 0 ? pal.core : pal.mid;
          ctx.lineWidth = 6 - ring * 0.4;
          ctx.beginPath();
          ctx.ellipse(tx + Math.sin(age * 16 + ring) * 6, ry, rw, rw * 0.30, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (element === 'Plant') {
      // Whirling Emerald Razor Leaves with Luminous Trails + Blooming Vine Burst!
      for (let i = 0; i < 7; i++) {
        const lt = Math.max(0, Math.min(1, (age - i * 0.045) / 0.34));
        if (lt <= 0 || lt >= 1) continue;
        const lx = ax + (tx - ax) * lt;
        const ly = ay + (ty - ay) * lt + Math.sin(lt * Math.PI * 2.5 + i * 1.3) * 32;
        this._drawBladeArc(lx, ly, 36 * scale, Math.atan2(ty - ay, tx - ax) + lt * 4, 0.5, pal.mid, pal.core);
      }
      if (fx.impacted) {
        const pT = (age - fx.impactAt) / (duration - fx.impactAt);
        const alpha = Math.max(0, 1 - pT * 0.9);
        this._drawMagicCircle(tx, ty + 40, 64 * scale, pal.mid, age * 4, alpha, 0.4);
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 5 * scale;
        for (let v = -2; v <= 2; v++) {
          const vh = Math.sin(Math.min(1, pT * 1.4) * Math.PI) * 135 * scale;
          ctx.strokeStyle = v % 2 === 0 ? pal.mid : pal.core;
          ctx.beginPath();
          ctx.moveTo(tx + v * 22, ty + 48);
          ctx.bezierCurveTo(tx + v * 32 + Math.sin(age * 12 + v) * 14, ty + 48 - vh * 0.4, tx + v * 10 - Math.sin(age * 12 + v) * 14, ty + 48 - vh * 0.75, tx + v * 16, ty + 48 - vh);
          ctx.stroke();
        }
      }
    } else if (element === 'Earth') {
      // Racing Seismic Fissure + 5 Faceted Glowing Stone Monoliths!
      ctx.globalCompositeOperation = 'source-over';
      const pT = t;
      ctx.globalAlpha = pT > 0.74 ? (1 - pT) / 0.26 : 1;
      // Glowing fissure crack from caster toward target
      if (travelT < 1) {
        ctx.strokeStyle = pal.mid;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ax, ay + 36);
        for (let s = 1; s <= 6; s++) {
          const u = (s / 6) * travelT;
          ctx.lineTo(ax + (tx - ax) * u, ay + 36 + (ty - ay) * u + ((s % 2 === 0 ? 1 : -1) * 9));
        }
        ctx.stroke();
      }
      for (let i = -2; i <= 2; i++) {
        const delay = 0.14 + Math.abs(i) * 0.05;
        const rise = Math.max(0, Math.min(1, (age - delay) / 0.20));
        if (rise <= 0) continue;
        const ph = (135 - Math.abs(i) * 24) * rise * scale;
        const rx = tx + i * 28 * scale;
        const rw = (22 - Math.abs(i) * 2) * scale;
        // Faceted jagged stone spire
        ctx.fillStyle = '#44403c';
        ctx.beginPath();
        ctx.moveTo(rx - rw, ty + 54);
        ctx.lineTo(rx - rw * 0.4, ty + 54 - ph * 0.85);
        ctx.lineTo(rx, ty + 54 - ph);
        ctx.lineTo(rx + rw * 0.5, ty + 54 - ph * 0.82);
        ctx.lineTo(rx + rw, ty + 54);
        ctx.closePath();
        ctx.fill();
        // Lit golden bevel edge
        ctx.fillStyle = pal.mid;
        ctx.beginPath();
        ctx.moveTo(rx, ty + 54 - ph);
        ctx.lineTo(rx + rw * 0.45, ty + 54 - ph * 0.78);
        ctx.lineTo(rx + rw * 0.2, ty + 54);
        ctx.lineTo(rx - rw * 0.1, ty + 54);
        ctx.closePath();
        ctx.fill();
      }
    } else if (element === 'Wind') {
      // Swirling Luminous Cyclone Funnel + Triple Crescent Gale Blades!
      const alpha = Math.max(0, 1 - Math.max(0, t - 0.62) * 2.6);
      ctx.globalAlpha = alpha;
      for (let ring = 0; ring < 9; ring++) {
        const rw = (22 + ring * 13) * scale;
        const ry = ty + 48 - ring * 18 * scale;
        const off = Math.sin(age * 22 + ring * 0.9) * 16;
        ctx.strokeStyle = ring % 2 === 0 ? pal.mid : pal.core;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(tx + off, ry, rw, rw * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (fx.impacted) {
        const sp = (age - fx.impactAt) / 0.36;
        this._drawBladeArc(tx, ty - 14, 130 * scale, -0.35, sp, pal.mid, pal.core);
        this._drawBladeArc(tx, ty + 14, 120 * scale, 0.35, Math.max(0, sp - 0.15), pal.glow, pal.core);
      }
    } else if (element === 'Lightning') {
      // Branching Forked Plasma Thunderbolt from Sky + Electric Halo!
      if (age < 0.56) {
        const alpha = age > 0.30 ? (0.56 - age) / 0.26 : 1;
        ctx.globalAlpha = alpha;
        this._drawGlowOrb(tx, ty, 84 * scale * alpha, pal.core, pal.mid, '#38bdf8');
        const drawBolt = (startX, startY, endX, endY, segs, width, col) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          for (let s = 1; s < segs; s++) {
            const u = s / segs;
            const j = Math.sin(fx.seed + s * 7.3 + Math.floor(age * 35)) * (26 * (1 - u * 0.4));
            ctx.lineTo(startX + (endX - startX) * u + j, startY + (endY - startY) * u);
          }
          ctx.lineTo(endX, endY);
          ctx.stroke();
        };
        drawBolt(tx - 12, 0, tx, ty + 32, 10, 14 * scale, '#38bdf8');
        drawBolt(tx - 12, 0, tx, ty + 32, 10, 7 * scale, pal.mid);
        drawBolt(tx - 12, 0, tx, ty + 32, 10, 3 * scale, '#ffffff');
        // Side crackling branches
        drawBolt(tx - 6, ty * 0.42, tx - 68 * scale, ty + 10, 5, 3, pal.mid);
        drawBolt(tx + 4, ty * 0.55, tx + 72 * scale, ty + 18, 5, 3, '#7dd3fc');
      }
    } else if (element === 'Ice') {
      // Faceted Crystalline Diamond Ice Spears + Frost Starburst!
      const rise = Math.min(1, age / 0.28);
      const alpha = t > 0.72 ? (1 - t) / 0.28 : 1;
      this._drawMagicCircle(tx, ty + 40, 66 * scale, pal.mid, age * 3, alpha, 0.38);
      ctx.globalAlpha = alpha;
      for (let i = -3; i <= 3; i++) {
        const ih = (145 - Math.abs(i) * 22) * rise * scale;
        const ix = tx + i * 20 * scale;
        const iw = (14 - Math.abs(i)) * scale;
        const grad = ctx.createLinearGradient(ix, ty + 50, ix, ty + 50 - ih);
        grad.addColorStop(0, pal.dark);
        grad.addColorStop(0.55, pal.mid);
        grad.addColorStop(1, '#ffffff');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(ix, ty + 50 - ih);
        ctx.lineTo(ix + iw, ty + 50 - ih * 0.25);
        ctx.lineTo(ix, ty + 50);
        ctx.lineTo(ix - iw, ty + 50 - ih * 0.25);
        ctx.closePath();
        ctx.fill();
      }
    } else if (element === 'Poison') {
      if (travelT < 1) {
        for (let k = 0; k < 5; k++) {
          const tt = Math.max(0, travelT - k * 0.05);
          const bx = ax + (tx - ax) * tt;
          const by = ay + (ty - ay) * tt - Math.sin(tt * Math.PI) * 52;
          this._drawGlowOrb(bx, by, (20 - k * 2.5) * scale, '#f5d0fe', '#a855f7', '#22c55e');
        }
      } else {
        const pT = (age - fx.impactAt) / (duration - fx.impactAt);
        const alpha = Math.max(0, 1 - pT * 0.9);
        this._drawMagicCircle(tx, ty + 42, (56 + pT * 28) * scale, '#c084fc', -age * 4, alpha, 0.38);
        for (let b = 0; b < 9; b++) {
          const ang = (b / 9) * Math.PI * 2 + pT * 2.5;
          const r = (18 + pT * 58) * scale;
          const bx = tx + Math.cos(ang) * r;
          const by = ty + Math.sin(ang) * r * 0.55 - pT * 42;
          ctx.globalAlpha = alpha;
          this._drawGlowOrb(bx, by, (14 + (b % 3) * 4) * scale, '#ffffff', b % 2 === 0 ? '#c084fc' : '#4ade80', '#581c87');
        }
      }
    } else if (element === 'Dark') {
      // Abyssal Void Eclipse Implosion + 3 Crimson-Violet Shadow Claw Tears!
      const alpha = Math.max(0, 1 - Math.max(0, t - 0.62) * 2.6);
      ctx.globalAlpha = alpha;
      // Dark eclipse core
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(15, 5, 32, ${(alpha * 0.85).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(tx, ty, (54 - t * 18) * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.mid;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      this._drawMagicCircle(tx, ty + 40, 72 * scale, pal.mid, -age * 5, alpha, 0.4);
      const sp = Math.min(1, age / 0.38);
      for (let c = -1; c <= 1; c++) {
        this._drawBladeArc(tx + c * 22 * scale, ty + c * 10 * scale, 145 * scale, 0.72, Math.max(0, sp - (c + 1) * 0.08), '#e11d48', '#f5d0fe');
      }
    } else if (element === 'Light') {
      // Rotating Celestial Halo + Descending Pillar of Sacred Judgment + Starburst!
      const alpha = Math.max(0, 1 - Math.max(0, t - 0.58) * 2.4);
      const bw = Math.sin(Math.min(1, t * 1.3) * Math.PI) * 108 * scale;
      this._drawMagicCircle(tx, 52, 74 * scale, pal.core, age * 4.5, alpha, 0.36);
      this._drawMagicCircle(tx, ty + 42, (58 + t * 44) * scale, pal.mid, -age * 4, alpha, 0.38);
      ctx.globalAlpha = alpha;
      const beam = ctx.createLinearGradient(tx - bw / 2, 0, tx + bw / 2, 0);
      beam.addColorStop(0, 'rgba(245,158,11,0)');
      beam.addColorStop(0.25, pal.mid);
      beam.addColorStop(0.5, '#ffffff');
      beam.addColorStop(0.75, pal.mid);
      beam.addColorStop(1, 'rgba(245,158,11,0)');
      ctx.fillStyle = beam;
      ctx.fillRect(tx - bw / 2, 0, bw, ty + 54);
      this._drawGlowOrb(tx, ty + 18, 76 * scale * alpha, '#ffffff', pal.mid, pal.dark);
    }

    ctx.restore();
  }

  _drawSlashFx(fx) {
    const t = Math.min(1, fx.age / fx.duration);
    const s = fx.scale || 1;
    // Crisp Twin Anime Cross-Slashes (X impact!)
    this._drawBladeArc(fx.tx, fx.ty, 145 * s, 0.68, t, '#fb923c', '#ffffff');
    if (t > 0.14) {
      this._drawBladeArc(fx.tx, fx.ty, 138 * s, -0.68, (t - 0.14) / 0.86, '#fde047', '#ffffff');
    }
    if (fx.impacted && t < 0.55) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, 1 - (t - 0.14) / 0.41);
      this._drawGlowOrb(fx.tx, fx.ty, 52 * s, '#ffffff', '#fde047', '#f97316');
      ctx.restore();
    }
  }

  /** Render all signature Skill-Name-Driven Archetypes (Bite, Claw, Spear, Beam, Rush, Drain, Wave, Nova, Brand)! */
  _drawArchetypeFx(fx) {
    const { archetype: route, pal, ax, ay, tx, ty, age, duration, scale } = fx;
    // Keep the launch/impact schedule. Specific physical silhouettes win
    // over broad element keywords ("ice", "thunder") only at draw time.
    const key = fx.skillKey || '';
    const genericElement = route === 'frost_bloom' || route === 'thunder_chain';
    const archetype = !genericElement ? route
      : /(lance|spear|javelin|dart|หอก|แหลน)/.test(key) ? 'spear'
      : /(beam|cannon|railgun|laser|ray|ลำแสง|ปืนใหญ่)/.test(key) ? 'beam'
      : /(fang|bite|maw|jaw|เขี้ยว|กัด|กราม)/.test(key) ? 'bite' : route;
    const t = Math.min(1, age / duration);
    const travelT = Math.min(1, age / (fx.impactAt || 0.26));
    const { ctx } = this;

    // Caster charge glyph
    if (age < 0.30) {
      this._drawMagicCircle(ax, ay + 34, 46 * scale, pal.mid, age * 6, Math.sin((age / 0.30) * Math.PI) * 0.85, 0.42);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (archetype === 'bite') {
      // Twin Snapping Elemental Fangs / Jaws CHOMPING shut on target!
      const chomp = Math.min(1, age / (fx.impactAt || 0.24));
      const release = Math.max(0, Math.min(1, (age - fx.impactAt) / 0.28));
      const gap = scale * (58 - 45 * chomp ** 3 + 35 * release);
      const alpha = (0.35 + 0.65 * chomp) * (1 - release);
      ctx.globalAlpha = alpha;
      const drawJaw = (isTop) => {
        const dir = isTop ? 1 : -1;
        const baseY = ty + (isTop ? -gap - 6 : gap + 6);
        const fangs = [-42, -21, 0, 21, 42];
        for (let i = 0; i < fangs.length; i++) {
          const fx0 = tx + fangs[i] * scale;
          const fh = (i === 1 || i === 3 ? 44 : 30) * scale;
          const fw = 12 * scale;
          ctx.fillStyle = pal.mid;
          ctx.beginPath();
          ctx.moveTo(fx0 - fw, baseY);
          ctx.lineTo(fx0, baseY + dir * fh);
          ctx.lineTo(fx0 + fw, baseY);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(fx0 - fw * 0.45, baseY);
          ctx.lineTo(fx0, baseY + dir * fh * 0.85);
          ctx.lineTo(fx0 + fw * 0.45, baseY);
          ctx.closePath();
          ctx.fill();
        }
      };
      drawJaw(true);
      drawJaw(false);
      if (fx.impacted) this._drawSkillHalo(tx, ty, 53 * scale, pal, alpha * 0.63, fx.vfxPower);
    } else if (archetype === 'claw') {
      // Triple Curved Elemental Claw / Blade Tears!
      const sp = Math.min(1, age / 0.36);
      const alpha = t > 0.65 ? (1 - t) / 0.35 : 1;
      ctx.globalAlpha = alpha;
      for (let c = -1; c <= 1; c++) {
        this._drawBladeArc(tx + c * 22 * scale, ty + c * 10 * scale, 152 * scale, 0.70, Math.max(0, sp - (c + 1) * 0.08), pal.mid, '#ffffff');
      }
      if (fx.isUltimate && sp > 0.25) {
        this._drawBladeArc(tx, ty, 165 * scale, -0.70, (sp - 0.25) / 0.75, pal.glow, '#ffffff');
      }
    } else if (archetype === 'spear') {
      // Piercing High-Speed Elemental Lances / Darts!
      const ang = Math.atan2(ty - ay, tx - ax);
      const count = fx.isUltimate ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const phase = (age - i * 0.04) / Math.max(0.08, fx.impactAt - i * 0.04);
        if (phase <= 0 || phase >= 1.52) continue;
        const lt = Math.min(1, phase);
        const travel = lt ** 1.32 + Math.min(0.1, Math.max(0, phase - 1) * 0.3);
        const offY = (i - (count - 1) / 2) * 24 * (1 - lt * 0.72);
        const sx = ax + (tx - ax) * travel;
        const sy = ay + (ty - ay) * travel + offY - Math.sin(Math.PI * lt) * 15 * scale;
        ctx.save();
        ctx.globalAlpha = Math.min(1, lt * 5) * (1 - Math.max(0, phase - 1) / 0.52);
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        // Tapered glowing spear head + long trail
        ctx.fillStyle = pal.mid;
        ctx.beginPath();
        ctx.moveTo(38 * scale, 0);
        ctx.lineTo(-70 * scale, -11 * scale);
        ctx.lineTo(-50 * scale, 0);
        ctx.lineTo(-70 * scale, 11 * scale);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(36 * scale, 0);
        ctx.lineTo(-42 * scale, -4.5 * scale);
        ctx.lineTo(-42 * scale, 4.5 * scale);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (archetype === 'beam') {
      // Focused Continuous Energy Beam / Hydro Cannon from Caster to Target!
      const ang = Math.atan2(ty - ay, tx - ax);
      const fullLen = Math.hypot(tx - ax, ty - ay) + 40;
      const curLen = fullLen * travelT ** 1.25;
      const release = Math.max(0, Math.min(1, (age - fx.impactAt) / (duration - fx.impactAt)));
      const alpha = (0.22 + 0.78 * travelT) * (1 - release) ** 0.76;
      const bw = (30 + Math.sin(age * 38) * 4) * scale * (0.48 + 0.52 * alpha);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      // The edges travel like a ribbon, then pull down to a narrow core.
      for (let layer = 0; layer < 3; layer++) {
        const w = bw * (layer === 0 ? 0.8 : layer === 1 ? 0.48 : 0.15);
        const swirl = Math.sin(age * 21 + layer * 0.45) * w * 0.42;
        ctx.globalAlpha = alpha * (layer === 0 ? 0.36 : layer === 1 ? 0.70 : 0.96);
        ctx.fillStyle = layer === 0 ? pal.glow : layer === 1 ? pal.mid : pal.core;
        ctx.beginPath();
        ctx.moveTo(0, -w * 0.15);
        ctx.bezierCurveTo(curLen * 0.29, -w + swirl, curLen * 0.78, -w * 0.84 - swirl, curLen, 0);
        ctx.bezierCurveTo(curLen * 0.78, w * 0.84 - swirl, curLen * 0.29, w + swirl, 0, w * 0.15);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = alpha * 0.72;
      for (let r = 0; r < 5 && curLen > 20; r++) {
        const rx = (age * 660 + r * curLen / 5) % curLen;
        const ry = Math.sin(rx / curLen * Math.PI) * bw * 0.52;
        ctx.strokeStyle = r % 2 ? pal.glow : pal.core;
        ctx.lineWidth = Math.max(1, 2 * scale);
        ctx.beginPath();
        ctx.moveTo(rx - Math.min(18 * scale, rx), ry);
        ctx.lineTo(rx, ry * 0.62);
        ctx.stroke();
      }
      ctx.restore();
      if (fx.impacted) this._drawSkillHalo(tx, ty, (48 + release * 14) * scale, pal, alpha, fx.vfxPower);
    } else if (archetype === 'rush') {
      // High-Speed Dash Comet / Sky-Dive Impact!
      const isDive = /(dive|โฉบ|เวหา)/.test(fx.skillKey || '');
      const sx = isDive ? tx - 140 : ax;
      const sy = isDive ? 0 : ay;
      const burstT = travelT ** 1.58;
      const cx = sx + (tx - sx) * burstT;
      const cy = sy + (ty - sy) * burstT - Math.sin(Math.PI * burstT) * (isDive ? 0 : 18 * scale);
      const ang = Math.atan2(ty - sy, tx - sx);
      if (travelT < 1) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.globalAlpha = Math.min(1, travelT * 5);
        ctx.fillStyle = pal.mid;
        ctx.beginPath();
        ctx.moveTo(46 * scale, 0);
        ctx.lineTo(-95 * scale, -26 * scale);
        ctx.lineTo(-75 * scale, 0);
        ctx.lineTo(-95 * scale, 26 * scale);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(42 * scale, 0);
        ctx.lineTo(-55 * scale, -10 * scale);
        ctx.lineTo(-55 * scale, 10 * scale);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        const pT = (age - fx.impactAt) / (duration - fx.impactAt);
        const alpha = Math.max(0, 1 - pT);
        ctx.globalAlpha = alpha;
        this._drawSkillHalo(tx, ty, (62 + pT * 32) * scale, pal, alpha, fx.vfxPower);
      }
    } else if (archetype === 'drain') {
      // Strike target then SIPHON 7 glowing life orbs back to attacker!
      const alpha = t > 0.85 ? (1 - t) / 0.15 : 1;
      ctx.globalAlpha = alpha;
      if (travelT < 1) {
        ctx.strokeStyle = pal.mid;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo((ax + tx) / 2, (ay + ty) / 2 - 40, ax + (tx - ax) * travelT, ay + (ty - ay) * travelT);
        ctx.stroke();
      } else {
        const sT = (age - fx.impactAt) / (duration - fx.impactAt);
        for (let i = 0; i < 7; i++) {
          const u = Math.max(0, Math.min(1, sT * 1.4 - i * 0.08));
          const ox = tx + (ax - tx) * u;
          const oy = ty + (ay - ty) * u - Math.sin(u * Math.PI) * (35 + (i % 3) * 18);
          this._drawGlowOrb(ox, oy, 13 * scale, '#ffffff', '#4ade80', pal.mid);
        }
      }
    } else if (archetype === 'wave') {
      // Sweeping Multi-Crest Elemental Wave / Vortex!
      const alpha = Math.max(0, 1 - Math.max(0, t - 0.62) * 2.6);
      ctx.globalAlpha = alpha;
      const wx = ax + (tx - ax + 70) * Math.min(1, t * 1.3);
      for (let i = 0; i < 6; i++) {
        const rw = (34 + i * 14) * scale;
        const ry = ty + 48 - i * 19 * scale;
        ctx.strokeStyle = i % 2 === 0 ? pal.core : pal.mid;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(wx - i * 14, ry, rw, rw * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (archetype === 'nova') {
      // Colossal Expanding Supernova / Cataclysm!
      const pT = Math.max(0, (age - fx.impactAt * 0.6) / (duration - fx.impactAt * 0.6));
      const alpha = Math.max(0, 1 - pT * 0.92);
      ctx.globalAlpha = alpha;
      this._drawMagicCircle(tx, ty + 40, (68 + pT * 68) * scale, pal.mid, -age * 6, alpha, 0.38);
      this._drawSkillHalo(tx, ty, (44 + Math.sin(Math.min(1, pT * 1.15) * Math.PI) * 86) * scale, pal, alpha, fx.vfxPower);
      // 8 radiating starburst beams
      for (let r = 0; r < 8; r++) {
        const a = (r / 8) * Math.PI * 2 + age * 2;
        const reach = Math.max(0, Math.min(1, pT * 1.22 - (r % 3) * 0.09));
        const len = (39 + reach * (72 + (fx.vfxPower ?? 0.5) * 47 + (r % 2) * 21)) * scale;
        const start = len * (0.29 + 0.38 * reach);
        ctx.globalAlpha = alpha * (r % 2 === 0 ? 0.85 : 0.63);
        ctx.strokeStyle = r % 2 === 0 ? pal.core : pal.mid;
        ctx.lineWidth = (1.5 + 2 * (1 - reach)) * scale;
        ctx.beginPath();
        ctx.moveTo(tx + Math.cos(a) * start, ty + Math.sin(a) * start * 0.65);
        ctx.lineTo(tx + Math.cos(a) * len, ty + Math.sin(a) * len * 0.65);
        ctx.stroke();
      }
    } else if (archetype === 'meteor') {
      // 3 Glowing Falling Meteors streaking from sky!
      const alpha = Math.max(0, 1 - Math.max(0, t - 0.7) * 3.3);
      ctx.globalAlpha = alpha;
      for (let i = 0; i < 3; i++) {
        const u = Math.max(0, Math.min(1, (t - i * 0.08) * 2.5));
        const ox = tx + (i - 1) * 34;
        const oy = ty + (i === 1 ? 0 : -14);
        const mx = ox - 160 * (1 - u);
        const my = oy - 210 * (1 - u);
        if (u < 1) {
          ctx.strokeStyle = pal.mid; ctx.lineWidth = 10 * scale;
          ctx.beginPath(); ctx.moveTo(mx - 42, my - 56); ctx.lineTo(mx, my); ctx.stroke();
          this._drawGlowOrb(mx, my, 24 * scale, '#ffffff', pal.mid, pal.dark);
        } else {
          this._drawGlowOrb(ox, oy, 56 * scale * alpha, '#ffffff', pal.mid, pal.dark);
        }
      }
    } else if (archetype === 'vortex') {
      // Inward-Pulling Singularity Gravity Vortex!
      const alpha = Math.sin(t * Math.PI);
      ctx.globalAlpha = alpha;
      for (let r = 0; r < 5; r++) {
        const rad = Math.max(8, (96 - r * 16 - t * 32) * scale);
        ctx.strokeStyle = r % 2 === 0 ? pal.mid : pal.glow;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(tx, ty, rad, rad * 0.48, age * (r % 2 === 0 ? 7 : -7), 0, Math.PI * 1.5);
        ctx.stroke();
      }
      this._drawGlowOrb(tx, ty, 38 * scale * alpha, '#ffffff', pal.mid, pal.dark);
    } else if (archetype === 'multi_slash') {
      // Rapid 5-Hit Multi-Angle Anime Flurry Slashes!
      const angles = [-0.8, 0.7, -0.1, 1.2, -1.3];
      angles.forEach((ang, idx) => {
        const u = Math.max(0, Math.min(1, (t - idx * 0.09) * 4.2));
        if (u <= 0 || u >= 1) return;
        this._drawTaperedArc(tx + (idx - 2) * 8, ty + ((idx % 2) - 0.5) * 14, 54 * scale, ang - 0.9, ang - 0.9 + u * 1.9, 12 * scale, '#ffffff', pal.mid);
      });
    } else if (archetype === 'thunder_chain') {
      // Branching High-Voltage Plasma Arcs leaping from caster to target!
      const alpha = Math.max(0, 1 - Math.max(0, t - 0.65) * 2.8);
      ctx.globalAlpha = alpha;
      for (let b = 0; b < 3; b++) {
        ctx.strokeStyle = b === 0 ? '#ffffff' : (b === 1 ? pal.mid : pal.glow);
        ctx.lineWidth = (b === 0 ? 3 : 7) * scale * alpha;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        for (let s = 1; s < 7; s++) {
          const u = s / 7;
          const jx = ax + (tx - ax) * u + Math.sin(fx.seed + b * 7 + s * 4.5 + Math.floor(age * 24)) * 20;
          const jy = ay + (ty - ay) * u + Math.cos(fx.seed + b * 5 + s * 3.1 + Math.floor(age * 24)) * 18;
          ctx.lineTo(jx, jy);
        }
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      if (fx.impacted) this._drawSkillHalo(tx, ty, 63 * scale, pal, alpha * 0.82, fx.vfxPower);
    } else if (archetype === 'frost_bloom') {
      // Expanding 8-Petal Crystalline Ice Lotus Bloom!
      const alpha = Math.sin(t * Math.PI);
      ctx.globalAlpha = alpha;
      const r = (24 + t * 68) * scale;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + age * 2.2;
        const tipX = tx + Math.cos(a) * r;
        const tipY = ty + Math.sin(a) * r * 0.72;
        const bevel = (3 + (1 - t) * 9) * scale;
        const rx = tx + Math.cos(a) * r * 0.51, ry = ty + Math.sin(a) * r * 0.36;
        ctx.fillStyle = i % 2 === 0 ? pal.mid : pal.dark;
        ctx.strokeStyle = pal.core; ctx.lineWidth = 1.2 * scale;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(rx - Math.sin(a) * bevel, ry + Math.cos(a) * bevel);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(rx + Math.sin(a) * bevel, ry - Math.cos(a) * bevel);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      this._drawMagicCircle(tx, ty + 30, r * 0.9, pal.glow, -age * 4, alpha, 0.42);
    } else {
      // Brand / Curse / Roar: Seared Magic Seal directly on Target!
      const alpha = Math.sin(t * Math.PI);
      this._drawMagicCircle(tx, ty, 64 * scale, pal.mid, age * 5, alpha, 0.85);
      this._drawGlowOrb(tx, ty, 44 * scale * alpha, '#ffffff', pal.mid, pal.dark);
    }

    ctx.restore();
  }

  /** Dramatic Anime Skill Name Cut-In Banner for Signature / Ultimate Moves! */
  _drawSkillBannerFx(fx) {
    const { ctx, canvas } = this;
    const t = Math.min(1, fx.age / fx.duration);
    const slideIn = Math.min(1, fx.age / 0.14);
    const fadeOut = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;
    const y = fx.fromPlayer ? 74 : 52;
    const dir = fx.fromPlayer ? 1 : -1;
    const ox = (1 - slideIn) * -220 * dir;

    ctx.save();
    ctx.globalAlpha = fadeOut;
    ctx.translate(ox, 0);
    const bg = ctx.createLinearGradient(0, y - 22, canvas.width, y - 22);
    bg.addColorStop(0, 'rgba(6,10,24,0)');
    bg.addColorStop(0.18, 'rgba(6,10,24,0.92)');
    bg.addColorStop(0.82, 'rgba(6,10,24,0.92)');
    bg.addColorStop(1, 'rgba(6,10,24,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, y - 22, canvas.width, 44);

    ctx.fillStyle = fx.pal.mid;
    ctx.fillRect(canvas.width * 0.15, y - 22, canvas.width * 0.7, 2);
    ctx.fillRect(canvas.width * 0.15, y + 20, canvas.width * 0.7, 2);

    ctx.font = '900 20px "Segoe UI", sans-serif';
    ctx.fillStyle = fx.pal.core;
    ctx.textAlign = 'center';
    ctx.fillText(`✦ ${fx.text} ✦`, canvas.width / 2, y + 6);
    ctx.restore();
  }

  _drawSupportFx(fx) {
    const t = Math.min(1, fx.age / fx.duration);
    const alpha = Math.sin(t * Math.PI);
    const ctx = this.ctx;

    if (fx.archetype === 'barrier') {
      // Glowing Hexagonal Energy Aegis Shield!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.9;
      const r = 56 + t * 14;
      ctx.strokeStyle = fx.color;
      ctx.fillStyle = fx.color;
      ctx.lineWidth = 2.4 + Math.sin(t * Math.PI) * 1.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
        const px = fx.x + Math.cos(a) * r;
        const py = fx.y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.globalAlpha = alpha * 0.14;
      ctx.fill();
      ctx.globalAlpha = alpha * 0.92;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (fx.archetype === 'heal') {
      // Radiant Emerald Healing Lotus + Rising Glowing Plus Sparks!
      this._drawMagicCircle(fx.x, fx.y + 38, 52 + t * 24, '#4ade80', -fx.age * 4, alpha, 0.38);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.9;
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + fx.age * 2.2;
        const px = fx.x + Math.cos(ang) * 38;
        const py = fx.y + 26 - t * 76 + (i % 2) * 14;
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#4ade80';
        ctx.fillRect(px - 6, py - 2, 12, 4);
        ctx.fillRect(px - 2, py - 6, 4, 12);
      }
      ctx.restore();
      return;
    }

    if (fx.kind === 'debuff' || fx.archetype === 'brand') {
      // Descending Violet Hex Seal + Binding Chains!
      this._drawMagicCircle(fx.x, fx.y - 12 + t * 44, 62 - t * 14, fx.color, -fx.age * 6, alpha, 0.42);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + fx.age * 3;
        ctx.beginPath();
        ctx.moveTo(fx.x + Math.cos(a) * 56, fx.y - 54);
        ctx.lineTo(fx.x + Math.cos(a) * 18, fx.y + 18);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    this._drawMagicCircle(fx.x, fx.y + 38, 56 + t * 22, fx.color, fx.age * 5, alpha, 0.38);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.75;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + fx.age * 5;
      const rx = fx.x + Math.cos(ang) * 42;
      const ry = fx.y + 42 - t * 88;
      ctx.strokeStyle = i % 2 === 0 ? fx.color : fx.core;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx - Math.cos(ang) * 12, ry + 18);
      ctx.quadraticCurveTo(rx + Math.cos(ang) * 12, ry + 5, rx, ry - 13);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawShinyFx(fx) {
    const t = Math.min(1, fx.age / fx.duration);
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + t * Math.PI * 2.5;
      const r = 18 + Math.sin(t * Math.PI) * 76;
      const sx = fx.x + Math.cos(ang) * r;
      const sy = fx.y + Math.sin(ang) * r * 0.72;
      const col = i % 2 === 0 ? '#fde047' : '#ffffff';
      ctx.globalAlpha = Math.sin(t * Math.PI);
      this.pxRect(sx - 10, sy - 2, 20, 4, col);
      this.pxRect(sx - 2, sy - 10, 4, 20, col);
    }
    ctx.restore();
  }

  /** Dark-Fantasy Summon Scroll (Pact Scroll) Binding Animation: Throw -> Unfurl & Soul Siphon -> 3 Rune Seal Pulses -> Golden Wax Crest! */
  _drawCaptureFx(fx) {
    const { ax, ay, tx, ty, age } = fx;
    const { ctx } = this;
    ctx.save();

    // Helper: draw antique parchment Summon Scroll with golden end-rollers & glowing arcane calligraphy!
    const drawScroll = (x, y, openFrac, rot, glowCol, sealed = false) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      const halfW = 14 + openFrac * 30; // Rolled: 28px wide -> Unfurled: 88px wide!
      const h = 38;

      // Soft magical aura behind scroll
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      this._drawGlowOrb(0, 0, halfW + 22, '#ffffff', glowCol, 'rgba(99,102,241,0)');
      ctx.restore();

      // Unfurled antique parchment sheet
      if (openFrac > 0.05) {
        const pg = ctx.createLinearGradient(-halfW, 0, halfW, 0);
        pg.addColorStop(0, '#c29b61');
        pg.addColorStop(0.18, '#fef3c7');
        pg.addColorStop(0.5, '#fffbeb');
        pg.addColorStop(0.82, '#fef3c7');
        pg.addColorStop(1, '#c29b61');
        ctx.fillStyle = pg;
        ctx.fillRect(-halfW + 6, -h / 2 + 2, (halfW - 6) * 2, h - 4);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-halfW + 6, -h / 2 + 2, (halfW - 6) * 2, h - 4);

        // Glowing arcane pact runes written across the parchment!
        ctx.save();
        ctx.globalAlpha = Math.min(1, openFrac * 1.2);
        ctx.strokeStyle = glowCol;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 11 * openFrac, 0, Math.PI * 2);
        ctx.stroke();
        // Horizontal mystical glyph strokes
        ctx.fillStyle = glowCol;
        const innerW = Math.max(4, (halfW - 18));
        ctx.fillRect(-innerW, -10, innerW * 0.45, 2.5);
        ctx.fillRect(innerW * 0.55, -10, innerW * 0.45, 2.5);
        ctx.fillRect(-innerW, 8, innerW * 0.45, 2.5);
        ctx.fillRect(innerW * 0.55, 8, innerW * 0.45, 2.5);
        ctx.restore();
      }

      // Left & Right Dark-Wood & Gold Scroll Rollers
      for (const side of [-1, 1]) {
        const rx = side * (halfW - 4);
        ctx.fillStyle = '#451a03';
        ctx.fillRect(rx - 4, -h / 2 - 4, 8, h + 8);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(rx - 5, -h / 2 - 6, 10, 5);
        ctx.fillRect(rx - 5, h / 2 + 1, 10, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(rx - 2, -h / 2 - 5, 4, 3);
        ctx.fillRect(rx - 2, h / 2 + 2, 4, 3);
      }

      // Rolled crimson ribbon + Golden Wax Pact Crest when sealed!
      if (openFrac <= 0.15) {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-halfW + 2, -3, (halfW - 2) * 2, 6);
        ctx.fillStyle = sealed ? '#fde047' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, sealed ? 8 : 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    };

    if (age < 0.55) {
      // Phase 1: Rolled Summon Scroll flies in glowing arc from Player to above Monster!
      const u = age / 0.55;
      const ox = ax + (tx - ax) * u;
      const oy = ay + (ty - 42 - ay) * u - Math.sin(u * Math.PI) * 110;
      drawScroll(ox, oy, 0, u * Math.PI * 3, '#38bdf8', false);
    } else if (age < 1.05) {
      // Phase 2: Scroll UNROLLS wide open + Pact Circle ignites + Soul Threads siphon monster into Scroll!
      const u = (age - 0.55) / 0.50;
      const openFrac = Math.min(1, u * 1.4);
      this._drawMagicCircle(tx, ty + 38, 74 * openFrac, '#38bdf8', age * 5, 0.9, 0.38);

      // Rising cyan-gold soul-binding streams from monster into the unfurled scroll!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const sx = tx + Math.sin(age * 14 + i * 1.1) * (42 * (1 - u * 0.5));
        const sy = ty + 32 - ((u * 1.6 + i * 0.16) % 1) * 90;
        this._drawGlowOrb(sx, sy, 10, '#ffffff', '#38bdf8', '#fde047');
      }
      ctx.restore();

      drawScroll(tx, ty - 44, openFrac, 0, '#38bdf8', false);
    } else if (age < 2.35) {
      // Phase 3: 3 Suspenseful Pact Seal Rune Pulses while scroll floats & trembles!
      const w = (age - 1.05) % 0.44;
      const shake = w < 0.20 ? Math.sin((w / 0.20) * Math.PI * 2) * 0.16 : 0;
      const pulseGlow = w < 0.20 ? '#fde047' : '#a855f7';
      this._drawMagicCircle(tx, ty + 38, 66, pulseGlow, age * 4, 0.65, 0.38);
      drawScroll(tx, ty - 18 + Math.sin(age * 6) * 4, 0.92, shake, pulseGlow, false);
    } else {
      // Phase 4: Scroll ROLLS SHUT & stamps blazing Golden Pact Crest!
      const u = Math.min(1, (age - 2.35) / 0.32);
      const openFrac = Math.max(0, 1 - u);
      this._drawMagicCircle(tx, ty + 36, 76 + u * 26, '#fde047', age * 3, Math.max(0, 1 - u * 0.6), 0.38);
      drawScroll(tx, ty - 10 + u * 18, openFrac, 0, '#fde047', openFrac <= 0.15);
    }

    ctx.restore();
  }
}
