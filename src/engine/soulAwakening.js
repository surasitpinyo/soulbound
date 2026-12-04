/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Soul Sacrifice, Star Awakening (★1-★5) & 32 Rare Personal Abilities
 * Makes Common & Rare monsters genuinely valuable through:
 *  1. 32 diverse Rare Personal Traits (Slot 2 Ability) rolled per individual monster.
 *  2. Soul Sacrifice in PC Box -> yields Soul Essence (with +50% Shiny bonus).
 *  3. Balanced Star Awakening (★0 -> ★5): lower-rarity monsters gain higher % per star & cost less Soul,
 *     allowing a ★5 Common (~669 BST) to rival a ★2 Ultra Rare (~675 BST) while keeping every rarity tier strictly ordered at ★5.
 *  4. 5-tier progressive 60 FPS Battle Awakening Auras (Azure -> Emerald -> Violet -> Solar Gold -> Celestial Prism).
 */

export const MAX_AWAKEN_STARS = 5;

export const RARITY_RANK = {
  Common: 1,
  Rare: 2,
  Epic: 3,
  'Ultra Rare': 4,
  Legendary: 5,
};

export const SACRIFICE_BASE_SOUL = {
  Common: 8,
  Rare: 20,
  Epic: 55,
  'Ultra Rare': 140,
  Legendary: 300,
};

export const STAR_BONUS_PER_LEVEL = {
  Common: 0.076,      // ★5 = +38.0% (~485 -> ~669 BST, rivals Ultra Rare ★2!)
  Rare: 0.056,        // ★5 = +28.0% (~542 -> ~694 BST, rivals Ultra Rare ★3-★4)
  Epic: 0.038,        // ★5 = +19.0% (~598 -> ~712 BST, rivals Ultra Rare ★4-★5)
  'Ultra Rare': 0.024,// ★5 = +12.0% (~644 -> ~721 BST; ★2 = ~675 BST)
  Legendary: 0.018,   // ★5 = +9.0%  (~676 -> ~736 BST, apex endgame ceiling)
};

export const STAR_SOUL_COSTS = {
  Common:       [25, 50, 85, 140, 220],     // total 520 Soul (mid-late game ★4-★5)
  Rare:         [45, 80, 130, 200, 295],    // total 750 Soul
  Epic:         [80, 140, 220, 330, 480],   // total 1,250 Soul
  'Ultra Rare': [130, 230, 360, 540, 790],  // total 2,050 Soul
  Legendary:    [200, 350, 550, 820, 1180], // total 3,100 Soul
};

export const STAR_AURA_META = [
  null,
  { tier: 1, name_th: 'ประกายฟ้าคราม',   primary: '#38bdf8', secondary: '#7dd3fc', glow: 'rgba(56,189,248,0.45)' },
  { tier: 2, name_th: 'คลื่นมรกต',       primary: '#34d399', secondary: '#6ee7b7', glow: 'rgba(52,211,153,0.50)' },
  { tier: 3, name_th: 'เปลวม่วงอาร์เคน', primary: '#c084fc', secondary: '#f472b6', glow: 'rgba(192,132,252,0.55)' },
  { tier: 4, name_th: 'สุริยันทองคำ',    primary: '#fbbf24', secondary: '#fef08a', glow: 'rgba(251,191,36,0.62)' },
  { tier: 5, name_th: 'ดาราจักรนิรันดร์', primary: '#fde047', secondary: '#67e8f9', glow: 'rgba(254,240,138,0.72)' },
];

/**
 * 32 Diverse Rare Personal Abilities (Slot 2 Trait)
 * Every single trait has a live mechanical effect in BattleEngine!
 */
export const RARE_TRAITS = [
  // --- OFFENSIVE (8) ---
  { id: 'rt_executioner',   icon: '🗡️', name_th: 'คมเขี้ยวปลิดชีพ',    desc_th: 'โจมตีศัตรูที่ HP ต่ำกว่า 40% แรงขึ้น +15%',               effect: { low_target_hp_mult: 1.15, low_target_hp_thresh: 0.40 } },
  { id: 'rt_giant_slayer',  icon: '⚔️', name_th: 'ผู้โค่นยักษ์',         desc_th: 'โจมตีศัตรูที่มี Max HP สูงกว่าตน แรงขึ้น +12%',            effect: { giant_slayer_mult: 1.12 } },
  { id: 'rt_underdog',      icon: '🔥', name_th: 'ใจสู้ตัวรอง',         desc_th: 'โจมตีศัตรูที่ Rarity สูงกว่าตน แรงขึ้น +14%',              effect: { underdog_mult: 1.14 } },
  { id: 'rt_hawkeye',       icon: '🦅', name_th: 'ตาเหยี่ยวสังหาร',     desc_th: 'เพิ่มโอกาสคริติคอล +1 ขั้น และดาเมจคริแรงขึ้น +10%',       effect: { crit_stage: 1, crit_mult: 1.10 } },
  { id: 'rt_opening_blitz', icon: '⚡', name_th: 'จู่โจมเปิดฉาก',       desc_th: 'โจมตีในเทิร์นแรกที่ลงสนาม แรงขึ้น +18%',                   effect: { first_turn_dmg_mult: 1.18 } },
  { id: 'rt_elem_mastery',  icon: '✨', name_th: 'ชำนาญธาตุประจำตัว',   desc_th: 'ท่าที่ตรงธาตุตัวเอง (STAB) แรงขึ้นอีก +8%',                effect: { stab_bonus_mult: 1.08 } },
  { id: 'rt_armor_piercer', icon: '🪓', name_th: 'เจาะทะลวงเกราะ',      desc_th: 'โจมตีทะลุบัฟป้องกัน (DEF/SPD+) ของเป้าหมาย',               effect: { ignore_def_buffs: true } },
  { id: 'rt_ruthless',      icon: '☠️', name_th: 'ซ้ำเติมบาดแผล',       desc_th: 'โจมตีศัตรูที่ติดสถานะผิดปกติ แรงขึ้น +14%',                effect: { vs_status_mult: 1.14 } },

  // --- DEFENSIVE (7) ---
  { id: 'rt_primal_aegis',  icon: '🛡️', name_th: 'เกราะปฐมกาล',        desc_th: 'ลดดาเมจที่ได้รับครั้งแรกในศึก 25%',                        effect: { first_hit_taken_mult: 0.75 } },
  { id: 'rt_iron_shell',    icon: '🪨', name_th: 'เปลือกเหล็กกล้า',     desc_th: 'ลดดาเมจกายภาพที่ได้รับลง 10%',                             effect: { phys_taken_mult: 0.90 } },
  { id: 'rt_arcane_ward',   icon: '🔮', name_th: 'ม่านรูนต้านเวท',      desc_th: 'ลดดาเมจเวทมนตร์ที่ได้รับลง 10%',                           effect: { spec_taken_mult: 0.90 } },
  { id: 'rt_crit_guard',    icon: '💠', name_th: 'เกราะกันจุดตาย',      desc_th: 'ลดดาเมจคริติคอลที่ได้รับลง 35%',                           effect: { crit_taken_mult: 0.65 } },
  { id: 'rt_resilient',     icon: '🧱', name_th: 'ทรหดไม่ยอมล้ม',       desc_th: 'เมื่อ HP เต็ม จะไม่ถูกโจมตีทีเดียวตาย (เหลือ 1 HP)',        effect: { sturdy_once: true } },
  { id: 'rt_weakness_damp', icon: '🧿', name_th: 'ต้านทานจุดอ่อน',      desc_th: 'ลดดาเมจธาตุที่แพ้ทาง (Super Effective) ลง 18%',            effect: { se_taken_mult: 0.82 } },
  { id: 'rt_spiky_bark',    icon: '🌵', name_th: 'หนามสะท้อนกลับ',      desc_th: 'เมื่อโดนโจมตีกายภาพ สะท้อนดาเมจกลับ 10% ของ Max HP ผู้ตี',  effect: { contact_reflect_frac: 0.10 } },

  // --- SPEED & TEMPO (6) ---
  { id: 'rt_gale_start',    icon: '🌪️', name_th: 'สายลมชิงจังหวะ',     desc_th: 'เพิ่มความเร็ว +22% ในเทิร์นแรกที่ลงสนาม',                  effect: { first_turn_spe_mult: 1.22 } },
  { id: 'rt_fleet_foot',    icon: '👟', name_th: 'ฝีเท้าไร้เงา',        desc_th: 'เพิ่มความเร็วถาวร +10% ตลอดการต่อสู้',                     effect: { spe_mult: 1.10 } },
  { id: 'rt_adrenaline',    icon: '💓', name_th: 'อะดรีนาลีนพุ่งพล่าน', desc_th: 'เมื่อ HP ต่ำกว่า 50% ความเร็วเพิ่มขึ้น +25%',               effect: { low_hp_spe_mult: 1.25 } },
  { id: 'rt_priority_edge', icon: '🎯', name_th: 'คมมีดไวแสง',         desc_th: 'ท่า Priority (+1 ขึ้นไป) แรงขึ้น +20%',                     effect: { priority_dmg_mult: 1.20 } },
  { id: 'rt_tailwind_rider',icon: '🪁', name_th: 'นักโต้กระแสลม',       desc_th: 'เมื่อมีสภาพอากาศในสนาม ความเร็วเพิ่มขึ้น +18%',            effect: { weather_spe_mult: 1.18 } },
  { id: 'rt_trick_master',  icon: '⏳', name_th: 'ผู้คุมห้วงมิติ',      desc_th: 'โจมตีแรงขึ้น +12% เมื่อออกท่าหลังเป้าหมาย',                effect: { moving_second_mult: 1.12 } },

  // --- SUSTAIN & DRAIN (5) ---
  { id: 'rt_soul_siphon',   icon: '💚', name_th: 'ชีพจรดูดซับ',         desc_th: 'ฟื้นฟู HP 8% เมื่อโจมตีติดธาตุชนะทาง',                    effect: { se_heal_frac: 0.08 } },
  { id: 'rt_vampiric_fang', icon: '🩸', name_th: 'เขี้ยวสูบโลหิต',      desc_th: 'ดูดเลือดฟื้น HP 12% ของดาเมจที่ทำได้',                     effect: { lifesteal_frac: 0.12 } },
  { id: 'rt_regen_core',    icon: '🌿', name_th: 'แกนฟื้นฟูนิรันดร์',   desc_th: 'ฟื้นฟู HP 5% ทุกสิ้นเทิร์นโดยอัตโนมัติ',                   effect: { end_turn_heal_frac: 0.05 } },
  { id: 'rt_second_wind',   icon: '💫', name_th: 'ลมหายใจที่สอง',       desc_th: 'ฟื้น HP 20% ทันที 1 ครั้งเมื่อ HP ลดต่ำกว่า 30%',           effect: { second_wind_once: true } },
  { id: 'rt_victory_feast', icon: '🍖', name_th: 'ฉลองชัยชนะ',          desc_th: 'เมื่อโค่นศัตรูได้ ฟื้น HP 18% และเพิ่ม ATK/SPA +1 ขั้น',    effect: { on_ko_heal_and_boost: true } },

  // --- STATUS, CLUTCH & TACTICAL (6) ---
  { id: 'rt_pure_mind',     icon: '🧘', name_th: 'จิตใจบริสุทธิ์',      desc_th: 'ป้องกันสถานะผิดปกติครั้งแรกในศึกโดยสมบูรณ์',               effect: { status_shield_once: true } },
  { id: 'rt_desperation',   icon: '💢', name_th: 'พลังเฮือกสุดท้าย',    desc_th: 'เมื่อ HP ต่ำกว่า 35% โจมตีทุกท่าแรงขึ้น +20%',             effect: { low_self_hp_mult: 1.20, low_self_hp_thresh: 0.35 } },
  { id: 'rt_precision',     icon: '🔭', name_th: 'เล็งเป้าไร้พลาด',     desc_th: 'เพิ่มความแม่นยำทุกท่า +12% และไม่แพ้สถานะ Blind',           effect: { acc_bonus: 12 } },
  { id: 'rt_spread_ace',    icon: '🌊', name_th: 'จ้าวสนาม 2v2',        desc_th: 'ท่าโจมตีหมู่ (Spread) แรงขึ้น +15%',                       effect: { spread_dmg_mult: 1.15 } },
  { id: 'rt_elemental_spark',icon:'✨', name_th: 'ประกายสถานะ',         desc_th: 'เพิ่มโอกาสติดสถานะผิดปกติจากสกิลอีก +12%',                 effect: { status_chance_bonus: 12 } },
  { id: 'rt_royal_bane',    icon: '👑', name_th: 'ผู้พิชิตตำนาน',       desc_th: 'โจมตีใส่ Epic / Ultra Rare / Legendary แรงขึ้น +12%',      effect: { high_rarity_mult: 1.12 } },

  // --- ADVANCED OFFENSIVE & DEFENSIVE (8) ---
  { id: 'rt_glass_cannon',  icon: '💥', name_th: 'ปืนใหญ่แก้ว',         desc_th: 'โจมตีทุกท่าแรงขึ้น +16% แต่รับดาเมจเพิ่มขึ้น 10%',         effect: { all_dmg_mult: 1.16, all_taken_mult: 1.10 } },
  { id: 'rt_momentum',      icon: '📈', name_th: 'แรงส่งต่อเนื่อง',      desc_th: 'ยิ่งอยู่ในสนามนานยิ่งแรง (+4%/เทิร์น สูงสุด +20%)',        effect: { turn_ramp_per_turn: 0.04, turn_ramp_cap: 0.20 } },
  { id: 'rt_last_wall',     icon: '🏰', name_th: 'ปราการเฮือกสุดท้าย',  desc_th: 'เมื่อ HP ต่ำกว่า 40% ลดดาเมจที่ได้รับลง 18%',              effect: { low_hp_taken_mult: 0.82 } },
  { id: 'rt_full_barrier',  icon: '🫧', name_th: 'เกราะแก้วสมบูรณ์',     desc_th: 'เมื่อ HP เต็ม 100% ลดดาเมจที่ได้รับลง 15%',                effect: { full_hp_taken_mult: 0.85 } },
  { id: 'rt_anti_spread',   icon: '☂️', name_th: 'โล่กันพายุหมู่',       desc_th: 'ลดดาเมจจากท่าโจมตีหมู่ (2v2 Spread) ลง 22%',               effect: { spread_taken_mult: 0.78 } },
  { id: 'rt_blitz_breaker', icon: '⚡', name_th: 'จู่โจมเหนือความเร็ว', desc_th: 'โจมตีแรงขึ้น +10% เมื่อเร็วกว่าเป้าหมาย',                  effect: { faster_dmg_mult: 1.10 } },
  { id: 'rt_slow_titan',    icon: '🗿', name_th: 'หมัดหนักไร้เทียมทาน', desc_th: 'โจมตีแรงขึ้น +14% เมื่อช้ากว่าเป้าหมาย',                   effect: { slower_dmg_mult: 1.14 } },
  { id: 'rt_duelist',       icon: '🤺', name_th: 'จ้าวสังเวียนเดี่ยว',   desc_th: 'ท่าโจมตีเป้าหมายเดี่ยวแรงขึ้น +10%',                       effect: { single_target_mult: 1.10 } },

  // --- SUSTAIN & COUNTER EXPANSION (6) ---
  { id: 'rt_status_heal',   icon: '💊', name_th: 'ภูมิคุ้มกันฟื้นฟู',    desc_th: 'เมื่อติดสถานะผิดปกติ ฟื้น HP 6% ทุกสิ้นเทิร์น',            effect: { status_end_heal_frac: 0.06 } },
  { id: 'rt_weather_drink', icon: '🌦️', name_th: 'กลืนกินสภาพอากาศ',    desc_th: 'เมื่อมีสภาพอากาศในสนาม ฟื้น HP 6% ทุกสิ้นเทิร์น',          effect: { weather_end_heal_frac: 0.06 } },
  { id: 'rt_iron_stomach',  icon: '🛡️', name_th: 'ดูดซับแรงกระแทก',     desc_th: 'เมื่อโดนท่าที่ต้านทานได้ (0.5×) ฟื้น HP 10%',               effect: { resist_hit_heal_frac: 0.10 } },
  { id: 'rt_overkill_spe',  icon: '🚀', name_th: 'ไล่ล่าไม่หยุดยั้ง',    desc_th: 'เมื่อโค่นศัตรูได้ เพิ่มความเร็ว SPE +1 ขั้นทันที',          effect: { on_ko_spe_boost: true } },
  { id: 'rt_magic_thorns',  icon: '🪞', name_th: 'กระจกสะท้อนเวท',      desc_th: 'เมื่อโดนโจมตีเวทมนตร์ สะท้อนดาเมจกลับ 8% ของ Max HP ผู้ตี', effect: { spec_reflect_frac: 0.08 } },
  { id: 'rt_neutral_ace',   icon: '⚪', name_th: 'ปรมาจารย์ไร้ธาตุ',     desc_th: 'ท่าธาตุกลาง (Neutral) แรงขึ้น +18%',                       effect: { elem_bonus: 'Neutral', elem_mult: 1.18 } },

  // --- 10 ELEMENTAL SPECIALISTS ---
  { id: 'rt_pyromancer',    icon: '🔥', name_th: 'จ้าวเพลิงผลาญ',       desc_th: 'ท่าธาตุ Fire แรงขึ้น +12%',                                effect: { elem_bonus: 'Fire', elem_mult: 1.12 } },
  { id: 'rt_aquamancer',    icon: '💧', name_th: 'จ้าววารีคลั่ง',       desc_th: 'ท่าธาตุ Water แรงขึ้น +12%',                               effect: { elem_bonus: 'Water', elem_mult: 1.12 } },
  { id: 'rt_floramancer',   icon: '🌿', name_th: 'จ้าวพฤกษาบรรพกาล',    desc_th: 'ท่าธาตุ Plant แรงขึ้น +12%',                               effect: { elem_bonus: 'Plant', elem_mult: 1.12 } },
  { id: 'rt_geomancer',     icon: '🪨', name_th: 'จ้าวปฐพีสะเทือน',     desc_th: 'ท่าธาตุ Earth แรงขึ้น +12%',                               effect: { elem_bonus: 'Earth', elem_mult: 1.12 } },
  { id: 'rt_aeromancer',    icon: '🌪️', name_th: 'จ้าววายุพิโรธ',       desc_th: 'ท่าธาตุ Wind แรงขึ้น +12%',                                effect: { elem_bonus: 'Wind', elem_mult: 1.12 } },
  { id: 'rt_cryomancer',    icon: '❄️', name_th: 'จ้าวเหมันต์เยือกแข็ง', desc_th: 'ท่าธาตุ Ice แรงขึ้น +12%',                                 effect: { elem_bonus: 'Ice', elem_mult: 1.12 } },
  { id: 'rt_electromancer', icon: '⚡', name_th: 'จ้าวอัสนีบาต',         desc_th: 'ท่าธาตุ Lightning แรงขึ้น +12%',                           effect: { elem_bonus: 'Lightning', elem_mult: 1.12 } },
  { id: 'rt_venomancer',    icon: '☠️', name_th: 'จ้าวพิษมรณะ',         desc_th: 'ท่าธาตุ Poison แรงขึ้น +12%',                              effect: { elem_bonus: 'Poison', elem_mult: 1.12 } },
  { id: 'rt_luminomancer',  icon: '☀️', name_th: 'จ้าวแสงศักดิ์สิทธิ์',  desc_th: 'ท่าธาตุ Light แรงขึ้น +12%',                               effect: { elem_bonus: 'Light', elem_mult: 1.12 } },
  { id: 'rt_umbramancer',   icon: '🌑', name_th: 'จ้าวรัตติกาล',         desc_th: 'ท่าธาตุ Dark แรงขึ้น +12%',                                effect: { elem_bonus: 'Dark', elem_mult: 1.12 } },

  // --- 8 TRIBE HUNTERS ---
  { id: 'rt_hunt_beast',     icon: '🐺', name_th: 'นักล่าสัตว์ร้าย',     desc_th: 'โจมตีเผ่า Beast แรงขึ้น +14%',                             effect: { tribe_bonus: 'Beast', tribe_mult: 1.14 } },
  { id: 'rt_hunt_wyrm',      icon: '🦎', name_th: 'นักล่าเลื้อยคลาน',    desc_th: 'โจมตีเผ่า Wyrm แรงขึ้น +14%',                              effect: { tribe_bonus: 'Wyrm', tribe_mult: 1.14 } },
  { id: 'rt_hunt_dragon',    icon: '🐉', name_th: 'นักล่ามังกรบรรพกาล',  desc_th: 'โจมตีเผ่า Dragon แรงขึ้น +14%',                            effect: { tribe_bonus: 'Dragon', tribe_mult: 1.14 } },
  { id: 'rt_hunt_avian',     icon: '🦅', name_th: 'นักล่าวิหคเวหา',      desc_th: 'โจมตีเผ่า Avian แรงขึ้น +14%',                             effect: { tribe_bonus: 'Avian', tribe_mult: 1.14 } },
  { id: 'rt_hunt_insectoid', icon: '🪲', name_th: 'นักล่าแมลงเกราะแข็ง', desc_th: 'โจมตีเผ่า Insectoid แรงขึ้น +14%',                         effect: { tribe_bonus: 'Insectoid', tribe_mult: 1.14 } },
  { id: 'rt_hunt_aquatic',   icon: '🦈', name_th: 'นักล่าอสูรสมุทร',     desc_th: 'โจมตีเผ่า Aquatic แรงขึ้น +14%',                           effect: { tribe_bonus: 'Aquatic', tribe_mult: 1.14 } },
  { id: 'rt_hunt_cursed',    icon: '👁️', name_th: 'ผู้ปราบต้องสาป',      desc_th: 'โจมตีเผ่า Cursed แรงขึ้น +14%',                            effect: { tribe_bonus: 'Cursed', tribe_mult: 1.14 } },
  { id: 'rt_hunt_construct', icon: '⚙️', name_th: 'ผู้ทำลายจักรกล',      desc_th: 'โจมตีเผ่า Construct แรงขึ้น +14%',                         effect: { tribe_bonus: 'Construct', tribe_mult: 1.14 } },
  { id: 'rt_hunt_spirit',    icon: '✨', name_th: 'ผู้สะกดวิญญาณ',       desc_th: 'โจมตีเผ่า Spirit แรงขึ้น +14%',                            effect: { tribe_bonus: 'Spirit', tribe_mult: 1.14 } },
];

export const RARE_TRAITS_BY_ID = new Map(RARE_TRAITS.map((t) => [t.id, t]));
export const RARE_TRAIT_BASE_CHANCE = 0.18;  // 18% (~1 in 5.5) chance for a monster to have a Rare Ability
export const RARE_TRAIT_SHINY_CHANCE = 0.65; // 65% chance for Shiny monsters

/** Deterministic hash for old-save monsters so their assigned Rare Trait never changes */
function hashString(str) {
  let h = 2166136261;
  const s = String(str || 'soulbound');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Roll a random Rare Personal Trait (returns trait id or 'none' if not rolled) */
export function rollRandomRareTrait(rng = Math.random, isShiny = false) {
  const chance = isShiny ? RARE_TRAIT_SHINY_CHANCE : RARE_TRAIT_BASE_CHANCE;
  if (rng() > chance) return 'none';
  const idx = Math.floor(rng() * RARE_TRAITS.length);
  return RARE_TRAITS[idx]?.id || 'none';
}

/** Ensure a monster has a valid permanent rare_trait_id ('none' or trait id) & normalized awaken_stars */
export function ensureMonsterTraits(mon) {
  if (!mon) return null;
  if (mon.rare_trait_id === undefined || mon.rare_trait_id === null || (mon.rare_trait_id !== 'none' && !RARE_TRAITS_BY_ID.has(mon.rare_trait_id))) {
    const h = hashString(`${mon.uid || ''}_${mon.species_id || ''}_${mon.stage || 1}`);
    const pct = (h % 1000) / 1000;
    const chance = mon.is_shiny ? RARE_TRAIT_SHINY_CHANCE : RARE_TRAIT_BASE_CHANCE;
    mon.rare_trait_id = pct < chance ? RARE_TRAITS[Math.floor(h / 1000) % RARE_TRAITS.length].id : 'none';
  }
  if (typeof mon.awaken_stars !== 'number') {
    mon.awaken_stars = mon.awakened ? 1 : 0;
  }
  mon.awaken_stars = Math.max(0, Math.min(MAX_AWAKEN_STARS, Math.floor(mon.awaken_stars)));
  if (mon.awaken_stars > 0) mon.awakened = true;
  return mon.rare_trait_id === 'none' ? null : (RARE_TRAITS_BY_ID.get(mon.rare_trait_id) || null);
}

export function getRareTrait(monOrId) {
  if (!monOrId || monOrId === 'none') return null;
  if (typeof monOrId === 'string') return RARE_TRAITS_BY_ID.get(monOrId) || null;
  return ensureMonsterTraits(monOrId);
}

export function getAwakenStars(mon) {
  if (!mon) return 0;
  if (typeof mon.awaken_stars === 'number') return Math.max(0, Math.min(MAX_AWAKEN_STARS, Math.floor(mon.awaken_stars)));
  return mon.awakened ? 1 : 0;
}

export function renderStarString(stars = 0) {
  const s = Math.max(0, Math.min(MAX_AWAKEN_STARS, Number(stars || 0)));
  return s > 0 ? '★'.repeat(s) : '';
}

export function getStarStatMultiplier(mon, registry) {
  const stars = getAwakenStars(mon);
  if (stars <= 0) return 1.0;
  const sp = registry?.monstersById?.get(String(mon.species_id));
  const rarity = sp?.rarity || mon.rarity || 'Common';
  const perStar = STAR_BONUS_PER_LEVEL[rarity] ?? 0.035;
  return +(1 + stars * perStar).toFixed(4);
}

export function getSacrificeSoulYield(mon, registry) {
  if (!mon) return 0;
  const sp = registry?.monstersById?.get(String(mon.species_id));
  const rarity = sp?.rarity || mon.rarity || 'Common';
  let base = SACRIFICE_BASE_SOUL[rarity] || 10;
  if (mon.is_shiny) base = Math.round(base * 1.5);
  const stageBonus = Math.max(0, (Number(mon.stage || 1) - 1) * 2);
  return base + stageBonus;
}

export function getNextStarCost(mon, registry) {
  const stars = getAwakenStars(mon);
  if (stars >= MAX_AWAKEN_STARS) return null;
  const sp = registry?.monstersById?.get(String(mon.species_id));
  const rarity = sp?.rarity || mon.rarity || 'Common';
  const costs = STAR_SOUL_COSTS[rarity] || STAR_SOUL_COSTS.Common;
  const soul = costs[stars] || 50;
  const gold = soul * 120;
  const perStarPct = Math.round((STAR_BONUS_PER_LEVEL[rarity] ?? 0.035) * 1000) / 10;
  return { nextStar: stars + 1, soul, gold, rarity, perStarPct };
}

export function getSoulEssence(save) {
  return Math.max(0, Number(save?.soul_essence || 0));
}

import { getRelicBonuses } from './soulRelics.js';

export function sacrificeBoxMonster(save, uid, registry) {
  if (!save || !Array.isArray(save.storage_box)) return { ok: false, message: 'ไม่พบข้อมูลกล่องเก็บอสูร' };
  const idx = save.storage_box.findIndex((m) => m.uid === uid);
  if (idx < 0) return { ok: false, message: 'บูชายัญได้เฉพาะอสูรใน PC Box เท่านั้น (ย้ายออกจากทีมหลักก่อน)' };
  const mon = save.storage_box[idx];
  if (mon.is_locked) return { ok: false, message: '🔒 อสูรตัวนี้ถูกล็อกไว้ กรุณาปลดล็อกก่อนบูชายัญ' };
  const sp = registry?.monstersById?.get(String(mon.species_id));
  const stInfo = registry?.getStageInfo?.(mon.species_id, mon.stage);
  const name = mon.nickname || stInfo?.name || sp?.stages?.[0]?.name || mon.species_id;
  const relicMult = getRelicBonuses(save).sacrificeSoulMult || 1;
  const gain = Math.max(1, Math.round(getSacrificeSoulYield(mon, registry) * relicMult));
  save.storage_box.splice(idx, 1);
  save.soul_essence = getSoulEssence(save) + gain;
  return { ok: true, gain, totalSoul: save.soul_essence, name };
}

export const RARE_TRAIT_FORGE_COSTS = {
  Common:       { soul: 180,  gold: 25000 },
  Rare:         { soul: 320,  gold: 45000 },
  Epic:         { soul: 550,  gold: 80000 },
  'Ultra Rare': { soul: 950,  gold: 140000 },
  Legendary:    { soul: 1500, gold: 250000 },
};

export function getRareTraitForgeCost(mon, registry) {
  if (!mon) return null;
  const sp = registry?.monstersById?.get(String(mon.species_id));
  const rarity = sp?.rarity || mon.rarity || 'Common';
  const c = RARE_TRAIT_FORGE_COSTS[rarity] || RARE_TRAIT_FORGE_COSTS.Common;
  return { soul: c.soul, gold: c.gold, rarity, hasExisting: Boolean(getRareTrait(mon)) };
}

export function forgeRareTrait(save, mon, registry, rng = Math.random) {
  if (!save || !mon) return { ok: false, message: 'ไม่พบข้อมูลอสูร' };
  ensureMonsterTraits(mon);
  const cost = getRareTraitForgeCost(mon, registry);
  const curSoul = getSoulEssence(save);
  const curGold = Number(save.player?.gold || 0);
  if (curSoul < cost.soul) {
    return { ok: false, message: `Soul Essence ไม่พอ! ต้องการ ${cost.soul.toLocaleString()} Soul (มี ${curSoul.toLocaleString()} Soul)` };
  }
  if (curGold < cost.gold) {
    return { ok: false, message: `Gold ไม่พอ! ต้องการ ${cost.gold.toLocaleString()} G` };
  }
  const prevId = mon.rare_trait_id;
  const pool = RARE_TRAITS.filter((t) => t.id !== prevId);
  const picked = pool[Math.floor(rng() * pool.length)] || RARE_TRAITS[0];
  save.soul_essence = curSoul - cost.soul;
  save.player.gold = curGold - cost.gold;
  mon.rare_trait_id = picked.id;
  return { ok: true, trait: picked, spentSoul: cost.soul, spentGold: cost.gold };
}

export function awakenMonsterStar(save, mon, registry, progression) {
  if (!save || !mon) return { ok: false, message: 'ไม่พบข้อมูลอสูร' };
  ensureMonsterTraits(mon);
  const cost = getNextStarCost(mon, registry);
  if (!cost) return { ok: false, message: 'อสูรตัวนี้ปลุกพลังครบ ★5 สูงสุดแล้ว!' };
  const curSoul = getSoulEssence(save);
  const curGold = Number(save.player?.gold || 0);
  if (curSoul < cost.soul) {
    return { ok: false, message: `Soul Essence ไม่พอ (ต้องการ ${cost.soul} Soul · มี ${curSoul} Soul — บูชายัญอสูรใน PC Box เพื่อรับ Soul)` };
  }
  if (curGold < cost.gold) {
    return { ok: false, message: `Gold ไม่พอ (ต้องการ ${cost.gold.toLocaleString()} G)` };
  }
  save.soul_essence = curSoul - cost.soul;
  save.player.gold = curGold - cost.gold;
  mon.awaken_stars = cost.nextStar;
  mon.awakened = true;
  if (progression) {
    const newStats = progression.calculateStats(mon);
    mon.current_hp = Math.min(newStats.hp, (mon.current_hp || newStats.hp) + Math.max(1, Math.round(newStats.hp * 0.08)));
  }
  const aura = STAR_AURA_META[mon.awaken_stars];
  return {
    ok: true,
    stars: mon.awaken_stars,
    auraName: aura?.name_th || '',
    totalBonusPct: Math.round((getStarStatMultiplier(mon, registry) - 1) * 1000) / 10,
  };
}

/**
 * 60 FPS Progressive 5-Tier Battle Awakening Aura Renderer
 * layer = 'back' (drawn behind monster) | 'front' (drawn in front of monster)
 */
export function renderAwakenStarAura(ctx, cx, baseY, drawW, drawH, stars, t, layer = 'back') {
  const s = Math.max(0, Math.min(MAX_AWAKEN_STARS, Number(stars || 0)));
  if (s <= 0) return;
  const meta = STAR_AURA_META[s];
  if (!meta) return;

  const rx = Math.max(38, drawW * 0.44);
  const ry = Math.max(12, rx * 0.27);
  const bodyCy = baseY - drawH * 0.46;
  const pulse = 0.85 + 0.15 * Math.sin(t * (2.5 + s * 0.6));

  ctx.save();
  if (layer === 'back') {
    // 1. Radiant ground aura glow
    const grad = ctx.createRadialGradient(cx, baseY, 4, cx, baseY, rx * (1.05 + s * 0.08));
    grad.addColorStop(0, meta.glow);
    grad.addColorStop(0.65, s >= 4 ? 'rgba(251,191,36,0.20)' : 'rgba(56,189,248,0.12)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, baseY, rx * (1.1 + s * 0.08), ry * (1.25 + s * 0.08), 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Ground rune ring(s) — upgrades from 1 ring (★1) -> 2 rings (★2-3) -> triple celestial rings (★4-5)
    ctx.strokeStyle = meta.primary;
    ctx.lineWidth = s >= 4 ? 2.4 : 1.7;
    ctx.globalAlpha = 0.65 * pulse;
    ctx.beginPath();
    ctx.ellipse(cx, baseY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (s >= 2) {
      ctx.strokeStyle = meta.secondary;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -t * (24 + s * 6);
      ctx.beginPath();
      ctx.ellipse(cx, baseY, rx * 1.18, ry * 1.18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 3. ★3+ Arcane / Solar Flame Halo behind body
    if (s >= 3) {
      const haloR = Math.max(drawW, drawH) * (s === 5 ? 0.56 : s === 4 ? 0.48 : 0.42);
      const bodyGrad = ctx.createRadialGradient(cx, bodyCy, haloR * 0.15, cx, bodyCy, haloR);
      if (s === 5) {
        const hue = (t * 70) % 360;
        bodyGrad.addColorStop(0, 'rgba(255,255,255,0.42)');
        bodyGrad.addColorStop(0.45, `hsla(${hue}, 95%, 68%, 0.34)`);
        bodyGrad.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        bodyGrad.addColorStop(0, meta.glow);
        bodyGrad.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.globalAlpha = 0.85 * pulse;
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(cx, bodyCy, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. ★4-★5 Rotating Sacred Halo Ring behind monster
    if (s >= 4) {
      const ringR = Math.max(drawW, drawH) * (s === 5 ? 0.46 : 0.39);
      ctx.save();
      ctx.translate(cx, bodyCy);
      ctx.rotate(t * (s === 5 ? 0.9 : 0.55));
      ctx.strokeStyle = s === 5 ? '#fef08a' : meta.primary;
      ctx.lineWidth = s === 5 ? 2.4 : 1.8;
      ctx.globalAlpha = 0.72 * pulse;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      // Rune spokes
      const spokes = s === 5 ? 8 : 6;
      for (let i = 0; i < spokes; i++) {
        const ang = (Math.PI * 2 * i) / spokes;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * (ringR - 6), Math.sin(ang) * (ringR - 6));
        ctx.lineTo(Math.cos(ang) * (ringR + 8), Math.sin(ang) * (ringR + 8));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. ★5 Celestial Shimmering Light Pillar
    if (s >= 5) {
      const pilW = drawW * 0.72;
      const pilGrad = ctx.createLinearGradient(cx, baseY, cx, baseY - drawH * 1.25);
      pilGrad.addColorStop(0, 'rgba(254,240,138,0.28)');
      pilGrad.addColorStop(0.5, 'rgba(103,232,249,0.16)');
      pilGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = pilGrad;
      ctx.fillRect(cx - pilW / 2, baseY - drawH * 1.25, pilW, drawH * 1.25);
    }
  } else {
    // FRONT LAYER: rising glowing motes, energy wisps & orbiting stars
    const count = 4 + s * 3;
    for (let i = 0; i < count; i++) {
      const phase = ((t * (0.55 + s * 0.14) + i / count) % 1);
      const angle = (i * 2.39996) + t * (1.2 + s * 0.25);
      const px = cx + Math.cos(angle) * rx * (0.85 - phase * 0.35);
      const py = baseY - phase * (drawH * (0.95 + s * 0.08));
      const alpha = Math.sin(phase * Math.PI) * (0.55 + s * 0.08);
      const size = (s >= 4 ? 3.2 : 2.2) * (1 - phase * 0.35);

      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = (s === 5 && i % 3 === 0) ? '#ffffff' : (i % 2 === 0 ? meta.primary : meta.secondary);
      if (s >= 4 && i % 2 === 0) {
        // 4-point diamond star spark
        ctx.beginPath();
        ctx.moveTo(px, py - size * 1.6);
        ctx.lineTo(px + size * 0.65, py);
        ctx.lineTo(px, py + size * 1.6);
        ctx.lineTo(px - size * 0.65, py);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
