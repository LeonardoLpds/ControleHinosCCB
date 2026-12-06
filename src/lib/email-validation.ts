const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trims and lowercases an email so it can be compared or stored. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Checks only the syntactic shape `usuario@dominio.com`, not deliverability. */
export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(normalizeEmail(value));
}
