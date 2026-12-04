import { describe, it, expect } from 'vitest';
import { isMarketplaceHostname, postLoginPath } from '@/lib/auth-redirect';

describe('isMarketplaceHostname', () => {
  it('matches the shop subdomain', () => {
    expect(isMarketplaceHostname('shop.techpivo.com')).toBe(true);
  });

  it('matches the shop subdomain with a dev port', () => {
    expect(isMarketplaceHostname('shop.techpivo.com:3199')).toBe(true);
  });

  it('matches children of the shop subdomain', () => {
    expect(isMarketplaceHostname('www.shop.techpivo.com')).toBe(true);
  });

  it('rejects the main domain', () => {
    expect(isMarketplaceHostname('techpivo.com')).toBe(false);
    expect(isMarketplaceHostname('www.techpivo.com')).toBe(false);
  });

  it('rejects lookalike hostnames', () => {
    expect(isMarketplaceHostname('evilshop.techpivo.com')).toBe(false);
    expect(isMarketplaceHostname('shop.techpivo.com.evil.example')).toBe(false);
    expect(isMarketplaceHostname('')).toBe(false);
  });
});

describe('postLoginPath', () => {
  it('sends shop.techpivo.com logins to the Market dashboard', () => {
    expect(postLoginPath('shop.techpivo.com')).toBe('/marketplace/account');
    expect(postLoginPath('shop.techpivo.com:3199')).toBe('/marketplace/account');
  });

  it('sends main-site logins to the account area', () => {
    expect(postLoginPath('techpivo.com')).toBe('/account/activity');
    expect(postLoginPath('www.techpivo.com')).toBe('/account/activity');
    expect(postLoginPath('localhost:3000')).toBe('/account/activity');
    expect(postLoginPath('127.0.0.1:3000')).toBe('/account/activity');
    expect(postLoginPath('')).toBe('/account/activity');
  });
});
