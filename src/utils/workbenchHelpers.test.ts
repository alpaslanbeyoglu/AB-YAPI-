import { describe, expect, it } from 'vitest';
import {
  isProjectAddressSaved,
  parseClampedInteger,
  parseOptionalPositiveNumber,
  resolveSelectedProjectType,
  sanitizeContractorIdsAgainstFlats,
} from './workbenchHelpers';
import { SavedProjectData } from '../types';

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
});
