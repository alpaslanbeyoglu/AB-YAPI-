import { describe, it, expect } from 'vitest';
import { ProposalStatus, SavedProjectData } from '../types';
import {
  resolveProjectStatus,
  getProjectStatusBucket,
  matchesProjectStatusFilter,
  aggregatePortfolioMetrics,
  formatProjectDate,
  formatShortBudget,
  getProjectFlatCount,
  getProjectTimestamp,
} from './projectStatus';

const makeProject = (overrides: {
  proposalStatus?: ProposalStatus;
  isOfferAccepted?: boolean;
  totalArea?: number;
  grandTotal?: number;
  flatCountParam?: number;
  flatCountResult?: number;
  savedAt?: string;
  updatedAt?: string;
  address?: string;
}): SavedProjectData =>
  ({
    projectAddress: overrides.address ?? 'Test Mah. No:1',
    savedAt: overrides.savedAt ?? '2026-01-10T10:00:00.000Z',
    updatedAt: overrides.updatedAt,
    params: {
      proposalStatus: overrides.proposalStatus,
      isOfferAccepted: overrides.isOfferAccepted,
      flatCount: overrides.flatCountParam ?? 0,
    },
    results: {
      totalArea: overrides.totalArea ?? 1000,
      grandTotal: overrides.grandTotal ?? 5_000_000,
      flatCount: overrides.flatCountResult ?? 0,
    },
  } as unknown as SavedProjectData);

describe('projectStatus unified classification & KPI metrics', () => {
  it('maps all 8 ProposalStatus values into 4 mutually exclusive buckets and preserves sum parity', () => {
    const allStatuses: ProposalStatus[] = [
      'active_site',
      'contracted',
      'accepted',
      'presented',
      'in_review',
      'draft',
      'archived',
      'rejected',
    ];

    const projects = allStatuses.map((proposalStatus, idx) =>
      makeProject({
        address: `Adres ${idx}`,
        proposalStatus,
        totalArea: 500,
        grandTotal: 2_000_000,
        flatCountResult: 8,
      })
    );

    const metrics = aggregatePortfolioMetrics(projects);

    expect(metrics.totalProjects).toBe(8);
    expect(metrics.activeAndAccepted).toBe(3);
    expect(metrics.activeSites).toBe(1);
    expect(metrics.contractedCount).toBe(1);
    expect(metrics.acceptedCount).toBe(1);
    expect(metrics.presentedCount).toBe(2);
    expect(metrics.draftCount).toBe(1);
    expect(metrics.archivedCount).toBe(2);

    // Exact KPI sum parity
    expect(
      metrics.activeAndAccepted +
        metrics.presentedCount +
        metrics.draftCount +
        metrics.archivedCount
    ).toBe(metrics.totalProjects);

    // Archived & rejected are excluded from active portfolio area/budget
    expect(metrics.totalPortfolioArea).toBe(6 * 500);
    expect(metrics.activePortfolioBudget).toBe(6 * 2_000_000);
    expect(metrics.totalPortfolioBudget).toBe(8 * 2_000_000);
    expect(metrics.totalFlats).toBe(8 * 8);

    // Filter counts match KPI counts 1-to-1
    expect(projects.filter((p) => matchesProjectStatusFilter(p, 'active_site')).length).toBe(
      metrics.activeAndAccepted
    );
    expect(projects.filter((p) => matchesProjectStatusFilter(p, 'presented')).length).toBe(
      metrics.presentedCount
    );
    expect(projects.filter((p) => matchesProjectStatusFilter(p, 'draft')).length).toBe(
      metrics.draftCount
    );
    expect(projects.filter((p) => matchesProjectStatusFilter(p, 'archived')).length).toBe(
      metrics.archivedCount
    );
  });

  it('falls back to active_site when legacy isOfferAccepted is true without proposalStatus', () => {
    const legacyAccepted = makeProject({ isOfferAccepted: true });
    expect(resolveProjectStatus(legacyAccepted)).toBe('active_site');
    expect(getProjectStatusBucket(resolveProjectStatus(legacyAccepted))).toBe('active_site');
  });

  it('safely formats invalid dates and small/large budgets', () => {
    expect(formatProjectDate(undefined)).toBe('—');
    expect(formatProjectDate('not-a-valid-date')).toBe('—');
    expect(formatProjectDate('2026-05-15T12:00:00.000Z')).toMatch(/15\.05\.2026/);

    expect(formatShortBudget(0)).toBe('0 ₺');
    expect(formatShortBudget(450_000)).toBe('450.000 ₺');
    expect(formatShortBudget(12_500_000)).toBe('12,50M ₺');
  });

  it('prefers updatedAt over savedAt and results.flatCount over params.flatCount', () => {
    const proj = makeProject({
      savedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z',
      flatCountParam: 6,
      flatCountResult: 10,
    });
    expect(getProjectTimestamp(proj)).toBe(new Date('2026-06-01T00:00:00.000Z').getTime());
    expect(getProjectFlatCount(proj)).toBe(10);

    const invalidDateProj = makeProject({ savedAt: 'broken-date' });
    expect(getProjectTimestamp(invalidDateProj)).toBe(0);
  });
});
