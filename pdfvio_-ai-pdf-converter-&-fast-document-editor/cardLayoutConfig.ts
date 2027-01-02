/**
 * Shared A4 ID Card Layout Configuration
 * 
 * Single source of truth for:
 * 1. Live A4 PDF Preview component
 * 2. jsPDF generator
 * 
 * Ensures that dimensions, margins, cut guides, aspect ratios,
 * and positioning in mm can NEVER differ between the preview and the generated PDF.
 */

export const A4_PAGE_WIDTH_MM = 210;
export const A4_PAGE_HEIGHT_MM = 297;
export const MM_PER_INCH = 25.4;

export type PaperSizeType = 'a4' | 'letter';
export type UnitType = 'mm' | 'in';

export interface PaperSizeSpec {
  id: PaperSizeType;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
  marginMm: number;
  printableWidthMm: number;
  widthIn: number;
  heightIn: number;
}

export const PAPER_SIZES: Record<PaperSizeType, PaperSizeSpec> = {
  a4: {
    id: 'a4',
    label: 'A4 (210 × 297 mm)',
    shortLabel: 'A4',
    widthMm: 210.0,
    heightMm: 297.0,
    marginMm: 10.0,
    printableWidthMm: 190.0,
    widthIn: 8.27,
    heightIn: 11.69,
  },
  letter: {
    id: 'letter',
    label: 'US Letter (8.5 × 11 in)',
    shortLabel: 'Letter',
    widthMm: 215.9,
    heightMm: 279.4,
    marginMm: 10.0,
    printableWidthMm: 195.9,
    widthIn: 8.5,
    heightIn: 11.0,
  },
};

export type CardLayoutType = 'standard' | 'large';

export type IdPresetId =
  | 'id1_cr80'
  | 'us_dl_state'
  | 'passport_bio'
  | 'id2_large'
  | 'pocket_lam'
  | 'large_copy'
  | 'fit_width'
  | 'custom';

export interface CustomCardSizeMm {
  widthMm: number;
  heightMm: number;
}

export interface CardSizeConfig {
  id: CardLayoutType;
  name: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
  aspectRatio: number;
}

export const CARD_SIZES: Record<CardLayoutType, CardSizeConfig> = {
  standard: {
    id: 'standard',
    name: 'Standard (85.6 × 54 mm)',
    shortLabel: '85.6 × 54 mm',
    widthMm: 85.6,
    heightMm: 54.0,
    aspectRatio: 85.6 / 54.0, // ~1.585185 (ISO/IEC 7810 ID-1 / CR80)
  },
  large: {
    id: 'large',
    name: 'Large (110 × 69.4 mm)',
    shortLabel: '110 × 69.4 mm',
    widthMm: 110.0,
    heightMm: 69.4,
    aspectRatio: 110.0 / 69.4, // ~1.585014
  },
};

export interface GlobalIdPresetSpec {
  id: IdPresetId;
  name: string;
  shortName: string;
  subtitle: string;
  nameMr: string;
  shortNameMr: string;
  subtitleMr: string;
  nameHi: string;
  shortNameHi: string;
  subtitleHi: string;
  widthMm: number;
  heightMm: number;
  aspectRatio: number;
  icon: string;
  slug: string;
  standardTag: string;
  isDynamicWidth?: boolean;
}

export const GLOBAL_ID_PRESETS: Record<IdPresetId, GlobalIdPresetSpec> = {
  id1_cr80: {
    id: 'id1_cr80',
    name: 'Standard ID-1 / CR80',
    shortName: 'ID-1 / CR80',
    subtitle: 'Wallet cards, Aadhaar, PAN, National IDs',
    nameMr: 'मूळ आधार / ID-1',
    shortNameMr: 'मूळ आधार',
    subtitleMr: 'पाकीट / लॅमिनेशन (CR80)',
    nameHi: 'मूल आधार / ID-1',
    shortNameHi: 'मूल आधार',
    subtitleHi: 'वॉलेट / लेमिनेशन (CR80)',
    widthMm: 85.6,
    heightMm: 54.0,
    aspectRatio: 85.6 / 54.0,
    icon: 'fa-id-card',
    slug: 'CR80_85x54mm',
    standardTag: 'ISO ID-1',
  },
  us_dl_state: {
    id: 'us_dl_state',
    name: "US Driver's License / State ID",
    shortName: 'US License / ID',
    subtitle: 'Also Passport Card, Green Card, REAL ID',
    nameMr: 'ड्रायव्हिंग लायसन्स / US ID',
    shortNameMr: 'US License / ID',
    subtitleMr: 'CR80 प्रमाणित आकार',
    nameHi: 'ड्राइविंग लाइसेंस / US ID',
    shortNameHi: 'US License / ID',
    subtitleHi: 'CR80 मानक आकार',
    widthMm: 85.6,
    heightMm: 54.0,
    aspectRatio: 85.6 / 54.0,
    icon: 'fa-car-side',
    slug: 'US_DL_CR80',
    standardTag: 'CR80',
  },
  passport_bio: {
    id: 'passport_bio',
    name: 'Passport Bio Page',
    shortName: 'Passport Bio',
    subtitle: 'Open booklet data page (ISO ID-3)',
    nameMr: 'पासपोर्ट बायो पेज',
    shortNameMr: 'पासपोर्ट पेज',
    subtitleMr: 'आंतरराष्ट्रीय पासपोर्ट (ID-3)',
    nameHi: 'पासपोर्ट बायो पेज',
    shortNameHi: 'पासपोर्ट पेज',
    subtitleHi: 'अंतर्राष्ट्रीय पासपोर्ट (ID-3)',
    widthMm: 125.0,
    heightMm: 88.0,
    aspectRatio: 125.0 / 88.0,
    icon: 'fa-passport',
    slug: 'PassportBio_125x88mm',
    standardTag: 'ISO ID-3',
  },
  id2_large: {
    id: 'id2_large',
    name: 'Large ID / Form Copy',
    shortName: 'ID-2 Large',
    subtitle: 'Visas, older EU IDs, transit passes (ISO ID-2)',
    nameMr: 'मोठे ओळखपत्र / ID-2',
    shortNameMr: 'ID-2 मोठे',
    subtitleMr: 'व्हिसा / फॉर्म कॉपी (ISO ID-2)',
    nameHi: 'बड़ा पहचान पत्र / ID-2',
    shortNameHi: 'ID-2 बड़ा',
    subtitleHi: 'वीज़ा / फॉर्म कॉपी (ISO ID-2)',
    widthMm: 105.0,
    heightMm: 74.0,
    aspectRatio: 105.0 / 74.0,
    icon: 'fa-address-card',
    slug: 'ID2_105x74mm',
    standardTag: 'ISO ID-2',
  },
  pocket_lam: {
    id: 'pocket_lam',
    name: 'Pocket / Laminated Card',
    shortName: 'Pocket Card',
    subtitle: 'Insurance, vaccination, laminated IDs',
    nameMr: 'पॉकेट / लॅमिनेटेड कार्ड',
    shortNameMr: 'पॉकेट कार्ड',
    subtitleMr: 'विमा व लॅमिनेशन कार्ड',
    nameHi: 'पॉकेट / लेमिनेटेड कार्ड',
    shortNameHi: 'पॉकेट कार्ड',
    subtitleHi: 'बीमा व लेमिनेशन कार्ड',
    widthMm: 100.0,
    heightMm: 70.0,
    aspectRatio: 100.0 / 70.0,
    icon: 'fa-wallet',
    slug: 'Pocket_100x70mm',
    standardTag: 'Pocket',
  },
  large_copy: {
    id: 'large_copy',
    name: 'Large Copy (+28%)',
    shortName: 'Large Copy',
    subtitle: 'Enlarged for easy reading & forms',
    nameMr: 'मोठी झेरॉक्स (+२८%)',
    shortNameMr: 'मोठी झेरॉक्स',
    subtitleMr: 'स्पष्ट वाचण्यासाठी मोठे माप',
    nameHi: 'बड़ी ज़ेरॉक्स (+२८%)',
    shortNameHi: 'बड़ी ज़ेरॉक्स',
    subtitleHi: 'स्पष्ट पढ़ने के लिए बड़ा आकार',
    widthMm: 110.0,
    heightMm: 69.4,
    aspectRatio: 110.0 / 69.4,
    icon: 'fa-expand',
    slug: 'Large_110x69mm',
    standardTag: '+28%',
  },
  fit_width: {
    id: 'fit_width',
    name: 'Full Page Width',
    shortName: 'Fit Width',
    subtitle: 'Edge-to-edge readable photocopy',
    nameMr: 'मोठे पान (पूर्ण रुंदी)',
    shortNameMr: 'मोठे पान',
    subtitleMr: 'पूर्ण पेज रुंदी',
    nameHi: 'बड़ा पेज (पूरी चौड़ाई)',
    shortNameHi: 'बड़ा पेज',
    subtitleHi: 'पूरी पेज चौड़ाई',
    widthMm: 190.0,
    heightMm: 119.9,
    aspectRatio: 85.6 / 54.0,
    icon: 'fa-arrows-left-right',
    slug: 'FitWidth',
    standardTag: 'Auto',
    isDynamicWidth: true,
  },
  custom: {
    id: 'custom',
    name: 'Custom Width × Height',
    shortName: 'Custom',
    subtitle: 'Enter exact dimensions in mm or inches',
    nameMr: 'कस्टम साईज',
    shortNameMr: 'कस्टम',
    subtitleMr: 'स्वतःची रुंदी व उंची टाका',
    nameHi: 'कस्टम साइज',
    shortNameHi: 'कस्टम',
    subtitleHi: 'अपनी चौड़ाई व ऊंचाई डालें',
    widthMm: 85.6,
    heightMm: 54.0,
    aspectRatio: 85.6 / 54.0,
    icon: 'fa-ruler-combined',
    slug: 'Custom',
    standardTag: 'Custom',
  },
};

export const GLOBAL_ID_PRESET_ORDER: IdPresetId[] = [
  'us_dl_state',
  'id1_cr80',
  'passport_bio',
  'id2_large',
  'pocket_lam',
  'large_copy',
  'fit_width',
  'custom',
];

export function mmToIn(mm: number): number {
  return Math.round((mm / MM_PER_INCH) * 100) / 100;
}

export function inToMm(inches: number): number {
  return Math.round(inches * MM_PER_INCH * 10) / 10;
}

export function formatDimValue(mm: number, unit: UnitType): string {
  if (unit === 'in') return mmToIn(mm).toFixed(2);
  return (Math.round(mm * 10) / 10).toString();
}

export function formatDimensionPair(
  widthMm: number,
  heightMm: number,
  unit: UnitType
): { primary: string; secondary: string } {
  const mmText = `${(Math.round(widthMm * 10) / 10).toFixed(widthMm % 1 === 0 ? 0 : 1)} × ${(Math.round(heightMm * 10) / 10).toFixed(heightMm % 1 === 0 ? 0 : 1)} mm`;
  const inText = `${mmToIn(widthMm).toFixed(2)} × ${mmToIn(heightMm).toFixed(2)} in`;
  return unit === 'in'
    ? { primary: inText, secondary: mmText }
    : { primary: mmText, secondary: inText };
}

export function isNorthAmericanLocale(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const langs = [
      ...(navigator.languages || []),
      navigator.language || '',
    ].map((l) => l.toLowerCase());
    if (langs.some((l) => l === 'en-us' || l === 'en-ca' || l === 'es-us' || l === 'fr-ca' || l.endsWith('-us') || l.endsWith('-ca'))) {
      return true;
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (
      /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Adak|Boise|Detroit|Indiana|Juneau|Kentucky|Menominee|Nome|North_Dakota|Sitka|Yakutat|Toronto|Vancouver|Montreal|Winnipeg|Edmonton|Halifax|St_Johns|Regina|Whitehorse|Yellowknife|Iqaluit|Moncton|Glace_Bay|Goose_Bay|Thunder_Bay|Nipigon|Rainy_River|Atikokan|Blanc-Sablon|Dawson_Creek|Fort_Nelson|Creston|Swift_Current|Inuvik|Rankin_Inlet|Resolute|Cambridge_Bay|Mexico_City|Monterrey|Tijuana|Chihuahua|Hermosillo|Mazatlan|Merida|Cancun|Puerto_Rico)|Pacific\/Honolulu|US\/|Canada\/)/i.test(
        tz
      )
    ) {
      return true;
    }
  } catch {
    // ignore locale detection errors
  }
  return false;
}

export function detectDefaultPaperSize(): PaperSizeType {
  return 'a4';
}

export function detectDefaultUnit(): UnitType {
  return 'mm';
}

export function normalizePresetId(raw: string | undefined | null): IdPresetId {
  if (!raw) return 'fit_width';
  if (raw === 'standard') return 'id1_cr80';
  if (raw === 'large') return 'large_copy';
  if (raw === 'fitWidth') return 'fit_width';
  if (raw in GLOBAL_ID_PRESETS) return raw as IdPresetId;
  return 'fit_width';
}

export function resolvePresetDimensionsMm(
  preset: IdPresetId,
  paperSize: PaperSizeType = 'a4',
  customSizeMm?: CustomCardSizeMm
): { widthMm: number; heightMm: number; aspectRatio: number } {
  const paper = PAPER_SIZES[paperSize] || PAPER_SIZES.a4;
  if (preset === 'fit_width') {
    const widthMm = paper.printableWidthMm;
    const aspectRatio = CARD_SIZES.standard.aspectRatio;
    const heightMm = Math.round((widthMm / aspectRatio) * 10) / 10;
    return { widthMm, heightMm, aspectRatio };
  }
  if (preset === 'custom' && customSizeMm) {
    const w = Math.max(20, Math.min(paper.printableWidthMm, customSizeMm.widthMm));
    const h = Math.max(20, Math.min(paper.heightMm - 20, customSizeMm.heightMm));
    return { widthMm: Math.round(w * 10) / 10, heightMm: Math.round(h * 10) / 10, aspectRatio: w / h };
  }
  const spec = GLOBAL_ID_PRESETS[preset] || GLOBAL_ID_PRESETS.id1_cr80;
  return { widthMm: spec.widthMm, heightMm: spec.heightMm, aspectRatio: spec.aspectRatio };
}

export interface ComputedA4CardLayout {
  pageWidthMm: number;
  pageHeightMm: number;
  slotWidthMm: number;
  slotHeightMm: number;
  gapMm: number;
  labelHeightMm: number;
  labelMarginBottomMm: number;
  startX: number;
  startY: number;
  totalHeightMm: number;

  // Front side positions (in mm)
  frontLabelY: number;
  frontSlotY: number;

  // Back side positions (in mm)
  backLabelY: number;
  backSlotY: number;

  // Percentage values of A4 page (for exact CSS preview positioning)
  preview: {
    slotWidthPct: number;
    slotHeightPct: number;
    leftPct: number;
    frontLabelTopPct: number;
    frontSlotTopPct: number;
    backLabelTopPct: number;
    backSlotTopPct: number;
    labelHeightPct: number;
  };
}

/**
 * Computes exact millimeter and percentage coordinates for a given layout size.
 */
export function getA4CardLayout(layoutType: CardLayoutType): ComputedA4CardLayout {
  const size = CARD_SIZES[layoutType] || CARD_SIZES.standard;
  const slotWidthMm = size.widthMm;
  const slotHeightMm = size.heightMm;

  const gapMm = 16.0;
  const labelHeightMm = 5.0;
  const labelMarginBottomMm = 2.0;

  // One card unit = label height + margin + slot height
  const oneUnitHeight = labelHeightMm + labelMarginBottomMm + slotHeightMm;
  const totalHeightMm = oneUnitHeight * 2 + gapMm;

  // Centering on A4 page
  const startX = (A4_PAGE_WIDTH_MM - slotWidthMm) / 2;
  const startY = Math.max(20, (A4_PAGE_HEIGHT_MM - totalHeightMm) / 2);

  // Front side
  const frontLabelY = startY;
  const frontSlotY = frontLabelY + labelHeightMm + labelMarginBottomMm;

  // Back side
  const backLabelY = frontSlotY + slotHeightMm + gapMm;
  const backSlotY = backLabelY + labelHeightMm + labelMarginBottomMm;

  // Preview percentages relative to A4 page dimensions
  const preview = {
    slotWidthPct: (slotWidthMm / A4_PAGE_WIDTH_MM) * 100,
    slotHeightPct: (slotHeightMm / A4_PAGE_HEIGHT_MM) * 100,
    leftPct: (startX / A4_PAGE_WIDTH_MM) * 100,
    frontLabelTopPct: (frontLabelY / A4_PAGE_HEIGHT_MM) * 100,
    frontSlotTopPct: (frontSlotY / A4_PAGE_HEIGHT_MM) * 100,
    backLabelTopPct: (backLabelY / A4_PAGE_HEIGHT_MM) * 100,
    backSlotTopPct: (backSlotY / A4_PAGE_HEIGHT_MM) * 100,
    labelHeightPct: (labelHeightMm / A4_PAGE_HEIGHT_MM) * 100,
  };

  return {
    pageWidthMm: A4_PAGE_WIDTH_MM,
    pageHeightMm: A4_PAGE_HEIGHT_MM,
    slotWidthMm,
    slotHeightMm,
    gapMm,
    labelHeightMm,
    labelMarginBottomMm,
    startX,
    startY,
    totalHeightMm,
    frontLabelY,
    frontSlotY,
    backLabelY,
    backSlotY,
    preview,
  };
}

export interface EditableCardState {
  id: 'front' | 'back';
  title: string;
  marathiTitle: string;
  hindiTitle: string;
  x: number; // in mm
  y: number; // in mm
  width: number; // in mm
  height: number; // in mm
  rotation: number; // degrees (0 - 360)
  zIndex: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
}

export interface CanvasEditorViewOptions {
  showCutGuides: boolean;
  showLabels: boolean;
  showGrid: boolean;
  snapToGuides: boolean;
  lockAspectRatio: boolean;
}

export const DEFAULT_VIEW_OPTIONS: CanvasEditorViewOptions = {
  showCutGuides: false,
  showLabels: false,
  showGrid: false,
  snapToGuides: true,
  lockAspectRatio: true,
};

export const STORAGE_KEY_LAYOUT = 'aadhaar_editor_layout_v3';
export const STORAGE_KEY_OPTIONS = 'aadhaar_editor_options_v3';

export type CardLayoutArrangement = 'vertical' | 'side-by-side';

export interface ArrangedCardResult {
  cards: Record<'front' | 'back', EditableCardState>;
  wasScaledToFit: boolean;
  scaleRatio: number;
}

/**
 * Computes front & back card positions cleanly centered on A4 or US Letter for either:
 * - 'vertical': Stacked top & bottom
 * - 'side-by-side': Front on left, Back on right, centered on active sheet
 * Automatically scales proportionally if 2x card width exceeds printable sheet width.
 */
export function computeArrangedCardStates(
  layoutType: IdPresetId | CardLayoutType | 'fitWidth' = 'fit_width',
  arrangement: CardLayoutArrangement = 'vertical',
  paperSize: PaperSizeType = 'a4',
  customSizeMm?: CustomCardSizeMm
): ArrangedCardResult {
  const preset = normalizePresetId(layoutType);
  const paper = PAPER_SIZES[paperSize] || PAPER_SIZES.a4;
  const pageW = paper.widthMm;
  const pageH = paper.heightMm;
  const printableW = paper.printableWidthMm;
  const printableH = pageH - 20.0;

  const baseDims = resolvePresetDimensionsMm(preset, paperSize, customSizeMm);
  const aspect = baseDims.aspectRatio || CARD_SIZES.standard.aspectRatio;
  let cardW = baseDims.widthMm;
  let cardH = baseDims.heightMm;
  let wasScaledToFit = false;
  let scaleRatio = 1;

  if (arrangement === 'side-by-side') {
    const gapMm = cardW <= 86.0 ? 12.0 : 8.0;

    if (preset === 'fit_width') {
      // Fit width intentionally adapts to half of printable width in side-by-side mode
      cardW = (printableW - gapMm) / 2;
      cardH = cardW / aspect;
    } else if (cardW * 2 + gapMm > printableW) {
      const targetW = (printableW - gapMm) / 2;
      scaleRatio = targetW / cardW;
      cardW = targetW;
      cardH = cardW / aspect;
      wasScaledToFit = true;
    }

    if (cardH > printableH) {
      const heightRatio = printableH / cardH;
      scaleRatio *= heightRatio;
      cardH = printableH;
      cardW = cardH * aspect;
      wasScaledToFit = true;
    }

    const rW = Math.round(cardW * 10) / 10;
    const rH = Math.round(cardH * 10) / 10;
    const totalW = rW * 2 + gapMm;
    const leftX = Math.round(((pageW - totalW) / 2) * 10) / 10;
    const rightX = Math.round((leftX + rW + gapMm) * 10) / 10;
    const centerY = Math.round(((pageH - rH) / 2) * 10) / 10;

    return {
      cards: {
        front: {
          id: 'front',
          title: 'FRONT SIDE',
          marathiTitle: 'समोरची बाजू',
          hindiTitle: 'सामने की फोटो',
          x: leftX,
          y: centerY,
          width: rW,
          height: rH,
          rotation: 0,
          zIndex: 10,
          flipHorizontal: false,
          flipVertical: false,
        },
        back: {
          id: 'back',
          title: 'BACK SIDE',
          marathiTitle: 'मागील बाजू',
          hindiTitle: 'पीछे की फोटो',
          x: rightX,
          y: centerY,
          width: rW,
          height: rH,
          rotation: 0,
          zIndex: 20,
          flipHorizontal: false,
          flipVertical: false,
        },
      },
      wasScaledToFit,
      scaleRatio,
    };
  }

  // Vertical stacked mode
  const gapMm = preset === 'fit_width' ? 12.0 : 16.0;
  if (cardW > printableW) {
    scaleRatio = printableW / cardW;
    cardW = printableW;
    cardH = cardW / aspect;
    wasScaledToFit = true;
  }
  const maxOneCardH = (printableH - gapMm) / 2;
  if (cardH > maxOneCardH) {
    const heightRatio = maxOneCardH / cardH;
    scaleRatio *= heightRatio;
    cardH = maxOneCardH;
    cardW = cardH * aspect;
    wasScaledToFit = true;
  }

  const rW = Math.round(cardW * 10) / 10;
  const rH = Math.round(cardH * 10) / 10;
  const totalH = rH * 2 + gapMm;
  const startX = Math.round(((pageW - rW) / 2) * 10) / 10;
  const startY = Math.round(Math.max(10, (pageH - totalH) / 2) * 10) / 10;

  return {
    cards: {
      front: {
        id: 'front',
        title: 'FRONT SIDE',
        marathiTitle: 'समोरची बाजू',
        hindiTitle: 'सामने की फोटो',
        x: startX,
        y: startY,
        width: rW,
        height: rH,
        rotation: 0,
        zIndex: 10,
        flipHorizontal: false,
        flipVertical: false,
      },
      back: {
        id: 'back',
        title: 'BACK SIDE',
        marathiTitle: 'मागील बाजू',
        hindiTitle: 'पीछे की फोटो',
        x: startX,
        y: Math.round((startY + rH + gapMm) * 10) / 10,
        width: rW,
        height: rH,
        rotation: 0,
        zIndex: 20,
        flipHorizontal: false,
        flipVertical: false,
      },
    },
    wasScaledToFit,
    scaleRatio,
  };
}

/**
 * Computes front & back card positions cleanly centered on A4 or US Letter.
 */
export function getArrangedCardStates(
  layoutType: IdPresetId | CardLayoutType | 'fitWidth' = 'fit_width',
  arrangement: CardLayoutArrangement = 'vertical',
  paperSize: PaperSizeType = 'a4',
  customSizeMm?: CustomCardSizeMm
): Record<'front' | 'back', EditableCardState> {
  return computeArrangedCardStates(layoutType, arrangement, paperSize, customSizeMm).cards;
}

/**
 * Computes default front and back card positions in millimeters for a given size preset.
 */
export function getDefaultCardStates(
  layoutType: IdPresetId | CardLayoutType = 'standard',
  paperSize: PaperSizeType = 'a4',
  customSizeMm?: CustomCardSizeMm
): Record<'front' | 'back', EditableCardState> {
  return computeArrangedCardStates(layoutType, 'vertical', paperSize, customSizeMm).cards;
}

/**
 * Safely loads user saved layout, paper size, unit, and custom dimensions from localStorage.
 */
export function loadSavedCardLayout(
  defaultPreset: IdPresetId | CardLayoutType | 'fitWidth' = 'fit_width'
): {
  cards: Record<'front' | 'back', EditableCardState>;
  options: CanvasEditorViewOptions;
  preset: IdPresetId;
  paperSize: PaperSizeType;
  unit: UnitType;
  customSizeMm: CustomCardSizeMm;
} {
  const fallbackPaper = detectDefaultPaperSize();
  const fallbackUnit = detectDefaultUnit();
  const fallbackPreset = normalizePresetId(defaultPreset);
  const fallbackCustom: CustomCardSizeMm = { widthMm: 85.6, heightMm: 54.0 };

  try {
    // Purge legacy v2 storage keys if present
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.removeItem('aadhaar_editor_layout_v2');
        localStorage.removeItem('aadhaar_editor_options_v2');
      } catch {}
    }

    const rawCards = localStorage.getItem(STORAGE_KEY_LAYOUT);
    const rawOpts = localStorage.getItem(STORAGE_KEY_OPTIONS);

    let options: CanvasEditorViewOptions = {
      ...DEFAULT_VIEW_OPTIONS,
      showCutGuides: false,
      showLabels: false,
    };
    let preset: IdPresetId = fallbackPreset;
    let paperSize: PaperSizeType = fallbackPaper;
    let unit: UnitType = fallbackUnit;
    let customSizeMm: CustomCardSizeMm = fallbackCustom;

    if (rawOpts) {
      const parsedOpts = JSON.parse(rawOpts);
      options = {
        ...DEFAULT_VIEW_OPTIONS,
        ...parsedOpts.options,
      };
      if (parsedOpts.defaultsVersion === 2) {
        if (parsedOpts.paperSize === 'a4' || parsedOpts.paperSize === 'letter') {
          paperSize = parsedOpts.paperSize;
        }
        if (parsedOpts.unit === 'mm' || parsedOpts.unit === 'in') {
          unit = parsedOpts.unit;
        }
      } else {
        paperSize = 'a4';
        unit = 'mm';
      }
      if (
        parsedOpts.customSizeMm &&
        typeof parsedOpts.customSizeMm.widthMm === 'number' &&
        typeof parsedOpts.customSizeMm.heightMm === 'number'
      ) {
        customSizeMm = parsedOpts.customSizeMm;
      }
      if (parsedOpts.preset) {
        preset = normalizePresetId(parsedOpts.preset);
      }
    }

    const defaults = getArrangedCardStates(preset, 'vertical', paperSize, customSizeMm);

    let cards = defaults;
    if (rawCards) {
      const parsed = JSON.parse(rawCards);
      const paper = PAPER_SIZES[paperSize] || PAPER_SIZES.a4;
      const isValidCard = (c: any) =>
        c &&
        typeof c.x === 'number' &&
        typeof c.y === 'number' &&
        typeof c.width === 'number' &&
        typeof c.height === 'number' &&
        isFinite(c.x) &&
        isFinite(c.y) &&
        isFinite(c.width) &&
        isFinite(c.height) &&
        c.width >= 20 &&
        c.height >= 20 &&
        c.width <= paper.widthMm &&
        c.height <= paper.heightMm &&
        c.x >= -10 &&
        c.y >= -10 &&
        c.x + c.width <= paper.widthMm + 10 &&
        c.y + c.height <= paper.heightMm + 10;

      if (isValidCard(parsed?.front) && isValidCard(parsed?.back)) {
        cards = {
          front: { ...defaults.front, ...parsed.front },
          back: { ...defaults.back, ...parsed.back },
        };
      }
    }

    return { cards, options, preset, paperSize, unit, customSizeMm };
  } catch (e) {
    console.warn('Failed to load saved layout from localStorage, using defaults', e);
    return {
      cards: getArrangedCardStates(fallbackPreset, 'vertical', fallbackPaper, fallbackCustom),
      options: DEFAULT_VIEW_OPTIONS,
      preset: fallbackPreset,
      paperSize: fallbackPaper,
      unit: fallbackUnit,
      customSizeMm: fallbackCustom,
    };
  }
}

/**
 * Safely saves user layout, view options, paper size, unit, and custom dimensions to localStorage.
 */
export function saveCardLayoutToStorage(
  cards: Record<'front' | 'back', EditableCardState>,
  options: CanvasEditorViewOptions,
  preset: IdPresetId | CardLayoutType | 'fitWidth' | 'custom',
  paperSize: PaperSizeType = 'a4',
  unit: UnitType = 'mm',
  customSizeMm?: CustomCardSizeMm
): void {
  try {
    localStorage.setItem(STORAGE_KEY_LAYOUT, JSON.stringify(cards));
    localStorage.setItem(
      STORAGE_KEY_OPTIONS,
      JSON.stringify({
        options,
        preset: normalizePresetId(preset),
        paperSize,
        unit,
        customSizeMm,
        defaultsVersion: 2,
      })
    );
  } catch (e) {
    console.warn('Failed to persist layout to localStorage', e);
  }
}

/**
 * Prepares an image for jsPDF export:
 * - Applies flips (horizontal / vertical)
 * - Limits maximum pixel dimension to maxPixel (default 2400) to protect memory on mobile WebViews
 * - Preserves object-fit: contain aspect ratio
 */
export async function prepareCardImageForPdf(
  imgData: string,
  slotWidthMm: number,
  slotHeightMm: number,
  flipH = false,
  flipV = false,
  maxPixel = 2400
): Promise<{ dataUrl: string; widthMm: number; heightMm: number; renderWidthMm: number; renderHeightMm: number; offsetX: number; offsetY: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = (e) => reject(e);
    el.src = imgData;
  });

  const imgAspect = img.width / img.height;
  const slotAspect = slotWidthMm / slotHeightMm;

  let renderW = slotWidthMm;
  let renderH = slotHeightMm;

  if (imgAspect > slotAspect) {
    renderW = slotWidthMm;
    renderH = slotWidthMm / imgAspect;
  } else {
    renderH = slotHeightMm;
    renderW = slotHeightMm * imgAspect;
  }

  const offsetX = (slotWidthMm - renderW) / 2;
  const offsetY = (slotHeightMm - renderH) / 2;

  // If flipped or needs downscaling for mobile memory safety:
  const dpr = 11.811; // 300 DPI
  let canvasW = Math.round(renderW * dpr);
  let canvasH = Math.round(renderH * dpr);

  if (canvasW > maxPixel || canvasH > maxPixel) {
    const ratio = Math.min(maxPixel / canvasW, maxPixel / canvasH);
    canvasW = Math.round(canvasW * ratio);
    canvasH = Math.round(canvasH * ratio);
  }

  if (flipH || flipV || img.width > maxPixel || img.height > maxPixel) {
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img, -canvasW / 2, -canvasH / 2, canvasW, canvasH);
      ctx.restore();
      return {
        dataUrl: canvas.toDataURL('image/jpeg', 0.95),
        widthMm: slotWidthMm,
        heightMm: slotHeightMm,
        renderWidthMm: renderW,
        renderHeightMm: renderH,
        offsetX,
        offsetY,
      };
    }
  }

  return {
    dataUrl: imgData,
    widthMm: slotWidthMm,
    heightMm: slotHeightMm,
    renderWidthMm: renderW,
    renderHeightMm: renderH,
    offsetX,
    offsetY,
  };
}

export interface RenderedPdfCardResult {
  dataUrl: string;
  format: 'JPEG' | 'PNG';
  x: number;
  y: number;
  width: number;
  height: number;
  corners: Array<{ x: number; y: number }>;
}

/**
 * Prepares and renders a card for jsPDF export with:
 * - Exact millimeter dimensions and positioning
 * - Object-fit: contain
 * - Flips (horizontal / vertical)
 * - Canvas rotation to guarantee 100% accurate rendering in jsPDF across all mobile browsers
 * - 300 DPI sharpness with maxPixel capping to protect device memory
 */
export async function renderCardForPdf(
  card: EditableCardState,
  imgData: string,
  maxPixel = 2400,
  jpegQuality = 0.95
): Promise<RenderedPdfCardResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = (e) => reject(e);
    el.src = imgData;
  });

  const slotW = card.width;
  const slotH = card.height;
  const imgAspect = img.width / img.height;
  const slotAspect = slotW / slotH;

  let renderW = slotW;
  let renderH = slotH;

  if (imgAspect > slotAspect) {
    renderW = slotW;
    renderH = slotW / imgAspect;
  } else {
    renderH = slotH;
    renderW = slotH * imgAspect;
  }

  const dpr = 11.811; // 300 DPI (300 dots / 25.4 mm)
  let canvasW = Math.round(slotW * dpr);
  let canvasH = Math.round(slotH * dpr);

  if (canvasW > maxPixel || canvasH > maxPixel) {
    const ratio = Math.min(maxPixel / canvasW, maxPixel / canvasH);
    canvasW = Math.round(canvasW * ratio);
    canvasH = Math.round(canvasH * ratio);
  }

  const drawW = Math.round(renderW * (canvasW / slotW));
  const drawH = Math.round(renderH * (canvasH / slotH));
  const drawX = Math.round((canvasW - drawW) / 2);
  const drawY = Math.round((canvasH - drawH) / 2);

  const cx = card.x + card.width / 2;
  const cy = card.y + card.height / 2;
  const normRotation = ((card.rotation % 360) + 360) % 360;

  const corners = calculateRotatedCardCorners(cx, cy, card.width, card.height, normRotation);

  if (normRotation === 0 && !card.flipHorizontal && !card.flipVertical) {
    // Fast path for non-rotated, non-flipped cards
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasW, canvasH);
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      return {
        dataUrl: canvas.toDataURL('image/jpeg', jpegQuality),
        format: 'JPEG',
        x: card.x,
        y: card.y,
        width: card.width,
        height: card.height,
        corners,
      };
    }
  }

  // If rotated or flipped: rotate precisely on high-DPI canvas
  const rad = (normRotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));

  const rotCanvasW = Math.ceil(canvasW * cos + canvasH * sin);
  const rotCanvasH = Math.ceil(canvasW * sin + canvasH * cos);

  const canvas = document.createElement('canvas');
  canvas.width = rotCanvasW;
  canvas.height = rotCanvasH;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.save();
    ctx.translate(rotCanvasW / 2, rotCanvasH / 2);
    ctx.rotate(rad);
    ctx.scale(card.flipHorizontal ? -1 : 1, card.flipVertical ? -1 : 1);

    // Card white background inside the card slot
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-canvasW / 2, -canvasH / 2, canvasW, canvasH);

    // Draw contained card image
    ctx.drawImage(img, -canvasW / 2 + drawX, -canvasH / 2 + drawY, drawW, drawH);
    ctx.restore();

    const boxWidthMm = card.width * cos + card.height * sin;
    const boxHeightMm = card.width * sin + card.height * cos;
    const boxX = cx - boxWidthMm / 2;
    const boxY = cy - boxHeightMm / 2;

    return {
      dataUrl: canvas.toDataURL('image/jpeg', jpegQuality),
      format: 'JPEG',
      x: boxX,
      y: boxY,
      width: boxWidthMm,
      height: boxHeightMm,
      corners,
    };
  }

  return {
    dataUrl: imgData,
    format: 'JPEG',
    x: card.x,
    y: card.y,
    width: card.width,
    height: card.height,
    corners,
  };
}

/**
 * Renders the entire A4 sheet with cards, cut guides, and labels directly into an A4 JPEG data URL.
 */
export async function renderA4PageToJpg(
  cards: Record<'front' | 'back', EditableCardState>,
  frontImage: string | null,
  backImage: string | null,
  options: CanvasEditorViewOptions,
  qualityLevel: 'high' | 'standard' | 'compressed' | 'ultra_compressed' = 'high',
  language = 'mr',
  paperSize: PaperSizeType = 'a4'
): Promise<string> {
  // Quality & DPI mapping:
  // - high: 300 DPI -> dpr = 11.811 -> A4: 2480 x 3508 px, Letter: 2550 x 3300 px
  // - standard: 150 DPI -> dpr = 5.905
  // - compressed: 100 DPI -> dpr = 3.937
  // - ultra_compressed: 72 DPI -> dpr = 2.8
  let dpr = 11.811;
  let jpegQuality = 0.94;
  if (qualityLevel === 'ultra_compressed') {
    dpr = 2.8;
    jpegQuality = 0.52;
  } else if (qualityLevel === 'compressed') {
    dpr = 3.937;
    jpegQuality = 0.68;
  } else if (qualityLevel === 'standard') {
    dpr = 5.905;
    jpegQuality = 0.82;
  }

  const paper = PAPER_SIZES[paperSize] || PAPER_SIZES.a4;
  const canvasW = Math.round(paper.widthMm * dpr);
  const canvasH = Math.round(paper.heightMm * dpr);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Crisp white A4 paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Sort cards by zIndex
  const sortedIds: Array<'front' | 'back'> = ['front', 'back'].sort(
    (a, b) => cards[a as 'front' | 'back'].zIndex - cards[b as 'front' | 'back'].zIndex
  ) as Array<'front' | 'back'>;

  for (const side of sortedIds) {
    const card = cards[side];
    const imgData = side === 'front' ? frontImage : backImage;
    if (!imgData) continue;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (!imgData.startsWith('data:') && !imgData.startsWith('blob:')) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = (e) => reject(e);
      el.src = imgData;
    });

    const cardXPx = card.x * dpr;
    const cardYPx = card.y * dpr;
    const cardWPx = card.width * dpr;
    const cardHPx = card.height * dpr;

    ctx.save();
    ctx.translate(cardXPx + cardWPx / 2, cardYPx + cardHPx / 2);
    ctx.rotate((((card.rotation % 360) + 360) % 360 * Math.PI) / 180);
    ctx.scale(card.flipHorizontal ? -1 : 1, card.flipVertical ? -1 : 1);

    // Card white background inside the card slot
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-cardWPx / 2, -cardHPx / 2, cardWPx, cardHPx);

    // Object-fit: contain
    const imgAspect = img.width / img.height;
    const slotAspect = card.width / card.height;
    let renderW = cardWPx;
    let renderH = cardHPx;
    if (imgAspect > slotAspect) {
      renderW = cardWPx;
      renderH = cardWPx / imgAspect;
    } else {
      renderH = cardHPx;
      renderW = cardHPx * imgAspect;
    }
    const drawX = -renderW / 2;
    const drawY = -renderH / 2;

    ctx.drawImage(img, drawX, drawY, renderW, renderH);

    // Thin 0.5px Light Gray Cut Border + Corner Cut Marks if enabled
    if (options.showCutGuides) {
      const x0 = -cardWPx / 2;
      const y0 = -cardHPx / 2;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(1, 0.18 * dpr);
      ctx.strokeRect(x0, y0, cardWPx, cardHPx);

      // L-shaped corner scissor cut marks (3mm arms)
      const arm = 3.2 * dpr;
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = Math.max(1.2, 0.25 * dpr);
      ctx.beginPath();
      // Top-left
      ctx.moveTo(x0, y0 + arm);
      ctx.lineTo(x0, y0);
      ctx.lineTo(x0 + arm, y0);
      // Top-right
      ctx.moveTo(x0 + cardWPx - arm, y0);
      ctx.lineTo(x0 + cardWPx, y0);
      ctx.lineTo(x0 + cardWPx, y0 + arm);
      // Bottom-right
      ctx.moveTo(x0 + cardWPx, y0 + cardHPx - arm);
      ctx.lineTo(x0 + cardWPx, y0 + cardHPx);
      ctx.lineTo(x0 + cardWPx - arm, y0 + cardHPx);
      // Bottom-left
      ctx.moveTo(x0 + arm, y0 + cardHPx);
      ctx.lineTo(x0, y0 + cardHPx);
      ctx.lineTo(x0, y0 + cardHPx - arm);
      ctx.stroke();
    }

    ctx.restore();

    // Labels if enabled
    if (options.showLabels) {
      const normRot = ((card.rotation % 360) + 360) % 360;
      if (normRot === 0) {
        const titleText = side === 'front'
          ? (language === 'mr' ? 'FRONT SIDE (समोरची बाजू)' : language === 'hi' ? 'FRONT SIDE (सामने का भाग)' : 'FRONT SIDE')
          : (language === 'mr' ? 'BACK SIDE (मागील बाजू)' : language === 'hi' ? 'BACK SIDE (पीछे का भाग)' : 'BACK SIDE');
        ctx.font = `bold ${Math.round(3.8 * dpr)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Devanagari", sans-serif`;
        ctx.fillStyle = '#64748b';
        ctx.textBaseline = 'bottom';
        ctx.fillText(titleText, cardXPx, cardYPx - 1.5 * dpr);
      }
    }
  }

  return canvas.toDataURL('image/jpeg', jpegQuality);
}

/**
 * Calculates top-left coordinate for jsPDF addImage to rotate around center (cx, cy)
 */
export function calculateRotatedTopLeft(
  cx: number,
  cy: number,
  width: number,
  height: number,
  rotationDeg: number
): { x: number; y: number } {
  const rad = ((rotationDeg % 360) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const x = cx - (width / 2) * cos + (height / 2) * sin;
  const y = cy - (width / 2) * sin - (height / 2) * cos;

  return { x, y };
}

/**
 * Calculates the 4 rotated corner coordinates in mm for drawing dashed cut guides
 */
export function calculateRotatedCardCorners(
  cx: number,
  cy: number,
  width: number,
  height: number,
  rotationDeg: number
): Array<{ x: number; y: number }> {
  const rad = ((rotationDeg % 360) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const halfW = width / 2;
  const halfH = height / 2;

  const localCorners = [
    { x: -halfW, y: -halfH },
    { x: halfW, y: -halfH },
    { x: halfW, y: halfH },
    { x: -halfW, y: halfH },
  ];

  return localCorners.map((pt) => ({
    x: cx + pt.x * cos - pt.y * sin,
    y: cy + pt.x * sin + pt.y * cos,
  }));
}

/**
 * Creates a high-resolution canvas image of bilingual (English + Devanagari) label.
 * This completely avoids jsPDF encoding issues with Devanagari Marathi text.
 */
export function createBilingualLabelImage(
  englishText: string,
  marathiText: string,
  widthMm: number,
  heightMm: number
): string {
  const dpr = 3; // 3x supersampling for razor sharp 300+ DPI PDF export
  const canvasWidth = Math.max(100, Math.round(widthMm * 10 * dpr));
  const canvasHeight = Math.max(20, Math.round(heightMm * 10 * dpr));

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  // Modern styling: subtle uppercase label
  const fontSize = Math.round(heightMm * 2.2 * dpr);
  ctx.font = `bold ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Devanagari", sans-serif`;
  ctx.fillStyle = '#64748b'; // Slate 500
  ctx.textBaseline = 'middle';

  const fullText = `${englishText} (${marathiText})`;
  ctx.fillText(fullText, 0, canvasHeight / 2);

  return canvas.toDataURL('image/png');
}


