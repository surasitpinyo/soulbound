import { tintShinyMonsterPixel } from './overworldRenderer.js';
import { dragonIdleHolds } from './dragonIdleTiming.js';

// A long rest, anticipation, the main pose, and anticipation again.
const holdsBySpecies = {
  355: [1000, 125, 220, 140],
  356: [420, 95, 175, 115],
  357: [940, 115, 195, 145],
  358: [1130, 145, 240, 150],
  359: [1080, 135, 250, 140],
  360: [990, 125, 205, 155],
  361: [820, 110, 185, 110],
  362: [1200, 160, 255, 155],
  363: [800, 145, 255, 145],
  364: [400, 95, 145, 105],
  365: [530, 115, 205, 115],
};
const frameSize = 128;
const idleSprites = new Map();

export function getBattleIdleCanvas(monster, elapsedMs) {
  const speciesId = Number(monster.species_id);
  const stage = Number(monster.stage);
  const form = `${speciesId}_s${stage}`;
  const legendaryHolds = stage === 1 ? holdsBySpecies[speciesId] : null;
  const holds = legendaryHolds ?? dragonIdleHolds[form];
  if (!holds) return null;

  let sprite = idleSprites.get(form);
  if (!sprite) {
    sprite = {
      duration: holds.reduce((sum, hold) => sum + hold, 0),
      normal: null,
      shiny: null,
    };
    idleSprites.set(form, sprite);
    const atlas = new Image();
    atlas.onload = () => {
      if (atlas.naturalWidth !== holds.length * frameSize || atlas.naturalHeight !== frameSize) return;
      const rawFrames = holds.map((_, frame) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = frameSize;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(atlas, frame * frameSize, 0, frameSize, frameSize, 0, 0, frameSize, frameSize);
        return canvas;
      });
      // Compute shared tight union bounding box across all frames so sprites fill the battle slot without jitter!
      let minX = frameSize, minY = frameSize, maxX = 0, maxY = 0;
      let hasOpaque = false;
      for (const c of rawFrames) {
        const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, frameSize, frameSize).data;
        for (let y = 0; y < frameSize; y++) {
          for (let x = 0; x < frameSize; x++) {
            if (d[(y * frameSize + x) * 4 + 3] > 20) {
              hasOpaque = true;
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }
      }
      if (hasOpaque && maxX > minX && maxY > minY) {
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const box = Math.max(bw, bh) + 4;
        const ox = Math.floor((box - bw) / 2);
        const oy = Math.floor((box - bh) / 2);
        sprite.normal = rawFrames.map((src) => {
          const out = document.createElement('canvas');
          out.width = out.height = box;
          const octx = out.getContext('2d');
          octx.imageSmoothingEnabled = false;
          octx.drawImage(src, minX, minY, bw, bh, ox, oy, bw, bh);
          return out;
        });
      } else {
        sprite.normal = rawFrames;
      }
    };
    atlas.src = legendaryHolds
      ? `assets/sprites/legendary-idle/${form}_idle_classic.png`
      : `assets/sprites/dragon-idle/${form}_atlas.png`;
  }
  if (!sprite.normal) return null;

  if (monster.is_shiny && !sprite.shiny) {
    sprite.shiny = sprite.normal.map((normal) => {
      const sz = normal.width;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = sz;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(normal, 0, 0);
      const image = ctx.getImageData(0, 0, sz, sz);
      for (let offset = 0; offset < image.data.length; offset += 4) {
        if (image.data[offset + 3] > 20) tintShinyMonsterPixel(image.data, offset);
      }
      ctx.putImageData(image, 0, 0);
      return canvas;
    });
  }

  let time = elapsedMs % sprite.duration;
  let frame = 0;
  while (frame < holds.length - 1 && time >= holds[frame]) {
    time -= holds[frame++];
  }
  return (monster.is_shiny ? sprite.shiny : sprite.normal)[frame];
}
