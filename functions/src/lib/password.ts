import { randomInt } from 'node:crypto';

const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%&*?';
const ALL = `${LOWER}${UPPER}${DIGITS}${SYMBOLS}`;

function pick(chars: string): string {
  return chars[randomInt(chars.length)] ?? chars[0] ?? 'x';
}

/**
 * Generates a temporary password that satisfies the shared password policy.
 * It is returned once to the admin and never stored in Firestore or logs.
 */
export function generateTemporaryPassword(length = 16): string {
  const safeLength = Math.max(length, 4);
  const result: string[] = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(SYMBOLS)];

  while (result.length < safeLength) {
    result.push(pick(ALL));
  }

  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    const current = result[index];
    const swap = result[swapIndex];
    if (current !== undefined && swap !== undefined) {
      result[index] = swap;
      result[swapIndex] = current;
    }
  }

  return result.join('');
}
