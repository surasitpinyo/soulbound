export const TRAINING_RESTORED = 'border_training_yard_restored';
export const SOUL_FORGE_RESTORED = 'border_soul_forge_restored';
export const APOTHECARY_RESTORED = 'border_apothecary_restored';

export const APOTHECARY_RECIPES = [
  {
    id: 'craft_super_repel',
    output_item_id: 'repel_super_incense',
    output_qty: 1,
    gold: 200,
    materials: { material_mistwood_timber: 1 },
  },
  {
    id: 'craft_aether_flask',
    output_item_id: 'med_aether_flask',
    output_qty: 1,
    gold: 250,
    materials: { material_mistwood_timber: 2 },
  },
  {
    id: 'craft_full_draught',
    output_item_id: 'med_full_draught',
    output_qty: 1,
    gold: 300,
    materials: { material_mistwood_timber: 1, material_foundation_stone: 1 },
  },
  {
    id: 'craft_runic_sigil',
    output_item_id: 'pact_runic_sigil',
    output_qty: 1,
    gold: 450,
    materials: { material_mistwood_timber: 1, material_foundation_stone: 2 },
  },
  {
    id: 'craft_rift_seal',
    output_item_id: 'pact_rift_seal',
    output_qty: 1,
    gold: 900,
    materials: { material_mistwood_timber: 2, material_foundation_stone: 3 },
  },
  {
    id: 'craft_pact_reforger',
    output_item_id: 'train_pact_reforger',
    output_qty: 1,
    gold: 1500,
    materials: { material_mistwood_timber: 3, material_foundation_stone: 3 },
  },
];

export const SOUL_FORGE_COSTS = {
  natureGold: 2500,
  natureStone: 1,
  ivGold: 1800,
  ivStone: 2,
  ivGain: 3,
  evResetGold: 800,
  evResetTimber: 1,
};

function ownedQty(save, itemId) {
  return (save?.inventory || []).find((i) => i.item_id === itemId)?.qty || 0;
}

export function projectMaterials(save, quest, registry) {
  return Object.entries(quest.completion?.deliver_items || {}).map(([id, required]) => ({
    id,
    required,
    name: registry.itemsById.get(id)?.name_th || id,
    owned: ownedQty(save, id),
    source: quest.completion.material_sources?.[id],
  }));
}

export function getExpedition(save) {
  return save.town_projects?.expedition || null;
}

export function expeditionDuration(quest, monster, registry) {
  const { tribe, steps } = quest.completion.expedition;
  const species = registry.monstersById.get(monster.species_id);
  return species?.tribe === tribe ? Math.ceil(steps / 2) : steps;
}

export function startExpedition(save, quest, monsterUid, story) {
  if (!quest?.completion?.expedition || getExpedition(save) || !story.prerequisitesMet(save, quest)) return false;
  const index = save.storage_box.findIndex(monster => monster.uid === monsterUid && monster.current_hp > 0);
  if (index < 0) return false;
  const [monster] = save.storage_box.splice(index, 1);
  save.town_projects ??= {};
  save.town_projects.expedition = {
    quest_id: quest.quest_id,
    monster,
    steps_left: expeditionDuration(quest, monster, story.registry),
  };
  if (!story.isQuestActive(save, quest.quest_id)) save.quests.active_quest_ids.push(quest.quest_id);
  return true;
}

export function advanceExpedition(save) {
  const job = getExpedition(save);
  if (!job || job.steps_left <= 0) return false;
  job.steps_left -= 1;
  return job.steps_left === 0;
}

export function resolveExpedition(save, story, cancel = false) {
  const job = getExpedition(save);
  const quest = story.registry.questsById.get(job?.quest_id);
  if (!quest?.completion?.expedition || (!cancel && job.steps_left !== 0)) return null;
  save.storage_box.push(job.monster);
  delete save.town_projects.expedition;
  save.quests.active_quest_ids = save.quests.active_quest_ids.filter(id => id !== quest.quest_id);
  if (!cancel) {
    save.player.gold += quest.reward_gold;
    for (const id of quest.reward_items) story.progression.addItem(save, id);
    if (!save.quests.completed_quest_ids.includes(quest.quest_id)) save.quests.completed_quest_ids.push(quest.quest_id);
  }
  return quest;
}

// ==================== APOTHECARY WORKSHOP CRAFTING ====================

export function canCraftRecipe(save, recipe) {
  if (!save?.quests?.story_flags?.[APOTHECARY_RESTORED] || !recipe) return false;
  if (Number(save.player?.gold || 0) < Number(recipe.gold || 0)) return false;
  for (const [itemId, qty] of Object.entries(recipe.materials || {})) {
    if (ownedQty(save, itemId) < qty) return false;
  }
  return true;
}

export function craftApothecaryRecipe(save, recipeId, progression) {
  const recipe = APOTHECARY_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, message: 'ไม่พบสูตรปรุงยานี้' };
  if (!save?.quests?.story_flags?.[APOTHECARY_RESTORED]) {
    return { ok: false, message: 'โรงปรุงยาขั้นสูงยังไม่ได้ซ่อมแซม' };
  }
  if (!canCraftRecipe(save, recipe)) {
    return { ok: false, message: 'ทองหรือวัสดุซ่อมเมืองไม่เพียงพอ' };
  }
  save.player.gold -= Number(recipe.gold || 0);
  for (const [itemId, qty] of Object.entries(recipe.materials || {})) {
    progression.consumeItem(save, itemId, qty);
  }
  progression.addItem(save, recipe.output_item_id, recipe.output_qty || 1);
  const outDef = progression.registry.itemsById.get(recipe.output_item_id);
  const outName = outDef ? (outDef.name_th || outDef.name) : recipe.output_item_id;
  return {
    ok: true,
    item_id: recipe.output_item_id,
    qty: recipe.output_qty || 1,
    message: `⚗️ ปรุง ${outName} ×${recipe.output_qty || 1} สำเร็จ!`,
  };
}

// ==================== SOUL FORGE (NATURE / IV / EV) ====================

export function forgeReforgeNature(save, monsterUid, newNatureId, progression, useCrystal = false) {
  if (!save?.quests?.story_flags?.[SOUL_FORGE_RESTORED]) {
    return { ok: false, message: 'แท่นหลอมพันธสัญญายังไม่ได้ซ่อมแซม' };
  }
  const mon = (save.party || []).find((m) => m.uid === monsterUid);
  if (!mon) return { ok: false, message: 'ไม่พบอสูรในทีม' };
  const natDef = progression.registry.naturesById.get(newNatureId);
  if (!natDef) return { ok: false, message: 'ไม่พบนิสัยที่เลือก' };
  if (mon.nature_id === newNatureId) return { ok: false, message: 'อสูรตัวนี้มีนิสัยนี้อยู่แล้ว' };

  if (useCrystal) {
    if (ownedQty(save, 'train_pact_reforger') < 1) return { ok: false, message: 'ไม่มีผลึกปรับนิสัยพันธะในกระเป๋า' };
    progression.consumeItem(save, 'train_pact_reforger', 1);
  } else {
    if (Number(save.player?.gold || 0) < SOUL_FORGE_COSTS.natureGold || ownedQty(save, 'material_foundation_stone') < SOUL_FORGE_COSTS.natureStone) {
      return { ok: false, message: `ต้องใช้ ${SOUL_FORGE_COSTS.natureGold.toLocaleString()} G และ หินฐาน ×${SOUL_FORGE_COSTS.natureStone}` };
    }
    save.player.gold -= SOUL_FORGE_COSTS.natureGold;
    progression.consumeItem(save, 'material_foundation_stone', SOUL_FORGE_COSTS.natureStone);
  }

  mon.nature_id = newNatureId;
  const newStats = progression.calculateStats(mon);
  mon.current_hp = Math.min(newStats.hp, Math.max(mon.current_hp > 0 ? 1 : 0, mon.current_hp));
  return { ok: true, nature: natDef, message: `🔮 ปรับนิสัยเป็น "${natDef.name_th}" เรียบร้อยแล้ว!` };
}

export function forgeRefineIv(save, monsterUid, statKey, progression) {
  if (!save?.quests?.story_flags?.[SOUL_FORGE_RESTORED]) {
    return { ok: false, message: 'แท่นหลอมพันธสัญญายังไม่ได้ซ่อมแซม' };
  }
  const validStats = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  if (!validStats.includes(statKey)) return { ok: false, message: 'ค่าพลังไม่ถูกต้อง' };
  const mon = (save.party || []).find((m) => m.uid === monsterUid);
  if (!mon) return { ok: false, message: 'ไม่พบอสูรในทีม' };
  if (!mon.ivs) mon.ivs = { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 };
  const curIv = Number(mon.ivs[statKey] || 0);
  if (curIv >= 31) return { ok: false, message: `ค่า IV ${statKey.toUpperCase()} เต็ม 31 อยู่แล้ว!` };

  if (Number(save.player?.gold || 0) < SOUL_FORGE_COSTS.ivGold || ownedQty(save, 'material_foundation_stone') < SOUL_FORGE_COSTS.ivStone) {
    return { ok: false, message: `ต้องใช้ ${SOUL_FORGE_COSTS.ivGold.toLocaleString()} G และ หินฐาน ×${SOUL_FORGE_COSTS.ivStone}` };
  }

  const oldStats = progression.calculateStats(mon);
  save.player.gold -= SOUL_FORGE_COSTS.ivGold;
  progression.consumeItem(save, 'material_foundation_stone', SOUL_FORGE_COSTS.ivStone);

  const nextIv = Math.min(31, curIv + SOUL_FORGE_COSTS.ivGain);
  mon.ivs[statKey] = nextIv;
  const newStats = progression.calculateStats(mon);
  if (statKey === 'hp' && mon.current_hp > 0) {
    mon.current_hp = Math.min(newStats.hp, mon.current_hp + Math.max(0, newStats.hp - oldStats.hp));
  }
  return { ok: true, statKey, oldIv: curIv, newIv: nextIv, message: `💎 ขัดเกลา IV ${statKey.toUpperCase()} สำเร็จ (${curIv} → ${nextIv})!` };
}

export function forgeResetEv(save, monsterUid, progression) {
  if (!save?.quests?.story_flags?.[SOUL_FORGE_RESTORED]) {
    return { ok: false, message: 'แท่นหลอมพันธสัญญายังไม่ได้ซ่อมแซม' };
  }
  const mon = (save.party || []).find((m) => m.uid === monsterUid);
  if (!mon) return { ok: false, message: 'ไม่พบอสูรในทีม' };
  const totalEv = Object.values(mon.evs || {}).reduce((a, b) => a + Number(b || 0), 0);
  if (totalEv <= 0) return { ok: false, message: 'ค่า EV ของอสูรตัวนี้เป็น 0 อยู่แล้ว' };

  if (Number(save.player?.gold || 0) < SOUL_FORGE_COSTS.evResetGold || ownedQty(save, 'material_mistwood_timber') < SOUL_FORGE_COSTS.evResetTimber) {
    return { ok: false, message: `ต้องใช้ ${SOUL_FORGE_COSTS.evResetGold.toLocaleString()} G และ ไม้สนหมอก ×${SOUL_FORGE_COSTS.evResetTimber}` };
  }

  save.player.gold -= SOUL_FORGE_COSTS.evResetGold;
  progression.consumeItem(save, 'material_mistwood_timber', SOUL_FORGE_COSTS.evResetTimber);
  mon.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  const newStats = progression.calculateStats(mon);
  if (mon.current_hp > 0) mon.current_hp = Math.min(newStats.hp, Math.max(1, mon.current_hp));
  return { ok: true, message: '🌿 ล้างค่า EV แฝงทั้งหมดเป็น 0 พร้อมปั้นสายใหม่แล้ว!' };
}

export const AWAKEN_COSTS = {
  minLevel: 50,
  minTrust: 150,
  gold: 3000,
  stone: 3,
  timber: 3,
};

export function forgeAwakenMonster(save, monsterUid, progression, registry) {
  if (!save?.quests?.story_flags?.[SOUL_FORGE_RESTORED]) {
    return { ok: false, message: 'แท่นหลอมพันธสัญญายังไม่ได้ซ่อมแซม' };
  }
  const mon = (save.party || []).find((m) => m.uid === monsterUid);
  if (!mon) return { ok: false, message: 'ไม่พบอสูรในทีม' };
  if (mon.awakened) return { ok: false, message: 'อสูรตัวนี้ปลุกพลัง Awakening Mastery ไปแล้ว!' };

  const sp = registry?.monstersById?.get(mon.species_id);
  const maxStage = Number(sp?.max_stage || sp?.stages?.length || 1);
  if (Number(mon.stage || 1) < maxStage) {
    return { ok: false, message: `ต้องวิวัฒนาการถึงร่างสูงสุด (ขั้นที่ ${maxStage}) ก่อนจึงจะปลุกพลังได้` };
  }
  if (Number(mon.level || 1) < AWAKEN_COSTS.minLevel) {
    return { ok: false, message: `ต้องมีเลเวลอย่างน้อย Lv.${AWAKEN_COSTS.minLevel} (ตอนนี้ Lv.${mon.level})` };
  }
  if (Number(mon.trust || 0) < AWAKEN_COSTS.minTrust) {
    return { ok: false, message: `ต้องมีค่า Trust อย่างน้อย ${AWAKEN_COSTS.minTrust} (ตอนนี้ ${mon.trust || 0})` };
  }
  if (Number(save.player?.gold || 0) < AWAKEN_COSTS.gold
    || ownedQty(save, 'material_foundation_stone') < AWAKEN_COSTS.stone
    || ownedQty(save, 'material_mistwood_timber') < AWAKEN_COSTS.timber) {
    return { ok: false, message: `ต้องใช้ ${AWAKEN_COSTS.gold.toLocaleString()} G, หินฐาน ×${AWAKEN_COSTS.stone} และ ไม้สนหมอก ×${AWAKEN_COSTS.timber}` };
  }

  save.player.gold -= AWAKEN_COSTS.gold;
  progression.consumeItem(save, 'material_foundation_stone', AWAKEN_COSTS.stone);
  progression.consumeItem(save, 'material_mistwood_timber', AWAKEN_COSTS.timber);
  mon.awakened = true;
  const newStats = progression.calculateStats(mon);
  if (mon.current_hp > 0) mon.current_hp = newStats.hp;
  return { ok: true, message: '🌟 ปลุกพลัง ✦ Awakening Mastery สำเร็จ! เพิ่มสเตตัสทั้งหมด +6% ถาวร!' };
}

// =========================================================================
// ENDGAME GOLD SINKS: Paid EV Drills, Gold-Only Master Forge & Town Prosperity
// =========================================================================

export const EV_DRILL_COSTS = {
  smallGain: 10,
  smallGold: 3500,
  largeGain: 50,
  largeGold: 16000,
};

export const MASTER_GOLD_FORGE_COSTS = {
  ivStepGold: 15000,   // +3 IV with pure Gold (no stone required)
  ivMaxGold: 65000,    // Instant max 31 IV in one stat with pure Gold
  awakenGold: 120000,  // Awakening Mastery with pure Gold (no materials required)
};

export const TOWN_PROSPERITY_LEVELS = [
  { level: 1, cost: 50000,   title: 'เมืองชายแดนรุ่งเรือง I',   shopDiscountPct: 3,  expBonusPct: 2,  trustBonusPct: 5 },
  { level: 2, cost: 120000,  title: 'เมืองชายแดนรุ่งเรือง II',  shopDiscountPct: 6,  expBonusPct: 4,  trustBonusPct: 10 },
  { level: 3, cost: 250000,  title: 'ศูนย์กลางการค้า III',      shopDiscountPct: 9,  expBonusPct: 6,  trustBonusPct: 15 },
  { level: 4, cost: 500000,  title: 'นครป้อมปราการทองคำ IV',    shopDiscountPct: 12, expBonusPct: 8,  trustBonusPct: 20 },
  { level: 5, cost: 1000000, title: 'มหานครแห่งวัลโดเรีย V',    shopDiscountPct: 15, expBonusPct: 10, trustBonusPct: 25 },
];

export function trainEvDrill(save, monsterUid, statKey, large = false, progression) {
  if (!save?.quests?.story_flags?.[TRAINING_RESTORED]) {
    return { ok: false, message: 'ต้องซ่อมลานฝึกของทอร์ฟก่อนจึงจะฝึก EV แบบเร่งด่วนได้' };
  }
  const mon = (save.party || []).find((m) => m.uid === monsterUid);
  if (!mon) return { ok: false, message: 'ไม่พบอสูรในทีม' };
  if (!mon.evs) mon.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  const cur = Number(mon.evs[statKey] || 0);
  const total = Object.values(mon.evs).reduce((a, b) => a + Number(b || 0), 0);
  if (cur >= 252) return { ok: false, message: `ค่า EV ${statKey.toUpperCase()} เต็ม 252 แล้ว!` };
  if (total >= 510) return { ok: false, message: 'ค่า EV รวมเต็ม 510 แล้ว! (ล้าง EV ที่แท่นหลอมได้)' };

  const gainReq = large ? EV_DRILL_COSTS.largeGain : EV_DRILL_COSTS.smallGain;
  const cost = large ? EV_DRILL_COSTS.largeGold : EV_DRILL_COSTS.smallGold;
  if (Number(save.player?.gold || 0) < cost) {
    return { ok: false, message: `ต้องใช้ ${cost.toLocaleString()} G สำหรับการฝึกนี้` };
  }
  const actualGain = Math.min(gainReq, 252 - cur, 510 - total);
  const oldStats = progression.calculateStats(mon);
  save.player.gold -= cost;
  mon.evs[statKey] = cur + actualGain;
  const newStats = progression.calculateStats(mon);
  if (statKey === 'hp' && mon.current_hp > 0) {
    mon.current_hp = Math.min(newStats.hp, mon.current_hp + Math.max(0, newStats.hp - oldStats.hp));
  }
  return { ok: true, message: `🏋️ ฝึก EV ${statKey.toUpperCase()} +${actualGain} (${cur} → ${cur + actualGain}) สำเร็จ!` };
}

export function forgeRefineIvGoldOnly(save, monsterUid, statKey, maxOut = false, progression) {
  if (!save?.quests?.story_flags?.[SOUL_FORGE_RESTORED]) {
    return { ok: false, message: 'แท่นหลอมพันธสัญญายังไม่ได้ซ่อมแซม' };
  }
  const mon = (save.party || []).find((m) => m.uid === monsterUid);
  if (!mon || !mon.ivs) return { ok: false, message: 'ไม่พบอสูรในทีม' };
  const curIv = Number(mon.ivs[statKey] ?? 0);
  if (curIv >= 31) return { ok: false, message: `ค่า IV ${statKey.toUpperCase()} เต็ม 31 อยู่แล้ว!` };

  const cost = maxOut ? MASTER_GOLD_FORGE_COSTS.ivMaxGold : MASTER_GOLD_FORGE_COSTS.ivStepGold;
  if (Number(save.player?.gold || 0) < cost) {
    return { ok: false, message: `ต้องใช้ ${cost.toLocaleString()} G` };
  }
  const oldStats = progression.calculateStats(mon);
  save.player.gold -= cost;
  const nextIv = maxOut ? 31 : Math.min(31, curIv + SOUL_FORGE_COSTS.ivGain);
  mon.ivs[statKey] = nextIv;
  const newStats = progression.calculateStats(mon);
  if (statKey === 'hp' && mon.current_hp > 0) {
    mon.current_hp = Math.min(newStats.hp, mon.current_hp + Math.max(0, newStats.hp - oldStats.hp));
  }
  return { ok: true, message: `💎 หลอมทองขัดเกลา IV ${statKey.toUpperCase()} สำเร็จ (${curIv} → ${nextIv})!` };
}

export function forgeAwakenGoldOnly(save, monsterUid, progression, registry) {
  if (!save?.quests?.story_flags?.[SOUL_FORGE_RESTORED]) {
    return { ok: false, message: 'แท่นหลอมพันธสัญญายังไม่ได้ซ่อมแซม' };
  }
  const mon = (save.party || []).find((m) => m.uid === monsterUid);
  if (!mon) return { ok: false, message: 'ไม่พบอสูรในทีม' };
  if (mon.awakened) return { ok: false, message: 'อสูรตัวนี้ปลุกพลัง Awakening Mastery ไปแล้ว!' };

  const sp = registry?.monstersById?.get(mon.species_id);
  const maxStage = Number(sp?.max_stage || sp?.stages?.length || 1);
  if (Number(mon.stage || 1) < maxStage) {
    return { ok: false, message: `ต้องวิวัฒนาการถึงร่างสูงสุด (ขั้นที่ ${maxStage}) ก่อน` };
  }
  if (Number(mon.level || 1) < AWAKEN_COSTS.minLevel) {
    return { ok: false, message: `ต้องมีเลเวลอย่างน้อย Lv.${AWAKEN_COSTS.minLevel}` };
  }
  if (Number(mon.trust || 0) < AWAKEN_COSTS.minTrust) {
    return { ok: false, message: `ต้องมีค่า Trust อย่างน้อย ${AWAKEN_COSTS.minTrust}` };
  }
  if (Number(save.player?.gold || 0) < MASTER_GOLD_FORGE_COSTS.awakenGold) {
    return { ok: false, message: `ต้องใช้ ${MASTER_GOLD_FORGE_COSTS.awakenGold.toLocaleString()} G` };
  }
  save.player.gold -= MASTER_GOLD_FORGE_COSTS.awakenGold;
  mon.awakened = true;
  const newStats = progression.calculateStats(mon);
  if (mon.current_hp > 0) mon.current_hp = newStats.hp;
  return { ok: true, message: '🌟 ปลุกพลัง ✦ Awakening Mastery (ทองล้วน) สำเร็จ! เพิ่มสเตตัส +6% ถาวร!' };
}

export function getTownProsperity(save) {
  const lv = Math.max(0, Math.min(TOWN_PROSPERITY_LEVELS.length, Number(save?.town_prosperity?.level || 0)));
  const current = lv > 0 ? TOWN_PROSPERITY_LEVELS[lv - 1] : { level: 0, title: 'เมืองชายแดนเริ่มต้น', shopDiscountPct: 0, expBonusPct: 0, trustBonusPct: 0 };
  const next = TOWN_PROSPERITY_LEVELS[lv] || null;
  return { ...current, next, donated: Number(save?.town_prosperity?.total_donated || 0) };
}

export function donateTownProsperity(save) {
  const info = getTownProsperity(save);
  if (!info.next) return { ok: false, message: 'เมืองชายแดนพัฒนาถึงระดับสูงสุด (Lv.5) แล้ว!' };
  if (Number(save.player?.gold || 0) < info.next.cost) {
    return { ok: false, message: `ต้องใช้ ${info.next.cost.toLocaleString()} G เพื่อพัฒนาเมืองเป็นระดับ ${info.next.level}` };
  }
  save.player.gold -= info.next.cost;
  save.town_prosperity = {
    level: info.next.level,
    total_donated: info.donated + info.next.cost,
  };
  return { ok: true, newTier: info.next, message: `🏛️ พัฒนาเมืองเป็น「${info.next.title}」แล้ว! (ส่วนลดร้านค้า -${info.next.shopDiscountPct}% · EXP +${info.next.expBonusPct}%)` };
}
