import type { SavedProjectData } from '../types';
import { DEFAULT_PARAMS } from './calculatorEngine';
import { getLegacySafeProjectKey, getSafeProjectKey } from './syncKeys';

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

export function getArchiveDeletionKeys(projectAddress?: string | null): string[] {
  const keys = new Set<string>();
  const raw = typeof projectAddress === 'string' ? projectAddress.trim() : '';
  if (!raw) return [];

  const canonical = normalizeArchiveAddressKey(raw);
  if (canonical) keys.add(canonical);

  const rawLower = raw.toLocaleLowerCase('tr-TR');
  if (rawLower) keys.add(rawLower);

  const safeKey = getSafeProjectKey(raw);
  if (safeKey) keys.add(safeKey);

  const legacyKey = getLegacySafeProjectKey(raw).slice(0, 128);
  if (legacyKey) keys.add(legacyKey);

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

export function removeMatchingArchiveProjects(
  history: SavedProjectData[],
  targets: SavedProjectData[]
): SavedProjectData[] {
  const targetRefs = new Set(targets);
  const targetKeys = new Set<string>();
  for (const target of targets) {
    for (const key of getArchiveDeletionKeys(target.projectAddress)) {
      targetKeys.add(key);
    }
  }
  return history.filter(project => {
    if (targetRefs.has(project)) return false;
    const keys = getArchiveDeletionKeys(project.projectAddress);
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

