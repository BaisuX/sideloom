import { randomInt } from "node:crypto";

let currentToken = "";

export function generatePairingToken(): string {
  currentToken = String(randomInt(100000, 999999));
  return currentToken;
}

export function regeneratePairingToken(): string {
  return generatePairingToken();
}

export function getCurrentToken(): string {
  return currentToken;
}

export function validatePairingToken(input: string, expected: string): boolean {
  return input === expected;
}