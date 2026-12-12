export const CERT_DEFAULTS_KEY = 'novapdfpro_certificate_defaults_v1';
export const DEFAULT_SIGNER_NAME = 'Authorized Signer';

/**
 * Returns the current user's Signer Full Name configured in Signatures.
 * Falls back to 'Authorized Signer' if none has been saved yet.
 */
export function getCurrentSignerName(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(CERT_DEFAULTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const name = typeof parsed?.signerName === 'string' ? parsed.signerName.trim() : '';
        if (name) return name;
      }
    }
  } catch {
    // Ignore storage read failures
  }
  return DEFAULT_SIGNER_NAME;
}
