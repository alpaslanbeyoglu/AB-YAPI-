import { describe, expect, it } from 'vitest';
import type { SavedProjectData } from '../types';
import { DEFAULT_PARAMS } from './calculatorEngine';
import {
  getArchiveDeletionKeys,
  getCurrentArchiveProjects,
  isArchiveProjectDeleted,
  normalizeArchiveAddressKey,
  removeMatchingArchiveProjects,
} from './projectArchive';

function makeProject(
  projectAddress: string,
  savedAt: string,
  updatedAt?: string
): SavedProjectData {
  return {
    version: '1.0.0',
    savedAt,
    updatedAt: updatedAt ?? savedAt,
    projectAddress,
    params: {
      ...DEFAULT_PARAMS,
      projectName: projectAddress,
      projectAddress,
      landArea: 500,
    },
    results: {
      totalArea: 1200,
      grandTotal: 25_000_000,
    } as SavedProjectData['results'],
  };
}

describe('projectArchive deletion & deduplication helpers', () => {
  it('removes all duplicate snapshots for the same address across casing, whitespace, and NFC/NFD forms', () => {
    const newest = makeProject('Şişli  Merkez Mah. No:12', '2026-11-29T10:00:00.000Z');
    const olderDuplicate = makeProject('s\u0327is\u0327li merkez mah. no:12', '2026-11-20T10:00:00.000Z');
    const unrelated = makeProject('Kadıköy Moda Cad. No:5', '2026-11-25T10:00:00.000Z');

    const remaining = removeMatchingArchiveProjects([newest, olderDuplicate, unrelated], [newest]);

    expect(remaining).toEqual([unrelated]);
  });

  it('matches deletion markers across NFC/NFD Turkish characters, extra spaces, and safe keys', () => {
    const deletedAddress = 'Güngören   Merkez Mah. İmar Ada 12';
    const deletionMarkers: Record<string, string> = {};
    for (const key of getArchiveDeletionKeys(deletedAddress)) {
      deletionMarkers[key] = '2026-11-30T10:00:00.000Z';
    }

    const nfdVariant = 'Gu\u0308ngo\u0308ren merkez mah. i\u0307mar ada 12';
    expect(isArchiveProjectDeleted(nfdVariant, deletionMarkers)).toBe(true);
    expect(isArchiveProjectDeleted('Beşiktaş Barbaros Bulvarı', deletionMarkers)).toBe(false);
  });

  it('deduplicates NFC/NFD variants in getCurrentArchiveProjects and keeps the latest snapshot', () => {
    const older = makeProject('Gu\u0308ngo\u0308ren 12', '2026-11-10T10:00:00.000Z');
    const newer = makeProject('Güngören 12', '2026-11-28T10:00:00.000Z');

    expect(normalizeArchiveAddressKey(older.projectAddress)).toBe(
      normalizeArchiveAddressKey(newer.projectAddress)
    );
    expect(getCurrentArchiveProjects([older, newer])).toEqual([newer]);
  });
});
