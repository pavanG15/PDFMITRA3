import React, { useState } from 'react';
import { usePremiumBilling } from '../utils/billing';
import { useLanguage } from '../i18n';
import { AdRemovalModal } from './AdRemovalModal';

interface RemoveAdsCardProps {
  /** Use 'dark' inside always-dark modal success screens (e.g. Merge, Split) */
  surface?: 'adaptive' | 'dark';
  className?: string;
}

/**
 * Small, non-intrusive card shown after a PDF is created.
 * - Completely hidden when isAdFree (either lifetime or temporary 6-hour ad-free) is true.
 * - Tapping opens the dual-option modal (1. Lifetime Premium or 2. 6 Hours Ad-Free via Rewarded Ad).
 */
export const RemoveAdsCard: React.FC<RemoveAdsCardProps> = ({
  surface = 'adaptive',
  className = '',
}) => {
  const { isAdFree, price } = usePremiumBilling();
  const { t } = useLanguage();
  const [modalOpen, setModalOpen] = useState(false);

  // If user has lifetime premium OR 6-hour temporary pass, hide completely
  if (isAdFree) {
    return null;
  }

  const label = price
    ? `${t('noAdsForever')} · ${price}`
    : t('noAdsForever');

  const isDarkSurface = surface === 'dark';

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className={`w-full max-w-md mx-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors active:scale-[0.99] cursor-pointer ${
          isDarkSurface
            ? 'bg-slate-900/95 hover:bg-slate-800/95 border-amber-500/30 text-slate-100 shadow-sm shadow-amber-500/5'
            : 'bg-gradient-to-r from-amber-50/70 to-orange-50/50 hover:from-amber-100/70 hover:to-orange-100/60 dark:from-slate-900/90 dark:to-slate-900/70 dark:hover:bg-slate-800/80 border-amber-200 dark:border-amber-500/30 text-slate-800 dark:text-slate-100 shadow-sm'
        } ${className}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isDarkSurface
                ? 'bg-amber-500/20 text-amber-400'
                : 'bg-amber-500/15 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
            }`}
          >
            <i className="fas fa-crown text-xs"></i>
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold leading-snug flex items-center gap-1.5">
              <span>{t('chooseAdFreeTitle')}</span>
              <span className="text-[10px] uppercase tracking-wider font-extrabold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                PRO / FREE
              </span>
            </div>
            <div
              className={`text-xs leading-snug truncate ${
                isDarkSurface
                  ? 'text-slate-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </div>
          </div>
        </div>

        <span
          className={`text-xs font-bold px-3 py-1.5 rounded-lg shrink-0 flex items-center gap-1.5 ${
            isDarkSurface
              ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-xs'
              : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-xs'
          }`}
        >
          <i className="fas fa-crown text-[10px] text-amber-200"></i>
          <span>{price || t('removeAdsPro')}</span>
        </span>
      </button>

      <AdRemovalModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
};

export default RemoveAdsCard;
