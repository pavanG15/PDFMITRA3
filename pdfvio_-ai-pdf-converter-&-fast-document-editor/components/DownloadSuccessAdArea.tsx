import React, { useEffect, useRef, useState } from 'react';
import {
  isAndroidBridgeAvailable,
  AndroidBridgeInterface,
  AnchorPositionData,
  hasDownloadSuccessAdFired,
} from '../utils/shareHelper';
import { usePremiumBilling } from '../utils/billing';

interface DownloadSuccessAdAreaProps {
  downloadKey?: string;
  className?: string;
}

// Track downloadKeys whose inline native anchor has already been notified once
const notifiedAnchorKeys = new Set<string>();

/**
 * Checks if debug ad mode is explicitly requested via URL param or localStorage
 */
function checkDebugAdMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('debugAds') === 'true' || params.get('debug_ads') === 'true') {
      return true;
    }
    if (localStorage.getItem('debug_ads') === 'true') {
      return true;
    }
  } catch {
    // Graceful fallback
  }
  return false;
}

/**
 * Measure the exact bounding box of the anchor container in both CSS pixels
 * and Android physical screen pixels, plus viewport scroll offsets.
 */
function measureAnchor(element: HTMLElement | null): AnchorPositionData | null {
  if (!element || typeof window === 'undefined') return null;
  const rect = element.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  return {
    id: element.id || 'download-success-ad-container',
    x: Math.round(rect.left),
    y: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    physicalX: Math.round(rect.left * dpr),
    physicalY: Math.round(rect.top * dpr),
    physicalWidth: Math.round(rect.width * dpr),
    physicalHeight: Math.round(rect.height * dpr),
    scrollX: Math.round(window.scrollX || window.pageXOffset || 0),
    scrollY: Math.round(window.scrollY || window.pageYOffset || 0),
    dpr: Number(dpr.toFixed(2)),
  };
}

/**
 * Sends inline anchor coordinates to AndroidBridge (STRICTLY for anchored inline native ads).
 * Never calls showDownloadSuccessAd() or onDownloadSuccess() here because those trigger
 * fullscreen interstitial ads that are already fired ONCE by executeDownloadWithAd().
 */
function notifyAndroidAnchorOnce(anchor: AnchorPositionData | null, downloadKey?: string): void {
  if (!isAndroidBridgeAvailable()) return;
  const key = (downloadKey || 'default_download_success').trim();
  if (notifiedAnchorKeys.has(key)) return;
  notifiedAnchorKeys.add(key);

  const bridge = window.AndroidBridge as AndroidBridgeInterface | undefined;
  const anchorJson = JSON.stringify(anchor || {});

  try {
    if (typeof bridge?.showDownloadSuccessAdWithAnchor === 'function') {
      bridge.showDownloadSuccessAdWithAnchor(anchorJson);
      return;
    }
    if (typeof bridge?.positionAdAtAnchor === 'function') {
      bridge.positionAdAtAnchor('download-success-ad-container', anchorJson);
      return;
    }
    // Only invoke showNativeAd if no interstitial ad was already triggered for this download
    if (!hasDownloadSuccessAdFired(downloadKey) && typeof bridge?.showNativeAd === 'function') {
      bridge.showNativeAd('download_success');
    }
  } catch (err) {
    console.error('[ADS-WEB] Failed to notify Android bridge for anchor ad:', err);
  }
}

/**
 * Sends hide ad instruction to AndroidBridge
 */
function notifyAndroidHideAd(): void {
  if (!isAndroidBridgeAvailable()) return;
  const bridge = window.AndroidBridge as AndroidBridgeInterface | undefined;

  try {
    if (typeof bridge?.hideDownloadSuccessAd === 'function') {
      bridge.hideDownloadSuccessAd();
      return;
    }
    if (typeof bridge?.hideBannerAd === 'function') {
      bridge.hideBannerAd();
      return;
    }
  } catch (err) {
    console.warn('[ADS-WEB] Failed to notify Android bridge for hide ad:', err);
  }
}

/**
 * Dedicated Success-Area Advertisement Container:
 * Located inside the Download Complete card.
 *
 * Fires inline anchor positioning AT MOST ONCE per downloadKey so scrolling up/down
 * or re-rendering can NEVER trigger repeated or continuous interstitial ads.
 */
export const DownloadSuccessAdArea: React.FC<DownloadSuccessAdAreaProps> = ({
  downloadKey,
  className = '',
}) => {
  const { isPremium } = usePremiumBilling();
  const [isDebug, setIsDebug] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slotRef = useRef<HTMLDivElement | null>(null);

  // Strict once-only guard per mount so scrolling NEVER re-fires ads
  const hasRequestedAdRef = useRef<boolean>(false);
  const isVisibleRef = useRef<boolean>(false);

  useEffect(() => {
    if (isPremium) {
      if (hasRequestedAdRef.current) {
        notifyAndroidHideAd();
        hasRequestedAdRef.current = false;
      }
      return;
    }

    setIsDebug(checkDebugAdMode());

    const containerEl = containerRef.current;
    const slotEl = slotRef.current;

    let observer: IntersectionObserver | null = null;

    const handleVisibilityChange = (isIntersecting: boolean) => {
      if (isIntersecting) {
        isVisibleRef.current = true;
        // Fire AT MOST ONCE per mount & downloadKey (never on subsequent scrolls)
        if (!hasRequestedAdRef.current) {
          hasRequestedAdRef.current = true;
          const anchor = measureAnchor(slotEl || containerEl);
          notifyAndroidAnchorOnce(anchor, downloadKey);
        }
      } else {
        isVisibleRef.current = false;
      }
    };

    if (containerEl && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            handleVisibilityChange(entry.isIntersecting);
          }
        },
        { threshold: 0.1 }
      );
      observer.observe(containerEl);
    } else {
      handleVisibilityChange(true);
    }

    // Cleanup: hide inline anchor ad only when unmounting the Download Complete card
    return () => {
      if (observer) observer.disconnect();
      if (hasRequestedAdRef.current) {
        notifyAndroidHideAd();
      }
    };
  }, [downloadKey, isPremium]);

  if (isPremium) {
    return null;
  }

  return (
    <div
      id="download-success-ad-container"
      ref={containerRef}
      className={`w-full mt-4 pt-3.5 border-t border-emerald-200/80 dark:border-emerald-800/80 flex flex-col items-center justify-center select-none ${className}`}
      role="region"
      aria-label="Advertisement"
    >
      {/* Visual Separator & Muted Label */}
      <div className="flex items-center gap-2 mb-2 text-slate-400 dark:text-slate-500">
        <span className="w-8 h-[1px] bg-slate-300 dark:bg-slate-700" />
        <span className="text-[10px] uppercase font-extrabold tracking-[0.2em] text-slate-500 dark:text-slate-400">
          Advertisement
        </span>
        <span className="w-8 h-[1px] bg-slate-300 dark:bg-slate-700" />
      </div>

      {/*
        Dedicated Native Ad Anchor Slot:
        Responsive width up to 468px (for 468x60 / 320x50 banners).
        Reserves exactly 60px minimum height so the native AdMob ad
        fits cleanly without overlapping buttons or surrounding content.
        No fake HTML ad is rendered here in production.
      */}
      <div
        id="native-download-success-slot"
        ref={slotRef}
        className="w-full max-w-[468px] min-h-[60px] h-[60px] flex items-center justify-center relative overflow-hidden"
      >
        {isDebug ? (
          <div className="w-full h-[60px] rounded-xl flex items-center justify-between px-3 border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 text-[10px]">
            <span className="font-black bg-amber-500 text-slate-950 px-1.5 py-0.5 rounded text-[9px]">
              DEBUG AD
            </span>
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Native AdMob Anchor (Download Complete Card)
            </span>
          </div>
        ) : (
          <div
            className="w-full h-[60px] pointer-events-none"
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
};

export default DownloadSuccessAdArea;
