const encoder = new TextEncoder();
export const PBKDF2_ITERATIONS = 100_000;

export type StaffAccessSettings = {
  enabled: boolean;
  requirePassword?: boolean;
  passwordHash?: string;
  salt?: string;
  sessionVersion: number;
  updatedAt?: string;
};

export async function derivePasswordHash(
  password: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS,
) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const saltBuffer = Uint8Array.from(salt).buffer;
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBuffer,
      iterations,
    },
    material,
    256,
  );
  return Buffer.from(bits).toString("base64");
}

export function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++) {
    difference |= a[index] ^ b[index];
  }
  return difference === 0;
}

export async function buildStaffAccessRecord(
  password: string,
  current?: StaffAccessSettings,
  enabled = true,
): Promise<StaffAccessSettings> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return {
    enabled,
    passwordHash: await derivePasswordHash(password, salt),
    salt: Buffer.from(salt).toString("base64"),
    sessionVersion: (current?.sessionVersion ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  };
}

export async function verifyStaffPassword(
  password: string,
  staff?: StaffAccessSettings,
) {
  if (!staff?.enabled || !staff.passwordHash || !staff.salt) return false;
  const actual = await derivePasswordHash(
    password,
    Buffer.from(staff.salt, "base64"),
  );
  return safeEqual(actual, staff.passwordHash);
}
