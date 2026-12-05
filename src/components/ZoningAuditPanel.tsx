import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Landmark,
} from 'lucide-react';
import { AppTheme, BuildingModelParams, ProjectParams } from '../types';
import { evaluateZoningAudit } from '../utils/zoningAudit';

interface ZoningAuditPanelProps {
  params: ProjectParams | BuildingModelParams;
  theme?: AppTheme;
  defaultExpanded?: boolean;
}

export const ZoningAuditPanel: React.FC<ZoningAuditPanelProps> = ({
  params,
  theme = 'light',
  defaultExpanded = false,
}) => {
  const [isPanelCollapsed, setIsPanelCollapsed] = useState<boolean>(!defaultExpanded);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  const report = useMemo(() => evaluateZoningAudit(params), [params]);

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const cardBg = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-white border-slate-200';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const sectionBg = isDark
    ? 'border-slate-800 bg-slate-950/50 hover:bg-slate-800/60'
    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50';
  const sectionBodyBg = isDark
    ? 'bg-slate-900 border-slate-800'
    : 'bg-white border-slate-200';
  const dividerClass = isDark ? 'border-slate-800' : isGray ? 'border-slate-300' : 'border-slate-200';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const { istanbulContext } = report;

  return (
    <div className={`border rounded-2xl p-4 sm:p-5 ${cardBg} ${isPanelCollapsed ? '' : 'space-y-4'}`}>
      {/* Başlık (Paneli açıp kapatır) */}
      <button
        type="button"
        aria-expanded={!isPanelCollapsed}
        onClick={() => setIsPanelCollapsed((prev) => !prev)}
        className={`w-full min-h-11 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left cursor-pointer group rounded-xl ${focusRingClass}`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`p-2.5 rounded-xl border shrink-0 transition-colors ${
              isDark
                ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300 group-hover:bg-indigo-500/20'
                : 'bg-indigo-50 border-indigo-200 text-indigo-600 group-hover:bg-indigo-100'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className={`text-sm sm:text-base font-bold leading-snug ${textTitle}`}>
              İmar ve Yapı Mevzuatı Otomatik Uyum Denetimi
            </h3>
            <p className={`text-xs mt-0.5 leading-relaxed ${textMuted}`}>
              Planlı Alanlar & İstanbul İmar Yönetmeliği, Fatih I-43 Plan Notu, Yangın, Sığınak ve 2025/2026 Güncel Kararları
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
          <div className="text-right tabular-nums">
            <span className={`text-[11px] uppercase font-semibold block ${textMuted}`}>
              Uyum Skoru
            </span>
            <span
              className={`text-lg font-black font-mono ${
                report.score >= 90
                  ? isDark
                    ? 'text-emerald-400'
                    : 'text-emerald-600'
                  : report.score >= 70
                  ? isDark
                    ? 'text-amber-400'
                    : 'text-amber-600'
                  : isDark
                  ? 'text-rose-400'
                  : 'text-rose-600'
              }`}
            >
              %{report.score}
            </span>
          </div>
          <div
            className={`min-h-9 min-w-9 flex items-center justify-center rounded-xl border transition-colors ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-300 group-hover:bg-slate-700'
                : 'bg-slate-100 border-slate-200 text-slate-600 group-hover:bg-slate-200'
            }`}
          >
            {isPanelCollapsed ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </div>
        </div>
      </button>

      {/* Genişletilmiş İçerik */}
      {!isPanelCollapsed && (
        <div className={`space-y-4 pt-3 border-t ${dividerClass}`}>
          {/* Aktif İstanbul / Özel Bölge Özet Şeridi */}
          {(istanbulContext.isFatihDistrict ||
            istanbulContext.isBosphorusZone ||
            istanbulContext.hasIndependentAttic ||
            istanbulContext.isNarrowParcel) && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                istanbulContext.isEminonuExcludedZone ||
                istanbulContext.isBosphorusZone ||
                istanbulContext.hasIndependentAttic
                  ? isDark
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                  : isDark
                  ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-200'
                  : 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
              }`}
            >
              <Landmark className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1 leading-relaxed">
                <strong className="block font-bold">Aktif İstanbul Mevzuat Bağlamı</strong>
                <p>
                  {[
                    istanbulContext.isEminonuExcludedZone
                      ? 'Eski Eminönü / 1.–2. Derece Koruma bandı (I-43 kapsam dışı riski)'
                      : istanbulContext.isFatihDistrict
                      ? 'Fatih 3. Derece Koruma Bölgesi (I-43 müktesep hak plan notu aktif)'
                      : null,
                    istanbulContext.isBosphorusZone
                      ? '2960 sayılı Boğaziçi Kanunu koruma bölgesi kısıtı'
                      : null,
                    istanbulContext.hasIndependentAttic
                      ? 'Çatı katı bağımsız daire seçili (İBB 2025 notu Şubat 2026 yargı kararıyla iptal edildi)'
                      : null,
                    istanbulContext.isNarrowParcel
                      ? '500 m² altı dar parsel (%25 ruhsat otopark harcı ve kuyu temel/iksa kontrolü)'
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
          )}

          {/* Özet Metrik Satırı */}
          <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums ${textMuted}`}>
            <span>
              Uyumlu: <strong className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>{report.passCount}</strong>
            </span>
            <span>
              Kontrol / Uyarı:{' '}
              <strong className={report.warnCount > 0 ? (isDark ? 'text-amber-400' : 'text-amber-700') : textTitle}>
                {report.warnCount}
              </strong>
            </span>
            {report.infoCount > 0 && (
              <span>
                Referans: <strong className={textTitle}>{report.infoCount}</strong>
              </span>
            )}
          </div>

          {/* Denetim Maddeleri */}
          <div className="space-y-2.5">
            {report.sections.map((sec) => {
              const isOpen = expandedSection === sec.id;
              return (
                <div
                  key={sec.id}
                  className={`border rounded-xl overflow-hidden transition-colors ${sectionBg}`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedSection(isOpen ? null : sec.id)}
                    className={`w-full min-h-12 p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer ${focusRingClass}`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {sec.status === 'PASS' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : sec.status === 'WARN' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <h4 className={`text-xs sm:text-sm font-bold leading-snug ${textTitle}`}>
                          {sec.number}. {sec.title}
                        </h4>
                        <p className={`text-xs mt-0.5 leading-snug ${textMuted}`}>
                          {sec.summary}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                          sec.status === 'PASS'
                            ? isDark
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : sec.status === 'WARN'
                            ? isDark
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                            : isDark
                            ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                            : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        }`}
                      >
                        {sec.badgeLabel}
                      </span>
                      {isOpen ? (
                        <ChevronUp className={`w-4 h-4 ${textMuted}`} />
                      ) : (
                        <ChevronDown className={`w-4 h-4 ${textMuted}`} />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className={`p-3.5 border-t space-y-2 text-xs ${sectionBodyBg}`}>
                      {sec.content.map((item, idx) => (
                        <div
                          key={idx}
                          className={`flex flex-col sm:flex-row sm:items-start justify-between gap-1 py-1.5 border-b last:border-none ${
                            isDark ? 'border-slate-800' : 'border-slate-100'
                          }`}
                        >
                          <span
                            className={`font-semibold sm:w-1/3 shrink-0 ${
                              isDark ? 'text-slate-200' : 'text-slate-700'
                            }`}
                          >
                            {item.label}:
                          </span>
                          <span
                            className={`sm:w-2/3 leading-relaxed ${
                              isDark ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            {item.val}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Mevzuat Notu */}
          <div
            className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs leading-relaxed ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <Info className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
            <p>
              <strong>Mimari & Hukuki Not:</strong> Bu ön denetim; Planlı Alanlar ve İstanbul İmar Yönetmeliği, Fatih I-43 plan notu, TS 9111, TS EN 81-70, Sığınak ve Yangın Yönetmeliği esaslarına göre hesaplanır. Kesin ruhsat öncesi ilgili ilçe belediyesinden güncel 1/1000 imar durumu (çap) ve plan notu teyidi alınmalıdır.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
