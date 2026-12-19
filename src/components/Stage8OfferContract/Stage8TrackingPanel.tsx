import React,{ useState } from 'react';
import { CheckCircle2,History,Lock,Plus,Save } from 'lucide-react';
import { AppTheme,OfferMeta,ProjectParams,ProposalStatus } from '../../types';
import { formatTurkishDate } from '../../utils/customerOfferBoundary';

export const OFFER_STATUS_OPTIONS: Array<{
  value: ProposalStatus;
  label: string;
}> = [
  { value: 'draft', label: 'Taslak' },
  { value: 'in_review', label: 'İncelemede' },
  { value: 'presented', label: 'Sunuldu' },
  { value: 'accepted', label: 'Kabul Edildi' },
  { value: 'rejected', label: 'Reddedildi' },
  { value: 'contracted', label: 'Sözleşmeli' },
  { value: 'active_site', label: 'Aktif Şantiye' },
  { value: 'archived', label: 'Arşivlendi' },
];

interface Stage8TrackingPanelProps {
  params: ProjectParams;
  offerMeta: OfferMeta;
  currentStatus: ProposalStatus;
  theme: AppTheme;
  statusFeedback: string | null;
  versionSavedNotice: string | null;
  onChangeValidityDays: (days: number) => void;
  onChangeStatus: (status: ProposalStatus) => void;
  onCreateVersion: (note: string) => void;
  onUpdateInternalNotes: (notes: string) => void;
  onSaveOffer: () => void;
  onNavigateToSurec?: () => void;
}

export const Stage8TrackingPanel: React.FC<Stage8TrackingPanelProps> = ({
  offerMeta,
  currentStatus,
  theme,
  statusFeedback,
  versionSavedNotice,
  onChangeValidityDays,
  onChangeStatus,
  onCreateVersion,
  onUpdateInternalNotes,
  onSaveOffer,
  onNavigateToSurec,
}) => {
  const [versionNote, setVersionNote] = useState('');

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const surfaceCls = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : isGray
    ? 'bg-white border-stone-300 text-zinc-900'
    : 'bg-white border-stone-200/90 text-zinc-900 arch-card';

  const dividerCls = isDark ? 'border-slate-800' : isGray ? 'border-stone-300' : 'border-stone-200/80';
  const headingCls = isDark ? 'text-slate-100' : 'text-zinc-900';
  const mutedCls = isDark ? 'text-slate-400' : 'text-stone-500';
  const labelCls = isDark ? 'text-slate-300' : 'text-zinc-700';

  const inputCls = isDark
    ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-amber-400'
    : 'bg-white border-stone-300 text-zinc-900 placeholder:text-stone-400 focus:border-zinc-900';

  const versions = offerMeta.versions || [];
  const statusHistory = offerMeta.statusHistory || [];

  const handleSaveSnapshot = () => {
    onCreateVersion(versionNote.trim());
    setVersionNote('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Sol Sütun: Durum ve Geçerlilik */}
      <section className={`lg:col-span-5 rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div>
          <h3 className={`text-sm font-bold ${headingCls}`}>Teklif Durumu ve Geçerlilik</h3>
          <p className={`text-xs mt-0.5 ${mutedCls}`}>
            Müşteri görüşme aşamasını ve teklifin geçerlilik tarihini yönetin.
          </p>
        </div>

        <dl className={`grid grid-cols-2 gap-4 py-3 border-y ${dividerCls} text-xs`}>
          <div>
            <dt className={mutedCls}>Teklif Numarası</dt>
            <dd className={`font-mono tabular-nums font-semibold mt-0.5 ${headingCls}`}>
              {offerMeta.proposalNumber}
            </dd>
          </div>
          <div>
            <dt className={mutedCls}>Aktif Sürüm</dt>
            <dd className={`font-mono tabular-nums font-semibold mt-0.5 ${headingCls}`}>
              v{offerMeta.currentVersion || 1}
            </dd>
          </div>
          <div>
            <dt className={mutedCls}>Oluşturma Tarihi</dt>
            <dd className={`font-mono tabular-nums mt-0.5 ${headingCls}`}>
              {formatTurkishDate(offerMeta.createdAt)}
            </dd>
          </div>
          <div>
            <dt className={mutedCls}>Son Geçerlilik</dt>
            <dd className={`font-mono tabular-nums font-semibold mt-0.5 ${headingCls}`}>
              {formatTurkishDate(offerMeta.validUntil)}
            </dd>
          </div>
        </dl>

        {/* Geçerlilik Süresi */}
        <div>
          <label htmlFor="stage8ValidityDays" className={`block text-xs font-semibold mb-1.5 ${labelCls}`}>
            Teklif Geçerlilik Süresi (Gün)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="stage8ValidityDays"
              type="number"
              min={1}
              max={365}
              value={offerMeta.validityDays || 30}
              onChange={(e) =>
                onChangeValidityDays(Math.max(1, Math.min(365, Number(e.target.value) || 30)))
              }
              className={`w-28 min-h-10 rounded-xl border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
            />
            <div className="flex items-center gap-1.5">
              {[15, 30, 45, 60].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChangeValidityDays(d)}
                  className={`min-h-9 px-2.5 rounded-xl border text-xs font-mono tabular-nums font-semibold cursor-pointer transition-colors ${
                    offerMeta.validityDays === d
                      ? isDark
                        ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                        : 'bg-zinc-900 text-white border-zinc-900'
                      : isDark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-stone-300 text-zinc-600 hover:bg-stone-50'
                  }`}
                >
                  {d}g
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Durum Seçimi */}
        <div className="space-y-2">
          <span className={`block text-xs font-semibold ${labelCls}`}>Teklif Yaşam Döngüsü Durumu</span>
          <div className="grid grid-cols-2 gap-2">
            {OFFER_STATUS_OPTIONS.map((opt) => {
              const active = currentStatus === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeStatus(opt.value)}
                  className={`min-h-10 px-3 rounded-xl border text-xs font-semibold text-left whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? isDark
                        ? 'bg-amber-400 text-zinc-950 border-amber-400'
                        : 'bg-zinc-900 text-white border-zinc-900'
                      : isDark
                      ? 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                      : 'bg-white border-stone-300 text-zinc-700 hover:bg-stone-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {statusFeedback && (
            <p role="status" className={`text-xs font-medium flex items-center gap-1.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span>{statusFeedback}</span>
            </p>
          )}
        </div>

        {/* Arşive Kaydet ve Şantiye Geçişi */}
        <div className={`pt-4 border-t ${dividerCls} flex flex-wrap gap-2`}>
          <button
            type="button"
            onClick={onSaveOffer}
            className={`flex-1 min-h-10 inline-flex items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
              isDark
                ? 'bg-zinc-100 hover:bg-white text-zinc-950'
                : 'bg-zinc-900 hover:bg-zinc-800 text-white'
            }`}
          >
            <Save className="size-4 shrink-0" />
            <span>Teklifi Arşive Kaydet</span>
          </button>
          {onNavigateToSurec && (
            <button
              type="button"
              onClick={onNavigateToSurec}
              className={`min-h-10 inline-flex items-center justify-center rounded-xl border px-4 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-stone-300 bg-white text-zinc-800 hover:bg-stone-50'
              }`}
            >
              Şantiye Yönetimine Geç
            </button>
          )}
        </div>
      </section>

      {/* Sağ Sütun: Sürüm Geçmişi, Durum Geçmişi ve Firma İçi Notlar */}
      <div className="lg:col-span-7 space-y-5">
        {/* Teklif Sürümleri */}
        <section className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${surfaceCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className={`text-sm font-bold ${headingCls}`}>
                Teklif Sürümleri ({versions.length})
              </h3>
              <p className={`text-xs mt-0.5 ${mutedCls}`}>
                Revizyon öncesi anlık teklif kaydı oluşturarak fiyat ve kapsam geçmişini saklayın.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={versionNote}
              onChange={(e) => setVersionNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveSnapshot();
                }
              }}
              placeholder="Revizyon notu (örn: Malik toplantısı sonrası taksit planı güncellendi)..."
              aria-label="Yeni sürüm açıklama notu"
              className={`flex-1 min-h-10 rounded-xl border px-3 text-xs focus:outline-none ${inputCls}`}
            />
            <button
              type="button"
              onClick={handleSaveSnapshot}
              className={`min-h-10 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isDark
                  ? 'bg-zinc-100 hover:bg-white text-zinc-950'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-white'
              }`}
            >
              <Plus className="size-4" />
              <span>Yeni Sürüm Kaydet</span>
            </button>
          </div>

          {versionSavedNotice && (
            <p role="status" className={`text-xs font-medium ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
              {versionSavedNotice}
            </p>
          )}

          {versions.length === 0 ? (
            <div className={`rounded-xl border border-dashed p-5 text-center text-xs ${dividerCls} ${mutedCls}`}>
              Henüz kayıtlı sürüm yok. İlk revizyon kaydını yukarıdan oluşturabilirsiniz.
            </div>
          ) : (
            <div className={`overflow-x-auto rounded-xl border ${dividerCls}`}>
              <table className="w-full text-left text-xs border-collapse">
                <thead className={isDark ? 'bg-slate-950 text-slate-300' : 'bg-slate-50 text-slate-600'}>
                  <tr>
                    <th className={`px-3 py-2.5 font-semibold border-b ${dividerCls}`}>Sürüm</th>
                    <th className={`px-3 py-2.5 font-semibold border-b ${dividerCls}`}>Tarih</th>
                    <th className={`px-3 py-2.5 font-semibold border-b ${dividerCls}`}>Açıklama</th>
                    <th className={`px-3 py-2.5 font-semibold border-b text-right ${dividerCls}`}>Teklif Bedeli</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                  {[...versions].reverse().map((ver) => (
                    <tr key={`${ver.version}-${ver.createdAt}`}>
                      <td className="px-3 py-2.5 font-mono tabular-nums font-semibold">v{ver.version}</td>
                      <td className={`px-3 py-2.5 font-mono tabular-nums ${mutedCls}`}>
                        {formatTurkishDate(ver.createdAt)}
                      </td>
                      <td className="px-3 py-2.5">{ver.summaryNote || 'Revizyon kaydı'}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums font-semibold text-right">
                        {Math.round(ver.grandTotal || 0).toLocaleString('tr-TR')} TL
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Durum Geçmişi */}
        {statusHistory.length > 0 && (
          <section className={`rounded-2xl border p-5 sm:p-6 space-y-3 ${surfaceCls}`}>
            <h3 className={`text-sm font-semibold flex items-center gap-2 ${headingCls}`}>
              <History className="size-4 text-slate-400" aria-hidden="true" />
              <span>Durum Geçmişi</span>
            </h3>
            <ul className={`divide-y text-xs ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
              {[...statusHistory].reverse().slice(0, 8).map((entry, i) => {
                const lbl = OFFER_STATUS_OPTIONS.find((o) => o.value === entry.toStatus)?.label || entry.toStatus;
                return (
                  <li key={i} className="py-2 flex items-center justify-between gap-3">
                    <span className="font-medium">{lbl}</span>
                    <span className={`font-mono tabular-nums ${mutedCls}`}>
                      {formatTurkishDate(entry.changedAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Yalnızca Şirket İçi Notlar */}
        <section className={`rounded-2xl border p-5 sm:p-6 space-y-3 ${surfaceCls}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className={`text-sm font-semibold flex items-center gap-2 ${headingCls}`}>
                <Lock className="size-4 text-slate-400" aria-hidden="true" />
                <span>Firma İçi Takip Notları</span>
              </h3>
              <p className={`text-xs mt-0.5 ${mutedCls}`}>
                Pazarlık tabanı, malik talepleri ve iç hatırlatmalar · Müşteri belgesine ve WhatsApp çıktısına aktarılmaz.
              </p>
            </div>
          </div>
          <textarea
            rows={4}
            value={offerMeta.internalNotes || ''}
            onChange={(e) => onUpdateInternalNotes(e.target.value)}
            placeholder="Örn: Daire 3 maliki peşinatı iki taksitte ödemek istiyor, toplantıda görüşülecek..."
            aria-label="Firma içi gizli takip notları"
            className={`w-full rounded-lg border px-3 py-2.5 text-xs leading-relaxed focus:outline-none ${inputCls}`}
          />
        </section>
      </div>
    </div>
  );
};
