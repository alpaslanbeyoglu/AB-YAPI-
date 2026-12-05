import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TABS,
  WORKBENCH_STAGES,
  isProjectStudioTab,
  mergeSavedTabsConfig,
  resolveSidebarActiveStage,
  serializeTabsConfig,
  TabId,
} from './tabs';

describe('navigation tabs configuration and stage mapping', () => {
  it('defines 9 chronological workbench stages synchronized with kurulum subTabs', () => {
    expect(WORKBENCH_STAGES).toHaveLength(9);
    expect(WORKBENCH_STAGES.map((stage) => stage.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);

    const kurulumTab = DEFAULT_TABS.find((tab) => tab.id === 'kurulum');
    expect(kurulumTab).toBeDefined();
    expect(kurulumTab?.label).toBe('Proje Çalışma Masası');
    expect(kurulumTab?.shortLabel).toBe('Proje Çalışma Masası');
    expect(kurulumTab?.subTabs).toHaveLength(9);
    expect(kurulumTab?.subTabs?.map((sub) => ({ id: sub.id, label: sub.label, step: sub.step }))).toEqual(
      WORKBENCH_STAGES.map((stage) => ({
        id: stage.subTabId,
        label: stage.title,
        step: stage.id,
      }))
    );
  });

  it('classifies studio tabs and core tabs accurately via isProjectStudioTab', () => {
    const studioTabs: TabId[] = [
      'kurulum',
      'model',
      'sartname',
      'maliyet',
      'raporlar',
      'malikler',
      'teklif',
      'sozlesme',
      'surec',
    ];
    const coreTabs: TabId[] = ['profile', 'gecmis', 'tamamlanan'];

    for (const tabId of studioTabs) {
      expect(isProjectStudioTab(tabId)).toBe(true);
    }
    for (const tabId of coreTabs) {
      expect(isProjectStudioTab(tabId)).toBe(false);
    }
  });

  it('resolves sidebar active stage for kurulum, standalone studio tabs, and core tabs', () => {
    expect(resolveSidebarActiveStage('kurulum')).toBe(1);
    expect(resolveSidebarActiveStage('kurulum', 5)).toBe(5);
    expect(resolveSidebarActiveStage('malikler')).toBe(4);
    expect(resolveSidebarActiveStage('model')).toBe(5);
    expect(resolveSidebarActiveStage('sartname')).toBe(6);
    expect(resolveSidebarActiveStage('maliyet')).toBe(7);
    expect(resolveSidebarActiveStage('raporlar')).toBe(7);
    expect(resolveSidebarActiveStage('teklif')).toBe(8);
    expect(resolveSidebarActiveStage('sozlesme')).toBe(8);
    expect(resolveSidebarActiveStage('surec')).toBe(9);
    expect(resolveSidebarActiveStage('profile')).toBeNull();
    expect(resolveSidebarActiveStage('gecmis')).toBeNull();
    expect(resolveSidebarActiveStage('tamamlanan')).toBeNull();
  });

  it('serializes tabs cleanly for localStorage and Firestore persistence', () => {
    const serialized = serializeTabsConfig(DEFAULT_TABS);
    expect(serialized).toHaveLength(DEFAULT_TABS.length);
    expect(serialized[0]).toEqual({
      id: 'profile',
      visible: true,
      order: 0,
      label: DEFAULT_TABS[0].label,
      shortLabel: DEFAULT_TABS[0].shortLabel,
    });
    expect('icon' in (serialized[0] as unknown as Record<string, unknown>)).toBe(false);
  });

  it('falls back to sequential default tabs for null or malformed saved payloads', () => {
    const fromNull = mergeSavedTabsConfig(null);
    const fromObject = mergeSavedTabsConfig({ broken: true });

    expect(fromNull.map((t) => t.id)).toEqual(DEFAULT_TABS.map((t) => t.id));
    expect(fromNull.map((t) => t.order)).toEqual(DEFAULT_TABS.map((_, i) => i));
    expect(fromObject.map((t) => t.id)).toEqual(DEFAULT_TABS.map((t) => t.id));
  });

  it('preserves user custom labels, order, and visibility while re-indexing sequentially', () => {
    const merged = mergeSavedTabsConfig([
      { id: 'gecmis', visible: true, order: 0, label: 'Kayıtlı İşlerim', shortLabel: 'İşlerim' },
      { id: 'profile', visible: true, order: 1, label: 'Yönetim Paneli', shortLabel: 'Panel' },
      { id: 'tamamlanan', visible: false, order: 50, label: 'Bitenler', shortLabel: 'Biten' },
      { id: 'kurulum', visible: true, order: 2, label: 'Şantiye Masası', shortLabel: 'Masam' },
      { id: 'unknown_legacy_id', visible: true, order: -5, label: 'Silinmiş', shortLabel: 'Yok' },
    ]);

    expect(merged[0].id).toBe('gecmis');
    expect(merged[0].label).toBe('Kayıtlı İşlerim');
    expect(merged[0].shortLabel).toBe('İşlerim');
    expect(merged[1].id).toBe('profile');
    expect(merged[2].id).toBe('kurulum');
    expect(merged[2].label).toBe('Şantiye Masası');
    expect(merged[2].shortLabel).toBe('Masam');
    expect(merged.find((t) => t.id === 'tamamlanan')?.visible).toBe(false);
    expect(merged.map((t) => t.order)).toEqual(merged.map((_, i) => i));
  });

  it('migrates legacy numbered workbench defaults without overwriting custom user names', () => {
    const migrated = mergeSavedTabsConfig([
      {
        id: 'kurulum',
        visible: true,
        order: 3,
        label: '1. Proje Çalışma Masası',
        shortLabel: '1. Çalışma Masası',
      },
    ]);

    const kurulum = migrated.find((t) => t.id === 'kurulum');
    expect(kurulum?.label).toBe('Proje Çalışma Masası');
    expect(kurulum?.shortLabel).toBe('Proje Çalışma Masası');
  });

  it('guarantees at least one contractor_core tab stays visible even if all are hidden', () => {
    const merged = mergeSavedTabsConfig([
      { id: 'profile', visible: false, order: 0 },
      { id: 'gecmis', visible: false, order: 1 },
      { id: 'tamamlanan', visible: false, order: 2 },
    ]);

    const visibleCoreTabs = merged.filter((t) => t.category === 'contractor_core' && t.visible);
    expect(visibleCoreTabs.length).toBeGreaterThanOrEqual(1);
    expect(merged.find((t) => t.id === 'profile')?.visible).toBe(true);
  });
});
