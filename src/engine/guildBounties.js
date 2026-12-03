/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Endless Guild Bounties & Rank System
 * Powers Clara's Bounty Board in Border Town with rotating contracts and Guild Ranks (F → Mythic).
 */

export const GUILD_RANKS = [
  { rank: 'F', minGp: 0, title: 'ผู้ฝึกหัดสมาคม', goldBonusPct: 0, color: '#94a3b8' },
  { rank: 'E', minGp: 100, title: 'นักสำรวจหน้าใหม่', goldBonusPct: 3, color: '#a3e635' },
  { rank: 'D', minGp: 250, title: 'ผู้พิทักษ์ชายแดน', goldBonusPct: 6, color: '#4ade80' },
  { rank: 'C', minGp: 500, title: 'นักล่าพันธสัญญา', goldBonusPct: 9, color: '#38bdf8' },
  { rank: 'B', minGp: 900, title: 'ผู้คุมแนวหน้า', goldBonusPct: 12, color: '#818cf8' },
  { rank: 'A', minGp: 1500, title: 'อัศวินวิญญาณ', goldBonusPct: 16, color: '#c084fc' },
  { rank: 'S', minGp: 2400, title: 'ปรมาจารย์สมาคม', goldBonusPct: 20, color: '#f59e0b' },
  { rank: 'S+', minGp: 3600, title: 'ราชันนักล่า', goldBonusPct: 23, color: '#fb7185' },
  { rank: 'Mythic', minGp: 5000, title: 'ตำนานแห่งวัลโดเรีย', goldBonusPct: 25, color: '#fde047' },
];

export const BOUNTY_REFRESH_COST = 250;

const REWARD_POOL = [
  { item_id: 'material_mistwood_timber', qty: 2, minRankIdx: 0 },
  { item_id: 'material_foundation_stone', qty: 2, minRankIdx: 0 },
  { item_id: 'med_full_draught', qty: 2, minRankIdx: 1 },
  { item_id: 'pact_runic_sigil', qty: 2, minRankIdx: 2 },
  { item_id: 'pact_rift_seal', qty: 1, minRankIdx: 4 },
  { item_id: 'train_pact_reforger', qty: 1, minRankIdx: 5 },
];

export function getGuildRankInfo(gp = 0) {
  const safeGp = Math.max(0, Math.floor(Number(gp) || 0));
  let idx = 0;
  for (let i = GUILD_RANKS.length - 1; i >= 0; i--) {
    if (safeGp >= GUILD_RANKS[i].minGp) {
      idx = i;
      break;
    }
  }
  const current = GUILD_RANKS[idx];
  const next = GUILD_RANKS[idx + 1] || null;
  return {
    ...current,
    index: idx,
    gp: safeGp,
    nextRank: next,
    gpToNext: next ? Math.max(0, next.minGp - safeGp) : 0,
  };
}

function seededRand(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function pickHuntingZones(save, registry) {
  const unlocked = new Set(save?.world?.unlocked_zones || ['zone_mistwood_outskirts']);
  const zones = [];
  for (const [zid, z] of (registry?.zonesById || new Map()).entries()) {
    if (!unlocked.has(zid)) continue;
    if (z.zone_type === 'town' || zid === 'zone_covenant_tower') continue;
    if (Number(z.wild_species_count || 0) > 0 || registry.encountersByZoneMethod.has(`${zid}::land`)) {
      zones.push(z);
    }
  }
  if (!zones.length) {
    const fallback = registry?.zonesById?.get('zone_mistwood_outskirts');
    if (fallback) zones.push(fallback);
  }
  return zones;
}

function generateContract(save, registry, seed, slotIdx) {
  const rand = seededRand(seed * 7919 + slotIdx * 104729 + 31);
  const rankInfo = getGuildRankInfo(save?.guild_bounties?.gp || 0);
  const huntingZones = pickHuntingZones(save, registry);
  const towerCleared = (save?.tower?.best_floor || 0) > 0 || (save?.quests?.story_flags?.binding_tutorial_done === true);
  const activeRiftZone = save?.rift_outbreak?.active && !save?.rift_outbreak?.cleared ? save.rift_outbreak.zone_id : null;

  const kinds = ['hunt_zone', 'catch_any', 'battle_win', 'chain_reach'];
  if (towerCleared) kinds.push('tower_clear');
  if (activeRiftZone) kinds.push('rift_hunt');

  const kind = kinds[Math.floor(rand() * kinds.length)];
  const eligibleRewards = REWARD_POOL.filter((r) => rankInfo.index >= r.minRankIdx);
  const itemReward = eligibleRewards[Math.floor(rand() * eligibleRewards.length)] || REWARD_POOL[0];
  const baseGold = 350 + rankInfo.index * 160 + Math.floor(rand() * 200);
  const baseGp = 40 + rankInfo.index * 10 + Math.floor(rand() * 20);
  const id = `bounty_${seed}_${slotIdx}_${kind}`;

  if (kind === 'hunt_zone' && huntingZones.length) {
    const z = huntingZones[Math.floor(rand() * huntingZones.length)];
    const target = 3 + Math.floor(rand() * 3);
    return {
      id,
      kind,
      zone_id: z.zone_id,
      title: `ลาดตระเวน · ${z.name_th}`,
      desc: `ปราบอสูรในพื้นที่ ${z.name_th} ให้ครบ ${target} ตัว`,
      target,
      progress: 0,
      gp: baseGp + target * 5,
      gold: baseGold + target * 60,
      item_id: itemReward.item_id,
      item_qty: itemReward.qty,
    };
  }
  if (kind === 'catch_any') {
    const target = 2 + Math.floor(rand() * 2);
    return {
      id,
      kind,
      title: 'ขยายบันทึกพันธสัญญา',
      desc: `จับอสูรป่าสายพันธุ์ใดก็ได้ครบ ${target} ตัว`,
      target,
      progress: 0,
      gp: baseGp + 15,
      gold: baseGold + 140,
      item_id: itemReward.item_id,
      item_qty: itemReward.qty,
    };
  }
  if (kind === 'chain_reach') {
    const target = rankInfo.index >= 3 ? 10 : 5;
    return {
      id,
      kind,
      title: `ล่าต่อเนื่อง Hunt Chain ×${target}`,
      desc: `ทำสถิติ Hunt Chain ต่อเนื่องให้ถึง ${target} ตัวขึ้นไป`,
      target,
      progress: 0,
      gp: baseGp + (target >= 10 ? 35 : 15),
      gold: baseGold + (target >= 10 ? 350 : 120),
      item_id: itemReward.item_id,
      item_qty: itemReward.qty,
    };
  }
  if (kind === 'tower_clear') {
    const target = rankInfo.index >= 4 ? 2 : 1;
    return {
      id,
      kind,
      title: 'พิชิตหอคอยพันธสัญญา',
      desc: `ชนะการประลองในหอคอยพันธสัญญาครบ ${target} ชั้น`,
      target,
      progress: 0,
      gp: baseGp + 25 * target,
      gold: baseGold + 220 * target,
      item_id: itemReward.item_id,
      item_qty: itemReward.qty,
    };
  }
  if (kind === 'rift_hunt' && activeRiftZone) {
    const zName = registry?.zonesById?.get(activeRiftZone)?.name_th || activeRiftZone;
    return {
      id,
      kind,
      zone_id: activeRiftZone,
      title: `สกัดกั้นรอยแยก · ${zName}`,
      desc: `ปราบอสูรในเขตรอยแยก ${zName} ครบ 2 ตัว`,
      target: 2,
      progress: 0,
      gp: baseGp + 45,
      gold: baseGold + 380,
      item_id: 'material_foundation_stone',
      item_qty: 2,
    };
  }

  const target = 4 + Math.floor(rand() * 3);
  return {
    id,
    kind: 'battle_win',
    title: 'ฝึกปรือสนามจริง',
    desc: `ชนะการต่อสู้ (อสูรป่าหรือผู้ท้าสู้) ครบ ${target} ครั้ง`,
    target,
    progress: 0,
    gp: baseGp,
    gold: baseGold,
    item_id: itemReward.item_id,
    item_qty: itemReward.qty,
  };
}

export function ensureGuildBountiesState(save, registry) {
  if (!save) return null;
  if (!save.guild_bounties || typeof save.guild_bounties !== 'object') {
    save.guild_bounties = { gp: 0, completed_count: 0, seed: 1, contracts: [] };
  }
  const st = save.guild_bounties;
  st.gp = Math.max(0, Number(st.gp) || 0);
  st.completed_count = Math.max(0, Number(st.completed_count) || 0);
  st.seed = Math.max(1, Number(st.seed) || 1);
  if (!Array.isArray(st.contracts)) st.contracts = [];
  while (st.contracts.length < 3) {
    st.seed += 1;
    st.contracts.push(generateContract(save, registry, st.seed, st.contracts.length));
  }
  return st;
}

export function addGuildPoints(save, amount) {
  if (!save || !amount) return { rankedUp: false, rank: getGuildRankInfo(save?.guild_bounties?.gp || 0) };
  if (!save.guild_bounties) save.guild_bounties = { gp: 0, completed_count: 0, seed: 1, contracts: [] };
  const before = getGuildRankInfo(save.guild_bounties.gp);
  save.guild_bounties.gp = Math.max(0, (Number(save.guild_bounties.gp) || 0) + Math.floor(amount));
  const after = getGuildRankInfo(save.guild_bounties.gp);
  return { rankedUp: after.index > before.index, rank: after };
}

export function recordBountyEvent(save, eventType, payload = {}, registry = null) {
  if (!save) return [];
  const st = ensureGuildBountiesState(save, registry);
  const newlyCompleted = [];
  for (const c of st.contracts) {
    if (c.progress >= c.target) continue;
    let inc = 0;
    let setVal = null;
    if (c.kind === 'hunt_zone' && (eventType === 'battle_win' || eventType === 'capture') && payload.zoneId === c.zone_id) {
      inc = 1;
    } else if (c.kind === 'catch_any' && eventType === 'capture') {
      inc = 1;
    } else if (c.kind === 'battle_win' && (eventType === 'battle_win' || eventType === 'capture')) {
      inc = 1;
    } else if (c.kind === 'chain_reach' && eventType === 'hunt_chain') {
      setVal = Math.max(c.progress, Number(payload.streak || 0));
    } else if (c.kind === 'tower_clear' && eventType === 'tower_win') {
      inc = 1;
    } else if (c.kind === 'rift_hunt' && eventType === 'rift_encounter' && (!c.zone_id || payload.zoneId === c.zone_id)) {
      inc = 1;
    }
    const prev = c.progress;
    if (setVal !== null) c.progress = Math.min(c.target, setVal);
    else if (inc > 0) c.progress = Math.min(c.target, c.progress + inc);
    if (prev < c.target && c.progress >= c.target) {
      newlyCompleted.push(c);
    }
  }
  return newlyCompleted;
}

export function claimGuildBounty(save, contractId, progression, registry) {
  const st = ensureGuildBountiesState(save, registry);
  const idx = st.contracts.findIndex((c) => c.id === contractId);
  if (idx < 0) return { ok: false, error: 'ไม่พบสัญญาภารกิจนี้' };
  const c = st.contracts[idx];
  if (c.progress < c.target) return { ok: false, error: 'ยังทำเงื่อนไขสัญญาไม่ครบ' };

  const rankBefore = getGuildRankInfo(st.gp);
  const bonusMult = 1 + (rankBefore.goldBonusPct || 0) / 100;
  const finalGold = Math.round(c.gold * bonusMult);
  save.player.gold += finalGold;
  if (c.item_id && progression) {
    progression.addItem(save, c.item_id, c.item_qty || 1);
  }
  const { rankedUp, rank } = addGuildPoints(save, c.gp);
  st.completed_count += 1;
  st.seed += 1;
  st.contracts[idx] = generateContract(save, registry, st.seed, idx);

  return {
    ok: true,
    claimed: c,
    gold: finalGold,
    gp: c.gp,
    item_id: c.item_id,
    item_qty: c.item_qty || 1,
    rankedUp,
    newRank: rank,
  };
}

export function refreshGuildBounties(save, registry, costGold = BOUNTY_REFRESH_COST) {
  const st = ensureGuildBountiesState(save, registry);
  if ((save.player?.gold || 0) < costGold) {
    return { ok: false, error: `ต้องใช้ ${costGold.toLocaleString()} G เพื่อรีเฟรชกระดานล่าค่าหัว` };
  }
  save.player.gold -= costGold;
  st.contracts = st.contracts.map((c, idx) => {
    if (c.progress >= c.target) return c; // Preserve already-completed ready-to-claim contracts!
    st.seed += 1;
    return generateContract(save, registry, st.seed, idx);
  });
  return { ok: true, contracts: st.contracts };
}
