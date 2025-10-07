export const SAFE_SQUARES = [1, 9, 14, 22, 27, 35, 40, 48];

export const START_SQUARES = {
  red: 0,
  green: 13,
  blue: 26,
  yellow: 39
};

export function isSafeSquare(pos) {
  return SAFE_SQUARES.includes(pos);
}

export function getDistance(start, end) {
  return end - start >= 0 ? end - start : (57 - start + end);
}
