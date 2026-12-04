/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Craftable Skill Scrolls (คัมภีร์สกิลพิเศษ)
 * Crafted at Liliana's Soul Forge using Soul Essence + Gold to teach tactical PvP/PvE moves
 * to any party monster (great for team customization!).
 */

export const SKILL_SCROLL_RECIPES = [
  {
    skill_id: 'buff_tailwind_rush',
    icon: '🌪️',
    soul: 35,
    gold: 2500,
    tag: 'PvP คุมสปีด',
  },
  {
    skill_id: 'buff_reflect_wall',
    icon: '🛡️',
    soul: 30,
    gold: 2000,
    tag: 'กันกายภาพ',
  },
  {
    skill_id: 'buff_astral_barrier',
    icon: '🔮',
    soul: 30,
    gold: 2000,
    tag: 'กันเวทมนตร์',
  },
  {
    skill_id: 'buff_chrono_twist',
    icon: '⏳',
    soul: 45,
    gold: 3500,
    tag: 'Trick Room',
  },
  {
    skill_id: 'debuff_parting_curse',
    icon: '🦇',
    soul: 40,
    gold: 3000,
    tag: 'ลดพลัง+สลับตัว',
  },
  {
    skill_id: 'debuff_soul_seal',
    icon: '🚫',
    soul: 30,
    gold: 2000,
    tag: 'ห้ามบัฟ/ฮีล',
  },
  {
    skill_id: 'debuff_null_pulse',
    icon: '❄️',
    soul: 30,
    gold: 2000,
    tag: 'ล้างบัฟทั้งสนาม',
  },
  {
    skill_id: 'debuff_stealth_shards',
    icon: '🪨',
    soul: 35,
    gold: 2500,
    tag: 'กับดักหิน',
  },
  {
    skill_id: 'debuff_toxic_spikes',
    icon: '☠️',
    soul: 35,
    gold: 2500,
    tag: 'กับดักหนามพิษ',
  },
  {
    skill_id: 'status_purify_chime',
    icon: '🔔',
    soul: 40,
    gold: 3000,
    tag: 'ล้างสถานะ+ฮีลทีม',
  },
  {
    skill_id: 'wind_gale_sweep',
    icon: '🍃',
    soul: 30,
    gold: 2000,
    tag: 'สลายกับดัก+ม่าน',
  },
  {
    skill_id: 'neutral_fake_ambush',
    icon: '⚡',
    soul: 45,
    gold: 3500,
    tag: 'Priority +3 เปิดศึก',
  },
];

export const SKILL_SCROLL_BY_ID = new Map(SKILL_SCROLL_RECIPES.map((r) => [r.skill_id, r]));

export function teachSkillScrollToMonster(saveState, monster, skillId, replaceSlotIdx, registry, progression) {
  const recipe = SKILL_SCROLL_BY_ID.get(skillId);
  const sk = registry?.skillsById?.get(skillId);
  if (!saveState || !monster || !recipe || !sk) {
    return { ok: false, message: 'ไม่พบข้อมูลคัมภีร์สกิลนี้' };
  }
  const curMoves = Array.isArray(monster.moves) ? monster.moves : [];
  if (curMoves.some((mv) => mv.skill_id === skillId)) {
    return { ok: false, message: 'อสูรตัวนี้มีสกิลนี้อยู่แล้ว' };
  }
  const soul = Number(saveState.soul_essence || 0);
  const gold = Number(saveState.player?.gold || 0);
  if (soul < recipe.soul) return { ok: false, message: `Soul ไม่พอ (ต้องการ ${recipe.soul} Soul)` };
  if (gold < recipe.gold) return { ok: false, message: `ทองไม่พอ (ต้องการ ${recipe.gold.toLocaleString()} G)` };

  if (curMoves.length < 4) {
    curMoves.push({ skill_id: sk.skill_id, pp: sk.pp || 15, max_pp: sk.pp || 15 });
    monster.moves = curMoves;
  } else {
    if (replaceSlotIdx == null || replaceSlotIdx < 0 || replaceSlotIdx >= curMoves.length) {
      return { ok: false, needsSlot: true, message: 'กรุณาเลือกช่องสกิลที่จะแทนที่' };
    }
    const res = progression.replaceMonsterMove(monster, replaceSlotIdx, sk.skill_id);
    if (!res?.ok) return { ok: false, message: res?.message || 'ไม่สามารถสอนสกิลได้' };
  }

  saveState.soul_essence = soul - recipe.soul;
  saveState.player.gold = gold - recipe.gold;
  return {
    ok: true,
    skill: sk,
    message: `📜 หลอมคัมภีร์「${sk.name_th || sk.name}」และสอนสำเร็จ! (-${recipe.soul} Soul, -${recipe.gold.toLocaleString()} G)`,
  };
}
