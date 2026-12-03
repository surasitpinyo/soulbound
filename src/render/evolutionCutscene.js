/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Full-Screen 60 FPS Dark-Fantasy Evolution Cutscene
 *
 * 4-Phase Cinematic Evolution Sequence:
 *   1. Awakening & Rotating Golden-Violet Arcane Ritual Circle (0.0 - 1.1s)
 *   2. Accelerating Silhouette Morph Pulse Old Stage <-> New Stage + Orbiting Mana Streams (1.1 - 3.1s)
 *   3. Radiant Supernova Flash + Dual Expanding Shockwaves + 70 Starburst Particles (3.1 - 3.7s)
 *   4. Majestic New Stage Reveal + Stat Gains Summary + Unlocked Skills Fanfare (3.7s+)
 */

import { getTransparentMonsterCanvas } from './overworldRenderer.js';
import { escapeHtml } from '../ui/uiComponents.js';

/** Build pure white-gold glowing silhouette canvas from a transparent monster canvas */
function makeSilhouetteCanvas(srcCanvas) {
  if (!srcCanvas) return null;
  const c = document.createElement('canvas');
  c.width = srcCanvas.width;
  c.height = srcCanvas.height;
  const g = c.getContext('2d');
  g.drawImage(srcCanvas, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#fef9c3';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

export function playEvolutionCutscene({
  speciesId,
  oldStage,
  newStage,
  oldName,
  newName,
  isShiny = false,
  statDelta = null,
  unlockedMoves = [],
  sound = null,
}) {
  return new Promise((resolve) => {
    const modal = document.getElementById('evolutionModal');
    const canvas = document.getElementById('evoCanvas');
    const titleEl = document.getElementById('evoTitle');
    const statsEl = document.getElementById('evoStatsBar');
    const btnClose = document.getElementById('btnCloseEvo');

    if (!modal || !canvas) return resolve();

    // Pre-warm both Old & New Stage transparent sprites
    const oldEntry = getTransparentMonsterCanvas(speciesId, oldStage, isShiny);
    const newEntry = getTransparentMonsterCanvas(speciesId, newStage, isShiny);
    let oldSil = null;
    let newSil = null;

    modal.classList.add('open');
    titleEl.textContent = `✨ เอ๊ะ!? ${oldName} กำลังตอบสนองต่อพลังพันธสัญญา!`;
    statsEl.innerHTML = '';
    btnClose.style.visibility = 'hidden';

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H * 0.45;

    // Background twinkling stars + orbiting spiral motes + burst particles
    const stars = Array.from({ length: 70 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 1 + Math.random() * 2.5,
      ph: Math.random() * Math.PI * 2,
    }));
    const burst = [];
    const rings = [];

    let revealed = false;
    let pulseTick = 0;
    let rafId = null;
    let done = false;
    const start = performance.now();

    if (sound) sound.playSfx('sfx_ui_confirm');

    const cleanup = () => {
      if (done) return;
      done = true;
      if (rafId) cancelAnimationFrame(rafId);
      modal.classList.remove('open');
      btnClose.onclick = null;
      window.removeEventListener('keydown', onKey);
      resolve();
    };

    const onKey = (e) => {
      if (revealed && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
        e.preventDefault();
        cleanup();
      }
    };
    window.addEventListener('keydown', onKey);
    btnClose.onclick = cleanup;

    const drawMagicCircle = (r, rot, alpha, col1, col2) => {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy + 78);
      ctx.scale(1, 0.36);
      ctx.rotate(rot);

      ctx.strokeStyle = col1;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = col2;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.80, 0, Math.PI * 2);
      ctx.stroke();

      // Ornate 6-pointed ritual star
      for (let s = 0; s < 2; s++) {
        ctx.beginPath();
        for (let i = 0; i <= 3; i++) {
          const a = (i / 3) * Math.PI * 2 + s * (Math.PI / 3);
          const px = Math.cos(a) * r * 0.80;
          const py = Math.sin(a) * r * 0.80;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    const loop = (now) => {
      if (done) return;
      const t = (now - start) / 1000;

      if (!oldSil && oldEntry.ready && oldEntry.canvas) oldSil = makeSilhouetteCanvas(oldEntry.canvas);
      if (!newSil && newEntry.ready && newEntry.canvas) newSil = makeSilhouetteCanvas(newEntry.canvas);

      // 1. Deep Astral Sanctuary Backdrop
      const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, W * 0.65);
      bg.addColorStop(0, t >= 3.1 ? '#2e1065' : '#1e1b4b');
      bg.addColorStop(0.55, '#0b1124');
      bg.addColorStop(1, '#030612');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Twinkling starfield
      for (const st of stars) {
        const a = 0.25 + Math.abs(Math.sin(t * 2.4 + st.ph)) * 0.7;
        ctx.fillStyle = `rgba(226,232,240,${a.toFixed(2)})`;
        ctx.fillRect(st.x, st.y, st.s, st.s);
      }

      // Rotating twin arcane ritual circles underneath monster
      const circleSpeed = t < 3.1 ? (0.8 + t * 1.4) : 1.1;
      const circleR = t < 3.1 ? (145 + Math.sin(t * 5) * 8) : 168;
      drawMagicCircle(circleR, t * circleSpeed, 0.82, '#fde047', '#c084fc');
      drawMagicCircle(circleR * 1.24, -t * circleSpeed * 0.65, 0.45, '#38bdf8', '#fde047');

      // Phase 1 & 2 (0..3.1s): Orbiting Spiral Energy Threads converging into Monster
      if (t < 3.15) {
        const intensity = Math.min(1, t / 2.8);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const orbCount = 16;
        for (let i = 0; i < orbCount; i++) {
          const ang = (i / orbCount) * Math.PI * 2 + t * (2.6 + intensity * 7.5);
          const rad = Math.max(12, (230 - intensity * 185) + Math.sin(t * 8 + i) * 18);
          const ox = cx + Math.cos(ang) * rad;
          const oy = cy + Math.sin(ang) * rad * 0.56;
          const sz = 4 + intensity * 6;
          const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, sz * 2.6);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.45, i % 2 === 0 ? '#fde047' : '#38bdf8');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ox, oy, sz * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Trigger Supernova Reveal at t = 3.1s!
      if (!revealed && t >= 3.1) {
        revealed = true;
        if (sound) sound.playSfx('sfx_level_up');
        rings.push({ r: 20, maxR: 460, age: 0, dur: 0.72, col: '#fde047', lw: 9 });
        rings.push({ r: 10, maxR: 380, age: 0, dur: 0.85, col: '#38bdf8', lw: 5 });
        for (let i = 0; i < 72; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 120 + Math.random() * 420;
          burst.push({
            x: cx, y: cy,
            vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
            size: 3 + Math.random() * 6,
            col: i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? '#fde047' : '#38bdf8'),
            age: 0, life: 0.85 + Math.random() * 0.85,
          });
        }

        titleEl.innerHTML = `🎉 วิวัฒนาการสำเร็จ! <span style="color:#94a3b8;">${escapeHtml(oldName)}</span> ➜ <span style="color:#fde047;">${escapeHtml(newName)}</span> <span style="font-size:13px;color:#38bdf8;">(Stage ${oldStage} → Stage ${newStage})</span>`;

        const pills = [];
        if (statDelta) {
          for (const [k, label] of [['hp','HP'],['atk','ATK'],['def','DEF'],['spa','SPA'],['spd','SPD'],['spe','SPE']]) {
            const d = Number(statDelta[k] || 0);
            if (d > 0) pills.push(`<span style="background:#0f172a;border:1px solid #4ade80;color:#86efac;padding:3px 9px;border-radius:99px;font-size:11.5px;font-weight:800;">${label} +${d}</span>`);
          }
        }
        if (unlockedMoves && unlockedMoves.length > 0) {
          pills.push(`<span style="background:#1e1b4b;border:1px solid #a855f7;color:#e9d5ff;padding:3px 9px;border-radius:99px;font-size:11.5px;font-weight:800;">✨ เรียนรู้ท่าใหม่ ${unlockedMoves.length} ท่า!</span>`);
        }
        statsEl.innerHTML = pills.join(' ');
        btnClose.style.visibility = 'visible';
      }

      // Soft pulsing chime during accelerating morph phase
      if (t >= 1.1 && t < 3.05) {
        const expectedTicks = Math.floor((t - 1.1) * 3.5);
        if (expectedTicks > pulseTick) {
          pulseTick = expectedTicks;
          if (sound) sound.playSfx('sfx_ui_select');
        }
      }

      // 2. Draw Central Monster Sprite (Old -> Accelerating Morph -> New Majestic Form!)
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      let spr = oldEntry.canvas;
      let sil = oldSil;
      let silBlend = 0;
      let drawScale = 1.0;

      if (t < 1.1) {
        // Phase 1: Awakening gentle glow
        silBlend = Math.min(0.6, (t / 1.1) * 0.55);
        drawScale = 1.0 + Math.sin(t * 6) * 0.03;
      } else if (t < 3.1) {
        // Phase 2: Accelerating silhouette morph Old <-> New!
        const u = (t - 1.1) / 2.0; // 0..1
        const freq = 3.5 + u * u * 26;
        const showNew = Math.sin(u * Math.PI * freq) > 0;
        spr = showNew ? (newEntry.canvas || oldEntry.canvas) : oldEntry.canvas;
        sil = showNew ? (newSil || oldSil) : oldSil;
        silBlend = 0.65 + u * 0.35;
        drawScale = (showNew ? 1.08 : 0.94) + Math.sin(t * 18) * 0.06;
      } else {
        // Phase 4: Majestic Evolved Reveal!
        const post = t - 3.1;
        spr = newEntry.canvas || oldEntry.canvas;
        sil = newSil;
        silBlend = Math.max(0, 1 - post * 2.2);
        const bounce = post < 0.35 ? (1.28 - Math.sin((post / 0.35) * Math.PI * 0.5) * 0.16) : (1.12 + Math.sin(post * 3.2) * 0.03);
        drawScale = bounce;

        // Radiant Golden Halo behind Evolved Monster!
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const halo = ctx.createRadialGradient(cx, cy, 18, cx, cy, 175);
        halo.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
        halo.addColorStop(0.5, 'rgba(56, 189, 248, 0.22)');
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, 175, 0, Math.PI * 2);
        ctx.fill();
        // Rotating celebratory light rays
        for (let r = 0; r < 10; r++) {
          const a = (r / 10) * Math.PI * 2 + post * 0.65;
          ctx.fillStyle = 'rgba(254, 249, 195, 0.12)';
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a - 0.08) * 260, cy + Math.sin(a - 0.08) * 260);
          ctx.lineTo(cx + Math.cos(a + 0.08) * 260, cy + Math.sin(a + 0.08) * 260);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      const sz = Math.round(210 * drawScale);
      if (spr) {
        ctx.drawImage(spr, Math.round(cx - sz / 2), Math.round(cy - sz / 2), sz, sz);
      }
      if (sil && silBlend > 0.02) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, silBlend);
        ctx.drawImage(sil, Math.round(cx - sz / 2), Math.round(cy - sz / 2), sz, sz);
        ctx.restore();
      }
      ctx.restore();

      // 3. Expanding Supernova Shockwaves & Starburst Particles
      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        rg.age += 1 / 60;
        const u = Math.min(1, rg.age / rg.dur);
        const rad = rg.r + (rg.maxR - rg.r) * (1 - Math.pow(1 - u, 3));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.max(0, 1 - u);
        ctx.strokeStyle = rg.col;
        ctx.lineWidth = Math.max(1, rg.lw * (1 - u * 0.7));
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        if (u >= 1) rings.splice(i, 1);
      }

      for (let i = burst.length - 1; i >= 0; i--) {
        const p = burst[i];
        p.age += 1 / 60;
        p.x += p.vx * (1 / 60);
        p.y += p.vy * (1 / 60);
        p.vx *= 0.96;
        p.vy *= 0.96;
        const a = Math.max(0, 1 - p.age / p.life);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a;
        ctx.fillStyle = p.col;
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
        if (p.age >= p.life) burst.splice(i, 1);
      }

      // 4. Phase 3 Supernova Flash Curtain (t = 3.0..3.65s)
      if (t >= 2.95 && t < 3.65) {
        const fl = t < 3.15
          ? (t - 2.95) / 0.20
          : Math.max(0, 1 - (t - 3.15) / 0.50);
        ctx.save();
        ctx.fillStyle = `rgba(255, 253, 235, ${Math.min(1, fl).toFixed(2)})`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
  });
}
