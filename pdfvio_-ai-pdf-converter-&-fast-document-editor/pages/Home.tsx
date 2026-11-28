import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n';
import { useRecentFiles, formatFileSize, formatRelativeTime, isPdfFile } from '../utils/recentFiles';
import { BrandLogo } from '../components/BrandLogo';

const Home: React.FC = () => {
  const { t, language } = useLanguage();
  const { recentFiles, removeRecentFile, clearRecentFiles } = useRecentFiles();

  const quickTools = [
    {
      id: 'compress',
      path: '/compress',
      icon: 'fa-compress-arrows-alt',
      title: language === 'mr' ? t('toolCompressName') : language === 'hi' ? t('toolCompressName') : 'Compress PDF',
      description:
        language === 'mr'
          ? 'दर्जा न गमावता PDF साईज कमी करा'
          : language === 'hi'
          ? 'क्वालिटी बनाए रखते हुए PDF साइज कम करें'
          : 'Reduce PDF size for forms & sharing',
    },
    {
      id: 'merge',
      path: '/merge',
      icon: 'fa-layer-group',
      title: language === 'mr' ? t('toolMergeName') : language === 'hi' ? t('toolMergeName') : 'Merge PDF',
      description:
        language === 'mr'
          ? 'अनेक PDF फाईल्स एका फाईलमध्ये जोडा'
          : language === 'hi'
          ? 'कई PDF फाइलों को एक में जोड़ें'
          : 'Combine multiple PDFs into one file',
    },
    {
      id: 'scan',
      path: '/scan',
      icon: 'fa-camera',
      title: language === 'mr' ? t('toolScanName') : language === 'hi' ? t('toolScanName') : 'Scan Document',
      description:
        language === 'mr'
          ? 'कॅमेऱ्याने कागदपत्रे स्वच्छ PDF मध्ये स्कॅन करा'
          : language === 'hi'
          ? 'कैमरे से दस्तावेज़ साफ PDF में स्कैन करें'
          : 'Capture paper documents as crisp PDFs',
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
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* 1. Primary Featured Card: Aadhaar / Any ID Card in One Page (Appears ONLY ONCE on Home) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-3">
              <BrandLogo size={44} />
              <span className="text-[15px] font-medium text-blue-600 dark:text-blue-400">
                {language === 'mr'
                  ? 'A4 झेरॉक्स आणि प्रिंटसाठी तयार'
                  : language === 'hi'
                  ? 'A4 ज़ेरॉक्स और प्रिंट के लिए तैयार'
                  : 'Ready for A4 Xerox & Print'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              {language === 'mr'
                ? 'आधार / कोणतेही ID कार्ड एका पानावर'
                : language === 'hi'
                ? 'आधार / कोई भी ID कार्ड एक पेज पर'
                : 'Aadhaar / Any ID Card in One Page'}
            </h1>

            <p className="text-[15px] sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              {language === 'mr'
                ? 'आधार, पॅन, मतदान कार्ड किंवा कोणत्याही ओळखपत्राची समोरची व मागील बाजू एकाच A4 पानावर १००% सुरक्षितपणे जोडा.'
                : language === 'hi'
                ? 'आधार, पैन, वोटर या किसी भी आईडी कार्ड के आगे और पीछे के हिस्से को एक A4 पेज पर 100% सुरक्षित तरीके से जोड़ें।'
                : 'Place the front and back of your Aadhaar, PAN, Voter ID, or any card neatly onto a single A4 page. 100% private on your device.'}
            </p>
          </div>

          <div className="shrink-0">
            <Link
              to="/aadhaar-merge"
              className="w-full md:w-auto inline-flex items-center justify-center gap-2.5 min-h-[52px] px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-[16px] font-semibold transition-colors"
            >
              <i className="fas fa-plus text-sm"></i>
              <span>
                {language === 'mr'
                  ? 'समोरची व मागील बाजू जोडा'
                  : language === 'hi'
                  ? 'आगे व पीछे जोड़ें'
                  : 'Add Front & Back'}
              </span>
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {quickTools.map((tool) => (
            <Link
              key={tool.id}
              to={tool.path}
              className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 flex sm:flex-col items-center sm:items-start gap-4 transition-colors hover:border-blue-300 dark:hover:border-blue-700"
            >
              <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <i className={`fas ${tool.icon} text-lg`}></i>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  {tool.title}
                </h3>
                <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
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
                  className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <Link
                    to={targetTo}
                    className="flex items-center gap-3.5 min-w-0 flex-1 py-0.5"
                  >
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <i className={`fas ${getFileIcon(file.fileName, file.mimeType)} text-base`}></i>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-medium text-slate-900 dark:text-white truncate">
                        {file.fileName}
                      </div>
                      <div className="text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {[file.toolLabel, sizeStr, timeStr].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    {canViewPdf && (
                      <span className="text-sm font-medium text-blue-600 dark:text-blue-400 shrink-0 hidden xs:inline">
                        {language === 'mr' ? 'पहा' : language === 'hi' ? 'देखें' : 'View'}
                      </span>
                    )}
                  </Link>

                  <button
                    type="button"
                    onClick={() => removeRecentFile(file.id)}
                    aria-label="Remove from recent files"
                    className="w-11 h-11 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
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