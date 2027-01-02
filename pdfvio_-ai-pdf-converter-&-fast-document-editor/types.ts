
export enum ToolCategory {
  CONVERT = 'convert',
  ORGANIZE = 'organize',
  SECURITY = 'security',
  OPTIMIZE = 'optimize',
  EDIT = 'edit'
}

export interface PDFTool {
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  icon: string;
  path: string;
  color: string;
  isNew?: boolean;
  isPopular?: boolean;
  hidden?: boolean;
}

export interface ProcessingState {
  status: 'idle' | 'loading' | 'processing' | 'success' | 'error';
  progress: number;
  message?: string;
  resultUrl?: string;
  resultFileName?: string;
}

export interface AndroidBridgeInterface {
  openDocumentScanner?: () => void;
  startDocumentScan?: () => void;
  startScan?: () => void;
  openIdCardCamera?: (side: string) => void;
  shareFile?: (base64Data: string, fileName: string) => void;
  downloadFile?: (base64Data: string, fileName: string, mimeType?: string) => void;
  startChunkedDownload?: (transferId: string, fileName: string, mimeType: string, totalChunks: number) => void;
  appendDownloadChunk?: (transferId: string, chunkIndex: number, chunkData: string) => void;
  finishChunkedDownload?: (transferId: string) => void;
  openSavedFile?: (savedPath: string, mimeType: string) => void;
  shareSavedFile?: (savedPath: string, mimeType: string) => void;
  showInterstitialAd?: (adUnitId?: string) => void;
  showInterstitialForDownload?: (adUnitId?: string) => void;
  showInterstitialAdForDownload?: (adUnitId?: string) => void;
  showDownloadSuccessAd?: (anchorJsonOrKey?: string) => void;
  showDownloadSuccessAdWithAnchor?: (anchorJson: string) => void;
  positionAdAtAnchor?: (containerId: string, anchorJson: string) => void;
  hideDownloadSuccessAd?: () => void;
  showNativeAd?: (placement?: string) => void;
  onDownloadSuccess?: () => void;
  showAd?: (adUnitId?: string) => void;
  showInterstitial?: (adUnitId?: string) => void;
  showBannerAd?: (adUnitIdOrPage?: string, optionalPage?: string) => void;
  refreshBannerAd?: (adUnitIdOrPage?: string, optionalPage?: string) => void;
  hideBannerAd?: () => void;
  [key: string]: unknown;
}

declare global {
  interface Window {
    Android?: AndroidBridgeInterface;
    AndroidBridge?: AndroidBridgeInterface;
    AndroidShare?: AndroidBridgeInterface;
    onInterstitialClosedForDownload?: (success?: boolean) => void;
    onFileSaved?: (savedPath: string, fileName: string, mimeType: string) => void;
    onFileDownloadComplete?: (success: boolean, messageOrFileName?: string) => void;
  }
}
