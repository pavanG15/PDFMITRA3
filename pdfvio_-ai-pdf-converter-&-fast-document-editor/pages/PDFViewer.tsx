import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../i18n';
import {
  useRecentFiles,
  getRecentFileById,
  getRecentFileBlob,
  isPdfFile,
  formatFileSize,
  formatRelativeTime,
} from '../utils/recentFiles';
import { universalDownload } from '../utils/universalDownload';
import { shareFileViaAndroidBridge } from '../utils/shareHelper';

interface ViewerNavState {
  blob?: Blob;
  fileUrl?: string;
  fileName?: string;
}

interface PdfPageCanvasProps {
  pdfDoc: any;
  pageNumber: number;
  zoom: number | 'fit';
  rotation: number;
  containerWidth: number;
  onVisible?: (pageNumber: number) => void;
  registerRef: (pageNumber: number, el: HTMLDivElement | null) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  zoom,
  rotation,
  containerWidth,
  registerRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pageStatus, setPageStatus] = useState<'rendering' | 'ready' | 'error'>('rendering');
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: Math.min(containerWidth || 340, 760),
    height: Math.round(Math.min(containerWidth || 340, 760) * 1.414),
  });

  useEffect(() => {
    let cancelled = false;
    let renderTask: any = null;

    const renderPage = async () => {
      if (!pdfDoc || !canvasRef.current) return;
      setPageStatus('rendering');

      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1, rotation });
        const availableWidth = Math.max(260, (containerWidth || 360) - 24);
        const fitScale = Math.min(availableWidth / baseViewport.width, 2.2);
        const cssScale = zoom === 'fit' ? fitScale : zoom;

        const viewport = page.getViewport({ scale: cssScale, rotation });
        const dpr = Math.min(window.devicePixelRatio || 1, 2.25);

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const cssWidth = Math.round(viewport.width);
        const cssHeight = Math.round(viewport.height);
        setDimensions({ width: cssWidth, height: cssHeight });

        canvas.width = Math.max(1, Math.round(viewport.width * dpr));
        canvas.height = Math.max(1, Math.round(viewport.height * dpr));
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cssWidth, cssHeight);

        renderTask = page.render({
          canvasContext: ctx,
          viewport,
        });

        await renderTask.promise;
        if (!cancelled) {
          setPageStatus('ready');
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'RenderingCancelledException') return;
        console.warn(`[PDFViewer] Render error on page ${pageNumber}:`, err);
        setPageStatus('error');
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        // Ignore cancel errors
      }
    };
  }, [pdfDoc, pageNumber, zoom, rotation, containerWidth]);

  return (
    <div
      ref={(el) => registerRef(pageNumber, el)}
      data-page-number={pageNumber}
      className="flex flex-col items-center gap-2"
    >
      <div
        className="relative bg-white rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
        style={{
          width: `${dimensions.width}px`,
          minHeight: `${dimensions.height}px`,
        }}
      >
        <canvas ref={canvasRef} className="block" />
        {pageStatus === 'rendering' && (
          <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
            <i className="fas fa-spinner fa-spin text-blue-600 text-lg"></i>
          </div>
        )}
        {pageStatus === 'error' && (
          <div className="absolute inset-0 bg-slate-50 flex flex-col items-center justify-center gap-1 text-slate-500 text-sm p-4 text-center">
            <i className="fas fa-triangle-exclamation text-amber-500"></i>
            <span>Unable to render page {pageNumber}</span>
          </div>
        )}
      </div>
      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        {pageNumber}
      </span>
    </div>
  );
};

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

const PDFViewer: React.FC = () => {
  const { language } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { recentFiles } = useRecentFiles();

  const recentPdfFiles = recentFiles.filter((f) => isPdfFile(f.fileName, f.mimeType));

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const activePdfDocRef = useRef<any>(null);

  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [currentBlob, setCurrentBlob] = useState<Blob | null>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInputValue, setPageInputValue] = useState<string>('1');
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [rotation, setRotation] = useState<number>(0);
  const [containerWidth, setContainerWidth] = useState<number>(760);

  const [status, setStatus] = useState<'empty' | 'loading' | 'ready' | 'password' | 'error'>('empty');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [passwordError, setPasswordError] = useState<string>('');
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [pendingBuffer, setPendingBuffer] = useState<ArrayBuffer | null>(null);

  // Measure reading stage width for responsive Fit Width
  useEffect(() => {
    const updateWidth = () => {
      if (stageRef.current) {
        const w = stageRef.current.clientWidth;
        if (w > 0) setContainerWidth(Math.min(w, 920));
      } else {
        setContainerWidth(Math.min(window.innerWidth - 32, 920));
      }
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    if (stageRef.current) ro.observe(stageRef.current);
    window.addEventListener('resize', updateWidth);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateWidth);
    };
  }, [status]);

  // Cleanup active pdf.js document on unmount
  useEffect(() => {
    return () => {
      try {
        activePdfDocRef.current?.destroy?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const ensurePdfJsReady = useCallback((): any => {
    const pdfjs = (window as any).pdfjsLib;
    if (!pdfjs) return null;
    if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    return pdfjs;
  }, []);

  const loadPdfFromBuffer = useCallback(
    async (buffer: ArrayBuffer, name: string, blob: Blob, password?: string) => {
      const pdfjs = ensurePdfJsReady();
      if (!pdfjs) {
        setStatus('error');
        setErrorMessage(
          language === 'mr'
            ? 'PDF इंजिन लोड होत आहे. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.'
            : language === 'hi'
            ? 'PDF इंजन लोड हो रहा है। कृपया कुछ सेकंड बाद पुनः प्रयास करें।'
            : 'PDF viewer engine is still loading. Please try again in a moment.'
        );
        return;
      }

      setStatus('loading');
      setErrorMessage('');
      setPasswordError('');

      try {
        // Copy buffer so pdf.js worker transfer doesn't detach our original copy
        const dataCopy = new Uint8Array(buffer.slice(0));
        const loadingTask = pdfjs.getDocument({
          data: dataCopy,
          password: password || undefined,
        });
        const loadedDoc = await loadingTask.promise;

        // Destroy any previously opened PDF cleanly
        try {
          activePdfDocRef.current?.destroy?.();
        } catch {
          // ignore
        }

        activePdfDocRef.current = loadedDoc;
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages || 1);
        setCurrentPage(1);
        setPageInputValue('1');
        setZoom('fit');
        setRotation(0);
        setFileName(name);
        setFileSize(blob.size);
        setCurrentBlob(blob);
        setPendingBuffer(null);
        setPasswordInput('');
        setStatus('ready');
      } catch (err: any) {
        if (err?.name === 'PasswordException') {
          setFileName(name);
          setFileSize(blob.size);
          setCurrentBlob(blob);
          setPendingBuffer(buffer);
          setStatus('password');
          if (password) {
            setPasswordError(
              language === 'mr'
                ? 'चुकीचा पासवर्ड. कृपया पुन्हा प्रयत्न करा.'
                : language === 'hi'
                ? 'गलत पासवर्ड। कृपया पुनः प्रयास करें।'
                : 'Incorrect password. Please try again.'
            );
          }
          return;
        }
        console.error('[PDFViewer] Failed to open PDF:', err);
        setStatus('error');
        setErrorMessage(
          language === 'mr'
            ? 'ही PDF फाईल उघडता आली नाही. कृपया वैध PDF निवडा.'
            : language === 'hi'
            ? 'यह PDF फ़ाइल नहीं खुल सकी। कृपया एक मान्य PDF चुनें।'
            : 'Could not open this PDF file. Please check the file and try again.'
        );
      }
    },
    [ensurePdfJsReady, language]
  );

  const openBlobInViewer = useCallback(
    async (blob: Blob, name: string) => {
      const buffer = await blob.arrayBuffer();
      await loadPdfFromBuffer(buffer, name, blob);
    },
    [loadPdfFromBuffer]
  );

  // Load automatically from ?recent=<id> or router state
  useEffect(() => {
    const recentId = searchParams.get('recent');
    const navState = (location.state || {}) as ViewerNavState;

    const loadInitial = async () => {
      if (recentId) {
        setStatus('loading');
        const entry = getRecentFileById(recentId);
        const blob = await getRecentFileBlob(recentId);
        if (blob) {
          await openBlobInViewer(blob, entry?.fileName || 'Document.pdf');
          return;
        }
        setStatus('error');
        setFileName(entry?.fileName || '');
        setErrorMessage(
          language === 'mr'
            ? 'ही फाईल कॅशेमध्ये उपलब्ध नाही. कृपया तुमच्या डिव्हाइसमधून उघडा.'
            : language === 'hi'
            ? 'यह फ़ाइल कैश में उपलब्ध नहीं है। कृपया अपने डिवाइस से चुनें।'
            : 'This file is no longer cached in browser memory. Open it from your device Downloads folder below.'
        );
        return;
      }

      if (navState.blob instanceof Blob) {
        await openBlobInViewer(navState.blob, navState.fileName || 'Document.pdf');
        return;
      }

      if (navState.fileUrl) {
        try {
          setStatus('loading');
          const res = await fetch(navState.fileUrl);
          const blob = await res.blob();
          await openBlobInViewer(blob, navState.fileName || 'Document.pdf');
        } catch {
          setStatus('empty');
        }
      }
    };

    void loadInitial();
  }, [searchParams, location.state, openBlobInViewer, language]);

  // Track visible page while scrolling naturally
  useEffect(() => {
    if (status !== 'ready' || numPages <= 1) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage = currentPage;
        let bestRatio = 0;
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const num = Number((entry.target as HTMLElement).dataset.pageNumber);
            if (!Number.isNaN(num)) {
              bestRatio = entry.intersectionRatio;
              bestPage = num;
            }
          }
        });
        if (bestRatio > 0) {
          setCurrentPage(bestPage);
          setPageInputValue(String(bestPage));
        }
      },
      { threshold: [0.35, 0.6] }
    );

    pageRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [status, numPages, zoom, rotation]);

  const registerPageRef = useCallback((pageNumber: number, el: HTMLDivElement | null) => {
    if (el) {
      pageRefs.current.set(pageNumber, el);
    } else {
      pageRefs.current.delete(pageNumber);
    }
  }, []);

  const jumpToPage = (target: number) => {
    if (!numPages) return;
    const clamped = Math.max(1, Math.min(numPages, target));
    setCurrentPage(clamped);
    setPageInputValue(String(clamped));
    const el = pageRefs.current.get(clamped);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInputValue, 10);
    if (!Number.isNaN(parsed)) {
      jumpToPage(parsed);
    } else {
      setPageInputValue(String(currentPage));
    }
  };

  const handleZoomIn = () => {
    setZoom((prev) => {
      const currentNum = prev === 'fit' ? 1 : prev;
      const next = ZOOM_STEPS.find((s) => s > currentNum + 0.01);
      return next ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
    });
  };

  const handleZoomOut = () => {
    setZoom((prev) => {
      const currentNum = prev === 'fit' ? 1 : prev;
      const smaller = [...ZOOM_STEPS].reverse().find((s) => s < currentNum - 0.01);
      return smaller ?? ZOOM_STEPS[0];
    });
  };

  const handleToggleFitWidth = () => {
    setZoom((prev) => (prev === 'fit' ? 1.25 : 'fit'));
  };

  const handleRotate = () => {
    setRotation((prev) => (prev + 90) % 360);
  };

  const handleLocalFilePick = async (file: File | undefined) => {
    if (!file) return;
    if (searchParams.get('recent')) {
      setSearchParams({}, { replace: true });
    }
    await openBlobInViewer(file, file.name);
  };

  const handleOpenRecentItem = (id: string) => {
    setSearchParams({ recent: id });
  };

  const handleUnlockPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingBuffer || !currentBlob || !passwordInput) return;
    await loadPdfFromBuffer(pendingBuffer, fileName || 'Document.pdf', currentBlob, passwordInput);
  };

  const handleDownload = async () => {
    if (!currentBlob) return;
    await universalDownload(currentBlob, fileName || 'Document.pdf', 'application/pdf');
  };

  const handleShare = async () => {
    if (!currentBlob) return;
    try {
      await shareFileViaAndroidBridge(currentBlob, fileName || 'Document.pdf');
    } catch (err) {
      console.warn('[PDFViewer] Share failed:', err);
    }
  };

  const handlePrint = async () => {
    if (!pdfDoc || isPrinting) return;
    setIsPrinting(true);

    try {
      const pageDataUrls: string[] = [];
      const pagesToPrint = Math.min(pdfDoc.numPages, 30);

      for (let p = 1; p <= pagesToPrint; p++) {
        const page = await pdfDoc.getPage(p);
        const viewport = page.getViewport({ scale: 1.8, rotation });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
          pageDataUrls.push(canvas.toDataURL('image/png'));
        }
      }

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(`<!DOCTYPE html><html><head><title>${fileName || 'PDF Print'}</title><style>
          @page { margin: 0; }
          body { margin: 0; padding: 0; background: #fff; }
          img { display: block; width: 100%; height: auto; page-break-after: always; }
          img:last-child { page-break-after: auto; }
        </style></head><body>${pageDataUrls
          .map((url) => `<img src="${url}" />`)
          .join('')}</body></html>`);
        doc.close();

        iframe.onload = () => {
          setTimeout(() => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
            } finally {
              setTimeout(() => {
                try {
                  document.body.removeChild(iframe);
                } catch {
                  // ignore
                }
              }, 1500);
            }
          }, 250);
        };
      }
    } catch (err) {
      console.error('[PDFViewer] Print error:', err);
    } finally {
      setIsPrinting(false);
    }
  };

  const handleCloseDocument = () => {
    try {
      activePdfDocRef.current?.destroy?.();
    } catch {
      // ignore
    }
    activePdfDocRef.current = null;
    setPdfDoc(null);
    setCurrentBlob(null);
    setFileName('');
    setFileSize(0);
    setNumPages(0);
    setStatus('empty');
    if (searchParams.get('recent')) {
      setSearchParams({}, { replace: true });
    }
  };

  const zoomLabel = zoom === 'fit' ? (language === 'mr' ? 'फिट' : language === 'hi' ? 'फ़िट' : 'Fit') : `${Math.round(zoom * 100)}%`;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          void handleLocalFilePick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Document Active Header & Sticky Reading Controls */}
      {status === 'ready' && pdfDoc ? (
        <div className="space-y-4">
          {/* Top Document Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 w-full max-w-full">
            {/* Full-width Row 1 on small screens: Back button + File name & Meta with ellipsis */}
            <div className="flex items-center gap-3 min-w-0 w-full sm:flex-1">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <i className="fas fa-arrow-left text-sm"></i>
              </button>

              <div className="min-w-0 flex-1 overflow-hidden">
                <h1
                  className="text-[15px] sm:text-[16px] font-semibold text-slate-900 dark:text-white truncate"
                  title={fileName || 'Document.pdf'}
                >
                  {fileName || 'Document.pdf'}
                </h1>
                <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1.5 sm:gap-2 tabular-nums truncate mt-0.5">
                  <span className="truncate">
                    {numPages}{' '}
                    {numPages === 1
                      ? language === 'mr'
                        ? 'पान'
                        : language === 'hi'
                        ? 'पेज'
                        : 'page'
                      : language === 'mr'
                      ? 'पाने'
                      : language === 'hi'
                      ? 'पेज'
                      : 'pages'}
                  </span>
                  {fileSize > 0 && (
                    <>
                      <span aria-hidden="true" className="shrink-0">·</span>
                      <span className="shrink-0">{formatFileSize(fileSize)}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Row 2 on small screens, right side on desktop: Action Buttons */}
            <div className="flex items-center justify-end gap-2 shrink-0 w-full sm:w-auto pt-2 sm:pt-0 border-t border-slate-100 dark:border-slate-800/80 sm:border-t-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 sm:flex-none min-h-[40px] sm:min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-center whitespace-nowrap"
              >
                {language === 'mr' ? 'दुसरी PDF उघडा' : language === 'hi' ? 'दूसरी PDF खोलें' : 'Open another'}
              </button>
              <button
                type="button"
                onClick={handleCloseDocument}
                aria-label="Close document"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <i className="fas fa-xmark text-base"></i>
              </button>
            </div>
          </div>

          {/* Sticky Reading & Action Toolbar */}
          <div className="sticky top-16 sm:top-[68px] z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 rounded-2xl p-2 sm:p-2.5 flex flex-wrap items-center justify-center sm:justify-between gap-2 sm:gap-2.5 w-full max-w-full">
            {/* Group 1: Page Navigation */}
            <div className="flex items-center justify-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => jumpToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Previous page"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <i className="fas fa-chevron-left text-xs"></i>
              </button>

              <form onSubmit={handlePageInputSubmit} className="flex items-center gap-1 sm:gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  value={pageInputValue}
                  onChange={(e) => setPageInputValue(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={handlePageInputSubmit}
                  aria-label="Page number"
                  className="w-11 sm:w-12 h-10 sm:h-11 text-center rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-600"
                />
                <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums px-0.5">
                  / {numPages}
                </span>
              </form>

              <button
                type="button"
                onClick={() => jumpToPage(currentPage + 1)}
                disabled={currentPage >= numPages}
                aria-label="Next page"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <i className="fas fa-chevron-right text-xs"></i>
              </button>
            </div>

            {/* Group 2: Zoom Controls */}
            <div className="flex items-center justify-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleZoomOut}
                aria-label="Zoom out"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <i className="fas fa-magnifying-glass-minus text-sm"></i>
              </button>

              <button
                type="button"
                onClick={handleToggleFitWidth}
                title="Toggle Fit Width"
                className="min-h-[40px] sm:min-h-[44px] min-w-[54px] sm:min-w-[60px] px-2 sm:px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 tabular-nums transition-colors cursor-pointer"
              >
                {zoomLabel}
              </button>

              <button
                type="button"
                onClick={handleZoomIn}
                aria-label="Zoom in"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <i className="fas fa-magnifying-glass-plus text-sm"></i>
              </button>
            </div>

            {/* Group 3: Rotate, Print, Share, Download Actions */}
            <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap shrink-0">
              <button
                type="button"
                onClick={handleRotate}
                title="Rotate 90°"
                aria-label="Rotate 90 degrees"
                className="min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <i className="fas fa-rotate-right text-xs sm:text-sm"></i>
                <span className="hidden sm:inline">
                  {language === 'mr' ? 'फिरवा' : language === 'hi' ? 'घुमाएं' : 'Rotate'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handlePrint()}
                disabled={isPrinting}
                title="Print PDF"
                aria-label="Print PDF"
                className="min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <i className={`fas ${isPrinting ? 'fa-spinner fa-spin' : 'fa-print'} text-xs sm:text-sm`}></i>
                <span className="hidden sm:inline">
                  {language === 'mr' ? 'प्रिंट' : language === 'hi' ? 'प्रिंट' : 'Print'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                title="Share PDF"
                aria-label="Share PDF"
                className="min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <i className="fas fa-share-nodes text-xs sm:text-sm"></i>
                <span className="hidden sm:inline">
                  {language === 'mr' ? 'शेअर' : language === 'hi' ? 'शेयर' : 'Share'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownload()}
                className="min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer"
              >
                <i className="fas fa-download text-xs"></i>
                <span>{language === 'mr' ? 'डाऊनलोड' : language === 'hi' ? 'डाउनलोड' : 'Download'}</span>
              </button>
            </div>
          </div>

          {/* Reading Stage */}
          <div
            ref={stageRef}
            className="w-full overflow-x-auto bg-slate-100/90 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 rounded-2xl py-6 px-3 sm:px-6"
          >
            <div className="flex flex-col items-center gap-6 min-w-fit">
              {Array.from({ length: numPages }, (_, idx) => idx + 1).map((pageNum) => (
                <PdfPageCanvas
                  key={`${pageNum}_${rotation}`}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  zoom={zoom}
                  rotation={rotation}
                  containerWidth={containerWidth}
                  registerRef={registerPageRef}
                />
              ))}
            </div>
          </div>
        </div>
      ) : status === 'loading' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <i className="fas fa-spinner fa-spin text-blue-600 text-2xl"></i>
          <p className="text-[15px] font-medium text-slate-700 dark:text-slate-300">
            {language === 'mr' ? 'PDF लोड होत आहे...' : language === 'hi' ? 'PDF लोड हो रही है...' : 'Opening PDF...'}
          </p>
        </div>
      ) : status === 'password' ? (
        <div className="max-w-md mx-auto bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {language === 'mr' ? 'पासवर्ड संरक्षित PDF' : language === 'hi' ? 'पासवर्ड सुरक्षित PDF' : 'Password Protected PDF'}
            </h1>
            <p className="text-[15px] text-slate-600 dark:text-slate-400">
              {fileName}
            </p>
          </div>

          <form onSubmit={handleUnlockPassword} className="space-y-3">
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder={
                language === 'mr' ? 'PDF पासवर्ड टाका' : language === 'hi' ? 'PDF पासवर्ड दर्ज करें' : 'Enter PDF password'
              }
              className="w-full h-12 px-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[15px] text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              autoFocus
            />
            {passwordError && (
              <p className="text-sm text-rose-600 dark:text-rose-400">{passwordError}</p>
            )}
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[15px] font-semibold transition-colors cursor-pointer"
              >
                {language === 'mr' ? 'PDF उघडा' : language === 'hi' ? 'PDF खोलें' : 'Unlock & View'}
              </button>
              <button
                type="button"
                onClick={handleCloseDocument}
                className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-[15px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {language === 'mr' ? 'रद्द करा' : language === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Empty / Error State with Device File Picker + Recent Downloaded PDFs */
        <div className="space-y-8">
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {language === 'mr' ? 'PDF व्ह्यूअर' : language === 'hi' ? 'PDF व्यूअर' : 'PDF Viewer'}
            </h1>
            <p className="text-[15px] text-slate-600 dark:text-slate-400">
              {language === 'mr'
                ? 'डाऊनलोड केलेली किंवा फोनमधील कोणतीही PDF झूम, रोटेट आणि प्रिंटसह तपासा.'
                : language === 'hi'
                ? 'डाउनलोड की गई या अपने फोन की कोई भी PDF ज़ूम, रोटेट और प्रिंट के साथ देखें।'
                : 'Inspect downloaded or local PDFs with zoom, page jump, rotate, print, and share.'}
            </p>
          </div>

          {status === 'error' && errorMessage && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex items-start gap-3">
              <i className="fas fa-circle-info text-amber-600 dark:text-amber-400 mt-0.5 shrink-0"></i>
              <div className="text-[15px] text-amber-900 dark:text-amber-200">
                {fileName ? <span className="font-semibold">{fileName}: </span> : null}
                {errorMessage}
              </div>
            </div>
          )}

          {/* Open PDF Dropzone Card */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              void handleLocalFilePick(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`bg-white dark:bg-slate-900 border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center space-y-4 transition-colors cursor-pointer ${
              isDragging
                ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                : 'border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500'
            }`}
          >
            <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
              <i className="fas fa-file-pdf text-2xl"></i>
            </div>

            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {language === 'mr'
                  ? 'तुमच्या डिव्हाइसमधून PDF निवडा'
                  : language === 'hi'
                  ? 'अपने डिवाइस से PDF चुनें'
                  : 'Open a PDF from your device'}
              </h2>
              <p className="text-[15px] text-slate-600 dark:text-slate-400">
                {language === 'mr'
                  ? '१००% खाजगी — फाईल कधीही सर्व्हरवर अपलोड होत नाही.'
                  : language === 'hi'
                  ? '100% निजी — फ़ाइल कभी सर्वर पर अपलोड नहीं होती।'
                  : '100% private — your PDF stays on your device.'}
              </p>
            </div>

            <div>
              <span className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[15px] font-semibold transition-colors">
                <i className="fas fa-folder-open text-sm"></i>
                <span>
                  {language === 'mr' ? 'PDF फाईल निवडा' : language === 'hi' ? 'PDF फ़ाइल चुनें' : 'Choose PDF File'}
                </span>
              </span>
            </div>
          </div>

          {/* Recently Downloaded PDFs Quick List */}
          {recentPdfFiles.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {language === 'mr'
                  ? 'अलीकडे डाऊनलोड केलेल्या PDF'
                  : language === 'hi'
                  ? 'हाल ही में डाउनलोड की गई PDF'
                  : 'Recently downloaded PDFs'}
              </h2>

              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {recentPdfFiles.map((file) => {
                  const sizeStr = formatFileSize(file.sizeBytes);
                  const timeStr = formatRelativeTime(file.timestamp, language);
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => handleOpenRecentItem(file.id)}
                      className="w-full text-left flex items-center justify-between gap-3 px-4 py-3.5 min-h-[64px] hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <i className="fas fa-file-pdf text-base"></i>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[15px] font-medium text-slate-900 dark:text-white truncate">
                            {file.fileName}
                          </div>
                          <div className="text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {[file.toolLabel, sizeStr, timeStr].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      </div>
                      <span className="text-sm font-medium text-blue-600 dark:text-blue-400 shrink-0">
                        {language === 'mr' ? 'पहा' : language === 'hi' ? 'देखें' : 'View'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};

export default PDFViewer;
