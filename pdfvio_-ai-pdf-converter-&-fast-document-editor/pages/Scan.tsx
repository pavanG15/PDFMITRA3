import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Cropper from 'react-easy-crop';
import { ProcessingState } from '../types';
import {
  shareFileViaAndroidBridge,
  downloadFileWithAd,
  triggerBrowserDownload,
  showBannerAd,
  hideBannerAd,
  isAndroidBridgeAvailable,
  openSavedFileSafely,
  shareSavedFileSafely,
  triggerInterstitialAd,
  saveFileViaWebViewOrBrowser,
} from '../utils/shareHelper';
import { isPremiumUser } from '../utils/billing';
import DownloadSuccessAdArea from '../components/DownloadSuccessAdArea';
import RemoveAdsCard from '../components/RemoveAdsCard';
import QuickCompressModal from '../components/QuickCompressModal';
import {
  scanImageWithGoogleAI,
  isAndroidScannerAvailable,
  launchNativeScannerIfAvailable,
} from '../utils/geminiScanner';
import {
  CompressionPreset,
  ExportFileFormat,
  PageExportMode,
  SavedLocationFeedback,
  formatBytes,
  calculateLiveEstimates,
  buildExportBundle,
} from '../utils/exportCompressionHelper';
import {
  saveScanDraft,
  loadScanDraft,
  clearScanDraft,
  getMemoryScanDraft,
  setMemoryScanDraft,
  getMemoryFolderName,
  CapturedPage,
  ScanFilter,
} from '../utils/scanDraftStorage';

// Access external libraries from the window object
declare const jspdf: any;
declare const jscanify: any;
declare const JSZip: any;

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;

const generateId = () => {
  if (typeof crypto !== 'undefined' && (crypto as any).randomUUID) {
    return (crypto as any).randomUUID();
  }
  return `${Math.random().toString(36).substring(2, 11)}-${Date.now().toString(36)}`;
};

// Fit an image into an A4 page while preserving its aspect ratio (centered)
const addImageFitted = (doc: any, page: CapturedPage) => {
  const imgW = page.width || A4_WIDTH_MM;
  const imgH = page.height || A4_HEIGHT_MM;
  const scale = Math.min(A4_WIDTH_MM / imgW, A4_HEIGHT_MM / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  const x = (A4_WIDTH_MM - w) / 2;
  const y = (A4_HEIGHT_MM - h) / 2;
  doc.addImage(page.processed, 'JPEG', x, y, w, h);
};

// Draw source image onto a fresh canvas sized to that image
const drawImageToFreshCanvas = (img: HTMLImageElement): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0);
  }
  return canvas;
};

// Apply pixel filter to a canvas context
const applyPixelFilterToCanvas = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  filter: ScanFilter
) => {
  if (filter === 'none') return;

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    if (filter === 'grayscale') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      data[i] = lum;
      data[i + 1] = lum;
      data[i + 2] = lum;
    } else if (filter === 'bw') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const val = lum > 128 ? 255 : 0;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
    } else if (filter === 'magic_color') {
      data[i] = Math.min(255, Math.max(0, (r - 128) * 1.25 + 128 + 12));
      data[i + 1] = Math.min(255, Math.max(0, (g - 128) * 1.25 + 128 + 12));
      data[i + 2] = Math.min(255, Math.max(0, (b - 128) * 1.25 + 128 + 12));
    } else if (filter === 'document') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const val = lum > 155 ? 255 : Math.max(0, lum * 0.5);
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
    }
  }

  ctx.putImageData(imageData, 0, 0);
};

/**
 * Safely loads an image with crossOrigin only on remote HTTP URLs,
 * handles immediate in-memory cache completion, and enforces a safety timeout
 * so that WebViews and Safari never hang indefinitely on data: or blob: URIs.
 */
const loadImageSafely = (
  src: string,
  timeoutMs: number = 6000
): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    if (!src) {
      return reject(new Error('Empty image source'));
    }

    const img = new Image();
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Image load timed out'));
      }
    }, timeoutMs);

    // CRITICAL: NEVER set crossOrigin on data: or blob: URLs (causes silent hang in WebViews)
    if (src.startsWith('http://') || src.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }

    const onComplete = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(img);
      }
    };

    img.onload = onComplete;
    img.onerror = (e) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error('Image failed to load'));
      }
    };

    img.src = src;

    // In-memory synchronously decoded image check
    if (img.complete && img.naturalWidth > 0) {
      onComplete();
    }
  });
};

const Scan: React.FC = () => {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const allFileInputRef = useRef<HTMLInputElement>(null);
  const longPressTimerRef = useRef<any>(null);
  const touchStartCoordRef = useRef<{ x: number; y: number } | null>(null);
  const scannerRef = useRef<any>(null);
  const pageCounterRef = useRef(0);
  const dragItemIndex = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uiStepRef = useRef<'camera' | 'gallery' | 'preview'>('gallery');
  const isSelectModeRef = useRef<boolean>(false);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedPages, setCapturedPages] = useState<CapturedPage[]>(() => getMemoryScanDraft());
  const [uiStep, setUiStep] = useState<'camera' | 'gallery' | 'preview'>('gallery');

  const [previewPage, setPreviewPage] = useState<CapturedPage | null>(null);
  const [isFlashOn, setIsFlashOn] = useState(false);
  const [isAutoMode, setIsAutoMode] = useState(true);
  const [activeTrack, setActiveTrack] = useState<MediaStreamTrack | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);

  // Snackbar Toast State with Action
  const [snackbar, setSnackbar] = useState<{
    visible: boolean;
    message: string;
    actionLabel?: string;
    onAction?: () => void;
    timerId?: any;
  }>({
    visible: false,
    message: '',
  });

  const showSnackbar = useCallback((message: string, actionLabel?: string, onAction?: () => void) => {
    setSnackbar((prev) => {
      if (prev.timerId) clearTimeout(prev.timerId);
      const timerId = setTimeout(() => {
        setSnackbar((s) => ({ ...s, visible: false }));
      }, 5500);
      return {
        visible: true,
        message,
        actionLabel,
        onAction,
        timerId,
      };
    });
  }, []);

  // Cropping State
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);
  const [isCropping, setIsCropping] = useState(false);

  // Project & Export State
  const [folderName, setFolderName] = useState<string>(() => getMemoryFolderName());
  const [isRenamingFolder, setIsRenamingFolder] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [exportFormat, setExportFormat] = useState<'PDF' | 'JPG'>('PDF');

  // Menus & Modals
  const [showTopMenu, setShowTopMenu] = useState(false);
  const [selectedMenuPage, setSelectedMenuPage] = useState<CapturedPage | null>(null);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [editingPageName, setEditingPageName] = useState<string>('');
  const [renameModalPage, setRenameModalPage] = useState<CapturedPage | null>(null);
  const [renameInputVal, setRenameInputVal] = useState<string>('');

  // Persistent Draft & Protective Modal State (Initialized immediately if memory draft exists)
  const [draftLoaded, setDraftLoaded] = useState<boolean>(() => getMemoryScanDraft().length > 0);
  const [confirmModalState, setConfirmModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
    onCancel?: () => void;
  } | null>(null);

  // Share Modal Toggles
  const [enablePassword, setEnablePassword] = useState(false);
  const [pdfPassword, setPdfPassword] = useState('');
  const [enableOCR, setEnableOCR] = useState(false);
  const [saveSeparately, setSaveSeparately] = useState(false);

  // Multi-select State
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Processing & Result State
  const [state, setState] = useState<ProcessingState>({ status: 'idle', progress: 0 });
  const [hasDownloaded, setHasDownloaded] = useState<boolean>(false);
  const [isPreDownloadAdOpen, setIsPreDownloadAdOpen] = useState<boolean>(false);
  const [adCountdown, setAdCountdown] = useState<number>(2);
  const [isSuccessAnimating, setIsSuccessAnimating] = useState<boolean>(false);
  const pendingDownloadActionRef = useRef<(() => Promise<void>) | null>(null);
  const [quickCompressModalOpen, setQuickCompressModalOpen] = useState<boolean>(false);

  // Advanced Export, Compression & Share System State
  const [compressionPreset, setCompressionPreset] = useState<CompressionPreset>('medium'); // Default: Medium Compress (Balanced - 70%)
  const [exportFormatSelection, setExportFormatSelection] = useState<ExportFileFormat>('PDF');
  const [pageExportMode, setPageExportMode] = useState<PageExportMode>('merged');
  const [savedFeedback, setSavedFeedback] = useState<SavedLocationFeedback | null>(null);
  const [currentResultBlob, setCurrentResultBlob] = useState<Blob | null>(null);
  const [currentResultMime, setCurrentResultMime] = useState<string>('application/pdf');
  const [isExportingAction, setIsExportingAction] = useState<boolean>(false);
  const [isCompressionHighlighted, setIsCompressionHighlighted] = useState<boolean>(false);
  const compressionSectionRef = useRef<HTMLDivElement>(null);

  // Targets for export (all pages or selected pages)
  const targetPages = useMemo(() => {
    return isSelectMode && selectedIds.size > 0
      ? capturedPages.filter((p) => selectedIds.has(p.id))
      : capturedPages;
  }, [capturedPages, isSelectMode, selectedIds]);

  // Live real-time estimated file sizes for all 3 compression presets
  const liveEstimates = useMemo(() => {
    return calculateLiveEstimates(
      targetPages.length || 1,
      exportFormatSelection,
      pageExportMode
    );
  }, [targetPages.length, exportFormatSelection, pageExportMode]);

  // Currently selected preset estimate
  const currentEstimate = useMemo(() => {
    if (compressionPreset === 'original') return liveEstimates.original;
    if (compressionPreset === 'medium') return liveEstimates.medium;
    return liveEstimates.extreme;
  }, [compressionPreset, liveEstimates]);


  // Stop camera helper that safely cleans up tracks
  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore errors
        }
      });
      streamRef.current = null;
    }
    setStream(null);
    setActiveTrack(null);
    setIsFlashOn(false);
  }, []);

  const stopCamera = useCallback(() => {
    stopCameraTracks();
    setUiStep('gallery');
  }, [stopCameraTracks]);

  // Process incoming image (from Camera, File Upload, or Android Bridge)
  const processImage = useCallback(
    async (imageSrc: string, knownWidth?: number, knownHeight?: number, customName?: string) => {
      if (!imageSrc) return;

      // If dimensions are already known (e.g. direct canvas capture), add page immediately without image reload!
      if (knownWidth && knownHeight && knownWidth > 0 && knownHeight > 0) {
        pageCounterRef.current += 1;
        const newPage: CapturedPage = {
          rawOriginal: imageSrc,
          original: imageSrc,
          processed: imageSrc,
          filter: 'none',
          id: generateId(),
          name: customName || `Page ${pageCounterRef.current}`,
          date: new Date().toLocaleDateString('en-GB'),
          width: knownWidth,
          height: knownHeight,
        };
        setCapturedPages((prev) => [...prev, newPage]);
        setState({ status: 'idle', progress: 0 });
        if (!isAutoMode) {
          stopCamera();
        }
        return;
      }

      setState({ status: 'processing', progress: 40, message: 'Processing Document...' });

      try {
        const img = await loadImageSafely(imageSrc, 5000);
        let finalCanvas: HTMLCanvasElement | null = null;

        // Safe paper extraction only if jscanify and OpenCV are cleanly loaded
        if (isAutoMode && scannerRef.current && (window as any).cv) {
          try {
            const w = img.naturalWidth || img.width;
            const h = img.naturalHeight || img.height;
            if (w > 0 && h > 0) {
              finalCanvas = scannerRef.current.extractPaper(img, w, h);
            }
          } catch (e) {
            console.warn('Auto extraction failed, falling back to clean canvas', e);
          }
        }

        if (!finalCanvas) {
          finalCanvas = drawImageToFreshCanvas(img);
        }

        const processedData = finalCanvas.toDataURL('image/jpeg', 0.92);
        pageCounterRef.current += 1;
        const newPage: CapturedPage = {
          rawOriginal: imageSrc,
          original: processedData,
          processed: processedData,
          filter: 'none',
          id: generateId(),
          name: customName || `Page ${pageCounterRef.current}`,
          date: new Date().toLocaleDateString('en-GB'),
          width: finalCanvas.width || img.naturalWidth || img.width,
          height: finalCanvas.height || img.naturalHeight || img.height,
        };

        setCapturedPages((prev) => [...prev, newPage]);
      } catch (err) {
        console.warn('[Scan] Image load error or fallback recovery:', err);
        pageCounterRef.current += 1;
        const fallbackPage: CapturedPage = {
          rawOriginal: imageSrc,
          original: imageSrc,
          processed: imageSrc,
          filter: 'none',
          id: generateId(),
          name: customName || `Page ${pageCounterRef.current}`,
          date: new Date().toLocaleDateString('en-GB'),
          width: 1200,
          height: 1600,
        };
        setCapturedPages((prev) => [...prev, fallbackPage]);
      } finally {
        setState({ status: 'idle', progress: 0 });
        if (!isAutoMode) {
          stopCamera();
        }
      }
    },
    [isAutoMode, stopCamera]
  );

  // Keep a ref to processImage so window callbacks never use a stale closure
  const processImageRef = useRef(processImage);
  useEffect(() => {
    processImageRef.current = processImage;
  }, [processImage]);

  useEffect(() => {
    if (typeof jscanify !== 'undefined') {
      try {
        scannerRef.current = new jscanify();
      } catch (e) {
        console.warn('Failed to initialize jscanify:', e);
      }
    }

    // Ingest scans from native Android ML Kit Document Scanner:
    // Supports single string, array of strings, or JSON-stringified payloads
    const handleIncomingScans = (payload: any) => {
      console.log("Scanned File URI:", payload);
      if (!payload) return;
      try {
        let scans: string[] = [];
        if (Array.isArray(payload)) {
          scans = payload;
        } else if (typeof payload === 'string') {
          const trimmed = payload.trim();
          if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
            try {
              const parsed = JSON.parse(trimmed);
              if (Array.isArray(parsed)) {
                scans = parsed;
              } else if (parsed.pages && Array.isArray(parsed.pages)) {
                scans = parsed.pages;
              } else if (parsed.images && Array.isArray(parsed.images)) {
                scans = parsed.images;
              } else if (parsed.image || parsed.base64) {
                scans = [parsed.image || parsed.base64];
              } else {
                scans = [trimmed];
              }
            } catch {
              scans = [trimmed];
            }
          } else {
            scans = [trimmed];
          }
        }

        scans.forEach((imgData) => {
          if (typeof imgData === 'string' && imgData.trim().length > 0) {
            const trimmed = imgData.trim();
            if (
              trimmed.startsWith('content:') ||
              trimmed.startsWith('file:') ||
              trimmed.startsWith('http:') ||
              trimmed.startsWith('https:') ||
              trimmed.startsWith('blob:')
            ) {
              processImageRef.current(trimmed);
            } else {
              const formatted = trimmed.startsWith('data:image')
                ? trimmed
                : `data:image/jpeg;base64,${trimmed}`;
              processImageRef.current(formatted);
            }
          }
        });
        setUiStep('gallery');
      } catch (err) {
        console.error('[Scan] Error handling incoming scans from Android:', err);
      }
    };

    // Load persistent scan draft from IndexedDB so pages are never lost across page navigation or reload
    loadScanDraft().then((savedDraft) => {
      if (savedDraft && savedDraft.length > 0) {
        setCapturedPages((curr) => {
          if (curr.length === 0) return savedDraft;
          const existingIds = new Set(curr.map((p) => p.id));
          const missing = savedDraft.filter((p) => !existingIds.has(p.id));
          return missing.length > 0 ? [...missing, ...curr] : curr;
        });
      }
      setDraftLoaded(true);
    }).catch((err) => {
      console.warn('[Scan] Failed to load scan draft:', err);
      setDraftLoaded(true);
    });

    // Check for pending scan payload cached in sessionStorage from App.tsx
    try {
      const pending = sessionStorage.getItem('pending_scan_payload');
      if (pending) {
        sessionStorage.removeItem('pending_scan_payload');
        handleIncomingScans(pending);
      }
    } catch {
      // Ignore
    }

    const onCustomScanEvent = (e: any) => {
      if (e.detail) {
        handleIncomingScans(e.detail);
      }
    };
    window.addEventListener('android_scan_received', onCustomScanEvent);

    (window as any).onScanComplete = handleIncomingScans;
    (window as any).onScanBatchComplete = handleIncomingScans;
    (window as any).onDocumentScanResult = handleIncomingScans;

    // Listen for file saved confirmation callback from Android WebView:
    const handleFileSaved = (savedPath: string, fileName: string, mimeType: string) => {
      console.log('[onFileSaved] Received callback from Android:', savedPath, fileName, mimeType);
      setSavedFeedback((prev) => ({
        visible: true,
        fileName: fileName || prev?.fileName || 'Document.pdf',
        savedPath: savedPath || 'Internal Storage > Downloads > PixelPro_Scans',
        mimeType: mimeType || prev?.mimeType || 'application/pdf',
        fileSizeText: prev?.fileSizeText,
        blobUrl: prev?.blobUrl,
        blob: prev?.blob,
        timestamp: Date.now(),
      }));
      setHasDownloaded(true);
    };
    (window as any).onFileSaved = handleFileSaved;


    return () => {
      stopCameraTracks();
      window.removeEventListener('android_scan_received', onCustomScanEvent);
    };
  }, [stopCameraTracks]);

  // Auto-save captured pages & folderName to memory and IndexedDB draft whenever pages change
  useEffect(() => {
    setMemoryScanDraft(capturedPages, folderName);

    if (!draftLoaded) return;
    if (capturedPages.length === 0) return;

    const timer = setTimeout(() => {
      saveScanDraft(capturedPages, folderName).catch((err) =>
        console.warn('[Scan] Auto-save draft failed:', err)
      );
    }, 200);
    return () => clearTimeout(timer);
  }, [capturedPages, folderName, draftLoaded]);

  // Attach stream to video element when in camera step
  useEffect(() => {
    if (uiStep === 'camera' && stream && videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [uiStep, stream]);

  // Hide banner ad during fullscreen camera, show in gallery/preview
  useEffect(() => {
    if (uiStep === 'camera') {
      hideBannerAd();
    } else {
      showBannerAd('/scan');
    }
  }, [uiStep]);

  // Revoke object URL on replacement or unmount
  useEffect(() => {
    return () => {
      if (state.resultUrl) {
        try {
          URL.revokeObjectURL(state.resultUrl);
        } catch {
          // Ignore
        }
      }
    };
  }, [state.resultUrl]);

  // Reset crop state when switching preview pages
  useEffect(() => {
    if (previewPage) {
      setIsCropping(false);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
    }
  }, [previewPage?.id]);

  // Torch / Flash effect
  useEffect(() => {
    if (!activeTrack) return;
    try {
      const caps = activeTrack.getCapabilities ? activeTrack.getCapabilities() : ({} as any);
      if ((caps as any).torch) {
        activeTrack
          .applyConstraints({
            advanced: [{ torch: isFlashOn }],
          } as any)
          .catch((err) => console.error('Flash error:', err));
      }
    } catch (err) {
      console.warn('Torch not supported on this device:', err);
    }
  }, [isFlashOn, activeTrack]);

  const setResult = (blob: Blob, filename: string) => {
    setCurrentResultBlob(blob);
    setCurrentResultMime(blob.type || (filename.toLowerCase().endsWith('.zip') ? 'application/zip' : filename.toLowerCase().endsWith('.png') ? 'image/png' : filename.toLowerCase().endsWith('.jpg') ? 'image/jpeg' : 'application/pdf'));
    setState((prev) => {
      if (prev.resultUrl) {
        try {
          URL.revokeObjectURL(prev.resultUrl);
        } catch {
          // Ignore
        }
      }
      return {
        status: 'success',
        resultUrl: URL.createObjectURL(blob),
        resultFileName: filename,
        progress: 100,
      };
    });
  };

  const startCamera = async () => {
    // 1. Check if running inside the Android WebView:
    const win = window as any;
    const isAndroidApp =
      typeof window !== 'undefined' &&
      Boolean(
        win.Android?.openDocumentScanner ||
        win.Android?.startDocumentScan ||
        win.AndroidScanner ||
        win.AndroidBridge
      );

    if (isAndroidApp) {
      // DO NOT open the web camera screen. Strictly invoke native ML Kit Document Scanner bridge.
      if (win.Android && typeof win.Android.openDocumentScanner === 'function') {
        win.Android.openDocumentScanner();
      } else if (win.AndroidBridge && typeof win.AndroidBridge.openDocumentScanner === 'function') {
        win.AndroidBridge.openDocumentScanner();
      } else if (win.AndroidBridge && typeof win.AndroidBridge.startDocumentScan === 'function') {
        win.AndroidBridge.startDocumentScan();
      } else if (win.Android && typeof win.Android.startDocumentScan === 'function') {
        win.Android.startDocumentScan();
      } else if (win.AndroidScanner && typeof win.AndroidScanner.startScan === 'function') {
        win.AndroidScanner.startScan();
      } else if (win.AndroidBridge && typeof win.AndroidBridge.startScan === 'function') {
        win.AndroidBridge.startScan();
      } else if (win.AndroidScanner && typeof win.AndroidScanner.startDocumentScan === 'function') {
        win.AndroidScanner.startDocumentScan();
      }
      return;
    }

    // 2. Only fallback to HTML5 Web Camera UI if running in a normal browser
    try {
      stopCameraTracks();
      setState({ status: 'loading', progress: 0, message: 'Waking up camera...' });

      let mediaStream: MediaStream;
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
      }

      streamRef.current = mediaStream;
      setStream(mediaStream);
      setActiveTrack(mediaStream.getVideoTracks()[0] || null);
      setUiStep('camera');
      setState({ status: 'idle', progress: 0 });
    } catch (err) {
      console.error(err);
      setState({
        status: 'error',
        progress: 0,
        message: 'Camera access failed. Please allow camera permission or upload from gallery.',
      });
    }
  };



  useEffect(() => {
    uiStepRef.current = uiStep;
  }, [uiStep]);

  useEffect(() => {
    isSelectModeRef.current = isSelectMode;
  }, [isSelectMode]);

  const handleBack = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (uiStep === 'preview') {
      setIsCropping(false);
      setUiStep('gallery');
    } else if (uiStep === 'camera') {
      stopCamera();
    } else if (isSelectMode) {
      setIsSelectMode(false);
      setSelectedIds(new Set());
    } else {
      // In gallery: document draft is safely preserved in memory and storage!
      navigate('/', { replace: true });
    }
  };

  // Handle back button navigation cleanly without trapping history or deleting drafts
  useEffect(() => {
    const handlePopState = () => {
      if (uiStepRef.current === 'preview') {
        setIsCropping(false);
        setUiStep('gallery');
      } else if (uiStepRef.current === 'camera') {
        stopCamera();
      } else if (isSelectModeRef.current) {
        setIsSelectMode(false);
        setSelectedIds(new Set());
      }
      // If already in gallery, standard browser/WebView navigation returns to Home safely.
      // Scanned documents are completely preserved in memory and persistent storage.
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [stopCamera]);

  const handleRenamePage = (pageId: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setCapturedPages((prev) =>
      prev.map((p) => (p.id === pageId ? { ...p, name: trimmed } : p))
    );
    if (previewPage?.id === pageId) {
      setPreviewPage((prev) => (prev ? { ...prev, name: trimmed } : null));
    }
    if (selectedMenuPage?.id === pageId) {
      setSelectedMenuPage((prev) => (prev ? { ...prev, name: trimmed } : null));
    }
  };

  const handleMovePage = (pageId: string, direction: 'left' | 'right') => {
    setCapturedPages((prev) => {
      const idx = prev.findIndex((p) => p.id === pageId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  // Rotate both base original and processed image so active filters aren't lost
  const handleRotatePage = async (pageId: string) => {
    const targetPage = capturedPages.find((p) => p.id === pageId);
    if (!targetPage) return;

    setState({ status: 'processing', progress: 50, message: 'Rotating Page...' });

    const rotateDataUrl = async (src: string): Promise<{ url: string; w: number; h: number }> => {
      try {
        const img = await loadImageSafely(src, 5000);
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalHeight || img.height;
        canvas.height = img.naturalWidth || img.width;
        const ctx = canvas.getContext('2d');
        if (!ctx) return { url: src, w: canvas.width, h: canvas.height };
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((90 * Math.PI) / 180);
        ctx.drawImage(img, -(img.naturalWidth || img.width) / 2, -(img.naturalHeight || img.height) / 2);
        return {
          url: canvas.toDataURL('image/jpeg', 0.92),
          w: canvas.width,
          h: canvas.height,
        };
      } catch (err) {
        console.warn('Rotate error, keeping original image:', err);
        return { url: src, w: targetPage.width, h: targetPage.height };
      }
    };

    try {
      const [rotOrig, rotProc] = await Promise.all([
        rotateDataUrl(targetPage.original),
        rotateDataUrl(targetPage.processed),
      ]);

      setCapturedPages((prev) =>
        prev.map((p) =>
          p.id === pageId
            ? {
                ...p,
                original: rotOrig.url,
                processed: rotProc.url,
                width: rotProc.w,
                height: rotProc.h,
              }
            : p
        )
      );
      if (previewPage?.id === pageId) {
        setPreviewPage((prev) =>
          prev
            ? {
                ...prev,
                original: rotOrig.url,
                processed: rotProc.url,
                width: rotProc.w,
                height: rotProc.h,
              }
            : null
        );
      }
      if (selectedMenuPage?.id === pageId) {
        setSelectedMenuPage((prev) =>
          prev ? { ...prev, original: rotOrig.url, processed: rotProc.url } : null
        );
      }
    } catch (e) {
      console.error('Failed to rotate page:', e);
    } finally {
      setState({ status: 'idle', progress: 0 });
    }
  };

  const handleExportSinglePage = async (page: CapturedPage, format: 'PDF' | 'JPG') => {
    try {
      if (format === 'JPG') {
        await downloadFileWithAd(page.processed, `${page.name.replace(/\s+/g, '_')}.jpg`, {
          mimeType: 'image/jpeg',
        });
      } else {
        const jspdfLib = (window as any).jspdf;
        const jsPDF = jspdfLib?.jsPDF || jspdfLib || (window as any).jsPDF;
        if (!jsPDF) {
          alert('PDF engine is loading. Please try again.');
          return;
        }
        const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
        addImageFitted(doc, page);
        const blob = doc.output('blob');
        const url = URL.createObjectURL(blob);
        await downloadFileWithAd(url, `${page.name.replace(/\s+/g, '_')}.pdf`, {
          blob,
          mimeType: 'application/pdf',
        });
        setTimeout(() => {
          try {
            URL.revokeObjectURL(url);
          } catch {}
        }, 5000);
      }
    } catch (err) {
      console.error('Export single page error:', err);
    }
  };

  // Supports selecting multiple images at once, read sequentially to preserve order
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files) as File[];
    e.target.value = '';

    const readSequentially = async () => {
      setState({ status: 'processing', progress: 20, message: 'Reading uploaded files...' });
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve((reader.result as string) || '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
        if (dataUrl) {
          await processImage(dataUrl);
        }
      }
      setState({ status: 'idle', progress: 0 });
    };

    readSequentially().catch((err) => {
      console.error('File upload error:', err);
      setState({ status: 'idle', progress: 0 });
    });
  };

  /**
   * Universal multi-file picker handler:
   * Accepts PDF, DOCX, TXT, and Image files.
   * Copies each picked file into the project, extracts pages if PDF,
   * adds them to the Documents list, and updates the DOCUMENTS (n) count.
   */
  const handleAllFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileList = Array.from(files) as File[];
    e.target.value = '';

    setState({ status: 'processing', progress: 10, message: 'Adding files to project...' });

    try {
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        const ext = file.name.split('.').pop()?.toLowerCase() || '';

        // 1. PDF Document: Extract and render each page via pdf.js
        if (file.type === 'application/pdf' || ext === 'pdf') {
          setState({
            status: 'processing',
            progress: Math.round(((i + 0.3) / fileList.length) * 80),
            message: `Extracting pages from ${file.name}...`,
          });

          try {
            const arrayBuffer = await file.arrayBuffer();
            const win = window as any;
            const pdfjs = win.pdfjsLib;

            if (pdfjs) {
              if (!pdfjs.GlobalWorkerOptions?.workerSrc) {
                pdfjs.GlobalWorkerOptions.workerSrc =
                  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
              }
              const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
              const pdfDoc = await loadingTask.promise;
              const numPages = pdfDoc.numPages;

              for (let pNum = 1; pNum <= numPages; pNum++) {
                const page = await pdfDoc.getPage(pNum);
                const viewport = page.getViewport({ scale: 1.5 });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                  await page.render({ canvasContext: ctx, viewport }).promise;
                  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
                  pageCounterRef.current += 1;
                  const newPage: CapturedPage = {
                    rawOriginal: dataUrl,
                    original: dataUrl,
                    processed: dataUrl,
                    filter: 'none',
                    id: generateId(),
                    name: numPages > 1 ? `${baseName} (P${pNum})` : baseName,
                    date: new Date().toLocaleDateString('en-GB'),
                    width: viewport.width,
                    height: viewport.height,
                  };
                  setCapturedPages((prev) => [...prev, newPage]);
                }
              }
            } else {
              throw new Error('PDF library not ready');
            }
          } catch (pdfErr) {
            console.warn('PDF page extract fallback:', pdfErr);
            const canvas = document.createElement('canvas');
            canvas.width = 1240;
            canvas.height = 1754;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#0f172a';
              ctx.fillRect(0, 0, 1240, 1754);
              ctx.fillStyle = '#14b8a6';
              ctx.font = 'bold 50px sans-serif';
              ctx.fillText('PDF DOCUMENT', 100, 200);
              ctx.fillStyle = '#ffffff';
              ctx.font = '34px sans-serif';
              ctx.fillText(file.name, 100, 280);
              ctx.fillStyle = '#94a3b8';
              ctx.font = '24px sans-serif';
              ctx.fillText(`Size: ${(file.size / 1024).toFixed(1)} KB`, 100, 340);
              const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
              pageCounterRef.current += 1;
              setCapturedPages((prev) => [
                ...prev,
                {
                  rawOriginal: dataUrl,
                  original: dataUrl,
                  processed: dataUrl,
                  filter: 'none',
                  id: generateId(),
                  name: baseName,
                  date: new Date().toLocaleDateString('en-GB'),
                  width: 1240,
                  height: 1754,
                },
              ]);
            }
          }
        }
        // 2. Images: JPG, PNG, WEBP
        else if (file.type.startsWith('image/')) {
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve((reader.result as string) || '');
            reader.onerror = () => resolve('');
            reader.readAsDataURL(file);
          });
          if (dataUrl) {
            await processImage(dataUrl, undefined, undefined, baseName);
          }
        }
        // 3. Plain Text File (.txt)
        else if (file.type.startsWith('text/') || ext === 'txt') {
          const text = await file.text();
          const canvas = document.createElement('canvas');
          canvas.width = 1240;
          canvas.height = 1754;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 36px sans-serif';
            ctx.fillText(file.name, 80, 100);
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(80, 120);
            ctx.lineTo(canvas.width - 80, 120);
            ctx.stroke();

            ctx.fillStyle = '#334155';
            ctx.font = '22px monospace';
            const lines = text.split('\n');
            let y = 170;
            for (let l = 0; l < lines.length && y < canvas.height - 80; l++) {
              ctx.fillText(lines[l].substring(0, 80), 80, y);
              y += 32;
            }
            const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
            pageCounterRef.current += 1;
            setCapturedPages((prev) => [
              ...prev,
              {
                rawOriginal: dataUrl,
                original: dataUrl,
                processed: dataUrl,
                filter: 'none',
                id: generateId(),
                name: baseName,
                date: new Date().toLocaleDateString('en-GB'),
                width: canvas.width,
                height: canvas.height,
              },
            ]);
          }
        }
        // 4. DOCX, DOC and other document files
        else {
          const canvas = document.createElement('canvas');
          canvas.width = 1240;
          canvas.height = 1754;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#38bdf8';
            ctx.font = 'bold 44px sans-serif';
            ctx.fillText('DOCUMENT ATTACHMENT', 80, 140);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 32px sans-serif';
            ctx.fillText(file.name, 80, 220);
            ctx.fillStyle = '#94a3b8';
            ctx.font = '24px sans-serif';
            ctx.fillText(`File type: ${file.type || ext.toUpperCase()} • ${(file.size / 1024).toFixed(1)} KB`, 80, 280);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
            pageCounterRef.current += 1;
            setCapturedPages((prev) => [
              ...prev,
              {
                rawOriginal: dataUrl,
                original: dataUrl,
                processed: dataUrl,
                filter: 'none',
                id: generateId(),
                name: baseName,
                date: new Date().toLocaleDateString('en-GB'),
                width: canvas.width,
                height: canvas.height,
              },
            ]);
          }
        }
      }
      showSnackbar(`Added ${fileList.length} file(s) to project.`);
    } catch (err: any) {
      console.error('File import error:', err);
      showSnackbar('Error reading some files. Please retry.');
    } finally {
      setState({ status: 'idle', progress: 0 });
    }
  };

  const handleTouchStart = (e: React.TouchEvent | React.MouseEvent, pageId: string) => {
    if (isSelectMode) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    touchStartCoordRef.current = { x: clientX, y: clientY };

    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }

    // Hold for 2 seconds (2000ms) to enter select mode
    longPressTimerRef.current = setTimeout(() => {
      setIsSelectMode(true);
      setSelectedIds(new Set([pageId]));
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([60, 40, 60]);
        }
      } catch {}
      longPressTimerRef.current = null;
    }, 2000);
  };

  const handleTouchMove = (e: React.TouchEvent | React.MouseEvent) => {
    if (!longPressTimerRef.current || !touchStartCoordRef.current) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    const dx = Math.abs(clientX - touchStartCoordRef.current.x);
    const dy = Math.abs(clientY - touchStartCoordRef.current.y);

    // If finger moves more than 10px, the user is scrolling -> cancel selection timer immediately
    if (dx > 10 || dy > 10) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartCoordRef.current = null;
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!video.videoWidth || !video.videoHeight) return;

    // Trigger visual shutter flash
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 150);

    // Haptic vibration feedback on supported mobile devices
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(50);
      }
    } catch {
      // Ignore vibration error
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);

    const rawData = canvas.toDataURL('image/jpeg', 0.95);
    processImage(rawData, canvas.width, canvas.height);

    setCaptureNotice(`Page ${pageCounterRef.current + 1} Captured!`);
    setTimeout(() => setCaptureNotice(null), 1800);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDragStart = (index: number) => {
    dragItemIndex.current = index;
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };
  const handleDrop = (index: number) => {
    const from = dragItemIndex.current;
    dragItemIndex.current = null;
    if (from === null || from === index) return;
    setCapturedPages((prev) => {
      const updated = [...prev];
      const [moved] = updated.splice(from, 1);
      updated.splice(index, 0, moved);
      return updated;
    });
  };

  const onCropComplete = useCallback((_croppedArea: any, croppedPixels: any) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  // Apply filter and/or crop without losing previous crops
  const applyFilterAndCrop = async (
    pageId: string,
    filter: ScanFilter,
    doCrop: boolean = false
  ) => {
    const page = capturedPages.find((p) => p.id === pageId);
    if (!page) return;

    setState({ status: 'processing', progress: 50, message: 'Applying changes...' });

    try {
      const img = await loadImageSafely(page.original, 5000);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setState({ status: 'idle', progress: 0 });
        return;
      }

      let nextBaseOriginal = page.original;

      // Ensure croppedAreaPixels has fallback to full image if doCrop is true but area wasn't dragged
      const cropArea = croppedAreaPixels || {
        x: 0,
        y: 0,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      };

      if (doCrop && cropArea && cropArea.width > 0 && cropArea.height > 0) {
        canvas.width = Math.max(10, Math.round(cropArea.width));
        canvas.height = Math.max(10, Math.round(cropArea.height));
        ctx.drawImage(
          img,
          cropArea.x,
          cropArea.y,
          cropArea.width,
          cropArea.height,
          0,
          0,
          canvas.width,
          canvas.height
        );
        // Save cropped base image so subsequent filter changes don't undo the crop
        nextBaseOriginal = canvas.toDataURL('image/jpeg', 0.92);
      } else {
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        ctx.drawImage(img, 0, 0);
      }

      applyPixelFilterToCanvas(ctx, canvas.width, canvas.height, filter);

      const processedData = canvas.toDataURL('image/jpeg', 0.9);
      const { width, height } = canvas;

      setCapturedPages((prev) =>
        prev.map((p) =>
          p.id === pageId
            ? {
                ...p,
                original: nextBaseOriginal,
                processed: processedData,
                filter,
                width,
                height,
              }
            : p
        )
      );

      if (previewPage?.id === pageId) {
        setPreviewPage((prev) =>
          prev
            ? {
                ...prev,
                original: nextBaseOriginal,
                processed: processedData,
                filter,
                width,
                height,
              }
            : null
        );
      }
    } catch (err) {
      console.error('[Scan] Error applying filter or crop:', err);
    } finally {
      setState({ status: 'idle', progress: 0 });
      setIsCropping(false);
    }
  };

  // Restore page back to uncropped, unfiltered original
  const handleResetPageToRaw = async (pageId: string) => {
    const page = capturedPages.find((p) => p.id === pageId);
    if (!page) return;

    try {
      const img = await loadImageSafely(page.rawOriginal, 5000);
      const width = img.naturalWidth || img.width || 1200;
      const height = img.naturalHeight || img.height || 1600;

      setCapturedPages((prev) =>
        prev.map((p) =>
          p.id === pageId
            ? {
                ...p,
                original: p.rawOriginal,
                processed: p.rawOriginal,
                filter: 'none',
                width,
                height,
              }
            : p
        )
      );
      if (previewPage?.id === pageId) {
        setPreviewPage((prev) =>
          prev
            ? {
                ...prev,
                original: prev.rawOriginal,
                processed: prev.rawOriginal,
                filter: 'none',
                width,
                height,
              }
            : null
        );
      }
    } catch (e) {
      console.warn('Failed to reset image dimensions:', e);
    } finally {
      setIsCropping(false);
    }
  };

  const runOCR = async (targets: CapturedPage[]): Promise<string> => {
    let combinedText = '';
    for (let i = 0; i < targets.length; i++) {
      const page = targets[i];
      setState({
        status: 'processing',
        progress: Math.round(((i + 1) / targets.length) * 90),
        message: `Scanning text with Google AI (${i + 1}/${targets.length})...`,
      });
      try {
        const result = await scanImageWithGoogleAI(page.processed, { mode: 'ocr' });
        if (result.success && (result.extractedText || result.summary)) {
          combinedText += `=========================================================\n`;
          combinedText += `PAGE ${i + 1}: ${page.name}\n`;
          if (result.documentType) combinedText += `Document Type: ${result.documentType}\n`;
          if (result.language) combinedText += `Language: ${result.language}\n`;
          if (result.summary) combinedText += `Summary: ${result.summary}\n`;
          if (result.fields && Object.values(result.fields).some(Boolean)) {
            combinedText += `\nKey Extracted Details:\n`;
            if (result.fields.name) combinedText += `  Name: ${result.fields.name}\n`;
            if (result.fields.idNumber) combinedText += `  ID Number: ${result.fields.idNumber}\n`;
            if (result.fields.dobOrYob) combinedText += `  DOB/YOB: ${result.fields.dobOrYob}\n`;
            if (result.fields.gender) combinedText += `  Gender: ${result.fields.gender}\n`;
            if (result.fields.fatherOrHusbandName) combinedText += `  Father/Husband: ${result.fields.fatherOrHusbandName}\n`;
            if (result.fields.address) combinedText += `  Address: ${result.fields.address}\n`;
          }
          combinedText += `\nExtracted Text:\n`;
          combinedText += `${(result.extractedText || '').trim()}\n`;
          combinedText += `=========================================================\n\n`;
        } else {
          combinedText += `--- Page ${i + 1}: ${page.name} ---\n${result.summary || '[No text detected on page]'}\n\n`;
        }
      } catch (e) {
        console.error('Google AI scan failed for', page.name, e);
        combinedText += `--- Page ${i + 1}: ${page.name} ---\n[Google AI scan failed for this page]\n\n`;
      }
    }
    return combinedText;
  };

  const finalizeExport = async (
    mainBlob: Blob,
    mainFilename: string,
    targets: CapturedPage[]
  ) => {
    if (!enableOCR) {
      setResult(mainBlob, mainFilename);
      return;
    }
    const text = await runOCR(targets);
    const zip = new JSZip();
    zip.file(mainFilename, mainBlob);
    zip.file(`${folderName}_Google_AI_OCR.txt`, text);
    setState({ status: 'processing', progress: 95, message: 'Packaging results...' });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    setResult(zipBlob, `${folderName}_with_Google_OCR.zip`);
  };

  const handleExport = async () => {
    setHasDownloaded(false);
    const targets = isSelectMode
      ? capturedPages.filter((p) => selectedIds.has(p.id))
      : capturedPages;

    if (targets.length === 0) return;

    if (enablePassword && !pdfPassword.trim() && exportFormat === 'PDF') {
      setState({
        status: 'error',
        progress: 0,
        message: 'Password protection is enabled, but password is empty. Please enter a password or disable the password toggle.',
      });
      return;
    }

    setState({
      status: 'processing',
      progress: 10,
      message: exportFormat === 'PDF' ? 'Building PDF...' : 'Preparing images...',
    });

    try {
      if (exportFormat === 'JPG') {
        if (targets.length === 1 && !saveSeparately) {
          const res = await fetch(targets[0].processed);
          const blob = await res.blob();
          await finalizeExport(
            blob,
            `${targets[0].name.replace(/\s+/g, '_')}.jpg`,
            targets
          );
        } else {
          const JSZipLib = (window as any).JSZip;
          if (!JSZipLib) throw new Error('Zip library is loading. Please retry.');
          const zip = new JSZipLib();
          for (let i = 0; i < targets.length; i++) {
            const page = targets[i];
            const res = await fetch(page.processed);
            const blob = await res.blob();
            zip.file(`${page.name.replace(/\s+/g, '_')}.jpg`, blob);
            setState({
              status: 'processing',
              progress: Math.round(((i + 1) / targets.length) * 90),
              message: `Adding ${page.name}...`,
            });
          }
          if (enableOCR) {
            const text = await runOCR(targets);
            zip.file(`${folderName}_Google_AI_OCR.txt`, text);
          }
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          setResult(zipBlob, `${folderName}.zip`);
        }
      } else {
        const jspdfLib = (window as any).jspdf;
        const jsPDF = jspdfLib?.jsPDF || jspdfLib || (window as any).jsPDF;
        if (!jsPDF) {
          throw new Error('PDF generator engine (jsPDF) is loading. Please retry.');
        }

        const pdfOptions: any = { orientation: 'p', unit: 'mm', format: 'a4' };
        if (enablePassword && pdfPassword.trim()) {
          pdfOptions.encryption = {
            userPassword: pdfPassword.trim(),
            ownerPassword: pdfPassword.trim(),
            userPermissions: ['print', 'modify', 'copy', 'annot-forms'],
          };
        }

        if (saveSeparately) {
          const zip = new JSZip();
          for (let i = 0; i < targets.length; i++) {
            const page = targets[i];
            const doc = new jsPDF(pdfOptions);
            addImageFitted(doc, page);
            const pdfBlob = doc.output('blob');
            zip.file(`${page.name.replace(/\s+/g, '_')}.pdf`, pdfBlob);
            setState({
              status: 'processing',
              progress: 30 + Math.round(((i + 1) / targets.length) * 60),
              message: `Zipping ${page.name}...`,
            });
          }
          if (enableOCR) {
            const text = await runOCR(targets);
            zip.file(`${folderName}_Google_AI_OCR.txt`, text);
          }
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          setResult(zipBlob, `${folderName}.zip`);
        } else {
          const doc = new jsPDF(pdfOptions);
          for (let i = 0; i < targets.length; i++) {
            if (i > 0) doc.addPage();
            addImageFitted(doc, targets[i]);
            setState({
              status: 'processing',
              progress: Math.round(((i + 1) / targets.length) * 90),
              message: `Adding ${targets[i].name}...`,
            });
          }
          const blob = doc.output('blob');
          await finalizeExport(blob, `${folderName}.pdf`, targets);
        }
      }
      setShowShareModal(false);
    } catch (e) {
      console.error(e);
      setState({
        status: 'error',
        progress: 0,
        message: 'Export failed. Please try again.',
      });
    }
  };

  /**
   * Dedicated PDF/Multi-format generation and download handler.
   * Uses selected compression preset ('original', 'medium', 'extreme') and format.
   * Handles saving/downloading reliably in both Android WebView and normal browsers,
   * with immediate saved location feedback.
   */
  const downloadDocument = async (
    overridePreset?: CompressionPreset,
    overrideFormat?: ExportFileFormat
  ) => {
    if (capturedPages.length === 0) {
      setState({
        status: 'error',
        progress: 0,
        message: 'No scanned pages available. Please scan or upload documents first.',
      });
      return;
    }

    const targets =
      isSelectMode && selectedIds.size > 0
        ? capturedPages.filter((p) => selectedIds.has(p.id))
        : capturedPages;

    const presetToUse = overridePreset || compressionPreset || 'medium';
    const formatToUse = overrideFormat || exportFormatSelection || 'PDF';

    setState({
      status: 'processing',
      progress: 15,
      message: `Compiling ${formatToUse} (${presetToUse} compression)...`,
    });

    try {
      const bundle = await buildExportBundle({
        pages: targets,
        format: formatToUse,
        compression: presetToUse,
        mode: pageExportMode,
        folderName: folderName || 'Scan_Document',
        password: enablePassword && pdfPassword.trim() ? pdfPassword.trim() : undefined,
        onProgress: (pct, msg) => {
          setState({
            status: 'processing',
            progress: pct,
            message: msg,
          });
        },
      });

      const blobUrl = URL.createObjectURL(bundle.blob);
      setCurrentResultBlob(bundle.blob);
      setCurrentResultMime(bundle.mimeType);

      // 1. Download via Android WebView Base64 bridge or browser blob fallback
      await saveFileViaWebViewOrBrowser(blobUrl, bundle.fileName, {
        blob: bundle.blob,
        mimeType: bundle.mimeType,
      });

      // 2. Set Saved Location Feedback
      const isApp = isAndroidBridgeAvailable();
      const defaultPath = isApp
        ? `Internal Storage > Downloads > PixelPro_Scans / ${bundle.fileName}`
        : `Browser Downloads > ${bundle.fileName}`;

      setResult(bundle.blob, bundle.fileName);

      // 3. 1-second animated success transition before showing the completed Saved Feedback card
      setIsSuccessAnimating(true);
      setTimeout(() => {
        setIsSuccessAnimating(false);
        setSavedFeedback({
          visible: true,
          fileName: bundle.fileName,
          savedPath: defaultPath,
          mimeType: bundle.mimeType,
          fileSizeText: bundle.formattedSize,
          blobUrl: blobUrl,
          blob: bundle.blob,
          timestamp: Date.now(),
        });
        setHasDownloaded(true);
        setState({ status: 'idle', progress: 0 });
      }, 1000);
    } catch (err: any) {
      console.error('Failed to export document:', err);
      setState({
        status: 'error',
        progress: 0,
        message: err?.message || 'Failed to download document. Please retry.',
      });
    }
  };

  /**
   * Dedicated file share handler using the active format, compression, and mode.
   */
  const shareDocument = async () => {
    if (capturedPages.length === 0) return;

    const targets =
      isSelectMode && selectedIds.size > 0
        ? capturedPages.filter((p) => selectedIds.has(p.id))
        : capturedPages;

    setState({
      status: 'processing',
      progress: 20,
      message: `Packaging ${exportFormatSelection} (${compressionPreset} compression) for sharing...`,
    });

    try {
      const bundle = await buildExportBundle({
        pages: targets,
        format: exportFormatSelection,
        compression: compressionPreset,
        mode: pageExportMode,
        folderName: folderName || 'Scan_Document',
        password: enablePassword && pdfPassword.trim() ? pdfPassword.trim() : undefined,
        onProgress: (pct, msg) => {
          setState({
            status: 'processing',
            progress: pct,
            message: msg,
          });
        },
      });

      const blobUrl = URL.createObjectURL(bundle.blob);
      setCurrentResultBlob(bundle.blob);
      setCurrentResultMime(bundle.mimeType);

      // Trigger native Android bridge share or Web Share API
      await shareFileViaAndroidBridge(bundle.blob, bundle.fileName);

      setResult(bundle.blob, bundle.fileName);
    } catch (err: any) {
      console.error('Failed to share document:', err);
      setState({
        status: 'error',
        progress: 0,
        message: err?.message || 'Failed to share document. Please retry.',
      });
    }
  };

  const handleProceedPreDownload = () => {
    setIsPreDownloadAdOpen(false);
    const action = pendingDownloadActionRef.current;
    if (action) {
      pendingDownloadActionRef.current = null;
      action();
    }
  };

  const handleCancelPreDownload = () => {
    setIsPreDownloadAdOpen(false);
    pendingDownloadActionRef.current = null;
  };

  // Pre-Download Ad Countdown Timer Effect
  useEffect(() => {
    if (!isPreDownloadAdOpen) return;

    const timer = setInterval(() => {
      setAdCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleProceedPreDownload();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isPreDownloadAdOpen]);

  const handleExportDownloadAction = async () => {
    if (capturedPages.length === 0) return;

    const performDownload = async () => {
      setIsExportingAction(true);
      await downloadDocument(compressionPreset, exportFormatSelection);
      setIsExportingAction(false);
    };

    // Premium or 6-hr ad-free users bypass ad & countdown completely
    if (isPremiumUser()) {
      await performDownload();
      return;
    }

    // Trigger native AdMob Interstitial on Android Bridge
    triggerInterstitialAd();

    // Show pre-download ad countdown modal with 2s short timer
    pendingDownloadActionRef.current = performDownload;
    setAdCountdown(2);
    setIsPreDownloadAdOpen(true);
  };

  const handleExportShareAction = async () => {
    if (capturedPages.length === 0) return;
    setIsExportingAction(true);
    await shareDocument();
    setIsExportingAction(false);
  };

  const handleCompressFocusClick = () => {
    if (compressionSectionRef.current) {
      compressionSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setIsCompressionHighlighted(true);
      setTimeout(() => setIsCompressionHighlighted(false), 2000);
    }
  };


  /**
   * Direct PDF export and download logic.
   * Compiles all scanned documents in the current project into a single PDF,
   * saves to the device's Downloads folder via MediaStore / browser download,
   * and displays a floating Snackbar "Saved to Downloads" with an "OPEN" action.
   */
  const handleDirectDownloadScan = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (capturedPages.length === 0) {
      showSnackbar('No documents to download. Please scan or add files first.');
      return;
    }

    const performDirectDownload = async () => {
      setIsExportingAction(true);
      setState({
        status: 'processing',
        progress: 20,
        message: 'Compiling project documents into single PDF...',
      });

      try {
        const targets =
          isSelectMode && selectedIds.size > 0
            ? capturedPages.filter((p) => selectedIds.has(p.id))
            : capturedPages;

        const bundle = await buildExportBundle({
          pages: targets,
          format: 'PDF',
          compression: compressionPreset || 'medium',
          mode: 'merged',
          folderName: folderName || 'Scan_Project',
          password: enablePassword && pdfPassword.trim() ? pdfPassword.trim() : undefined,
          onProgress: (pct, msg) => {
            setState({
              status: 'processing',
              progress: pct,
              message: msg,
            });
          },
        });

        const blobUrl = URL.createObjectURL(bundle.blob);
        setCurrentResultBlob(bundle.blob);
        setCurrentResultMime('application/pdf');

        // Download via Android WebView Base64 bridge or browser fallback
        await saveFileViaWebViewOrBrowser(blobUrl, bundle.fileName, {
          blob: bundle.blob,
          mimeType: bundle.mimeType || 'application/pdf',
        });

        const isApp = isAndroidBridgeAvailable();
        const defaultPath = isApp
          ? `Internal Storage > Downloads > PixelPro_Scans / ${bundle.fileName}`
          : `Browser Downloads > ${bundle.fileName}`;

        setResult(bundle.blob, bundle.fileName);

        // 1-second animated success transition before showing confirmation
        setIsSuccessAnimating(true);
        setTimeout(() => {
          setIsSuccessAnimating(false);
          setSavedFeedback({
            visible: true,
            fileName: bundle.fileName,
            savedPath: defaultPath,
            mimeType: bundle.mimeType,
            fileSizeText: bundle.formattedSize,
            blobUrl: blobUrl,
            blob: bundle.blob,
            timestamp: Date.now(),
          });
          setHasDownloaded(true);
          setState({ status: 'idle', progress: 0 });

          // Display Snackbar "Saved to Downloads" with "OPEN" action!
          showSnackbar(`Saved to Downloads: ${bundle.fileName}`, 'OPEN', () => {
            openSavedFileSafely(defaultPath, 'application/pdf', blobUrl);
          });
        }, 1000);
      } catch (err: any) {
        console.error('Direct download scan error:', err);
        setState({
          status: 'error',
          progress: 0,
          message: err?.message || 'Failed to download scan. Please retry.',
        });
        showSnackbar('Failed to download scan. Please try again.');
      } finally {
        setIsExportingAction(false);
      }
    };

    if (isPremiumUser()) {
      await performDirectDownload();
      return;
    }

    // Trigger native AdMob Interstitial on Android Bridge
    triggerInterstitialAd();

    // Show pre-download ad countdown modal with 2s short timer
    pendingDownloadActionRef.current = performDirectDownload;
    setAdCountdown(2);
    setIsPreDownloadAdOpen(true);
  };

  /**
   * Opens the Export Studio screen first without auto-downloading.
   * Lets users inspect the document, format options, and compression presets
   * with live size estimation before explicitly tapping "Download File".
   */
  const handleOpenExportStudio = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (capturedPages.length === 0) {
      showSnackbar('No documents to download. Please scan or add files first.');
      return;
    }

    setHasDownloaded(false);
    setSavedFeedback(null);
    setState({
      status: 'success',
      progress: 100,
      resultFileName: `${folderName || 'Scan_Document'}.${exportFormatSelection.toLowerCase()}`,
    });
  };

  /**
   * Separate click handler for the Download FAB.
   * Opens the Export Studio screen first without auto-downloading.
   */
  const handleDownloadFabClick = (e: React.MouseEvent) => {
    handleOpenExportStudio(e);
  };

  /**
   * Separate click handler for the Camera FAB.
   * Strictly launches camera / native document scanner.
   */
  const handleCameraFabClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    startCamera();
  };

  return (
    <div className="relative flex-1 w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col select-none font-sans transition-colors duration-200">
      <canvas ref={canvasRef} className="hidden" />

      {/* 1. SUB-HEADER BAR (Gallery Mode — sits cleanly below global Header) */}
      {uiStep === 'gallery' && (
        <div className="py-3.5 px-4 sm:px-6 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl shrink-0 relative z-30 transition-colors">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-lg active:scale-95 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                title="Back"
                aria-label="Back"
              >
                <i className="fas fa-arrow-left"></i>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleBack}
                    className="text-xs font-medium text-slate-500 dark:text-slate-400 cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors flex items-center"
                  >
                    Home <i className="fas fa-chevron-right mx-1.5 text-[9px] opacity-60"></i>
                  </button>
                  {isRenamingFolder ? (
                    <input
                      autoFocus
                      defaultValue={folderName}
                      onBlur={(e) => {
                        setFolderName(e.target.value.trim() || 'Scan_Project_01');
                        setIsRenamingFolder(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          setFolderName(
                            (e.target as HTMLInputElement).value.trim() || 'Scan_Project_01'
                          );
                          setIsRenamingFolder(false);
                        }
                      }}
                      className="text-xs font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 rounded-lg px-2 py-0.5 outline-none border border-blue-300 dark:border-blue-700"
                    />
                  ) : (
                    <span
                      onClick={() => setIsRenamingFolder(true)}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 cursor-pointer flex items-center gap-1.5 hover:text-blue-700 dark:hover:text-blue-300 truncate max-w-[160px] sm:max-w-[240px]"
                    >
                      <span className="truncate">{folderName}</span>
                      <i className="fas fa-pen text-[9px] opacity-60 shrink-0"></i>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">
                    {isSelectMode
                      ? `${selectedIds.size} Selected`
                      : `Documents (${capturedPages.length})`}
                  </h2>
                  {capturedPages.length > 0 && !isSelectMode && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-500/20 shrink-0">
                      <i className="fas fa-check text-[9px]"></i> Saved
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 relative shrink-0">
              {/* Clear Scan Project Trash Button */}
              {capturedPages.length > 0 && !isSelectMode && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setConfirmModalState({
                      isOpen: true,
                      title: 'Clear Scan Project?',
                      message: `Are you sure you want to delete all ${capturedPages.length} scanned page${capturedPages.length === 1 ? '' : 's'}? Your saved draft will be cleared.`,
                      confirmLabel: 'Clear All Pages',
                      danger: true,
                      onConfirm: () => {
                        setCapturedPages([]);
                        setSelectedIds(new Set());
                        clearScanDraft();
                        setConfirmModalState(null);
                        showSnackbar('Scan project cleared');
                      },
                    });
                  }}
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-base text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  title="Clear All Pages"
                  aria-label="Clear All Pages"
                >
                  <i className="fas fa-trash-can"></i>
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsSelectMode(!isSelectMode);
                  setSelectedIds(new Set());
                }}
                className={`w-11 h-11 rounded-xl flex items-center justify-center text-base transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isSelectMode
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={isSelectMode ? 'Exit Select Mode' : 'Select Pages'}
                aria-label={isSelectMode ? 'Exit Select Mode' : 'Select Pages'}
              >
                <i className="fas fa-check-double"></i>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setShowTopMenu(!showTopMenu);
                }}
                className={`w-11 h-11 rounded-xl flex items-center justify-center text-base active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  showTopMenu
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="More Options"
                aria-label="More Options"
              >
                <i className="fas fa-ellipsis-v"></i>
              </button>

              {showTopMenu && (
                <>
                  <div
                    className="fixed inset-0 z-[150]"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setShowTopMenu(false);
                    }}
                  />
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-12 right-0 z-[160] w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shadow-xl animate-in fade-in slide-in-from-top-2 duration-150 flex flex-col gap-1 text-left"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsRenamingFolder(true);
                        setShowTopMenu(false);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white cursor-pointer transition-colors"
                    >
                      <i className="fas fa-pen text-blue-600 dark:text-blue-400 w-4"></i>
                      <span>Rename Project</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsSelectMode(true);
                        setSelectedIds(new Set(capturedPages.map((p) => p.id)));
                        setShowTopMenu(false);
                      }}
                      disabled={capturedPages.length === 0}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-check-double text-blue-600 dark:text-blue-400 w-4"></i>
                      <span>Select All Pages</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setShowTopMenu(false);
                        handleOpenExportStudio(e);
                      }}
                      disabled={capturedPages.length === 0}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-file-export text-emerald-600 dark:text-emerald-400 w-4"></i>
                      <span>Export &amp; Download</span>
                    </button>

                    <div className="h-px bg-slate-200/80 dark:bg-slate-800 my-1" />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setShowTopMenu(false);
                        setConfirmModalState({
                          isOpen: true,
                          title: 'Clear Scan Project?',
                          message: `Are you sure you want to delete all ${capturedPages.length} scanned page${capturedPages.length === 1 ? '' : 's'}? Your saved draft will be cleared.`,
                          confirmLabel: 'Clear All Pages',
                          danger: true,
                          onConfirm: () => {
                            setCapturedPages([]);
                            setSelectedIds(new Set());
                            clearScanDraft();
                            setConfirmModalState(null);
                            showSnackbar('Scan project cleared');
                          },
                        });
                      }}
                      disabled={capturedPages.length === 0}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-500/10 text-left text-sm font-semibold text-rose-600 dark:text-rose-400 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-trash-can w-4"></i>
                      <span>Clear All Pages</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setShowTopMenu(false);
                        handleBack(e);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition-colors"
                    >
                      <i className="fas fa-house w-4"></i>
                      <span>Back to Home</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Hidden Multi-File Input strictly for Gallery Images (NO capture attribute) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* Hidden Multi-Document Input for PDF, DOCX, TXT, and Images (NO capture attribute) */}
      <input
        ref={allFileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt,image/*"
        multiple
        className="hidden"
        onChange={handleAllFilesUpload}
      />

      {/* 2. MAIN GALLERY CONTENT */}
      {uiStep === 'gallery' && (
        <div className="flex-1 w-full max-w-5xl mx-auto p-3.5 sm:p-6 pb-[calc(var(--bottom-nav-height,64px)+168px)] md:pb-36 bg-slate-50 dark:bg-slate-950 transition-colors overflow-x-hidden">
          {!isSelectMode && capturedPages.length > 1 && (
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
              Tap a page to edit &middot; Hold to multi-select &middot; Drag to reorder
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {!isSelectMode && (
              <button
                type="button"
                id="scan-page-card"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  startCamera();
                }}
                className="aspect-[3/4] rounded-2xl border-2 border-dashed border-blue-300 dark:border-blue-500/40 bg-blue-50/70 dark:bg-blue-950/25 flex flex-col items-center justify-center text-blue-700 dark:text-blue-400 active:scale-[0.98] transition-all cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/45 hover:border-blue-500 dark:hover:border-blue-400 px-3"
              >
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-3 text-xl shadow-sm pointer-events-none">
                  <i className="fas fa-camera"></i>
                </div>
                <span className="text-sm font-bold text-slate-900 dark:text-white text-center pointer-events-none">
                  Scan Page
                </span>
                <span className="text-xs text-blue-600 dark:text-blue-400/80 mt-0.5 pointer-events-none">
                  Camera / Scanner
                </span>
              </button>
            )}

            {!isSelectMode && (
              <button
                type="button"
                id="upload-images-card"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="aspect-[3/4] rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/70 flex flex-col items-center justify-center text-slate-700 dark:text-slate-200 active:scale-[0.98] transition-all cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/80 hover:border-slate-400 dark:hover:border-slate-600 px-3"
              >
                <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3 text-xl text-slate-600 dark:text-slate-300 pointer-events-none">
                  <i className="fas fa-images"></i>
                </div>
                <span className="text-sm font-bold text-slate-900 dark:text-white text-center pointer-events-none">
                  Upload Images
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 pointer-events-none">
                  From Gallery
                </span>
              </button>
            )}

            {/* FULL-WIDTH ROUNDED BUTTON ROW DIRECTLY BELOW CARDS */}
            {!isSelectMode && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="col-span-2 sm:col-span-3 md:col-span-4 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-full"
              >
                {/* 1. ADD FILE / UPLOAD FILE button */}
                <button
                  type="button"
                  id="btn-add-file"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    allFileInputRef.current?.click();
                  }}
                  className="w-full min-w-0 max-w-full flex items-center justify-center gap-2.5 py-3.5 px-4 rounded-2xl bg-white dark:bg-slate-900 hover:bg-slate-100/80 dark:hover:bg-slate-800 active:scale-[0.98] transition-all border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white shadow-xs group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/60 transition-colors pointer-events-none shrink-0">
                    <i className="fas fa-paperclip text-sm"></i>
                  </div>
                  <div className="text-left pointer-events-none min-w-0 flex-1 overflow-hidden">
                    <span className="block text-sm font-bold text-slate-900 dark:text-white truncate">
                      Add File
                    </span>
                    <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                      PDF, DOCX, TXT, IMG
                    </span>
                  </div>
                </button>

                {/* 2. DOWNLOAD SCAN button: Opens Export Studio first without auto-downloading */}
                <button
                  type="button"
                  id="btn-download-scan"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleOpenExportStudio(e);
                  }}
                  disabled={capturedPages.length === 0}
                  title={capturedPages.length > 0 ? 'Export & Download Document' : 'No documents to download'}
                  className={`w-full min-w-0 max-w-full flex items-center justify-center gap-2.5 py-3.5 px-4 rounded-2xl transition-all border active:scale-[0.98] ${
                    capturedPages.length > 0
                      ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-md shadow-blue-600/20 cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 cursor-not-allowed'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm shrink-0 ${
                      capturedPages.length > 0
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/70 dark:bg-slate-800 text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    <i className="fas fa-download"></i>
                  </div>
                  <div className="text-left min-w-0 flex-1 overflow-hidden">
                    <span
                      className={`block text-sm font-bold truncate ${
                        capturedPages.length > 0 ? 'text-white' : 'text-slate-500 dark:text-slate-500'
                      }`}
                    >
                      Download Scan
                    </span>
                    <span
                      className={`block text-xs font-medium truncate tabular-nums ${
                        capturedPages.length > 0 ? 'text-blue-100' : 'text-slate-400 dark:text-slate-600'
                      }`}
                    >
                      {capturedPages.length > 0
                        ? `Export PDF (${capturedPages.length})`
                        : '0 Documents'}
                    </span>
                  </div>
                </button>
              </div>
            )}

            {/* EMPTY STATE (When project has 0 documents) */}
            {capturedPages.length === 0 && !isSelectMode && (
              <div className="col-span-2 sm:col-span-3 md:col-span-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-8 flex flex-col items-center justify-center text-center">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-800/50 flex items-center justify-center text-blue-600 dark:text-blue-400 text-2xl mb-3">
                  <i className="fas fa-file-circle-plus"></i>
                </div>
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-white mb-1">
                  No documents in this project
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm leading-relaxed">
                  Use <span className="text-blue-600 dark:text-blue-400 font-semibold">Scan Page</span>,{' '}
                  <span className="text-blue-600 dark:text-blue-400 font-semibold">Upload Images</span>, or{' '}
                  <span className="text-blue-600 dark:text-blue-400 font-semibold">Add File</span> to import documents.
                </p>
              </div>
            )}

            {/* DOCUMENT LIST STATE */}
            {capturedPages.map((p, index) => (
              <div
                key={p.id}
                className="flex flex-col animate-in zoom-in duration-200"
                draggable={!isSelectMode}
                onDragStart={() => handleDragStart(index)}
                onDragOver={handleDragOver}
                onDrop={() => handleDrop(index)}
              >
                <div
                  onMouseDown={(e) => handleTouchStart(e, p.id)}
                  onMouseMove={handleTouchMove}
                  onMouseUp={handleTouchEnd}
                  onMouseLeave={handleTouchEnd}
                  onTouchStart={(e) => handleTouchStart(e, p.id)}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  onTouchCancel={handleTouchEnd}
                  onClick={() =>
                    isSelectMode
                      ? toggleSelect(p.id)
                      : (setPreviewPage(p), setUiStep('preview'))
                  }
                  className={`relative aspect-[3/4] bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-sm border-2 transition-all cursor-pointer ${
                    selectedIds.has(p.id)
                      ? 'border-blue-600 ring-4 ring-blue-600/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500/60'
                  }`}
                >
                  <img
                    src={p.processed}
                    className="w-full h-full object-cover"
                    alt={p.name}
                  />

                  {selectedIds.has(p.id) && (
                    <div className="absolute inset-0 bg-blue-600/20 flex items-center justify-center animate-in fade-in duration-150">
                      <div className="w-11 h-11 bg-blue-600 rounded-full flex items-center justify-center text-white text-base shadow-lg border-2 border-white">
                        <i className="fas fa-check"></i>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedMenuPage(p);
                    }}
                    className="absolute top-2 right-2 w-10 h-10 min-h-[44px] min-w-[44px] bg-slate-900/80 hover:bg-blue-600 backdrop-blur-md rounded-full flex items-center justify-center text-white text-xs shadow-md transition-all active:scale-95 z-10 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    title="Page Options"
                    aria-label="Page Options"
                  >
                    <i className="fas fa-ellipsis-h text-sm"></i>
                  </button>

                  <div className="absolute bottom-2 left-2 bg-slate-900/75 backdrop-blur-md text-white text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums">
                    #{index + 1}
                  </div>
                </div>

                <div className="pt-2 px-1">
                  {editingPageId === p.id ? (
                    <div
                      className="flex items-center gap-1 w-full"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        autoFocus
                        type="text"
                        value={editingPageName}
                        onChange={(e) => setEditingPageName(e.target.value)}
                        onBlur={() => {
                          handleRenamePage(p.id, editingPageName);
                          setEditingPageId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            handleRenamePage(p.id, editingPageName);
                            setEditingPageId(null);
                          } else if (e.key === 'Escape') {
                            setEditingPageId(null);
                          }
                        }}
                        className="w-full text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/80 border border-blue-400 rounded-md px-1.5 py-0.5 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          handleRenamePage(p.id, editingPageName);
                          setEditingPageId(null);
                        }}
                        className="text-blue-600 dark:text-blue-400 text-xs px-1 hover:text-blue-700 dark:hover:text-blue-300 cursor-pointer"
                      >
                        <i className="fas fa-check"></i>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between mb-0.5 w-full gap-1">
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingPageId(p.id);
                          setEditingPageName(p.name);
                        }}
                        className="flex items-center gap-1 cursor-pointer group/name truncate flex-1"
                      >
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate group-hover/name:text-blue-600 dark:group-hover/name:text-blue-400 transition-colors">
                          {p.name}
                        </span>
                        <i className="fas fa-pencil text-[9px] text-slate-400 group-hover/name:text-blue-600 dark:group-hover/name:text-blue-400 shrink-0"></i>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {p.date}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. FLOATING CAMERA, GALLERY UPLOAD & DOWNLOAD BUTTONS (Positioned safely above bottom MobileNav) */}
      {uiStep === 'gallery' && !isSelectMode && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-[calc(var(--bottom-nav-height,64px)+16px)] md:bottom-6 right-4 sm:right-6 flex flex-col items-end gap-2.5 z-40"
        >
          {/* Secondary Download FAB: opens Export Studio first without auto-downloading */}
          <button
            type="button"
            id="documents-download-fab"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleDownloadFabClick(e);
            }}
            disabled={capturedPages.length === 0}
            title={capturedPages.length > 0 ? 'Export & Download Document' : 'No documents to download'}
            aria-label={capturedPages.length > 0 ? 'Export & Download Document' : 'No documents to download'}
            className={`w-12 h-12 rounded-full flex items-center justify-center text-base shadow-lg transition-all active:scale-90 ${
              capturedPages.length > 0
                ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 cursor-pointer'
                : 'bg-white/85 dark:bg-slate-900/75 text-slate-300 dark:text-slate-600 cursor-not-allowed border border-slate-200/80 dark:border-slate-800'
            }`}
          >
            <i className="fas fa-download pointer-events-none"></i>
          </button>

          {/* Bottom Action Row: Side-by-side Gallery Image Upload FAB and Primary Blue Camera FAB */}
          <div className="flex items-center gap-3">
            {/* Gallery Upload FAB - strictly image picker, NEVER scanner */}
            <button
              type="button"
              id="documents-upload-fab"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              title="Upload Images from Gallery"
              aria-label="Upload images from gallery"
              className="w-14 h-14 sm:w-16 sm:h-16 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-lg active:scale-90 transition-all border border-slate-200 dark:border-slate-700 cursor-pointer relative group"
            >
              <div className="relative flex items-center justify-center pointer-events-none">
                <i className="fas fa-image text-xl sm:text-2xl group-hover:scale-105 transition-transform"></i>
                <span className="absolute -bottom-1.5 -right-2 w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white dark:border-slate-800 shadow-sm">
                  <i className="fas fa-plus"></i>
                </span>
              </div>
            </button>

            {/* Primary Blue Camera FAB: strictly triggers camera / native document scanner */}
            <button
              type="button"
              id="documents-camera-fab"
              onClick={handleCameraFabClick}
              title="Scan Document Page"
              aria-label="Scan document page"
              className="w-14 h-14 sm:w-16 sm:h-16 bg-blue-600 hover:bg-blue-700 rounded-2xl flex items-center justify-center text-white text-xl sm:text-2xl shadow-lg shadow-blue-600/30 active:scale-90 transition-all border border-blue-500 cursor-pointer"
            >
              <i className="fas fa-camera pointer-events-none"></i>
            </button>
          </div>
        </div>
      )}

      {/* 4. MULTI-SELECT FOOTER */}
      {uiStep === 'gallery' && isSelectMode && (
        <div className="fixed left-0 right-0 bottom-[var(--bottom-nav-height,64px)] md:bottom-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3.5 px-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 flex gap-3 shadow-xl z-40 shrink-0">
          <button
            type="button"
            onClick={() => {
              const count = selectedIds.size;
              if (count === 0) return;
              setConfirmModalState({
                isOpen: true,
                title: `Delete ${count} Selected Page${count === 1 ? '' : 's'}?`,
                message: `Are you sure you want to remove ${count} page${count === 1 ? '' : 's'} from this scan project?`,
                confirmLabel: `Delete ${count} Page${count === 1 ? '' : 's'}`,
                danger: true,
                onConfirm: () => {
                  const deletedPages = capturedPages.filter((p) => selectedIds.has(p.id));
                  setCapturedPages((prev) => prev.filter((p) => !selectedIds.has(p.id)));
                  setSelectedIds(new Set());
                  setIsSelectMode(false);
                  setConfirmModalState(null);
                  showSnackbar(`${count} page${count === 1 ? '' : 's'} deleted`, 'Undo', () => {
                    setCapturedPages((prev) => [...prev, ...deletedPages]);
                  });
                },
              });
            }}
            disabled={selectedIds.size === 0}
            className="flex-1 bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 py-3 rounded-xl font-bold text-sm disabled:opacity-35 active:scale-95 transition-all border border-rose-200 dark:border-rose-500/30 flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed min-h-[48px]"
          >
            <i className="fas fa-trash-alt"></i> Delete ({selectedIds.size})
          </button>
          <button
            type="button"
            onClick={handleOpenExportStudio}
            disabled={selectedIds.size === 0}
            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold text-sm disabled:opacity-35 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-sm"
          >
            <i className="fas fa-file-export"></i> Export ({selectedIds.size})
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSelectMode(false);
              setSelectedIds(new Set());
            }}
            className="px-4 sm:px-5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 py-3 rounded-xl font-semibold text-sm active:scale-95 transition-all cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* 5. FULLSCREEN CAMERA INTERFACE (Optical dark viewfinder with primary blue controls) */}
      {uiStep === 'camera' && (
        <div className="fixed inset-0 z-[500] flex flex-col bg-black text-white animate-in fade-in duration-200 overflow-hidden">
          {shutterFlash && (
            <div className="absolute inset-0 bg-white z-[600] pointer-events-none transition-opacity duration-150 animate-out fade-out" />
          )}

          {captureNotice && (
            <div className="absolute top-24 left-1/2 -translate-x-1/2 z-[550] bg-blue-600 text-white px-4 py-2 rounded-2xl font-bold text-xs tracking-wide shadow-2xl flex items-center gap-2 animate-in fade-in zoom-in-95 duration-150 border border-white/25">
              <i className="fas fa-check-circle text-sm"></i>
              <span>{captureNotice}</span>
            </div>
          )}

          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="absolute inset-0 w-full h-full object-cover"
            onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
          />

          <div className="absolute top-10 left-0 right-0 px-6 flex justify-between items-center z-[510]">
            <button
              type="button"
              onClick={stopCamera}
              className="w-11 h-11 bg-black/55 backdrop-blur-md rounded-full text-white active:scale-90 transition-transform flex items-center justify-center border border-white/15 cursor-pointer"
              aria-label="Close camera"
            >
              <i className="fas fa-times text-lg"></i>
            </button>
            <div className="bg-black/55 backdrop-blur-md p-1 rounded-2xl border border-white/15 flex">
              <button
                type="button"
                onClick={() => setIsAutoMode(true)}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isAutoMode
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                Auto Crop
              </button>
              <button
                type="button"
                onClick={() => setIsAutoMode(false)}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  !isAutoMode
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                Manual
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsFlashOn(!isFlashOn)}
              className={`w-11 h-11 rounded-full backdrop-blur-md transition-all active:scale-90 flex items-center justify-center border border-white/15 cursor-pointer ${
                isFlashOn
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-black/55 text-white'
              }`}
              aria-label="Toggle flash"
            >
              <i className={`fas ${isFlashOn ? 'fa-bolt' : 'fa-bolt-slash'}`}></i>
            </button>
          </div>

          {isAutoMode && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-[82%] aspect-[3/4] border-2 border-blue-500/45 rounded-3xl relative">
                <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-blue-400 rounded-tl-xl" />
                <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-blue-400 rounded-tr-xl" />
                <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-blue-400 rounded-bl-xl" />
                <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-blue-400 rounded-br-xl" />
              </div>
            </div>
          )}

          <div className="absolute bottom-0 left-0 right-0 p-8 pb-12 flex items-center justify-between px-12 bg-gradient-to-t from-black/90 via-black/50 to-transparent z-[510]">
            <button
              type="button"
              onClick={stopCamera}
              className="w-14 h-14 rounded-2xl border-2 border-white/25 overflow-hidden bg-black/55 backdrop-blur-md cursor-pointer flex items-center justify-center active:scale-95"
              aria-label="View captured pages"
            >
              {capturedPages.length > 0 ? (
                <img
                  src={capturedPages[capturedPages.length - 1].processed}
                  className="w-full h-full object-cover"
                  alt="Last scan"
                />
              ) : (
                <i className="fas fa-images text-white/40"></i>
              )}
            </button>

            <button
              type="button"
              onClick={capturePhoto}
              className="w-20 h-20 rounded-full border-[6px] border-white/35 p-1.5 active:scale-90 transition-all shadow-2xl group relative cursor-pointer"
              aria-label="Capture photo"
            >
              <div className="w-full h-full bg-white rounded-full group-hover:scale-95 transition-transform" />
            </button>

            <button
              type="button"
              onClick={stopCamera}
              className="w-14 h-14 flex flex-col items-center justify-center text-white bg-blue-600/35 backdrop-blur-md rounded-2xl border border-blue-400/50 active:scale-95 transition-all cursor-pointer"
            >
              <span className="text-lg font-bold text-white tabular-nums">
                {capturedPages.length}
              </span>
              <span className="text-[10px] font-semibold text-blue-100">
                Done
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 6. IMAGE PREVIEW & EDITOR STEP (Optical dark photo canvas with primary blue accents) */}
      {uiStep === 'preview' && previewPage && (
        <div className="fixed inset-0 flex flex-col bg-slate-950 text-white overflow-hidden z-[400]">
          <div className="pt-10 pb-3 px-5 border-b border-white/10 flex items-center justify-between bg-slate-900 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsCropping(false);
                setUiStep('gallery');
              }}
              className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/5 text-lg active:scale-90 transition-all cursor-pointer"
              aria-label="Back to gallery"
            >
              <i className="fas fa-arrow-left"></i>
            </button>

            <button
              type="button"
              onClick={() => {
                setRenameModalPage(previewPage);
                setRenameInputVal(previewPage.name);
              }}
              className="text-sm font-bold text-blue-400 flex items-center gap-1.5 hover:text-blue-300 cursor-pointer"
            >
              <span className="truncate max-w-[160px]">{previewPage.name}</span>
              <i className="fas fa-pencil text-[10px] opacity-70"></i>
            </button>

            <button
              type="button"
              onClick={async () => {
                if (isCropping) {
                  await applyFilterAndCrop(previewPage.id, previewPage.filter, true);
                }
                setUiStep('gallery');
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-md shadow-blue-600/25 active:scale-95 transition-all cursor-pointer"
            >
              {isCropping ? 'Apply Crop' : 'Done'}
            </button>
          </div>

          <div className="flex-1 relative bg-black overflow-hidden flex items-center justify-center p-2">
            {isCropping ? (
              <div className="absolute inset-0">
                <Cropper
                  image={previewPage.original}
                  crop={crop}
                  zoom={zoom}
                  aspect={undefined}
                  onCropChange={setCrop}
                  onCropComplete={onCropComplete}
                  onZoomChange={setZoom}
                />
              </div>
            ) : (
              <img
                src={previewPage.processed}
                className="max-w-full max-h-full object-contain shadow-2xl"
                alt={previewPage.name}
              />
            )}
          </div>

          <div className="bg-slate-900 p-4 border-t border-white/10 flex flex-col gap-4 shrink-0">
            {/* Filter Selector Bar */}
            {!isCropping && (
              <div className="flex items-center justify-center sm:justify-start gap-3 overflow-x-auto no-scrollbar pb-1">
                {[
                  { id: 'none', label: 'Original', icon: 'fa-image' },
                  { id: 'magic_color', label: 'Magic', icon: 'fa-wand-magic-sparkles' },
                  { id: 'document', label: 'Doc', icon: 'fa-file-lines' },
                  { id: 'bw', label: 'B&W', icon: 'fa-circle-half-stroke' },
                  { id: 'grayscale', label: 'Gray', icon: 'fa-palette' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      applyFilterAndCrop(previewPage.id, f.id as ScanFilter, false)
                    }
                    className={`flex flex-col items-center gap-1.5 min-w-[60px] transition-all active:scale-90 cursor-pointer ${
                      previewPage.filter === f.id ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center text-base border-2 transition-all ${
                        previewPage.filter === f.id
                          ? 'bg-blue-600/20 border-blue-500 text-blue-400'
                          : 'bg-white/5 border-transparent'
                      }`}
                    >
                      <i className={`fas ${f.icon}`}></i>
                    </div>
                    <span className="text-[11px] font-semibold">
                      {f.label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (isCropping) {
                    applyFilterAndCrop(previewPage.id, previewPage.filter, true);
                  } else {
                    setIsCropping(true);
                  }
                }}
                className={`flex-1 py-3 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  isCropping
                    ? 'bg-blue-600 hover:bg-blue-700 text-white'
                    : 'bg-white/10 hover:bg-white/15 text-white border border-white/10'
                }`}
              >
                <i className={`fas ${isCropping ? 'fa-check' : 'fa-crop-simple'}`}></i>
                <span>{isCropping ? 'Save Crop' : 'Crop'}</span>
              </button>

              {isCropping ? (
                <button
                  type="button"
                  onClick={() => setIsCropping(false)}
                  className="flex-1 py-3 bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 rounded-xl font-bold text-xs cursor-pointer"
                >
                  Cancel Crop
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleRotatePage(previewPage.id)}
                    className="flex-1 py-3 bg-white/10 hover:bg-white/15 text-white border border-white/10 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                  >
                    <i className="fas fa-rotate-right"></i> Rotate
                  </button>

                  <button
                    type="button"
                    onClick={() => handleResetPageToRaw(previewPage.id)}
                    className="py-3 px-4 bg-white/10 hover:bg-white/15 text-slate-300 border border-white/10 rounded-xl font-bold text-xs active:scale-95 cursor-pointer"
                    title="Reset to Original"
                    aria-label="Reset to Original"
                  >
                    <i className="fas fa-rotate-left"></i>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const targetPage = previewPage;
                      setConfirmModalState({
                        isOpen: true,
                        title: `Delete "${targetPage.name}"?`,
                        message: 'Are you sure you want to remove this scanned page from your project?',
                        confirmLabel: 'Delete Page',
                        danger: true,
                        onConfirm: () => {
                          setCapturedPages((prev) =>
                            prev.filter((p) => p.id !== targetPage.id)
                          );
                          setPreviewPage(null);
                          setUiStep('gallery');
                          setConfirmModalState(null);
                          showSnackbar('Page deleted', 'Undo', () => {
                            setCapturedPages((prev) => [targetPage, ...prev]);
                          });
                        },
                      });
                    }}
                    className="py-3 px-4 bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 rounded-xl font-bold text-xs border border-rose-500/25 active:scale-95 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                    title="Delete Page"
                    aria-label="Delete Page"
                  >
                    <i className="fas fa-trash-alt"></i>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. EXPORT / SHARE MODAL */}
      {showShareModal && (
        <div className="fixed inset-0 z-[1000] bg-slate-950/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl p-6 pb-20 sm:pb-6 max-w-xl mx-auto shadow-2xl flex flex-col gap-5">
            <div className="flex items-center gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div className="w-12 h-12 bg-blue-600 text-white rounded-2xl flex items-center justify-center text-xl shadow-sm shrink-0">
                <i className="fas fa-file-export"></i>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">{folderName}</h3>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {isSelectMode ? selectedIds.size : capturedPages.length} Page(s) Ready
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Close export modal"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between py-1">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Output Format</span>
                <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setExportFormat('PDF')}
                    className={`px-5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      exportFormat === 'PDF'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportFormat('JPG')}
                    className={`px-5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      exportFormat === 'JPG'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    JPG
                  </button>
                </div>
              </div>

              {[
                {
                  label: 'Save Pages Separately (.ZIP)',
                  value: saveSeparately,
                  setter: setSaveSeparately,
                },
                {
                  label: 'Enable PDF Password',
                  value: enablePassword,
                  setter: setEnablePassword,
                  disabled: exportFormat === 'JPG',
                },
                {
                  label: 'Extract OCR Text (.TXT) with Google AI (Free)',
                  value: enableOCR,
                  setter: setEnableOCR,
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className={`flex items-center justify-between gap-3 py-2.5 border-b border-slate-100 dark:border-slate-800 ${
                    item.disabled ? 'opacity-40' : ''
                  }`}
                >
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
                  <button
                    type="button"
                    disabled={item.disabled}
                    onClick={() => item.setter(!item.value)}
                    className={`w-11 h-6 rounded-full transition-all relative shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                      item.value ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <div
                      className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-sm ${
                        item.value ? 'left-6' : 'left-1'
                      }`}
                    />
                  </button>
                </div>
              ))}

              {/* Inline Password Input (Replaces blocked window.prompt) */}
              {enablePassword && exportFormat === 'PDF' && (
                <div className="pt-1">
                  <input
                    type="password"
                    value={pdfPassword}
                    onChange={(e) => setPdfPassword(e.target.value)}
                    placeholder="Enter PDF password..."
                    className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="flex-1 py-3.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-2xl font-semibold text-slate-700 dark:text-slate-300 text-sm active:scale-95 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="flex-1 py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-sm shadow-md shadow-blue-600/20 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <i className="fas fa-download"></i> Export Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7b. PAGE ACTIONS MODAL */}
      {selectedMenuPage && (
        <div className="fixed inset-0 z-[1100] bg-slate-950/60 dark:bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl p-6 pb-20 sm:pb-6 shadow-2xl flex flex-col gap-3">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <img
                src={selectedMenuPage.processed}
                alt={selectedMenuPage.name}
                className="w-12 h-16 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
                  {selectedMenuPage.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{selectedMenuPage.date}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMenuPage(null)}
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm cursor-pointer transition-colors"
                aria-label="Close page options"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {/* Mobile Reorder Controls */}
            {capturedPages.length > 1 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleMovePage(selectedMenuPage.id, 'left')}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <i className="fas fa-arrow-left text-blue-600 dark:text-blue-400"></i> Move Earlier
                </button>
                <button
                  type="button"
                  onClick={() => handleMovePage(selectedMenuPage.id, 'right')}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  Move Later <i className="fas fa-arrow-right text-blue-600 dark:text-blue-400"></i>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const page = selectedMenuPage;
                  setSelectedMenuPage(null);
                  setRenameModalPage(page);
                  setRenameInputVal(page.name);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold text-sm cursor-pointer transition-colors"
              >
                <i className="fas fa-pencil text-blue-600 dark:text-blue-400 w-5"></i>
                <span>Rename Page</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewPage(selectedMenuPage);
                  setUiStep('preview');
                  setSelectedMenuPage(null);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold text-sm cursor-pointer transition-colors"
              >
                <i className="fas fa-crop-simple text-blue-600 dark:text-blue-400 w-5"></i>
                <span>Edit, Crop &amp; Filters</span>
              </button>

              <button
                type="button"
                onClick={() => handleRotatePage(selectedMenuPage.id)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold text-sm cursor-pointer transition-colors"
              >
                <i className="fas fa-rotate-right text-emerald-600 dark:text-emerald-400 w-5"></i>
                <span>Rotate 90° Clockwise</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  handleExportSinglePage(selectedMenuPage, 'PDF');
                  setSelectedMenuPage(null);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold text-sm cursor-pointer transition-colors"
              >
                <i className="fas fa-file-pdf text-rose-600 dark:text-rose-400 w-5"></i>
                <span>Download Page as PDF</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  handleExportSinglePage(selectedMenuPage, 'JPG');
                  setSelectedMenuPage(null);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold text-sm cursor-pointer transition-colors"
              >
                <i className="fas fa-file-image text-blue-600 dark:text-blue-400 w-5"></i>
                <span>Download Page as JPG</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const pageToDelete = selectedMenuPage;
                  setSelectedMenuPage(null);
                  setConfirmModalState({
                    isOpen: true,
                    title: `Delete "${pageToDelete.name}"?`,
                    message: `Are you sure you want to remove this page from your scan project? You can undo this action.`,
                    confirmLabel: 'Delete Page',
                    danger: true,
                    onConfirm: () => {
                      setCapturedPages((prev) => prev.filter((p) => p.id !== pageToDelete.id));
                      if (previewPage?.id === pageToDelete.id) {
                        setPreviewPage(null);
                      }
                      setConfirmModalState(null);
                      showSnackbar(`Deleted "${pageToDelete.name}"`, 'Undo', () => {
                        setCapturedPages((prev) => [...prev, pageToDelete]);
                      });
                    },
                  });
                }}
                className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-semibold text-sm border border-rose-200 dark:border-rose-500/20 cursor-pointer transition-colors min-h-[48px]"
              >
                <i className="fas fa-trash-can w-5"></i>
                <span>Delete Page</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7c. DEDICATED RENAME MODAL */}
      {renameModalPage && (
        <div className="fixed inset-0 z-[1200] bg-slate-950/60 dark:bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <i className="fas fa-pencil text-blue-600 dark:text-blue-400"></i> Rename Page
              </h3>
              <button
                type="button"
                onClick={() => setRenameModalPage(null)}
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm cursor-pointer transition-colors"
                aria-label="Close rename modal"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <input
              autoFocus
              type="text"
              value={renameInputVal}
              onChange={(e) => setRenameInputVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleRenamePage(renameModalPage.id, renameInputVal);
                  setRenameModalPage(null);
                } else if (e.key === 'Escape') {
                  setRenameModalPage(null);
                }
              }}
              placeholder="e.g. ID Front, Bill Page 1..."
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-[15px] font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setRenameModalPage(null)}
                className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-sm cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRenamePage(renameModalPage.id, renameInputVal);
                  setRenameModalPage(null);
                }}
                className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm cursor-pointer transition-colors shadow-sm"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. LOADING / PROCESSING OVERLAY */}
      {(state.status === 'processing' || state.status === 'loading') && (
        <div className="fixed inset-0 z-[2000] bg-white/95 dark:bg-slate-950/95 backdrop-blur-2xl flex flex-col items-center justify-center p-8 text-center text-slate-900 dark:text-white">
          <div className="relative w-24 h-24 mb-6">
            <div className="absolute inset-0 border-[6px] border-slate-200 dark:border-slate-800 rounded-full" />
            <div className="absolute inset-0 border-[6px] border-blue-600 border-t-transparent rounded-full animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center text-blue-600 dark:text-blue-400 text-lg font-bold tabular-nums">
              {state.progress}%
            </div>
          </div>
          <h2 className="text-xl font-bold mb-1.5 text-slate-900 dark:text-white">Working...</h2>
          <p className="text-slate-600 dark:text-slate-400 font-medium text-sm max-w-xs">
            {state.message}
          </p>

          {/* User Cancel / Dismiss Escape Hatch */}
          <button
            type="button"
            onClick={() => {
              setState({ status: 'idle', progress: 0 });
              setUiStep('gallery');
            }}
            className="mt-8 px-6 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-semibold text-sm border border-slate-200 dark:border-slate-700 transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
          >
            <i className="fas fa-times text-xs"></i>
            <span>Cancel &amp; Continue</span>
          </button>
        </div>
      )}

      {/* 8b. ERROR OVERLAY */}
      {state.status === 'error' && (
        <div className="fixed inset-0 z-[2500] bg-slate-950/60 dark:bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl flex flex-col items-center">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center text-2xl mb-4">
              <i className="fas fa-triangle-exclamation"></i>
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Something Went Wrong</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xs mb-6 leading-relaxed">{state.message}</p>
            <button
              type="button"
              onClick={() => setState({ status: 'idle', progress: 0 })}
              className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm cursor-pointer transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* 9. ADVANCED EXPORT, COMPRESSION & SHARE STUDIO */}
      {state.status === 'success' && (
        <div className="fixed inset-0 z-[3000] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between items-center animate-in zoom-in-95 duration-200 overflow-y-auto no-scrollbar transition-colors">
          {/* Top Sticky Header */}
          <div className="w-full sticky top-0 z-20 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80">
            <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setState({ status: 'idle', progress: 0 });
                  setHasDownloaded(false);
                  setUiStep('gallery');
                }}
                className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors py-1.5 px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <i className="fas fa-arrow-left text-xs"></i>
                <span>Folder</span>
              </button>
              <div className="text-center">
                <span className="text-[15px] font-bold text-slate-900 dark:text-white">
                  Export &amp; Share
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/60 px-2.5 py-1 rounded-xl">
                <i className="fas fa-folder-closed text-[10px]"></i>
                <span className="truncate max-w-[90px]">{folderName}</span>
              </div>
            </div>
          </div>

          {/* Main Studio Body */}
          <div className="flex-1 w-full max-w-lg mx-auto p-4 sm:p-5 space-y-4 my-auto">
            {/* Top Hero Status Banner */}
            <div className="flex flex-col items-center text-center pt-1">
              <div
                className={`w-16 h-16 text-white text-2xl rounded-2xl flex items-center justify-center mb-3 shadow-md shrink-0 ${
                  hasDownloaded
                    ? 'bg-emerald-600 shadow-emerald-600/20'
                    : 'bg-blue-600 shadow-blue-600/20'
                }`}
              >
                <i className={`fas ${hasDownloaded ? 'fa-check-double' : 'fa-file-export'}`}></i>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                {hasDownloaded ? 'Ready & Saved' : 'Export Document'}
              </h2>
              <p className="text-slate-600 dark:text-slate-400 font-mono text-xs font-semibold truncate max-w-full px-4 mt-1">
                {state.resultFileName || `${folderName}.${exportFormatSelection.toLowerCase()}`}
              </p>
              <div className="flex items-center gap-2 mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {targetPages.length} {targetPages.length === 1 ? 'Page' : 'Pages'}
                </span>
                <span aria-hidden="true">&middot;</span>
                <span className="text-blue-600 dark:text-blue-400 font-semibold">
                  Est. ~{currentEstimate.formatted}
                </span>
              </div>
            </div>

            {/* 4. SAVED LOCATION / FOLDER PATH CONFIRMATION CARD (CRITICAL) */}
            {savedFeedback && savedFeedback.visible && (
              <div className="w-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-500/50 rounded-2xl p-4 sm:p-5 shadow-sm animate-in slide-in-from-top-3 duration-300 relative text-left">
                {/* Dismiss button */}
                <button
                  type="button"
                  onClick={() => setSavedFeedback((prev) => (prev ? { ...prev, visible: false } : null))}
                  className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-xs transition-colors cursor-pointer"
                  title="Dismiss banner"
                  aria-label="Dismiss banner"
                >
                  <i className="fas fa-times"></i>
                </button>

                {/* Status Header */}
                <div className="flex items-center gap-3 mb-3 pr-8">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-base font-bold shadow-xs shrink-0">
                    <i className="fas fa-check"></i>
                  </div>
                  <div>
                    <span className="block text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      File Saved Successfully
                    </span>
                    <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80 font-medium tabular-nums">
                      {savedFeedback.fileSizeText ? `${savedFeedback.fileSizeText} · ` : ''}File ready in storage
                    </p>
                  </div>
                </div>

                {/* File Details Box */}
                <div className="bg-white dark:bg-slate-950/80 border border-emerald-200/80 dark:border-emerald-500/25 rounded-xl p-3 space-y-2 mb-3.5">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold mb-0.5 flex items-center gap-1.5">
                      <i className="fas fa-file-lines text-emerald-600 dark:text-emerald-400"></i>
                      <span>File Name</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-all select-all font-mono">
                      {savedFeedback.fileName}
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold mb-0.5 flex items-center gap-1.5">
                      <i className="fas fa-folder-open text-amber-600 dark:text-amber-400"></i>
                      <span>Folder Location</span>
                    </div>
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 break-all select-all flex items-center gap-1.5 font-mono">
                      <span>{savedFeedback.savedPath}</span>
                    </div>
                  </div>
                </div>

                {/* Action Buttons inside the banner */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      openSavedFileSafely(
                        savedFeedback.savedPath,
                        savedFeedback.mimeType,
                        savedFeedback.blobUrl || state.resultUrl
                      )
                    }
                    className="w-full bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] transition-all text-white font-bold py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 text-xs shadow-xs cursor-pointer min-h-[44px]"
                  >
                    <i className="fas fa-folder-open text-sm"></i>
                    <span>Open File</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      shareSavedFileSafely(
                        savedFeedback.savedPath,
                        savedFeedback.mimeType,
                        currentResultBlob || savedFeedback.blob || state.resultUrl,
                        savedFeedback.fileName
                      )
                    }
                    className="w-full bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 active:scale-[0.98] transition-all text-emerald-700 dark:text-emerald-300 font-bold py-2.5 px-3 rounded-xl border border-emerald-300 dark:border-emerald-500/40 flex items-center justify-center gap-2 text-xs cursor-pointer min-h-[44px]"
                  >
                    <i className="fas fa-share-nodes text-sm"></i>
                    <span>Share Now</span>
                  </button>
                </div>
              </div>
            )}

            {/* 1. FORMAT & PAGE MODE SELECTION CARD */}
            <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 text-left space-y-3.5 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xs font-bold tabular-nums">
                    1
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    File Format &amp; Mode
                  </h3>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                  {targetPages.length} {targetPages.length === 1 ? 'Page' : 'Pages'}
                </span>
              </div>

              {/* Format Selector Grid */}
              <div className="grid grid-cols-4 gap-2">
                {(['PDF', 'JPG', 'PNG', 'ZIP'] as ExportFileFormat[]).map((fmt) => {
                  const isSelected = exportFormatSelection === fmt;
                  const icon =
                    fmt === 'PDF'
                      ? 'fa-file-pdf'
                      : fmt === 'JPG'
                      ? 'fa-file-image'
                      : fmt === 'PNG'
                      ? 'fa-image'
                      : 'fa-file-zipper';
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setExportFormatSelection(fmt)}
                      className={`py-3 px-2 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 border cursor-pointer ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <i className={`fas ${icon} text-base`}></i>
                      <span>{fmt}</span>
                    </button>
                  );
                })}
              </div>

              {/* Multi-Page Mode Options (when multiple pages exist) */}
              {targetPages.length > 1 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Multi-Page Mode
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPageExportMode('merged')}
                      className={`py-2.5 px-2 rounded-xl text-xs font-semibold flex flex-col items-center text-center gap-1 border transition-all active:scale-95 cursor-pointer ${
                        pageExportMode === 'merged'
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-500 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <i className="fas fa-layer-group text-xs"></i>
                      <span>Single Merged</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPageExportMode('separate')}
                      className={`py-2.5 px-2 rounded-xl text-xs font-semibold flex flex-col items-center text-center gap-1 border transition-all active:scale-95 cursor-pointer ${
                        pageExportMode === 'separate'
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-500 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <i className="fas fa-copy text-xs"></i>
                      <span>Separate Files</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPageExportMode('zip')}
                      className={`py-2.5 px-2 rounded-xl text-xs font-semibold flex flex-col items-center text-center gap-1 border transition-all active:scale-95 cursor-pointer ${
                        pageExportMode === 'zip'
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-500 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <i className="fas fa-file-zipper text-xs"></i>
                      <span>In ZIP (.zip)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. COMPRESSION & QUALITY CARD (WITH LIVE ESTIMATED FILE SIZE) */}
            <div
              ref={compressionSectionRef}
              className={`w-full bg-white dark:bg-slate-900 border rounded-2xl p-4 sm:p-5 text-left space-y-3.5 shadow-xs transition-all duration-500 ${
                isCompressionHighlighted
                  ? 'border-blue-500 ring-4 ring-blue-500/20 shadow-lg'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xs font-bold tabular-nums">
                    2
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Compression &amp; Quality
                  </h3>
                </div>
                <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1">
                  <i className="fas fa-bolt text-[11px]"></i> Live Estimate
                </span>
              </div>

              {/* 3 Compression Presets */}
              <div className="space-y-2">
                {/* 1. As It Is (Original - 100%) */}
                <div
                  onClick={() => setCompressionPreset('original')}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 active:scale-[0.99] ${
                    compressionPreset === 'original'
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-500'
                      : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        compressionPreset === 'original'
                          ? 'border-blue-600 bg-blue-600'
                          : 'border-slate-400 dark:border-slate-600'
                      }`}
                    >
                      {compressionPreset === 'original' && (
                        <div className="w-2 h-2 rounded-full bg-white"></div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          Original (100%)
                        </span>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          &middot; Max clarity
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        No compression, full resolution
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-200 font-mono">
                      ~{liveEstimates.original.formatted}
                    </div>
                    <div className="text-[11px] text-slate-500">Raw</div>
                  </div>
                </div>

                {/* 2. Medium Compress (Balanced - 70%) - Default Selected */}
                <div
                  onClick={() => setCompressionPreset('medium')}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 active:scale-[0.99] ${
                    compressionPreset === 'medium'
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-500'
                      : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        compressionPreset === 'medium'
                          ? 'border-emerald-600 bg-emerald-600'
                          : 'border-slate-400 dark:border-slate-600'
                      }`}
                    >
                      {compressionPreset === 'medium' && (
                        <div className="w-2 h-2 rounded-full bg-white"></div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                          Balanced (70%)
                        </span>
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          &middot; Recommended
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        Ideal for WhatsApp &amp; Email sharing
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 font-mono">
                      ~{liveEstimates.medium.formatted}
                    </div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      -{liveEstimates.medium.savingsPercent}%
                    </div>
                  </div>
                </div>

                {/* 3. Extreme Compress (Small Size - 40%) */}
                <div
                  onClick={() => setCompressionPreset('extreme')}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 active:scale-[0.99] ${
                    compressionPreset === 'extreme'
                      ? 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-500'
                      : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        compressionPreset === 'extreme'
                          ? 'border-amber-600 bg-amber-600'
                          : 'border-slate-400 dark:border-slate-600'
                      }`}
                    >
                      {compressionPreset === 'extreme' && (
                        <div className="w-2 h-2 rounded-full bg-white"></div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                          Small Size (40%)
                        </span>
                        <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                          &middot; Govt Forms
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        Under 100KB&ndash;200KB (Aadhaar, UPSC)
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-xs font-bold text-amber-700 dark:text-amber-300 font-mono">
                      ~{liveEstimates.extreme.formatted}
                    </div>
                    <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                      -{liveEstimates.extreme.savingsPercent}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Live size summary indicator */}
              <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-xl px-3 py-2.5 flex items-center justify-between text-xs tabular-nums">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <i className="fas fa-chart-pie text-blue-600 dark:text-blue-400 text-xs"></i>
                  <span>Est. Size:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    ~{currentEstimate.formatted}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {compressionPreset === 'original' ? (
                    'Original 100%'
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      Save ~{'savingsPercent' in currentEstimate ? currentEstimate.savingsPercent : 0}%
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 3. MAIN ACTION BUTTONS */}
            <div className="w-full space-y-3 pt-1">
              {/* PRIMARY CTA: DOWNLOAD FILE BUTTON */}
              <button
                type="button"
                id="btn-export-download-file"
                onClick={handleExportDownloadAction}
                disabled={isExportingAction}
                aria-label={`Download file in ${exportFormatSelection} format`}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 px-6 rounded-2xl font-bold text-[15px] shadow-md shadow-blue-600/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 disabled:opacity-50 cursor-pointer"
              >
                {isExportingAction ? (
                  <>
                    <i className="fas fa-spinner fa-spin text-lg"></i>
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <i className="fas fa-file-arrow-down text-lg"></i>
                    <span>Download File ({exportFormatSelection})</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                {/* SECONDARY: COMPRESS FILE BUTTON */}
                <button
                  type="button"
                  onClick={handleCompressFocusClick}
                  className="w-full bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 py-3.5 px-3 rounded-2xl font-semibold text-sm active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <i className="fas fa-file-zipper text-sm text-blue-600 dark:text-blue-400"></i>
                  <span>Compress</span>
                </button>

                {/* SECONDARY: SHARE FILE BUTTON */}
                <button
                  type="button"
                  onClick={handleExportShareAction}
                  disabled={isExportingAction}
                  className="w-full bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 py-3.5 px-3 rounded-2xl font-semibold text-sm active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <i className="fas fa-share-nodes text-sm"></i>
                  <span>Share File</span>
                </button>
              </div>

              <RemoveAdsCard className="mt-1" />

              {hasDownloaded && (
                <DownloadSuccessAdArea
                  downloadKey={state.resultFileName || folderName}
                  className="mt-2 pt-1"
                />
              )}

              {/* Back to Document Folder */}
              <button
                type="button"
                onClick={() => {
                  setState({ status: 'idle', progress: 0 });
                  setHasDownloaded(false);
                  setUiStep('gallery');
                }}
                className="w-full text-slate-600 dark:text-slate-400 font-semibold text-sm py-3 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <i className="fas fa-arrow-left text-xs"></i>
                <span>Back to Document Folder</span>
              </button>
            </div>
          </div>

          {quickCompressModalOpen && state.resultUrl && (
            <QuickCompressModal
              isOpen={quickCompressModalOpen}
              onClose={() => setQuickCompressModalOpen(false)}
              fileSource={currentResultBlob || state.resultUrl}
              fileName={state.resultFileName || `${folderName}.${exportFormatSelection.toLowerCase()}`}
              fileType={state.resultFileName?.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image'}
            />
          )}
        </div>
      )}

      {/* Floating Snackbar Toast with OPEN Action */}
      {snackbar.visible && (
        <div className="fixed bottom-[calc(var(--bottom-nav-height,64px)+16px)] md:bottom-6 left-1/2 -translate-x-1/2 z-[9999] max-w-sm w-[90%] bg-slate-900 dark:bg-slate-800 backdrop-blur-xl border border-slate-700 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-400 text-xs shrink-0">
              <i className="fas fa-check"></i>
            </div>
            <p className="text-xs font-semibold text-white truncate">{snackbar.message}</p>
          </div>
          {snackbar.actionLabel && (
            <button
              type="button"
              onClick={() => {
                snackbar.onAction?.();
                setSnackbar((s) => ({ ...s, visible: false }));
              }}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-bold text-xs rounded-xl transition-all shrink-0 cursor-pointer shadow-sm"
            >
              {snackbar.actionLabel}
            </button>
          )}
        </div>
      )}



      {/* DEDICATED SLIDE-UP CONFIRMATION BOTTOM SHEET (For Deleting Pages / Clearing Project) */}
      {confirmModalState?.isOpen && (
        <div
          onClick={() => {
            if (confirmModalState.onCancel) {
              confirmModalState.onCancel();
            }
            setConfirmModalState(null);
          }}
          className="fixed inset-0 z-[10100] bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl p-5 pb-8 sm:pb-5 shadow-2xl flex flex-col text-left space-y-4 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
          >
            {/* Sheet Handle for Mobile */}
            <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto sm:hidden -mt-1 mb-1" />

            <div className="flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center text-lg shrink-0 ${
                  confirmModalState.danger
                    ? 'bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400'
                    : 'bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-blue-600 dark:text-blue-400'
                }`}
              >
                <i className={confirmModalState.danger ? 'fas fa-trash-can' : 'fas fa-circle-question'}></i>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {confirmModalState.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {confirmModalState.message}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (confirmModalState.onCancel) {
                    confirmModalState.onCancel();
                  }
                  setConfirmModalState(null);
                }}
                className="w-full py-3 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-sm transition-all active:scale-95 border border-slate-200/80 dark:border-slate-700 cursor-pointer min-h-[46px]"
              >
                {confirmModalState.cancelLabel || 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmModalState.onConfirm();
                }}
                className={`w-full py-3 px-3 rounded-xl font-bold text-sm shadow-sm transition-all active:scale-95 cursor-pointer min-h-[46px] ${
                  confirmModalState.danger
                    ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20'
                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20'
                }`}
              >
                {confirmModalState.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRE-DOWNLOAD AD COUNTDOWN MODAL */}
      {isPreDownloadAdOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col items-center text-center relative animate-in zoom-in-95 duration-200">
            {/* Dismiss / Cancel button */}
            <button
              type="button"
              onClick={handleCancelPreDownload}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center text-xs transition-colors cursor-pointer"
              title="Cancel"
            >
              <i className="fas fa-xmark"></i>
            </button>

            {/* Document icon */}
            <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center text-2xl mb-3 shadow-xs">
              <i className={`fas ${exportFormatSelection === 'JPG' || exportFormatSelection === 'PNG' ? 'fa-file-image' : 'fa-file-pdf'}`}></i>
            </div>

            {/* Sponsored Badge */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 text-[11px] font-semibold mb-2">
              <i className="fas fa-rectangle-ad text-xs"></i>
              <span>Free Tier • Sponsored</span>
            </div>

            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mb-1.5">
              Preparing Document
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mb-4">
              Packaging scanned pages with high resolution and clarity...
            </p>

            {/* Waiting Time Countdown Box */}
            <div className="w-full bg-slate-100 dark:bg-slate-800/80 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5 text-left">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold font-mono">
                  {adCountdown > 0 ? `${adCountdown}s` : <i className="fas fa-check text-[10px]"></i>}
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Waiting Time
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {adCountdown > 0 ? 'Starting in a moment' : 'Ready to download'}
                  </div>
                </div>
              </div>
              <div className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                {adCountdown > 0 ? `${adCountdown}s` : '0s'}
              </div>
            </div>

            {/* Action Continue Button */}
            <button
              type="button"
              onClick={handleProceedPreDownload}
              className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-md shadow-blue-600/20 cursor-pointer"
            >
              {adCountdown > 0 ? (
                <>
                  <span>Continue to Download</span>
                  <span className="font-mono text-xs opacity-90">({adCountdown}s)</span>
                </>
              ) : (
                <>
                  <i className="fas fa-arrow-down text-xs"></i>
                  <span>Download Now</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* 1-SECOND SUCCESS ANIMATION OVERLAY */}
      {isSuccessAnimating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 rounded-3xl p-6 sm:p-7 shadow-2xl flex flex-col items-center text-center max-w-xs w-full animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-2xl mb-3 shadow-md shadow-emerald-500/20 ring-4 ring-emerald-50 dark:ring-emerald-900/30">
              <i className="fas fa-check text-2xl animate-in zoom-in duration-300"></i>
            </div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              File Saved Successfully!
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Ready in Downloads &amp; storage
            </p>
          </div>
        </div>
      )}

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
      `}</style>
    </div>
  );
};

export default Scan;
