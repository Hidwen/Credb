import bcrypt from "bcryptjs";

const SALT = 10;

export async function hashCpin(pin: string) {
  return bcrypt.hash(pin, SALT);
}

export async function verifyCpin(pin: string, hash: string | null) {
  if (!hash) return false;
  return bcrypt.compare(pin, hash);
}

export function generateRandomCpin() {
  return String(Math.floor(1000 + Math.random() * 9000));
}
