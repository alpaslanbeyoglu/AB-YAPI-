import React,{ useState } from 'react';
import { Building2 } from 'lucide-react';
import { useCompanyProfile } from '../context/CompanyProfileContext';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'full' | 'icon' | 'compact';
  theme?: 'light' | 'gray' | 'dark';
  className?: string;
  customLogo?: string;
  customName?: string;
  customSlogan?: string;
  customTagline?: string;
}

export const Logo: React.FC<LogoProps> = ({
  size = 'md',
  variant = 'full',
  theme = 'light',
  className = '',
  customLogo,
  customName,
  customSlogan,
  customTagline,
}) => {
  const { profile } = useCompanyProfile();
  const [imageError, setImageError] = useState(false);

  // Single source of truth from Company Profile
  const activeLogo = customLogo !== undefined ? customLogo : profile?.logoBase64;
  const activeName = customName || profile?.companyName || 'AB YAPI';
  const activeSlogan = customSlogan || profile?.slogan || 'Güvene Yükselen Yapılar';
  const activeTagline = customTagline || profile?.tagline || 'Kentsel Dönüşüm & Danışmanlık';

  // Extract initials dynamically from company name (e.g. "AB YAPI" -> "AY" or "AB")
  const getInitials = (name: string) => {
    if (!name) return 'AY';
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 1) {
      return words[0].substring(0, 2).toUpperCase();
    }
    return (words[0][0] + (words[1] ? words[1][0] : '')).toUpperCase();
  };

  const initials = getInitials(activeName);

  // Responsive dimensions
  const sizeMap = {
    sm: { box: 'w-8 h-8', text: 'text-xs', icon: 'w-4 h-4', title: 'text-sm font-black', slogan: 'text-[9px]' },
    md: { box: 'w-9 h-9 sm:w-10 sm:h-10', text: 'text-sm', icon: 'w-5 h-5', title: 'text-base sm:text-lg font-black', slogan: 'text-[10px]' },
    lg: { box: 'w-12 h-12 sm:w-14 sm:h-14', text: 'text-base sm:text-lg font-black', icon: 'w-6 h-6', title: 'text-xl sm:text-2xl font-black', slogan: 'text-xs' },
    xl: { box: 'w-16 h-16 sm:w-20 sm:h-20', text: 'text-xl sm:text-2xl font-black', icon: 'w-8 h-8', title: 'text-2xl sm:text-3xl font-black', slogan: 'text-sm' },
  };

  const currentSize = sizeMap[size] || sizeMap.md;
  const isGray = theme === 'gray';
  const isDark = theme === 'dark';

  // Fallback badge when no logo is uploaded in company profile
  const fallbackBadge = (
    <div
      className={`${currentSize.box} shrink-0 rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-800 text-white font-black flex items-center justify-center shadow-xs border border-amber-500/30 select-none`}
    >
      {initials ? (
        <span className={`${currentSize.text} tracking-wider font-mono text-amber-400`}>{initials}</span>
      ) : (
        <Building2 className={`${currentSize.icon} text-amber-400`} />
      )}
    </div>
  );

  const markGraphic = activeLogo && !imageError ? (
    <div className={`${currentSize.box} shrink-0 flex items-center justify-center overflow-hidden rounded-xl bg-white/5`}>
      <img
        src={activeLogo}
        alt={activeName}
        onError={() => setImageError(true)}
        className="w-full h-full object-contain drop-shadow-xs"
        referrerPolicy="no-referrer"
      />
    </div>
  ) : (
    fallbackBadge
  );

  if (variant === 'icon') {
    return (
      <div className={`inline-flex items-center justify-center shrink-0 ${className}`}>
        {markGraphic}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center gap-2.5 min-w-0 max-w-full overflow-hidden ${className}`}>
        {markGraphic}
        <div className="leading-tight min-w-0 flex-1 overflow-hidden">
          <span
            className={`block truncate font-black tracking-tight ${
              size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base'
            } ${isDark ? 'text-white' : 'text-zinc-900'}`}
          >
            {activeName}
          </span>
          {activeTagline && (
            <span
              className={`block truncate font-semibold text-[9px] tracking-wider uppercase ${
                isDark ? 'text-amber-400/90' : 'text-amber-700'
              }`}
            >
              {activeTagline}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Full Variant with Motto / Slogan
  return (
    <div className={`inline-flex items-center gap-2.5 sm:gap-3 min-w-0 max-w-full overflow-hidden ${className}`}>
      {markGraphic}
      <div className="flex flex-col justify-center leading-tight min-w-0 flex-1 overflow-hidden">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span
            className={`font-black tracking-tight truncate ${currentSize.title} ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            {activeName}
          </span>
          {activeTagline && (
            <span
              className={`hidden md:inline-block px-2 py-0.5 text-[9px] font-semibold rounded-full border truncate max-w-[200px] ${
                isDark
                  ? 'bg-zinc-800/80 text-zinc-300 border-zinc-700'
                  : isGray
                  ? 'bg-white/80 text-slate-800 border-slate-300'
                  : 'bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              {activeTagline}
            </span>
          )}
        </div>
        {activeSlogan && (
          <span
            className={`hidden sm:block font-mono ${currentSize.slogan} tracking-[0.12em] uppercase font-bold mt-0.5 truncate max-w-[240px] md:max-w-[340px] lg:max-w-none ${
              isDark ? 'text-indigo-400' : 'text-indigo-600'
            }`}
          >
            {activeSlogan}
          </span>
        )}
      </div>
    </div>
  );
};
