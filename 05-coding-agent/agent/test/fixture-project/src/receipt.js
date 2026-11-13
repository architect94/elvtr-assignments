// A stand-in for the game: one small module with a missing feature.
export function total(lines) {
  return lines.reduce((sum, l) => sum + l.cents, 0);
}
