export type AdKind = 'rewarded' | 'interstitial';

export interface LudoExternalAdSdk {
  approved?: boolean;
  bannerLoaded?: boolean;
  isBannerReady?: (placement?: string) => boolean;
  preloadInterstitial?: (placement: string) => Promise<void> | void;
  isInterstitialReady?: (placement: string) => boolean;
  showInterstitial?: (placement: string) => Promise<boolean | void> | boolean | void;
  preloadRewarded?: (placement: string) => Promise<void> | void;
  isRewardedReady?: (placement: string) => boolean;
  showRewarded?: (placement: string) => Promise<boolean | void> | boolean | void;
}

declare global {
  interface Window {
    __LUDO_AD_SDK__?: LudoExternalAdSdk;
  }
}

export interface ShowAdOptions {
  placement: string;
  force?: boolean;
  label?: string;
  onAdComplete?: () => void;
  onAdError?: (reason?: string) => void;
}

export interface ShowAdResult {
  shown: boolean;
  skippedReason?: 'grace_period' | 'not_ready' | 'timeout' | 'busy' | 'error';
}

export interface AdOverlayState {
  open: boolean;
  kind: AdKind;
  placement: string;
  label: string;
  totalSeconds: number;
  secondsRemaining: number;
  canCloseEarlyForfeit: boolean;
  startedAt: number;
}

export const AD_FREE_GRACE_MS = 35_000;
export const INTERSTITIAL_SHOW_TIMEOUT_MS = 2_500;
export const FALLBACK_REWARDED_SECONDS = 5;
export const FALLBACK_INTERSTITIAL_SECONDS = 3;

const inFlightPreloads = new Map<string, Promise<boolean>>();
const readyPlacements = new Set<string>();
let lastAdCompletedAt = 0;

let activeOverlay: AdOverlayState | null = null;
let activeFallbackCallbacks: {
  onComplete: () => void;
  onError: (reason?: string) => void;
  placement: string;
  kind: AdKind;
} | null = null;
let fallbackInterval: ReturnType<typeof setInterval> | null = null;
const overlayListeners = new Set<(state: AdOverlayState | null) => void>();
const bannerListeners = new Set<(loaded: boolean) => void>();

function getExternalSdk(): LudoExternalAdSdk | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.__LUDO_AD_SDK__;
}

function preloadKey(kind: AdKind, placement: string): string {
  return `${kind}:${placement}`;
}

function notifyOverlayListeners(): void {
  const snapshot = activeOverlay ? { ...activeOverlay } : null;
  overlayListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Keep listeners resilient
    }
  });
}

function clearFallbackTimer(): void {
  if (fallbackInterval !== null) {
    clearInterval(fallbackInterval);
    fallbackInterval = null;
  }
}

export function subscribeAdOverlay(listener: (state: AdOverlayState | null) => void): () => void {
  overlayListeners.add(listener);
  listener(activeOverlay ? { ...activeOverlay } : null);
  return () => {
    overlayListeners.delete(listener);
  };
}

export function getAdOverlayState(): AdOverlayState | null {
  return activeOverlay ? { ...activeOverlay } : null;
}

export function getLastAdCompletedAt(): number {
  return lastAdCompletedAt;
}

export function getAdGraceRemainingMs(nowMs = Date.now()): number {
  if (lastAdCompletedAt <= 0) return 0;
  const elapsed = nowMs - lastAdCompletedAt;
  return Math.max(0, AD_FREE_GRACE_MS - elapsed);
}

export function isWithinAdFreeGracePeriod(nowMs = Date.now()): boolean {
  return getAdGraceRemainingMs(nowMs) > 0;
}

export function markAdCompleted(nowMs = Date.now()): void {
  lastAdCompletedAt = nowMs;
}

export function isBannerAdLoaded(placement = 'hud_banner'): boolean {
  const sdk = getExternalSdk();
  if (!sdk || sdk.approved === false) return false;
  if (typeof sdk.isBannerReady === 'function') {
    try {
      return Boolean(sdk.isBannerReady(placement));
    } catch {
      return false;
    }
  }
  return sdk.bannerLoaded === true;
}

export function notifyBannerAdStatus(): void {
  const loaded = isBannerAdLoaded();
  bannerListeners.forEach((listener) => {
    try {
      listener(loaded);
    } catch {
      // Keep listeners resilient
    }
  });
}

export function subscribeBannerAdStatus(listener: (loaded: boolean) => void): () => void {
  bannerListeners.add(listener);
  listener(isBannerAdLoaded());
  return () => {
    bannerListeners.delete(listener);
  };
}

export function isRewardedAdsEnabled(): boolean {
  const sdk = getExternalSdk();
  return Boolean(
    sdk &&
      sdk.approved !== false &&
      typeof sdk.showRewarded === 'function'
  );
}

export function isInterstitialAdsEnabled(): boolean {
  const sdk = getExternalSdk();
  return Boolean(
    sdk &&
      sdk.approved !== false &&
      typeof sdk.showInterstitial === 'function'
  );
}

export function isInterstitialAdReady(placement = 'default'): boolean {
  if (!isInterstitialAdsEnabled()) return false;
  const sdk = getExternalSdk();
  if (sdk?.isInterstitialReady) {
    try {
      return Boolean(sdk.isInterstitialReady(placement));
    } catch {
      return false;
    }
  }
  return readyPlacements.has(preloadKey('interstitial', placement));
}

export function isRewardedAdReady(placement = 'default'): boolean {
  if (!isRewardedAdsEnabled()) return false;
  const sdk = getExternalSdk();
  if (sdk?.isRewardedReady) {
    try {
      return Boolean(sdk.isRewardedReady(placement));
    } catch {
      return false;
    }
  }
  return readyPlacements.has(preloadKey('rewarded', placement));
}

export function preloadInterstitialAd(placement: string): Promise<boolean> {
  if (!isInterstitialAdsEnabled()) {
    return Promise.resolve(false);
  }
  const key = preloadKey('interstitial', placement);
  const existing = inFlightPreloads.get(key);
  if (existing) return existing;

  const sdk = getExternalSdk();
  if (sdk?.preloadInterstitial) {
    const task = Promise.resolve()
      .then(() => sdk.preloadInterstitial!(placement))
      .then(() => {
        readyPlacements.add(key);
        return sdk.isInterstitialReady ? Boolean(sdk.isInterstitialReady(placement)) : true;
      })
      .catch(() => false)
      .finally(() => {
        inFlightPreloads.delete(key);
      });
    inFlightPreloads.set(key, task);
    return task;
  }

  readyPlacements.add(key);
  return Promise.resolve(true);
}

export function preloadRewardedAd(placement: string): Promise<boolean> {
  if (!isRewardedAdsEnabled()) {
    return Promise.resolve(false);
  }
  const key = preloadKey('rewarded', placement);
  const existing = inFlightPreloads.get(key);
  if (existing) return existing;

  const sdk = getExternalSdk();
  if (sdk?.preloadRewarded) {
    const task = Promise.resolve()
      .then(() => sdk.preloadRewarded!(placement))
      .then(() => {
        readyPlacements.add(key);
        return sdk.isRewardedReady ? Boolean(sdk.isRewardedReady(placement)) : true;
      })
      .catch(() => false)
      .finally(() => {
        inFlightPreloads.delete(key);
      });
    inFlightPreloads.set(key, task);
    return task;
  }

  readyPlacements.add(key);
  return Promise.resolve(true);
}

function openFallbackOverlay(
  kind: AdKind,
  placement: string,
  label: string,
  totalSeconds: number,
  onComplete: () => void,
  onError: (reason?: string) => void
): void {
  clearFallbackTimer();
  activeFallbackCallbacks = { onComplete, onError, placement, kind };
  activeOverlay = {
    open: true,
    kind,
    placement,
    label,
    totalSeconds,
    secondsRemaining: totalSeconds,
    canCloseEarlyForfeit: kind === 'rewarded',
    startedAt: Date.now(),
  };
  notifyOverlayListeners();

  fallbackInterval = setInterval(() => {
    if (!activeOverlay) {
      clearFallbackTimer();
      return;
    }
    const next = Math.max(0, activeOverlay.secondsRemaining - 1);
    activeOverlay = { ...activeOverlay, secondsRemaining: next };
    notifyOverlayListeners();
    if (next <= 0) {
      clearFallbackTimer();
      if (kind === 'interstitial') {
        completeFallbackAd();
      }
    }
  }, 1000);
}

export function completeFallbackAd(): void {
  if (!activeOverlay || !activeFallbackCallbacks) return;
  if (activeOverlay.secondsRemaining > 0) return;

  clearFallbackTimer();
  const { onComplete, placement, kind } = activeFallbackCallbacks;
  activeOverlay = null;
  activeFallbackCallbacks = null;
  notifyOverlayListeners();

  markAdCompleted();
  readyPlacements.delete(preloadKey(kind, placement));
  if (kind === 'interstitial') {
    void preloadInterstitialAd(placement);
  } else {
    void preloadRewardedAd(placement);
  }
  onComplete();
}

export function forfeitFallbackAd(): void {
  if (!activeOverlay || !activeFallbackCallbacks) return;
  if (activeOverlay.kind !== 'rewarded') return;

  clearFallbackTimer();
  const { onError, placement } = activeFallbackCallbacks;
  activeOverlay = null;
  activeFallbackCallbacks = null;
  notifyOverlayListeners();

  readyPlacements.delete(preloadKey('rewarded', placement));
  void preloadRewardedAd(placement);
  onError('forfeited');
}

export async function showInterstitialAd(options: ShowAdOptions): Promise<ShowAdResult> {
  const { placement, force = false, onAdComplete, onAdError } = options;

  if (!isInterstitialAdsEnabled()) {
    onAdComplete?.();
    return { shown: false, skippedReason: 'not_ready' };
  }

  if (activeOverlay) {
    onAdComplete?.();
    return { shown: false, skippedReason: 'busy' };
  }

  if (!force && isWithinAdFreeGracePeriod()) {
    if (!isInterstitialAdReady(placement)) {
      void preloadInterstitialAd(placement);
    }
    onAdComplete?.();
    return { shown: false, skippedReason: 'grace_period' };
  }

  if (!isInterstitialAdReady(placement)) {
    void preloadInterstitialAd(placement);
    onAdComplete?.();
    return { shown: false, skippedReason: 'not_ready' };
  }

  const sdk = getExternalSdk();
  if (sdk?.showInterstitial) {
    let settled = false;
    let timedOut = false;

    const finishSkipTimeout = () => {
      if (settled) return;
      settled = true;
      timedOut = true;
      readyPlacements.delete(preloadKey('interstitial', placement));
      void preloadInterstitialAd(placement);
      onAdComplete?.();
    };

    const timeoutId = setTimeout(finishSkipTimeout, INTERSTITIAL_SHOW_TIMEOUT_MS);

    try {
      const sdkOutcome = await Promise.resolve(sdk.showInterstitial(placement));
      clearTimeout(timeoutId);
      if (settled || timedOut) {
        return { shown: false, skippedReason: 'timeout' };
      }
      settled = true;
      readyPlacements.delete(preloadKey('interstitial', placement));
      void preloadInterstitialAd(placement);

      if (sdkOutcome === false) {
        onAdError?.('sdk_declined');
        return { shown: false, skippedReason: 'error' };
      }

      markAdCompleted();
      onAdComplete?.();
      return { shown: true };
    } catch {
      clearTimeout(timeoutId);
      if (!settled) {
        settled = true;
        readyPlacements.delete(preloadKey('interstitial', placement));
        void preloadInterstitialAd(placement);
        onAdComplete?.();
      }
      return { shown: false, skippedReason: 'error' };
    }
  }

  onAdComplete?.();
  return { shown: false, skippedReason: 'not_ready' };
}

export async function showRewardedAd(options: ShowAdOptions): Promise<ShowAdResult> {
  const { placement, onAdComplete, onAdError } = options;

  if (!isRewardedAdsEnabled()) {
    onAdError?.('not_ready');
    return { shown: false, skippedReason: 'not_ready' };
  }

  if (activeOverlay) {
    onAdError?.('busy');
    return { shown: false, skippedReason: 'busy' };
  }

  const sdk = getExternalSdk();
  if (sdk?.showRewarded) {
    if (!isRewardedAdReady(placement)) {
      const loaded = await preloadRewardedAd(placement);
      if (!loaded) {
        onAdError?.('not_ready');
        return { shown: false, skippedReason: 'not_ready' };
      }
    }

    try {
      const ok = await Promise.resolve(sdk.showRewarded(placement));
      readyPlacements.delete(preloadKey('rewarded', placement));
      void preloadRewardedAd(placement);

      if (ok === false) {
        onAdError?.('forfeited');
        return { shown: false, skippedReason: 'error' };
      }

      markAdCompleted();
      onAdComplete?.();
      return { shown: true };
    } catch {
      readyPlacements.delete(preloadKey('rewarded', placement));
      void preloadRewardedAd(placement);
      onAdError?.('sdk_error');
      return { shown: false, skippedReason: 'error' };
    }
  }

  onAdError?.('not_ready');
  return { shown: false, skippedReason: 'not_ready' };
}

export function resetAdServiceForTests(): void {
  clearFallbackTimer();
  activeOverlay = null;
  activeFallbackCallbacks = null;
  inFlightPreloads.clear();
  readyPlacements.clear();
  lastAdCompletedAt = 0;
  notifyOverlayListeners();
  notifyBannerAdStatus();
}
