import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { env } from "../config/env.js";

export const FAMILIA_SESSION_COOKIE_NAME = "pulso_familia_session";
export const FAMILIA_SESSION_TTL_SECONDS = 12 * 60 * 60;

const PIN_PATTERN = /^\d{4,8}$/;
const SCRYPT_KEY_LENGTH = 64;

export interface FamiliaTokenPayload {
  ficha_codigo: string;
  id_hogar: string;
  iat: number;
  exp: number;
}

export interface SignFamiliaTokenInput {
  ficha_codigo: string;
  id_hogar: string;
  exp?: number;
}

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === "string" && PIN_PATTERN.test(pin);
}

export function hashPin(pin: string): string {
  if (!isValidPin(pin)) {
    throw new Error("El PIN debe contener entre 4 y 8 digitos numericos.");
  }
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(pin, salt, SCRYPT_KEY_LENGTH).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  if (!isValidPin(pin) || typeof stored !== "string") {
    return false;
  }

  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) {
    return false;
  }

  try {
    const expected = Buffer.from(expectedHex, "hex");
    if (expected.length === 0) return false;
    const derived = scryptSync(pin, salt, expected.length);
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signFamiliaToken(
  input: SignFamiliaTokenInput,
  secret: string = env.betterAuthSecret,
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: FamiliaTokenPayload = {
    ficha_codigo: input.ficha_codigo,
    id_hogar: input.id_hogar,
    iat: nowSec,
    exp: input.exp ?? nowSec + FAMILIA_SESSION_TTL_SECONDS,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");

  return `${encodedPayload}.${signature}`;
}

export function verifyFamiliaToken(
  token: string,
  secret: string = env.betterAuthSecret,
): FamiliaTokenPayload | null {
  if (typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig || providedSig.includes(".")) {
    return null;
  }

  const expectedSig = createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as Partial<FamiliaTokenPayload>;

    if (
      typeof decoded.ficha_codigo !== "string" ||
      !decoded.ficha_codigo.trim() ||
      typeof decoded.id_hogar !== "string" ||
      !decoded.id_hogar.trim() ||
      typeof decoded.exp !== "number" ||
      !Number.isFinite(decoded.exp)
    ) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (decoded.exp <= nowSec) {
      return null;
    }

    return {
      ficha_codigo: decoded.ficha_codigo,
      id_hogar: decoded.id_hogar,
      iat: typeof decoded.iat === "number" ? decoded.iat : nowSec,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export function getFamiliaSessionCookie(c: Context): FamiliaTokenPayload | null {
  const token = getCookie(c, FAMILIA_SESSION_COOKIE_NAME);
  if (!token) return null;
  return verifyFamiliaToken(token);
}

export function setFamiliaSessionCookie(
  c: Context,
  fichaCodigo: string,
  idHogar: string,
): string {
  const token = signFamiliaToken({
    ficha_codigo: fichaCodigo,
    id_hogar: idHogar,
  });

  setCookie(c, FAMILIA_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    secure: env.nodeEnv === "production",
    maxAge: FAMILIA_SESSION_TTL_SECONDS,
  });

  return token;
}

export function clearFamiliaSessionCookie(c: Context): void {
  deleteCookie(c, FAMILIA_SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    secure: env.nodeEnv === "production",
  });
}
