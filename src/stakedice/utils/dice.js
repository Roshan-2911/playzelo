// 🎲 Roll two dice (returns [die1, die2])
function rollDice() {
  return [Math.ceil(Math.random() * 6), Math.ceil(Math.random() * 6)];
}

// 🎯 Outcome definitions for sums 2 → 12
// Index 0 → sum=2, index 10 → sum=12
const outcomeArray = [
  { type: "multiplier", value: 0.34 }, // 2
  { type: "multiplier", value: 0.55 }, // 3
  { type: "multiplier", value: 1.66 }, // 4
  { type: "snake" },                   // 5
  { type: "multiplier", value: 2.40 }, // 6
  { type: "snake" },                   // 7
  { type: "multiplier", value: 4.00 }, // 8
  { type: "fire" },                    // 9
  { type: "multiplier", value: 1.44 }, // 10
  { type: "snake" },                   // 11
  { type: "multiplier", value: 1.50 }, // 12
];

// 🧮 Determine outcome
function determineOutcome([die1, die2], betAmount) {
  const sum = die1 + die2;

  // Guard clause (shouldn’t trigger but safe)
  if (sum < 2 || sum > 12) {
    return { type: "error", message: "Invalid dice sum", winnings: 0 };
  }

  const outcome = outcomeArray[sum - 2];

  // Snake or Fire case
  if (outcome.type !== "multiplier") {
    return {
      type: outcome.type,
      multiplier: 0,
      winnings: 0,
      message: `Oops! You hit a ${outcome.type}.`,
    };
  }

  // Multiplier case
  const winnings = Number((betAmount * outcome.value).toFixed(2));
  return {
    type: "multiplier",
    multiplier: outcome.value,
    winnings,
    message: `Congrats! You won with a ${outcome.value}x multiplier!`,
  };
}

// ✅ Modern export
export { rollDice, determineOutcome };
