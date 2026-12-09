
import "server-only";
import { createHash, randomBytes } from "node:crypto";

/**
 * Generate a cryptographically secure, URL-safe token.
 * The raw token is sent to the user; only its hash is stored in PostgreSQL.
 */
export function generateSecureToken() {
    return randomBytes(32).toString("base64url");
}

/**
 * SHA-256 hash for storing verification and password-reset tokens.
 */
export function hashToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
}

/**
 * Verification links are valid for 24 hours.
 */
export function verificationExpiry() {
    return new Date(Date.now() + 24 * 60 * 60 * 1000);
}

/**
 * Password-reset links are valid for 30 minutes.
 */
export function passwordResetExpiry() {
    return new Date(Date.now() + 30 * 60 * 1000);
}
