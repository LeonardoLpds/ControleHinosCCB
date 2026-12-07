import { describe, expect, it } from 'vitest';
import { isValidEmail, normalizeEmail } from '../email-validation';

describe('email syntactic validation', () => {
  it('accepts a user@domain.tld address', () => {
    expect(isValidEmail('usuario@dominio.com')).toBe(true);
  });

  it('accepts surrounding spaces and subdomains', () => {
    expect(isValidEmail('  usuario@dominio.com.br ')).toBe(true);
    expect(isValidEmail('user.name+tag@sub.domain.example')).toBe(true);
  });

  it('rejects missing local part, missing domain or missing dot', () => {
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail('   ')).toBe(false);
    expect(isValidEmail('usuario')).toBe(false);
    expect(isValidEmail('@dominio.com')).toBe(false);
    expect(isValidEmail('usuario@')).toBe(false);
    expect(isValidEmail('usuario@dominio')).toBe(false);
  });

  it('rejects spaces and repeated at signs', () => {
    expect(isValidEmail('usuario @dominio.com')).toBe(false);
    expect(isValidEmail('usuario@ dominio.com')).toBe(false);
    expect(isValidEmail('usuario@@dominio.com')).toBe(false);
  });
});

describe('email normalization', () => {
  it('trims and lowercases the address', () => {
    expect(normalizeEmail('  Usuario@Dominio.COM ')).toBe('usuario@dominio.com');
  });

  it('keeps an empty value empty', () => {
    expect(normalizeEmail('   ')).toBe('');
  });
});
