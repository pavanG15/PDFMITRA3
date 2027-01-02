import React, { useState, useEffect, useRef } from 'react';
import { HashRouter as Router, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import { LanguageProvider, useLanguage } from './i18n';
import { LanguageSelector } from './components/LanguageSelector';
import { BrandLockup } from './components/BrandLogo';
import { AdRemovalModal } from './components/AdRemovalModal';
import Home from './pages/Home';
import Tools from './pages/Tools';
import Settings from './pages/Settings';
import Merge from './pages/Merge';
import Split from './pages/Split';
import Compress from './pages/Compress';
import PDFtoWord from './pages/PDFtoWord';
import WordToPDF from './pages/WordToPDF';
import PDFtoJPG from './pages/PDFtoJPG';
import JPGtoPDF from './pages/JPGtoPDF';
import Rotate from './pages/Rotate';
import Reorder from './pages/Reorder';
import Scan from './pages/Scan';
import Protect from './pages/Protect';
import Unlock from './pages/Unlock';
import Watermark from './pages/Watermark';
import Repair from './pages/Repair';
import Numbering from './pages/Numbering';
import Blog, { BlogPost } from './pages/Blog';
import IDCardMerge from './pages/IDCardMerge';
import ExtractPages from './pages/ExtractPages';
import DeletePages from './pages/DeletePages';
import CropPDF from './pages/CropPDF';
import PDFViewer from './pages/PDFViewer';
import { Legal, About, Contact, Disclaimer } from './pages/InfoPages';
import {
  installGlobalDownloadInterceptor,
  subscribeUniversalDownloadStatus,
  emitUniversalDownloadStatus,
  getLastTrackedDownload,
  UniversalDownloadStatusEvent,
} from './utils/universalDownload';
import { isPdfFile } from './utils/recentFiles';
import { initAndroidBilling, usePremiumBilling } from './utils/billing';
import { logSanitizedPayload } from './utils/logSanitizer';

interface HeaderProps {
  isDark: boolean;
  toggleTheme: () => void;
  isHidden?: boolean;
}

const Header: React.FC<HeaderProps> = ({ isDark, toggleTheme, isHidden }) => {
  const { t, language } = useLanguage();
  const location = useLocation();
  const { isPremium, isTempAdFree, isAdFree, price } = usePremiumBilling();
  const [adModalOpen, setAdModalOpen] = useState(false);

  if (isHidden) return null;

  const path = location.pathname;
  const isHomeActive = path === '/';
  const isToolsActive = path === '/tools';
  const isScanActive = path === '/scan';
  const isSettingsActive = path === '/settings';

  const navItems = [
    { to: '/', label: t('home'), active: isHomeActive },
    { to: '/tools', label: t('tools'), active: isToolsActive },
    {
      to: '/scan',
      label: language === 'mr' ? 'स्कॅन' : language === 'hi' ? 'स्कैन' : 'Scan',
      active: isScanActive,
    },
    {
      to: '/settings',
      label: language === 'mr' ? 'सेटिंग्ज' : language === 'hi' ? 'सेटिंग्स' : 'Settings',
      active: isSettingsActive,
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 transition-colors pt-safe">
        <div className="max-w-5xl mx-auto px-3 sm:px-6">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-4">
            {/* Sharp Inline SVG Logo + Normal Text Name */}
            <Link
              to="/"
              className="flex items-center min-w-0 shrink focus:outline-none focus:ring-2 focus:ring-blue-600 rounded-xl"
              aria-label="ID Card in 1 Page - PDF Tool Home"
            >
              <BrandLockup size={34} />
            </Link>

            {/* Desktop Navigation (Visible on lg: 1024px+ screens) */}
            <nav className="hidden lg:flex items-center gap-1 shrink-0" aria-label="Main navigation">
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                    item.active
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            {/* Right Controls: Remove Ads / Ad-Free Status + Language Switcher + Dark Mode Toggle */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0 min-w-0">
              {/* If temporary 6-hour ad-free is active (and not lifetime): show success message "👑 Ad-Free Active" */}
              {isTempAdFree && !isPremium && (
                <button
                  type="button"
                  onClick={() => setAdModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                  title={t('tempAdFreeActive')}
                  aria-label={t('adFreeActive')}
                >
                  <i className="fas fa-crown text-amber-500 text-xs"></i>
                  <span className="hidden sm:inline">{t('adFreeActive')}</span>
                  <span className="sm:hidden font-bold">Ad-Free</span>
                </button>
              )}

              {/* If NOT ad-free: show "Remove Ads" button which opens dual-option dialog */}
              {!isAdFree && (
                <button
                  type="button"
                  onClick={() => setAdModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-800 active:scale-95 text-white shadow-2xs shadow-amber-500/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
                  title={price ? `${t('removeAdsLifetime')} (${price})` : t('removeAdsLifetime')}
                  aria-label={t('removeAds')}
                >
                  <i className="fas fa-crown text-amber-200 text-xs"></i>
                  <span className="hidden sm:inline">{t('removeAds')}</span>
                  <span className="sm:hidden">{t('removeAdsPro')}</span>
                </button>
              )}

              <LanguageSelector />

              <button
                id="theme-toggle-btn"
                type="button"
                onClick={toggleTheme}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-slate-900 text-slate-700 dark:text-amber-400 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors border border-slate-200 dark:border-slate-800 shrink-0 cursor-pointer shadow-2xs"
                aria-label={isDark ? t('lightMode') : t('darkMode')}
                title={isDark ? t('lightMode') : t('darkMode')}
              >
                <i
                  className={`fas ${
                    isDark ? 'fa-sun text-amber-400' : 'fa-moon text-slate-600'
                  } text-sm sm:text-base`}
                ></i>
              </button>
            </div>
          </div>
        </div>
      </header>

      <AdRemovalModal isOpen={adModalOpen} onClose={() => setAdModalOpen(false)} />
    </>
  );
};

const MobileNav: React.FC<{ isHidden?: boolean }> = ({ isHidden }) => {
  const { t, language } = useLanguage();
  const location = useLocation();
  const path = location.pathname;
  const navContainerRef = useRef<HTMLDivElement>(null);

  // Dynamically measure rendered height of bottom nav + ad banner and expose safe CSS padding
  useEffect(() => {
    if (isHidden) {
      document.documentElement.style.setProperty('--bottom-nav-height', '0px');
      document.documentElement.style.setProperty('--bottom-nav-total-padding', '0px');
      return;
    }

    const measureHeight = () => {
      if (!navContainerRef.current) return;
      if (window.innerWidth >= 1024) {
        document.documentElement.style.setProperty('--bottom-nav-height', '0px');
        document.documentElement.style.setProperty('--bottom-nav-total-padding', '48px');
        return;
      }

      const rect = navContainerRef.current.getBoundingClientRect();
      const renderedHeight = Math.ceil(rect.height);
      const buffer = 32;
      const totalPadding = Math.max(108, renderedHeight + buffer);

      document.documentElement.style.setProperty('--bottom-nav-height', `${renderedHeight}px`);
      document.documentElement.style.setProperty('--bottom-nav-buffer', `${buffer}px`);
      document.documentElement.style.setProperty(
        '--bottom-nav-total-padding',
        `calc(${totalPadding}px + env(safe-area-inset-bottom, 0px))`
      );
    };

    measureHeight();

    const ro = new ResizeObserver(() => {
      measureHeight();
    });

    if (navContainerRef.current) {
      ro.observe(navContainerRef.current);
    }

    window.addEventListener('resize', measureHeight);
    window.addEventListener('orientationchange', measureHeight);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureHeight);
      window.removeEventListener('orientationchange', measureHeight);
    };
  }, [isHidden, location.pathname]);

  if (isHidden) return null;

  const isHomeActive = path === '/';
  const isToolsActive = path === '/tools';
  const isScanActive = path === '/scan';
  const isSettingsActive =
    path === '/settings' ||
    path.startsWith('/blog') ||
    ['/about', '/contact', '/legal', '/disclaimer'].includes(path);

  const tabs = [
    {
      to: '/',
      icon: 'fa-house',
      label: t('home'),
      active: isHomeActive,
    },
    {
      to: '/tools',
      icon: 'fa-th-large',
      label: t('tools'),
      active: isToolsActive,
    },
    {
      to: '/scan',
      icon: 'fa-camera',
      label: language === 'mr' ? 'स्कॅन' : language === 'hi' ? 'स्कैन' : 'Scan',
      active: isScanActive,
    },
    {
      to: '/settings',
      icon: 'fa-gear',
      label: language === 'mr' ? 'सेटिंग्ज' : language === 'hi' ? 'सेटिंग्स' : 'Settings',
      active: isSettingsActive,
    },
  ];

  return (
    <div
      ref={navContainerRef}
      className="lg:hidden fixed bottom-0 left-0 right-0 z-50 flex flex-col bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800/90 pb-safe"
    >
      {/* 4-Item Bottom Navigation Bar */}
      <nav
        className="grid grid-cols-4 items-center px-1 py-1 min-h-[58px]"
        aria-label="Mobile navigation"
      >
        {tabs.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 px-1 rounded-2xl transition-all active:scale-95"
          >
            <div
              className={`w-12 h-7 rounded-full flex items-center justify-center transition-all ${
                tab.active
                  ? 'bg-blue-100 dark:bg-blue-950/90 text-blue-600 dark:text-blue-400 shadow-2xs font-bold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <i className={`fas ${tab.icon} text-[15px]`}></i>
            </div>
            <span
              className={`text-[11px] leading-tight truncate max-w-full tracking-tight ${
                tab.active
                  ? 'font-bold text-blue-600 dark:text-blue-400'
                  : 'font-medium text-slate-500 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );
};

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppContent({ isDark, toggleTheme }: { isDark: boolean; toggleTheme: () => void }) {
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const isScanRoute = location.pathname === '/scan';

  // Global listener for Android ML Kit Document Scanner result
  useEffect(() => {
    (window as any).onScanComplete = (pdfUri: string) => {
      logSanitizedPayload('Scanned File URI', pdfUri);
      if (!pdfUri) return;

      // CRITICAL: Strictly isolate ID Card Merge from ML Kit Scanner.
      // If the user is on the Aadhaar / ID Card page, NEVER redirect to /scan or SCAN_PROJECT_01.
      const isIdCardMergePage = [
        '/aadhaar-merge',
        '/id-card-merge',
        '/id-merge',
        '/aadhar-merge',
        '/aadhaar-card',
      ].includes(location.pathname);
      if (isIdCardMergePage) {
        console.log('[App] Suppressing ML Kit scan redirection while on ID Card Merge page');
        return;
      }

      try {
        const stored = typeof pdfUri === 'string' ? pdfUri : JSON.stringify(pdfUri);
        sessionStorage.setItem('pending_scan_payload', stored);
      } catch (err) {
        console.warn('Failed to cache scan payload:', err);
      }
      if (location.pathname !== '/scan') {
        navigate('/scan');
      }
      window.dispatchEvent(new CustomEvent('android_scan_received', { detail: pdfUri }));
    };

    (window as any).onScanBatchComplete = (payload: any) => {
      logSanitizedPayload('Scanned Batch URI', payload);
      (window as any).onScanComplete?.(payload);
    };

    (window as any).onDocumentScanResult = (payload: any) => {
      logSanitizedPayload('Scanned Document Result', payload);
      (window as any).onScanComplete?.(payload);
    };
  }, [location.pathname, navigate]);

  // Universal Download: global <a download> WebView interceptor + window.onFileDownloadComplete toast
  const [downloadToast, setDownloadToast] = useState<UniversalDownloadStatusEvent | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const uninstallInterceptor = installGlobalDownloadInterceptor();

    const showDownloadToast = (event: UniversalDownloadStatusEvent) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setDownloadToast(event);
      if (event.phase !== 'saving') {
        const isCompletedPdf =
          event.phase === 'completed' &&
          Boolean(event.recentFileId) &&
          isPdfFile(event.fileName || '', event.mimeType || '');
        toastTimerRef.current = window.setTimeout(
          () => {
            setDownloadToast(null);
            toastTimerRef.current = null;
          },
          isCompletedPdf ? 6000 : 3500
        );
      }
    };

    const unsubscribeStatus = subscribeUniversalDownloadStatus(showDownloadToast);

    const handleDownloadComplete = (success: boolean, messageOrFileName?: string) => {
      const text = success
        ? messageOrFileName
          ? `Saved to Downloads: ${messageOrFileName}`
          : 'Saved to Downloads'
        : messageOrFileName || 'Failed to save file';
      const tracked = getLastTrackedDownload();
      const recentMatch =
        success && tracked && Date.now() - tracked.timestamp < 15000 ? tracked : null;
      emitUniversalDownloadStatus({
        phase: success ? 'completed' : 'error',
        fileName: success ? messageOrFileName || recentMatch?.fileName : undefined,
        message: text,
        recentFileId: recentMatch?.recentFileId,
        mimeType: recentMatch?.mimeType,
      });
    };

    (window as any).onFileDownloadComplete = handleDownloadComplete;

    return () => {
      uninstallInterceptor();
      unsubscribeStatus();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      if ((window as any).onFileDownloadComplete === handleDownloadComplete) {
        delete (window as any).onFileDownloadComplete;
      }
    };
  }, []);

  return (
    <div
      className={`min-h-screen flex flex-col w-full max-w-full overflow-x-hidden transition-colors duration-200 ${
        isDark ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      <ScrollToTop />
      <Header isDark={isDark} toggleTheme={toggleTheme} />

      <main className={`flex-grow flex flex-col w-full max-w-full min-w-0 ${isScanRoute ? '' : 'main-bottom-clearance'}`}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/tools" element={<Tools />} />
          <Route
            path="/settings"
            element={<Settings isDark={isDark} toggleTheme={toggleTheme} />}
          />
          <Route path="/merge" element={<Merge />} />
          <Route path="/split" element={<Split />} />
          <Route path="/extract-pages" element={<ExtractPages />} />
          <Route path="/delete-pages" element={<DeletePages />} />
          <Route path="/crop" element={<CropPDF />} />
          <Route path="/compress" element={<Compress />} />
          <Route path="/pdf-to-word" element={<PDFtoWord />} />
          <Route path="/word-to-pdf" element={<WordToPDF />} />
          <Route path="/pdf-to-jpg" element={<PDFtoJPG />} />
          <Route path="/jpg-to-pdf" element={<JPGtoPDF />} />
          <Route path="/rotate" element={<Rotate />} />
          <Route path="/reorder" element={<Reorder />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="/protect" element={<Protect />} />
          <Route path="/unlock" element={<Unlock />} />
          <Route path="/watermark" element={<Watermark />} />
          <Route path="/repair" element={<Repair />} />
          <Route path="/numbering" element={<Numbering />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/:id" element={<BlogPost />} />
          <Route path="/id-merge" element={<IDCardMerge />} />
          <Route path="/id-card-merge" element={<IDCardMerge />} />
          <Route path="/aadhaar-merge" element={<IDCardMerge />} />
          <Route path="/aadhar-merge" element={<IDCardMerge />} />
          <Route path="/aadhaar-card" element={<IDCardMerge />} />
          <Route path="/pdf-viewer" element={<PDFViewer />} />
          <Route path="/viewer" element={<PDFViewer />} />
          <Route path="/legal" element={<Legal />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/disclaimer" element={<Disclaimer />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>

      <footer className="bg-white dark:bg-slate-950 border-t border-slate-200/80 dark:border-slate-800/80 py-12 px-6 hidden lg:block">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-10">
            <div className="col-span-1 md:col-span-2 space-y-3">
              <Link to="/" className="inline-flex items-center">
                <BrandLockup size={34} />
              </Link>
              <p className="text-slate-600 dark:text-slate-400 text-[15px] leading-relaxed max-w-sm">
                {t('footerTagline')}
              </p>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                {t('quickLinks')}
              </h4>
              <ul className="space-y-3 text-[15px] text-slate-600 dark:text-slate-400">
                <li>
                  <Link to="/tools" className="hover:text-blue-600 transition-colors">
                    {t('tools')}
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-blue-600 transition-colors">
                    {t('aboutUs')}
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-blue-600 transition-colors">
                    {t('contactUs')}
                  </Link>
                </li>
                <li>
                  <Link to="/blog" className="hover:text-blue-600 transition-colors">
                    {t('blog')}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                {t('legalPrivacy')}
              </h4>
              <ul className="space-y-3 text-[15px] text-slate-600 dark:text-slate-400">
                <li>
                  <Link to="/legal" className="hover:text-blue-600 transition-colors">
                    {t('legal')}
                  </Link>
                </li>
                <li>
                  <Link to="/disclaimer" className="hover:text-blue-600 transition-colors">
                    {t('disclaimer')}
                  </Link>
                </li>
                <li>
                  <Link to="/settings" className="hover:text-blue-600 transition-colors">
                    Settings
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-200/70 dark:border-slate-800/70 text-sm text-slate-500 dark:text-slate-400">
            {t('allRightsReserved')}
          </div>
        </div>
      </footer>

      <MobileNav />

      {/* Non-blocking Universal Download Status Toast ("Saving..." / "Saved to Downloads" + View PDF) */}
      {downloadToast && (
        <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-[120000] pointer-events-none px-4 w-full max-w-md flex justify-center">
          <div
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium backdrop-blur-md transition-all ${
              downloadToast.phase === 'error'
                ? 'bg-rose-600 border-rose-500 text-white'
                : downloadToast.phase === 'completed'
                ? 'bg-slate-900 dark:bg-slate-800 border-slate-700 text-white'
                : 'bg-slate-900 border-slate-700 text-white'
            }`}
          >
            {downloadToast.phase === 'saving' ? (
              <i className="fas fa-spinner fa-spin text-blue-400 shrink-0"></i>
            ) : downloadToast.phase === 'completed' ? (
              <i className="fas fa-circle-check text-emerald-400 shrink-0"></i>
            ) : (
              <i className="fas fa-circle-exclamation text-white shrink-0"></i>
            )}
            <span className="truncate max-w-[200px] sm:max-w-[240px]">
              {downloadToast.phase === 'saving'
                ? 'Saving...'
                : downloadToast.message || 'Saved to Downloads'}
            </span>
            {downloadToast.phase === 'completed' &&
              downloadToast.recentFileId &&
              isPdfFile(downloadToast.fileName || '', downloadToast.mimeType || '') &&
              location.pathname !== '/pdf-viewer' && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = downloadToast.recentFileId!;
                    setDownloadToast(null);
                    navigate(`/pdf-viewer?recent=${encodeURIComponent(targetId)}`);
                  }}
                  className="ml-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  View PDF
                </button>
              )}
            {downloadToast.phase !== 'saving' && (
              <button
                type="button"
                onClick={() => setDownloadToast(null)}
                aria-label="Dismiss notification"
                className="ml-1 text-white/75 hover:text-white shrink-0 cursor-pointer"
              >
                <i className="fas fa-xmark text-sm"></i>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [isDark, setIsDark] = useState(() => localStorage.getItem('theme') === 'dark');

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  useEffect(() => {
    initAndroidBilling();
    const handleLoad = () => initAndroidBilling();
    window.addEventListener('load', handleLoad);
    return () => {
      window.removeEventListener('load', handleLoad);
    };
  }, []);

  const toggleTheme = () => setIsDark(!isDark);

  return (
    <LanguageProvider>
      <Router>
        <AppContent isDark={isDark} toggleTheme={toggleTheme} />
      </Router>
    </LanguageProvider>
  );
}
