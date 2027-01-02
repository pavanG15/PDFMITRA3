import { useEffect, useState } from 'react';

export interface AndroidBillingBridge {
  buyRemoveAds?: () => void;
  isPremium?: () => boolean | string;
  isRewardedAdActive?: () => boolean | string;
  watchRewardedAd?: () => void;
  showRewardedAd?: () => void;
  watchRewarded?: () => void;
  watchAd?: () => void;
  getPrice?: () => string;
  getRewardedTimeRemaining?: () => number;
}

declare global {
  interface Window {
    AndroidBilling?: AndroidBillingBridge;
    onPremiumStatus?: (isPremium: boolean | string) => void;
    onPremiumPrice?: (price: string) => void;
    onRewardedAdEarned?: (isActive?: boolean | string) => void;
    onRewardedAdActive?: (isActive?: boolean | string) => void;
    onRewardedAdCompleted?: (isActive?: boolean | string) => void;
    onRewardedStatus?: (isActive?: boolean | string) => void;
  }
}

export interface BillingSnapshot {
  billingAvailable: boolean;
  isPremium: boolean;
  isTempAdFree: boolean;
  isAdFree: boolean;
  price: string;
  tempRemainingMs: number;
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

const STORAGE_KEY_PREMIUM = 'is_ad_free_premium';
const STORAGE_KEY_TEMP_UNTIL = 'temp_ad_free_until';
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

function getStoredPremiumStatus(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEY_PREMIUM) === 'true';
  } catch {
    return false;
  }
}

function setStoredPremiumStatus(premium: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (premium) {
      localStorage.setItem(STORAGE_KEY_PREMIUM, 'true');
    } else {
      localStorage.removeItem(STORAGE_KEY_PREMIUM);
    }
  } catch {
    // Non-fatal
  }
}

function getStoredTempAdFreeUntil(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const val = localStorage.getItem(STORAGE_KEY_TEMP_UNTIL);
    if (!val) return 0;
    const timestamp = parseInt(val, 10);
    return isNaN(timestamp) ? 0 : timestamp;
  } catch {
    return 0;
  }
}

function setStoredTempAdFreeUntil(timestampMs: number): void {
  if (typeof window === 'undefined') return;
  try {
    if (timestampMs > Date.now()) {
      localStorage.setItem(STORAGE_KEY_TEMP_UNTIL, timestampMs.toString());
    } else {
      localStorage.removeItem(STORAGE_KEY_TEMP_UNTIL);
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Exact in-app one-time product ID configured in Google Play Console.
 */
export const PLAY_STORE_REMOVE_ADS_PRODUCT_ID = 'remove_ads';

/**
 * Returns any registered Android billing bridge instance:
 * checks window.AndroidBilling, window.AndroidBridge, or window.Android.
 */
export function getAndroidBillingBridge(): AndroidBillingBridge | null {
  if (typeof window === 'undefined') return null;
  if (window.AndroidBilling && typeof window.AndroidBilling === 'object') {
    return window.AndroidBilling;
  }
  const anyWin = window as unknown as Record<string, unknown>;
  const bridge = anyWin.AndroidBridge || anyWin.Android;
  if (bridge && typeof bridge === 'object') {
    const b = bridge as Record<string, unknown>;
    if (typeof b.buyRemoveAds === 'function' || typeof b.isPremium === 'function') {
      return b as AndroidBillingBridge;
    }
  }
  return null;
}

/**
 * Checks whether native AndroidBilling JS bridge is present in WebView.
 */
export function isAndroidBillingAvailable(): boolean {
  return getAndroidBillingBridge() !== null;
}

/**
 * Reads the localized one-time price string from window.AndroidBilling.getPrice("remove_ads").
 */
export function getRemoveAdsPrice(productId: string = PLAY_STORE_REMOVE_ADS_PRODUCT_ID): string {
  const bridge = getAndroidBillingBridge();
  if (!bridge) return '';
  try {
    const b = bridge as Record<string, unknown>;
    if (typeof b.getPrice === 'function') {
      try {
        const raw = (b.getPrice as (id: string) => unknown)(productId);
        if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim();
      } catch {
        const raw = (b.getPrice as () => unknown)();
        if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim();
      }
    }
  } catch (err) {
    console.warn('[Billing] Failed to read price from AndroidBilling.getPrice():', err);
  }
  return '';
}

/**
 * Invokes window.AndroidBilling.buyRemoveAds("remove_ads") directly to launch Google Play in-app billing.
 * Strictly NO mock or fallback unlock logic: clicking this only launches BillingClient in Android.
 */
export function triggerBuyRemoveAds(productId: string = PLAY_STORE_REMOVE_ADS_PRODUCT_ID): boolean {
  const bridge = getAndroidBillingBridge();
  if (bridge) {
    try {
      const b = bridge as Record<string, unknown>;
      console.log(`[GooglePlayBilling] Calling buyRemoveAds("${productId}") on Android bridge...`);
      if (typeof b.buyRemoveAds === 'function') {
        try {
          (b.buyRemoveAds as (id: string) => void)(productId);
          return true;
        } catch {
          (b.buyRemoveAds as () => void)();
          return true;
        }
      }
      if (typeof b.launchBillingFlow === 'function') {
        (b.launchBillingFlow as (id: string) => void)(productId);
        return true;
      }
      if (typeof b.purchaseProduct === 'function') {
        (b.purchaseProduct as (id: string) => void)(productId);
        return true;
      }
    } catch (err) {
      console.error('[GooglePlayBilling] Error calling Android billing bridge:', err);
    }
    return false;
  }

  // When outside Android WebView (desktop browser preview)
  console.warn('[GooglePlayBilling] buyRemoveAds called outside Android WebView. Google Play Billing is only available in the Android app.');
  // DO NOT mock unlock. Premium is unlocked ONLY on real Google Play confirmation.
  return false;
}

/**
 * Invokes window.AndroidBilling to show rewarded video for 6 hours ad-free.
 */
export function triggerWatchRewardedAd(): boolean {
  if (typeof window !== 'undefined' && window.AndroidBilling) {
    try {
      const bridge = window.AndroidBilling as Record<string, unknown>;
      if (typeof bridge.watchRewardedAd === 'function') {
        (bridge.watchRewardedAd as () => void)();
        return true;
      }
      if (typeof bridge.showRewardedAd === 'function') {
        (bridge.showRewardedAd as () => void)();
        return true;
      }
      if (typeof bridge.watchRewarded === 'function') {
        (bridge.watchRewarded as () => void)();
        return true;
      }
      if (typeof bridge.watchAd === 'function') {
        (bridge.watchAd as () => void)();
        return true;
      }
      if (typeof bridge.showRewarded === 'function') {
        (bridge.showRewarded as () => void)();
        return true;
      }
    } catch (err) {
      console.error('[AndroidBilling] Error calling watchRewardedAd:', err);
    }
  }
  return false;
}

let expiryTimeoutId: ReturnType<typeof setTimeout> | null = null;

function clearExpiryTimeout(): void {
  if (expiryTimeoutId !== null) {
    clearTimeout(expiryTimeoutId);
    expiryTimeoutId = null;
  }
}

function scheduleExpiryTimeout(remainingMs: number): void {
  clearExpiryTimeout();
  if (typeof window === 'undefined') return;
  if (remainingMs > 0 && remainingMs <= SIX_HOURS_MS) {
    // Single targeted timer scheduled for the moment of 6-hour expiry (+ 100ms buffer)
    expiryTimeoutId = setTimeout(() => {
      expiryTimeoutId = null;
      checkTempExpiry();
    }, remainingMs + 100);
  }
}

export function grantSimulated6HourPass(): void {
  const until = Date.now() + SIX_HOURS_MS;
  setStoredTempAdFreeUntil(until);
  updateState({
    isTempAdFree: true,
    isAdFree: true,
    tempRemainingMs: SIX_HOURS_MS,
  });
  scheduleExpiryTimeout(SIX_HOURS_MS);
}

export function grantSimulatedLifetimePremium(): void {
  // Mock unlock permanently disabled. Lifetime premium is granted ONLY via Google Play purchase verification.
  console.warn('[Billing] Mock unlock is disabled. Lifetime premium requires Google Play purchase.');
}

export function resetSimulatedAdFreeStatus(): void {
  clearExpiryTimeout();
  setStoredPremiumStatus(false);
  setStoredTempAdFreeUntil(0);
  updateState({
    isPremium: false,
    isTempAdFree: false,
    isAdFree: false,
    tempRemainingMs: 0,
  });
}

let currentState: BillingSnapshot = {
  billingAvailable: false,
  isPremium: false,
  isTempAdFree: false,
  isAdFree: false,
  price: '',
  tempRemainingMs: 0,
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

function applyPremiumDomEffects(adFree: boolean): void {
  if (typeof document !== 'undefined') {
    if (adFree) {
      document.documentElement.setAttribute('data-premium', 'true');
      document.documentElement.setAttribute('data-ad-free', 'true');
    } else {
      // Remove data-premium and data-ad-free attributes unless lifetime isPremium is active
      if (!currentState.isPremium) {
        document.documentElement.removeAttribute('data-premium');
        document.documentElement.removeAttribute('data-ad-free');
      }
    }
  }

  // Communicate with the native Android ad bridge
  if (typeof window !== 'undefined') {
    try {
      const bridge = (window as { AndroidBridge?: Record<string, unknown> }).AndroidBridge;
      if (adFree) {
        if (typeof bridge?.hideDownloadSuccessAd === 'function') {
          (bridge.hideDownloadSuccessAd as () => void)();
        }
        if (typeof bridge?.hideBannerAd === 'function') {
          (bridge.hideBannerAd as () => void)();
        }
      } else {
        // If no longer ad-free (and not lifetime premium), allow showBannerAd() to run again
        if (!currentState.isPremium && typeof bridge?.showBannerAd === 'function') {
          (bridge.showBannerAd as () => void)();
        }
      }
    } catch {
      // Non-fatal
    }
  }
}

function updateState(next: Partial<BillingSnapshot>): void {
  const isPrem = next.isPremium ?? currentState.isPremium;
  const isTemp = next.isTempAdFree ?? currentState.isTempAdFree;
  const isAdFree = isPrem || isTemp;

  const merged: BillingSnapshot = {
    billingAvailable: next.billingAvailable ?? currentState.billingAvailable,
    isPremium: isPrem,
    isTempAdFree: isTemp,
    isAdFree: isAdFree,
    price: next.price ?? currentState.price,
    tempRemainingMs: next.tempRemainingMs ?? currentState.tempRemainingMs,
  };

  const changed =
    merged.billingAvailable !== currentState.billingAvailable ||
    merged.isPremium !== currentState.isPremium ||
    merged.isTempAdFree !== currentState.isTempAdFree ||
    merged.isAdFree !== currentState.isAdFree ||
    merged.price !== currentState.price;

  currentState = merged;
  applyPremiumDomEffects(currentState.isAdFree);

  if (changed) {
    notifyListeners();
  }
}

/**
 * Returns true if the user is ad-free either via Lifetime purchase OR 6-Hour rewarded ad pass.
 */
export function isAdFreeUser(): boolean {
  if (!initialized && typeof window !== 'undefined') {
    initAndroidBilling();
  }
  return currentState.isAdFree;
}

/**
 * Alias for backward compatibility with existing code: returns true if either lifetime or temp ad-free.
 */
export function isPremiumUser(): boolean {
  return isAdFreeUser();
}

/**
 * Returns true strictly if Lifetime Google Play billing is active.
 */
export function isLifetimePremiumUser(): boolean {
  if (!initialized && typeof window !== 'undefined') {
    initAndroidBilling();
  }
  return currentState.isPremium;
}

/**
 * Returns true strictly if temporary 6-hour rewarded ad status is active.
 */
export function isTempAdFreeUser(): boolean {
  if (!initialized && typeof window !== 'undefined') {
    initAndroidBilling();
  }
  return currentState.isTempAdFree;
}

/**
 * Registers global callbacks and evaluates:
 * 1. window.AndroidBilling.isPremium()
 * 2. window.AndroidBilling.isRewardedAdActive()
 */
export function initAndroidBilling(): void {
  if (typeof window === 'undefined') return;

  // 1. Android Billing purchase status callback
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

  // Callback from native Android when Google Play ProductDetails price loads
  window.onPremiumPrice = function (priceStr: string) {
    if (typeof priceStr === 'string' && priceStr.trim().length > 0) {
      updateState({ price: priceStr.trim() });
    }
  };

  // 2. Android Rewarded Ad completion / status callbacks
  const handleRewardedActive = (isActive: boolean | string | undefined = true) => {
    // Calling window.onRewardedAdEarned() with no args implies true
    const active = isActive === undefined ? true : normalizeBoolean(isActive);
    if (active) {
      const until = Date.now() + SIX_HOURS_MS;
      setStoredTempAdFreeUntil(until);
      updateState({
        isTempAdFree: true,
        tempRemainingMs: SIX_HOURS_MS,
      });
      scheduleExpiryTimeout(SIX_HOURS_MS);
    } else {
      clearExpiryTimeout();
      setStoredTempAdFreeUntil(0);
      updateState({
        isTempAdFree: false,
        tempRemainingMs: 0,
      });
    }
  };

  // Register all supported Android rewarded ad callback signatures
  window.onRewardedAdEarned = handleRewardedActive;
  window.onRewardedAdActive = handleRewardedActive;
  window.onRewardedStatus = handleRewardedActive;
  window.onRewardedAdCompleted = handleRewardedActive;

  const bridge = getAndroidBillingBridge();
  const available = bridge !== null;

  // Evaluate Lifetime Premium: Native Android bridge is the authoritative source
  let isLifetime = false;
  if (bridge) {
    if (typeof bridge.isPremium === 'function') {
      try {
        isLifetime = normalizeBoolean(bridge.isPremium());
      } catch (err) {
        console.warn('[Billing] Error calling AndroidBilling.isPremium():', err);
        isLifetime = false;
      }
    }
    // Synchronize localStorage strictly with native truth (clears any previous mock unlock)
    setStoredPremiumStatus(isLifetime);
  } else {
    // Outside Android WebView: do not mock unlock
    isLifetime = false;
    setStoredPremiumStatus(false);
  }

  const price = available ? getRemoveAdsPrice() : '';
  initialized = true;

  updateState({
    billingAvailable: available,
    isPremium: isLifetime,
    price,
  });

  // Evaluate temporary 6-hour status on load
  checkTempExpiry();
}

/**
 * Checks temporary 6-hour ad-free status against both the native Android bridge
 * and local storage expiration timestamp. Clears temporary ad-free state immediately
 * if expired or if Android bridge reports false.
 */
export function checkTempExpiry(): void {
  if (typeof window === 'undefined') return;

  const bridge = getAndroidBillingBridge();
  const storedUntil = getStoredTempAdFreeUntil();
  const now = Date.now();

  if (bridge && typeof bridge.isRewardedAdActive === 'function') {
    let nativeActive = false;
    try {
      nativeActive = normalizeBoolean(bridge.isRewardedAdActive());
    } catch (err) {
      console.warn('[Billing] Error calling AndroidBilling.isRewardedAdActive():', err);
      nativeActive = false;
    }

    if (nativeActive) {
      const remaining = storedUntil > now ? storedUntil - now : SIX_HOURS_MS;
      if (storedUntil <= now) {
        setStoredTempAdFreeUntil(now + SIX_HOURS_MS);
      }
      if (!currentState.isTempAdFree || currentState.tempRemainingMs !== remaining) {
        updateState({
          isTempAdFree: true,
          tempRemainingMs: remaining,
        });
      }
      scheduleExpiryTimeout(remaining);
    } else {
      // Native bridge says false (expired or inactive)
      clearExpiryTimeout();
      if (currentState.isTempAdFree || storedUntil > 0 || currentState.tempRemainingMs > 0) {
        setStoredTempAdFreeUntil(0);
        updateState({
          isTempAdFree: false,
          tempRemainingMs: 0,
        });
      }
    }
  } else {
    // Outside Android WebView (web preview / browser)
    if (storedUntil > now) {
      const remaining = storedUntil - now;
      if (!currentState.isTempAdFree || currentState.tempRemainingMs !== remaining) {
        updateState({
          isTempAdFree: true,
          tempRemainingMs: remaining,
        });
      }
      scheduleExpiryTimeout(remaining);
    } else {
      clearExpiryTimeout();
      if (currentState.isTempAdFree || storedUntil > 0 || currentState.tempRemainingMs > 0) {
        setStoredTempAdFreeUntil(0);
        updateState({
          isTempAdFree: false,
          tempRemainingMs: 0,
        });
      }
    }
  }
}

// Initialize immediately on script load
if (typeof window !== 'undefined') {
  initAndroidBilling();

  const handleWindowActive = () => {
    const activeBridge = getAndroidBillingBridge();
    if (activeBridge) {
      try {
        let isLifetime = false;
        if (typeof activeBridge.isPremium === 'function') {
          isLifetime = normalizeBoolean(activeBridge.isPremium());
          setStoredPremiumStatus(isLifetime);
        }
        updateState({ isPremium: isLifetime });
      } catch {
        // Non-fatal
      }
    }
    checkTempExpiry();
  };

  // Event-driven check on app return/foreground
  window.addEventListener('focus', handleWindowActive);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      handleWindowActive();
    }
  });

  // Zero continuous interval polling! Replaced window.setInterval(checkTempExpiry, 2000)
  // with event-driven native callbacks, scheduled expiration timeout, and resume synchronization.
}

/**
 * React hook providing reactive AndroidBilling, Lifetime, and 6-Hour Temporary status.
 */
export function usePremiumBilling(): {
  billingAvailable: boolean;
  isPremium: boolean;
  isTempAdFree: boolean;
  isAdFree: boolean;
  price: string;
  tempRemainingMs: number;
  buyRemoveAds: () => void;
  watchRewardedAd: () => void;
  resetStatus: () => void;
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

    if (isAndroidBillingAvailable()) {
      const latestPrice = getRemoveAdsPrice();
      if (latestPrice && latestPrice !== currentState.price) {
        updateState({ billingAvailable: true, price: latestPrice });
      } else if (!currentState.billingAvailable) {
        initAndroidBilling();
      }
    }

    handleUpdate();

    // If temporary ad-free is active, update remaining time locally every minute while component is mounted
    let localMinuteTicker: ReturnType<typeof setInterval> | null = null;
    if (currentState.isTempAdFree) {
      localMinuteTicker = setInterval(() => {
        const storedUntil = getStoredTempAdFreeUntil();
        const now = Date.now();
        if (storedUntil > now) {
          updateState({ tempRemainingMs: storedUntil - now });
        } else {
          checkTempExpiry();
        }
      }, 60000);
    }

    return () => {
      listeners.delete(handleUpdate);
      if (localMinuteTicker !== null) {
        clearInterval(localMinuteTicker);
      }
    };
  }, []);

  return {
    billingAvailable: snapshot.billingAvailable,
    isPremium: snapshot.isPremium,
    isTempAdFree: snapshot.isTempAdFree,
    isAdFree: snapshot.isAdFree,
    price: snapshot.price,
    tempRemainingMs: snapshot.tempRemainingMs,
    buyRemoveAds: () => {
      triggerBuyRemoveAds();
    },
    watchRewardedAd: () => {
      triggerWatchRewardedAd();
    },
    resetStatus: () => {
      resetSimulatedAdFreeStatus();
    },
  };
}
