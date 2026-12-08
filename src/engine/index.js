/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Component C6
 * Unified Engine Facade exporting all Core Game Logic Modules.
 */

import { SoulboundDataRegistry, DATA_FILES } from './dataLoader.js';
import { ProgressionEngine, SHINY_BASE_ODDS, MAX_PARTY_SIZE, expRequiredForLevel, rollIsShiny } from './progressionEngine.js?v=1.16.18';
import { BattleEngine } from './battleEngine.js';
import { WorldEngine } from './worldEngine.js?v=1.16.17';
import { StoryEngine, SAVE_STORAGE_PREFIX } from './storyEngine.js';

export {
  DATA_FILES,
  SoulboundDataRegistry,
  ProgressionEngine,
  BattleEngine,
  WorldEngine,
  StoryEngine,
  SHINY_BASE_ODDS,
  MAX_PARTY_SIZE,
  SAVE_STORAGE_PREFIX,
  expRequiredForLevel,
  rollIsShiny,
};

/**
 * Convenience factory to boot the entire SOULBOUND Core Engine stack in one call.
 */
export async function createSoulboundCore({ baseUrl = './', customFetcher = null, rng = Math.random } = {}) {
  const registry = new SoulboundDataRegistry();
  await registry.loadAll(baseUrl, customFetcher);
  const progression = new ProgressionEngine(registry, rng);
  const battle = new BattleEngine(registry, progression, rng);
  const world = new WorldEngine(registry, progression, rng);
  const story = new StoryEngine(registry, progression);
  return { registry, progression, battle, world, story };
}
