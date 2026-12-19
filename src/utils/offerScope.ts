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



const OFFER_SCOPE_MODE_LABELS: Record<OfferScopeMode, string> = {
  included: 'Teklife dahil',
  excluded: 'Teklif dışında',
  unspecified: 'Belirtilmedi',
};
