import { FlatItem, ProjectParams, SavedProjectData } from '../types';
import { getSafeProjectKey } from './syncKeys';

export type ProjectTypeOptionId =
  | 'kentsel'
  | 'kentsel_imar'
  | 'kat_karsiligi'
  | 'muteahhitlik'
  | 'nakit';

/**
 * Resolves the active Stage 1 project type card consistently even for legacy
 * projects where `projectType` may be missing and only `projectModel` is set.
 */
export function resolveSelectedProjectType(
  params: Pick<ProjectParams, 'projectType' | 'projectModel' | 'hasZoningIncrease'>
): ProjectTypeOptionId {
  if (
    params.projectType === 'kentsel' ||
    params.projectType === 'kentsel_imar' ||
    params.projectType === 'kat_karsiligi' ||
    params.projectType === 'muteahhitlik' ||
    params.projectType === 'nakit'
  ) {
    if (params.projectModel === 'contractorShare' && params.projectType !== 'kat_karsiligi') {
      return 'kat_karsiligi';
    }
    if (params.projectModel === 'contractorService' && params.projectType !== 'muteahhitlik') {
      return 'muteahhitlik';
    }
    if (params.projectModel === 'cash' && params.projectType !== 'nakit') {
      return 'nakit';
    }
    if (
      params.projectModel === 'urbanTransformation' &&
      params.hasZoningIncrease &&
      params.projectType === 'kentsel'
    ) {
      return 'kentsel_imar';
    }
    return params.projectType;
  }

  if (params.projectModel === 'contractorShare') return 'kat_karsiligi';
  if (params.projectModel === 'contractorService') return 'muteahhitlik';
  if (params.projectModel === 'cash') return 'nakit';
  if (params.projectModel === 'urbanTransformation' && params.hasZoningIncrease) {
    return 'kentsel_imar';
  }
  return 'kentsel';
}

/**
 * Checks whether the current project address exists in savedProjects using
 * the exact same normalized key rule as App.tsx archive storage.
 */
export function isProjectAddressSaved(
  savedProjects: readonly SavedProjectData[] | undefined,
  projectAddress: string | undefined
): boolean {
  if (!savedProjects || savedProjects.length === 0) return false;
  const normalized = (projectAddress || '').trim().replace(/\s+/g, ' ');
  if (!normalized || normalized === 'Yeni Kentsel Dönüşüm Projesi') return false;
  const targetKey = getSafeProjectKey(normalized);
  if (!targetKey) return false;
  return savedProjects.some(
    (p) => getSafeProjectKey((p.projectAddress || '').trim().replace(/\s+/g, ' ')) === targetKey
  );
}

/**
 * Filters contractor flat IDs against the actual existing flat IDs set instead
 * of assuming sequential 1..N IDs.
 */
export function sanitizeContractorIdsAgainstFlats(
  rawIds: readonly number[] | undefined,
  flats: readonly Pick<FlatItem, 'id'>[]
): number[] {
  if (!Array.isArray(rawIds) || flats.length === 0) return [];
  const validIdSet = new Set(flats.map((f) => f.id));
  const seen = new Set<number>();
  const result: number[] = [];
  for (const id of rawIds) {
    if (validIdSet.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

/**
 * Parses an optional positive numeric input; clearing returns undefined rather than 0 or NaN.
 */
export function parseOptionalPositiveNumber(rawValue: string): number | undefined {
  const trimmed = rawValue.trim();
  if (trimmed === '') return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return parsed;
}

/**
 * Clamps an integer input safely within [min, max]; empty returns null so inputs can be cleared cleanly.
 */
export function parseClampedInteger(rawValue: string, min: number, max: number): number | null {
  const trimmed = rawValue.trim();
  if (trimmed === '') return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(max, Math.max(min, parsed));
}
