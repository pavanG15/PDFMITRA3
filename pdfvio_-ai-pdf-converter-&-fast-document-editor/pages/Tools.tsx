import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TOOLS } from '../constants';
import { PDFTool } from '../types';
import { useLanguage } from '../i18n';
import { useFavoriteTools } from '../utils/recentFiles';

type ToolsViewMode = 'grid' | 'list';

const VIEW_MODE_STORAGE_KEY = 'aadhar1page_tools_view_mode_v1';

function getInitialViewMode(): ToolsViewMode {
  if (typeof window === 'undefined') return 'grid';
  try {
    const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (saved === 'grid' || saved === 'list') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'grid';
}

interface ToolGroupDefinition {
  id: string;
  labelEn: string;
  labelHi: string;
  labelMr: string;
  toolIds: string[];
}

const TOOL_GROUPS: ToolGroupDefinition[] = [
  {
    id: 'id-card',
    labelEn: 'ID Card',
    labelHi: 'आईडी कार्ड',
    labelMr: 'ओळखपत्र (ID Card)',
    toolIds: ['id-merge'],
  },
  {
    id: 'organize',
    labelEn: 'Organize',
    labelHi: 'ऑर्गेनाइज',
    labelMr: 'ऑर्गनाइझ',
    toolIds: ['pdf-viewer', 'merge', 'split', 'extract-pages', 'delete-pages', 'rotate', 'reorder'],
  },
  {
    id: 'convert',
    labelEn: 'Convert',
    labelHi: 'कन्वर्ट',
    labelMr: 'कन्व्हर्ट',
    toolIds: ['pdf-to-word', 'word-to-pdf', 'pdf-to-jpg', 'jpg-to-pdf'],
  },
  {
    id: 'edit',
    labelEn: 'Edit',
    labelHi: 'एडिट',
    labelMr: 'एडिट',
    toolIds: ['crop-pdf', 'watermark', 'numbering', 'compress', 'repair'],
  },
  {
    id: 'security',
    labelEn: 'Security',
    labelHi: 'सुरक्षा',
    labelMr: 'सुरक्षा',
    toolIds: ['protect', 'unlock'],
  },
  {
    id: 'scan',
    labelEn: 'Scan',
    labelHi: 'स्कैन',
    labelMr: 'स्कॅन',
    toolIds: ['scan-to-pdf'],
  },
];

const Tools: React.FC = () => {
  const { t, language } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ToolsViewMode>(() => getInitialViewMode());
  const { favoriteTools, isFavorite, toggleFavorite, resetFavorites } = useFavoriteTools();

  const handleSetViewMode = (mode: ToolsViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const getLocalizedTool = (tool: PDFTool) => {
    if (tool.id === 'id-merge') {
      return { name: t('toolAadhaarName'), description: t('toolAadhaarDesc') };
    }
    if (tool.id === 'pdf-viewer') {
      return {
        name: language === 'mr' ? 'PDF व्ह्यूअर' : language === 'hi' ? 'PDF व्यूअर' : 'PDF Viewer',
        description:
          language === 'mr'
            ? 'डाऊनलोड केलेली किंवा फोनमधील कोणतीही PDF झूम, रोटेट आणि प्रिंटसह पहा.'
            : language === 'hi'
            ? 'डाउनलोड की गई या डिवाइस की कोई भी PDF ज़ूम, रोटेट और प्रिंट के साथ देखें।'
            : tool.description,
      };
    }
    if (tool.id === 'merge') {
      return { name: t('toolMergeName'), description: t('toolMergeDesc') };
    }
    if (tool.id === 'split') {
      return { name: t('toolSplitName'), description: t('toolSplitDesc') };
    }
    if (tool.id === 'compress') {
      return { name: t('toolCompressName'), description: t('toolCompressDesc') };
    }
    if (tool.id === 'jpg-to-pdf') {
      return { name: t('toolJpgToPdfName'), description: t('toolJpgToPdfDesc') };
    }
    if (tool.id === 'pdf-to-jpg') {
      return { name: t('toolPdfToJpgName'), description: t('toolPdfToJpgDesc') };
    }
    if (tool.id === 'scan-to-pdf') {
      return { name: t('toolScanName'), description: t('toolScanDesc') };
    }
    return { name: tool.name, description: tool.description };
  };

  const toolsById = useMemo(() => {
    const map = new Map<string, PDFTool>();
    TOOLS.forEach((tool) => {
      if (!tool.hidden) map.set(tool.id, tool);
    });
    return map;
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const groupedSections = useMemo(() => {
    return TOOL_GROUPS.map((group) => {
      const items = group.toolIds
        .map((id) => toolsById.get(id))
        .filter((tool): tool is PDFTool => {
          if (!tool) return false;
          if (!normalizedQuery) return true;
          const localized = getLocalizedTool(tool);
          const haystack = `${tool.name} ${tool.description} ${localized.name} ${localized.description} ${group.labelEn}`.toLowerCase();
          return haystack.includes(normalizedQuery);
        });

      const title =
        language === 'mr' ? group.labelMr : language === 'hi' ? group.labelHi : group.labelEn;

      return { ...group, title, items };
    }).filter((section) => section.items.length > 0);
  }, [toolsById, normalizedQuery, language, t]);

  const totalMatches = groupedSections.reduce((sum, s) => sum + s.items.length, 0);

  const containerGridClass =
    viewMode === 'grid'
      ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4'
      : 'grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4';

  const renderToolCard = (tool: PDFTool) => {
    const { name, description } = getLocalizedTool(tool);
    const pinned = isFavorite(tool.id);

    if (viewMode === 'grid') {
      return (
        <div
          key={tool.id}
          className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl transition-all active:scale-[0.98] hover:border-blue-300 dark:hover:border-blue-700 shadow-2xs"
        >
          <Link
            to={tool.path}
            className="flex flex-col items-start justify-between gap-3.5 p-4 pt-5 min-h-[124px] rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <i className={`fas ${tool.icon} text-lg`}></i>
            </div>
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2 w-full">
              {name}
            </h3>
          </Link>

          {/* Favorite Star Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavorite(tool.id);
            }}
            aria-label={pinned ? t('unpinTool') : t('pinTool')}
            title={pinned ? t('unpinTool') : t('pinTool')}
            className={`absolute top-1.5 right-1.5 w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              pinned
                ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                : 'text-slate-300 dark:text-slate-600 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <i className={`${pinned ? 'fas' : 'far'} fa-star text-base`}></i>
          </button>
        </div>
      );
    }

    return (
      <div
        key={tool.id}
        className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl transition-all active:scale-[0.98] hover:border-blue-300 dark:hover:border-blue-700 shadow-2xs"
      >
        <Link
          to={tool.path}
          className="flex items-start gap-4 p-4 pr-14 min-h-[88px] rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
            <i className={`fas ${tool.icon} text-lg`}></i>
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              {name}
            </h3>
            <p className="text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed mt-1 line-clamp-2">
              {description}
            </p>
          </div>
        </Link>

        {/* Favorite Star Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleFavorite(tool.id);
          }}
          aria-label={pinned ? t('unpinTool') : t('pinTool')}
          title={pinned ? t('unpinTool') : t('pinTool')}
          className={`absolute top-2.5 right-2.5 w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            pinned
              ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
              : 'text-slate-300 dark:text-slate-600 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <i className={`${pinned ? 'fas' : 'far'} fa-star text-base`}></i>
        </button>
      </div>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6 sm:space-y-8 min-w-0">
      {/* Page Title, View Switcher & Search Bar */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {language === 'mr' ? 'सर्व PDF साधने' : language === 'hi' ? 'सभी PDF टूल्स' : 'All PDF Tools'}
            </h1>
            <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
              {language === 'mr'
                ? 'तुमच्या सर्व कागदपत्रांसाठी जलद आणि सुरक्षित PDF साधने.'
                : language === 'hi'
                ? 'आपके सभी दस्तावेज़ों के लिए तेज़ और सुरक्षित PDF टूल्स।'
                : 'Fast, private tools for all your PDF and ID card tasks.'}
            </p>
          </div>

          {/* Grid / List View Switcher */}
          <div
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl shrink-0"
            role="group"
            aria-label={
              language === 'mr'
                ? 'लेआउट निवडा'
                : language === 'hi'
                ? 'लेआउट चुनें'
                : 'Choose layout'
            }
          >
            <button
              type="button"
              onClick={() => handleSetViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <i className="fas fa-th-large text-xs"></i>
              <span>{language === 'mr' ? 'ग्रिड' : language === 'hi' ? 'ग्रिड' : 'Grid'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSetViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <i className="fas fa-list text-xs"></i>
              <span>{language === 'mr' ? 'यादी' : language === 'hi' ? 'लिस्ट' : 'List'}</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <i className="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-base pointer-events-none"></i>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'mr'
                ? 'साधन शोधा (उदा. कॉम्प्रेस, मर्ज, आधार, स्कॅन)...'
                : language === 'hi'
                ? 'टूल खोजें (जैसे: कंप्रेस, मर्ज, आधार, स्कैन)...'
                : 'Search tools (e.g. compress, merge, Aadhaar, scan)...'
            }
            aria-label="Search tools"
            className="w-full h-12 pl-11 pr-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <i className="fas fa-xmark text-base"></i>
            </button>
          )}
        </div>
      </div>

      {/* Favorites Section (Shown when search is empty) */}
      {!normalizedQuery && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <i className="fas fa-star text-amber-500 text-sm"></i>
              <span>{t('catFavorites')}</span>
            </h2>
            {favoriteTools.length === 0 && (
              <button
                type="button"
                onClick={resetFavorites}
                className="text-[15px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {t('restoreDefaults')}
              </button>
            )}
          </div>

          {favoriteTools.length > 0 ? (
            <div className={containerGridClass}>
              {favoriteTools.map((tool) => renderToolCard(tool))}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 text-center">
              <p className="text-[15px] text-slate-600 dark:text-slate-400">
                {language === 'mr'
                  ? 'आवडते साधन जोडण्यासाठी कोणत्याही टूलवरील ★ चिन्हावर टॅप करा.'
                  : language === 'hi'
                  ? 'पसंदीदा जोड़ने के लिए किसी भी टूल पर ★ आइकन दबाएं।'
                  : 'Tap the star icon on any tool below to save it to Favorites.'}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Categorized Tools Grid / List */}
      {totalMatches > 0 ? (
        <div className="space-y-8">
          {groupedSections.map((section) => (
            <section key={section.id} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {section.title}
                </h2>
                <span className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                  {section.items.length}
                </span>
              </div>

              <div className={containerGridClass}>
                {section.items.map((tool) => renderToolCard(tool))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <p className="text-[15px] text-slate-600 dark:text-slate-400">
            {language === 'mr'
              ? `"${searchQuery}" साठी कोणतेही साधन सापडले नाही.`
              : language === 'hi'
              ? `"${searchQuery}" के लिए कोई टूल नहीं मिला।`
              : `No tools matched "${searchQuery}".`}
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[15px] font-semibold transition-colors cursor-pointer"
          >
            {language === 'mr' ? 'शोध साफ करा' : language === 'hi' ? 'खोज साफ़ करें' : 'Clear search'}
          </button>
        </div>
      )}
    </div>
  );
};

export default Tools;
