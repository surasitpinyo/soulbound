// Local elemental accents for the battle canvas. These draw only; they never
// own impact callbacks, timers, combat state or full-screen flashes.
const TAU = Math.PI * 2;

// Visual intensity only. Power still goes through the existing battle and
// timing paths; Status effects without attack power retain their own cues.
export function skillVfxPower(power) {
  const value = Number(power);
  return Math.max(0, Math.min(1, ((Number.isFinite(value) ? value : 60) - 30) / 100));
}
const PROFILE = {
  // count, spread, lift, turn, end fall
  Fire:      [10, 78, 50, 0.65, 20],
  Water:     [ 8, 66, 38, 0.28, 44],
  Plant:     [ 8, 58, 34, 1.20, 14],
  Earth:     [ 8, 72, 31, 0.15, 64],
  Wind:      [ 6, 87, 28, 2.15,  0],
  Lightning: [ 7, 66, 24, 0.35,  0],
  Ice:       [ 8, 72, 36, 0.32, 29],
  Poison:    [ 7, 49, 66, 0.90,  0],
  Light:     [ 7, 70, 35, 0.68,  0],
  Dark:      [ 8, 63, 30, 1.72,  0],
  Neutral:   [ 6, 65, 22, 0.18, 22],
};

function mark(ctx, element, s, color, core) {
  ctx.lineWidth = Math.max(1, s * 0.16);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.beginPath();
  switch (element) {
    case 'Fire': {
      const px = Math.max(1, Math.round(s * 0.36));
      ctx.fillRect(-px * 3, 0, px * 2, px);
      ctx.fillRect(-px, -px, px * 2, px * 2);
      ctx.fillStyle = core;
      ctx.fillRect(0, -px, px, px);
      return;
    }
    case 'Water':
      ctx.moveTo(0, -s * 1.25);
      ctx.bezierCurveTo(s * 1.35, 0, s * 0.87, s, 0, s);
      ctx.bezierCurveTo(-s * 0.87, s, -s * 1.35, 0, 0, -s * 1.25);
      ctx.fill();
      ctx.fillStyle = core;
      ctx.fillRect(-s * 0.38, s * 0.08, Math.max(1, s * 0.34), Math.max(1, s * 0.22));
      return;
    case 'Plant':
      ctx.moveTo(-s * 1.2, s * 0.65);
      ctx.quadraticCurveTo(-s * 0.55, -s * 1.2, s * 1.25, -s * 0.74);
      ctx.quadraticCurveTo(s * 0.95, s * 0.92, -s * 1.2, s * 0.65);
      ctx.fill();
      ctx.beginPath();
      ctx.strokeStyle = core;
      ctx.moveTo(-s, s * 0.56); ctx.lineTo(s * 0.63, -s * 0.36); ctx.stroke();
      return;
    case 'Earth':
      ctx.moveTo(-s, -s * 0.42); ctx.lineTo(-s * 0.35, -s);
      ctx.lineTo(s * 0.72, -s * 0.66); ctx.lineTo(s, s * 0.14);
      ctx.lineTo(s * 0.22, s * 0.73); ctx.lineTo(-s * 0.82, s * 0.46);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.strokeStyle = core;
      ctx.moveTo(-s * 0.74, -s * 0.37); ctx.lineTo(-s * 0.27, -s * 0.69); ctx.lineTo(s * 0.54, -s * 0.5); ctx.stroke();
      return;
    case 'Wind':
      ctx.moveTo(-s * 3.5, s * 0.7);
      ctx.quadraticCurveTo(-s, -s * 1.75, s * 3.1, -s * 0.3);
      ctx.quadraticCurveTo(s * 0.6, -s * 0.38, -s * 3.5, s * 0.7);
      ctx.fill(); return;
    case 'Lightning':
      ctx.moveTo(-s * 2.0, s * 0.54); ctx.lineTo(-s * 0.6, -s * 0.7);
      ctx.lineTo(-s * 0.04, s * 0.35); ctx.lineTo(s * 1.68, -s * 0.66); ctx.stroke();
      return;
    case 'Ice':
      ctx.moveTo(0, -s * 1.55); ctx.lineTo(s * 0.64, -s * 0.26); ctx.lineTo(0, s * 1.55); ctx.lineTo(-s * 0.64, s * 0.26);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.strokeStyle = core;
      ctx.moveTo(0, -s * 1.55); ctx.lineTo(0, s * 1.55); ctx.stroke(); return;
    case 'Poison':
      ctx.arc(0, 0, s * 0.82, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(s * 0.84, -s * 0.85, s * 0.25, 0, TAU); ctx.fill();
      return;
    case 'Light':
      ctx.moveTo(0, -s * 1.6); ctx.lineTo(s * 0.28, -s * 0.25);
      ctx.lineTo(s * 1.22, 0); ctx.lineTo(s * 0.28, s * 0.25);
      ctx.lineTo(0, s * 1.6); ctx.lineTo(-s * 0.28, s * 0.25);
      ctx.lineTo(-s * 1.22, 0); ctx.lineTo(-s * 0.28, -s * 0.25);
      ctx.closePath(); ctx.fill(); return;
    case 'Dark':
      ctx.moveTo(-s * 1.7, s * 0.82);
      ctx.quadraticCurveTo(-s * 0.65, -s * 1.62, s * 1.7, -s * 0.65);
      ctx.quadraticCurveTo(s * 0.25, -s * 0.66, -s * 1.7, s * 0.82);
      ctx.fill(); return;
    default:
      ctx.moveTo(-s * 1.62, 0); ctx.lineTo(s * 1.08, -s * 0.32);
      ctx.lineTo(s * 0.54, s * 0.38); ctx.closePath(); ctx.fill();
  }
}

export function drawElementalAccent(ctx, fx, pal) {
  const element = Object.prototype.hasOwnProperty.call(PROFILE, fx.element) ? fx.element : 'Neutral';
  const [count, spread, lift, turn, fall] = PROFILE[element];
  const support = fx.type === 'support';
  const impactAt = fx.impactAt || 0.28;
  const charging = !support && fx.age < impactAt;
  const span = Math.min(element === 'Lightning' ? 0.33 : 0.46, fx.duration - impactAt);
  const u = support ? Math.min(1, fx.age / fx.duration) : charging ? fx.age / impactAt : (fx.age - impactAt) / span;
  if (!Number.isFinite(u) || u < 0 || u >= 1) return;
  const x = support ? fx.x : charging ? (fx.ax ?? fx.tx) : fx.tx;
  const y = support ? fx.y + 18 : charging ? (fx.ay ?? fx.ty) : fx.ty;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const signature = fx.type === 'signature';
  const scale = fx.scale || 1;
  const powerLevel = fx.vfxPower ?? 0.5;
  const punch = 0.72 + 0.46 * powerLevel;
  const n = charging ? Math.min(3 + Math.round(powerLevel * 2), count)
    : support ? Math.min(6, count)
    : Math.max(4, Math.round(count * (0.66 + powerLevel * (signature ? 0.48 : 0.65))));
  const seed = Number.isFinite(fx.seed) ? fx.seed : x * 0.075 + y * 0.035;
  const orbit = charging || support;
  const fastFall = element === 'Water' || element === 'Earth' || element === 'Ice';
  const floats = element === 'Poison' || element === 'Light';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    // Stagger release and fade without touching the battle's RNG or timers.
    const variant = (i * 7 % 11) / 10;
    const delay = orbit ? variant * 0.14 : (i % 4) * (element === 'Lightning' ? 0.03 : 0.07);
    const progress = (u - delay) / ((1 - delay) * (0.74 + variant * 0.26));
    if (progress <= 0 || progress >= 1) continue;
    const q = 1 - (1 - progress) ** (element === 'Earth' ? 2.7 : 2.0);
    const a = seed + i * TAU / n + progress * (orbit ? 1.55 : turn) + (variant - 0.5) * 0.44;
    const distance = charging ? 38 - q * 28 : support ? 31 + q * 18 : 14 + q * (spread + 19);
    const length = distance * (0.68 + variant * 0.40) * scale * (support ? 1 : punch);
    const bob = Math.sin(progress * TAU + i * 1.7);
    let h;
    if (charging) h = -(1 - progress) * lift * 0.22;
    else if (support) h = fx.kind === 'debuff' ? progress * 38 - 21 : -progress * lift;
    else if (fastFall) h = -Math.sin(Math.PI * progress) * lift + progress ** 2 * fall;
    else if (floats) h = -q * lift * (0.68 + variant * 0.32) + bob * 6;
    else h = -Math.sin(Math.PI * progress) * lift + progress ** 2 * fall + bob * 4;
    const px = x + Math.cos(a) * length;
    const py = y + Math.sin(a) * length * (support ? 0.33 : 0.46) + h * scale;
    const s = (4.6 + variant * 5.9) * scale * (orbit ? 0.80 : (1 - progress * 0.52) * punch);
    const onset = Math.min(1, progress / (element === 'Lightning' ? 0.05 : 0.12));
    const fade = orbit ? Math.sin(progress * Math.PI) ** 1.1 * (support ? 0.76 : 0.66)
      : onset * (1 - progress) ** 1.25 * (signature ? 0.63 + powerLevel * 0.28 : 0.66 + powerLevel * 0.34);
    ctx.save();
    ctx.globalAlpha = fade * (0.71 + variant * 0.29);
    ctx.translate(Math.round(px / 2) * 2, Math.round(py / 2) * 2);
    if (element !== 'Water' && element !== 'Poison') ctx.rotate(a + (element === 'Wind' ? Math.PI / 2 : progress * turn));
    const color = element === 'Fire'
      ? (progress < 0.26 ? pal.core : progress < 0.57 ? pal.glow : pal.mid)
      : i % 3 === 0 && progress < 0.42 ? pal.core : i % 3 === 1 ? pal.glow : pal.mid;
    mark(ctx, element, s, color, progress < 0.56 ? pal.core : pal.glow);
    ctx.restore();
  }
  ctx.restore();
}
