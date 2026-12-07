// SOULBOUND — Component C5: Rich 3-Voice 16-Bit Dark-Fantasy Web Audio Synth Engine
// 17 Distinct Biome-Matched BGM Compositions (Lead + Harmony/Arp + Bass + Percussion) + Full Gameplay/Battle SFX!

import { HANDHELD_SFX } from './handheldSfx.js?v=1.16.14';

const AUDIO_VERSION = new URL(import.meta.url).searchParams.get('v');

function audioAsset(path) {
  const url = new URL(`../../assets/audio/${path}`, import.meta.url);
  if (AUDIO_VERSION) url.searchParams.set('v', AUDIO_VERSION);
  return url;
}

const RECORDED_BATTLE_FALLBACKS = Object.freeze({
  bgm_battle_wild: 'bgm_battle_wild',
  bgm_battle_trainer: 'bgm_battle_trainer',
  bgm_battle_champion: 'bgm_battle_champion',
  bgm_battle_boss: 'bgm_battle_final',
  bgm_battle_final: 'bgm_battle_final',
  bgm_battle_pvp: 'bgm_battle_trainer',
});

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.bgmVol = 0.34;
    this.sfxVol = 0.65;
    this.muted = false;
    this.paused = false;
    this.currentBgmId = null;
    this.bgmTimer = null;
    this.musicRequest = null;
    this.recordedMusic = null;
    this.stepIdx = 0;
    this._noiseBuffer = null;
    this._sfxBank = null;
    this._sfxRequested = false;
  }

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.muted ? 0 : this.bgmVol;
      this.sfxGain.gain.value = this.muted ? 0 : this.sfxVol;
      this.bgmGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (!this.muted && !this.paused && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setPaused(p) {
    this.paused = Boolean(p);
    if (!this.ctx) return;
    if (this.paused || this.muted) {
      if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    } else if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setBgmVolume(v) {
    this.bgmVol = Math.max(0, Math.min(1, v));
    if (this.bgmGain) this.bgmGain.gain.value = this.muted ? 0 : this.bgmVol;
  }

  setSfxVolume(v) {
    this.sfxVol = Math.max(0, Math.min(1, v));
    if (this.sfxGain) this.sfxGain.gain.value = this.muted ? 0 : this.sfxVol;
  }

  setMuted(m) {
    this.muted = m;
    if (this.bgmGain) this.bgmGain.gain.value = m ? 0 : this.bgmVol;
    if (this.sfxGain) this.sfxGain.gain.value = m ? 0 : this.sfxVol;
    if (this.ctx) {
      if (m && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
      else if (!m && !this.paused && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }
  }

  playTone(freq, dur, type = 'square', delay = 0, vol = 0.25, dest = 'sfx', slideTo = null) {
    if (!freq || freq <= 0 || this.muted || this.paused) return;
    this.ensureCtx();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(dest === 'bgm' ? this.bgmGain : this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.025);
  }

  playNoise(dur, delay = 0, vol = 0.18, highpass = 800, dest = 'sfx') {
    if (this.muted || this.paused) return;
    this.ensureCtx();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    // Reuse a single pre-generated white-noise AudioBuffer instead of allocating every beat!
    if (!this._noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._noiseBuffer = buf;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter); filter.connect(gain); gain.connect(dest === 'bgm' ? this.bgmGain : this.sfxGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  // =========================================================================
  // FULL GAMEPLAY, STATUS, ELEMENTAL & BATTLE SFX
  // =========================================================================
  preloadSfx() {
    if (!this.ctx || this._sfxRequested) return;
    this._sfxRequested = true;
    const url = audioAsset('sfx/handheld-bank.wav');
    fetch(url).then((res) => {
      if (!res.ok) throw new Error(`SFX HTTP ${res.status}`);
      return res.arrayBuffer();
    }).then((bytes) => this.ctx.decodeAudioData(bytes))
      .then((buffer) => { this._sfxBank = buffer; })
      .catch(() => { /* Procedural sounds below still work offline. */ });
  }

  playAttackCast(element) {
    const id = `sfx_elem_${String(element || 'neutral').toLowerCase()}`;
    this.playSfx(Object.hasOwn(HANDHELD_SFX, id) ? id : 'sfx_elem_neutral');
  }

  playAttackImpact(effectiveness, critical) {
    this.playSfx(critical || effectiveness >= 2 ? 'sfx_hit_super'
      : effectiveness > 0 && effectiveness < 1 ? 'sfx_hit_resist' : 'sfx_hit_normal');
  }

  playSfx(sfxId) {
    if (this.muted || this.paused) return;
    this.ensureCtx();
    this.preloadSfx();
    const cue = Object.hasOwn(HANDHELD_SFX, sfxId) ? HANDHELD_SFX[sfxId] : null;
    if (this._sfxBank && cue && this.ctx.state === 'running') {
      const source = this.ctx.createBufferSource();
      source.buffer = this._sfxBank;
      source.connect(this.sfxGain);
      source.onended = () => source.disconnect();
      source.start(0, cue[0], cue[1]);
      return;
    }
    switch (sfxId) {
      case 'sfx_ui_select':
        this.playTone(435, 0.058, 'sine', 0, 0.09, 'sfx', 365); break;
      case 'sfx_ui_confirm':
        this.playTone(349, 0.075, 'sine', 0, 0.11);
        this.playTone(523, 0.118, 'sine', 0.043, 0.15); break;
      case 'sfx_ui_cancel':
        this.playTone(257, 0.12, 'triangle', 0, 0.13, 'sfx', 184); break;
      case 'sfx_ui_open':
        this.playTone(204, 0.09, 'sine', 0, 0.06, 'sfx', 410);
        this.playTone(370, 0.095, 'sine', 0.04, 0.11); break;
      case 'sfx_ui_back':
        this.playTone(383, 0.09, 'sine', 0, 0.10, 'sfx', 267); break;
      case 'sfx_ui_dialog':
        this.playTone(574, 0.075, 'sine', 0, 0.08, 'sfx', 473); break;
      case 'sfx_step_grass':
        this.playNoise(0.055, 0, 0.12, 1600); break;
      case 'sfx_ledge_jump':
        this.playTone(240, 0.14, 'triangle', 0, 0.25, 'sfx', 540);
        this.playTone(520, 0.09, 'triangle', 0.13, 0.18, 'sfx', 320); break;
      case 'sfx_warp_door':
        this.playTone(300, 0.16, 'sawtooth', 0, 0.14, 'sfx', 140);
        this.playNoise(0.08, 0.04, 0.1, 600); break;
      case 'sfx_chest_open':
        [523, 659, 784, 1046].forEach((f, i) => this.playTone(f, 0.14, 'square', i * 0.075, 0.2)); break;
      case 'sfx_heal':
      case 'sfx_heal_chime':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.playTone(f, 0.18, 'triangle', i * 0.08, 0.24)); break;
      case 'sfx_faint':
        this.playTone(360, 0.42, 'sawtooth', 0, 0.22, 'sfx', 72);
        this.playTone(270, 0.36, 'triangle', 0.08, 0.20, 'sfx', 55); break;
      case 'sfx_status':
        [440, 392, 466, 370].forEach((f, i) => this.playTone(f, 0.09, 'sawtooth', i * 0.055, 0.14)); break;
      case 'sfx_buff':
        [440, 554, 659, 880].forEach((f, i) => this.playTone(f, 0.10, 'triangle', i * 0.05, 0.18)); break;
      case 'sfx_debuff':
        [622, 523, 440, 349].forEach((f, i) => this.playTone(f, 0.10, 'triangle', i * 0.05, 0.18)); break;
      case 'sfx_battle_enter':
      case 'sfx_alert_exclaim':
        this.playTone(988, 0.06, 'square', 0, 0.26);
        this.playTone(1318, 0.16, 'square', 0.06, 0.28); break;
      case 'sfx_shiny_sparkle':
        [1046, 1318, 1568, 2093, 1568, 2093, 2637].forEach((f, i) => {
          this.playTone(f, 0.22, 'triangle', i * 0.065, 0.26);
          this.playTone(f * 1.5, 0.16, 'sine', i * 0.065 + 0.02, 0.14);
        });
        break;
      case 'sfx_hit_normal':
        this.playTone(187, 0.11, 'triangle', 0, 0.21, 'sfx', 101); break;
      case 'sfx_hit_super':
        this.playTone(157, 0.21, 'triangle', 0, 0.28, 'sfx', 67);
        this.playTone(283, 0.16, 'sine', 0.021, 0.12, 'sfx', 132); break;
      case 'sfx_hit_resist':
        this.playTone(363, 0.09, 'sine', 0, 0.15, 'sfx', 238); break;
      case 'sfx_elem_neutral':
        this.playTone(263, 0.07, 'sine', 0, 0.09, 'sfx', 193); break;
      case 'sfx_elem_fire':
        this.playTone(232, 0.17, 'triangle', 0, 0.16, 'sfx', 124); break;
      case 'sfx_elem_water':
        this.playTone(604, 0.13, 'sine', 0, 0.13, 'sfx', 256);
        this.playTone(382, 0.12, 'sine', 0.052, 0.10, 'sfx', 181); break;
      case 'sfx_elem_plant':
        this.playTone(312, 0.083, 'sine', 0, 0.105, 'sfx', 239);
        this.playTone(432, 0.068, 'sine', 0.065, 0.095, 'sfx', 312); break;
      case 'sfx_elem_earth':
        this.playTone(171, 0.174, 'triangle', 0, 0.18, 'sfx', 79); break;
      case 'sfx_elem_wind':
        this.playTone(255, 0.14, 'sine', 0, 0.11, 'sfx', 419); break;
      case 'sfx_elem_lightning':
        this.playTone(459, 0.075, 'triangle', 0, 0.13, 'sfx', 188);
        this.playTone(337, 0.091, 'triangle', 0.063, 0.11, 'sfx', 174); break;
      case 'sfx_elem_ice':
        this.playTone(532, 0.168, 'sine', 0, 0.13, 'sfx', 526);
        this.playTone(721, 0.145, 'sine', 0.033, 0.075, 'sfx', 707); break;
      case 'sfx_elem_poison':
        this.playTone(250, 0.128, 'sine', 0, 0.12, 'sfx', 202);
        this.playTone(448, 0.085, 'sine', 0.044, 0.09, 'sfx', 276); break;
      case 'sfx_elem_dark':
        this.playTone(241, 0.203, 'sine', 0, 0.15, 'sfx', 105); break;
      case 'sfx_elem_light':
        this.playTone(398, 0.187, 'sine', 0, 0.13, 'sfx', 393);
        this.playTone(587, 0.162, 'sine', 0.041, 0.10, 'sfx', 585); break;
      case 'sfx_pact_throw':
        this.playTone(360, 0.22, 'sine', 0, 0.20, 'sfx', 920); break;
      case 'sfx_pact_break':
        this.playNoise(0.10, 0, 0.13, 1650);
        this.playTone(560, 0.12, 'triangle', 0, 0.15, 'sfx', 170); break;
      case 'sfx_pact_shake':
        this.playTone(320, 0.08, 'triangle', 0, 0.18, 'sfx', 420);
        this.playTone(290, 0.08, 'triangle', 0.12, 0.16, 'sfx', 380); break;
      case 'sfx_pact_sealed':
        [523, 659, 784, 1046, 1568].forEach((f, i) => this.playTone(f, 0.24, 'square', i * 0.09, 0.20)); break;
      case 'sfx_level_up':
        [440, 554, 659, 880].forEach((f, i) => this.playTone(f, 0.16, 'square', i * 0.08, 0.20)); break;
      case 'sfx_evolve_fanfare':
        [392, 494, 587, 784, 988, 1175].forEach((f, i) => this.playTone(f, 0.24, 'square', i * 0.10, 0.22)); break;
      default:
        this.playTone(520, 0.07, 'square', 0, 0.14);
    }
  }

  // =========================================================================
  // 17 ZONE-MATCHED 3-VOICE 16-BIT DARK-FANTASY BGM COMPOSITIONS
  // =========================================================================
  stopBgm() {
    if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
    this.musicRequest?.abort();
    this.musicRequest = null;
    if (this.recordedMusic) {
      const { source, fade } = this.recordedMusic;
      this.recordedMusic = null;
      const t = this.ctx.currentTime;
      if (this.ctx.state === 'running') {
        fade.gain.cancelScheduledValues(t);
        fade.gain.setValueAtTime(fade.gain.value, t);
        fade.gain.linearRampToValueAtTime(0, t + 0.11);
        source.stop(t + 0.12);
      } else {
        source.stop();
      }
    }
    this.currentBgmId = null;
  }

  playZoneBgm(zoneId, fallbackId) {
    return this.playRecordedBgm(`map:${zoneId}`, `overworld/${zoneId}.ogg`, fallbackId);
  }

  playBgm(trackId) {
    if (trackId === 'bgm_title' || trackId === 'bgm_victory_fanfare') {
      const loop = trackId === 'bgm_title';
      return this.playRecordedBgm(`extra:${trackId}`, `extra/${trackId}.ogg`, loop ? null : trackId, loop);
    }
    if (Object.hasOwn(RECORDED_BATTLE_FALLBACKS, trackId)) {
      return this.playRecordedBgm(`battle:${trackId}`, `battle/${trackId}.ogg`, RECORDED_BATTLE_FALLBACKS[trackId]);
    }
    return this.playLegacyBgm(trackId);
  }

  async playRecordedBgm(trackId, path, fallbackId, loop = true) {
    this.ensureCtx();
    this.preloadSfx();
    if (this.currentBgmId === trackId) return;
    this.stopBgm();
    this.currentBgmId = trackId;
    const request = new AbortController();
    this.musicRequest = request;
    try {
      const url = audioAsset(path);
      const res = await fetch(url, { signal: request.signal });
      if (!res.ok) throw new Error(`Music HTTP ${res.status}`);
      const buffer = await this.ctx.decodeAudioData(await res.arrayBuffer());
      if (this.musicRequest !== request) return;

      const source = this.ctx.createBufferSource();
      const fade = this.ctx.createGain();
      const t = this.ctx.currentTime;
      source.buffer = buffer;
      source.loop = loop;
      source.loopEnd = buffer.duration;
      source.connect(fade);
      fade.connect(this.bgmGain);
      source.onended = () => {
        source.disconnect(); fade.disconnect();
        if (this.recordedMusic?.source === source) {
          this.recordedMusic = null;
          this.currentBgmId = null;
        }
      };
      fade.gain.setValueAtTime(0, t);
      fade.gain.linearRampToValueAtTime(1, t + 0.18);
      source.start(t);
      this.recordedMusic = { source, fade };
    } catch {
      if (this.musicRequest === request) {
        // Preserve music even if the asset isn't cached or this device can't decode Ogg.
        if (fallbackId) this.playLegacyBgm(fallbackId);
        this.currentBgmId = trackId;
      }
    } finally {
      if (this.musicRequest === request) this.musicRequest = null;
    }
  }

  playLegacyBgm(trackId) {
    this.ensureCtx();
    if (this.currentBgmId === trackId) return;
    this.stopBgm();
    this.currentBgmId = trackId;
    this.stepIdx = 0;

    const PATTERNS = {
      // 1. Border Town — Warm medieval folk harp & flute (A minor / C major)
      bgm_border_town: {
        bpm: 102, wave: 'triangle', arpWave: 'sine', perc: false,
        lead: [440,0,523,659, 587,0,523,440, 392,0,493,587, 523,0,440,0],
        arp:  [220,329,440,329, 261,329,392,329, 196,293,392,293, 220,261,329,261],
        bass: [110,110,130,130, 98,98,110,110],
      },
      // 2. Mistwood Forest — Crisp adventurous forest melody (E minor)
      bgm_mistwood_route: {
        bpm: 124, wave: 'triangle', arpWave: 'sine', perc: true,
        lead: [329,392,440,493, 440,392,329,293, 329,0,440,523, 493,440,392,329],
        arp:  [164,246,329,246, 196,293,392,293, 146,220,293,220, 164,246,329,246],
        bass: [164,164,196,196, 146,146,164,164],
      },
      // 3. Silver River & Waterfalls — Shimmering flowing aquatic arpeggios (G major / E dorian)
      bgm_silver_river: {
        bpm: 112, wave: 'sine', arpWave: 'triangle', perc: false,
        lead: [587,0,659,784, 740,659,587,0, 493,587,659,740, 659,587,493,0],
        arp:  [392,493,587,784, 329,493,659,493, 293,440,587,440, 392,493,587,493],
        bass: [196,196,164,164, 146,146,196,196],
      },
      // 4. Iron Empire Highlands & Caldera — Heavy marching steel war anthem (C minor)
      bgm_iron_empire: {
        bpm: 130, wave: 'sawtooth', arpWave: 'square', perc: true,
        lead: [261,0,311,392, 349,311,261,246, 261,0,392,466, 415,392,349,311],
        arp:  [130,196,261,196, 155,196,233,196, 130,196,261,196, 146,196,246,196],
        bass: [130,130,103,103, 116,116,98,130],
      },
      // 5. Solar Plains & Sunfire Sanctum — Soaring heroic sunlit fanfare (D major)
      bgm_solar_plains: {
        bpm: 128, wave: 'square', arpWave: 'triangle', perc: true,
        lead: [587,0,740,880, 740,0,659,587, 493,587,740,880, 987,880,740,0],
        arp:  [293,370,440,587, 220,330,440,330, 246,370,493,370, 293,370,440,587],
        bass: [146,146,110,110, 123,123,146,146],
      },
      // 6. Sacred Covenant Woods & Wilds — Ethereal mystic emerald chimes (F# dorian)
      bgm_sacred_woods: {
        bpm: 106, wave: 'sine', arpWave: 'sine', perc: false,
        lead: [740,0,880,987, 880,740,659,0, 587,659,740,880, 740,0,587,0],
        arp:  [370,440,554,740, 330,440,659,440, 293,440,587,440, 370,440,554,440],
        bass: [185,185,164,164, 146,146,185,185],
      },
      // 7. Frost Pillar Glacier — Crystalline sparkling ice music-box (E minor high bells)
      bgm_frost_glacier: {
        bpm: 98, wave: 'sine', arpWave: 'triangle', perc: false,
        lead: [987,0,1175,1318, 1175,0,987,880, 784,0,987,1175, 1318,0,987,0],
        arp:  [659,784,987,784, 587,740,880,740, 523,659,784,659, 659,784,987,784],
        bass: [164,0,146,0, 130,0,164,0],
      },
      // 8. Obsidian Desert & Scorpion Canyon — Exotic D Phrygian desert mystique
      bgm_obsidian_desert: {
        bpm: 114, wave: 'triangle', arpWave: 'sawtooth', perc: true,
        lead: [293,311,370,440, 370,311,293,0, 440,466,440,370, 311,293,261,0],
        arp:  [146,220,293,220, 155,220,311,220, 146,220,293,220, 130,196,261,196],
        bass: [146,146,155,146, 130,130,146,146],
      },
      // 9. Dungeon Crypt / Necropolis / Nocturne Mire — Haunting gothic organ (F# minor)
      bgm_dungeon_crypt: {
        bpm: 92, wave: 'triangle', arpWave: 'sine', perc: false,
        lead: [185,0,220,0, 207,185,164,0, 185,220,246,0, 220,0,185,0],
        arp:  [370,440,554,440, 329,415,493,415, 370,440,554,440, 293,370,440,370],
        bass: [92,0,92,0, 82,0,92,0],
      },
      // 10. Abyssal Core / Monolith Spire / Rift Depths — Ominous dark arcane pulse (D# minor)
      bgm_abyssal_core: {
        bpm: 118, wave: 'sawtooth', arpWave: 'triangle', perc: true,
        lead: [311,0,370,349, 311,0,277,233, 311,370,466,0, 415,370,349,0],
        arp:  [155,233,311,233, 138,207,277,207, 155,233,311,233, 146,220,293,220],
        bass: [77,77,92,92, 69,69,77,77],
      },
      // 11. Western Port — Breezy maritime harbor sea-shanty (G major)
      bgm_western_port: {
        bpm: 120, wave: 'triangle', arpWave: 'square', perc: true,
        lead: [392,493,587,659, 587,493,440,392, 440,493,523,587, 659,587,493,0],
        arp:  [196,293,392,293, 261,329,392,329, 220,293,370,293, 196,293,392,293],
        bass: [196,196,130,130, 146,146,196,196],
      },
      // 12. Forgotten Moon Tower — Celestial midnight bell nocturne (B minor)
      bgm_moon_tower: {
        bpm: 86, wave: 'sine', arpWave: 'sine', perc: false,
        lead: [493,0,587,659, 740,0,659,587, 554,0,493,440, 493,0,370,0],
        arp:  [246,370,493,740, 220,330,440,659, 196,293,392,587, 246,370,493,370],
        bass: [123,0,146,0, 110,0,123,0],
      },
      // 13-17. Battle & Victory Themes!
      bgm_battle_wild: {
        bpm: 150, wave: 'square', arpWave: 'triangle', perc: true,
        lead: [329,329,392,440, 329,493,440,392, 349,349,440,493, 523,493,440,392],
        arp:  [164,246,329,246, 196,293,392,293, 174,261,349,261, 164,246,329,246],
        bass: [164,196,164,220, 174,196,174,164],
      },
      bgm_battle_trainer: {
        bpm: 156, wave: 'square', arpWave: 'sawtooth', perc: true,
        lead: [293,349,440,523, 440,392,349,329, 293,440,587,523, 440,392,349,293],
        arp:  [146,220,293,220, 174,261,349,261, 146,220,293,220, 130,196,261,196],
        bass: [146,146,174,174, 130,130,146,164],
      },
      bgm_battle_champion: {
        bpm: 164, wave: 'square', arpWave: 'sawtooth', perc: true,
        lead: [261,311,392,523, 466,392,349,311, 293,349,440,587, 523,466,392,349],
        arp:  [130,196,261,311, 174,233,349,233, 146,220,293,349, 196,246,392,246],
        bass: [130,130,155,155, 146,146,174,196],
      },
      bgm_battle_final: {
        bpm: 174, wave: 'sawtooth', arpWave: 'square', perc: true,
        lead: [293,349,440,587, 554,440,349,293, 329,440,523,659, 587,523,440,349],
        arp:  [146,220,293,349, 138,220,277,349, 164,246,329,440, 146,220,293,440],
        bass: [146,146,110,110, 130,130,146,174],
      },
      bgm_victory_fanfare: {
        bpm: 144, wave: 'square', arpWave: 'triangle', perc: false,
        lead: [587,587,587,740, 880,0,740,880, 1175,0,0,0, 0,0,0,0],
        arp:  [293,370,440,587, 440,554,659,880, 587,0,0,0, 0,0,0,0],
        bass: [146,146,185,220, 293,0,0,0],
      },
    };

    const pat = PATTERNS[trackId] || PATTERNS.bgm_mistwood_route;
    const stepMs = Math.round((60 / pat.bpm / 2) * 1000);
    const isBattle = trackId.includes('battle');

    this.bgmTimer = setInterval(() => {
      if (this.muted || this.paused || (typeof document !== 'undefined' && document.hidden)) return;
      const i = this.stepIdx % pat.lead.length;
      const bi = Math.floor(i / 2) % pat.bass.length;
      const lf = pat.lead[i];
      const af = pat.arp ? pat.arp[i % pat.arp.length] : 0;
      const bf = pat.bass[bi];

      if (lf > 0) this.playTone(lf, (stepMs / 1000) * 0.90, pat.wave || 'triangle', 0, isBattle ? 0.13 : 0.16, 'bgm');
      if (af > 0) this.playTone(af, (stepMs / 1000) * 0.72, pat.arpWave || 'sine', 0, 0.065, 'bgm');
      if (i % 2 === 0 && bf > 0) this.playTone(bf, (stepMs / 1000) * 1.45, 'triangle', 0, 0.19, 'bgm');
      if (pat.perc && (i % 4 === 2 || (isBattle && i % 8 === 7))) {
        this.playNoise(0.038, 0, isBattle ? 0.075 : 0.04, 2100, 'bgm');
      }

      this.stepIdx++;
      if (trackId === 'bgm_victory_fanfare' && this.stepIdx >= pat.lead.length) this.stopBgm();
    }, stepMs);
  }
}
