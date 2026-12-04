/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Party Tribe Synergy System (ระบบโบนัสเผ่าในทีม)
 * Rewards building thoughtful 6-monster parties (2+2+2, 4+2, or Mono-Tribe) across all 9 tribes.
 * Thresholds: 2 members (Tier 1) and 4 members (Tier 2). Effects apply team-wide in 1v1, 2v2, Tower, and PvP.
 */

export const TRIBE_SYNERGY_DEFS = {
  Beast: {
    id: 'Beast',
    icon: '🐺',
    name_th: 'อสูรป่า (Beast)',
    tiers: [
      { count: 2, label: 'กายภาพ +6%', effect: { phys_dmg_mult: 1.06 } },
      { count: 4, label: 'กายภาพ +12%', effect: { phys_dmg_mult: 1.12 } },
    ],
  },
  Avian: {
    id: 'Avian',
    icon: '🦅',
    name_th: 'วิหคเวหา (Avian)',
    tiers: [
      { count: 2, label: 'ความเร็ว +5%', effect: { spe_mult: 1.05 } },
      { count: 4, label: 'ความเร็ว +10%', effect: { spe_mult: 1.10 } },
    ],
  },
  Aquatic: {
    id: 'Aquatic',
    icon: '🌊',
    name_th: 'วารีสมุทร (Aquatic)',
    tiers: [
      { count: 2, label: 'ฟื้น HP +3%/เทิร์น', effect: { end_turn_heal_frac: 0.03 } },
      { count: 4, label: 'ฟื้น HP +6%/เทิร์น', effect: { end_turn_heal_frac: 0.06 } },
    ],
  },
  Wyrm: {
    id: 'Wyrm',
    icon: '🐍',
    name_th: 'อสรพิษบรรพกาล (Wyrm)',
    tiers: [
      { count: 2, label: 'เวทมนตร์ +6%', effect: { spec_dmg_mult: 1.06 } },
      { count: 4, label: 'เวทมนตร์ +12%', effect: { spec_dmg_mult: 1.12 } },
    ],
  },
  Insectoid: {
    id: 'Insectoid',
    icon: '🐞',
    name_th: 'แมลงเกราะ (Insectoid)',
    tiers: [
      { count: 2, label: 'คริ +1 ขั้น', effect: { crit_stage: 1 } },
      { count: 4, label: 'คริ +1 ขั้น · แรงคริ +10%', effect: { crit_stage: 1, crit_mult: 1.10 } },
    ],
  },
  Cursed: {
    id: 'Cursed',
    icon: '💀',
    name_th: 'ต้องสาป (Cursed)',
    tiers: [
      { count: 2, label: 'ติดสถานะ +8%', effect: { status_chance_bonus: 8 } },
      { count: 4, label: 'ติดสถานะ +16%', effect: { status_chance_bonus: 16 } },
    ],
  },
  Construct: {
    id: 'Construct',
    icon: '⚙️',
    name_th: 'จักรกลศิลา (Construct)',
    tiers: [
      { count: 2, label: 'ลดดาเมจรับ -5%', effect: { dmg_taken_mult: 0.95 } },
      { count: 4, label: 'ลดดาเมจรับ -10%', effect: { dmg_taken_mult: 0.90 } },
    ],
  },
  Spirit: {
    id: 'Spirit',
    icon: '👻',
    name_th: 'วิญญาณศักดิ์สิทธิ์ (Spirit)',
    tiers: [
      { count: 2, label: 'กันธาตุแพ้ทาง -8%', effect: { se_taken_mult: 0.92 } },
      { count: 4, label: 'กันธาตุแพ้ทาง -16%', effect: { se_taken_mult: 0.84 } },
    ],
  },
  Dragon: {
    id: 'Dragon',
    icon: '🐉',
    name_th: 'มังกรบรรพกาล (Dragon)',
    tiers: [
      { count: 2, label: 'ดาเมจ +4% · กัน -4%', effect: { all_dmg_mult: 1.04, dmg_taken_mult: 0.96 } },
      { count: 4, label: 'ดาเมจ +8% · กัน -8%', effect: { all_dmg_mult: 1.08, dmg_taken_mult: 0.92 } },
    ],
  },
};

/**
 * Compute active tribe synergies and aggregated combat modifiers for a party/team.
 * Counts distinct monster slots in the party (up to 6). Accepts either save monsters
 * (with species_id + registry) or battle combatants (which already have .tribe).
 */
export function computeTeamTribeSynergy(team = [], registry = null) {
  const counts = {};
  for (const mon of (team || [])) {
    if (!mon) continue;
    let tribe = mon.tribe;
    if (!tribe && registry && mon.species_id !== undefined) {
      const sp = registry.monstersById?.get(String(mon.species_id));
      tribe = sp?.tribe;
    }
    if (tribe && TRIBE_SYNERGY_DEFS[tribe]) {
      counts[tribe] = (counts[tribe] || 0) + 1;
    }
  }

  const active = [];
  const mods = {
    phys_dmg_mult: 1,
    spec_dmg_mult: 1,
    all_dmg_mult: 1,
    dmg_taken_mult: 1,
    se_taken_mult: 1,
    spe_mult: 1,
    crit_stage: 0,
    crit_mult: 1,
    status_chance_bonus: 0,
    end_turn_heal_frac: 0,
  };

  for (const [tribe, count] of Object.entries(counts)) {
    const def = TRIBE_SYNERGY_DEFS[tribe];
    if (!def) continue;
    let bestTier = null;
    for (const tier of def.tiers) {
      if (count >= tier.count) bestTier = tier;
    }
    if (!bestTier) continue;

    active.push({
      tribe,
      icon: def.icon,
      name_th: def.name_th,
      count,
      tierCount: bestTier.count,
      nextCount: def.tiers.find((t) => t.count > bestTier.count)?.count || null,
      label: bestTier.label,
      effect: bestTier.effect,
    });

    const e = bestTier.effect;
    if (e.phys_dmg_mult) mods.phys_dmg_mult *= e.phys_dmg_mult;
    if (e.spec_dmg_mult) mods.spec_dmg_mult *= e.spec_dmg_mult;
    if (e.all_dmg_mult) mods.all_dmg_mult *= e.all_dmg_mult;
    if (e.dmg_taken_mult) mods.dmg_taken_mult *= e.dmg_taken_mult;
    if (e.se_taken_mult) mods.se_taken_mult *= e.se_taken_mult;
    if (e.spe_mult) mods.spe_mult *= e.spe_mult;
    if (e.crit_stage) mods.crit_stage += e.crit_stage;
    if (e.crit_mult) mods.crit_mult *= e.crit_mult;
    if (e.status_chance_bonus) mods.status_chance_bonus += e.status_chance_bonus;
    if (e.end_turn_heal_frac) mods.end_turn_heal_frac += e.end_turn_heal_frac;
  }

  // Sort active synergies: highest tier first, then count descending
  active.sort((a, b) => (b.tierCount - a.tierCount) || (b.count - a.count));

  return { counts, active, mods };
}
