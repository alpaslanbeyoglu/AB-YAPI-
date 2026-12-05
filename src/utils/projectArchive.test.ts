import { describe, expect, it } from 'vitest';
import type { SavedProjectData } from '../types';
import { DEFAULT_PARAMS } from './calculatorEngine';
import {
  ARCHIVE_RETAIN_PURGE_ID,
  getArchiveDeletionKeys,
  getCurrentArchiveProjects,
  getProjectDeletionKeys,
  isArchiveProjectDeleted,
  isProjectDeletedByMarkers,
  isRetainedArchiveProject,
  mergeCompletedPurges,
  mergeDeletionMarkers,
  normalizeArchiveAddressKey,
  partitionProjectsForRetainPurge,
  removeMatchingArchiveProjects,
  sanitizeDeletionMarkers,
} from './projectArchive';

function makeProject(
  projectAddress: string,
  savedAt: string,
  updatedAt?: string,
  projectName?: string
): SavedProjectData {
  return {
    version: '1.0.0',
    savedAt,
    updatedAt: updatedAt ?? savedAt,
    projectAddress,
    params: {
      ...DEFAULT_PARAMS,
      projectName: projectName ?? projectAddress,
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

  it('retains only Kasım Gürani and Güngören 6529/6557 projects across name/address variations', () => {
    const kasimByName = makeProject(
      'Aynalı Bakkal Sk.11A',
      '2026-12-01T10:00:00.000Z',
      undefined,
      'Kasım Gürani 1828/73'
    );
    const kasimMixedCase = makeProject('KAsım Gürani', '2026-12-01T10:00:00.000Z');
    const gungoren6529 = makeProject('Güngören 6529/6557', '2026-12-02T10:00:00.000Z');
    const gungorenSplit = makeProject(
      'Ada 6529 Parsel 6557',
      '2026-12-02T10:00:00.000Z',
      undefined,
      'Güngören Kentsel Dönüşüm'
    );

    const otherGungoren = makeProject('Güngören 12/34', '2026-11-15T10:00:00.000Z');
    const otherKadikoy = makeProject('Kadıköy Moda 45/8', '2026-11-12T10:00:00.000Z');
    const testEntry = makeProject('Örnek Proje', '2026-11-10T10:00:00.000Z');

    expect(isRetainedArchiveProject(kasimByName)).toBe(true);
    expect(isRetainedArchiveProject(kasimMixedCase)).toBe(true);
    expect(isRetainedArchiveProject(gungoren6529)).toBe(true);
    expect(isRetainedArchiveProject(gungorenSplit)).toBe(true);

    expect(isRetainedArchiveProject(otherGungoren)).toBe(false);
    expect(isRetainedArchiveProject(otherKadikoy)).toBe(false);
    expect(isRetainedArchiveProject(testEntry)).toBe(false);
    expect(isRetainedArchiveProject(null)).toBe(false);

    const { kept, purged } = partitionProjectsForRetainPurge([
      kasimByName,
      otherGungoren,
      gungoren6529,
      otherKadikoy,
      testEntry,
    ]);
    expect(kept).toEqual([kasimByName, gungoren6529]);
    expect(purged).toEqual([otherGungoren, otherKadikoy, testEntry]);
  });

  it('merges local and cloud deletion markers safely and blocks resurrection by docId or address', () => {
    const staleLocal = makeProject('Eski Silinmiş Proje 14/2', '2026-10-01T10:00:00.000Z');
    const cloudMarkers: Record<string, string> = {};
    for (const key of getProjectDeletionKeys(staleLocal, 'legacy_doc_id_123')) {
      cloudMarkers[key] = '2026-12-05T12:00:00.000Z';
    }

    const merged = mergeDeletionMarkers(
      { '__reserved__': '2026-12-05T00:00:00.000Z', 'other_key': '2026-12-01T00:00:00.000Z' },
      cloudMarkers
    );

    expect(merged['__reserved__']).toBeUndefined();
    expect(merged['other_key']).toBe('2026-12-01T00:00:00.000Z');
    expect(isProjectDeletedByMarkers(staleLocal, merged)).toBe(true);
    expect(
      isProjectDeletedByMarkers(
        makeProject('Bilinmeyen Adres', '2026-10-01T10:00:00.000Z'),
        merged,
        undefined,
        'legacy_doc_id_123'
      )
    ).toBe(true);

    const capped = sanitizeDeletionMarkers(
      {
        a: '2026-01-01T00:00:00.000Z',
        b: '2026-06-01T00:00:00.000Z',
        c: '2026-12-01T00:00:00.000Z',
      },
      2
    );
    expect(Object.keys(capped).sort()).toEqual(['b', 'c']);
    expect(mergeCompletedPurges([ARCHIVE_RETAIN_PURGE_ID], [ARCHIVE_RETAIN_PURGE_ID, 'other'])).toEqual([
      ARCHIVE_RETAIN_PURGE_ID,
      'other',
    ]);
  });
});

