/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Pokémon-Style Turn-Based Battle Dialog & Animation Director
 *
 * Ensures battle dialogue, VFX, HP drain, status callouts, capture shakes, and EXP/Level-Up
 * play sequentially with natural Pokémon-style pacing delays (smooth & readable, never instant spam!).
 */

export const BATTLE_PACING_PRESETS = {
  relaxed: {
    name_th: 'ช้าสบายตา (1.25×)',
    scale: 1.25,
    charMs: 24,
  },
  normal: {
    name_th: 'มาตรฐาน (1.0×)',
    scale: 1.0,
    charMs: 18,
  },
  brisk: {
    name_th: 'กระชับ (0.72×)',
    scale: 0.72,
    charMs: 12,
  },
};

export const BASE_DELAYS_MS = {
  betweenActions:    450, // Breathing beat between faster monster's turn & slower monster's turn
  sendOut:           650,
  shinySparkle:      950,
  moveAnnounce:      520, // Hold after "X ใช้ท่า Y!" before impact VFX hits
  vfxImpact:         640, // Wait for full skill animation + impact flash to finish BEFORE HP drops!
  hpDrain:           520, // Smooth eased HP bar drain duration BEFORE faint can happen!
  calloutEffective:  720, // "ได้ผลดีเยี่ยม!" / "ไม่ค่อยได้ผล..."
  calloutCritBane:   680, // "คริติคอล!" / "สังหารเผ่า!"
  statusApplied:     660,
  statChange:        580,
  healBeat:          520,
  turnSkipped:       720,
  moveMissed:        680,
  faintBeat:         920, // Dramatic KO drop + fade-out AFTER HP reaches 0!
  expGain:           700, // Smooth EXP bar fill
  levelUpFanfare:   1150, // Celebration hold on Level-Up
  captureThrow:      520,
  captureShake:      680, // Each suspenseful Soul-Seal wobble (×1..3)
  captureCaught:    1150,
  battleEnd:         950,
};

const STAT_TH = { atk: 'พลังโจมตี', def: 'พลังป้องกัน', spa: 'พลังเวท', spd: 'กันเวท', spe: 'ความเร็ว' };
const STATUS_TH = {
  Burn: 'เผาไหม้ (Burn)',
  Frostbite: 'น้ำแข็งกัด (Frostbite)',
  Shock: 'ช็อตไฟฟ้า (Shock)',
  Toxic: 'พิษร้ายแรง (Toxic)',
  Curse: 'ต้องสาป (Curse)',
  Bleed: 'เลือดออก (Bleed)',
  Stagger: 'ชะงัก (Stagger)',
  Root: 'พันธนาการ (Root)',
  Blind: 'ตาพร่า (Blind)',
  Soaked: 'เปียกชุ่ม (Soaked)',
  Sunder: 'เกราะแตก (Sunder)',
};

export class BattleTurnDirector {
  /**
   * @param {Object} hooks UI/Renderer callbacks:
   *   - onDialog(text, meta)
   *   - onMoveVfx(event)
   *   - onDamage(event, durationMs)
   *   - onHeal(event, durationMs)
   *   - onStatus(event)
   *   - onFaint(event)
   *   - onExp(event, durationMs)
   *   - onCapture(event, step, shakeIdx)
   *   - onSendOut(event)
   *   - onSfx(sfxId)
   */
  constructor(hooks = {}, preset = 'normal') {
    this.hooks = hooks;
    this.presetKey = BATTLE_PACING_PRESETS[preset] ? preset : 'normal';
    this.speedMult = 1;
    this.playing = false;
    this._nudgeResolve = null;
    this._abortToken = 0;
  }

  setPreset(presetKey) {
    if (BATTLE_PACING_PRESETS[presetKey]) this.presetKey = presetKey;
  }

  setSpeedMult(mult) {
    const m = Number(mult);
    this.speedMult = [1, 2, 3].includes(m) ? m : 1;
  }

  getSpeedMult() {
    return this.speedMult || 1;
  }

  /** Gently finishes the current hold wait if the player clicks or presses Space (never skips whole turn!) */
  nudge() {
    if (this._nudgeResolve) {
      const fn = this._nudgeResolve;
      this._nudgeResolve = null;
      fn();
    }
  }

  cancel() {
    this._abortToken += 1;
    this.nudge();
    this.playing = false;
  }

  _ms(baseMs) {
    const p = BATTLE_PACING_PRESETS[this.presetKey] || BATTLE_PACING_PRESETS.normal;
    const spd = this.speedMult || 1;
    return Math.max(55, Math.round((baseMs * p.scale) / spd));
  }

  _wait(ms, token, nudgeable = true) {
    return new Promise((resolve) => {
      if (token !== this._abortToken) return resolve();
      const timer = setTimeout(() => {
        if (this._nudgeResolve === done) this._nudgeResolve = null;
        resolve();
      }, ms);
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      if (nudgeable) this._nudgeResolve = done;
    });
  }

  /** Smooth Pokémon typewriter text display + readable hold delay */
  async say(text, holdMs, token, meta = {}) {
    if (token !== this._abortToken) return;
    const p = BATTLE_PACING_PRESETS[this.presetKey] || BATTLE_PACING_PRESETS.normal;
    const spd = this.speedMult || 1;
    const chars = Array.from(String(text || ''));
    const stepSize = spd >= 3 ? 4 : (spd >= 2 ? 2 : 1);
    const charDelay = Math.max(4, Math.round(p.charMs / spd));
    let acc = '';
    let nudgedEarly = false;

    const prevNudge = this._nudgeResolve;
    this._nudgeResolve = () => { nudgedEarly = true; };

    for (let i = 0; i < chars.length; i += stepSize) {
      if (token !== this._abortToken) return;
      acc += chars.slice(i, i + stepSize).join('');
      if (this.hooks.onDialog) this.hooks.onDialog(acc, { ...meta, typing: true });
      if (nudgedEarly) {
        if (this.hooks.onDialog) this.hooks.onDialog(text, { ...meta, typing: false });
        break;
      }
      await new Promise((r) => setTimeout(r, charDelay));
    }
    this._nudgeResolve = prevNudge;
    if (this.hooks.onDialog) this.hooks.onDialog(text, { ...meta, typing: false });
    await this._wait(this._ms(holdMs), token, true);
  }

  /**
   * Play an entire turn's BattleEngine events sequentially with authentic Pokémon pacing!
   */
  async playTurnEvents(events = []) {
    const token = ++this._abortToken;
    this.playing = true;
    let actionCount = 0;

    try {
      for (const ev of events) {
        if (token !== this._abortToken) break;
        if (!ev || !ev.type) continue;

        if (ev.type === 'turn_order') {
          if (this.hooks.onTurnOrder) this.hooks.onTurnOrder(ev);
          continue;
        }

        if (ev.type === 'send_out') {
          if (this.hooks.onSendOut) this.hooks.onSendOut(ev);
          const sideLabel = ev.side === 'player' ? 'ส่งคู่หู' : 'ศัตรูส่ง';
          await this.say(`${sideLabel} ${ev.name} ลงสู่สนาม!`, BASE_DELAYS_MS.sendOut, token, ev);
          continue;
        }

        if (ev.type === 'shiny_intro') {
          if (this.hooks.onSfx) this.hooks.onSfx('sfx_shiny_sparkle');
          if (this.hooks.onShinyIntro) this.hooks.onShinyIntro(ev);
          await this.say(`✨ ${ev.name} เปล่งประกาย Soul-Glint Shiny (${ev.shiny_theme})!`, BASE_DELAYS_MS.shinySparkle, token, ev);
          continue;
        }

        if (ev.type === 'move_use') {
          if (actionCount > 0) {
            await this._wait(this._ms(BASE_DELAYS_MS.betweenActions), token, false);
          }
          actionCount += 1;
          const moveLabel = ev.skill_name_th || ev.skill_name || ev.skill_id;
          await this.say(`${ev.actorName} ใช้ท่า ${moveLabel}!`, BASE_DELAYS_MS.moveAnnounce, token, ev);
          if (this.hooks.onMoveVfx) this.hooks.onMoveVfx(ev);
          await this._wait(this._ms(BASE_DELAYS_MS.vfxImpact), token, false);
          continue;
        }

        if (ev.type === 'damage') {
          const drainMs = this._ms(BASE_DELAYS_MS.hpDrain);
          if (this.hooks.onDamage) this.hooks.onDamage(ev, drainMs);
          await this._wait(drainMs, token, false);

          if (ev.crit) {
            await this.say('💥 โดนจุดตาย! (Critical Hit!)', BASE_DELAYS_MS.calloutCritBane, token, ev);
          }
          if (ev.tribeBane) {
            await this.say('⚔️ อาวุธสังหารเผ่าทำงาน! (Tribe Bane!)', BASE_DELAYS_MS.calloutCritBane, token, ev);
          } else if (ev.tribeWard) {
            await this.say('🛡️ เครื่องรางต้านเผ่าลดความเสียหายลง!', BASE_DELAYS_MS.calloutCritBane, token, ev);
          }
          if (ev.effectiveness >= 2) {
            await this.say('🔥 ได้ผลดีเยี่ยม! (Super Effective!)', BASE_DELAYS_MS.calloutEffective, token, ev);
          } else if (ev.effectiveness > 0 && ev.effectiveness < 1) {
            await this.say('💧 ไม่ค่อยได้ผลเท่าไรนัก...', BASE_DELAYS_MS.calloutEffective, token, ev);
          }
          continue;
        }

        if (ev.type === 'heal') {
          const ms = this._ms(BASE_DELAYS_MS.healBeat);
          if (this.hooks.onHeal) this.hooks.onHeal(ev, ms);
          await this.say(`💚 ${ev.name} ฟื้นฟูพลังชีวิต +${ev.amount} HP!`, BASE_DELAYS_MS.healBeat, token, ev);
          continue;
        }

        if (ev.type === 'status_applied') {
          if (this.hooks.onSfx) this.hooks.onSfx('sfx_status');
          if (this.hooks.onStatus) this.hooks.onStatus(ev);
          const stName = STATUS_TH[ev.status] || ev.status;
          await this.say(`⚡ ${ev.name} ติดสถานะ ${stName}!`, BASE_DELAYS_MS.statusApplied, token, ev);
          continue;
        }

        if (ev.type === 'status_dot') {
          if (this.hooks.onSfx) this.hooks.onSfx('sfx_status');
          const dotMsgs = {
            Burn: `🔥 ${ev.name} ได้รับบาดเจ็บจากสถานะเผาไหม้!`,
            Frostbite: `❄️ ${ev.name} ถูกความเย็นเยือกแข็งกัดกร่อน!`,
            Toxic: `☠️ ${ev.name} ถูกพิษร้ายแรงกัดกินพลังชีวิต!`,
            Curse: `👁 ${ev.name} ถูกคำสาปเลือดสูบพลังชีวิต!`,
            Bleed: `🩸 ${ev.name} เสียเลือดจากการออกท่าสัมผัสตัว!`,
            Root: `🌿 รากพันธนาการดูดพลังชีวิตของ ${ev.name}!`,
            Ashstorm: `🌪️ พายุเถ้าศิลากัดกร่อน ${ev.name}!`,
          };
          await this.say(dotMsgs[ev.status] || `⚡ ${ev.name} ได้รับดาเมจจากสถานะผิดปกติ!`, 420, token, ev);
          continue;
        }

        if (ev.type === 'status_expired') {
          if (this.hooks.onStatusExpired) this.hooks.onStatusExpired(ev);
          const stName = STATUS_TH[ev.status] || ev.status;
          await this.say(`✨ สถานะ ${stName} ของ ${ev.name} หายไปแล้ว!`, 480, token, ev);
          continue;
        }

        if (ev.type === 'status_immune') {
          const stName = STATUS_TH[ev.status] || ev.status;
          const msg = ev.reason === 'already_afflicted'
            ? `⚠️ ${ev.name} ติดสถานะผิดปกติอยู่แล้ว!`
            : `🛡️ ${ev.name} ต้านทานสถานะ ${stName} ได้อย่างสมบูรณ์!`;
          await this.say(msg, 560, token, ev);
          continue;
        }

        if (ev.type === 'stat_change') {
          if (this.hooks.onSfx) this.hooks.onSfx(ev.delta > 0 ? 'sfx_buff' : 'sfx_debuff');
          if (this.hooks.onStatChange) this.hooks.onStatChange(ev);
          const sName = STAT_TH[ev.stat] || ev.stat;
          const dir = ev.delta > 0 ? (ev.delta >= 2 ? 'เพิ่มขึ้นอย่างมาก!' : 'เพิ่มขึ้น!') : (ev.delta <= -2 ? 'ลดลงฮวบฮาบ!' : 'ลดลง!');
          await this.say(`${ev.delta > 0 ? '⬆️' : '⬇️'} ${sName}ของ ${ev.name} ${dir}`, BASE_DELAYS_MS.statChange, token, ev);
          continue;
        }

        if (ev.type === 'protect_up') {
          await this.say(`🛡️ ${ev.name} ตั้งโล่ป้องกันการโจมตีรอบตัว!`, 520, token, ev);
          continue;
        }
        if (ev.type === 'screen_set') {
          await this.say(`✨ กางม่านพลังลดความเสียหายให้ฝั่ง${ev.side === 'player' ? 'เรา' : 'ศัตรู'} (${ev.turns} เทิร์น)!`, 540, token, ev);
          continue;
        }
        if (ev.type === 'weather_set') {
          await this.say(`🌦️ สภาพอากาศสนามเปลี่ยนเป็น ${ev.weather}!`, 560, token, ev);
          continue;
        }
        if (ev.type === 'tailwind_set') {
          await this.say(`🌪️ สายลมหนุนความเร็วพัดผ่านฝั่ง${ev.side === 'player' ? 'เรา' : 'ศัตรู'}!`, 540, token, ev);
          continue;
        }
        if (ev.type === 'trick_room_toggle') {
          await this.say(ev.turns > 0 ? '🌀 มิติเวลาบิดเบือน! อสูรที่ช้ากว่าจะได้ออกท่าก่อน!' : '🌀 มิติเวลากลับคืนสู่ปกติแล้ว!', 600, token, ev);
          continue;
        }
        if (ev.type === 'hazard_set') {
          await this.say(`🪨 วางกับดักสนามฝั่ง${ev.targetSide === 'enemy' ? 'ศัตรู' : 'เรา'}แล้ว!`, 540, token, ev);
          continue;
        }
        if (ev.type === 'field_cleared') {
          await this.say('💨 ล้างกับดักและค่าสถานะเสริมบนสนามทั้งหมดแล้ว!', 540, token, ev);
          continue;
        }
        if (ev.type === 'switch_blocked') {
          await this.say(`🌿 ${ev.name} ถูกรากพันธนาการไว้ ไม่สามารถสลับตัวได้!`, 600, token, ev);
          continue;
        }
        if (ev.type === 'move_failed') {
          await this.say(`⚠️ ท่าของ ${ev.name} ไม่ทำงาน!`, 520, token, ev);
          continue;
        }

        if (ev.type === 'turn_skipped') {
          const reason = ev.reason === 'Shock' ? 'ถูกไฟฟ้าช็อตจนขยับไม่ได้!' : 'เสียจังหวะชะงักไป!';
          await this.say(`💫 ${ev.name} ${reason}`, BASE_DELAYS_MS.turnSkipped, token, ev);
          continue;
        }

        if (ev.type === 'move_missed') {
          await this.say(`💨 การโจมตีของ ${ev.actorName} พลาดเป้า!`, BASE_DELAYS_MS.moveMissed, token, ev);
          continue;
        }

        if (ev.type === 'protected') {
          await this.say(`🛡️ ${ev.targetName} ตั้งการ์ดป้องกันไว้ได้อย่างสมบูรณ์!`, BASE_DELAYS_MS.moveMissed, token, ev);
          continue;
        }

        if (ev.type === 'faint') {
          if (this.hooks.onFaint) this.hooks.onFaint(ev);
          await this.say(`💀 ${ev.name} หมดสภาพการต่อสู้!`, BASE_DELAYS_MS.faintBeat, token, ev);
          continue;
        }

        if (ev.type === 'exp_gain') {
          const expMs = this._ms(BASE_DELAYS_MS.expGain);
          if (this.hooks.onExp) this.hooks.onExp(ev, expMs);
          await this.say(`✨ ${ev.name} ได้รับ +${ev.expGained} EXP!`, BASE_DELAYS_MS.expGain, token, ev);
          if (ev.leveledUp) {
            if (this.hooks.onSfx) this.hooks.onSfx('sfx_level_up');
            await this.say(`🎉 ${ev.name} เลเวลอัปเป็น Lv.${ev.newLevel}!`, BASE_DELAYS_MS.levelUpFanfare, token, ev);
          }
          continue;
        }

        if (ev.type === 'capture_attempt') {
          if (this.hooks.onCapture) this.hooks.onCapture(ev, 'throw', 0);
          await this.say(`📜 กางม้วนคัมภีร์พันธสัญญา (Summon Scroll) ร่ายผนึกวิญญาณใส่ ${ev.targetName}!`, BASE_DELAYS_MS.captureThrow, token, ev);
          const shakes = Math.max(1, Number(ev.shakes || 0));
          for (let s = 1; s <= shakes; s++) {
            if (this.hooks.onCapture) this.hooks.onCapture(ev, 'shake', s);
            await this._wait(this._ms(BASE_DELAYS_MS.captureShake), token, false);
          }
          if (ev.caught) {
            if (this.hooks.onCapture) this.hooks.onCapture(ev, 'caught', shakes);
            await this.say(`✨ พันธสัญญาสมบูรณ์! ประทับตราอัญเชิญ ${ev.targetName} เข้าร่วมทีมแล้ว!`, BASE_DELAYS_MS.captureCaught, token, ev);
          } else {
            if (this.hooks.onCapture) this.hooks.onCapture(ev, 'break', shakes);
            await this.say(`💥 โอ๊ะ! ${ev.targetName} สลัดอักขระออกจากคัมภีร์พันธสัญญาได้!`, BASE_DELAYS_MS.moveMissed, token, ev);
          }
          continue;
        }

        if (ev.type === 'run_blocked') {
          const msg = ev.reason === 'Root'
            ? '🌿 ติดสถานะ Root (รากพันธนาการ) ไม่สามารถหลบหนีได้!'
            : '⚠️ ไม่สามารถหลบหนีจากการต่อสู้กับเทรนเนอร์ได้!';
          await this.say(msg, BASE_DELAYS_MS.moveMissed, token, ev);
          continue;
        }
        if (ev.type === 'run_failed') {
          await this.say(`💨 หลบหนีไม่สำเร็จ! (โอกาส ${ev.chance || 50}% · ศัตรูเร็วกว่า ลองอีกครั้งโอกาสจะเพิ่มขึ้น!)`, BASE_DELAYS_MS.moveMissed, token, ev);
          continue;
        }

        if (ev.type === 'battle_end') {
          if (ev.winner === 'player') {
            const gTxt = ev.rewardGold > 0 ? ` ได้รับเงินรางวัล ${ev.rewardGold.toLocaleString()} Gold!` : '';
            await this.say(`🏆 ชนะการต่อสู้!${gTxt}`, BASE_DELAYS_MS.battleEnd, token, ev);
          } else if (ev.winner === 'enemy') {
            await this.say('🌑 อสูรในทีมหมดสติทั้งหมด... รีบถอยกลับไปพักฟื้นที่เมืองชายแดน', BASE_DELAYS_MS.battleEnd, token, ev);
          } else if (ev.winner === 'escaped') {
            await this.say('🏃 หลบหนีออกจากการต่อสู้ได้อย่างปลอดภัย!', BASE_DELAYS_MS.moveMissed, token, ev);
          }
        }
      }
    } finally {
      if (token === this._abortToken) this.playing = false;
    }
  }
}
