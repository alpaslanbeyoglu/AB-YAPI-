import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_PROFILE } from '../context/CompanyProfileContext';
import {
  buildCompanyProfileCloudPayload,
  buildCompanyProfileCoreCloudPayload,
  COMPANY_PROFILE_EXTENDED_KEYS,
  COMPANY_PROFILE_MAP_KEYS,
  COMPANY_PROFILE_STRING_LIMITS,
  extractCompanyProfileExtensions,
  getSafeProfileKey,
  mergeCompanyProfileWithExtensions,
  validateCompanyProfileForCloud,
} from './syncKeys';

describe('CompanyProfile Cloud Payload & Rules Synchronicity', () => {
  it('targets the named Firestore database from firebase-applet-config.json in firebase.json', () => {
    const firebaseJson = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf8')
    );
    const appletConfig = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8')
    );
    const fsEntries = Array.isArray(firebaseJson?.firestore)
      ? firebaseJson.firestore
      : firebaseJson?.firestore
      ? [firebaseJson.firestore]
      : [];
    const matching = fsEntries.find(
      (entry: { database?: string; rules?: string }) =>
        entry?.database === appletConfig.firestoreDatabaseId
    );
    expect(matching).toBeDefined();
    expect(matching?.rules).toBe('firestore.rules');
  });

  it('resolves canonical AB YAPI profile key matching Firestore ID rules', () => {
    const key = getSafeProfileKey('AB YAPI');
    expect(key).toBe('ab_yapi_416b8d9f');
    expect(key).toMatch(/^[a-zA-Z0-9_-]{1,128}$/);
  });

  it('keeps default profile and commodity price catalogs strictly within firestore.rules schema', () => {
    const profileWithPrices = {
      ...DEFAULT_COMPANY_PROFILE,
      basePrices: {
        priceGas: {
          amount: 82000,
          currency: 'TRY' as const,
          month: '2026-12',
          source: 'Emtia Kartı Güncel Fiyatı',
        },
      },
      constructionMaterialPrices: {
        concrete: { c30_37: 4200 },
        reinforcement: { s420_nervurlu: 38500 },
        month: '2026-12',
        source: 'Emtia Kartı Güncel Fiyatı',
        updatedAt: '2026-12',
      },
      updatedAt: '2026-12-05T10:00:00.000Z',
    };

    const validation = validateCompanyProfileForCloud(profileWithPrices);
    expect(validation.valid).toBe(true);

    const payload = buildCompanyProfileCloudPayload(profileWithPrices);
    expect(payload.companyName).toBe('AB YAPI');
    expect(payload.legalName).toBe(DEFAULT_COMPANY_PROFILE.legalName);
    expect(payload.basePrices).toEqual(profileWithPrices.basePrices);
    expect(payload.constructionMaterialPrices).toEqual(
      profileWithPrices.constructionMaterialPrices
    );

    const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const match = rulesText.match(
      /function isValidCompanyProfile\(data\)[\s\S]*?hasOnly\(\[([\s\S]*?)\]\)/
    );
    expect(match).not.toBeNull();
    const allowedKeys = new Set(
      Array.from(match![1].matchAll(/'([^']+)'/g)).map((m) => m[1])
    );

    for (const key of Object.keys(payload)) {
      expect(allowedKeys.has(key)).toBe(true);
    }
    expect(allowedKeys.size).toBe(
      Object.keys(COMPANY_PROFILE_STRING_LIMITS).length + COMPANY_PROFILE_MAP_KEYS.length
    );
  });

  it('strips legacy/shadow fields, coerces numbers, bounds string lengths, and cleans undefined nested values', () => {
    const dirtyProfile = {
      ...DEFAULT_COMPANY_PROFILE,
      id: 'legacy_id_123',
      createdAt: '2024-01-01',
      logoUrl: 'https://example.com/old.png',
      isAdmin: true,
      taxNumber: 10523491 as unknown as string,
      website: `https://example.com/${'a'.repeat(150)}`,
      tagline: 'T'.repeat(350),
      address: 'A'.repeat(600),
      basePrices: {
        priceGas: {
          amount: 79000,
          currency: 'TRY' as const,
          month: '2026-12',
          source: 'Manuel',
          extraUndefined: undefined,
        },
      },
      printOptions: ['not-a-map'] as unknown as Record<string, boolean>,
    };

    const payload = buildCompanyProfileCloudPayload(dirtyProfile);

    expect(payload).not.toHaveProperty('id');
    expect(payload).not.toHaveProperty('createdAt');
    expect(payload).not.toHaveProperty('logoUrl');
    expect(payload).not.toHaveProperty('isAdmin');
    expect(payload.taxNumber).toBe('10523491');
    expect((payload.website as string).length).toBe(100);
    expect((payload.tagline as string).length).toBe(300);
    expect((payload.address as string).length).toBe(500);
    expect(payload).not.toHaveProperty('printOptions');
    expect((payload.basePrices as Record<string, Record<string, unknown>>).priceGas).not.toHaveProperty(
      'extraUndefined'
    );
  });

  it('builds core payload and restores extended price catalogs via round-trip extension merge', () => {
    const richProfile = {
      ...DEFAULT_COMPANY_PROFILE,
      authorizedChamber: 'İMO 12345',
      basePrices: {
        priceConcrete: {
          amount: 4250,
          currency: 'TRY' as const,
          month: '2026-12',
          source: 'Emtia',
        },
      },
      laborReference: {
        minimumMonthlyWage: 28075.5,
        minimumWageType: 'net' as const,
        artisanDailyPercent: 8,
        updatedAt: '2026-12',
      },
      updatedAt: '2026-12-05T10:15:00.000Z',
    };

    const coreWithTs = buildCompanyProfileCoreCloudPayload(richProfile, { includeUpdatedAt: true });
    const coreLegacy = buildCompanyProfileCoreCloudPayload(richProfile, { includeUpdatedAt: false });

    expect(coreWithTs.companyName).toBe('AB YAPI');
    expect(coreWithTs.updatedAt).toBe('2026-12-05T10:15:00.000Z');
    expect(coreLegacy).not.toHaveProperty('updatedAt');
    for (const extKey of COMPANY_PROFILE_EXTENDED_KEYS) {
      expect(coreWithTs).not.toHaveProperty(extKey);
      expect(coreLegacy).not.toHaveProperty(extKey);
    }

    const extensions = extractCompanyProfileExtensions(richProfile);
    const restored = mergeCompanyProfileWithExtensions(
      coreLegacy as unknown as typeof DEFAULT_COMPANY_PROFILE,
      extensions
    );

    expect(restored.authorizedChamber).toBe('İMO 12345');
    expect(restored.basePrices).toEqual(richProfile.basePrices);
    expect(restored.laborReference).toEqual(richProfile.laborReference);
    expect(restored.updatedAt).toBe('2026-12-05T10:15:00.000Z');
  });

  it('rejects empty titles or oversized base64 media cleanly before cloud write', () => {
    expect(
      validateCompanyProfileForCloud({
        ...DEFAULT_COMPANY_PROFILE,
        companyName: '   ',
      }).valid
    ).toBe(false);

    expect(
      validateCompanyProfileForCloud({
        ...DEFAULT_COMPANY_PROFILE,
        logoBase64: 'x'.repeat(800001),
      }).valid
    ).toBe(false);
  });
});
