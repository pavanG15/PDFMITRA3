import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n';
import { useRecentFiles, formatFileSize, formatRelativeTime, isPdfFile } from '../utils/recentFiles';
import { getMemoryScanDraft } from '../utils/scanDraftStorage';
import { BrandLogo } from '../components/BrandLogo';

const Home: React.FC = () => {
  const { t, language } = useLanguage();
  const { recentFiles, removeRecentFile, clearRecentFiles } = useRecentFiles();
  const draftPages = getMemoryScanDraft();
  const draftCount = draftPages.length;

  const quickTools = [
    {
      id: 'compress',
      path: '/compress',
      icon: 'fa-compress-arrows-alt',
      title: t('toolCompressName'),
      description: t('toolCompressDesc'),
    },
    {
      id: 'merge',
      path: '/merge',
      icon: 'fa-layer-group',
      title: t('toolMergeName'),
      description: t('toolMergeDesc'),
    },
    {
      id: 'scan',
      path: '/scan',
      icon: 'fa-camera',
      title: draftCount > 0 ? `${t('toolScanName')}` : t('toolScanName'),
      description: draftCount > 0
        ? (language === 'mr' ? `${draftCount} पाने मसुद्यामध्ये सेव्ह आहेत. सुरू ठेवण्यासाठी टॅप करा.` : language === 'hi' ? `${draftCount} पृष्ठ ड्राफ्ट में सहेजे हैं। जारी रखने के लिए टैप करें।` : `${draftCount} page${draftCount === 1 ? '' : 's'} saved in draft. Tap to resume.`)
        : t('toolScanDesc'),
    },
  ];

  const getFileIcon = (fileName: string, mimeType: string) => {
    const lower = fileName.toLowerCase();
    if (mimeType.startsWith('image/') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png')) {
      return 'fa-file-image';
    }
    if (lower.endsWith('.zip')) return 'fa-file-zipper';
    if (lower.endsWith('.docx') || lower.endsWith('.doc')) return 'fa-file-word';
    return 'fa-file-pdf';
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6 sm:space-y-8 min-w-0">
      {/* 1. Primary Featured Card: Aadhaar / Any ID Card in One Page (Appears ONLY ONCE on Home) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-3">
              <BrandLogo size={44} />
              <span className="text-[15px] font-medium text-blue-600 dark:text-blue-400">
                {t('readyToPrint')}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              {t('aadhaarTitle')}
            </h1>

            <p className="text-[15px] sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              {t('aadhaarSubtitle')}
            </p>
          </div>

          <div className="shrink-0 w-full md:w-auto">
            <Link
              to="/aadhaar-merge"
              className="w-full md:w-auto inline-flex items-center justify-center gap-2.5 min-h-[52px] px-6 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white text-[16px] font-bold shadow-md shadow-blue-600/25 transition-all cursor-pointer"
            >
              <i className="fas fa-plus text-sm"></i>
              <span>{t('heroCta')}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Quick Tools (Strictly 3 items: Compress PDF, Merge PDF, Scan Document) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {language === 'mr' ? 'झटपट साधने' : language === 'hi' ? 'क्विक टूल्स' : 'Quick tools'}
          </h2>
          <Link
            to="/tools"
            className="text-[15px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1.5 min-h-[44px] px-1"
          >
            <span>{language === 'mr' ? 'सर्व साधने' : language === 'hi' ? 'सभी टूल्स' : 'All tools'}</span>
            <i className="fas fa-arrow-right text-xs"></i>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
          {quickTools.map((tool) => (
            <Link
              key={tool.id}
              to={tool.path}
              className={`group bg-white dark:bg-slate-900 border rounded-2xl p-4 sm:p-5 flex sm:flex-col items-center sm:items-start gap-3.5 sm:gap-4 transition-all active:scale-[0.98] shadow-2xs ${
                tool.id === 'scan' && draftCount > 0
                  ? 'border-emerald-500/50 dark:border-emerald-500/40 hover:border-emerald-600'
                  : 'border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700'
              }`}
            >
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                tool.id === 'scan' && draftCount > 0
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                  : 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
              }`}>
                <i className={`fas ${tool.icon} text-lg`}></i>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-[15px] sm:text-[16px] font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {tool.title}
                  </h3>
                  {tool.id === 'scan' && draftCount > 0 && (
                    <span className="text-[11px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 px-2 py-0.5 rounded-full shrink-0">
                      {draftCount} in draft
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-[15px] text-slate-600 dark:text-slate-400 mt-0.5 sm:mt-1 leading-relaxed">
                  {tool.description}
                </p>
              </div>
              <i className="fas fa-chevron-right text-xs text-slate-400 sm:hidden shrink-0"></i>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Recent Files Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {language === 'mr' ? 'अलीकडील फाईल्स' : language === 'hi' ? 'हाल की फ़ाइलें' : 'Recent files'}
          </h2>
          {recentFiles.length > 0 && (
            <button
              type="button"
              onClick={clearRecentFiles}
              className="text-[15px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white min-h-[44px] px-2 cursor-pointer"
            >
              {language === 'mr' ? 'साफ करा' : language === 'hi' ? 'साफ़ करें' : 'Clear'}
            </button>
          )}
        </div>

        {recentFiles.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-6 py-10 text-center">
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto mb-3">
              <i className="far fa-file-pdf text-xl"></i>
            </div>
            <p className="text-[15px] text-slate-600 dark:text-slate-400">
              {language === 'mr'
                ? 'तुमच्या PDF फाईल्स येथे दिसतील'
                : language === 'hi'
                ? 'आपकी PDF फ़ाइलें यहाँ दिखाई देंगी'
                : 'Your PDFs will appear here'}
            </p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {recentFiles.map((file) => {
              const sizeStr = formatFileSize(file.sizeBytes);
              const timeStr = formatRelativeTime(file.timestamp, language);
              const canViewPdf = isPdfFile(file.fileName, file.mimeType);
              const targetTo = canViewPdf
                ? `/pdf-viewer?recent=${encodeURIComponent(file.id)}`
                : file.toolPath;

              return (
                <div
                  key={file.id}
                  className="flex items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-3 sm:py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors w-full max-w-full overflow-hidden"
                >
                  <Link
                    to={targetTo}
                    className="flex items-center gap-3 min-w-0 flex-1 py-0.5 overflow-hidden"
                  >
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <i className={`fas ${getFileIcon(file.fileName, file.mimeType)} text-base`}></i>
                    </div>
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <div className="text-[14px] sm:text-[15px] font-medium text-slate-900 dark:text-white truncate" title={file.fileName}>
                        {file.fileName}
                      </div>
                      <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {[file.toolLabel, sizeStr, timeStr].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    {canViewPdf && (
                      <span className="text-xs sm:text-sm font-medium text-blue-600 dark:text-blue-400 shrink-0 hidden sm:inline">
                        {language === 'mr' ? 'पहा' : language === 'hi' ? 'देखें' : 'View'}
                      </span>
                    )}
                  </Link>

                  <button
                    type="button"
                    onClick={() => removeRecentFile(file.id)}
                    aria-label="Remove from recent files"
                    className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <i className="fas fa-xmark text-sm"></i>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default Home;
