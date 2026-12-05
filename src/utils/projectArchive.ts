import type { SavedProjectData } from '../types';
import { DEFAULT_PARAMS } from './calculatorEngine';
import { getLegacySafeProjectKey, getSafeProjectKey, transliterateTurkish } from './syncKeys';

export const ARCHIVE_RETAIN_PURGE_ID = 'retain_kasim_gurani_gungoren_6529_6557_v1';
export const MAX_DELETION_MARKERS = 400;

const RESERVED_FIRESTORE_KEY_RE = /^__.*__$/;

function orderedJson(value: unknown): string {
  return JSON.stringify(value, (_key, item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
  });
}

const defaultArchiveParams = orderedJson({ ...DEFAULT_PARAMS, projectName: '', projectAddress: '' });

export function normalizeArchiveAddressKey(address?: string | null): string {
  if (typeof address !== 'string') return '';
  return address
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('tr-TR')
    .replace(/i\u0307/g, 'i');
}

function isSafeDeletionMarkerKey(key: string): boolean {
  return key.length > 0 && key.length <= 200 && !RESERVED_FIRESTORE_KEY_RE.test(key);
}

export function getArchiveDeletionKeys(projectAddress?: string | null): string[] {
  const keys = new Set<string>();
  const raw = typeof projectAddress === 'string' ? projectAddress.trim() : '';
  if (!raw) return [];

  const canonical = normalizeArchiveAddressKey(raw);
  if (isSafeDeletionMarkerKey(canonical)) keys.add(canonical);

  const rawLower = raw.toLocaleLowerCase('tr-TR');
  if (isSafeDeletionMarkerKey(rawLower)) keys.add(rawLower);

  const safeKey = getSafeProjectKey(raw);
  if (isSafeDeletionMarkerKey(safeKey)) keys.add(safeKey);

  const legacyKey = getLegacySafeProjectKey(raw).slice(0, 128);
  if (isSafeDeletionMarkerKey(legacyKey)) keys.add(legacyKey);

  return Array.from(keys);
}

export type ProjectIdentityLike = {
  projectAddress?: string | null;
  params?: {
    projectName?: string | null;
    projectAddress?: string | null;
  } | null;
};

export function getProjectDeletionKeys(
  project?: ProjectIdentityLike | null,
  cloudDocId?: string | null
): string[] {
  const keys = new Set<string>();
  const addAddressKeys = (value?: string | null) => {
    for (const key of getArchiveDeletionKeys(value)) {
      keys.add(key);
    }
  };

  addAddressKeys(project?.projectAddress);
  addAddressKeys(project?.params?.projectAddress);

  if (keys.size === 0 && project?.params?.projectName) {
    addAddressKeys(project.params.projectName);
  }

  const trimmedDocId = typeof cloudDocId === 'string' ? cloudDocId.trim() : '';
  if (isSafeDeletionMarkerKey(trimmedDocId)) {
    keys.add(trimmedDocId);
  }

  return Array.from(keys);
}

export function isArchiveProjectDeleted(
  projectAddress: string | undefined | null,
  deletionMarkers: Record<string, string>,
  transientDeleted?: ReadonlySet<string>
): boolean {
  const keys = getArchiveDeletionKeys(projectAddress);
  if (keys.length === 0) return false;
  return keys.some(
    key => Boolean(deletionMarkers[key]) || Boolean(transientDeleted?.has(key))
  );
}

export function isProjectDeletedByMarkers(
  project: ProjectIdentityLike | undefined | null,
  deletionMarkers: Record<string, string>,
  transientDeleted?: ReadonlySet<string>,
  cloudDocId?: string | null
): boolean {
  const keys = getProjectDeletionKeys(project, cloudDocId);
  if (keys.length === 0) return false;
  return keys.some(
    key => Boolean(deletionMarkers[key]) || Boolean(transientDeleted?.has(key))
  );
}

export function isRetainedArchiveProject(project?: ProjectIdentityLike | null): boolean {
  if (!project) return false;
  const rawCombined = [
    project.params?.projectName,
    project.projectAddress,
    project.params?.projectAddress,
  ]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ');
  if (!rawCombined) return false;

  const normalized = transliterateTurkish(normalizeArchiveAddressKey(rawCombined));
  if (normalized.includes('kasim') && normalized.includes('gurani')) {
    return true;
  }
  if (normalized.includes('6529') && normalized.includes('6557')) {
    return true;
  }
  return false;
}

export function partitionProjectsForRetainPurge(projects: SavedProjectData[]): {
  kept: SavedProjectData[];
  purged: SavedProjectData[];
} {
  const kept: SavedProjectData[] = [];
  const purged: SavedProjectData[] = [];
  for (const project of projects) {
    if (isRetainedArchiveProject(project)) {
      kept.push(project);
    } else {
      purged.push(project);
    }
  }
  return { kept, purged };
}

function markerTimestampMs(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function sanitizeDeletionMarkers(
  raw: unknown,
  maxEntries: number = MAX_DELETION_MARKERS
): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const entries: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const trimmedKey = key.trim();
    if (!isSafeDeletionMarkerKey(trimmedKey)) continue;
    if (typeof value !== 'string' || !value.trim()) continue;
    entries.push([trimmedKey, value.trim().slice(0, 50)]);
  }
  if (entries.length <= maxEntries) {
    return Object.fromEntries(entries);
  }
  entries.sort((a, b) => markerTimestampMs(b[1]) - markerTimestampMs(a[1]));
  return Object.fromEntries(entries.slice(0, maxEntries));
}

export function mergeDeletionMarkers(
  localMarkers: unknown,
  cloudMarkers: unknown,
  maxEntries: number = MAX_DELETION_MARKERS
): Record<string, string> {
  const merged = sanitizeDeletionMarkers(localMarkers, maxEntries * 2);
  const cloud = sanitizeDeletionMarkers(cloudMarkers, maxEntries * 2);
  for (const [key, cloudTs] of Object.entries(cloud)) {
    const localTs = merged[key];
    if (!localTs || markerTimestampMs(cloudTs) >= markerTimestampMs(localTs)) {
      merged[key] = cloudTs;
    }
  }
  return sanitizeDeletionMarkers(merged, maxEntries);
}

export function sanitizeCompletedPurges(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed && trimmed.length <= 120) {
      unique.add(trimmed);
    }
    if (unique.size >= 50) break;
  }
  return Array.from(unique);
}

export function mergeCompletedPurges(localPurges: unknown, cloudPurges: unknown): string[] {
  return sanitizeCompletedPurges([
    ...sanitizeCompletedPurges(localPurges),
    ...sanitizeCompletedPurges(cloudPurges),
  ]);
}

export function removeMatchingArchiveProjects(
  history: SavedProjectData[],
  targets: SavedProjectData[]
): SavedProjectData[] {
  const targetRefs = new Set(targets);
  const targetKeys = new Set<string>();
  for (const target of targets) {
    for (const key of getProjectDeletionKeys(target)) {
      targetKeys.add(key);
    }
  }
  return history.filter(project => {
    if (targetRefs.has(project)) return false;
    const keys = getProjectDeletionKeys(project);
    return !keys.some(key => targetKeys.has(key));
  });
}

// The old startup scan made these snapshots from storage keys and the full default template.
export function isLegacyAutomaticArchiveEntry(project: SavedProjectData): boolean {
  const { projectAddress, params } = project;
  const creationDelay = Date.parse(project.updatedAt ?? "") - Date.parse(project.savedAt);
  return !!params && !!project.savedAt
    && creationDelay >= 0 && creationDelay <= 1000
    && !project.buildingModelParams
    && /^[a-z0-9 ]+$/.test(projectAddress)
    && params.projectName === projectAddress
    && params.projectAddress === projectAddress
    && orderedJson({ ...params, projectName: '', projectAddress: '' }) === defaultArchiveParams;
}

export function getCurrentArchiveProjects(history: SavedProjectData[]): SavedProjectData[] {
  const latest = new Map<string, SavedProjectData>();
  const time = (p: SavedProjectData) => Date.parse(p.updatedAt || '') || Date.parse(p.savedAt) || 0;
  const projects = history.filter(project => !isLegacyAutomaticArchiveEntry(project));
  const address = (project: SavedProjectData) => normalizeArchiveAddressKey(project.projectAddress);
  for (const project of projects) {
    const key = address(project);
    if (!key) continue;
    const previous = latest.get(key);
    if (!previous || time(project) > time(previous)) latest.set(key, project);
  }
  return projects.filter(project => !address(project) || latest.get(address(project)) === project);
}


