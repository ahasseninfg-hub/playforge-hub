export interface EngagementSignals {
  distinctPlayers: number;
  realLikes: number;
  distinctRemixers: number;
}

export function getEngagementMilestoneTiers(signals: EngagementSignals): Array<1 | 2> {
  const tiers: Array<1 | 2> = [];
  if (signals.distinctPlayers >= 3 || signals.realLikes >= 5 || signals.distinctRemixers >= 1) {
    tiers.push(1);
  }
  if (signals.distinctPlayers >= 10 || signals.realLikes >= 15) {
    tiers.push(2);
  }
  return tiers;
}

export function canAwardMonthlyBonus(
  monthlyBonusUsed: number,
  creditsToAward = 1,
  monthlyBonusCap = 5
): boolean {
  return Number.isSafeInteger(monthlyBonusUsed) &&
    Number.isSafeInteger(creditsToAward) &&
    monthlyBonusUsed >= 0 &&
    creditsToAward > 0 &&
    monthlyBonusUsed + creditsToAward <= monthlyBonusCap;
}

export function calculateStudioCreditQuota(
  baseLimit: number,
  usedGenerations: number,
  bonusCreditsEarned: number
): { totalLimit: number; remainingCredits: number } {
  const valid = [baseLimit, usedGenerations, bonusCreditsEarned].every(Number.isSafeInteger);
  if (!valid || baseLimit < 0 || usedGenerations < 0 || bonusCreditsEarned < 0) {
    return { totalLimit: Math.max(0, baseLimit || 0), remainingCredits: 0 };
  }
  const totalLimit = baseLimit + bonusCreditsEarned;
  return { totalLimit, remainingCredits: Math.max(totalLimit - usedGenerations, 0) };
}

export function getNextPolishPass(usedPasses: readonly number[]): 1 | 2 | null {
  if (!usedPasses.includes(1)) return 1;
  if (!usedPasses.includes(2)) return 2;
  return null;
}