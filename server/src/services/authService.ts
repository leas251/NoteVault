import crypto from 'crypto';
import { readUsers } from './fileService';

let setupToken: string | null = null;

export function initSetupToken(): string | null {
  const users = readUsers();
  if (users.length === 0) {
    setupToken = crypto.randomBytes(16).toString('hex');
    return setupToken;
  }
  return null;
}

export function getSetupToken(): string | null {
  return setupToken;
}

export function clearSetupToken(): void {
  setupToken = null;
}
