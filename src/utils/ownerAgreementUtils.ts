import type { ProjectParams, FlatItem } from '../types';
import { resolveEffectiveLandownerShares } from './landownerRegistryEngine';
import { syncFlatLandSharesFromLandowners } from './workflowConsistencyUtils';

// Bölüm devri yalnızca normal konutlarda uygulanır. Kimlik, ödeme ve destekler devredilmez.
export function splitOwnerUnitForContractor(params: ProjectParams, flatId: number, requestedArea: number): Partial<ProjectParams> {
  const flats = params.flats || [];
  const flat = flats.find(f => f.id === flatId);
  const owners = params.landowners || [];
  const contractorIds = new Set(params.contractorFlatIds || []);
  const area = Math.round(requestedArea * 100) / 100;
  if (!flat || !flat.ownerId || !owners.some(o => o.id === flat.ownerId) || flat.isContractorShare || contractorIds.has(flat.id) || (flat.flatType && flat.flatType !== 'standard') || flat.hasBasementAnnex || flat.floorNumber === undefined || !Number.isFinite(area) || area <= 0 || area >= flat.area) {
    throw new Error('Normal daire seçin; devredilecek alan sıfırdan büyük ve daire alanından küçük olmalı.');
  }
  const id = flats.length + 1;
  if (flats.some(f => f.id === id) || flats.some(f => f.id < 1 || f.id > flats.length)) throw new Error('Bölüm numaraları sıralı değil; önce tahsisi kontrol edin.');
  const shares = resolveEffectiveLandownerShares(owners, params.totalLandShareDenominator);
  const nextOwners = owners.map(o => ({...o, originalSharePercent: o.originalSharePercent ?? shares.sharePercentByOwnerId.get(o.id) ?? 0 }));
  const originalNum = Math.max(0, flat.landShareNumerator || 0);
  const transferredNum = Math.round(originalNum * area / flat.area);
  const contractor: FlatItem = {
    id, name: 'Müteahhit', tc: '', area, floorNumber: flat.floorNumber, flatType: 'standard',
    isContractorShare: true, downPayment: 0, useGrant: false, useCredit: false, useTransformationCredit: false,
    transferredFromOwnerId: flat.ownerId, landShareNumerator: transferredNum, landShareDenominator: flat.landShareDenominator,
    description: 'Malikten devredilen yeni bölüm',
  };
  const nextFlats = [...flats.map(f => f.id === flatId ? {...f, area: Math.round((f.area - area)*100)/100, landShareNumerator: originalNum - transferredNum} : f), contractor];
  contractorIds.add(id);
  const synced = syncFlatLandSharesFromLandowners({flats: nextFlats, contractorFlatIds: [...contractorIds], totalLandShareDenominator: params.totalLandShareDenominator}, nextOwners);
  return {customUnitLayout:true, flatCount: nextFlats.length, flats: synced.flats, landowners: synced.landowners, contractorFlatIds:[...contractorIds], ownerDistributionMode:'manual'};
}
