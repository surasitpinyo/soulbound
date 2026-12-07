// Opening-only partner reveal. All coordinates are logical battle-canvas pixels.
export const PACT_SUMMON_SECONDS = 0.86;
export const PACT_SUMMON_STAGGER = 0.11;
const TAU = Math.PI * 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
const smooth = (x) => { const p = clamp(x); return p * p * (3 - 2 * p); };
const THEME = {
  Fire: ['#ffbb74', '#fff2c7'], Water: ['#7dd3fc', '#d5faff'],
  Plant: ['#8fe3aa', '#e1ffd0'], Earth: ['#e9af75', '#fff0c2'],
  Wind: ['#8ceae0', '#e5fff3'], Ice: ['#9ddafa', '#effcff'],
  Lightning: ['#e9ce79', '#fcf9cf'], Poison: ['#c6a1ed', '#f6e3ff'],
  Light: ['#ffd884', '#fff5c7'], Dark: ['#aaa0ff', '#e9e2ff'],
  Neutral: ['#87d5ca', '#ebffe1'],
};

export function pactSummonPose(age, slot = 0) {
  const p = clamp((age - slot * PACT_SUMMON_STAGGER) / PACT_SUMMON_SECONDS);
  const reveal = smooth((p - 0.29) / 0.29);
  const settle = smooth((p - 0.61) / 0.25);
  return {
    p, alpha: reveal,
    scale: 0.62 + 0.38 * reveal + 0.033 * Math.sin(Math.PI * settle),
    lift: 28 * Math.sin(Math.PI * clamp((p - 0.29) / 0.57)),
    active: p < 1,
  };
}

function ellipse(ctx, x, y, rx, ry, a = 0, b = TAU) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, a, b);
  ctx.stroke();
}
function diamond(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.moveTo(x, y - ry);
  ctx.lineTo(x + rx, y);
  ctx.lineTo(x, y + ry);
  ctx.lineTo(x - rx, y);
  ctx.closePath();
}

export function drawPactSummon(ctx, x, y, size, pose, element, layer) {
  const {p} = pose;
  if (p <= 0 || p >= 1) return;
  const [hue, core] = THEME[element] || THEME.Neutral;
  const inherited = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 184, size / 184);
  if (layer === 'back') {
    const build = ease(p / 0.25);
    const fade = 1 - smooth((p - 0.51) / 0.47);
    if (fade > 0) {
      ctx.globalAlpha = inherited * build * fade * 0.88;
      ctx.save();
      ctx.scale(1, 0.28);
      const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 90);
      glow.addColorStop(0, hue + '91');
      glow.addColorStop(0.57, hue + '35');
      glow.addColorStop(1, hue + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(-90, -90, 180, 180);
      ctx.restore();
      ctx.strokeStyle = hue;
      ctx.lineWidth = 2.3;
      ellipse(ctx, 0, 0, 15 + 62 * build, 5 + 16 * build, -Math.PI / 2, -Math.PI / 2 + TAU * build);
      ctx.strokeStyle = core;
      ctx.lineWidth = 1.2;
      ellipse(ctx, 0, 0, 13 + 51 * build, 4 + 13.5 * build, Math.PI / 2, Math.PI / 2 + TAU * build);
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8 + p * 1.4;
        diamond(ctx, Math.cos(a) * 83 * build, Math.sin(a) * 23 * build, 3.2, 1.8);
        ctx.stroke();
      }
    }
    const veil = Math.sin(Math.PI * smooth((p - 0.12) / 0.56));
    if (veil > 0) {
      ctx.globalAlpha = inherited * veil * 0.71;
      const grad = ctx.createLinearGradient(0, -142, 0, 5);
      grad.addColorStop(0, hue + '00');
      grad.addColorStop(0.52, hue + '29');
      grad.addColorStop(0.90, hue + '9c');
      grad.addColorStop(1, core + 'ba');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-32, 2);
      ctx.lineTo(-19, -145);
      ctx.lineTo(19, -145);
      ctx.lineTo(32, 2);
      ctx.fill();
      ctx.strokeStyle = core;
      ctx.lineWidth = 1.5;
      const cy = -37 - 72 * p;
      diamond(ctx, 0, cy, 11, 16);
      ctx.stroke();
      diamond(ctx, 0, cy, 5, 8);
      ctx.stroke();
    }
  } else {
    const wave = clamp((p - 0.40) / 0.47);
    if (wave > 0 && wave < 1) {
      ctx.globalAlpha = inherited * Math.sin(Math.PI * wave) * 0.80;
      ctx.strokeStyle = core;
      ctx.lineWidth = 1.6;
      ellipse(ctx, 0, 0, 44 + 63 * ease(wave), 11 + 17 * ease(wave), 0, Math.PI);
    }
    for (let i = 0; i < 21; i++) {
      const q = (p - 0.13 - (i % 6) * 0.057) / (0.41 + (i % 3) * 0.049);
      if (q <= 0 || q >= 1) continue;
      const a = i * 2.399963 + q * 0.63;
      const spread = 31 + (i % 6) * 8.7 + q * 14;
      const px = Math.cos(a) * spread;
      const py = Math.sin(a) * spread * 0.22 - q * (49 + (i % 7) * 11);
      ctx.globalAlpha = inherited * Math.sin(Math.PI * q) * (i % 3 ? 0.72 : 0.95);
      ctx.fillStyle = i % 3 ? hue : core;
      const dot = (i % 5 === 0 ? 3.5 : 2.2) * (1 - q * 0.52);
      diamond(ctx, px, py, dot, dot * 1.7);
      ctx.fill();
    }
  }
  ctx.restore();
}
