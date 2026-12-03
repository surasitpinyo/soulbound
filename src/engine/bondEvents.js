/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Partner Bond Stories & Living Town NPC Events
 * Adds heartfelt Trust milestone scenes (100 / 200 / 255) and reactive town NPC dialogue.
 */

import { APOTHECARY_RESTORED, SOUL_FORGE_RESTORED, TRAINING_RESTORED } from './townProjects.js';
import { getGuildRankInfo } from './guildBounties.js';
import { getTowerProgress } from './tower.js';
import { getActiveRift } from './riftOutbreak.js';

export const BOND_MILESTONES = [
  {
    tier: 100,
    title: 'สหายร่วมทาง (Trust 100)',
    badge: '💛',
    gold: 400,
    gp: 40,
    item_id: 'med_full_draught',
    item_qty: 2,
  },
  {
    tier: 200,
    title: 'จิตวิญญาณประสาน (Trust 200)',
    badge: '💖',
    gold: 900,
    gp: 75,
    item_id: 'pact_runic_sigil',
    item_qty: 2,
  },
  {
    tier: 255,
    title: 'พันธสัญญานิรันดร์ (Trust 255)',
    badge: '👑',
    gold: 2000,
    gp: 150,
    item_id: 'train_pact_reforger',
    item_qty: 1,
  },
];

const TRIBE_FLAVOR = {
  Beast: 'เข้ามาคลอเคลียและส่งเสียงคำรามเบาๆ อย่างไว้ใจเต็มหัวใจ',
  Dragon: 'ก้มศีรษะลงรับคำสัญญาด้วยเกียรติแห่งสายเลือดมังกรโบราณ',
  Wyrm: 'แผ่ประกายเกล็ดเรืองแสงโอบล้อมคุณไว้ราวกับผู้พิทักษ์ประจำกาย',
  Avian: 'โผบินวนเหนือศีรษะแล้วทิ้งขนนกเรืองแสงลงบนฝ่ามือคุณ',
  Aquatic: 'พ่นละอองน้ำใสเป็นประกายรุ้งรอบตัวด้วยความผูกพันอันลึกซึ้ง',
  Insectoid: 'ขยับปีกสั่นพ้องเป็นท่วงทำนองสงบเย็นที่สื่อตรงถึงจิตใจคุณ',
  Cursed: 'เปลวออร่าทมิฬที่เคยดุร้ายกลับอ่อนโยนลงเมื่อยืนเคียงข้างคุณ',
};

function getMonsterBondKey(monster, tier) {
  const uid = monster.uid || `${monster.species_id}_${monster.caught_at || 0}`;
  return `${uid}:${tier}`;
}

export function ensureBondState(save) {
  if (!save) return { claimed: {} };
  if (!save.bond_events || typeof save.bond_events !== 'object') {
    save.bond_events = { claimed: {} };
  }
  if (!save.bond_events.claimed || typeof save.bond_events.claimed !== 'object') {
    save.bond_events.claimed = {};
  }
  return save.bond_events;
}

export function getClaimableBondMilestones(save) {
  const st = ensureBondState(save);
  const ready = [];
  for (const m of (save?.party || [])) {
    if (!m) continue;
    const trust = Number(m.trust || 0);
    for (const ms of BOND_MILESTONES) {
      if (trust >= ms.tier && !st.claimed[getMonsterBondKey(m, ms.tier)]) {
        ready.push({ monster: m, milestone: ms });
      }
    }
  }
  return ready;
}

export function claimBondMilestone(save, monster, tier, progression, registry) {
  const ms = BOND_MILESTONES.find((b) => b.tier === tier);
  if (!ms || !monster) return { ok: false, error: 'ไม่พบเหตุการณ์สายสัมพันธ์นี้' };
  const trust = Number(monster.trust || 0);
  if (trust < ms.tier) return { ok: false, error: `ต้องมีค่า Trust อย่างน้อย ${ms.tier}` };

  const st = ensureBondState(save);
  const key = getMonsterBondKey(monster, ms.tier);
  if (st.claimed[key]) return { ok: false, error: 'รับเหตุการณ์สายสัมพันธ์นี้ไปแล้ว' };

  st.claimed[key] = true;
  if (ms.tier >= 255) monster.eternal_bond = true;
  save.player.gold += ms.gold;
  if (ms.item_id && progression) {
    progression.addItem(save, ms.item_id, ms.item_qty || 1);
  }

  const sp = registry?.monstersById?.get(monster.species_id);
  const stg = registry?.getStageInfo?.(monster.species_id, monster.stage);
  const name = monster.nickname || stg?.name || sp?.name_th || `#${monster.species_id}`;
  const tribeLine = TRIBE_FLAVOR[sp?.tribe] || 'เปล่งแสงพันธสัญญาอันอบอุ่นตอบรับจิตใจของคุณ';

  const storyText = ms.tier === 100
    ? `${name} ${tribeLine} ลิเลียน่าจดบันทึกว่าคลื่นวิญญาณระหว่างคุณกับ ${name} เชื่อมต่อกันอย่างมั่นคงแล้ว!`
    : ms.tier === 200
      ? `ท่ามกลางสายลมแห่งเมืองชายแดน ${name} ${tribeLine} พลังพันธสัญญาทั้งสองฝั่งประสานกันเป็นหนึ่งเดียว!`
      : `แสงแห่งพันธสัญญานิรันดร์ส่องสว่างรอบตัวคุณและ ${name}! ${name} ${tribeLine} นี่คือสายสัมพันธ์ที่จะไม่มีวันเลือนหายไปจากประวัติศาสตร์วัลโดเรีย`;

  return {
    ok: true,
    milestone: ms,
    monsterName: name,
    storyText,
    gold: ms.gold,
    gp: ms.gp,
    item_id: ms.item_id,
    item_qty: ms.item_qty,
  };
}

/**
 * Dynamic town NPC flavor line reflecting world state, guild rank, town restoration, tower, and rifts.
 */
export function getTownNpcDynamicRemark(npcId, save) {
  if (!save) return '';
  const flags = save.quests?.story_flags || {};
  const rank = getGuildRankInfo(save.guild_bounties?.gp || 0);
  const tower = getTowerProgress(save);
  const rift = getActiveRift(save);
  const restoredCount = [flags[TRAINING_RESTORED], flags[APOTHECARY_RESTORED], flags[SOUL_FORGE_RESTORED]].filter(Boolean).length;

  if (npcId === 'clara') {
    if (rift) return `🌀 รายงานด่วนวันนี้: ตรวจพบรอยแยกสุ่มที่「${rift.zone_name}」! แวะดูสัญญาพิเศษที่กระดานล่าค่าหัวได้เลยนะ`;
    if (rank.index >= 6) return `แรงก์สมาคมระดับ ${rank.rank} (${rank.title}) แล้ว! นักสำรวจทั้งเมืองชายแดนต่างยกให้คุณเป็นแบบอย่างเลยล่ะ`;
    return `ตอนนี้แรงก์สมาคมของคุณคือ「${rank.rank} · ${rank.title}」(${rank.gp} GP) แวะเช็กกระดานล่าค่าหัวหน้าคลังเสบียงได้ตลอดนะ!`;
  }
  if (npcId === 'liliana') {
    if (flags.epilogue_rift_cleared) return '✨ หลังผนึกจักรพรรดิแห่งรอยแยกได้ เมืองชายแดนสงบลงมาก... แต่หากอยากท้าซ้ำหรือตรวจสายสัมพันธ์คู่หู บอกฉันได้เสมอ!';
    if (rift) return `🔬 เครื่องวัดคลื่นมานาจับสัญญาณรอยแยกอ่อนๆ ได้ที่「${rift.zone_name}」วันนี้ ลองไปสำรวจดูสิ อาจพบอสูรอัลฟ่าก็ได้นะ!`;
    if (flags[SOUL_FORGE_RESTORED]) return '🔮 แท่นหลอมพันธสัญญาทำงานเสถียรดีมาก แวะมาขัดเกลา IV หรือพูดคุยเรื่องสายสัมพันธ์อสูรได้ทุกเมื่อเลยนะ';
  }
  if (npcId === 'varran') {
    if (tower.best_endless_floor > 20) return `🗼 ได้ยินว่าคุณบุกหอคอยโหมดไร้สิ้นสุดไปถึงชั้น ${tower.best_endless_floor} แล้ว! ช่างสมกับเป็นตำนานแห่งสมาคมจริงๆ`;
    if (restoredCount === 3) return '🏛️ เมืองชายแดนฟื้นฟูครบทั้งลานฝึก โรงปรุงยา และแท่นหลอมแล้ว... ขอบใจมากที่ทำให้ที่นี่กลับมามีชีวิตชีวาอีกครั้ง';
  }
  if (npcId === 'torv') {
    if (flags[TRAINING_RESTORED]) return '⚒️ ลานฝึกซ่อมเสร็จแล้ว! อสูรตัวไหนอยากลองท่าใหม่ก่อนลุยหอคอยหรือรอยแยก มาทดสอบที่ลานฝึกได้เสมอ';
  }
  if (npcId === 'maren') {
    if (flags[APOTHECARY_RESTORED]) return '⚗️ โรงปรุงยาขั้นสูงของป้าพร้อมแล้วจ้า มีวัตถุดิบจากรอยแยกหรือหอคอยเมื่อไหร่ก็แวะมาปรุงยาได้นะ';
  }
  return '';
}
