/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Special Lunar Nights (Blood Moon & Aurora Night)
 * Midnight-safe nightId ensures the active night event NEVER flickers or resets at 00:00!
 */

export const LUNAR_EVENTS = {
  blood_moon: {
    id: 'blood_moon',
    icon: '🩸',
    name: 'Blood Moon',
    name_th: 'คืนจันทราสีเลือด',
    short_th: 'จันทราสีเลือด',
    color: '#fb7185',
    tint: 'rgba(88, 12, 26, 0.44)',
    particleColor: 'rgba(251, 113, 133, 0.85)',
    expBonus: 0.20,
    goldBonus: 0.20,
    wildSoulBonus: 1,
    extraShinyRolls: 0,
    favoredElements: ['Dark', 'Fire'],
    favoredTribes: ['Spirit', 'Cursed', 'Fiend'],
    summary_th: 'EXP +20% · ทอง +20% · ชนะ/จับอสูรป่าได้ +1 Soul · อสูรสายมืด/ไฟ/วิญญาณโผล่บ่อยขึ้น',
  },
  aurora_night: {
    id: 'aurora_night',
    icon: '🌌',
    name: 'Aurora Night',
    name_th: 'คืนแสงเหนือออโรร่า',
    short_th: 'แสงออโรร่า',
    color: '#34d399',
    tint: 'rgba(8, 44, 48, 0.40)',
    particleColor: 'rgba(52, 211, 153, 0.85)',
    expBonus: 0.20,
    goldBonus: 0,
    wildSoulBonus: 0,
    extraShinyRolls: 1,
    favoredElements: ['Ice', 'Light', 'Wind'],
    favoredTribes: ['Spirit', 'Dragon', 'Fae'],
    summary_th: 'EXP +20% · โอกาส Shiny +1 รอบ · อสูรสายน้ำแข็ง/แสง/วิญญาณ/มังกรโผล่บ่อยขึ้น',
  },
};

/** True when in_game_minutes is in the Night window (19:30 -> 05:30) */
export function isLunarNightTime(inGameMinutes) {
  const m = Number(inGameMinutes ?? 540);
  return m >= 1170 || m < 330;
}

/**
 * Midnight-safe Night ID:
 * 19:30–23:59 of Day N and 00:00–05:29 of Day N+1 share the EXACT SAME nightId = N!
 */
export function getCurrentNightId(saveState) {
  const day = Number(saveState?.world?.day_count ?? 1);
  const mins = Number(saveState?.world?.in_game_minutes ?? 540);
  return mins < 330 ? Math.max(0, day - 1) : day;
}

/**
 * Deterministic roll per nightId so reloading save / changing maps NEVER flickers.
 * ~34% of nights trigger a special night (~17% Blood Moon, ~17% Aurora Night).
 */
export function getActiveLunarEvent(saveState) {
  if (!saveState || !saveState.world) return null;
  const mins = Number(saveState.world.in_game_minutes ?? 540);
  if (!isLunarNightTime(mins)) return null;

  const nightId = getCurrentNightId(saveState);
  const cached = saveState.world.lunar_event;
  if (cached && cached.nightId === nightId) {
    return cached.type && LUNAR_EVENTS[cached.type] ? LUNAR_EVENTS[cached.type] : null;
  }

  // Deterministic hash from nightId + trainer name seed
  const seedStr = `${nightId}:${saveState.player?.name || 'sb'}`;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const roll = (h >>> 0) % 100;
  let type = 'none';
  if (roll < 18) type = 'blood_moon';
  else if (roll < 36) type = 'aurora_night';

  saveState.world.lunar_event = { nightId, type };
  return type !== 'none' ? LUNAR_EVENTS[type] : null;
}

/** Compute effective PvE bonuses from active lunar event (optionally amplified by Eclipse Talisman relic) */
export function getLunarBonuses(saveState, lunarBonusMult = 1) {
  const ev = getActiveLunarEvent(saveState);
  if (!ev) {
    return {
      event: null,
      expMult: 1,
      goldMult: 1,
      wildSoulBonus: 0,
      extraShinyRolls: 0,
    };
  }
  const amp = Number(lunarBonusMult || 1);
  return {
    event: ev,
    expMult: 1 + (ev.expBonus || 0) * amp,
    goldMult: 1 + (ev.goldBonus || 0) * amp,
    wildSoulBonus: ev.wildSoulBonus || 0,
    extraShinyRolls: ev.extraShinyRolls || 0,
  };
}
