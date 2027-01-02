import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ProcessingState } from '../types';
import { useLanguage } from '../i18n';
import {
  shareFileViaAndroidBridge,
  saveFileViaWebViewOrBrowser,
  hideBannerAd,
} from '../utils/shareHelper';
import { isPremiumUser } from '../utils/billing';
import {
  IDCardFilterType,
  autoPrepareLandscapeCR80,
  applyIdCardFilter,
} from '../utils/idCardImageProcessor';
import DownloadSuccessAdArea from '../components/DownloadSuccessAdArea';
import RemoveAdsCard from '../components/RemoveAdsCard';
import QuickCompressModal from '../components/QuickCompressModal';
import A4CanvaEditor from '../components/A4CanvaEditor';
import SlimCardToolbar from '../components/SlimCardToolbar';
import MoreOptionsAccordion from '../components/MoreOptionsAccordion';
import CameraModal from '../components/CameraModal';
import CardCropModal from '../components/CardCropModal';
import {
  CardLayoutType,
  CardLayoutArrangement,
  EditableCardState,
  CanvasEditorViewOptions,
  PaperSizeType,
  UnitType,
  IdPresetId,
  CustomCardSizeMm,
  PAPER_SIZES,
  GLOBAL_ID_PRESETS,
  GLOBAL_ID_PRESET_ORDER,
  computeArrangedCardStates,
  loadSavedCardLayout,
  saveCardLayoutToStorage,
  DEFAULT_VIEW_OPTIONS,
  renderCardForPdf,
  renderA4PageToJpg,
  createBilingualLabelImage,
  formatDimensionPair,
  normalizePresetId,
  resolvePresetDimensionsMm,
  mmToIn,
  inToMm,
} from '../cardLayoutConfig';

const IDCardMerge: React.FC = () => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  // Load saved layout, paper size, unit, and custom dimensions from localStorage (safe try/catch)
  const initialData = useRef(loadSavedCardLayout('fit_width')).current;

  const [paperSize, setPaperSize] = useState<PaperSizeType>(initialData.paperSize);
  const [unit, setUnit] = useState<UnitType>(initialData.unit);
  const [customSizeMm, setCustomSizeMm] = useState<CustomCardSizeMm>(initialData.customSizeMm);
  const [customWidthInput, setCustomWidthInput] = useState<string>(() =>
    initialData.unit === 'in'
      ? mmToIn(initialData.customSizeMm.widthMm).toFixed(2)
      : String(initialData.customSizeMm.widthMm)
  );
  const [customHeightInput, setCustomHeightInput] = useState<string>(() =>
    initialData.unit === 'in'
      ? mmToIn(initialData.customSizeMm.heightMm).toFixed(2)
      : String(initialData.customSizeMm.heightMm)
  );
  const [isGlobalSizesOpen, setIsGlobalSizesOpen] = useState<boolean>(false);
  const [lastPickedGlobalPreset, setLastPickedGlobalPreset] = useState<IdPresetId>(() => {
    const p = initialData.preset;
    return p === 'passport_bio' || p === 'id2_large' || p === 'pocket_lam' || p === 'custom'
      ? p
      : 'large_copy';
  });
  const [wasScaledToFit, setWasScaledToFit] = useState<boolean>(false);

  const [cards, setCards] = useState<Record<'front' | 'back', EditableCardState>>(() => {
    if (initialData.cards) {
      return initialData.cards;
    }
    return computeArrangedCardStates('fit_width', 'vertical', initialData.paperSize, initialData.customSizeMm).cards;
  });
  const [activePreset, setActivePreset] = useState<IdPresetId>(initialData.preset);
  const [layoutArrangement, setLayoutArrangement] = useState<CardLayoutArrangement>('vertical');
  const [options, setOptions] = useState<CanvasEditorViewOptions>(() => ({
    ...initialData.options,
    showCutGuides: false,
    showLabels: false,
  }));

  // Selected card for editing ('front' | 'back' | null)
  const [selectedCardId, setSelectedCardId] = useState<'front' | 'back' | null>(null);

  // Download Options: Format (PDF vs JPG) & Compression / Quality Level (default 300 DPI)
  const [downloadFormat, setDownloadFormat] = useState<'pdf' | 'jpg'>('pdf');
  const [compressLevel, setCompressLevel] = useState<'high' | 'standard' | 'compressed' | 'ultra_compressed'>('high');
  const [quickCompressModalOpen, setQuickCompressModalOpen] = useState<boolean>(false);
  const [adState, setAdState] = useState<'idle' | 'downloading'>('idle');
  const [hasDownloaded, setHasDownloaded] = useState<boolean>(false);
  const [isSuccessAnimating, setIsSuccessAnimating] = useState<boolean>(false);
  const [isSharing, setIsSharing] = useState<boolean>(false);
  const latestResultBlobRef = useRef<{ blob: Blob; mimeType: string; fileName: string } | null>(null);

  // History Stacks
  const [undoStack, setUndoStack] = useState<Array<Record<'front' | 'back', EditableCardState>>>([]);
  const [redoStack, setRedoStack] = useState<Array<Record<'front' | 'back', EditableCardState>>>([]);

  // Source images (for non-destructive Re-crop / Edit), Raw cropped (before print filters), Display images & Active Filters
  const [sourceFrontImage, setSourceFrontImage] = useState<string | null>(null);
  const [sourceBackImage, setSourceBackImage] = useState<string | null>(null);
  const [rawFrontCropped, setRawFrontCropped] = useState<string | null>(null);
  const [rawBackCropped, setRawBackCropped] = useState<string | null>(null);
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [backImage, setBackImage] = useState<string | null>(null);
  const [frontFilter, setFrontFilter] = useState<IDCardFilterType>('original');
  const [backFilter, setBackFilter] = useState<IDCardFilterType>('original');
  const [isApplyingFilter, setIsApplyingFilter] = useState<'front' | 'back' | null>(null);

  const frontFilterRef = useRef<IDCardFilterType>('original');
  const backFilterRef = useRef<IDCardFilterType>('original');
  const layoutArrangementRef = useRef<CardLayoutArrangement>('vertical');
  const activePresetRef = useRef<IdPresetId>(initialData.preset);
  const paperSizeRef = useRef<PaperSizeType>(initialData.paperSize);
  const customSizeMmRef = useRef<CustomCardSizeMm>(initialData.customSizeMm);

  useEffect(() => {
    frontFilterRef.current = frontFilter;
  }, [frontFilter]);

  useEffect(() => {
    backFilterRef.current = backFilter;
  }, [backFilter]);

  useEffect(() => {
    layoutArrangementRef.current = layoutArrangement;
  }, [layoutArrangement]);

  useEffect(() => {
    activePresetRef.current = activePreset;
  }, [activePreset]);

  useEffect(() => {
    paperSizeRef.current = paperSize;
  }, [paperSize]);

  useEffect(() => {
    customSizeMmRef.current = customSizeMm;
  }, [customSizeMm]);

  // Track if user manually adjusted layout
  const userHasCustomizedRef = useRef<boolean>(false);

  // Clear any existing bottom screen banner ad on entering ID Card Merge
  useEffect(() => {
    hideBannerAd();
  }, []);

  // Camera modal state
  const [cameraModalOpen, setCameraModalOpen] = useState<boolean>(false);
  const [cameraTargetSide, setCameraTargetSide] = useState<'front' | 'back'>('front');

  // Manual 4-corner crop fine-tuning modal state
  const [cropModalOpen, setCropModalOpen] = useState<boolean>(false);
  const [imageToCrop, setImageToCrop] = useState<string | null>(null);
  const [cropTargetSide, setCropTargetSide] = useState<'front' | 'back'>('front');

  // Global callback for native Android ID card camera bridge:
  // window.onIdCardPhotoCaptured(side, dataUrl, isAutoCropped = false)
  // - If isAutoCropped === true: bypasses crop modal, auto-rotates to landscape, prepares CR80 (85.6x54mm), places on A4.
  // - If isAutoCropped === false (or omitted): opens 4-Corner Perspective Cropper without changing tabs.
  useEffect(() => {
    const handleIdCardPhoto = async (
      side: 'front' | 'back' | string,
      dataUrl: string,
      isAutoCropped: boolean = false
    ) => {
      console.log('[IDCardMerge] onIdCardPhotoCaptured received:', { side, isAutoCropped });
      if (!dataUrl) return;
      const targetSide: 'front' | 'back' = side === 'back' ? 'back' : 'front';
      const formattedDataUrl = dataUrl.startsWith('data:')
        ? dataUrl
        : `data:image/jpeg;base64,${dataUrl}`;

      setCameraModalOpen(false);

      if (targetSide === 'front') {
        setSourceFrontImage(formattedDataUrl);
      } else {
        setSourceBackImage(formattedDataUrl);
      }

      if (isAutoCropped === true) {
        try {
          const preparedCR80 = await autoPrepareLandscapeCR80(formattedDataUrl);
          const sideFilter = targetSide === 'front' ? frontFilterRef.current : backFilterRef.current;
          const displayImg = await applyIdCardFilter(preparedCR80, sideFilter);

          if (targetSide === 'front') {
            setRawFrontCropped(preparedCR80);
            setFrontImage(displayImg);
            setSelectedCardId('front');
          } else {
            setRawBackCropped(preparedCR80);
            setBackImage(displayImg);
            setSelectedCardId('back');
          }

          setCropModalOpen(false);
          setImageToCrop(null);

          if (!userHasCustomizedRef.current) {
            const arranged = computeArrangedCardStates(
              activePresetRef.current,
              layoutArrangementRef.current,
              paperSizeRef.current,
              customSizeMmRef.current
            );
            setCards(arranged.cards);
            setWasScaledToFit(arranged.wasScaledToFit);
          }
        } catch (err) {
          console.error('[IDCardMerge] Auto-placement failed, falling back to manual crop:', err);
          setCropTargetSide(targetSide);
          setImageToCrop(formattedDataUrl);
          setCropModalOpen(true);
        }
        return;
      }

      setCropTargetSide(targetSide);
      setImageToCrop(formattedDataUrl);
      setCropModalOpen(true);
    };

    (window as any).onIdCardPhotoCaptured = handleIdCardPhoto;

    return () => {
      if ((window as any).onIdCardPhotoCaptured === handleIdCardPhoto) {
        delete (window as any).onIdCardPhotoCaptured;
      }
    };
  }, []);

  // Aadhaar size info modal state
  const [sizeInfoModalOpen, setSizeInfoModalOpen] = useState<boolean>(false);

  // Processing / PDF State
  const [state, setState] = useState<ProcessingState>({ status: 'idle', progress: 0 });

  // Native File Inputs
  const frontFileInputRef = useRef<HTMLInputElement>(null);
  const backFileInputRef = useRef<HTMLInputElement>(null);
  const bothPdfInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = `${t('brandName')} - ${t('aadhaarTitle')}`;
  }, [language, t]);

  // Persist layout, paper size, unit, and custom dimensions to localStorage
  useEffect(() => {
    saveCardLayoutToStorage(cards, options, activePreset, paperSize, unit, customSizeMm);
  }, [cards, options, activePreset, paperSize, unit, customSizeMm]);

  // Push to Undo Stack
  const pushToUndo = useCallback((prevCards: Record<'front' | 'back', EditableCardState>) => {
    setUndoStack((prev) => [...prev.slice(-25), JSON.parse(JSON.stringify(prevCards))]);
    setRedoStack([]);
  }, []);

  // Update a card
  const handleUpdateCard = (id: 'front' | 'back', updates: Partial<EditableCardState>) => {
    userHasCustomizedRef.current = true;
    setCards((prev) => {
      pushToUndo(prev);
      return {
        ...prev,
        [id]: {
          ...prev[id],
          ...updates,
        },
      };
    });
    if (updates.width !== undefined || updates.height !== undefined) {
      setActivePreset('custom');
      const nextW = updates.width ?? cards[id].width;
      const nextH = updates.height ?? cards[id].height;
      setCustomSizeMm({ widthMm: nextW, heightMm: nextH });
      setCustomWidthInput(unit === 'in' ? mmToIn(nextW).toFixed(2) : String(nextW));
      setCustomHeightInput(unit === 'in' ? mmToIn(nextH).toFixed(2) : String(nextH));
    }
  };

  // Undo Handler
  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, prev.length - 1));
    setRedoStack((prev) => [...prev, JSON.parse(JSON.stringify(cards))]);
    setCards(previous);
  };

  // Redo Handler
  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, prev.length - 1));
    setUndoStack((prev) => [...prev, JSON.parse(JSON.stringify(cards))]);
    setCards(next);
  };

  // Helper to apply arrangement consistently for active paper & custom size
  const applyArrangedLayout = (
    nextPreset: IdPresetId,
    nextArrangement: CardLayoutArrangement,
    nextPaper: PaperSizeType = paperSize,
    nextCustom: CustomCardSizeMm = customSizeMm
  ) => {
    const arranged = computeArrangedCardStates(nextPreset, nextArrangement, nextPaper, nextCustom);
    setCards(arranged.cards);
    setWasScaledToFit(arranged.wasScaledToFit);
    return arranged;
  };

  // Reset to default layout (Fit Width, Cut Border OFF, Labels OFF)
  const handleResetLayout = () => {
    pushToUndo(cards);
    userHasCustomizedRef.current = false;
    const arranged = applyArrangedLayout('fit_width', layoutArrangement, paperSize, customSizeMm);
    setActivePreset('fit_width');
    setSelectedCardId(null);
    setOptions(DEFAULT_VIEW_OPTIONS);
    saveCardLayoutToStorage(arranged.cards, DEFAULT_VIEW_OPTIONS, 'fit_width', paperSize, unit, customSizeMm);
  };

  // Switch between US Letter and A4
  const handleChangePaperSize = (nextPaper: PaperSizeType) => {
    if (nextPaper === paperSize) return;
    pushToUndo(cards);
    setPaperSize(nextPaper);
    applyArrangedLayout(activePreset, layoutArrangement, nextPaper, customSizeMm);
  };

  // Switch between inches and millimeters live
  const handleChangeUnit = (nextUnit: UnitType) => {
    if (nextUnit === unit) return;
    setUnit(nextUnit);
    setCustomWidthInput(
      nextUnit === 'in' ? mmToIn(customSizeMm.widthMm).toFixed(2) : String(customSizeMm.widthMm)
    );
    setCustomHeightInput(
      nextUnit === 'in' ? mmToIn(customSizeMm.heightMm).toFixed(2) : String(customSizeMm.heightMm)
    );
  };

  // Switch between Vertical Stacked and Side-by-Side centered arrangement
  const handleSetLayoutArrangement = (nextArrangement: CardLayoutArrangement) => {
    pushToUndo(cards);
    setLayoutArrangement(nextArrangement);
    applyArrangedLayout(activePreset, nextArrangement, paperSize, customSizeMm);
  };

  // Apply Presets (supports legacy aliases and all 8 global presets)
  const handleApplyPreset = (preset: IdPresetId | CardLayoutType | 'fitWidth') => {
    const nextPreset = normalizePresetId(preset);
    pushToUndo(cards);
    userHasCustomizedRef.current = false;
    setActivePreset(nextPreset);
    if (
      nextPreset === 'passport_bio' ||
      nextPreset === 'id2_large' ||
      nextPreset === 'pocket_lam' ||
      nextPreset === 'large_copy' ||
      nextPreset === 'custom'
    ) {
      setLastPickedGlobalPreset(nextPreset);
    }
    if (nextPreset === 'custom') {
      setIsGlobalSizesOpen(true);
    }
    applyArrangedLayout(nextPreset, layoutArrangement, paperSize, customSizeMm);
  };

  // Apply Custom Width × Height from inline global drawer inputs
  const handleApplyCustomDimensions = () => {
    const rawW = parseFloat(customWidthInput);
    const rawH = parseFloat(customHeightInput);
    if (isNaN(rawW) || isNaN(rawH)) return;
    const paper = PAPER_SIZES[paperSize] || PAPER_SIZES.a4;
    const maxW = paper.printableWidthMm;
    const maxH = paper.heightMm - 20;
    const wMm = Math.max(20, Math.min(maxW, unit === 'in' ? inToMm(rawW) : rawW));
    const hMm = Math.max(20, Math.min(maxH, unit === 'in' ? inToMm(rawH) : rawH));
    const nextCustom: CustomCardSizeMm = {
      widthMm: Math.round(wMm * 10) / 10,
      heightMm: Math.round(hMm * 10) / 10,
    };
    setCustomSizeMm(nextCustom);
    setCustomWidthInput(unit === 'in' ? mmToIn(nextCustom.widthMm).toFixed(2) : String(nextCustom.widthMm));
    setCustomHeightInput(unit === 'in' ? mmToIn(nextCustom.heightMm).toFixed(2) : String(nextCustom.heightMm));
    setLastPickedGlobalPreset('custom');
    setActivePreset('custom');
    pushToUndo(cards);
    applyArrangedLayout('custom', layoutArrangement, paperSize, nextCustom);
  };

  const handleCustomWidthInputChange = (valStr: string) => {
    setCustomWidthInput(valStr);
    if (!options.lockAspectRatio) return;
    const raw = parseFloat(valStr);
    if (isNaN(raw) || raw <= 0) return;
    const aspect = customSizeMm.widthMm / customSizeMm.heightMm || 85.6 / 54;
    const nextH = raw / aspect;
    setCustomHeightInput(unit === 'in' ? nextH.toFixed(2) : (Math.round(nextH * 10) / 10).toString());
  };

  const handleCustomHeightInputChange = (valStr: string) => {
    setCustomHeightInput(valStr);
    if (!options.lockAspectRatio) return;
    const raw = parseFloat(valStr);
    if (isNaN(raw) || raw <= 0) return;
    const aspect = customSizeMm.widthMm / customSizeMm.heightMm || 85.6 / 54;
    const nextW = raw * aspect;
    setCustomWidthInput(unit === 'in' ? nextW.toFixed(2) : (Math.round(nextW * 10) / 10).toString());
  };

  // PDF Extraction Helper
  const handlePdfUpload = async (file: File) => {
    try {
      const pdfjs = (window as any).pdfjsLib;
      if (!pdfjs) {
        alert(language === 'mr' ? 'PDF लायब्ररी लोड होत आहे... कृपया पुन्हा प्रयत्न करा.' : 'PDF reader is loading, please retry in a second.');
        return;
      }
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;

      const renderPage = async (pageNum: number): Promise<string> => {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context error');
        await page.render({ canvasContext: ctx, viewport }).promise;
        return canvas.toDataURL('image/jpeg', 0.95);
      };

      if (pdf.numPages >= 2) {
        const p1 = await renderPage(1);
        const p2 = await renderPage(2);
        setSourceFrontImage(p1);
        setSourceBackImage(p2);
        setRawFrontCropped(p1);
        setRawBackCropped(p2);
        setFrontImage(await applyIdCardFilter(p1, frontFilter));
        setBackImage(await applyIdCardFilter(p2, backFilter));
        setSelectedCardId('front');
        const arranged = applyArrangedLayout(activePreset, layoutArrangement, paperSize, customSizeMm);
        setCards(arranged.cards);
      } else if (pdf.numPages === 1) {
        const p1 = await renderPage(1);
        setSourceFrontImage(p1);
        setSelectedCardId('front');
        setCropTargetSide('front');
        setImageToCrop(p1);
        setCropModalOpen(true);
      }
    } catch (err: any) {
      console.error('PDF parsing error:', err);
      if (err?.name === 'PasswordException') {
        alert(language === 'mr' ? 'हा PDF पासवर्डने लॉक केलेला आहे. कृपया अनलॉक केलेला PDF वापरा.' : 'This PDF is password protected. Please unlock it first.');
      } else {
        alert(language === 'mr' ? 'PDF वाचण्यात त्रुटी आली. कृपया फोटो किंवा इमेज अपलोड करा.' : 'Error opening PDF. Please upload photos instead.');
      }
    }
  };

  // File Upload Handlers (supports Images & PDFs) -> always opens 4-Corner Perspective Cropper
  const handleImageFile = async (file: File | undefined, side: 'front' | 'back') => {
    if (!file) return;

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
        const pdfjs = (window as any).pdfjsLib;
        if (pdfjs) {
          const arrayBuffer = await file.arrayBuffer();
          const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
          const page = await pdf.getPage(1);
          const viewport = page.getViewport({ scale: 2.0 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport }).promise;
            const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
            if (side === 'front') setSourceFrontImage(dataUrl);
            else setSourceBackImage(dataUrl);
            setCropTargetSide(side);
            setImageToCrop(dataUrl);
            setCropModalOpen(true);
            return;
          }
        }
      } catch (err) {
        console.warn('Single PDF page load error:', err);
      }
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const raw = event.target?.result as string;
      if (side === 'front') setSourceFrontImage(raw);
      else setSourceBackImage(raw);
      setCropTargetSide(side);
      setImageToCrop(raw);
      setCropModalOpen(true);
    };
    reader.readAsDataURL(file);
  };

  // Quick 1-tap Rotate 90 degrees
  const handleQuickRotate = (targetSide?: 'front' | 'back') => {
    const side = targetSide || selectedCardId || 'front';
    handleUpdateCard(side, {
      rotation: (cards[side].rotation + 90) % 360,
    });
  };

  // Quick View Toggles (Pulled out of More Options)
  const handleToggleCutGuides = () => {
    setOptions((prev) => ({ ...prev, showCutGuides: !prev.showCutGuides }));
  };

  const handleToggleLabels = () => {
    setOptions((prev) => ({ ...prev, showLabels: !prev.showLabels }));
  };

  const openCameraForSide = (side: 'front' | 'back') => {
    setCameraTargetSide(side);

    // 1. First check if dedicated Android native ID camera bridge exists:
    // Support window.Android?.openIdCardCamera, window.AndroidBridge?.openIdCardCamera, window.AndroidScanner?.openIdCardCamera
    const win = window as any;
    const hasNativeIdBridge =
      (win.Android && typeof win.Android.openIdCardCamera === 'function') ||
      (win.AndroidBridge && typeof win.AndroidBridge.openIdCardCamera === 'function') ||
      (win.AndroidScanner && typeof win.AndroidScanner.openIdCardCamera === 'function');

    if (hasNativeIdBridge) {
      try {
        console.log(`[IDCardMerge] Invoking dedicated native ID card camera bridge for ${side}`);
        if (win.Android && typeof win.Android.openIdCardCamera === 'function') {
          win.Android.openIdCardCamera(side);
        } else if (win.AndroidBridge && typeof win.AndroidBridge.openIdCardCamera === 'function') {
          win.AndroidBridge.openIdCardCamera(side);
        } else if (win.AndroidScanner && typeof win.AndroidScanner.openIdCardCamera === 'function') {
          win.AndroidScanner.openIdCardCamera(side);
        }
        // CRITICAL: DO NOT open CameraModal and DO NOT start navigator.mediaDevices.getUserMedia
        // to prevent camera lock conflicts with the native camera activity.
        return;
      } catch (err) {
        console.warn('Native ID camera bridge call failed, falling back to in-app camera:', err);
      }
    }

    // 2. Normal browser (no native bridge): open in-app CameraModal with green ID-1 frame
    setCameraModalOpen(true);
  };

  const handleCameraCapture = (dataUrl: string) => {
    if (cameraTargetSide === 'front') setSourceFrontImage(dataUrl);
    else setSourceBackImage(dataUrl);
    setCropTargetSide(cameraTargetSide);
    setImageToCrop(dataUrl);
    setCropModalOpen(true);
  };

  const handleCropDone = async (croppedDataUrl: string) => {
    const activeFilter = cropTargetSide === 'front' ? frontFilter : backFilter;
    const filteredDataUrl = await applyIdCardFilter(croppedDataUrl, activeFilter);

    let nextFront = frontImage;
    let nextBack = backImage;

    if (cropTargetSide === 'front') {
      nextFront = filteredDataUrl;
      setRawFrontCropped(croppedDataUrl);
      setFrontImage(filteredDataUrl);
      setSelectedCardId('front');
    } else {
      nextBack = filteredDataUrl;
      setRawBackCropped(croppedDataUrl);
      setBackImage(filteredDataUrl);
      setSelectedCardId('back');
    }
    setCropModalOpen(false);
    setImageToCrop(null);

    // Auto-place cleanly using selected global preset, arrangement & paper size
    if (nextFront && nextBack && !userHasCustomizedRef.current) {
      applyArrangedLayout(activePreset, layoutArrangement, paperSize, customSizeMm);
    }
  };

  // Non-destructive One-Tap Print Filter switcher (always recomputes from rawFrontCropped / rawBackCropped)
  const handleApplyFilter = async (side: 'front' | 'back', nextFilter: IDCardFilterType) => {
    const raw = side === 'front' ? rawFrontCropped || frontImage : rawBackCropped || backImage;
    if (side === 'front') {
      setFrontFilter(nextFilter);
    } else {
      setBackFilter(nextFilter);
    }
    if (!raw) return;

    setIsApplyingFilter(side);
    try {
      const filtered = await applyIdCardFilter(raw, nextFilter);
      if (side === 'front') setFrontImage(filtered);
      else setBackImage(filtered);
    } finally {
      setIsApplyingFilter(null);
    }
  };

  const handleOpenRecrop = (side: 'front' | 'back') => {
    const rawSrc =
      side === 'front'
        ? sourceFrontImage || rawFrontCropped || frontImage
        : sourceBackImage || rawBackCropped || backImage;
    if (!rawSrc) return;
    setCropTargetSide(side);
    setImageToCrop(rawSrc);
    setCropModalOpen(true);
  };

  const handleRemoveImage = (side: 'front' | 'back') => {
    if (side === 'front') {
      setFrontImage(null);
      setRawFrontCropped(null);
      setSourceFrontImage(null);
      setFrontFilter('original');
    } else {
      setBackImage(null);
      setRawBackCropped(null);
      setSourceBackImage(null);
      setBackFilter('original');
    }
    if (selectedCardId === side) setSelectedCardId(null);
  };

  // High-DPI jsPDF Generator with compression options
  const mergeToPDF = async (qualityLevel: 'high' | 'standard' | 'compressed' | 'ultra_compressed' = compressLevel) => {
    if (!frontImage || !backImage) return;

    const paperTag = paperSize === 'letter' ? 'US Letter' : 'A4';
    setState({
      status: 'processing',
      progress: 30,
      message: language === 'mr' ? `${paperTag} PDF तयार होत आहे...` : language === 'hi' ? `${paperTag} PDF बन रही है...` : `Generating ${paperTag} PDF...`,
    });

    try {
      const jspdfLib = (window as any).jspdf;
      const jsPDF = jspdfLib?.jsPDF || jspdfLib;
      const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: paperSize, compress: true });

      let maxPixel = 2400;
      let jpegQ = 0.92;
      if (qualityLevel === 'ultra_compressed') {
        maxPixel = 650;
        jpegQ = 0.48;
      } else if (qualityLevel === 'compressed') {
        maxPixel = 950;
        jpegQ = 0.65;
      } else if (qualityLevel === 'standard') {
        maxPixel = 1400;
        jpegQ = 0.80;
      }

      // Sort cards by zIndex
      const sortedCardIds: Array<'front' | 'back'> = ['front', 'back'].sort(
        (a, b) => cards[a as 'front' | 'back'].zIndex - cards[b as 'front' | 'back'].zIndex
      ) as Array<'front' | 'back'>;

      for (let i = 0; i < sortedCardIds.length; i++) {
        const side = sortedCardIds[i];
        const card = cards[side];
        const imgData = side === 'front' ? frontImage : backImage;
        if (!imgData) continue;

        const renderResult = await renderCardForPdf(card, imgData, maxPixel, jpegQ);

        doc.addImage(
          renderResult.dataUrl,
          renderResult.format,
          renderResult.x,
          renderResult.y,
          renderResult.width,
          renderResult.height,
          undefined,
          'FAST'
        );

        // Thin 0.5px Light Gray Cut Border + Corner Cut Marks
        if (options.showCutGuides) {
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.18);

          if (renderResult.corners && renderResult.corners.length === 4) {
            const [p1, p2, p3, p4] = renderResult.corners;
            doc.line(p1.x, p1.y, p2.x, p2.y);
            doc.line(p2.x, p2.y, p3.x, p3.y);
            doc.line(p3.x, p3.y, p4.x, p4.y);
            doc.line(p4.x, p4.y, p1.x, p1.y);

            // L-shaped corner cut tick marks (3mm arm length) along rotated edges
            const drawCornerTicks = (origin: { x: number; y: number }, adjA: { x: number; y: number }, adjB: { x: number; y: number }) => {
              const arm = 3.0;
              const lenA = Math.hypot(adjA.x - origin.x, adjA.y - origin.y) || 1;
              const lenB = Math.hypot(adjB.x - origin.x, adjB.y - origin.y) || 1;
              doc.line(origin.x, origin.y, origin.x + ((adjA.x - origin.x) / lenA) * arm, origin.y + ((adjA.y - origin.y) / lenA) * arm);
              doc.line(origin.x, origin.y, origin.x + ((adjB.x - origin.x) / lenB) * arm, origin.y + ((adjB.y - origin.y) / lenB) * arm);
            };
            doc.setDrawColor(100, 116, 139);
            doc.setLineWidth(0.28);
            drawCornerTicks(p1, p2, p4);
            drawCornerTicks(p2, p1, p3);
            drawCornerTicks(p3, p2, p4);
            drawCornerTicks(p4, p3, p1);
          } else {
            doc.rect(card.x, card.y, card.width, card.height);
          }
        }

        // Bilingual FRONT / BACK Labels (Avoids jsPDF Devanagari garbling by rendering via canvas image)
        if (options.showLabels) {
          const normRot = ((card.rotation % 360) + 360) % 360;
          if (normRot === 0) {
            const labelImg = createBilingualLabelImage(
              card.title,
              language === 'mr' ? card.marathiTitle : language === 'hi' ? card.hindiTitle : '',
              card.width,
              4.5
            );
            if (labelImg) {
              const labelY = Math.max(2, card.y - 5.0);
              doc.addImage(labelImg, 'PNG', card.x, labelY, card.width, 4.5);
            }
          }
        }
      }

      // Output PDF as blob URL (compatible with Android WebViews via Base64 bridge + browser fallback)
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);

      const sizeSuffix =
        qualityLevel === 'ultra_compressed'
          ? '_Under100KB'
          : qualityLevel === 'compressed'
          ? '_Under200KB'
          : qualityLevel === 'standard'
          ? '_Standard'
          : '_300DPI';
      const paperSlug = paperSize === 'letter' ? 'Letter' : 'A4';
      const presetSlug = GLOBAL_ID_PRESETS[normalizePresetId(activePreset)]?.slug || 'Custom';
      const fileName = `ID_Card_${paperSlug}_${presetSlug}${sizeSuffix}.pdf`;

      latestResultBlobRef.current = { blob, mimeType: 'application/pdf', fileName };

      setState({
        status: 'success',
        progress: 100,
        resultUrl: url,
        resultFileName: fileName,
      });

      await saveFileViaWebViewOrBrowser(url, fileName, {
        blob,
        mimeType: 'application/pdf',
      });
    } catch (err) {
      console.error('PDF Generation Error:', err);
      setState({
        status: 'error',
        progress: 0,
        message: 'Failed to create PDF. Please retry.',
      });
      throw err;
    }
  };

  // High-Quality A4 JPG Image Generator (300 DPI for High preset)
  const downloadAsJPG = async (qualityLevel: 'high' | 'standard' | 'compressed' | 'ultra_compressed' = compressLevel) => {
    if (!frontImage || !backImage) return;

    const paperTag = paperSize === 'letter' ? 'US Letter' : 'A4';
    setState({
      status: 'processing',
      progress: 40,
      message: language === 'mr' ? `${paperTag} JPG तयार होत आहे...` : language === 'hi' ? `${paperTag} JPG बन रही है...` : `Generating ${paperTag} JPG...`,
    });

    try {
      const dataUrl = await renderA4PageToJpg(
        cards,
        frontImage,
        backImage,
        options,
        qualityLevel,
        language,
        paperSize
      );

      const sizeSuffix =
        qualityLevel === 'ultra_compressed'
          ? '_Under100KB'
          : qualityLevel === 'compressed'
          ? '_Under200KB'
          : qualityLevel === 'standard'
          ? '_Standard'
          : '_300DPI';
      const paperSlug = paperSize === 'letter' ? 'Letter' : 'A4';
      const presetSlug = GLOBAL_ID_PRESETS[normalizePresetId(activePreset)]?.slug || 'Custom';
      const fileName = `ID_Card_${paperSlug}_${presetSlug}${sizeSuffix}.jpg`;

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      latestResultBlobRef.current = { blob, mimeType: 'image/jpeg', fileName };

      setState({
        status: 'success',
        progress: 100,
        resultUrl: dataUrl,
        resultFileName: fileName,
      });

      await saveFileViaWebViewOrBrowser(dataUrl, fileName, {
        blob,
        mimeType: 'image/jpeg',
      });
    } catch (err) {
      console.error('JPG Generation Error:', err);
      setState({
        status: 'error',
        progress: 0,
        message: 'Failed to create JPG. Please retry.',
      });
      throw err;
    }
  };

  // Executes the actual document compilation (PDF or JPG) and triggers the 1-second success animation
  const executeActualDownload = async (
    fmt: 'pdf' | 'jpg',
    q: 'high' | 'standard' | 'compressed' | 'ultra_compressed'
  ) => {
    setAdState('downloading');
    try {
      if (fmt === 'pdf') {
        await mergeToPDF(q);
      } else {
        await downloadAsJPG(q);
      }
      // Brief 1-second success animation before presenting the Download Complete card
      setIsSuccessAnimating(true);
      setTimeout(() => {
        setIsSuccessAnimating(false);
        setHasDownloaded(true);
      }, 1000);
    } catch (err) {
      console.error('Download execution error:', err);
    } finally {
      setAdState('idle');
    }
  };

  // Universal Share dispatcher with duplicate protection & preservation of generated file
  const handleShare = async () => {
    if (isSharing || adState === 'downloading' || state.status === 'processing') return;
    if (!frontImage || !backImage) return;

    setIsSharing(true);
    try {
      const fallbackName = `ID_Card_${paperSize === 'letter' ? 'Letter' : 'A4'}.${downloadFormat}`;
      let url = state.resultUrl;
      let fileName = state.resultFileName || fallbackName;
      let blob = latestResultBlobRef.current?.blob;

      if (!url || !blob) {
        if (downloadFormat === 'pdf') {
          await mergeToPDF(compressLevel);
        } else {
          await downloadAsJPG(compressLevel);
        }
        url = state.resultUrl;
        fileName = state.resultFileName || fallbackName;
        blob = latestResultBlobRef.current?.blob;
      }

      const sourceToShare = blob || url;
      if (sourceToShare) {
        await shareFileViaAndroidBridge(sourceToShare, fileName);
      }
    } catch (err) {
      console.error('Share action error:', err);
    } finally {
      setIsSharing(false);
    }
  };

  // Universal download dispatcher with native ad staging & duplicate action protection
  const handleDownload = async (
    formatOverride?: 'pdf' | 'jpg',
    qualityOverride?: 'high' | 'standard' | 'compressed' | 'ultra_compressed'
  ) => {
    if (!frontImage || !backImage) return;
    if (adState === 'downloading' || state.status === 'processing' || isSharing) {
      console.log('[Download] Operation in progress, suppressing duplicate request');
      return;
    }

    const fmt = formatOverride || downloadFormat;
    const q = qualityOverride || compressLevel;

    // Directly compile and download. Native Android WebView automatically gates
    // downloadFile() behind native InterstitialAd staging with 60s cooldown.
    await executeActualDownload(fmt, q);
  };

  // Open dedicated compress modal for the document/image
  const handleOpenCompressModal = async () => {
    if (!frontImage || !backImage) return;
    if (state.status === 'success' && state.resultUrl) {
      setQuickCompressModalOpen(true);
    } else {
      // If not yet generated, generate it first then open compress modal
      if (downloadFormat === 'pdf') {
        await mergeToPDF(compressLevel);
      } else {
        await downloadAsJPG(compressLevel);
      }
      setQuickCompressModalOpen(true);
    }
  };

  const hasBothImages = !!(frontImage && backImage);

  // Missing photo hint text
  const missingPhotoHint = !frontImage && !backImage
    ? (language === 'mr'
        ? 'समोरची व मागील दोन्ही बाजूंचे फोटो जोडा'
        : language === 'hi'
        ? 'आगे और पीछे दोनों फोटो जोड़ें'
        : 'Add both front and back photos to download')
    : !frontImage
    ? (language === 'mr'
        ? 'समोरची बाजू (Front side) फोटो जोडा'
        : language === 'hi'
        ? 'सामने का फोटो (Front photo) जोड़ें'
        : 'Add the front photo')
    : !backImage
    ? (language === 'mr'
        ? 'मागील बाजू (Back side) फोटो जोडा'
        : language === 'hi'
        ? 'पीछे का फोटो (Back photo) जोड़ें'
        : 'Add the back photo')
    : null;

  // Helper to render Download & Export card (both directly below Choose Print Size and at the bottom)
  const renderDownloadActionCard = (isElevated: boolean = false) => (
    <div
      className={`w-full ${isElevated ? 'mb-5' : 'my-5'} bg-white dark:bg-slate-900 border ${
        isElevated
          ? 'border-blue-200 dark:border-blue-900/70'
          : 'border-slate-200/80 dark:border-slate-800'
      } rounded-2xl p-4 flex flex-col gap-3.5 transition-colors`}
    >
      {/* Top Header on Elevated Card */}
      {isElevated && (
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-semibold flex items-center justify-center">
              <i className="fas fa-download text-[10px]"></i>
            </span>
            <span className="text-[15px] font-semibold text-slate-900 dark:text-white">
              {language === 'mr' ? 'डाऊनलोड पर्याय' : language === 'hi' ? 'डाउनलोड विकल्प' : 'Download & Export'}
            </span>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
            <i className="fas fa-circle-check text-emerald-600 dark:text-emerald-400"></i>
            <span>{language === 'mr' ? '३०० DPI प्रिंट रेडी' : language === 'hi' ? '३०० DPI प्रिंट रेडी' : '300 DPI Ready'}</span>
          </span>
        </div>
      )}

      {/* Download Options: Format (PDF vs JPG) & Compress Quality Level */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Format Toggle (PDF vs JPG) */}
        <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setDownloadFormat('pdf')}
            className={`min-h-[38px] py-1.5 px-3.5 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              downloadFormat === 'pdf'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <i className="fas fa-file-pdf text-xs"></i>
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setDownloadFormat('jpg')}
            className={`min-h-[38px] py-1.5 px-3.5 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              downloadFormat === 'jpg'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <i className="fas fa-file-image text-xs"></i>
            <span>JPG</span>
          </button>
        </div>

        {/* Quality & Compress Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setCompressLevel('ultra_compressed')}
              className={`min-h-[34px] py-1 px-2.5 rounded-lg font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                compressLevel === 'ultra_compressed'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Under 100 KB - For MahaDBT, SSC & Online Portals"
            >
              <span>&lt;100 KB</span>
            </button>

            <button
              type="button"
              onClick={() => setCompressLevel('compressed')}
              className={`min-h-[34px] py-1 px-2.5 rounded-lg font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                compressLevel === 'compressed'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Under 200 KB - For Online Forms / Job Applications"
            >
              <span>&lt;200 KB</span>
            </button>

            <button
              type="button"
              onClick={() => setCompressLevel('standard')}
              className={`min-h-[34px] py-1 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                compressLevel === 'standard'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Standard ~400 KB"
            >
              <span>Medium</span>
            </button>

            <button
              type="button"
              onClick={() => setCompressLevel('high')}
              className={`min-h-[34px] py-1 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                compressLevel === 'high'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="300 DPI High Resolution - Best for Xerox / Print"
            >
              <span>300 DPI</span>
            </button>
          </div>
        </div>
      </div>

      {/* Action Download Buttons */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleDownload();
          }}
          disabled={!hasBothImages || adState !== 'idle' || state.status === 'processing'}
          className={`w-full sm:flex-1 sm:min-w-[180px] min-h-[48px] py-3 px-4 rounded-xl font-semibold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
            hasBothImages && adState === 'idle' && state.status !== 'processing'
              ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20 cursor-pointer'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 cursor-not-allowed'
          }`}
        >
          {adState === 'downloading' || state.status === 'processing' ? (
            <>
              <i className="fas fa-spinner fa-spin"></i>
              <span>
                {adState === 'downloading'
                  ? 'Saving...'
                  : state.message || 'Saving...'}
              </span>
            </>
          ) : (
            <>
              <i className={`fas ${downloadFormat === 'pdf' ? 'fa-file-pdf' : 'fa-file-image'} text-sm`}></i>
              <span>
                {downloadFormat === 'pdf'
                  ? language === 'mr'
                    ? `${paperSize === 'letter' ? 'Letter' : 'A4'} PDF डाऊनलोड करा`
                    : language === 'hi'
                    ? `${paperSize === 'letter' ? 'Letter' : 'A4'} PDF डाउनलोड करें`
                    : `Download ${paperSize === 'letter' ? 'US Letter' : 'A4'} PDF`
                  : language === 'mr'
                  ? `${paperSize === 'letter' ? 'Letter' : 'A4'} JPG डाऊनलोड करा`
                  : language === 'hi'
                  ? `${paperSize === 'letter' ? 'Letter' : 'A4'} JPG डाउनलोड करें`
                  : `Download ${paperSize === 'letter' ? 'US Letter' : 'A4'} JPG`}
              </span>
              <span className="text-xs font-mono opacity-85 bg-black/10 dark:bg-white/10 px-1.5 py-0.5 rounded">
                {compressLevel === 'ultra_compressed'
                  ? '<100 KB'
                  : compressLevel === 'compressed'
                  ? '<200 KB'
                  : compressLevel === 'standard'
                  ? '~400 KB'
                  : '300 DPI'}
              </span>
            </>
          )}
        </button>

        {/* Secondary Action Controls */}
        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-between sm:justify-start">
          {/* Dedicated Compress Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleOpenCompressModal();
            }}
            disabled={!hasBothImages || adState !== 'idle' || state.status === 'processing'}
            className="flex-1 sm:flex-initial min-h-[48px] py-3 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title={
              language === 'mr'
                ? 'फाईल कंप्रेस करा (<100KB, <50KB)'
                : language === 'hi'
                ? 'फाइल कंप्रेस करें (<100KB, <50KB)'
                : 'Compress File (<100KB, <50KB)'
            }
          >
            <i className="fas fa-file-zipper text-sm text-blue-600 dark:text-blue-400"></i>
            <span>
              {language === 'mr' ? 'कंप्रेस' : language === 'hi' ? 'कंप्रेस' : 'Compress'}
            </span>
          </button>

          {/* Quick 1-tap Alternate format button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDownload(downloadFormat === 'pdf' ? 'jpg' : 'pdf');
            }}
            disabled={!hasBothImages || adState !== 'idle' || state.status === 'processing'}
            className="flex-1 sm:flex-initial min-h-[48px] py-3 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title={
              downloadFormat === 'pdf'
                ? 'Download as JPG image instead'
                : 'Download as PDF document instead'
            }
          >
            <i className={`fas ${downloadFormat === 'pdf' ? 'fa-file-image text-blue-600 dark:text-blue-400' : 'fa-file-pdf text-blue-600 dark:text-blue-400'}`}></i>
            <span className="font-mono">
              {downloadFormat === 'pdf' ? 'JPG' : 'PDF'}
            </span>
          </button>

          {/* Share Button */}
          {state.status === 'success' && state.resultUrl && (
            <button
              type="button"
              disabled={adState === 'downloading' || isSharing}
              onClick={(e) => {
                e.stopPropagation();
                handleShare();
              }}
              className="flex-1 sm:flex-initial min-h-[48px] py-3 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              title="Share file via Android Bridge"
            >
              <i className="fas fa-share-nodes text-sm"></i>
              <span>
                {language === 'mr' ? 'शेअर' : language === 'hi' ? 'शेयर' : 'Share'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full max-w-2xl lg:max-w-3xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 pb-12 min-w-0 transition-colors duration-200">
      {/* Hidden Native File Inputs */}
      <input
        type="file"
        ref={frontFileInputRef}
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          handleImageFile(e.target.files?.[0], 'front');
          e.target.value = '';
        }}
      />
      <input
        type="file"
        ref={backFileInputRef}
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          handleImageFile(e.target.files?.[0], 'back');
          e.target.value = '';
        }}
      />
      <input
        type="file"
        ref={bothPdfInputRef}
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handlePdfUpload(file);
          e.target.value = '';
        }}
      />

      {/* Interactive Camera Modal with Green ID Guide Box */}
      <CameraModal
        isOpen={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={handleCameraCapture}
        sideTitle={cameraTargetSide === 'front' ? t('frontSide') : t('backSide')}
      />

      {/* Manual 4-Corner Perspective Crop Modal */}
      <CardCropModal
        isOpen={cropModalOpen}
        imageSrc={imageToCrop}
        onClose={() => {
          setCameraModalOpen(false);
          setCropModalOpen(false);
          setImageToCrop(null);
        }}
        onCropDone={handleCropDone}
        sideTitle={cropTargetSide === 'front' ? t('frontSide') : t('backSide')}
        onEnsureCameraStopped={() => setCameraModalOpen(false)}
      />

      {/* Size Verification & Print Guide Modal */}
      {sizeInfoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 max-w-md w-full shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center text-sm font-bold">
                  <i className="fas fa-ruler-combined"></i>
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {language === 'mr' ? '१००% अचूक आधार व जागतिक ID साईज' : language === 'hi' ? '१००% सटीक आधार व वैश्विक ID साइज' : 'Global ID & Paper Size Guide'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSizeInfoModalOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center text-xs cursor-pointer"
              >
                <i className="fas fa-xmark"></i>
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 max-h-[65vh] overflow-y-auto pr-1">
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50">
                <div className="font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 mb-1">
                  <i className="fas fa-circle-check text-emerald-600"></i>
                  <span>ISO ID-1 / CR80 · <span className="font-mono tabular-nums">3.37 × 2.13 in</span> / <span className="font-mono tabular-nums">85.6 × 54 mm</span></span>
                </div>
                <p className="text-[11px] leading-relaxed text-emerald-900/80 dark:text-emerald-200/80">
                  {language === 'mr'
                    ? 'UIDAI आधार कार्ड, PAN, व आंतरराष्ट्रीय ड्रायव्हिंग लायसन्स / स्मार्ट कार्डचे अधिकृत १:१ माप.'
                    : language === 'hi'
                    ? 'UIDAI आधार कार्ड, PAN व अंतर्राष्ट्रीय ड्राइविंग लाइसेंस / स्मार्ट कार्ड का आधिकारिक १:१ माप।'
                    : "Official 1:1 size for US Driver's Licenses, State IDs, Passport Cards, Green Cards, REAL ID, EU/UK IDs, Aadhaar, and PAN."}
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50">
                <div className="font-black text-blue-800 dark:text-blue-300 flex items-center gap-1.5 mb-1">
                  <i className="fas fa-passport text-blue-600"></i>
                  <span>Passport Bio (ID-3) · <span className="font-mono tabular-nums">4.92 × 3.46 in</span> / <span className="font-mono tabular-nums">125 × 88 mm</span></span>
                </div>
                <p className="text-[11px] leading-relaxed text-blue-900/80 dark:text-blue-200/80">
                  {language === 'mr'
                    ? 'पासपोर्ट बायो पेज तसेच ID-2 (105×74mm) व पॉकेट लॅमिनेशन कार्ड (100×70mm) देखील उपलब्ध आहेत.'
                    : language === 'hi'
                    ? 'पासपोर्ट बायो पेज तथा ID-2 (105×74mm) व पॉकेट कार्ड (100×70mm) भी उपलब्ध हैं।'
                    : 'Includes Passport Bio Page (ID-3), Large ID / Form Copy (ID-2: 105 × 74 mm), Pocket Card (100 × 70 mm), and Custom W × H.'}
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 flex items-start gap-2">
                <i className="fas fa-print text-amber-600 mt-0.5"></i>
                <div className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-200 font-medium">
                  {language === 'mr'
                    ? 'प्रिंटर टीप: प्रिंट काढताना "Fit to Page" ऐवजी "Actual Size" किंवा "100%" निवडा. भारतासाठी A4 आणि US साठी Letter निवडा.'
                    : language === 'hi'
                    ? 'प्रिंटर टिप: प्रिंट करते समय "Fit to Page" के बजाय "Actual Size / 100%" चुनें। भारत के लिए A4 और US के लिए Letter चुनें।'
                    : 'Printer Tip: Pick US Letter (8.5 × 11 in) for North America or A4 (210 × 297 mm) worldwide, and set printer scale to "Actual Size / 100%".'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSizeInfoModalOpen(false)}
              className="mt-4 w-full min-h-[44px] py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs transition-all shadow-md active:scale-98 cursor-pointer"
            >
              {language === 'mr' ? 'समजले (Close)' : language === 'hi' ? 'समझ गया (Close)' : 'Got it'}
            </button>
          </div>
        </div>
      )}

      {/* Header - Simple, Clear & Trustworthy */}
      <div className="text-center mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight mb-1.5">
          {t('aadhaarTitle')}
        </h1>
        <p className="text-slate-600 dark:text-slate-400 text-[15px] mb-3">
          {language === 'mr'
            ? '२ फोटो जोडा आणि एका क्लिकमध्ये १००% अचूक मापाचे A4 झेरॉक्स पेज मिळवा'
            : language === 'hi'
            ? '२ फोटो जोड़ें और एक क्लिक में १००% सटीक साइज का A4 ज़ेरॉक्स पेज प्राप्त करें'
            : 'Merge front & back photos into a print-ready US Letter or A4 sheet in 1 tap'}
        </p>

        {/* Exact Size & Print Guide Button */}
        <button
          type="button"
          onClick={() => setSizeInfoModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium hover:border-blue-300 dark:hover:border-blue-700 transition-colors max-w-full cursor-pointer min-h-[38px]"
          title="Click to see measurement details"
        >
          <i className="fas fa-circle-check text-emerald-600 dark:text-emerald-400 shrink-0"></i>
          <span className="truncate">
            {language === 'mr'
              ? '१००% अचूक आधार साईज (85.6 × 54 mm) · माहिती पहा'
              : language === 'hi'
              ? '१००% सटीक आधार साइज (85.6 × 54 mm) · जानकारी देखें'
              : unit === 'in'
              ? 'Exact ID Size (3.37 × 2.13 in) · US Letter & A4 · Verify'
              : 'Exact ID Size (85.6 × 54 mm) · US Letter & A4 · Verify'}
          </span>
        </button>
      </div>

      {/* STEP 1: ADD PHOTOS OR PDF */}
      <div className="mb-5">
        <div className="flex items-center justify-between mb-2 px-1">
          <div className="flex items-center gap-1.5">
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-black flex items-center justify-center">
              1
            </span>
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
              {language === 'mr' ? 'फोटो जोडा (Front & Back)' : language === 'hi' ? 'फोटो जोड़ें (Front & Back)' : 'Add Photos'}
            </span>
          </div>

          {/* Quick PDF Import shortcut */}
          <button
            type="button"
            onClick={() => bothPdfInputRef.current?.click()}
            className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
            title="Upload e-Aadhaar PDF file"
          >
            <i className="fas fa-file-pdf text-rose-500"></i>
            <span>{language === 'mr' ? 'किंवा PDF अपलोड करा' : language === 'hi' ? 'या PDF अपलोड करें' : 'Import Document / PDF'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
          {/* Card 1: Front Side */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 sm:p-3 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] sm:text-xs font-black text-slate-900 dark:text-white flex items-center gap-1 truncate">
                <i className="fas fa-address-card text-blue-500"></i>
                <span>{t('frontSide')}</span>
              </span>
              {frontImage && (
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                  <i className="fas fa-check-circle"></i>
                </span>
              )}
            </div>

            {frontImage ? (
              /* Uploaded State: Thumbnail, Re-crop / Edit, Print Filter Controls */
              <div className="flex flex-col items-center gap-2">
                <div
                  className="w-full aspect-[85.6/54] bg-slate-50 dark:bg-slate-800 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer shadow-xs group relative"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenRecrop('front');
                  }}
                  title="Tap to Re-crop / Edit corners"
                >
                  <img src={frontImage} alt="Front" className="w-full h-full object-contain" />
                  {isApplyingFilter === 'front' && (
                    <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center text-white text-xs">
                      <i className="fas fa-spinner fa-spin"></i>
                    </div>
                  )}
                </div>

                {/* One-Tap Print Enhancement Filter Segmented Bar */}
                <div className="w-full grid grid-cols-3 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyFilter('front', 'original');
                    }}
                    className={`min-h-[28px] px-1 rounded-md text-[10px] font-bold transition-all ${
                      frontFilter === 'original'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {language === 'mr' ? 'मूळ' : language === 'hi' ? 'मूल' : 'Original'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyFilter('front', 'magic_color');
                    }}
                    className={`min-h-[28px] px-1 rounded-md text-[10px] font-bold transition-all ${
                      frontFilter === 'magic_color'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {language === 'mr' ? 'मॅजिक' : language === 'hi' ? 'मैजिक' : 'Magic'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyFilter('front', 'xerox_bw');
                    }}
                    className={`min-h-[28px] px-1 rounded-md text-[10px] font-bold transition-all ${
                      frontFilter === 'xerox_bw'
                        ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {language === 'mr' ? 'झेरॉक्स B&W' : language === 'hi' ? 'ज़ेरॉक्स B&W' : 'Xerox B&W'}
                  </button>
                </div>

                {/* Actions Row: Re-crop / Edit, 90°, Change, Remove */}
                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 w-full pt-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenRecrop('front');
                    }}
                    className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 shrink-0 py-1 px-1"
                    title="Re-crop or adjust 4 corners"
                  >
                    <i className="fas fa-crop-simple text-[10px]"></i>
                    <span>{language === 'mr' ? 'री-क्रॉप' : language === 'hi' ? 'री-क्रॉप' : 'Re-crop / Edit'}</span>
                  </button>
                  <span className="text-slate-300 dark:text-slate-700 select-none">•</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleQuickRotate('front');
                    }}
                    className="text-slate-600 dark:text-slate-300 hover:text-blue-600 font-bold flex items-center gap-0.5 shrink-0 py-1"
                    title="Rotate 90°"
                  >
                    <i className="fas fa-rotate-right text-[10px]"></i>
                    <span>90°</span>
                  </button>
                  <span className="text-slate-300 dark:text-slate-700 select-none">•</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      frontFileInputRef.current?.click();
                    }}
                    className="font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0 py-1"
                  >
                    {language === 'mr' ? 'बदला' : language === 'hi' ? 'बदलें' : 'Change'}
                  </button>
                  <span className="text-slate-300 dark:text-slate-700 select-none">•</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveImage('front');
                    }}
                    className="text-rose-500 hover:text-rose-600 shrink-0 py-1 px-1"
                    title="Remove"
                  >
                    <i className="fas fa-trash-can text-[10px]"></i>
                  </button>
                </div>
              </div>
            ) : (
              /* Empty State: Large Touch Buttons (Camera & Gallery) */
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openCameraForSide('front');
                  }}
                  className="w-full min-h-[46px] py-3 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <i className="fas fa-camera text-sm"></i>
                  <span>{t('cameraBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    frontFileInputRef.current?.click();
                  }}
                  className="w-full min-h-[46px] py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <i className="fas fa-folder-open text-xs text-slate-500"></i>
                  <span>{t('uploadBtn')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Card 2: Back Side */}
          <div className={`bg-white dark:bg-slate-900 border rounded-2xl p-2.5 sm:p-3 shadow-xs flex flex-col justify-between transition-all ${
            frontImage && !backImage
              ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-400'
              : 'border-slate-200 dark:border-slate-800'
          }`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] sm:text-xs font-black text-slate-900 dark:text-white flex items-center gap-1 truncate">
                <i className="fas fa-qrcode text-indigo-500"></i>
                <span>{t('backSide')}</span>
              </span>
              {backImage && (
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                  <i className="fas fa-check-circle"></i>
                </span>
              )}
            </div>

            {backImage ? (
              /* Uploaded State: Thumbnail, Re-crop / Edit, Print Filter Controls */
              <div className="flex flex-col items-center gap-2">
                <div
                  className="w-full aspect-[85.6/54] bg-slate-50 dark:bg-slate-800 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer shadow-xs group relative"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenRecrop('back');
                  }}
                  title="Tap to Re-crop / Edit corners"
                >
                  <img src={backImage} alt="Back" className="w-full h-full object-contain" />
                  {isApplyingFilter === 'back' && (
                    <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center text-white text-xs">
                      <i className="fas fa-spinner fa-spin"></i>
                    </div>
                  )}
                </div>

                {/* One-Tap Print Enhancement Filter Segmented Bar */}
                <div className="w-full grid grid-cols-3 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyFilter('back', 'original');
                    }}
                    className={`min-h-[28px] px-1 rounded-md text-[10px] font-bold transition-all ${
                      backFilter === 'original'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {language === 'mr' ? 'मूळ' : language === 'hi' ? 'मूल' : 'Original'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyFilter('back', 'magic_color');
                    }}
                    className={`min-h-[28px] px-1 rounded-md text-[10px] font-bold transition-all ${
                      backFilter === 'magic_color'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {language === 'mr' ? 'मॅजिक' : language === 'hi' ? 'मैजिक' : 'Magic'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyFilter('back', 'xerox_bw');
                    }}
                    className={`min-h-[28px] px-1 rounded-md text-[10px] font-bold transition-all ${
                      backFilter === 'xerox_bw'
                        ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {language === 'mr' ? 'झेरॉक्स B&W' : language === 'hi' ? 'ज़ेरॉक्स B&W' : 'Xerox B&W'}
                  </button>
                </div>

                {/* Actions Row: Re-crop / Edit, 90°, Change, Remove */}
                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 w-full pt-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenRecrop('back');
                    }}
                    className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 shrink-0 py-1 px-1"
                    title="Re-crop or adjust 4 corners"
                  >
                    <i className="fas fa-crop-simple text-[10px]"></i>
                    <span>{language === 'mr' ? 'री-क्रॉप' : language === 'hi' ? 'री-क्रॉप' : 'Re-crop / Edit'}</span>
                  </button>
                  <span className="text-slate-300 dark:text-slate-700 select-none">•</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleQuickRotate('back');
                    }}
                    className="text-slate-600 dark:text-slate-300 hover:text-indigo-600 font-bold flex items-center gap-0.5 shrink-0 py-1"
                    title="Rotate 90°"
                  >
                    <i className="fas fa-rotate-right text-[10px]"></i>
                    <span>90°</span>
                  </button>
                  <span className="text-slate-300 dark:text-slate-700 select-none">•</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      backFileInputRef.current?.click();
                    }}
                    className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 py-1"
                  >
                    {language === 'mr' ? 'बदला' : language === 'hi' ? 'बदलें' : 'Change'}
                  </button>
                  <span className="text-slate-300 dark:text-slate-700 select-none">•</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveImage('back');
                    }}
                    className="text-rose-500 hover:text-rose-600 shrink-0 py-1 px-1"
                    title="Remove"
                  >
                    <i className="fas fa-trash-can text-[10px]"></i>
                  </button>
                </div>
              </div>
            ) : (
              /* Empty State: Seamless Front -> Back CTA + Gallery */
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openCameraForSide('back');
                  }}
                  className="w-full min-h-[46px] py-3 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <i className="fas fa-camera text-sm shrink-0"></i>
                  <span className="truncate">
                    {frontImage ? `${t('cameraBtn')} (2/2) →` : t('cameraBtn')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    backFileInputRef.current?.click();
                  }}
                  className="w-full min-h-[46px] py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <i className="fas fa-folder-open text-xs text-slate-500"></i>
                  <span>{t('uploadBtn')}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Seamless Front -> Back Banner Prompt when Front is placed & Back is empty */}
        {frontImage && !backImage && (
          <div className="mt-2.5 bg-indigo-50 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/70 rounded-xl p-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-xs shrink-0">
                <i className="fas fa-check"></i>
              </span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                {language === 'mr'
                  ? 'समोरची बाजू तयार! आता मागील बाजू स्कॅन करा'
                  : language === 'hi'
                  ? 'आगे का भाग तैयार! अब पीछे का भाग स्कैन करें'
                  : 'Front Side placed! Ready for Back Side'}
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openCameraForSide('back');
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shrink-0 shadow-xs active:scale-95 transition-all"
            >
              {language === 'mr' ? 'Scan Back Side →' : language === 'hi' ? 'Scan Back Side →' : 'Scan Back Side →'}
            </button>
          </div>
        )}
      </div>

      {/* STEP 2: CHOOSE PAPER & GLOBAL ID SIZE */}
      <div className="mb-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
              2
            </span>
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 truncate">
              {language === 'mr' ? 'प्रिंट व कार्ड साईज निवडा' : language === 'hi' ? 'प्रिंट व कार्ड साइज चुनें' : 'Choose Print & ID Size'}
            </span>
          </div>

          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1 shrink-0 whitespace-nowrap">
            <i className="fas fa-shield-check"></i>
            <span>{language === 'mr' ? '१००% अचूक माप' : language === 'hi' ? '१००% सटीक माप' : '1:1 Exact Scale'}</span>
          </span>
        </div>

        {/* Paper Size (A4 | US Letter) & Measurement Unit (mm | in) Segmented Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => handleChangePaperSize('a4')}
              className={`flex-1 sm:flex-initial min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                paperSize === 'a4'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              A4 · 210×297mm
            </button>
            <button
              type="button"
              onClick={() => handleChangePaperSize('letter')}
              className={`flex-1 sm:flex-initial min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                paperSize === 'letter'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              US Letter · 8.5×11"
            </button>
          </div>

          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => handleChangeUnit('mm')}
              className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-mono font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                unit === 'mm'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              mm
            </button>
            <button
              type="button"
              onClick={() => handleChangeUnit('in')}
              className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-mono font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                unit === 'in'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              in
            </button>
          </div>
        </div>

        {/* 3 Compact Quick-Pick Size Cards */}
        {(() => {
          const slot1Id: IdPresetId =
            language === 'en' && paperSize === 'letter'
              ? 'us_dl_state'
              : 'id1_cr80';
          const slot2Id: IdPresetId = lastPickedGlobalPreset || 'large_copy';
          const quickSlots: IdPresetId[] = [slot1Id, slot2Id, 'fit_width'];

          return (
            <div className="grid grid-cols-3 gap-2">
              {quickSlots.map((slotId) => {
                const spec = GLOBAL_ID_PRESETS[slotId];
                const dimsMm = resolvePresetDimensionsMm(slotId, paperSize, customSizeMm);
                const formatted = formatDimensionPair(dimsMm.widthMm, dimsMm.heightMm, unit);
                const isActive =
                  activePreset === slotId ||
                  (slotId === 'id1_cr80' && activePreset === 'us_dl_state' && language !== 'en');
                const title =
                  language === 'mr'
                    ? spec.shortNameMr
                    : language === 'hi'
                    ? spec.shortNameHi
                    : spec.shortName;

                return (
                  <button
                    key={slotId}
                    type="button"
                    onClick={() => handleApplyPreset(slotId)}
                    className={`min-h-[76px] p-2 sm:p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isActive
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-900/30 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[11px] sm:text-xs font-black flex items-center gap-1 min-w-0 ${
                          isActive
                            ? 'text-blue-700 dark:text-blue-300'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <i className={`fas ${spec.icon} text-blue-500 text-[10px] shrink-0`}></i>
                        <span className="truncate">{title}</span>
                      </span>
                      {isActive && (
                        <i className="fas fa-check-circle text-blue-600 dark:text-blue-400 text-xs shrink-0"></i>
                      )}
                    </div>
                    <div className="mt-1">
                      <div className="text-[10px] font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200 leading-tight truncate">
                        {slotId === 'fit_width'
                          ? unit === 'in'
                            ? `${mmToIn(dimsMm.widthMm).toFixed(2)} in wide`
                            : `${dimsMm.widthMm} mm wide`
                          : formatted.primary}
                      </div>
                      <div className="text-[9px] font-mono tabular-nums text-slate-500 dark:text-slate-400 leading-tight mt-0.5 truncate">
                        {slotId === 'fit_width'
                          ? paperSize === 'letter'
                            ? 'Full Letter width'
                            : 'Full A4 width'
                          : formatted.secondary}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          );
        })()}

        {/* Inline Auto-Scale Notice for Wide Presets in Side-by-Side Mode */}
        {wasScaledToFit && (
          <div className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <i className="fas fa-circle-info text-blue-500 shrink-0"></i>
            <span>
              {language === 'mr'
                ? 'एकाच पानावर शेजारी-शेजारी बसवण्यासाठी कार्ड्सचे माप आपोआप समायोजित केले आहे. १:१ साईजसाठी "एकाखाली एक" निवडा.'
                : language === 'hi'
                ? 'एक पेज पर साइड-बाय-साइड फिट करने के लिए आकार स्वतः समायोजित किया गया है। १:१ के लिए "वर्टिकल" चुनें।'
                : `Scaled proportionally to fit side-by-side on ${paperSize === 'letter' ? 'US Letter' : 'A4'}. Switch to Vertical for exact 1:1 size.`}
            </span>
          </div>
        )}

        {/* Expandable Global ID Document Sizes Drawer */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-2">
          <button
            type="button"
            onClick={() => setIsGlobalSizesOpen((prev) => !prev)}
            className="w-full min-h-[42px] px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between text-left transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 min-w-0">
              <i className="fas fa-globe shrink-0"></i>
              <span className="truncate">
                {language === 'mr'
                  ? 'सर्व जागतिक ID साईज (पासपोर्ट, ID-2, कस्टम)'
                  : language === 'hi'
                  ? 'सभी वैश्विक ID साइज (पासपोर्ट, ID-2, कस्टम)'
                  : 'All Global ID Sizes · Passport, ID-2, Pocket, Custom'}
              </span>
            </span>
            <i
              className={`fas fa-chevron-down text-slate-400 text-xs transition-transform duration-200 shrink-0 ml-2 ${
                isGlobalSizesOpen ? 'rotate-180' : ''
              }`}
            ></i>
          </button>

          {isGlobalSizesOpen && (
            <div className="mt-2 pt-2 space-y-2.5 animate-in fade-in duration-150">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {GLOBAL_ID_PRESET_ORDER.map((presetId) => {
                  const spec = GLOBAL_ID_PRESETS[presetId];
                  const dimsMm = resolvePresetDimensionsMm(presetId, paperSize, customSizeMm);
                  const formatted = formatDimensionPair(dimsMm.widthMm, dimsMm.heightMm, unit);
                  const isActive = activePreset === presetId;
                  const label =
                    language === 'mr' ? spec.nameMr : language === 'hi' ? spec.nameHi : spec.name;
                  const sub =
                    language === 'mr'
                      ? spec.subtitleMr
                      : language === 'hi'
                      ? spec.subtitleHi
                      : spec.subtitle;

                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => handleApplyPreset(presetId)}
                      className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                        isActive
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-900/30 ring-1 ring-blue-500/20'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs shrink-0 mt-0.5 ${
                          isActive
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <i className={`fas ${spec.icon}`}></i>
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {label}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                            {spec.standardTag}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {sub}
                        </div>
                        {presetId !== 'custom' && (
                          <div className="text-[10px] font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-1">
                            {formatted.primary} <span className="text-slate-400">· {formatted.secondary}</span>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Inline Custom Width × Height Editor */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {language === 'mr' ? `कस्टम साईज (${unit})` : language === 'hi' ? `कस्टम साइज (${unit})` : `Custom Width × Height (${unit})`}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => ({ ...prev, lockAspectRatio: !prev.lockAspectRatio }))
                    }
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <i className={options.lockAspectRatio ? 'fas fa-link' : 'fas fa-link-slash'}></i>
                    <span>{options.lockAspectRatio ? 'Ratio Locked' : 'Free Resize'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 items-center">
                  <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-2 rounded-xl min-h-[44px]">
                    <span className="text-[11px] font-bold text-slate-400">W</span>
                    <input
                      type="number"
                      step={unit === 'in' ? '0.05' : '0.5'}
                      value={customWidthInput}
                      onChange={(e) => handleCustomWidthInputChange(e.target.value)}
                      className="w-full bg-transparent text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none min-w-0"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-2 rounded-xl min-h-[44px]">
                    <span className="text-[11px] font-bold text-slate-400">H</span>
                    <input
                      type="number"
                      step={unit === 'in' ? '0.05' : '0.5'}
                      value={customHeightInput}
                      onChange={(e) => handleCustomHeightInputChange(e.target.value)}
                      className="w-full bg-transparent text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none min-w-0"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCustomDimensions}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {language === 'mr' ? 'लागू करा' : language === 'hi' ? 'लागू करें' : 'Apply'}
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {paperSize === 'letter'
                    ? unit === 'in'
                      ? 'Printable US Letter bounds: 0.8–7.71 × 0.8–10.21 in'
                      : 'Printable US Letter bounds: 20–195.9 × 20–259.4 mm'
                    : unit === 'in'
                    ? 'Printable A4 bounds: 0.8–7.48 × 0.8–10.90 in'
                    : 'Printable A4 bounds: 20–190 × 20–277 mm'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ELEVATED QUICK DOWNLOAD & EXPORT SECTION (Directly below Choose Print Size for Best Mobile UX) */}
      {renderDownloadActionCard(true)}

      {/* STEP 3: QUICK LAYOUT ACTIONS & LIVE SHEET PREVIEW */}
      <div className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2 px-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
              3
            </span>
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 truncate">
              {language === 'mr'
                ? `${paperSize === 'letter' ? 'Letter' : 'A4'} प्रिंट मांडणी व पूर्वावलोकन`
                : language === 'hi'
                ? `${paperSize === 'letter' ? 'Letter' : 'A4'} प्रिंट लेआउट व पूर्वावलोकन`
                : `${paperSize === 'letter' ? 'US Letter' : 'A4'} Layout & Preview`}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 flex items-center justify-center text-xs disabled:opacity-30"
              title="Undo"
            >
              <i className="fas fa-rotate-left"></i>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 flex items-center justify-center text-xs disabled:opacity-30"
              title="Redo"
            >
              <i className="fas fa-rotate-right"></i>
            </button>
            <button
              type="button"
              onClick={handleResetLayout}
              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[10px] font-black text-slate-700 dark:text-slate-300 flex items-center gap-1"
              title="Reset layout to standard"
            >
              <i className="fas fa-arrow-rotate-left text-blue-500"></i>
              <span>{language === 'mr' ? 'पूर्ववत' : language === 'hi' ? 'रीसेट' : 'Reset'}</span>
            </button>
          </div>
        </div>

        {/* QUICK ACTION BAR: Layout Orientation (Vertical vs Side-by-Side) + Thin Cut Border + Rotate + Labels */}
        <div className="mb-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 sm:p-2 flex flex-wrap items-center gap-1.5 sm:gap-2 shadow-2xs w-full">
          {/* 1. Segmented Layout Arrangement Toggle: Vertical Stacked vs Side-by-Side */}
          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSetLayoutArrangement('vertical');
              }}
              className={`min-h-[34px] py-1 px-2.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all ${
                layoutArrangement === 'vertical'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
              title="Arrange Front on top, Back below centered on A4"
            >
              <i className="fas fa-table-columns rotate-90 text-[10px]"></i>
              <span>{language === 'mr' ? 'एकाखाली एक' : language === 'hi' ? 'वर्टिकल' : 'Vertical'}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSetLayoutArrangement('side-by-side');
              }}
              className={`min-h-[34px] py-1 px-2.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all ${
                layoutArrangement === 'side-by-side'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
              title="Arrange Front and Back Side-by-Side centered on A4"
            >
              <i className="fas fa-table-columns text-[10px]"></i>
              <span>{language === 'mr' ? 'शेजारी-शेजारी' : language === 'hi' ? 'साइड-बाय-साइड' : 'Side-by-Side'}</span>
            </button>
          </div>

          {/* 2. Rotate 90 degrees */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleQuickRotate();
            }}
            className="min-h-[36px] py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-900/30 text-slate-700 dark:text-slate-200 hover:text-blue-600 text-[11px] font-bold flex items-center gap-1.5 transition-colors shrink-0"
            title="Rotate photo 90 degrees"
          >
            <i className="fas fa-rotate-right text-indigo-500 text-[10px] shrink-0"></i>
            <span className="truncate">{language === 'mr' ? '९०° फिरवा' : language === 'hi' ? '९०° घुमाएं' : 'Rotate 90°'}</span>
          </button>

          {/* 3. Thin Cut Border (0.5px + Corner Cut Marks) Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleCutGuides();
            }}
            className={`min-h-[36px] py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors shrink-0 ${
              options.showCutGuides
                ? 'bg-blue-100/70 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
            }`}
            title="Toggle 0.5px thin cut border with corner cut marks"
          >
            <i className="fas fa-scissors text-[10px] shrink-0"></i>
            <span className="truncate">{language === 'mr' ? 'कटिंग बॉर्डर' : language === 'hi' ? 'कटिंग बॉर्डर' : 'Cut Border'}: {options.showCutGuides ? 'ON' : 'OFF'}</span>
          </button>

          {/* 4. Labels Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleLabels();
            }}
            className={`min-h-[36px] py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors shrink-0 ${
              options.showLabels
                ? 'bg-indigo-100/70 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
            }`}
            title="Toggle card names"
          >
            <i className="fas fa-tag text-[10px] shrink-0"></i>
            <span className="truncate">{language === 'mr' ? 'नावे' : language === 'hi' ? 'नाम' : 'Labels'}: {options.showLabels ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {/* Interactive A4 Sheet Canvas */}
        <div className="w-full bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-2 sm:p-4 shadow-sm flex flex-col items-center">
          <A4CanvaEditor
            cards={cards}
            frontImage={frontImage}
            backImage={backImage}
            selectedCardId={selectedCardId}
            onSelectCard={setSelectedCardId}
            onUpdateCard={handleUpdateCard}
            options={options}
            onOpenCrop={(side) => handleOpenRecrop(side)}
            onOpenPickImage={(side) => {
              if (side === 'front') frontFileInputRef.current?.click();
              else backFileInputRef.current?.click();
            }}
            onRemoveImage={handleRemoveImage}
            paperSize={paperSize}
            unit={unit}
          />
        </div>

        {/* Warning Banner: In normal document flow below preview box, never overlapping */}
        {missingPhotoHint && (
          <div className="mt-3.5 w-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-2xl p-3 text-center text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center justify-center gap-2 shadow-xs transition-all">
            <i className="fas fa-circle-exclamation text-amber-600 dark:text-amber-400 text-sm shrink-0"></i>
            <span>{missingPhotoHint}</span>
          </div>
        )}
      </div>

      {/* SLIM ACTION BAR UNDER PAGE (WHEN CARD IS SELECTED) */}
      {selectedCardId && (
        <div className="mb-4 flex justify-center">
          <SlimCardToolbar
            card={cards[selectedCardId]}
            hasImage={!!(selectedCardId === 'front' ? frontImage : backImage)}
            onUpdateCard={(updates) => handleUpdateCard(selectedCardId, updates)}
            onOpenCrop={() => handleOpenRecrop(selectedCardId)}
            onRemoveImage={() => handleRemoveImage(selectedCardId)}
            onDeselect={() => setSelectedCardId(null)}
            unit={unit}
            maxWidthMm={PAPER_SIZES[paperSize].printableWidthMm}
          />
        </div>
      )}

      {/* BOTTOM SYNCHRONIZED DOWNLOAD BAR (Immediate access without scrolling back to top) */}
      {renderDownloadActionCard(false)}

      {/* DEDICATED DOWNLOAD SUCCESS / COMPLETED AREA WITH SEPARATED AD */}
      {hasDownloaded && state.status === 'success' && state.resultUrl && (
        <div className="w-full bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/60 rounded-2xl p-4 sm:p-5 shadow-sm mb-4 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center font-black text-sm shrink-0 shadow-xs">
              <i className="fas fa-check"></i>
            </div>
            <div className="min-w-0">
              <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {language === 'mr' ? 'डाऊनलोड पूर्ण झाले!' : language === 'hi' ? 'डाउनलोड पूरा हुआ!' : 'Download Complete!'}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-mono truncate max-w-[240px] sm:max-w-md">
                {state.resultFileName || `ID_Card_${paperSize === 'letter' ? 'Letter' : 'A4'}.pdf`}
              </p>
            </div>
          </div>

          {/* Action buttons (View PDF, Share, Save Again, & Compress File) */}
          <div className="flex flex-wrap items-center gap-2">
            {(downloadFormat === 'pdf' ||
              (state.resultFileName || '').toLowerCase().endsWith('.pdf')) && (
              <button
                type="button"
                onClick={() =>
                  navigate('/pdf-viewer', {
                    state: {
                      blob: latestResultBlobRef.current?.blob,
                      fileUrl: state.resultUrl,
                      fileName: state.resultFileName || `ID_Card_${paperSize === 'letter' ? 'Letter' : 'A4'}.pdf`,
                    },
                  })
                }
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
              >
                <i className="fas fa-eye"></i>
                <span>
                  {language === 'mr' ? 'PDF पहा' : language === 'hi' ? 'PDF देखें' : 'View PDF'}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={adState === 'downloading' || isSharing}
              onClick={() => handleShare()}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <i className="fas fa-share-nodes"></i>
              <span>{language === 'mr' ? 'शेअर करा' : language === 'hi' ? 'शेयर करें' : 'Share File'}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                saveFileViaWebViewOrBrowser(
                  state.resultUrl!,
                  state.resultFileName || `ID_Card_${paperSize === 'letter' ? 'Letter' : 'A4'}.pdf`,
                  latestResultBlobRef.current
                    ? {
                        blob: latestResultBlobRef.current.blob,
                        mimeType: latestResultBlobRef.current.mimeType,
                      }
                    : undefined
                );
              }}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-xs flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
            >
              <i className="fas fa-download"></i>
              <span>{language === 'mr' ? 'पुन्हा सेव्ह करा' : language === 'hi' ? 'पुनः सेव करें' : 'Save Again'}</span>
            </button>

            {/* Quick Compress Button right inside Download Complete */}
            <button
              type="button"
              onClick={() => setQuickCompressModalOpen(true)}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all active:scale-[0.98] shadow-xs ring-1 ring-amber-400 cursor-pointer"
            >
              <i className="fas fa-file-zipper"></i>
              <span>{language === 'mr' ? 'कंप्रेस करा (<100KB)' : language === 'hi' ? 'कंप्रेस करें (<100KB)' : 'Compress File (<100KB)'}</span>
            </button>
          </div>

          {/* Small non-intrusive Remove Ads card (shown only in Android app when not premium) */}
          <RemoveAdsCard className="mt-4" />

          {/* Clearly Separated Advertisement Area */}
          <DownloadSuccessAdArea downloadKey={state.resultFileName} />
        </div>
      )}

      {/* Quick Compress Modal */}
      {quickCompressModalOpen && (
        <QuickCompressModal
          isOpen={quickCompressModalOpen}
          onClose={() => setQuickCompressModalOpen(false)}
          sourceFile={state.resultUrl || frontImage}
          sourceFileName={state.resultFileName || `ID_Card_${paperSize === 'letter' ? 'Letter' : 'A4'}.${downloadFormat}`}
          isPdf={downloadFormat === 'pdf'}
        />
      )}

      {/* COLLAPSED "ADVANCED FINE-TUNING" ACCORDION */}
      <div className="mb-4 flex justify-center">
        <MoreOptionsAccordion
          cards={cards}
          selectedCardId={selectedCardId}
          onSelectCard={setSelectedCardId}
          options={options}
          activePreset={activePreset}
          onUpdateCard={handleUpdateCard}
          onApplyPreset={handleApplyPreset}
          onOptionsChange={(newOpts) => setOptions((prev) => ({ ...prev, ...newOpts }))}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onResetLayout={handleResetLayout}
          paperSize={paperSize}
          unit={unit}
        />
      </div>

      {/* Privacy Assurance */}
      <div className="flex items-center justify-center gap-2 text-center text-sm text-slate-500 dark:text-slate-400 mb-6 px-2">
        <i className="fas fa-shield-halved text-emerald-600 dark:text-emerald-400"></i>
        <span>{t('privacyNotice')}</span>
      </div>


      {/* 1-SECOND SUCCESS ANIMATION OVERLAY */}
      {isSuccessAnimating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 rounded-3xl p-6 sm:p-7 shadow-2xl flex flex-col items-center text-center max-w-xs w-full animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-2xl mb-3 shadow-md shadow-emerald-500/20 ring-4 ring-emerald-50 dark:ring-emerald-900/30">
              <i className="fas fa-check text-2xl animate-in zoom-in duration-300"></i>
            </div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              {language === 'mr' ? 'डाऊनलोड यशस्वी!' : language === 'hi' ? 'डाउनलोड सफल!' : 'Download Complete!'}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              {language === 'mr'
                ? `३०० DPI ${paperSize === 'letter' ? 'Letter' : 'A4'} फाईल सेव्ह झाली`
                : language === 'hi'
                ? `३०० DPI ${paperSize === 'letter' ? 'Letter' : 'A4'} फाइल सेव हुई`
                : `300 DPI ${paperSize === 'letter' ? 'US Letter' : 'A4'} saved successfully`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default IDCardMerge;
