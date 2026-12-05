import { describe, it, expect } from 'vitest';
import {
  INITIAL_PROJECTS,
  loadCompletedProjects,
  saveCompletedProjects,
  removeCompletedProject,
  restoreDefaultCompletedProjects,
  readDeletedDefaultProjectIds,
  parseSafeCoordinates,
  buildSafeMapsUrl,
  getCompletedProjectsText,
  ProjectItem,
} from './completedProjectsData';

const createMemoryStorage = (): Storage => {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
};

describe('completedProjectsData persistence and URL safety', () => {
  it('persists deleted default projects across reloads and restores them cleanly', () => {
    const storage = createMemoryStorage();
    const initial = loadCompletedProjects(storage);
    expect(initial.length).toBe(INITIAL_PROJECTS.length);

    // Delete a default reference project (id: 2)
    const afterDelete = removeCompletedProject(initial, 2, storage);
    expect(afterDelete.projects.some((p) => p.id === 2)).toBe(false);
    expect(afterDelete.deletedDefaultIds).toEqual([2]);

    // Reload from storage: id: 2 must NOT resurrect
    const reloaded = loadCompletedProjects(storage);
    expect(reloaded.some((p) => p.id === 2)).toBe(false);
    expect(readDeletedDefaultProjectIds(storage)).toEqual([2]);

    // Offer reference text must also exclude deleted project and exclude office
    const offerText = getCompletedProjectsText(storage);
    expect(offerText).not.toContain('Çınar Sk. No: 2');
    expect(offerText).not.toContain('Merkez Ofis');

    // Add a custom project and restore defaults — custom project must be preserved
    const custom: ProjectItem = {
      id: 99999,
      title: 'Yeni Referans Apt',
      address: 'Örnek Sk. No: 5',
      district: 'Fatih / İstanbul',
      lat: '',
      lng: '',
      status: 'completed',
    };
    const withCustom = [...reloaded, custom];
    saveCompletedProjects(withCustom, afterDelete.deletedDefaultIds, storage);

    const restored = restoreDefaultCompletedProjects(withCustom, storage);
    expect(restored.some((p) => p.id === 2)).toBe(true);
    expect(restored.some((p) => p.id === 99999)).toBe(true);
    expect(readDeletedDefaultProjectIds(storage)).toEqual([]);
  });

  it('never allows deleting the office entry (id: 1)', () => {
    const storage = createMemoryStorage();
    const initial = loadCompletedProjects(storage);
    const result = removeCompletedProject(initial, 1, storage);
    expect(result.projects.some((p) => p.id === 1)).toBe(true);
    expect(result.deletedDefaultIds).toEqual([]);
  });

  it('validates coordinates and builds safe Google Maps URLs with address fallback', () => {
    expect(parseSafeCoordinates('41.0047, 28.9337')).toEqual({ lat: '41.0047', lng: '28.9337' });
    expect(parseSafeCoordinates('95, 28.9337')).toBeNull();
    expect(parseSafeCoordinates('41.0047, 200')).toBeNull();
    expect(parseSafeCoordinates('abc, def')).toBeNull();
    expect(parseSafeCoordinates('41.0047')).toBeNull();

    const urlWithCoords = buildSafeMapsUrl({
      title: 'Test',
      address: 'Çınar Sk. No: 2',
      district: 'Fatih / İstanbul',
      lat: '41.0047',
      lng: '28.9337',
    });
    expect(urlWithCoords).toBe(
      'https://www.google.com/maps/search/?api=1&query=41.0047%2C28.9337'
    );

    const urlWithoutCoords = buildSafeMapsUrl({
      title: 'Yeni Apt',
      address: 'Örnek Sk. No: 5',
      district: 'Fatih / İstanbul',
      lat: '',
      lng: '',
    });
    expect(urlWithoutCoords).toContain('https://www.google.com/maps/search/?api=1&query=');
    expect(decodeURIComponent(urlWithoutCoords)).toContain('Örnek Sk. No: 5, Fatih / İstanbul');
  });
});
