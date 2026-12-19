import React from 'react';
import { Settings2 } from 'lucide-react';
import { Logo } from './Logo';
import { APP_VERSION_DETAIL, APP_VERSION_LABEL } from '../config/appVersion';
import { AppTheme } from '../types';
import { useFirebaseSync } from '../context/FirebaseSyncContext';

interface HeaderProps {
  theme?: AppTheme;
  onOpenPageSettings?: () => void;
}

export const Header: React.FC<HeaderProps> = React.memo(({
  theme = 'light',
  onOpenPageSettings,
}) => {
  const isGray = theme === 'gray';
  const isDark = theme === 'dark';
  const { user } = useFirebaseSync();

  return (
    <header
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
      className={`block md:hidden backdrop-blur-md border-b transition-colors duration-200 w-full max-w-full ${
        isDark
          ? 'bg-slate-900/95 border-slate-800 text-slate-100'
          : isGray
          ? 'bg-slate-100/95 border-slate-300 text-slate-800'
          : 'bg-white/95 border-stone-200 text-zinc-900'
      }`}
    >
      <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="shrink-0 flex items-center gap-2 min-w-0">
          <Logo size="sm" variant="compact" theme={theme} />
          <span
            title={`Sürüm ${APP_VERSION_DETAIL}`}
            className={`px-1.5 py-0.5 rounded-md border text-[10px] font-mono font-semibold tabular-nums shrink-0 ${
              isDark
                ? 'bg-slate-800/90 border-slate-700 text-amber-300'
                : 'bg-stone-100 border-stone-200 text-zinc-600'
            }`}
          >
            {APP_VERSION_LABEL}
          </span>
        </div>

        {onOpenPageSettings && (
          <button
            type="button"
            onClick={onOpenPageSettings}
            aria-label="Sayfa Ayarları"
            title="Sayfa Ayarları"
            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : isGray
                ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {user?.photoURL && (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Kullanıcı'}
                className="w-5 h-5 rounded-full object-cover shrink-0"
                referrerPolicy="no-referrer"
              />
            )}
            <Settings2 className="w-4 h-4 shrink-0" />
            <span>Sayfa Ayarları</span>
          </button>
        )}
      </div>
    </header>
  );
});

Header.displayName = 'Header';
