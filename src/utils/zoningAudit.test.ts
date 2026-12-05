import { describe, expect, it } from 'vitest';
import { evaluateZoningAudit } from './zoningAudit';
import { ProjectParams } from '../types';

function createBaseParams(overrides: Partial<ProjectParams> = {}): Partial<ProjectParams> {
  return {
    projectAddress: 'Kadıköy / Moda Mahallesi',
    projectModel: 'urbanTransformation',
    projectType: 'kentsel',
    landArea: 650,
    baseBuildArea: 220,
    floorCount: 5,
    flatsPerFloor: 2,
    roomType: '2+1',
    elevatorCount: 1,
    basementCount: 1,
    roofType: 'gable',
    roofAtticType: 'duplex_unified',
    existingBuildings: [],
    ...overrides,
  };
}

describe('evaluateZoningAudit', () => {
  it('flags missing second elevator on 10+ floor buildings and drops compliance score', () => {
    const report = evaluateZoningAudit(
      createBaseParams({ floorCount: 10, elevatorCount: 1 }) as ProjectParams
    );
    const elevatorSection = report.sections.find((s) => s.id === 'elevator-accessibility');
    expect(elevatorSection?.status).toBe('WARN');
    expect(elevatorSection?.badgeLabel).toBe('EKSİK ASANSÖR');
    expect(report.score).toBeLessThanOrEqual(80);
  });

  it('flags missing basement/shelter when total flats >= 12 and basementCount is 0', () => {
    const report = evaluateZoningAudit(
      createBaseParams({ floorCount: 6, flatsPerFloor: 2, basementCount: 0 }) as ProjectParams
    );
    const shelterSection = report.sections.find((s) => s.id === 'basement-shelter');
    expect(shelterSection?.status).toBe('WARN');
    expect(shelterSection?.badgeLabel).toBe('SIĞINAK KONTROLÜ');
    expect(report.score).toBeLessThanOrEqual(85);
  });

  it('flags 2025/2026 Istanbul court cancellation risk for mansard or independent attic units', () => {
    const mansardReport = evaluateZoningAudit(
      createBaseParams({ roofType: 'mansard' }) as ProjectParams
    );
    const mansardSection = mansardReport.sections.find((s) => s.id === 'roof-attic-court');
    expect(mansardSection?.status).toBe('WARN');
    expect(mansardSection?.badgeLabel).toBe('RUHSAT RİSKİ');
    expect(mansardReport.istanbulContext.hasIndependentAttic).toBe(true);

    const independentDuplexReport = evaluateZoningAudit(
      createBaseParams({ roofType: 'duplex', roofAtticType: 'independent' }) as ProjectParams
    );
    const duplexSection = independentDuplexReport.sections.find((s) => s.id === 'roof-attic-court');
    expect(duplexSection?.status).toBe('WARN');
    expect(independentDuplexReport.istanbulContext.hasIndependentAttic).toBe(true);
  });

  it('activates Fatih I-43 plan note context and checks +2 floor margin against existing buildings', () => {
    const fatihOk = evaluateZoningAudit(
      createBaseParams({
        projectAddress: 'Fatih / Fındıkzade Mahallesi 142 Ada 5 Parsel',
        floorCount: 5,
        existingBuildings: [
          {
            id: 'b1',
            name: 'A Blok',
            baseArea: 180,
            floorCount: 4,
            flatCount: 8,
            hasShop: false,
            shopCount: 0,
            avgShopArea: 0,
          },
        ],
      }) as ProjectParams
    );
    const i43Ok = fatihOk.sections.find((s) => s.id === 'istanbul-i43');
    expect(fatihOk.istanbulContext.isFatihDistrict).toBe(true);
    expect(fatihOk.istanbulContext.isEminonuExcludedZone).toBe(false);
    expect(i43Ok?.status).toBe('PASS');
    expect(i43Ok?.badgeLabel).toBe('FATİH I-43 AKTİF');

    const fatihExceeds = evaluateZoningAudit(
      createBaseParams({
        projectAddress: 'Fatih / Çapa Mahallesi',
        floorCount: 8,
        existingBuildings: [
          {
            id: 'b1',
            name: 'A Blok',
            baseArea: 180,
            floorCount: 4,
            flatCount: 8,
            hasShop: false,
            shopCount: 0,
            avgShopArea: 0,
          },
        ],
      }) as ProjectParams
    );
    const i43Exceeds = fatihExceeds.sections.find((s) => s.id === 'istanbul-i43');
    expect(i43Exceeds?.status).toBe('WARN');
    expect(i43Exceeds?.badgeLabel).toBe('İRTİFA KONTROLÜ');
  });

  it('warns when address falls in excluded Eminönü / World Heritage / 1st-2nd degree zone', () => {
    const eminonuReport = evaluateZoningAudit(
      createBaseParams({ projectAddress: 'Fatih / Sultanahmet Cankurtaran' }) as ProjectParams
    );
    const i43Section = eminonuReport.sections.find((s) => s.id === 'istanbul-i43');
    expect(eminonuReport.istanbulContext.isEminonuExcludedZone).toBe(true);
    expect(i43Section?.status).toBe('WARN');
    expect(i43Section?.badgeLabel).toBe('KAPSAM DIŞI RİSKİ');
  });

  it('detects Bosphorus 2960 zone restrictions and <= 500 m² narrow parcel context', () => {
    const bosphorusReport = evaluateZoningAudit(
      createBaseParams({ projectAddress: 'Beşiktaş / Arnavutköy Sahil', landArea: 420 }) as ProjectParams
    );
    const planSection = bosphorusReport.sections.find((s) => s.id === 'istanbul-plan-notes');
    expect(bosphorusReport.istanbulContext.isBosphorusZone).toBe(true);
    expect(bosphorusReport.istanbulContext.isNarrowParcel).toBe(true);
    expect(planSection?.status).toBe('WARN');
  });
});
