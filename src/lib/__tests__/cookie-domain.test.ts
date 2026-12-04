import { describe, it, expect } from 'vitest';
import { sharedCookieDomain, authCookieOptions } from '@/lib/supabase/cookie-domain';

describe('sharedCookieDomain', () => {
  it('scopes cookies to .techpivo.com on the main domain', () => {
    expect(sharedCookieDomain('techpivo.com')).toBe('.techpivo.com');
    expect(sharedCookieDomain('www.techpivo.com')).toBe('.techpivo.com');
    expect(sharedCookieDomain('shop.techpivo.com')).toBe('.techpivo.com');
    expect(sharedCookieDomain('shop.techpivo.com:3199')).toBe('.techpivo.com');
  });

  it('never scopes cookies on localhost / loopback (browsers reject it)', () => {
    expect(sharedCookieDomain('localhost')).toBeUndefined();
    expect(sharedCookieDomain('localhost:3000')).toBeUndefined();
    expect(sharedCookieDomain('127.0.0.1:3199')).toBeUndefined();
    expect(sharedCookieDomain('')).toBeUndefined();
  });
});

describe('authCookieOptions', () => {
  it('merges the shared domain into Supabase cookie options', () => {
    const out = authCookieOptions({ path: '/', sameSite: 'lax' }, 'shop.techpivo.com');
    expect(out).toEqual({ path: '/', sameSite: 'lax', domain: '.techpivo.com' });
  });

  it('leaves options untouched on localhost', () => {
    const out = authCookieOptions({ path: '/' }, 'localhost:3000');
    expect(out).toEqual({ path: '/' });
    expect('domain' in out).toBe(false);
  });

  it('keeps existing keys intact', () => {
    const out = authCookieOptions({ path: '/', httpOnly: true }, 'techpivo.com');
    expect(out.httpOnly).toBe(true);
    expect(out.domain).toBe('.techpivo.com');
  });
});
