export const gameKeywords = [
  'Puzzle', 'Horror', 'Platformer', 'Pixel Art', 'Strategy', 'Story Rich',
  'Adventure', 'Multiplayer', 'Exploration', 'Rhythm', 'Roguelike',
  'Physics Based', 'Arcade', 'Co-op', 'Simulation', 'Mystery', 'Comedy',
  'Action', 'Narrative',
];

const synonyms = {
  Puzzle: ['puzzle', 'riddle', 'logic', 'solve', 'brain', 'maze'],
  Horror: ['horror', 'scary', 'haunted', 'ghost', 'monster', 'dark'],
  Platformer: ['platform', 'jump', 'parkour', 'side scroll'],
  'Pixel Art': ['pixel', '8 bit', 'retro art', 'sprite'],
  Strategy: ['strategy', 'tactics', 'plan', 'turn based'],
  'Story Rich': ['story', 'dialogue', 'narrative', 'character'],
  Adventure: ['adventure', 'quest', 'journey', 'explore'],
  Multiplayer: ['multiplayer', 'online', 'players', 'competitive'],
  Exploration: ['explore', 'discover', 'world', 'open world'],
  Rhythm: ['rhythm', 'music', 'beat', 'tempo'],
  Roguelike: ['roguelike', 'procedural', 'permadeath', 'dungeon'],
  'Physics Based': ['physics', 'gravity', 'momentum', 'bounce'],
  Arcade: ['arcade', 'score', 'high score'],
  'Co-op': ['co-op', 'cooperative', 'together', 'teamwork'],
  Simulation: ['simulate', 'simulation', 'management', 'builder'],
  Mystery: ['mystery', 'detective', 'clue', 'investigate'],
  Comedy: ['comedy', 'funny', 'humor', 'joke'],
  Action: ['action', 'combat', 'fight', 'battle'],
  Narrative: ['narrative', 'plot', 'choices', 'dialogue'],
};
export function normalizeKeyword(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}
export function suggestKeywords(title, description, selected = []) {
  const titleText = String(title || '').toLowerCase();
  const detailText = String(description || '').toLowerCase();
  const selectedSet = new Set(selected.map(normalizeKeyword));
  return gameKeywords.map((name) => {
    const phrases = synonyms[name] || [name.toLowerCase()];
    const score = phrases.reduce((total, phrase) => total
      + (titleText.includes(phrase) ? 4 : 0)
      + (detailText.includes(phrase) ? 1 : 0), 0);
    return { name, score };
  }).filter(({ name, score }) => score > 0 && !selectedSet.has(normalizeKeyword(name)))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 6).map(({ name }) => name);
}
