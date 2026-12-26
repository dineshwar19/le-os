import { describe, it, expect } from "vitest";
import { encryptSecret, decryptSecret } from "@/server/core/crypto";

const TEST_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("AES-256-GCM Token Vault", () => {
  it("encrypts and decrypts secrets round-trip with unique IVs", () => {
    const token = "ghp_secretTokenValue123456789";
    const cipher1 = encryptSecret(token, TEST_KEY);
    const cipher2 = encryptSecret(token, TEST_KEY);

    expect(cipher1).not.toBe(token);
    expect(cipher1).not.toBe(cipher2);
    expect(decryptSecret(cipher1, TEST_KEY)).toBe(token);
    expect(decryptSecret(cipher2, TEST_KEY)).toBe(token);
  });

  it("rejects tampered ciphertext", () => {
    const cipher = encryptSecret("sensitive", TEST_KEY);
    const tampered = cipher.slice(0, -2) + "AA";
    expect(() => decryptSecret(tampered, TEST_KEY)).toThrow();
  });
});
