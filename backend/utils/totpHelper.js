import crypto from "crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const generateBase32Secret = (byteLength = 20) => {
  const buffer = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = "";

  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
};

const decodeBase32 = (secret) => {
  const cleaned = String(secret || "")
    .toUpperCase()
    .replace(/=+$/, "")
    .replace(/[^A-Z2-7]/g, "");

  let bits = 0;
  let value = 0;
  const bytes = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
};

export const generateTotpAt = (secret, timeMs = Date.now(), stepSeconds = 30) => {
  const key = decodeBase32(secret);
  const counter = Math.floor(timeMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(code % 1000000).padStart(6, "0");
};

export const verifyTotpToken = (secret, token, window = 1) => {
  const normalized = String(token || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized) || !secret) return false;

  const now = Date.now();
  const tokenBuf = Buffer.from(normalized, "utf8");

  for (let offset = -window; offset <= window; offset += 1) {
    const candidate = generateTotpAt(secret, now + offset * 30 * 1000);
    const candidateBuf = Buffer.from(candidate, "utf8");
    if (
      candidateBuf.length === tokenBuf.length &&
      crypto.timingSafeEqual(candidateBuf, tokenBuf)
    ) {
      return true;
    }
  }
  return false;
};

export const buildOtpAuthUrl = ({
  secret,
  accountName,
  issuer = "Decathlon Admin",
}) => {
  const encodedIssuer = encodeURIComponent(issuer);
  const encodedAccount = encodeURIComponent(accountName || "staff@decathlon.com");
  return `otpauth://totp/${encodedIssuer}:${encodedAccount}?secret=${secret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=30`;
};

export const hashBackupCode = (code) =>
  crypto
    .createHash("sha256")
    .update(String(code || "").trim().toUpperCase())
    .digest("hex");

export const generateBackupCodes = (count = 8) => {
  const plain = [];
  const hashed = [];
  for (let i = 0; i < count; i += 1) {
    const part1 = crypto.randomBytes(2).toString("hex").toUpperCase();
    const part2 = crypto.randomBytes(2).toString("hex").toUpperCase();
    const code = `${part1}-${part2}`;
    plain.push(code);
    hashed.push(hashBackupCode(code));
  }
  return { plain, hashed };
};
