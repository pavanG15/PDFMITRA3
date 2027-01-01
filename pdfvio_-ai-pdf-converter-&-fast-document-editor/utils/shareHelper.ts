/**
 * Universal Android WebView Bridge & Web Share Helper
 * Converts generated PDF/JPG files to Base64 strings and invokes
 * AndroidBridge.shareFile(base64Data, fileName) for native Android sharing.
 */

/**
 * Universal Android WebView Bridge & Web Share Helper
 * Converts generated PDF/JPG files to Base64 strings and invokes
 * AndroidBridge.shareFile(base64Data, fileName) for native Android sharing,
 * communicates with native AdMob banner/interstitial ads, and delegates file downloads
 * to universalDownload.
 */

import { universalDownload, inferMimeTypeFromExtension } from './universalDownload';
import { isPremiumUser } from './billing';
import { AndroidBridgeInterface } from '../types';
export type { AndroidBridgeInterface };

export interface AnchorPositionData {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  physicalX: number;
  physicalY: number;
  physicalWidth: number;
  physicalHeight: number;
  scrollX: number;
  scrollY: number;
  dpr: number;
}

/**
 * Returns the primary native Android WebView bridge object if present
 */
export function getAndroidBridge(): AndroidBridgeInterface | undefined {
  if (typeof window === 'undefined') return undefined;
  if (typeof window.AndroidBridge === 'object' && window.AndroidBridge !== null) {
    return window.AndroidBridge;
  }
  if (typeof window.Android === 'object' && window.Android !== null) {
    return window.Android;
  }
  if (typeof window.AndroidShare === 'object' && window.AndroidShare !== null) {
    return window.AndroidShare;
  }
  return undefined;
}

/**
 * Detects the native bridge providing file download methods (downloadFile, chunked transfer)
 */
export function getNativeDownloadBridge(): AndroidBridgeInterface | undefined {
  if (typeof window === 'undefined') return undefined;
  const candidates = [window.Android, window.AndroidBridge, window.AndroidShare];
  for (const c of candidates) {
    if (c && (typeof c.downloadFile === 'function' || typeof c.startChunkedDownload === 'function')) {
      return c;
    }
  }
  return undefined;
}

/**
 * Detects the native bridge providing file share methods (shareFile)
 */
export function getNativeShareBridge(): AndroidBridgeInterface | undefined {
  if (typeof window === 'undefined') return undefined;
  const candidates = [window.AndroidShare, window.AndroidBridge, window.Android];
  for (const c of candidates) {
    if (c && typeof c.shareFile === 'function') {
      return c;
    }
  }
  return undefined;
}

/**
 * Detects the native bridge providing banner ad methods (showBannerAd, refreshBannerAd)
 */
export function getNativeBannerBridge(): AndroidBridgeInterface | undefined {
  if (typeof window === 'undefined') return undefined;
  const candidates = [window.AndroidBridge, window.Android, window.AndroidShare];
  for (const c of candidates) {
    if (c && (typeof c.showBannerAd === 'function' || typeof c.refreshBannerAd === 'function')) {
      return c;
    }
  }
  return undefined;
}

/**
 * Checks whether the native Android / AndroidBridge is present in the current runtime environment
 */
export function isAndroidBridgeAvailable(): boolean {
  return Boolean(getAndroidBridge());
}

export const REAL_ADMOB_BANNER_ID = 'ca-app-pub-7241214653338270/4992043548';
export const REAL_ADMOB_INTERSTITIAL_ID = 'ca-app-pub-7241214653338270/8739716866';

/**
 * Checks whether the native bridge provides banner ad controls
 */
export function hasNativeBannerSupport(): boolean {
  return Boolean(getNativeBannerBridge());
}

/**
 * Triggers Banner Ad to display/refresh via AndroidBridge.showBannerAd(adUnitId, page)
 * or AndroidBridge.refreshBannerAd(adUnitId, page) on component mount or route navigation.
 * Defaults to the production Banner Ad Unit ID: ca-app-pub-7241214653338270/4992043548
 */
export function showBannerAd(adUnitId: string = REAL_ADMOB_BANNER_ID, page?: string): boolean {
  if (isPremiumUser()) return false;
  try {
    const bridge = getNativeBannerBridge();
    if (bridge) {
      console.log(`[ADS] showBannerAd() invoked with unit ID: ${adUnitId}`);
      if (typeof bridge.refreshBannerAd === 'function') {
        bridge.refreshBannerAd(adUnitId, page || '');
        return true;
      }
      if (typeof bridge.showBannerAd === 'function') {
        bridge.showBannerAd(adUnitId, page || '');
        return true;
      }
      return false;
    }
    return false;
  } catch (err) {
    console.error('[ADS] Banner request failed from web bridge', err);
    return false;
  }
}

/**
 * Hides Banner Ad via native bridge hideBannerAd()
 */
export function hideBannerAd(): boolean {
  try {
    const bridge = getNativeBannerBridge();
    if (bridge && typeof bridge.hideBannerAd === 'function') {
      console.log('[ADS] Invoking native hideBannerAd()');
      bridge.hideBannerAd();
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[ADS] Error calling hideBannerAd:', err);
    return false;
  }
}

export const ADMOB_CONFIG = {
  bannerUnitId: REAL_ADMOB_BANNER_ID,
  bannerUnitName: 'Bannerpdf',
  interstitialUnitId: REAL_ADMOB_INTERSTITIAL_ID,
  rewardedUnitId: 'ca-app-pub-3940256099942544/5224354917',
  appOpenUnitId: 'ca-app-pub-3940256099942544/9257395921',
};

export const ADMOB_TEST_CONFIG = ADMOB_CONFIG;

/**
 * Renders a simulated AdMob Test Interstitial Ad modal in browser preview
 * so developers and users can verify the ad flow and see test IDs in action.
 */
export function showSimulatedInterstitialAd(
  onClose?: () => void,
  adUnitId: string = REAL_ADMOB_INTERSTITIAL_ID
): void {
  if (isPremiumUser()) {
    onClose?.();
    return;
  }
  // If running inside Android WebView app, pass REAL_ADMOB_INTERSTITIAL_ID to window.AndroidBridge
  if (isAndroidBridgeAvailable()) {
    console.log(`[AndroidBridge] Passing REAL_ADMOB_INTERSTITIAL_ID to window.AndroidBridge from showSimulatedInterstitialAd: ${adUnitId}`);
    triggerInterstitialAd(adUnitId);
    onClose?.();
    return;
  }

  if (typeof document === 'undefined') return;
  // If an ad is already showing, don't duplicate
  if (document.getElementById('admob-simulated-interstitial')) return;

  const overlay = document.createElement('div');
  overlay.id = 'admob-simulated-interstitial';
  overlay.className = 'fixed inset-0 z-[999999] bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-in fade-in duration-200';
  
  let countdown = 2;

  overlay.innerHTML = `
    <div class="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col animate-in zoom-in-95 duration-200">
      <!-- Google AdMob Interstitial Header -->
      <div class="bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b border-slate-800">
        <div class="flex items-center gap-2">
          <span class="bg-amber-500 text-slate-950 text-[10px] font-black uppercase px-2 py-0.5 rounded shadow-xs">
            ADMOB
          </span>
          <span class="text-xs font-bold text-slate-300">
            Google AdMob Interstitial
          </span>
        </div>
        <button id="admob-close-btn" class="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center text-xs font-bold transition-all disabled:opacity-40" disabled title="Close Ad">
          <span id="admob-timer-count">${countdown}s</span>
        </button>
      </div>

      <!-- Ad Content Creative -->
      <div class="p-6 flex flex-col items-center text-center bg-gradient-to-b from-blue-50/50 to-white dark:from-slate-900 dark:to-slate-950">
        <div class="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center text-2xl shadow-lg shadow-blue-500/30 mb-4">
          <i class="fas fa-file-pdf"></i>
        </div>
        <h3 class="text-lg font-black text-slate-900 dark:text-white mb-1">
          ID Card in 1 Page Pro
        </h3>
        <p class="text-xs text-slate-500 dark:text-slate-400 mb-4 max-w-xs">
          High-resolution 300 DPI A4 Aadhaar Card Merge, instant conversion, & offline local file security.
        </p>

        <!-- Ad Unit ID Info Box -->
        <div class="w-full bg-slate-100 dark:bg-slate-800/80 rounded-xl p-3 border border-slate-200 dark:border-slate-700 text-left text-[11px] font-mono space-y-1 mb-5">
          <div class="flex items-center justify-between text-slate-500 dark:text-slate-400 font-sans text-[10px] font-bold uppercase">
            <span>Interstitial Ad Unit ID</span>
            <span class="text-emerald-600 dark:text-emerald-400">CONFIGURED</span>
          </div>
          <div class="text-slate-800 dark:text-slate-200 text-[10px] font-bold break-all select-all">
            ${adUnitId}
          </div>
        </div>

        <button id="admob-dismiss-btn" class="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 disabled:opacity-50" disabled>
          Continue to Download (${countdown}s)
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const closeBtn = overlay.querySelector('#admob-close-btn') as HTMLButtonElement;
  const dismissBtn = overlay.querySelector('#admob-dismiss-btn') as HTMLButtonElement;
  const timerCount = overlay.querySelector('#admob-timer-count') as HTMLElement;

  const dismiss = () => {
    try {
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      onClose?.();
    } catch {}
  };

  const timer = setInterval(() => {
    countdown -= 1;
    if (countdown <= 0) {
      clearInterval(timer);
      if (closeBtn) {
        closeBtn.disabled = false;
        closeBtn.innerHTML = '<i class="fas fa-xmark"></i>';
      }
      if (dismissBtn) {
        dismissBtn.disabled = false;
        dismissBtn.innerText = 'Continue to Download';
      }
    } else {
      if (timerCount) timerCount.innerText = `${countdown}s`;
      if (dismissBtn) dismissBtn.innerText = `Continue to Download (${countdown}s)`;
    }
  }, 1000);

  closeBtn?.addEventListener('click', dismiss);
  dismissBtn?.addEventListener('click', dismiss);
}

// Unified global guard so interstitial ads can NEVER fire continuously or back-to-back
const INTERSTITIAL_COOLDOWN_MS = 15000;
let lastInterstitialTimestamp = 0;

/**
 * Checks whether an interstitial ad was recently fired within the cooldown window.
 */
export function wasInterstitialRecentlyFired(cooldownMs: number = INTERSTITIAL_COOLDOWN_MS): boolean {
  return Date.now() - lastInterstitialTimestamp < cooldownMs;
}

/**
 * Triggers an Interstitial Ad via AndroidBridge.showInterstitialAd() at most once per cooldown window.
 * Passes REAL_ADMOB_INTERSTITIAL_ID to AndroidBridge.
 */
export function triggerInterstitialAd(adUnitId: string = REAL_ADMOB_INTERSTITIAL_ID): boolean {
  if (isPremiumUser()) return false;
  try {
    const now = Date.now();
    if (now - lastInterstitialTimestamp < INTERSTITIAL_COOLDOWN_MS) {
      console.log('[ADS] Duplicate interstitial suppressed (cooldown active)');
      return false;
    }

    const bridge = getAndroidBridge();
    if (bridge) {
      if (typeof bridge.showInterstitialForDownload === 'function') {
        lastInterstitialTimestamp = now;
        console.log(`[NativeBridge] Invoking showInterstitialForDownload('${adUnitId}')`);
        bridge.showInterstitialForDownload(adUnitId);
        return true;
      }
      if (typeof bridge.showInterstitialAdForDownload === 'function') {
        lastInterstitialTimestamp = now;
        console.log(`[NativeBridge] Invoking showInterstitialAdForDownload('${adUnitId}')`);
        bridge.showInterstitialAdForDownload(adUnitId);
        return true;
      }
      if (typeof bridge.showInterstitialAd === 'function') {
        lastInterstitialTimestamp = now;
        console.log(`[NativeBridge] Invoking showInterstitialAd('${adUnitId}')`);
        bridge.showInterstitialAd(adUnitId);
        return true;
      }
      if (typeof bridge.showInterstitial === 'function') {
        lastInterstitialTimestamp = now;
        console.log(`[NativeBridge] Invoking showInterstitial('${adUnitId}')`);
        bridge.showInterstitial(adUnitId);
        return true;
      }
      if (typeof bridge.showAd === 'function') {
        lastInterstitialTimestamp = now;
        console.log(`[NativeBridge] Invoking showAd('${adUnitId}')`);
        bridge.showAd(adUnitId);
        return true;
      }
    }

    // In browser preview outside WebView, only simulate interstitial ad if debug mode is active
    const isDebug =
      typeof window !== 'undefined' &&
      (() => {
        try {
          const params = new URLSearchParams(window.location.search);
          return (
            params.get('debugAds') === 'true' ||
            params.get('debug_ads') === 'true' ||
            localStorage.getItem('debug_ads') === 'true'
          );
        } catch {
          return false;
        }
      })();

    if (isDebug) {
      lastInterstitialTimestamp = now;
      console.log(`[ADS] Simulating AdMob Interstitial for debug preview: ${adUnitId}`);
      showSimulatedInterstitialAd(undefined, adUnitId);
      return true;
    }

    return false;
  } catch (err) {
    console.warn('[ADS] Error calling showInterstitialAd:', err);
    return false;
  }
}

/**
 * Single real function that performs the programmatic browser file download
 */
export function triggerBrowserDownload(fileUrl: string, fileName: string = 'document.pdf'): void {
  try {
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        if (document.body.contains(link)) {
          document.body.removeChild(link);
        }
      } catch {}
    }, 200);
  } catch (err) {
    console.error('Error triggering download:', err);
    window.open(fileUrl, '_blank');
  }
}

// Module-level guard flag to prevent duplicate rapid clicks while a download is in-flight
let isDownloadFlowActive = false;

/**
 * Returns whether a download action is currently in-flight
 */
export function isDownloadInProgress(): boolean {
  return isDownloadFlowActive;
}

// Set to deduplicate completed download ad triggers across renders and repeated downloads
const triggeredDownloadSuccessKeys = new Set<string>();

/**
 * Checks whether a download success ad has already been triggered for this key or cooldown window.
 */
export function hasDownloadSuccessAdFired(downloadKey?: string): boolean {
  if (downloadKey && triggeredDownloadSuccessKeys.has(downloadKey.trim())) {
    return true;
  }
  return wasInterstitialRecentlyFired();
}

/**
 * Requests/shows a native AdMob interstitial ad STRICTLY ONCE upon successful download completion.
 * Never called before or during download. Never called on failure or cancellation.
 * Shares the global interstitial cooldown so one successful download = at most one interstitial ad.
 */
export function triggerDownloadSuccessAd(
  downloadKey?: string,
  adUnitId: string = REAL_ADMOB_INTERSTITIAL_ID
): boolean {
  if (isPremiumUser()) return false;
  const now = Date.now();
  const normalizedKey = downloadKey?.trim() || `download_success_${Math.floor(now / 15000)}`;

  // Strict single-fire deduplication:
  // 1. If this exact download action has already requested an ad, never trigger again
  if (triggeredDownloadSuccessKeys.has(normalizedKey)) {
    console.log(`[ADS] Download success ad already fired for key "${normalizedKey}", skipping`);
    return false;
  }
  // 2. Shared global interstitial cooldown prevents back-to-back or looping interstitials
  if (now - lastInterstitialTimestamp < INTERSTITIAL_COOLDOWN_MS) {
    console.log('[ADS] Download success ad suppressed (interstitial cooldown active)');
    return false;
  }

  triggeredDownloadSuccessKeys.add(normalizedKey);
  lastInterstitialTimestamp = now;

  console.log('[ADS] Download success ad requested (once)');

  if (isAndroidBridgeAvailable()) {
    console.log('[ADS] AndroidBridge available');
    try {
      const bridge = window.AndroidBridge as AndroidBridgeInterface | undefined;
      let nativeInvoked = false;

      if (typeof bridge?.showInterstitialAdForDownload === 'function') {
        bridge.showInterstitialAdForDownload(adUnitId);
        nativeInvoked = true;
      } else if (typeof bridge?.showInterstitialAd === 'function') {
        bridge.showInterstitialAd(adUnitId);
        nativeInvoked = true;
      } else if (typeof bridge?.showDownloadSuccessAd === 'function') {
        bridge.showDownloadSuccessAd(adUnitId);
        nativeInvoked = true;
      } else if (typeof bridge?.showInterstitial === 'function') {
        bridge.showInterstitial(adUnitId);
        nativeInvoked = true;
      } else if (typeof bridge?.showAd === 'function') {
        bridge.showAd(adUnitId);
        nativeInvoked = true;
      } else if (typeof bridge?.onDownloadSuccess === 'function') {
        bridge.onDownloadSuccess();
        nativeInvoked = true;
      }

      console.log('[ADS] Native interstitial request sent (single fire)');
      return nativeInvoked;
    } catch (err) {
      console.error('[ADS] Failed to request native ad on bridge:', err);
      return false;
    }
  } else {
    console.log('[ADS] AndroidBridge unavailable');
    return false;
  }
}

/**
 * Reusable Non-Blocking Download Coordinator:
 * 1. Checks duplicate protection (ignores rapid multi-clicks while action is in-flight).
 * 2. Starts the existing file download process immediately (NO interstitial, NO waiting).
 * 3. On successful download completion:
 *    - Logs [DOWNLOAD] Download completed
 *    - Requests native AdMob ad via AndroidBridge in the success area
 * 4. On failure:
 *    - Logs [DOWNLOAD] Download failed
 *    - Does NOT request any ad
 */
export async function executeDownloadWithAd(
  downloadAction: () => Promise<void> | void,
  options?: {
    downloadKey?: string;
    interstitialAdUnitId?: string;
    onStateChange?: (state: 'idle' | 'downloading') => void;
  }
): Promise<boolean> {
  // 1. DUPLICATE PROTECTION: check whether download action is already processing
  if (isDownloadFlowActive) {
    console.log('[DOWNLOAD] duplicate click ignored');
    return false;
  }

  isDownloadFlowActive = true;
  options?.onStateChange?.('downloading');
  console.log('[DOWNLOAD] Download started');

  const cleanup = () => {
    isDownloadFlowActive = false;
    options?.onStateChange?.('idle');
  };

  try {
    // 2. RUN EXISTING FILE DOWNLOAD IMMEDIATELY (no delay, no blocking)
    await downloadAction();

    // 3. FILE DOWNLOAD COMPLETED SUCCESSFULLY
    console.log('[DOWNLOAD] Download completed');
    cleanup();

    // 4. REQUEST NATIVE INTERSTITIAL AD STRICTLY ONCE AFTER ACTUAL SUCCESS
    triggerDownloadSuccessAd(options?.downloadKey, options?.interstitialAdUnitId);
    return true;
  } catch (downloadErr) {
    // 5. FILE DOWNLOAD FAILED: DO NOT TRIGGER AD
    console.log('[DOWNLOAD] Download failed');
    console.error('[DOWNLOAD] download error:', downloadErr);
    cleanup();
    throw downloadErr;
  }
}

export function inferMimeTypeFromFileName(fileName: string = 'document.pdf'): string {
  return inferMimeTypeFromExtension(fileName);
}

/**
 * Saves a Blob or URL universally via Android WebView bridge (`universalDownload`)
 * or standard browser download fallback.
 */
export async function saveFileViaWebViewOrBrowser(
  fileUrl: string,
  fileName: string = 'document.pdf',
  options?: {
    blob?: Blob;
    mimeType?: string;
  }
): Promise<void> {
  const mimeType = options?.mimeType || options?.blob?.type || inferMimeTypeFromFileName(fileName);
  const ok = await universalDownload(options?.blob || fileUrl, fileName, mimeType);
  if (!ok) {
    throw new Error(`Failed to download ${fileName}`);
  }
}

/**
 * Initiates file download immediately, and passes REAL_ADMOB_INTERSTITIAL_ID
 * to window.AndroidBridge when running inside the Android WebView app.
 * Inside Android WebView with native downloadFile support, converts Blob/URL
 * to Base64 and invokes window.Android.downloadFile(base64Data, fileName, mimeType)
 * instead of relying on <a download="blob:..."> (which fails in Android WebView).
 */
export async function downloadFileWithAd(
  fileUrl: string,
  fileName: string = 'document.pdf',
  options?: {
    onStateChange?: (state: 'idle' | 'downloading') => void;
    interstitialAdUnitId?: string;
    blob?: Blob;
    mimeType?: string;
  }
): Promise<boolean> {
  const adUnitId = options?.interstitialAdUnitId || REAL_ADMOB_INTERSTITIAL_ID;
  const downloadKey = `${fileName}_${fileUrl.slice(-32)}`;

  // Fire interstitial strictly ONCE after download completes inside executeDownloadWithAd
  return executeDownloadWithAd(async () => {
    await saveFileViaWebViewOrBrowser(fileUrl, fileName, {
      blob: options?.blob,
      mimeType: options?.mimeType,
    });
  }, {
    downloadKey,
    interstitialAdUnitId: adUnitId,
    onStateChange: options?.onStateChange,
  });
}

/**
 * Helper to call before initiating file download
 */
export function onBeforeDownload(): void {
  // Provided for backwards compatibility
}

/**
 * Converts a Blob, File, data URL, or object URL to a Base64 string.
 */
export async function fileToBase64(fileOrUrl: string | Blob | File): Promise<string> {
  if (typeof fileOrUrl === 'string') {
    // If it's already a Data URL, return it directly
    if (fileOrUrl.startsWith('data:')) {
      return fileOrUrl;
    }

    // If it's a blob: URL or http URL, fetch and read as data URL
    const response = await fetch(fileOrUrl);
    const blob = await response.blob();
    return blobToBase64(blob);
  }

  return blobToBase64(fileOrUrl);
}

/**
 * Reads a Blob as a Base64 Data URL
 */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        resolve(result);
      } else {
        reject(new Error('Failed to convert blob to base64 string'));
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Shares a file via native AndroidBridge.shareFile(base64Data, fileName).
 * Falls back to Web Share API or download when running outside native WebView.
 */
export async function shareFileViaAndroidBridge(
  fileOrUrl: string | Blob | File,
  fileName: string = 'document.pdf'
): Promise<boolean> {
  try {
    const base64Data = await fileToBase64(fileOrUrl);

    // 1. Native Android / AndroidShare / AndroidBridge interface invocation
    const shareBridge = getNativeShareBridge();
    if (shareBridge && typeof shareBridge.shareFile === 'function') {
      console.log(`[NativeBridge] Invoking shareFile for "${fileName}"`);
      shareBridge.shareFile(base64Data, fileName);
      return true;
    }

    // 2. Standard Web Share API fallback (mobile Chrome, Safari, Android browsers without custom bridge)
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        let blob: Blob;
        if (typeof fileOrUrl === 'string' && fileOrUrl.startsWith('data:')) {
          const res = await fetch(fileOrUrl);
          blob = await res.blob();
        } else if (typeof fileOrUrl === 'string') {
          const res = await fetch(fileOrUrl);
          blob = await res.blob();
        } else {
          blob = fileOrUrl;
        }

        const mimeType = inferMimeTypeFromFileName(fileName);
        const file = new File([blob], fileName, { type: mimeType });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: fileName,
          });
          return true;
        }
      } catch (shareErr) {
        console.warn('[WebShare] Share dismissed or unsupported payload:', shareErr);
      }
    }

    // 3. Fallback for browser without Web Share: Trigger download so user receives file
    try {
      let downloadUrl = typeof fileOrUrl === 'string' ? fileOrUrl : '';
      if (!downloadUrl) {
        let blob: Blob;
        if (typeof fileOrUrl === 'string') {
          const res = await fetch(fileOrUrl);
          blob = await res.blob();
        } else {
          blob = fileOrUrl;
        }
        downloadUrl = URL.createObjectURL(blob);
      }
      triggerBrowserDownload(downloadUrl, fileName);
      return true;
    } catch (fallbackErr) {
      console.warn('[Share] Fallback download failed:', fallbackErr);
      return false;
    }
  } catch (error) {
    console.error('[Share] Error in shareFileViaAndroidBridge:', error);
    throw error;
  }
}

/**
 * Safely opens a saved file via AndroidBridge.openSavedFile or browser tab
 */
export function openSavedFileSafely(
  savedPath: string,
  mimeType: string = 'application/pdf',
  fallbackBlobUrl?: string
): void {
  try {
    const nativeOpenHost =
      typeof window !== 'undefined'
        ? (window.AndroidBridge && typeof window.AndroidBridge.openSavedFile === 'function'
            ? window.AndroidBridge
            : window.Android && typeof window.Android.openSavedFile === 'function'
            ? window.Android
            : undefined)
        : undefined;

    if (nativeOpenHost && typeof nativeOpenHost.openSavedFile === 'function') {
      console.log(`[AndroidBridge] Invoking openSavedFile('${savedPath}', '${mimeType}')`);
      nativeOpenHost.openSavedFile(savedPath, mimeType);
      return;
    }

    if (fallbackBlobUrl) {
      window.open(fallbackBlobUrl, '_blank');
      return;
    }

    console.info(`[FileOpen] Open requested for path: ${savedPath} (${mimeType})`);
  } catch (err) {
    console.error('[FileOpen] Error opening saved file:', err);
    if (fallbackBlobUrl) {
      window.open(fallbackBlobUrl, '_blank');
    }
  }
}

/**
 * Safely re-shares a saved file via AndroidBridge.shareSavedFile or shareFileViaAndroidBridge
 */
export async function shareSavedFileSafely(
  savedPath: string,
  mimeType: string = 'application/pdf',
  fallbackBlobOrUrl?: Blob | string,
  fileName?: string
): Promise<boolean> {
  try {
    const nativeShareSavedHost =
      typeof window !== 'undefined'
        ? (window.AndroidBridge && typeof window.AndroidBridge.shareSavedFile === 'function'
            ? window.AndroidBridge
            : window.Android && typeof window.Android.shareSavedFile === 'function'
            ? window.Android
            : undefined)
        : undefined;

    if (nativeShareSavedHost && typeof nativeShareSavedHost.shareSavedFile === 'function') {
      console.log(`[AndroidBridge] Invoking shareSavedFile('${savedPath}', '${mimeType}')`);
      nativeShareSavedHost.shareSavedFile(savedPath, mimeType);
      return true;
    }

    if (fallbackBlobOrUrl) {
      const cleanName = fileName || savedPath.split('/').pop() || 'document.pdf';
      return await shareFileViaAndroidBridge(fallbackBlobOrUrl, cleanName);
    }

    return false;
  } catch (err) {
    console.error('[FileShare] Error sharing saved file:', err);
    if (fallbackBlobOrUrl) {
      const cleanName = fileName || savedPath.split('/').pop() || 'document.pdf';
      return await shareFileViaAndroidBridge(fallbackBlobOrUrl, cleanName);
    }
    return false;
  }
}

