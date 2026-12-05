import React, { useState, useRef, useEffect } from 'react';
import { useLanguage, LANGUAGES } from '../i18n';

interface LanguageSelectorProps {
  compact?: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ compact = false }) => {
  const { language, setLanguage, t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentLang = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
        {LANGUAGES.map((item) => {
          const isActive = language === item.code;
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => setLanguage(item.code)}
              className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title={`${item.label} (${item.nativeLabel})`}
              aria-label={`Switch to ${item.label}`}
            >
              <span className="text-sm">{item.flag}</span>
              <span>{item.code.toUpperCase()}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="relative shrink-0" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1 sm:gap-1.5 min-h-[36px] sm:min-h-[40px] px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold shrink-0 cursor-pointer shadow-2xs"
        aria-label={t('selectLanguage')}
        aria-expanded={isOpen}
      >
        <span className="text-sm sm:text-base leading-none select-none" aria-hidden="true">
          {currentLang.flag}
        </span>
        <span className="hidden sm:inline font-medium">{currentLang.nativeLabel}</span>
        <span className="sm:hidden uppercase tracking-wider text-[11px] font-bold">{currentLang.code}</span>
        <i
          className={`fas fa-chevron-down text-[9px] text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        ></i>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-24px)] max-h-[75vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl py-2 z-[100] divide-y divide-slate-100 dark:divide-slate-800/60 animate-in fade-in duration-100">
          <div className="px-3.5 py-1.5 pb-2 text-[11px] uppercase tracking-wider font-extrabold text-slate-400 dark:text-slate-500">
            {t('selectLanguage')}
          </div>
          <div className="py-1">
            {LANGUAGES.map((item) => {
              const isSelected = language === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    setLanguage(item.code);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 font-medium'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-lg shrink-0 leading-none" aria-hidden="true">
                      {item.flag}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold leading-snug truncate">
                        {item.nativeLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-normal">
                        {item.label} · {item.region}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <i className="fas fa-check text-blue-600 dark:text-blue-400 text-xs shrink-0 ml-2"></i>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
