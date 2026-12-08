import React, { useState } from 'react';
import { usePremiumBilling, grantSimulated6HourPass } from '../utils/billing';
import { useLanguage } from '../i18n';

interface AdRemovalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AdRemovalModal: React.FC<AdRemovalModalProps> = ({ isOpen, onClose }) => {
  const {
    isPremium,
    isTempAdFree,
    isAdFree,
    price,
    buyRemoveAds,
    watchRewardedAd,
    billingAvailable,
    resetStatus,
  } = usePremiumBilling();
  const { t } = useLanguage();
  const [isWatchingAd, setIsWatchingAd] = useState(false);
  const [adCountdown, setAdCountdown] = useState(3);

  if (!isOpen) return null;

  const handleWatchAdClick = () => {
    if (billingAvailable) {
      // Inside Android WebView: triggers native AdMob Rewarded Video Ad via AndroidBilling.watchRewardedAd()
      watchRewardedAd();
      onClose();
    } else {
      // Browser preview test mode: simulated 3-second video ad experience
      setIsWatchingAd(true);
      setAdCountdown(3);
      const interval = window.setInterval(() => {
        setAdCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            grantSimulated6HourPass();
            setIsWatchingAd(false);
            onClose();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
  };

  const handleBuyClick = () => {
    buyRemoveAds();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-removal-modal-title"
      className="fixed inset-0 z-[100000] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 pb-[max(20px,env(safe-area-inset-bottom,20px))] sm:pb-6 relative overflow-hidden max-h-[92vh] overflow-y-auto animate-in slide-in-from-bottom-8 sm:slide-in-from-bottom-0 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Pull/Grab Handle */}
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" aria-hidden="true" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer"
        >
          <i className="fas fa-xmark text-sm"></i>
        </button>

        {isWatchingAd ? (
          /* Simulated Video Ad Screen for Browser Preview */
          <div className="py-8 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-500 flex items-center justify-center animate-pulse">
              <i className="fas fa-play text-2xl"></i>
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Playing Rewarded Video Ad...
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Reward unlocks in <span className="font-bold text-amber-600 dark:text-amber-400">{adCountdown}s</span>
            </p>
            <div className="w-48 mx-auto h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all duration-1000 ease-linear"
                style={{ width: `${((3 - adCountdown) / 3) * 100}%` }}
              ></div>
            </div>
          </div>
        ) : isAdFree ? (
          /* Already Ad-Free Message */
          <div className="text-center py-4 space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <i className="fas fa-crown text-2xl"></i>
            </div>
            <div>
              <h3
                id="ad-removal-modal-title"
                className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400"
              >
                {isPremium ? t('premiumActive') : t('adFreeActive')}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                {isPremium
                  ? t('noAdsForever')
                  : 'Your 6-hour temporary ad-free pass is active. Enjoy uninterrupted use!'}
              </p>
            </div>

            {/* If temp ad-free is active, still offer Lifetime Pro upgrade */}
            {!isPremium && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-left">
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/20">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
                      Want permanent ad-free?
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {t('noAdsForever')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleBuyClick}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    {price || t('removeAdsPro')}
                  </button>
                </div>
              </div>
            )}

            <div className="pt-2 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          /* Normal Dual-Option Selection Screen */
          <div className="space-y-5">
            <div className="text-center pt-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-400 text-white flex items-center justify-center shadow-md shadow-amber-500/20 mb-3">
                <i className="fas fa-crown text-xl"></i>
              </div>
              <h2
                id="ad-removal-modal-title"
                className="text-xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                {t('chooseAdFreeTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                {t('chooseAdFreeSubtitle')}
              </p>
            </div>

            <div className="space-y-3">
              {/* Option 1: Temporary 6-Hour Pass (Watch Ad) */}
              <div className="p-4 rounded-2xl border-2 border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 relative overflow-hidden transition-all hover:border-emerald-500/50">
                <div className="flex items-start justify-between gap-3 mb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <i className="fas fa-video text-xs"></i>
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{t('tempAdFreeTitle')}</span>
                        <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                          {t('freeBadge')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 mb-3 leading-relaxed">
                  {t('tempAdFreeDesc')}
                </p>

                <button
                  type="button"
                  onClick={handleWatchAdClick}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs shadow-emerald-600/20 cursor-pointer transition-all"
                >
                  <i className="fas fa-play text-xs"></i>
                  <span>{t('watchAdAction')}</span>
                </button>
              </div>

              {/* Divider with 'or' */}
              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 dark:border-slate-800 w-full"></div>
                <span className="bg-white dark:bg-slate-900 px-3 text-xs text-slate-400 uppercase tracking-widest font-semibold absolute">
                  {t('orDivider')}
                </span>
              </div>

              {/* Option 2: Lifetime Premium (Google Play Billing) */}
              <div className="p-4 rounded-2xl border-2 border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 relative overflow-hidden transition-all hover:border-amber-500/50">
                <div className="flex items-start justify-between gap-3 mb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <i className="fas fa-crown text-xs"></i>
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{t('lifetimeTitle')}</span>
                        <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                          PRO
                        </span>
                      </div>
                    </div>
                  </div>
                  {price && (
                    <span className="text-xs font-extrabold text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-md shrink-0">
                      {price}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 mb-3 leading-relaxed">
                  {t('lifetimeDesc')}
                </p>

                <button
                  type="button"
                  onClick={handleBuyClick}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-800 active:scale-[0.98] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs shadow-amber-500/20 cursor-pointer transition-all"
                >
                  <i className="fas fa-crown text-amber-200 text-xs"></i>
                  <span>{price ? `${t('removeAdsLifetime')} (${price})` : t('removeAdsLifetime')}</span>
                </button>
              </div>
            </div>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={onClose}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
              >
                Maybe later
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdRemovalModal;
