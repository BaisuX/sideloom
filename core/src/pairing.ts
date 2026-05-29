import { randomInt } from "node:crypto";

export function generatePairingToken(): string {
  return String(randomInt(100000, 999999));
}

export function validatePairingToken(input: string, expected: string): boolean {
  return input === expected;
}
