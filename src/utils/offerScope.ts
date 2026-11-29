export type OfferScopeMode = 'included' | 'excluded' | 'unspecified';

export const OFFER_SCOPE_COST_ITEMS = [
  { id: 'municipalFees', label: 'Belediye ruhsat ve resmî harçları' },
  { id: 'parking', label: 'Otopark bedeli' },
  { id: 'buildingInspection', label: 'Yapı denetim bedeli' },
  { id: 'groundSurvey', label: 'Zemin etüdü ve rapor bedeli' },
  { id: 'designProjects', label: 'Mimari ve mühendislik proje bedelleri' },
  { id: 'demolition', label: 'Yıkım ve hafriyat giderleri' },
  { id: 'utilityConnections', label: 'Altyapı bağlantı ve abonelik bedelleri' },
  { id: 'soilAndShoring', label: 'Zemin iyileştirme, iksa ve kazık giderleri' },
] as const;

export type OfferScopeCostId = typeof OFFER_SCOPE_COST_ITEMS[number]['id'];

export const OFFER_SCOPE_MODE_LABELS: Record<OfferScopeMode, string> = {
  included: 'Teklife dahil',
  excluded: 'Teklif dışında',
  unspecified: 'Belirtilmedi',
};

export function buildIndexedPriceClause(index: string, intervalMonths: number): string {
  const indexLabel = index === 'tufe'
    ? 'TÜFE'
    : index === 'yi_ufe'
      ? 'Yİ-ÜFE'
      : 'TÜFE ve Yİ-ÜFE değişim oranlarının aritmetik ortalaması';
  const interval = Math.max(1, Math.round(intervalMonths || 3));
  return `Teklif bedelinin ödenmemiş kısmı, teklif/sözleşme tarihindeki baz endeks ile güncelleme tarihinden önce yayımlanan son resmî endeks karşılaştırılarak ${interval} ayda bir güncellenir. Güncellemede TÜİK tarafından yayımlanan ${indexLabel} değişim oranı esas alınır. Daha önce ödenmiş tutarlara geriye dönük fiyat farkı uygulanmaz. Endeks serisinin yayımlanmaması veya yönteminin değişmesi hâlinde taraflar uygulanacak resmî seriyi yazılı olarak belirler.`;
}
