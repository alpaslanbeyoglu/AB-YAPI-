import React, { useState } from 'react';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import { indexUrl, useMarketData } from '../hooks/useMarketData';
import {
  defaultPrice,
  priceGroups,
  suggestPrice,
  DEFAULT_URBAN_SUPPORT_REFERENCE,
  type BasePrice,
  type PriceKey,
  type LaborReference,
  type ConcreteGradeKey,
  type ReinforcementKey,
  type ConstructionMaterialPriceCatalog,
  type UrbanTransformationSupportReference,
} from '../utils/companyPrices';

const yfk = 'https://yfk.csb.gov.tr/aylik-guncel-rayic-ve-birim-fiyat-listeleri-113351';
const monthNow = () => new Date().toLocaleDateString('sv-SE', {timeZone:'Europe/Istanbul'}).slice(0,7);
const money = (value: number) => value.toLocaleString('tr-TR', {maximumFractionDigits: 2});
const input = 'rounded border border-slate-300 px-2 py-1.5 w-full text-slate-900 bg-white';

export function LiveMarketPricesBar() {
  const { profile } = useCompanyProfile();
  return <PriceEditor key={profile.companyName} />;
}
function PriceEditor() {
  const { profile, updateProfile } = useCompanyProfile();
  const market = useMarketData();
  const [key, setKey] = useState<PriceKey>('manualFlatUnitPrice');
  const [target, setTarget] = useState(monthNow);
  const [edit, setEdit] = useState<BasePrice | null>(null);
  const [notice, setNotice] = useState('');
  const defaultLabor: LaborReference = { minimumMonthlyWage: 28075.5, minimumWageType: 'net', artisanDailyPercent: 8, updatedAt: '2026-01' };
  const labor = profile.laborReference ?? defaultLabor;
  const [laborEdit, setLaborEdit] = useState<LaborReference | null>(null);
  const support = profile.urbanTransformationSupport ?? DEFAULT_URBAN_SUPPORT_REFERENCE;
  const [supportEdit, setSupportEdit] = useState<UrbanTransformationSupportReference | null>(null);
  const supportDraft = supportEdit ?? support;
  const materialPrices: ConstructionMaterialPriceCatalog = profile.constructionMaterialPrices ?? {
    concrete: {}, reinforcement: {}, month: '', source: '', updatedAt: '',
  };
  const [materialPriceEdit, setMaterialPriceEdit] = useState<ConstructionMaterialPriceCatalog | null>(null);
  const materialDraft = materialPriceEdit ?? materialPrices;
  const laborDraft = laborEdit ?? labor;
  const artisanDay = laborDraft.minimumMonthlyWage * laborDraft.artisanDailyPercent / 100;
  const saved = profile.basePrices?.[key];
  const row = edit ?? saved ?? {amount: defaultPrice(key), currency: 'TRY', month: '', source: ''};
  const offer = key in priceGroups['Teklif satış fiyatı'];
  const indexed = !offer && !(key in priceGroups['İdari giderler']);
  const proposal = indexed && row.amount > 0 ? suggestPrice(row, target, market.series) : null;
  const latest = Object.keys(market.series).sort().pop();
  function change(patch: Partial<BasePrice>) {
    setEdit({...row, ...patch});
    setNotice('');
  }
  function save(item: BasePrice) {
    if (!Number.isFinite(item.amount) || item.amount < 0 || !item.month || item.month > monthNow()) {
      setNotice('Geçerli bir fiyat ve baz ay girin.'); return;
    }
    if (item.currency === 'USD' && !market.fx) {
      setNotice('USD fiyatı kaydetmek için önce kur alınmalı.'); return;
    }
    updateProfile({basePrices: {...profile.basePrices, [key]:item}, ...(market.fx && {basePriceExchange:market.fx})});
    setEdit(null);
    setNotice('Firma baz fiyatı kaydedildi. Yeni projelerde kullanılacak.');
  }
  return <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">Firma baz fiyatları</h3>
      <button type="button" className="rounded border bg-white px-3 py-1.5" disabled={market.busy} onClick={market.refresh}>{market.busy ? 'Kontrol ediliyor…' : 'Kur ve endeksi doğrula'}</button>
    </div>
    <p className="text-xs">USD/TL · {market.fx ? market.fx.rate.toLocaleString('tr-TR',{maximumFractionDigits:4}) + ' · ' + market.fx.date : 'Kur bekleniyor'} · TCMB / Frankfurter<br/>Türkiye konut inşaat maliyet endeksi · Eurostat · Son dönem {latest ?? '—'} · {market.message}</p>
    <div className="flex gap-4 text-xs underline"><a href={yfk} target="_blank" rel="noreferrer">Bakanlık aylık rayiçleri</a><a href={indexUrl} target="_blank" rel="noreferrer">Endeks verisi</a></div>
    <div className="rounded-lg border bg-white p-3 space-y-2">
      <h4 className="font-semibold">Asgari ücret ve usta yevmiyesi</h4>
      <p className="text-xs">Başlangıç asgari ücret değeri 2026 dönemi için Çalışma Bakanlığı verisidir. Yeni resmi ücret açıklandığında güncelleyebilirsiniz.</p>
      <div className="grid gap-2 sm:grid-cols-4">
        <label>Aylık asgari ücret (TL)<input className={input} type="number" min="0" value={laborDraft.minimumMonthlyWage} onChange={e=>setLaborEdit({...laborDraft,minimumMonthlyWage:Number(e.target.value)})}/></label>
        <label>Ücret türü<select className={input} value={laborDraft.minimumWageType} onChange={e=>setLaborEdit({...laborDraft,minimumWageType:e.target.value as LaborReference['minimumWageType']})}><option value="net">Net</option><option value="gross">Brüt</option></select></label>
        <label>Usta yevmiyesi (% aylık)<input className={input} type="number" min="0" step="0.1" value={laborDraft.artisanDailyPercent} onChange={e=>setLaborEdit({...laborDraft,artisanDailyPercent:Number(e.target.value)})}/></label>
        <div className="self-end rounded bg-slate-50 p-2">Önerilen yevmiye<br/><b>{money(artisanDay)} TL / gün</b></div>
      </div>
      <button type="button" className="rounded border bg-white px-3 py-1.5" onClick={()=>{updateProfile({laborReference:{...laborDraft,updatedAt:monthNow()}});setLaborEdit(null);}}>Ücret ayarlarını kaydet</button>
      <a className="text-xs underline" href="https://www.csgb.gov.tr/poco-pages/asgari-ucret/" target="_blank" rel="noreferrer">Çalışma Bakanlığı asgari ücret kaynağı</a>
    </div>
    <div className="rounded-lg border border-indigo-200 bg-white p-3 space-y-3">
      <div>
        <h4 className="font-semibold">Kentsel dönüşüm desteği · Yarısı Bizden (İstanbul)</h4>
        <p className="mt-1 text-xs text-slate-600">İlk uygun konut ve işyeri için resmî başlangıç tutarları. Bakanlık açıklamasında ek konut için 1.750.000 TL, ek işyeri için 875.000 TL kredi imkânı ayrıca belirtiliyor; malik bazında uygunluğu doğrulayın.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-emerald-100 bg-emerald-50/40 p-3 space-y-2">
          <h5 className="text-xs font-bold text-emerald-900">Konut · bölüm başına</h5>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">Hibe (TL)<input className={input} type="number" min="0" step="25000" value={supportDraft.homeGrant} onChange={e=>setSupportEdit({...supportDraft,homeGrant:Math.max(0,e.target.valueAsNumber||0)})}/></label>
            <label className="text-xs">Kredi (TL)<input className={input} type="number" min="0" step="25000" value={supportDraft.homeCredit} onChange={e=>setSupportEdit({...supportDraft,homeCredit:Math.max(0,e.target.valueAsNumber||0)})}/></label>
          </div>
        </div>
        <div className="rounded-lg border border-amber-100 bg-amber-50/40 p-3 space-y-2">
          <h5 className="text-xs font-bold text-amber-900">Dükkân / işyeri · bölüm başına</h5>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">Hibe (TL)<input className={input} type="number" min="0" step="25000" value={supportDraft.shopGrant} onChange={e=>setSupportEdit({...supportDraft,shopGrant:Math.max(0,e.target.valueAsNumber||0)})}/></label>
            <label className="text-xs">Kredi (TL)<input className={input} type="number" min="0" step="25000" value={supportDraft.shopCredit} onChange={e=>setSupportEdit({...supportDraft,shopCredit:Math.max(0,e.target.valueAsNumber||0)})}/></label>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
        <a className="text-xs underline" href="https://csb.gov.tr/haberler/yarisi-bizden-icin-vatandaslara-riskli-yapi-kolayligi-303996" target="_blank" rel="noreferrer">Bakanlığın Yarısı Bizden açıklaması</a>
        <button type="button" className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white" onClick={()=>{updateProfile({urbanTransformationSupport:{...supportDraft,updatedAt:monthNow()}});setSupportEdit(null);setNotice('Kentsel dönüşüm tutarları kaydedildi. Yeni projelere aktarılacak; mevcut projelerin kayıtları korunur.');}}>Destek tutarlarını kaydet</button>
      </div>
    </div>
    <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-3">
      <div>
        <h4 className="font-semibold">Beton sınıfı ve donatı çeliği baz fiyatları</h4>
        <p className="mt-1 text-xs text-slate-600">Fiyatı girilmeyen sınıflar genel hazır beton/demir baz fiyatına döner. Seçilen sınıfa özel kayıt varsa yeni projede ve sınıf değiştirildiğinde o fiyat kullanılır.</p>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg border border-sky-100 bg-sky-50/30 p-3 space-y-2">
          <h5 className="text-xs font-bold text-sky-950">Hazır beton · TL/m³</h5>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['c25_30', 'C25/30'], ['c30_37', 'C30/37'], ['c35_45', 'C35/45'], ['c40_50', 'C40/50'], ['c50_60', 'C50/60'],
            ] as Array<[ConcreteGradeKey, string]>).map(([grade, label]) => (
              <label key={grade} className="text-xs">{label}
                <input className={input} type="number" min="0" step="any" value={materialDraft.concrete[grade] ?? ''}
                  placeholder={`Genel: ${money(Number(profile.basePrices?.priceConcrete?.amount ?? defaultPrice('priceConcrete')))} TL`}
                  onChange={e=>{
                    const concrete = {...materialDraft.concrete};
                    if (e.target.value === '') delete concrete[grade];
                    else concrete[grade] = Math.max(0,e.target.valueAsNumber||0);
                    setMaterialPriceEdit({...materialDraft,concrete});
                  }}/>
              </label>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-amber-100 bg-amber-50/30 p-3 space-y-2">
          <h5 className="text-xs font-bold text-amber-950">Donatı çeliği · TL/ton</h5>
          <div className="grid grid-cols-1 gap-2">
            {([
              ['s420_nervurlu', 'S420 / B450C nervürlü'], ['b500c_nervurlu', 'B500C yüksek süneklikli nervürlü'], ['hasir_celik', 'Nervürlü çelik hasır'],
            ] as Array<[ReinforcementKey, string]>).map(([steel, label]) => (
              <label key={steel} className="text-xs">{label}
                <input className={input} type="number" min="0" step="any" value={materialDraft.reinforcement[steel] ?? ''}
                  placeholder={`Genel: ${money(Number(profile.basePrices?.priceSteel?.amount ?? defaultPrice('priceSteel')))} TL`}
                  onChange={e=>{
                    const reinforcement = {...materialDraft.reinforcement};
                    if (e.target.value === '') delete reinforcement[steel];
                    else reinforcement[steel] = Math.max(0,e.target.valueAsNumber||0);
                    setMaterialPriceEdit({...materialDraft,reinforcement});
                  }}/>
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto] sm:items-end border-t pt-3">
        <label className="text-xs">Baz ay<input className={input} type="month" max={monthNow()} value={materialDraft.month} onChange={e=>setMaterialPriceEdit({...materialDraft,month:e.target.value})}/></label>
        <label className="text-xs">Kaynak / tedarikçi<input className={input} value={materialDraft.source} placeholder="Örn. Bakanlık rayici veya hazır beton tedarikçisi" onChange={e=>setMaterialPriceEdit({...materialDraft,source:e.target.value})}/></label>
        <button type="button" className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white" onClick={()=>{
          const hasSpecificPrice = Object.values(materialDraft.concrete).some(Number.isFinite) || Object.values(materialDraft.reinforcement).some(Number.isFinite);
          if (hasSpecificPrice && (!materialDraft.month || !materialDraft.source.trim())) { setNotice('Sınıfa özel fiyatları kaydetmek için baz ayı ve fiyat kaynağını girin.'); return; }
          if (materialDraft.month && materialDraft.month > monthNow()) { setNotice('Gelecek bir baz ay seçilemez.'); return; }
          updateProfile({constructionMaterialPrices:{...materialDraft,updatedAt:monthNow()}});
          setMaterialPriceEdit(null);
          setNotice('Beton sınıfı ve donatı baz fiyatları kaydedildi. Yeni projelerde kullanılacak; mevcut proje kayıtları korunur.');
        }}>Malzeme fiyatlarını kaydet</button>
      </div>
      <a className="text-xs underline" href={yfk} target="_blank" rel="noreferrer">Bakanlığın aylık rayiç ve birim fiyat listeleri</a>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label>Fiyat kalemi<select className={input} value={key} onChange={e=>{setKey(e.target.value as PriceKey);setEdit(null);setNotice('');}}>
        {Object.entries(priceGroups).map(([group, items])=><optgroup key={group} label={group}>{Object.entries(items).map(([id,label])=><option value={id} key={id}>{label}</option>)}</optgroup>)}
      </select></label>
      <label>{offer ? 'Teklif fiyatı / m²' : 'Baz birim fiyat'}<input className={input} type="number" min="0" step="any" value={Number.isFinite(row.amount) ? row.amount : ''} onChange={e=>change({amount:e.target.valueAsNumber})}/></label>
      {offer && <label>Para birimi<select className={input} value={row.currency} onChange={e=>change({currency:e.target.value as BasePrice['currency'],amount:NaN})}><option value="TRY">TL</option><option value="USD">USD</option></select></label>}
      <label>Baz fiyat ayı<input className={input} type="month" max={monthNow()} value={row.month} onChange={e=>change({month:e.target.value})}/></label>
      <label>Fiyat kaynağı<input className={input} placeholder={offer ? 'Firma satış listesi' : 'Tedarikçi veya rayiç poz no'} value={row.source} onChange={e=>change({source:e.target.value})}/></label>
    </div>
    <p className="text-xs">{!saved && !edit ? 'Başlangıç değeri. ' : ''}{offer ? 'Sıfır girildiğinde projenin fiyat hesaplama kuralı kullanılır. USD tutarı yeni projeye alınırken TL’ye çevrilir.' : 'Yeni projeye bu baz fiyat aktarılır. Mevcut projede yapılan özel fiyat girişi o projeye aittir.'}</p>
    <button type="button" className="rounded bg-indigo-600 px-3 py-2 text-white" onClick={()=>save(row)}>Baz fiyatı kaydet</button>
    {indexed && <div className="space-y-2 border-t pt-3">
      <label className="flex items-center gap-2 font-semibold">Teklif ayı <input className="rounded border px-2 py-1" type="month" value={target} onChange={e=>setTarget(e.target.value)}/></label>
      {proposal ? <><p>{row.month} → {proposal.month} · %{money((proposal.ratio-1)*100)} · Birim fark {money(proposal.amount-row.amount)} TL · <b>Öneri {money(proposal.amount)} TL</b></p>
        {proposal.month < target && <p className="text-xs">{target} için endeks henüz yok. Fark yalnızca {proposal.month} dönemine kadar hesaplandı.</p>}
        <button type="button" className="rounded border bg-white px-3 py-1.5" disabled={market.busy || !market.indexVerified} onClick={()=>save({...row,amount:proposal.amount,month:proposal.month,source:'Eurostat konut inşaat maliyet endeksi · '+row.month+' baz fiyatı '+money(row.amount)+' TL'+(row.source ? ' · '+row.source : '')})}>Öneriyi firma baz fiyatına uygula</button></> :
        <p className="text-xs">Fark önerisi için baz ayda ve sonrasında yayımlanmış endeks ile pozitif bir TL fiyatı gerekir.</p>}
      <p className="text-xs">Genel konut maliyeti değişimine dayanan bütçe tahminidir. Aynı pozun teklif ayına ait resmî rayici varsa onu kullanın.</p>
    </div>}
    {notice && <p role="status" className="text-xs font-semibold">{notice}</p>}
  </section>;
}
