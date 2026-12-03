import { TOWER_SIZE, getTowerProgress } from './tower.js';

const achievements = [
  { id: 'explore_10', name: 'นักสำรวจวัลโดเรีย I', goal: 'เดินทางถึง 10 แผนที่', key: 'visited', target: 10, gold: 500, items: { med_herb_salve: 3 } },
  { id: 'explore_20', name: 'นักสำรวจวัลโดเรีย II', goal: 'เดินทางถึง 20 แผนที่', key: 'visited', target: 20, gold: 900, items: { med_alchemist_tonic: 2 } },
  { id: 'explore_30', name: 'นักสำรวจวัลโดเรีย III', goal: 'เดินทางถึง 30 แผนที่', key: 'visited', target: 30, title: 'นักสำรวจวัลโดเรีย' },
  { id: 'catch_10', name: 'เริ่มต้นผูกพันธสัญญา', goal: 'จับอสูร 10 สายพันธุ์', key: 'caught', target: 10, items: { pact_basic_ring: 5 } },
  { id: 'catch_50', name: 'นักบันทึกอสูร', goal: 'จับอสูร 50 สายพันธุ์', key: 'caught', target: 50, items: { pact_runic_sigil: 3 } },
  { id: 'ultra_5', name: 'ผู้ตามรอยอสูรหายาก', goal: 'จับ Ultra Rare 5 สายพันธุ์', key: 'ultra', target: 5, title: 'ผู้ตามรอยอสูรหายาก',
    hint: 'ที่ใจกลางรอยแยกแกนโลก ลองสำรวจไทล์อสูรป่าทั่วไปเพื่อหา Ashfang-Rex หรือ Stormtalon-Rex' },
  { id: 'dragon_6', name: 'นักสะสมมังกร', goal: 'จับมังกรเผ่า Dragon ครบ 6 สายพันธุ์', key: 'dragons', target: 6, title: 'ผู้ผูกพันธสัญญามังกร', frame: 'กรอบบัตรลายเกล็ดมังกร' },
  { id: 'pillars_4', name: 'ผู้พิทักษ์ทั้งสี่', goal: 'ผ่านเควสผู้พิทักษ์สี่เสาหลัก', key: 'pillars', target: 1, badge: 'ตราผู้พิทักษ์ทั้งสี่' },
  { id: 'duo_trust', name: 'คู่หูรู้ใจ', goal: 'ชนะศึก 2v2 โดยมีอสูรที่ยังยืนอยู่ทั้งคู่และแต่ละตัวมี Trust อย่างน้อย 150', key: 'duo', target: 1, title: 'คู่หูรู้ใจ', items: { med_revival_ash: 2 } },
  { id: 'first_glint', name: 'ประกายวิญญาณแรก', goal: 'จับอสูร Soul-Glint ตัวแรก', key: 'glint', target: 1, title: 'ผู้ตามประกายวิญญาณ' },
  { id: 'crests_8', name: 'พันธสัญญาครบวง', goal: 'ได้รับศิลาพันธสัญญาครบ 8 ดวง', key: 'crests', target: 8, items: { med_valdoria_elixir: 2 } },
  { id: 'tower_20', name: 'ผู้พิชิตหอพันธสัญญา', goal: `ผ่านหอคอยพันธสัญญาชั้น ${TOWER_SIZE}`, key: 'tower', target: TOWER_SIZE, title: 'ผู้พิชิตหอพันธสัญญา' },
];

function achievementState(save) {
  return save.achievements ??= { claimed_ids: [], visited_zone_ids: [], high_trust_duo_win: false };
}

export function recordAchievementVisit(save, zoneId) {
  const progress = achievementState(save);
  progress.visited_zone_ids ??= [];
  if (!progress.visited_zone_ids.includes(zoneId)) progress.visited_zone_ids.push(zoneId);
}

export function recordAchievementBattle(save, battle) {
  if (battle.finished !== true || battle.winner !== 'player' || battle.format !== '2v2') return;
  const active = battle.active.player.map(index => battle.teams.player[index]);
  if (active.length === 2 && active.every(mon => mon?.hp > 0 && mon.instance.trust >= 150)) {
    achievementState(save).high_trust_duo_win = true;
  }
}

export function getAchievements(save, story) {
  const { registry } = story;
  const state = save.achievements;
  const claimed = new Set(Array.isArray(state?.claimed_ids) ? state.claimed_ids : []);
  const caught = [...new Set(save.bestiary.caught_species || [])]
    .map(id => registry.monstersById.get(id)).filter(Boolean);
  const explored = Object.entries(save.world.explored_tiles || {})
    .filter(([, tiles]) => Array.isArray(tiles) && tiles.length > 0).map(([zoneId]) => zoneId);
  const visited = new Set([save.world.current_zone_id, ...explored, ...(state?.visited_zone_ids || [])]);
  const progress = {
    visited: [...visited].filter(id => registry.zonesById.has(id)).length,
    caught: caught.length,
    ultra: caught.filter(mon => mon.rarity === 'Ultra Rare').length,
    dragons: caught.filter(mon => mon.tribe === 'Dragon').length,
    pillars: Number(save.quests.completed_quest_ids.includes('mq_a3_04_pillars')),
    duo: Number(state?.high_trust_duo_win === true),
    glint: Number((save.bestiary.shiny_species || []).some(id => registry.monstersById.has(id))),
    crests: story.getCrestProgress(save).earned.length,
    tower: getTowerProgress(save).best_floor,
  };
  return achievements.map(achievement => ({
    ...achievement,
    progress: Math.min(achievement.target, progress[achievement.key]),
    complete: progress[achievement.key] >= achievement.target,
    claimed: claimed.has(achievement.id),
  }));
}

export function claimAchievement(save, story, id) {
  const achievement = getAchievements(save, story).find(a => a.id === id);
  if (!achievement?.complete || achievement.claimed) return null;
  const state = achievementState(save);
  if (!Array.isArray(state.claimed_ids)) state.claimed_ids = [];
  for (const [item, quantity] of Object.entries(achievement.items || {})) story.progression.addItem(save, item, quantity);
  save.player.gold += achievement.gold || 0;
  state.claimed_ids.push(id);
  return achievement;
}

export function setAchievementDecoration(save, story, type, id) {
  if (!['title', 'frame', 'badge'].includes(type)) return false;
  if (id && !getAchievements(save, story).some(a => a.id === id && a.claimed && a[type])) return false;
  achievementState(save)[`equipped_${type}`] = id || null;
  return true;
}
