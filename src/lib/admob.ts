import {
  AdMob,
  InterstitialAdPluginEvents,
  MaxAdContentRating,
} from '@capacitor-community/admob';
import { isNative } from './platform';

// ── Ad ID Config ─────────────────────────────────────────────
// 本番リリース前に PROD の値を差し替えてください
const IS_TESTING = import.meta.env.DEV;

const AD_CONFIG = {
  // iOS テスト用 App ID（Google 公式）
  appId: IS_TESTING
    ? 'ca-app-pub-3940256099942544~1458002511'
    : 'YOUR_PROD_APP_ID', // ← 本番 App ID に差し替え

  // iOS テスト用インタースティシャル Ad ID（Google 公式）
  interstitialId: IS_TESTING
    ? 'ca-app-pub-3940256099942544/4411468910'
    : 'YOUR_PROD_INTERSTITIAL_ID', // ← 本番 Ad ID に差し替え
};

const COOLDOWN_MS = 3 * 60 * 1000; // 3分クールダウン
let lastAdShownAt = 0;

// ── Initialize ───────────────────────────────────────────────
let initStarted = false;

export async function initAdMob(): Promise<void> {
  if (!isNative || initStarted) return;
  initStarted = true;
  try {
    await AdMob.initialize({
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
      maxAdContentRating: MaxAdContentRating.General,
    });
    // ATT ダイアログ（iOS 14+）
    await AdMob.requestTrackingAuthorization();
    // 広告の音で音楽が止まらないようにミュート
    await AdMob.setApplicationMuted({ muted: true });
  } catch (err) {
    console.warn('[AdMob] initialize failed:', err);
  }
}

// ── Show Interstitial ────────────────────────────────────────
// 広告を表示し、閉じられたら resolve する。
// クールダウン中・読み込み失敗時もそのまま resolve して処理を継続させる。
export async function showInterstitialAd(): Promise<void> {
  if (!isNative) return;

  const now = Date.now();
  if (now - lastAdShownAt < COOLDOWN_MS) return;

  try {
    await AdMob.prepareInterstitial({
      adId: AD_CONFIG.interstitialId,
      isTesting: IS_TESTING,
    });

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        lastAdShownAt = Date.now();
        resolve();
      };

      AdMob.addListener(InterstitialAdPluginEvents.Dismissed, done);
      AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () => {
        if (!settled) { settled = true; resolve(); }
      });

      AdMob.showInterstitial().catch(() => {
        if (!settled) { settled = true; resolve(); }
      });
    });
  } catch (err) {
    // 読み込み失敗などはすべて無視して処理を続ける
    console.warn('[AdMob] showInterstitial failed:', err);
  }
}
