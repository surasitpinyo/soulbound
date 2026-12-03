export const TOWER_ZONE_ID = 'zone_covenant_tower';
export const TOWER_SIZE = 20;

const milestoneRewards = {
  5: { gold: 500, item: 'med_alchemist_tonic', quantity: 3 },
  10: { gold: 1000, item: 'pact_runic_sigil', quantity: 3 },
  15: { gold: 1800, item: 'med_valdoria_elixir', quantity: 2 },
  20: { gold: 3000, item: 'pact_sovereign_crown', quantity: 1 },
};

const ENDLESS_WEATHERS = [null, 'Blizzard', 'Scorch', 'Deluge', 'Thunderstorm', 'Ashstorm'];
const ENDLESS_BOSS_ITEMS = [
  { item: 'material_foundation_stone', quantity: 3 },
  { item: 'pact_rift_seal', quantity: 1 },
  { item: 'train_pact_reforger', quantity: 1 },
  { item: 'med_valdoria_elixir', quantity: 2 },
];

export function getTowerProgress(save) {
  const value = (n, max) => Number.isInteger(n) ? Math.max(0, Math.min(max, n)) : 0;
  const runCleared = value(save.tower?.run_cleared, TOWER_SIZE);
  const bestFloor = Math.max(runCleared, value(save.tower?.best_floor, TOWER_SIZE));
  const endlessFloor = value(save.tower?.endless_floor, 9999);
  const bestEndless = Math.max(endlessFloor, value(save.tower?.best_endless_floor, 9999));
  return {
    run_cleared: runCleared,
    best_floor: bestFloor,
    completed_runs: value(save.tower?.completed_runs, Number.MAX_SAFE_INTEGER),
    endless_floor: endlessFloor,
    best_endless_floor: bestEndless,
  };
}

export function isEndlessUnlocked(save) {
  const p = getTowerProgress(save);
  return p.best_floor >= TOWER_SIZE || p.completed_runs >= 1;
}

export function resetTowerRun(save) {
  const progress = getTowerProgress(save);
  if (progress.run_cleared !== TOWER_SIZE) return false;
  save.tower = { ...progress, run_cleared: 0 };
  return true;
}

export function resetEndlessTowerRun(save) {
  const progress = getTowerProgress(save);
  if (!isEndlessUnlocked(save)) return false;
  save.tower = { ...progress, endless_floor: TOWER_SIZE };
  return true;
}

export function getTowerTeam(floor, progress) {
  const alternate = floor.alternate_team && progress.completed_runs % 2 === 1;
  return alternate ? floor.alternate_team : floor.team;
}

export function buildTowerBattle(save, floors, progression) {
  const progress = getTowerProgress(save);
  const floorNumber = progress.run_cleared + 1;
  const floor = floors[floorNumber - 1];
  if (!floor || floorNumber > TOWER_SIZE) return { error: 'ผ่านครบทุกชั้นแล้ว เริ่มรอบใหม่หรือเข้าสู่โหมดไร้สิ้นสุด (ชั้น 21+) ที่เสาเวทมนตร์ได้' };
  const playerParty = structuredClone((save.party || []).slice(0, floor.party_limit));
  const minimum = floor.format === '2v2' ? 2 : 1;
  if (playerParty.length < minimum) return { error: `จัดอสูรในทีมอย่างน้อย ${minimum} ตัวสำหรับชั้นนี้` };
  progression.healParty({ party: playerParty });
  const enemyParty = getTowerTeam(floor, progress).map(([speciesId, stage, level]) =>
    progression.createMonsterInstance(speciesId, { stage, level, is_shiny: false }));
  return { floor, floorNumber, playerParty, enemyParty };
}

export function recordTowerWin(save, floorNumber, progression) {
  const progress = getTowerProgress(save);
  if (floorNumber !== progress.run_cleared + 1 || floorNumber > TOWER_SIZE) return null;
  const firstClear = floorNumber > progress.best_floor;
  const reward = firstClear ? milestoneRewards[floorNumber] : null;
  if (reward) {
    save.player.gold += reward.gold;
    progression.addItem(save, reward.item, reward.quantity);
  }
  save.tower = {
    ...progress,
    run_cleared: floorNumber,
    best_floor: Math.max(floorNumber, progress.best_floor),
    completed_runs: progress.completed_runs + Number(floorNumber === TOWER_SIZE),
  };
  return { complete: floorNumber === TOWER_SIZE, reward };
}

function endlessRand(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function buildEndlessFloorConfig(floorNumber, registry) {
  const tier = Math.max(1, floorNumber - TOWER_SIZE);
  const isBoss = floorNumber % 5 === 0;
  const rand = endlessRand(floorNumber * 2654435761 + 97);

  const allSpecies = Array.from((registry?.monstersById || new Map()).values());
  const highPool = allSpecies.filter((m) => ['Epic', 'Ultra Rare', 'Legendary'].includes(m.rarity));
  const pool = highPool.length >= 8 ? highPool : allSpecies;
  const baseLv = Math.min(100, 72 + (tier - 1) * 2 + (isBoss ? 2 : 0));

  const team = [];
  const used = new Set();
  for (let i = 0; i < 4 && pool.length > 0; i++) {
    let pick = pool[Math.floor(rand() * pool.length)];
    for (let tries = 0; tries < 8 && used.has(pick.species_id); tries++) {
      pick = pool[Math.floor(rand() * pool.length)];
    }
    used.add(pick.species_id);
    const stage = Math.max(1, Number(pick.max_stage || 1));
    team.push([pick.species_id, stage, Math.min(100, baseLv + (i === 0 && isBoss ? 2 : 0))]);
  }

  const weather = ENDLESS_WEATHERS[(floorNumber + (isBoss ? 1 : 0)) % ENDLESS_WEATHERS.length];
  const trickRoom = !isBoss && floorNumber % 7 === 0 ? 5 : 0;
  const tailwind = isBoss && floorNumber % 10 === 0 ? 4 : 0;
  const hazards = floorNumber >= 25 && floorNumber % 4 === 0
    ? [floorNumber % 8 === 0 ? 'obsidian_spikes' : 'venom_caltrops']
    : [];

  return {
    floor: floorNumber,
    name: isBoss ? `ผู้คุมรอยแยกไร้สิ้นสุด · ชั้น ${floorNumber}` : `ห้วงประลองไร้สิ้นสุด · ชั้น ${floorNumber}`,
    format: '2v2',
    party_limit: 4,
    weather,
    trick_room_turns: trickRoom,
    enemy_tailwind_turns: tailwind,
    player_hazards: hazards,
    is_boss: isBoss,
    team,
  };
}

export function buildEndlessTowerBattle(save, registry, progression) {
  if (!isEndlessUnlocked(save)) {
    return { error: `ต้องพิชิตหอคอยชั้น ${TOWER_SIZE} อย่างน้อย 1 รอบก่อนเพื่อปลดล็อกโหมดไร้สิ้นสุด` };
  }
  const progress = getTowerProgress(save);
  const floorNumber = Math.max(TOWER_SIZE, progress.endless_floor) + 1;
  const floor = buildEndlessFloorConfig(floorNumber, registry);
  const playerParty = structuredClone((save.party || []).slice(0, floor.party_limit));
  if (playerParty.length < 2) {
    return { error: 'โหมดไร้สิ้นสุดเป็นศึกคู่ 2v2 ต้องจัดอสูรในทีมอย่างน้อย 2 ตัว' };
  }
  progression.healParty({ party: playerParty });
  const enemyParty = floor.team.map(([speciesId, stage, level]) =>
    progression.createMonsterInstance(speciesId, { stage, level, is_shiny: floor.is_boss && Math.random() < 0.08 }));
  return { floor, floorNumber, playerParty, enemyParty, endless: true };
}

export function recordEndlessTowerWin(save, floorNumber, progression) {
  const progress = getTowerProgress(save);
  const expected = Math.max(TOWER_SIZE, progress.endless_floor) + 1;
  if (floorNumber !== expected || floorNumber <= TOWER_SIZE) return null;
  const tier = floorNumber - TOWER_SIZE;
  const isBoss = floorNumber % 5 === 0;
  const gold = 600 + tier * 120 + (isBoss ? 800 : 0);
  const gp = isBoss ? 85 : 35;
  const bossPick = isBoss ? ENDLESS_BOSS_ITEMS[(Math.floor(floorNumber / 5) - 1) % ENDLESS_BOSS_ITEMS.length] : null;

  save.player.gold += gold;
  if (bossPick && progression) {
    progression.addItem(save, bossPick.item, bossPick.quantity);
  }
  const newBest = Math.max(floorNumber, progress.best_endless_floor);
  save.tower = {
    ...progress,
    endless_floor: floorNumber,
    best_endless_floor: newBest,
  };
  return {
    floorNumber,
    isBoss,
    newRecord: floorNumber > progress.best_endless_floor,
    gold,
    gp,
    rewardItem: bossPick,
  };
}
