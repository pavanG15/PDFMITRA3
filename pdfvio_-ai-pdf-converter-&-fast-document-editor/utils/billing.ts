import { useEffect, useState } from 'react';

export interface AndroidBillingBridge {
  buyRemoveAds?: () => void;
  isPremium?: () => boolean | string;
  getPrice?: () => string;
}

declare global {
  interface Window {
    AndroidBilling?: AndroidBillingBridge;
    onPremiumStatus?: (isPremium: boolean | string) => void;
  }
}

interface BillingSnapshot {
  billingAvailable: boolean;
  isPremium: boolean;
  price: string;
}

function normalizeBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }
  if (typeof value === 'number') return value === 1;
  return false;
}

function getStoredPremiumStatus(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem('is_ad_free_premium') === 'true';
  } catch {
    return false;
  }
}

function setStoredPremiumStatus(premium: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (premium) {
      localStorage.setItem('is_ad_free_premium', 'true');
    } else {
      localStorage.removeItem('is_ad_free_premium');
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Checks whether the native AndroidBilling JS bridge is present in WebView.
 */
export function isAndroidBillingAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.AndroidBilling === 'object' &&
    window.AndroidBilling !== null
  );
}

/**
 * Reads the localized one-time price string from window.AndroidBilling.getPrice().
 */
export function getRemoveAdsPrice(): string {
  if (!isAndroidBillingAvailable()) return '';
  try {
    const raw = window.AndroidBilling?.getPrice?.();
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return raw.trim();
    }
  } catch (err) {
    console.warn('[Billing] Failed to read price from AndroidBilling.getPrice():', err);
  }
  return '';
}

/**
 * Invokes window.AndroidBilling.buyRemoveAds() directly to launch Google Play in-app billing.
 */
export function triggerBuyRemoveAds(): boolean {
  if (typeof window !== 'undefined' && window.AndroidBilling) {
    try {
      if (typeof window.AndroidBilling?.buyRemoveAds === 'function') {
        console.log('[AndroidBilling] Calling window.AndroidBilling.buyRemoveAds()');
        window.AndroidBilling.buyRemoveAds();
        return true;
      }
    } catch (err) {
      console.error('[AndroidBilling] Error calling AndroidBilling.buyRemoveAds():', err);
    }
  }
  console.log('[AndroidBilling] buyRemoveAds() invoked (awaiting AndroidBilling bridge)');
  return false;
}

let currentState: BillingSnapshot = {
  billingAvailable: false,
  isPremium: getStoredPremiumStatus(),
  price: '',
};

let initialized = false;
let hasExplicitStatusCallback = false;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

function applyPremiumDomEffects(premium: boolean): void {
  if (typeof document !== 'undefined') {
    if (premium) {
      document.documentElement.setAttribute('data-premium', 'true');
    } else {
      document.documentElement.removeAttribute('data-premium');
    }
  }

  // If user is premium, tell the native Android ad bridge to immediately hide any banner/download ads
  if (premium && typeof window !== 'undefined') {
    try {
      const bridge = (window as { AndroidBridge?: Record<string, unknown> }).AndroidBridge;
      if (typeof bridge?.hideDownloadSuccessAd === 'function') {
        (bridge.hideDownloadSuccessAd as () => void)();
      }
      if (typeof bridge?.hideBannerAd === 'function') {
        (bridge.hideBannerAd as () => void)();
      }
    } catch {
      // Non-fatal
    }
  }
}

function updateState(next: Partial<BillingSnapshot>): void {
  const merged: BillingSnapshot = {
    billingAvailable: next.billingAvailable ?? currentState.billingAvailable,
    isPremium: next.isPremium ?? currentState.isPremium,
    price: next.price ?? currentState.price,
  };

  const changed =
    merged.billingAvailable !== currentState.billingAvailable ||
    merged.isPremium !== currentState.isPremium ||
    merged.price !== currentState.price;

  currentState = merged;
  applyPremiumDomEffects(currentState.isPremium);

  if (changed) {
    notifyListeners();
  }
}

/**
 * Returns true when the user has purchased Premium / Ad-free status.
 */
export function isPremiumUser(): boolean {
  if (!initialized && typeof window !== 'undefined') {
    initAndroidBilling();
  }
  return currentState.isPremium;
}

/**
 * Registers global window.onPremiumStatus(isPremium) and checks
 * window.AndroidBilling.isPremium() & getPrice() on page load.
 */
export function initAndroidBilling(): void {
  if (typeof window === 'undefined') return;

  // Always define window.onPremiumStatus so the Android Google Play Billing client can notify status changes
  window.onPremiumStatus = function (isPremium: boolean | string) {
    hasExplicitStatusCallback = true;
    const premium = normalizeBoolean(isPremium);
    setStoredPremiumStatus(premium);
    const available = isAndroidBillingAvailable();
    const price = available ? getRemoveAdsPrice() : currentState.price;
    updateState({
      billingAvailable: available || currentState.billingAvailable,
      isPremium: premium,
      price,
    });
  };

  const available = isAndroidBillingAvailable();
  if (available) {
    let premium = currentState.isPremium;
    if (!hasExplicitStatusCallback) {
      try {
        if (typeof window.AndroidBilling?.isPremium === 'function') {
          premium = normalizeBoolean(window.AndroidBilling.isPremium());
          setStoredPremiumStatus(premium);
        }
      } catch (err) {
        console.warn('[Billing] Failed to call AndroidBilling.isPremium():', err);
      }
    }

    const price = getRemoveAdsPrice();
    initialized = true;
    updateState({
      billingAvailable: true,
      isPremium: premium,
      price,
    });
  } else {
    initialized = true;
    const stored = getStoredPremiumStatus();
    updateState({
      billingAvailable: false,
      isPremium: stored,
      price: '',
    });
  }
}

// Initialize immediately on script load so window.onPremiumStatus is available
if (typeof window !== 'undefined') {
  initAndroidBilling();

  // Re-check premium status when user returns to WebView from Google Play billing
  const handleWindowActive = () => {
    if (isAndroidBillingAvailable() && typeof window.AndroidBilling?.isPremium === 'function') {
      try {
        const premium = normalizeBoolean(window.AndroidBilling.isPremium());
        if (premium !== currentState.isPremium) {
          setStoredPremiumStatus(premium);
          updateState({ isPremium: premium });
        }
      } catch {
        // Non-fatal
      }
    }
  };

  window.addEventListener('focus', handleWindowActive);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      handleWindowActive();
    }
  });
}

/**
 * React hook providing reactive AndroidBilling & Premium status across the app.
 */
export function usePremiumBilling(): {
  billingAvailable: boolean;
  isPremium: boolean;
  price: string;
  buyRemoveAds: () => void;
} {
  const [snapshot, setSnapshot] = useState<BillingSnapshot>(() => {
    if (!initialized && typeof window !== 'undefined') {
      initAndroidBilling();
    }
    return currentState;
  });

  useEffect(() => {
    const handleUpdate = () => {
      setSnapshot({ ...currentState });
    };

    listeners.add(handleUpdate);

    // Refresh if bridge is available
    if (isAndroidBillingAvailable()) {
      const latestPrice = getRemoveAdsPrice();
      if (latestPrice && latestPrice !== currentState.price) {
        updateState({ billingAvailable: true, price: latestPrice });
      } else if (!currentState.billingAvailable) {
        initAndroidBilling();
      }
    }

    handleUpdate();

    return () => {
      listeners.delete(handleUpdate);
    };
  }, []);

  return {
    billingAvailable: snapshot.billingAvailable,
    isPremium: snapshot.isPremium,
    price: snapshot.price,
    buyRemoveAds: () => {
      triggerBuyRemoveAds();
    },
  };
}
