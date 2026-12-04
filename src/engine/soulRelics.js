/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Team Soul Relics (เครื่องรางประจำทีม)
 * Equip 1 active relic for the whole party. Zero HUD clutter — managed in Party Menu & Clara's Shop.
 */

export const SOUL_RELICS = [
  {
    id: 'relic_hunters_charm',
    icon: '🔮',
    name: "Hunter's Charm",
    name_th: 'เครื่องรางนักล่า',
    price_gold: 3500,
    color: '#38bdf8',
    summary_th: 'รับ EXP จากการต่อสู้ +20%',
    effects: { expMult: 1.20 },
  },
  {
    id: 'relic_merchants_coin',
    icon: '🪙',
    name: "Merchant's Coin",
    name_th: 'เหรียญพ่อค้าทองคำ',
    price_gold: 4000,
    color: '#facc15',
    summary_th: 'รับทอง (Gold) จากการต่อสู้ +25%',
    effects: { goldMult: 1.25 },
  },
  {
    id: 'relic_binders_sigil',
    icon: '💍',
    name: "Binder's Sigil",
    name_th: 'ตรานักผูกวิญญาณ',
    price_gold: 5500,
    color: '#4ade80',
    summary_th: 'เพิ่มโอกาสจับอสูรป่า +15%',
    effects: { catchMult: 1.15 },
  },
  {
    id: 'relic_hatchers_warmth',
    icon: '🥚',
    name: "Hatcher's Warmth",
    name_th: 'ตะเกียงฟักไข่',
    price_gold: 4500,
    color: '#fb923c',
    summary_th: 'เดินฟักไข่ไวขึ้น 2 เท่า (1 ก้าว = 2 ก้าว)',
    effects: { eggStepMult: 2 },
  },
  {
    id: 'relic_soul_lantern',
    icon: '🕯️',
    name: 'Soul Lantern',
    name_th: 'โคมเก็บวิญญาณ',
    price_gold: 6000,
    color: '#c084fc',
    summary_th: 'ได้ Soul จากการสังเวย +25% และรับ +1 Soul เมื่อชนะเทรนเนอร์/บอส',
    effects: { sacrificeSoulMult: 1.25, trainerSoulBonus: 1 },
  },
  {
    id: 'relic_vanguard_crest',
    icon: '🛡️',
    name: 'Vanguard Crest',
    name_th: 'ตราปราการแนวหน้า',
    price_gold: 5000,
    color: '#60a5fa',
    summary_th: 'ฟื้นฟู HP 15% ให้อสูรที่ยังมีชีวิตหลังจบศึก PvE ทุกครั้ง',
    effects: { postBattleHealFrac: 0.15 },
  },
  {
    id: 'relic_eclipse_talisman',
    icon: '🌕',
    name: 'Eclipse Talisman',
    name_th: 'ยันต์จันทราดารา',
    price_gold: 7500,
    color: '#f43f5e',
    summary_th: 'เพิ่มโบนัส EXP และทองเป็น 2 เท่า ในคืน Blood Moon / Aurora Night',
    effects: { lunarBonusMult: 2.0 },
  },
  {
    id: 'relic_shiny_compass',
    icon: '✨',
    name: 'Soul-Glint Compass',
    name_th: 'เข็มทิศประกายวิญญาณ',
    price_gold: 12000,
    color: '#fde047',
    summary_th: 'เพิ่มรอบสุ่ม Shiny (+1 รอบ) ทุกครั้งที่พบอสูรป่า',
    effects: { extraShinyRolls: 1 },
  },
];

export const RELIC_BY_ID = new Map(SOUL_RELICS.map((r) => [r.id, r]));

export function ensureRelicState(saveState) {
  if (!saveState) return { owned: [], equipped: null };
  if (!saveState.relics || typeof saveState.relics !== 'object') {
    saveState.relics = { owned: [], equipped: null };
  }
  if (!Array.isArray(saveState.relics.owned)) saveState.relics.owned = [];
  if (saveState.relics.equipped && !saveState.relics.owned.includes(saveState.relics.equipped)) {
    saveState.relics.equipped = null;
  }
  return saveState.relics;
}

export function getEquippedRelic(saveState) {
  const st = ensureRelicState(saveState);
  return st.equipped ? (RELIC_BY_ID.get(st.equipped) || null) : null;
}

export function getRelicBonuses(saveState) {
  const r = getEquippedRelic(saveState);
  const fx = r?.effects || {};
  return {
    relic: r,
    expMult: fx.expMult || 1,
    goldMult: fx.goldMult || 1,
    catchMult: fx.catchMult || 1,
    eggStepMult: fx.eggStepMult || 1,
    sacrificeSoulMult: fx.sacrificeSoulMult || 1,
    trainerSoulBonus: fx.trainerSoulBonus || 0,
    postBattleHealFrac: fx.postBattleHealFrac || 0,
    lunarBonusMult: fx.lunarBonusMult || 1,
    extraShinyRolls: fx.extraShinyRolls || 0,
  };
}

export function buySoulRelic(saveState, relicId) {
  const relic = RELIC_BY_ID.get(relicId);
  if (!saveState || !relic) return { ok: false, message: 'ไม่พบเครื่องรางนี้' };
  const st = ensureRelicState(saveState);
  if (st.owned.includes(relicId)) return { ok: false, message: 'คุณมีเครื่องรางชิ้นนี้แล้ว' };
  const gold = Number(saveState.player?.gold || 0);
  if (gold < relic.price_gold) {
    return { ok: false, message: `ทองไม่พอ (ต้องการ ${relic.price_gold.toLocaleString()} G)` };
  }
  saveState.player.gold = gold - relic.price_gold;
  st.owned.push(relicId);
  if (!st.equipped) st.equipped = relicId;
  return { ok: true, relic, message: `ซื้อ ${relic.icon} ${relic.name_th} สำเร็จ!` };
}

export function equipSoulRelic(saveState, relicId) {
  const st = ensureRelicState(saveState);
  if (!relicId) {
    st.equipped = null;
    return { ok: true, relic: null, message: 'ถอดเครื่องรางประจำทีมแล้ว' };
  }
  if (!st.owned.includes(relicId) || !RELIC_BY_ID.has(relicId)) {
    return { ok: false, message: 'ยังไม่ได้ครอบครองเครื่องรางนี้' };
  }
  st.equipped = relicId;
  const relic = RELIC_BY_ID.get(relicId);
  return { ok: true, relic, message: `สวมใส่ ${relic.icon} ${relic.name_th} แล้ว!` };
}
