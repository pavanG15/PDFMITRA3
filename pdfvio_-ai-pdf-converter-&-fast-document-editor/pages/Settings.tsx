import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage, LANGUAGES } from '../i18n';
import { useRecentFiles } from '../utils/recentFiles';
import { usePremiumBilling } from '../utils/billing';

interface SettingsProps {
  isDark: boolean;
  toggleTheme: () => void;
}

const Settings: React.FC<SettingsProps> = ({ isDark, toggleTheme }) => {
  const { language, setLanguage, t } = useLanguage();
  const { recentFiles, clearRecentFiles } = useRecentFiles();
  const {
    isPremium,
    isTempAdFree,
    isAdFree,
    price,
    tempRemainingMs,
    buyRemoveAds,
    watchRewardedAd,
  } = usePremiumBilling();
  const [clearedNotice, setClearedNotice] = useState(false);

  const handleClearHistory = () => {
    clearRecentFiles();
    setClearedNotice(true);
    window.setTimeout(() => setClearedNotice(false), 2500);
  };

  const infoLinks = [
    {
      to: '/blog',
      icon: 'fa-book-open',
      label: t('blog'),
      desc:
        language === 'mr'
          ? 'PDF मार्गदर्शक व उपयुक्त टिप्स'
          : language === 'hi'
          ? 'PDF गाइड और उपयोगी टिप्स'
          : 'Guides, tips, and updates',
    },
    {
      to: '/about',
      icon: 'fa-circle-info',
      label: t('aboutUs'),
      desc:
        language === 'mr'
          ? 'ID Card in 1 Page - PDF Tool बद्दल माहिती'
          : language === 'hi'
          ? 'ID Card in 1 Page - PDF Tool के बारे में'
          : 'About ID Card in 1 Page - PDF Tool',
    },
    {
      to: '/contact',
      icon: 'fa-envelope',
      label: t('contactUs'),
      desc:
        language === 'mr'
          ? 'मदत किंवा अभिप्राय पाठवा'
          : language === 'hi'
          ? 'सहायता या सुझाव भेजें'
          : 'Help and feedback',
    },
    {
      to: '/legal',
      icon: 'fa-scale-balanced',
      label: t('legalPrivacy'),
      desc:
        language === 'mr'
          ? 'गोपनीयता धोरण आणि अटी'
          : language === 'hi'
          ? 'गोपनीयता नीति और शर्तें'
          : 'Privacy policy and terms',
    },
    {
      to: '/disclaimer',
      icon: 'fa-shield-halved',
      label: t('disclaimer'),
      desc:
        language === 'mr'
          ? 'महत्त्वाची कायदेशीर सूचना'
          : language === 'hi'
          ? 'महत्वपूर्ण अस्वीकरण सूचना'
          : 'Important legal notice',
    },
  ];

  return (
    <div className="w-full max-w-3xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6 min-w-0">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {language === 'mr' ? 'सेटिंग्ज' : language === 'hi' ? 'सेटिंग्स' : 'Settings'}
        </h1>
        <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
          {language === 'mr'
            ? 'भाषा, थीम आणि अलीकडील फाईल इतिहास व्यवस्थापित करा.'
            : language === 'hi'
            ? 'भाषा, थीम और हाल की फ़ाइल इतिहास प्रबंधित करें।'
            : 'Manage your language, appearance, and recent history.'}
        </p>
      </div>

      {/* Remove Ads / Premium Status */}
      <section className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 sm:p-5 shadow-xs">
        {isPremium ? (
          /* Lifetime Premium Active */
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <i className="fas fa-crown text-amber-500 text-base"></i>
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                  <span>{t('premiumActive')}</span>
                  <i className="fas fa-circle-check text-emerald-500 text-sm"></i>
                </h2>
                <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-0.5">
                  {t('noAdsForever')}
                </p>
              </div>
            </div>
          </div>
        ) : isTempAdFree ? (
          /* Temporary 6-Hour Ad-Free Active (as specified: Show success message "👑 Ad-Free Active") */
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                <i className="fas fa-crown text-amber-500 text-base"></i>
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                  <span>{t('adFreeActive')}</span>
                  <span className="text-[10px] uppercase tracking-wider font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-800 dark:text-emerald-300">
                    6-HOUR PASS
                  </span>
                  <i className="fas fa-circle-check text-emerald-500 text-sm"></i>
                </h2>
                <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-0.5">
                  Temporary 6-hour ad-free pass is active. Enjoy ad-free document editing!
                  {tempRemainingMs > 0 && (
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 block text-xs mt-0.5">
                      Time remaining: ~{Math.floor(tempRemainingMs / (3600 * 1000))}h {Math.max(1, Math.floor((tempRemainingMs % (3600 * 1000)) / (60 * 1000)))}m
                    </span>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={buyRemoveAds}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white text-xs sm:text-sm font-bold shadow-xs active:scale-95 transition-all shrink-0 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <i className="fas fa-crown text-amber-200 text-xs"></i>
              <span>{price ? `${t('lifetimeTitle')} (${price})` : t('lifetimeTitle')}</span>
            </button>
          </div>
        ) : (
          /* Both Options Available: Lifetime & 6-Hour Pass */
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <span>{t('chooseAdFreeTitle')}</span>
                <i className="fas fa-crown text-amber-500 text-sm"></i>
              </h2>
              <p className="text-[14px] text-slate-600 dark:text-slate-400 mt-0.5">
                {t('chooseAdFreeSubtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {/* Option 1: Temporary 6-Hour Ad-Free (Rewarded Video Ad) */}
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <i className="fas fa-video text-emerald-600 dark:text-emerald-400 text-xs"></i>
                      <span>{t('tempAdFreeTitle')}</span>
                    </span>
                    <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                      {t('freeBadge')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t('tempAdFreeDesc')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={watchRewardedAd}
                  className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-95 transition-all"
                >
                  <i className="fas fa-play text-xs"></i>
                  <span>{t('watchAdAction')}</span>
                </button>
              </div>

              {/* Option 2: Lifetime Premium (Google Play Billing) */}
              <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <i className="fas fa-crown text-amber-500 text-xs"></i>
                      <span>{t('lifetimeTitle')}</span>
                    </span>
                    <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                      PRO
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {price ? `${t('lifetimeDesc')} · ${price}` : t('lifetimeDesc')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={buyRemoveAds}
                  className="w-full py-2.5 px-3 rounded-lg bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-95 transition-all"
                >
                  <i className="fas fa-crown text-amber-200 text-xs"></i>
                  <span>{price ? `${t('removeAdsLifetime')} (${price})` : t('removeAdsLifetime')}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Language Selection */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t('language')}
          </h2>
          <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-0.5">
            {t('selectLanguage')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {LANGUAGES.map((item) => {
            const active = language === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => setLanguage(item.code)}
                className={`min-h-[58px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 shadow-2xs'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xl shrink-0" aria-hidden="true">
                    {item.flag}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold leading-snug">{item.nativeLabel}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {item.label} · {item.region}
                    </div>
                  </div>
                </div>
                {active && <i className="fas fa-check text-blue-600 dark:text-blue-400 shrink-0"></i>}
              </button>
            );
          })}
        </div>
      </section>

      {/* Appearance (Dark Mode) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {language === 'mr' ? 'डार्क मोड' : language === 'hi' ? 'डार्क मोड' : 'Dark Mode'}
            </h2>
            <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-0.5">
              {isDark
                ? language === 'mr'
                  ? 'सध्या डार्क थीम चालू आहे'
                  : language === 'hi'
                  ? 'अभी डार्क थीम चालू है'
                  : 'Currently using dark theme'
                : language === 'mr'
                ? 'सध्या लाईट थीम चालू आहे'
                : language === 'hi'
                ? 'अभी लाइट थीम चालू है'
                : 'Currently using light theme'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            onClick={toggleTheme}
            className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 dark:focus:ring-offset-slate-900 ${
              isDark ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
            aria-label={isDark ? t('lightMode') : t('darkMode')}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${
                isDark ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Recent Files History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {language === 'mr'
                ? 'अलीकडील फाईल इतिहास'
                : language === 'hi'
                ? 'हाल की फ़ाइल इतिहास'
                : 'Recent files history'}
            </h2>
            <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-0.5">
              {clearedNotice
                ? language === 'mr'
                  ? 'इतिहास साफ केला आहे.'
                  : language === 'hi'
                  ? 'इतिहास साफ़ कर दिया गया है।'
                  : 'Recent history cleared.'
                : recentFiles.length === 0
                ? language === 'mr'
                  ? 'सध्या कोणत्याही अलीकडील फाईल्स सेव्ह नाहीत.'
                  : language === 'hi'
                  ? 'अभी कोई हाल की फ़ाइल सहेजी नहीं गई है।'
                  : 'No recent files saved on this device.'
                : language === 'mr'
                ? `${recentFiles.length} अलीकडील फाईल्स या डिव्हाइसवर सेव्ह आहेत.`
                : language === 'hi'
                ? `${recentFiles.length} हाल की फ़ाइलें इस डिवाइस पर सहेजी गई हैं।`
                : `${recentFiles.length} recent ${recentFiles.length === 1 ? 'file' : 'files'} saved locally on this device.`}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClearHistory}
            disabled={recentFiles.length === 0}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[15px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
          >
            {language === 'mr' ? 'इतिहास साफ करा' : language === 'hi' ? 'इतिहास साफ़ करें' : 'Clear history'}
          </button>
        </div>
      </section>

      {/* About, Blog & Legal Links */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {language === 'mr' ? 'माहिती आणि कायदेशीर' : language === 'hi' ? 'जानकारी और कानूनी' : 'More & Legal'}
          </h2>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {infoLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center justify-between gap-4 px-4 sm:px-5 py-4 min-h-[56px] hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <i className={`fas ${item.icon} text-sm`}></i>
                </span>
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                    {item.label}
                  </div>
                  <div className="text-sm text-slate-500 dark:text-slate-400 truncate">
                    {item.desc}
                  </div>
                </div>
              </div>
              <i className="fas fa-chevron-right text-xs text-slate-400 shrink-0"></i>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
};

export default Settings;
