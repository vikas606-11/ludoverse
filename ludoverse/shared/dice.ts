/** Cryptographically secure, unbiased integer in [0, maxExclusive) using rejection sampling. */
export function secureInt(maxExclusive: number): number {
  const c = globalThis.crypto;
  if (!c?.getRandomValues) throw new Error('Secure random generator unavailable (use Node 20+ or a modern browser)');
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  do { c.getRandomValues(buf); } while (buf[0] >= limit);
  return buf[0] % maxExclusive;
}
/** The only authoritative dice generator in the project. */
export const rollDie = (): number => 1 + secureInt(6);
export type Dice = () => number;
