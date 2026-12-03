export const ENCOUNTER_GROUPS = {
  land: { icon: '🌿', label: 'อสูรป่าทั่วไป', short: '🌿 ทั่วไป', color: '#4ade80' },
  water: { icon: '🌊', label: 'อสูรน้ำ', short: '🌊 น้ำ', color: '#22d3ee' },
};

const SPECIES_RARITY_WEIGHTS = {
  Common: 76,
  Rare: 30,
  Epic: 4.5,
  'Ultra Rare': 1.5,
};

export function isWaterEncounterSpecies(species) {
  return species?.tribe === 'Aquatic' || Boolean(species?.elements.includes('Water'));
}

export function buildEncounterPool(rows, monstersById, timeOfDay) {
  const bySpecies = new Map();
  for (const row of rows) {
    if (row.time_of_day && row.time_of_day !== 'Any' && row.time_of_day !== timeOfDay
        && !(row.time_of_day === 'Night' && timeOfDay === 'Midnight')) continue;
    const rarity = monstersById.get(row.species_id)?.rarity || 'Common';
    const fixedWeight = SPECIES_RARITY_WEIGHTS[rarity];
    if (!fixedWeight) continue;
    let entry = bySpecies.get(row.species_id);
    if (!entry) {
      entry = { speciesId: row.species_id, rarity, weight: fixedWeight, rows: [] };
      bySpecies.set(row.species_id, entry);
    }
    entry.rows.push(row);
  }

  const entries = [...bySpecies.values()];
  const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
  if (totalWeight <= 0) return [];
  return entries.map((entry) => ({
    ...entry,
    probability: entry.weight / totalWeight,
  }));
}
