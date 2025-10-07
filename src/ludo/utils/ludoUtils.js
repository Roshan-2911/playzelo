export const SAFE_SQUARES = [1, 9, 14, 22, 27, 35, 40, 48];

export const START_SQUARES = {
  red: 0,
  green: 13,
  blue: 26,
  yellow: 39,
};

export const WIN_POSITION = 57;

export const assignColor = (players) => {
  const allColors = ['red', 'green', 'blue', 'yellow'];
  const used = players.map(p => p.color);
  const available = allColors.filter(c => !used.includes(c));
  return available[Math.floor(Math.random() * available.length)];
};
