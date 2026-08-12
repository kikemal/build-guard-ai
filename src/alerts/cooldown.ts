const cooldowns = new Map<string, number>();

/**
 * Returns whether a zone is still inside its alert cooldown window.
 * @param zoneId - Zone id
 * @returns true if alerts should be suppressed
 */
export function isOnCooldown(zoneId: string): boolean {
  const until = cooldowns.get(zoneId);
  if (until === undefined) return false;
  if (Date.now() >= until) {
    cooldowns.delete(zoneId);
    return false;
  }
  return true;
}

/**
 * Starts an alert cooldown for a zone.
 * @param zoneId - Zone id
 */
export function startCooldown(zoneId: string): void {
  const minutes = Number(process.env.ALERT_COOLDOWN_MINUTES ?? 30);
  cooldowns.set(zoneId, Date.now() + minutes * 60_000);
}

/**
 * Clears all cooldowns (test helper).
 */
export function clearCooldowns(): void {
  cooldowns.clear();
}
