import { describe, expect, it } from 'vitest';
import {
  buildTransformationStatusUpdate,
  isPlaceholderProjectName,
  isProjectAddressSaved,
  parseClampedInteger,
  parseOptionalPositiveNumber,
  resolveArchitecturalStagePreview,
  resolveSelectedProjectType,
  resolveStage1ContractPreview,
  resolveStage2ZoningPreview,
  sanitizeContractorIdsAgainstFlats,
} from './workbenchHelpers';
import { FlatItem, ProjectParams, SavedProjectData } from '../types';
import { DEFAULT_PARAMS } from './calculatorEngine';

describe('workbenchHelpers', () => {
  it('resolves legacy projectModel cleanly when projectType is missing or mismatched', () => {
    expect(
      resolveSelectedProjectType({ projectModel: 'contractorShare', projectType: 'kentsel' })
    ).toBe('kat_karsiligi');
    expect(
      resolveSelectedProjectType({ projectModel: 'contractorService' })
    ).toBe('muteahhitlik');
    expect(
      resolveSelectedProjectType({ projectModel: 'cash' })
    ).toBe('nakit');
    expect(
      resolveSelectedProjectType({
        projectModel: 'urbanTransformation',
        projectType: 'kentsel',
        hasZoningIncrease: true,
      })
    ).toBe('kentsel_imar');
    expect(
      resolveSelectedProjectType({
        projectModel: 'urbanTransformation',
        projectType: 'kentsel',
        hasZoningIncrease: false,
      })
    ).toBe('kentsel');
  });

  it('matches saved project addresses using normalized archive key rules', () => {
    const saved = [
      { projectAddress: '  Kadıköy / Moda  Cad. No: 12 ' } as SavedProjectData,
    ];
    expect(isProjectAddressSaved(saved, 'kadıköy / moda cad. no: 12')).toBe(true);
    expect(isProjectAddressSaved(saved, 'Yeni Kentsel Dönüşüm Projesi')).toBe(false);
    expect(isProjectAddressSaved(saved, 'Beşiktaş / Etiler')).toBe(false);
  });

  it('sanitizes contractor flat IDs against actual flat IDs including non-sequential IDs', () => {
    const flats = [{ id: 10 }, { id: 25 }, { id: 40 }];
    expect(sanitizeContractorIdsAgainstFlats([10, 10, 99, 40, 1], flats)).toEqual([10, 40]);
    expect(sanitizeContractorIdsAgainstFlats(undefined, flats)).toEqual([]);
  });

  it('parses optional positive numbers safely and clears to undefined', () => {
    expect(parseOptionalPositiveNumber('')).toBeUndefined();
    expect(parseOptionalPositiveNumber('   ')).toBeUndefined();
    expect(parseOptionalPositiveNumber('0')).toBeUndefined();
    expect(parseOptionalPositiveNumber('-12')).toBeUndefined();
    expect(parseOptionalPositiveNumber('145.5')).toBe(145.5);
  });

  it('clamps integer inputs within bounds and returns null on empty string', () => {
    expect(parseClampedInteger('', 1, 40)).toBeNull();
    expect(parseClampedInteger('-5', 1, 40)).toBe(1);
    expect(parseClampedInteger('99', 1, 40)).toBe(40);
    expect(parseClampedInteger('12', 1, 40)).toBe(12);
  });

  it('detects placeholder or blank project names and resolves Stage 1 recipient contract previews accurately', () => {
    expect(isPlaceholderProjectName('')).toBe(true);
    expect(isPlaceholderProjectName('Müşteri / Proje Adı Belirtilmedi')).toBe(true);
    expect(isPlaceholderProjectName('Yıldız Apartmanı')).toBe(false);

    const sharePreview = resolveStage1ContractPreview({
      projectName: 'Yıldız Apartmanı',
      projectAddress: 'İstanbul, Fatih',
      projectModel: 'contractorShare',
      projectType: 'kat_karsiligi',
      hasZoningIncrease: false,
      transformationStatus: 'currentSupport',
      contractorShareRate: 45,
    });
    expect(sharePreview.hasCustomProjectTitle).toBe(true);
    expect(sharePreview.contractTitle).toBe(
      'ARSA PAYI KARŞILIĞI İNŞAAT VE GAYRİMENKUL SATIŞ VAADİ SÖZLEŞMESİ'
    );
    expect(sharePreview.recipientSummary).toContain('%45');

    const selfFundedPreview = resolveStage1ContractPreview({
      projectName: 'Müşteri / Proje Adı Belirtilmedi',
      projectAddress: '',
      projectModel: 'cash',
      projectType: 'nakit',
      hasZoningIncrease: false,
      transformationStatus: 'none',
    });
    expect(selfFundedPreview.hasCustomProjectTitle).toBe(false);
    expect(selfFundedPreview.hasAddress).toBe(false);
    expect(selfFundedPreview.contractTitle).toBe('ÖZ KAYNAKLI BİNA YAPIM VE TAAHHÜT SÖZLEŞMESİ');
  });

  it('synchronizes transformation credit flag across flats when transformationStatus updates', () => {
    const flats = [
      { id: 1, useTransformationCredit: true },
      { id: 2, useTransformationCredit: true },
    ] as FlatItem[];

    const disabledPatch = buildTransformationStatusUpdate({ flats }, 'none');
    expect(disabledPatch.transformationStatus).toBe('none');
    expect(disabledPatch.flats?.every((f) => f.useTransformationCredit === false)).toBe(true);

    const enabledPatch = buildTransformationStatusUpdate(
      { flats: disabledPatch.flats || [] },
      'currentSupport'
    );
    expect(enabledPatch.transformationStatus).toBe('currentSupport');
    expect(enabledPatch.flats?.every((f) => f.useTransformationCredit === true)).toBe(true);
  });

  it('computes Stage 2 zoning ratios, footprint overflow, Istanbul/6306 notices, and clean recipient copy', () => {
    const baseParams = {
      projectName: 'Örnek Apartmanı',
      projectAddress: 'İstanbul, Kadıköy, Göztepe Mah.',
      landArea: 400,
      baseBuildArea: 160,
      floorCount: 5,
      existingBuildings: [
        {
          id: 'b1',
          name: 'Mevcut Blok',
          floorCount: 4,
          flatCount: 8,
          avgFlatArea: 85,
          hasShop: true,
          shopCount: 1,
          shopLocation: 'ground',
          avgShopArea: 50,
          baseArea: 130,
          totalExistingArea: 520,
          landShareNumerator: 1,
          landShareDenominator: 8,
          note: '',
        },
      ],
    } as ProjectParams;

    const narrowPreview = resolveStage2ZoningPreview(baseParams, {
      baseArea: 160,
      totalArea: 800,
      flatCount: 11,
    });
    expect(narrowPreview.taksPercent).toBeCloseTo(40, 1);
    expect(narrowPreview.kaksRatio).toBeCloseTo(2, 2);
    expect(narrowPreview.footprintExceedsLand).toBe(false);
    expect(narrowPreview.isIdentityComplete).toBe(true);
    expect(narrowPreview.totalExistingUnits).toBe(9);
    expect(narrowPreview.totalUnitDifference).toBe(2);
    expect(narrowPreview.zoningNotice.title).toContain('Dar Parsel');
    expect(narrowPreview.recipientParkingAndZoningNote).toContain('%25');
    expect(narrowPreview.recipientLandSummary).not.toMatch(/kâr|marj|maliyet|cfo/i);
    expect(narrowPreview.recipientParkingAndZoningNote).not.toMatch(/kâr|marj|maliyet|cfo/i);

    const overflowPreview = resolveStage2ZoningPreview(
      { ...baseParams, landArea: 200, baseBuildArea: 240 },
      { baseArea: 240, totalArea: 960, flatCount: 8 }
    );
    expect(overflowPreview.footprintExceedsLand).toBe(true);
    expect(overflowPreview.isIdentityComplete).toBe(false);

    const eminonuPreview = resolveStage2ZoningPreview(
      { ...baseParams, projectAddress: 'İstanbul, Fatih, Eminönü Mah.', landArea: 650 },
      { baseArea: 200, totalArea: 1000, flatCount: 10 }
    );
    expect(eminonuPreview.zoningNotice.tone).toBe('amber');
    expect(eminonuPreview.zoningNotice.title).toContain('Koruma');

    const fatihI43Preview = resolveStage2ZoningPreview(
      {
        ...baseParams,
        projectAddress: 'İstanbul, Fatih, Akşemsettin Mah.',
        landArea: 650,
        floorCount: 8,
      },
      { baseArea: 200, totalArea: 1600, flatCount: 16 }
    );
    expect(fatihI43Preview.zoningNotice.tone).toBe('amber');
    expect(fatihI43Preview.zoningNotice.title).toContain('I-43');
  });

  it('summarizes Stage 2 architectural configuration cleanly without internal cost leaks', () => {
    const archPreview = resolveArchitecturalStagePreview(
      {
        ...DEFAULT_PARAMS,
        floorCount: 6,
        flatsPerFloor: 2,
        roomType: '3+1',
        basementCount: 1,
        roofType: 'mansard',
        hasCantilever: true,
        elevatorCount: 1,
        balconyDepth: 1.5,
        flats: [
          { id: 1, flatType: 'shop' },
          { id: 2, flatType: 'standard' },
          { id: 3, flatType: 'standard' },
          { id: 4, flatType: 'mansard' },
        ] as FlatItem[],
      },
      { totalArea: 1240, flatCount: 4 }
    );

    expect(archPreview.isComplete).toBe(true);
    expect(archPreview.floorSummaryLabel).toBe('Zemin + 5 Normal Kat (6 Kat)');
    expect(archPreview.konutCount).toBe(3);
    expect(archPreview.shopCount).toBe(1);
    expect(archPreview.plannedTotalArea).toBe(1240);
    expect(archPreview.physicalScopeText).toContain('3+1');
    expect(archPreview.physicalScopeText).toContain('1 bodrum kat');
    expect(archPreview.physicalScopeText).toContain('mansart');
    expect(archPreview.physicalScopeText).not.toMatch(/kâr|marj|maliyet|cfo/i);
  });
});

