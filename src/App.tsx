import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  PenlightConfig,
  StickerItem,
  SavedProject,
  MyPart
} from './types';
import { getAllMyParts, deleteMyPart, getAllMyPartsFromIDB } from './lib/myPartsDB';
import { storageGet, storageSet, storageRemove } from './lib/storage';
import { INSERT_DEFAULTS } from './lib/insertDefaults';
import { APP_BG_CLASS } from './lib/uiConstants';
import { isNative } from './lib/platform';
import { initAdMob } from './lib/admob';
import { preloadImages, HOME_IMAGES } from './lib/preloadImages';
import { SplashScreen } from '@capacitor/splash-screen';
import { DesktopAppView } from './components/desktop/DesktopAppView';
import { MobileAppView } from './components/mobile/MobileAppView';
import { toPng } from 'html-to-image';
import confetti from 'canvas-confetti';
import { 
  Smartphone, 
  Monitor, 
  RotateCcw,
  Eye,
  Trash2
} from 'lucide-react';

const INITIAL_CONFIG: PenlightConfig = {
  baseType: 'classic',
  domeColor: '#bae6fd',
  domeOpacity: 0.5,
  glowColor: '#FF3C6E',
  glowIntensity: 0.85,
  isLightOn: true,
  glowMode: 'solid',
  strapColor: '#ffd1dc',
  ringColor: '#cbd5e1',
  insidePhotoUrl: null,
};

// サンプル用の初期パーツ（ギャラリーのサンプルプロジェクトとリセット機能で使用）
const INITIAL_STICKERS_SAMPLE: StickerItem[] = [
  // Big Couture Pink & Sky-Blue Satin Ribbon at collar
  {
    id: 'init-ribbon-1',
    name: 'クチュールサテンリボン（ピンク＆ブルー）',
    category: 'ribbon',
    x: 50,
    y: 53,
    scale: 1.05,
    rotation: 0,
    zIndex: 10,
    type: '3d-png',
    imageUrl: '/assets/hires/ribbon_couture.png',
    opacity: 1,
  },
  // Swarovski pearl-encrusted heart above oshi photo
  {
    id: 'init-heart-1',
    name: 'スワロフスキーハート（パール囲み）',
    category: 'heart',
    x: 50,
    y: 22,
    scale: 0.75,
    rotation: 0,
    zIndex: 12,
    type: '3d-png',
    imageUrl: '/assets/hires/gem_heart_pearl.png',
    opacity: 1,
  },
  // 3D "LOVE" bubble text lettering
  {
    id: 'init-text-1',
    name: '文字「LOVE」',
    category: 'text',
    x: 50,
    y: 43,
    scale: 0.85,
    rotation: 0,
    zIndex: 14,
    type: 'text',
    text: 'LOVE',
    textColor: '#ff6584',
    textBorderColor: '#ffffff',
    opacity: 1,
  },
  // Cyan crystal star
  {
    id: 'init-star-1',
    name: 'クリスタルスター（シアン）',
    category: 'star',
    x: 72,
    y: 25,
    scale: 0.65,
    rotation: 15,
    zIndex: 15,
    type: '3d-png',
    imageUrl: '/assets/stickers/star_cyan_gem.png',
    opacity: 1,
  },
  // Gold twinkle star
  {
    id: 'init-star-2',
    name: 'キラキラスター（ゴールド）',
    category: 'star',
    x: 28,
    y: 27,
    scale: 0.6,
    rotation: -15,
    zIndex: 15,
    type: '3d-png',
    imageUrl: '/assets/stickers/star_gold_twinkle.png',
    opacity: 1,
  },
  // Rhinestones along dome rim
  {
    id: 'init-rhine-1',
    name: 'ストーン（ピュアピンク）',
    category: 'rhinestone',
    x: 43,
    y: 14,
    scale: 0.5,
    rotation: 0,
    zIndex: 16,
    type: '3d-png',
    imageUrl: '/assets/stickers/rhinestone_pink.png',
    opacity: 1,
  },
  {
    id: 'init-rhine-2',
    name: 'ストーン（ピュアピンク）',
    category: 'rhinestone',
    x: 57,
    y: 14,
    scale: 0.5,
    rotation: 0,
    zIndex: 16,
    type: '3d-png',
    imageUrl: '/assets/stickers/rhinestone_pink.png',
    opacity: 1,
  },
];

// 新規デコ開始時の初期パーツ（空：ペンライト本体のみ表示）
const INITIAL_STICKERS: StickerItem[] = [];

export const App: React.FC = () => {
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [config, setConfig] = useState<PenlightConfig>(INITIAL_CONFIG);
  const [stickers, setStickers] = useState<StickerItem[]>(INITIAL_STICKERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showDecorations, setShowDecorations] = useState<boolean>(true);

  // Undo / Redo History
  const [history, setHistory] = useState<{ config: PenlightConfig; stickers: StickerItem[] }[]>([
    { config: INITIAL_CONFIG, stickers: [] },
  ]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  // Saved Projects — web: synchronous localStorage / native: async Filesystem
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>(() => {
    if (isNative) return []; // loaded async in useEffect below
    try {
      const stored = localStorage.getItem('lightdeco_saved_projects_v3');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      // ignore
    }
    return [];
  });

  const [myParts, setMyParts] = useState<MyPart[]>([]);

  const canvasRef = useRef<HTMLDivElement>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(false);

  // Refs for stale-closure-safe commit
  const stickersRef = useRef(stickers);
  const configRef = useRef(config);
  const historyRef = useRef(history);
  const historyIndexRef = useRef(historyIndex);
  stickersRef.current = stickers;
  configRef.current = config;
  historyRef.current = history;
  historyIndexRef.current = historyIndex;

  // Draft prompt — web: synchronous localStorage / native: async Filesystem
  const [draftPrompt, setDraftPrompt] = useState<{ config: PenlightConfig; stickers: StickerItem[] } | null>(() => {
    if (isNative) return null; // loaded async in useEffect below
    try {
      const stored = localStorage.getItem('lightdeco_draft_v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.stickers?.length > 0) return parsed;
      }
    } catch { /* ignore */ }
    return null;
  });

  // Native: 初回起動時に localStorage / IndexedDB → Filesystem へマイグレーション後、データをロード
  useEffect(() => {
    if (!isNative) return;

    async function initNativeStorage() {
      const migrated = localStorage.getItem('lightdeco_fs_migrated_v1');
      if (!migrated) {
        // saved projects
        const lsProjects = localStorage.getItem('lightdeco_saved_projects_v3');
        if (lsProjects) await storageSet('lightdeco_saved_projects_v3', lsProjects);

        // draft
        const lsDraft = localStorage.getItem('lightdeco_draft_v1');
        if (lsDraft) await storageSet('lightdeco_draft_v1', lsDraft);

        // text suggestions
        const lsTexts = localStorage.getItem('lightdeco_added_texts_v1');
        if (lsTexts) await storageSet('lightdeco_added_texts_v1', lsTexts);

        // MyParts: IndexedDB → Filesystem
        try {
          const idbParts = await getAllMyPartsFromIDB();
          if (idbParts.length > 0) {
            await storageSet('myparts', JSON.stringify(idbParts));
          }
        } catch { /* ignore */ }

        localStorage.setItem('lightdeco_fs_migrated_v1', '1');
      }

      // Load saved projects
      const projectsStr = await storageGet('lightdeco_saved_projects_v3');
      if (projectsStr) {
        try { setSavedProjects(JSON.parse(projectsStr)); } catch { /* ignore */ }
      }

      // Load draft prompt
      const draftStr = await storageGet('lightdeco_draft_v1');
      if (draftStr) {
        try {
          const parsed = JSON.parse(draftStr);
          if (parsed?.stickers?.length > 0) setDraftPrompt(parsed);
        } catch { /* ignore */ }
      }
    }

    // データとホーム画面の画像がそろってからスプラッシュを消す
    Promise.all([
      initNativeStorage().catch(console.error),
      preloadImages(HOME_IMAGES),
    ]).finally(() => {
      setTimeout(async () => {
        await SplashScreen.hide({ fadeOutDuration: 300 }).catch(console.error);
        // 広告の初期化と追跡許可の確認は、ホーム画面が出た後に行う
        setTimeout(initAdMob, 1000);
      }, 400);
    });
  }, []);

  useEffect(() => {
    if (window.innerWidth < 768) {
      setViewMode('mobile');
    }
  }, []);

  // Auto-save draft 2 seconds after any change (skip initial mount)
  useEffect(() => {
    if (!isMountedRef.current) {
      isMountedRef.current = true;
      return;
    }
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      storageSet('lightdeco_draft_v1', JSON.stringify({ config, stickers })).catch(() => {});
    }, 2000);
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [config, stickers]);

  useEffect(() => {
    getAllMyParts().then(setMyParts).catch(console.error);
  }, []);

  const handleAddMyPart = (part: MyPart) => {
    setMyParts((prev) => [part, ...prev]);
  };

  const handleDeleteMyPart = async (id: string) => {
    await deleteMyPart(id);
    setMyParts((prev) => prev.filter((p) => p.id !== id));
  };

  const pushHistory = (newConfig: PenlightConfig, newStickers: StickerItem[]) => {
    const nextHistory = history.slice(0, historyIndex + 1);
    nextHistory.push({
      config: { ...newConfig },
      stickers: newStickers.map((s) => ({ ...s })),
    });
    if (nextHistory.length > 25) {
      nextHistory.shift();
    }
    setHistory(nextHistory);
    setHistoryIndex(nextHistory.length - 1);
  };

  // Stable callback: push current state to history (called on drag end / arrow tap)
  const handleCommitSticker = useCallback(() => {
    const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    nextHistory.push({
      config: { ...configRef.current },
      stickers: stickersRef.current.map((s) => ({ ...s })),
    });
    if (nextHistory.length > 25) nextHistory.shift();
    setHistory(nextHistory);
    setHistoryIndex(nextHistory.length - 1);
  }, []);

  const handleUndo = () => {
    if (historyIndex > 0) {
      const prev = history[historyIndex - 1];
      setConfig(prev.config);
      setStickers(prev.stickers);
      setHistoryIndex(historyIndex - 1);
      setSelectedId(null);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const next = history[historyIndex + 1];
      setConfig(next.config);
      setStickers(next.stickers);
      setHistoryIndex(historyIndex + 1);
      setSelectedId(null);
    }
  };

  const handleUpdateConfig = (updates: Partial<PenlightConfig>) => {
    const updated = { ...config, ...updates };
    setConfig(updated);
    pushHistory(updated, stickers);
  };

  const handleAddSticker = (newSticker: Omit<StickerItem, 'id' | 'zIndex'>) => {
    // Replace existing insert when adding a new one (dome accepts only 1 insert)
    const isInsert = newSticker.layer === 'insert' || newSticker.category === 'insert';
    const base = isInsert
      ? stickers.filter((s) => s.layer !== 'insert' && s.category !== 'insert')
      : stickers;
    const maxZ = base.length > 0 ? Math.max(...base.map((s) => s.zIndex)) : 10;
    const item: StickerItem = {
      ...newSticker,
      id: `sticker-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      zIndex: maxZ + 1,
    };
    const updated = [...base, item];
    setStickers(updated);
    setSelectedId(item.id);
    pushHistory(config, updated);
  };

  const handleUpdateSticker = (id: string, updates: Partial<StickerItem>) => {
    const updated = stickers.map((s) => (s.id === id ? { ...s, ...updates } : s));
    setStickers(updated);
  };

  const handleDeleteSticker = (id: string) => {
    const updated = stickers.filter((s) => s.id !== id);
    setStickers(updated);
    if (selectedId === id) setSelectedId(null);
    pushHistory(config, updated);
  };

  const handleDuplicateSticker = (id: string) => {
    const target = stickers.find((s) => s.id === id);
    if (!target) return;
    const maxZ = Math.max(...stickers.map((s) => s.zIndex));
    const duplicate: StickerItem = {
      ...target,
      id: `sticker-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      x: Math.min(95, target.x + 4),
      y: Math.min(95, target.y + 4),
      zIndex: maxZ + 1,
    };
    const updated = [...stickers, duplicate];
    setStickers(updated);
    setSelectedId(duplicate.id);
    pushHistory(config, updated);
  };

  const handleBringForward = (id: string) => {
    const index = stickers.findIndex((s) => s.id === id);
    if (index === -1 || index === stickers.length - 1) return;
    const updated = [...stickers];
    const item = updated[index];
    const higherZ = updated[index + 1].zIndex + 1;
    item.zIndex = higherZ;
    updated.splice(index, 1);
    updated.push(item);
    setStickers(updated);
    pushHistory(config, updated);
  };

  const handleSendBackward = (id: string) => {
    const index = stickers.findIndex((s) => s.id === id);
    if (index <= 0) return;
    const updated = [...stickers];
    const item = updated[index];
    const lowerZ = Math.max(1, updated[index - 1].zIndex - 1);
    item.zIndex = lowerZ;
    updated.splice(index, 1);
    updated.unshift(item);
    setStickers(updated);
    pushHistory(config, updated);
  };

  const handleSaveCurrentDesign = () => {
    const date = new Date().toLocaleDateString('ja-JP');
    const newProject: SavedProject = {
      id: `project-${Date.now()}`,
      name: date,
      date,
      config: { ...config },
      stickers: [...stickers],
      isDraft: true,
    };
    const updated = [newProject, ...savedProjects];
    setSavedProjects(updated);
    storageSet('lightdeco_saved_projects_v3', JSON.stringify(updated)).catch(() => {});
  };

  const handleSaveCompleteDesign = () => {
    storageRemove('lightdeco_draft_v1').catch(() => {});
    // 内容が同じ完成デザインがあれば、重複して追加しない
    const content = JSON.stringify([config, stickers]);
    if (savedProjects.some(p => !p.isDraft && JSON.stringify([p.config, p.stickers]) === content)) return;

    const nextNum = savedProjects.length + 1;
    const newProject: SavedProject = {
      id: `project-${Date.now()}`,
      name: `マイペンライト #${nextNum}`,
      date: new Date().toLocaleDateString('ja-JP'),
      config: { ...config },
      stickers: [...stickers],
      isDraft: false,
    };
    const updated = [newProject, ...savedProjects];
    setSavedProjects(updated);
    storageSet('lightdeco_saved_projects_v3', JSON.stringify(updated)).catch(() => {});
  };

  const handleLoadProject = (project: SavedProject) => {
    setConfig({ ...project.config });
    // Migrate insert stickers to current dome-center position/scale
    const migrated = project.stickers.map((s) =>
      (s.category === 'insert' || s.layer === 'insert')
        ? { ...s, x: INSERT_DEFAULTS.x, y: INSERT_DEFAULTS.y, scale: INSERT_DEFAULTS.scale }
        : s
    );
    // Deduplicate: keep only the last insert sticker
    const inserts = migrated.filter((s) => s.category === 'insert' || s.layer === 'insert');
    const nonInserts = migrated.filter((s) => s.category !== 'insert' && s.layer !== 'insert');
    const finalStickers = inserts.length > 1
      ? [...nonInserts, inserts[inserts.length - 1]]
      : migrated;
    setStickers(finalStickers);
    setSelectedId(null);
    pushHistory(project.config, finalStickers);
  };

  const handleDeleteProject = (id: string) => {
    const updated = savedProjects.filter((p) => p.id !== id);
    setSavedProjects(updated);
    storageSet('lightdeco_saved_projects_v3', JSON.stringify(updated)).catch(() => {});
  };

  const handleRenameProject = (id: string, newName: string) => {
    const updated = savedProjects.map((p) => p.id === id ? { ...p, name: newName } : p);
    setSavedProjects(updated);
    storageSet('lightdeco_saved_projects_v3', JSON.stringify(updated)).catch(() => {});
  };

  const handleNewDeco = () => {
    setStickers([]);
    setConfig(INITIAL_CONFIG);
    setSelectedId(null);
    pushHistory(INITIAL_CONFIG, []);
  };

  const handleClearAllDecorations = () => {
    if (confirm('すべてのパーツを削除しますか？\nこの操作は元に戻せません。')) {
      setStickers([]);
      setConfig(prev => ({ ...prev, insidePhotoUrl: null }));
      setSelectedId(null);
      pushHistory({ ...config, insidePhotoUrl: null }, []);
    }
  };

  const handleResetToDefault = () => {
    if (confirm('キャンバスの配置をサンプルデコにリセットしますか？')) {
      setConfig(INITIAL_CONFIG);
      setStickers(INITIAL_STICKERS_SAMPLE);
      setSelectedId(null);
      pushHistory(INITIAL_CONFIG, INITIAL_STICKERS_SAMPLE);
    }
  };

  const handleExportImage = async () => {
    const element = canvasRef.current || document.getElementById('canvas-bg-layer')?.parentElement;
    if (!element) return;

    try {
      setSelectedId(null);

      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#ff9ebb', '#ff6584', '#38bdf8', '#c084fc', '#fef08a'],
      });

      const dataUrl = await toPng(element, {
        quality: 0.95,
        pixelRatio: 2,
      });

      const link = document.createElement('a');
      link.download = `LightDeco_MyLightstick_${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to export image:', err);
      alert('画像の保存に失敗しました。もう一度お試しください。');
    }
  };

  const handleLoadDraft = (draft: { config: PenlightConfig; stickers: StickerItem[] }) => {
    const migrated = draft.stickers.map((s) =>
      (s.category === 'insert' || s.layer === 'insert')
        ? { ...s, x: INSERT_DEFAULTS.x, y: INSERT_DEFAULTS.y, scale: INSERT_DEFAULTS.scale }
        : s
    );
    const inserts = migrated.filter((s) => s.category === 'insert' || s.layer === 'insert');
    const nonInserts = migrated.filter((s) => s.category !== 'insert' && s.layer !== 'insert');
    const finalStickers = inserts.length > 1 ? [...nonInserts, inserts[inserts.length - 1]] : migrated;
    setConfig(draft.config);
    setStickers(finalStickers);
    setSelectedId(null);
    pushHistory(draft.config, finalStickers);
  };

  // ---- Native (iPhone app) render ----
  if (isNative) {
    return (
      <MobileAppView
        config={config}
        stickers={stickers}
        selectedId={selectedId}
        onSelectSticker={setSelectedId}
        onUpdateSticker={handleUpdateSticker}
        onCommitSticker={handleCommitSticker}
        onDeleteSticker={handleDeleteSticker}
        onDuplicateSticker={handleDuplicateSticker}
        onSendBackward={handleSendBackward}
        onAddSticker={handleAddSticker}
        onUpdateConfig={handleUpdateConfig}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={historyIndex > 0}
        canRedo={historyIndex < history.length - 1}
        onSaveCurrentDesign={handleSaveCurrentDesign}
        onSaveCompleteDesign={handleSaveCompleteDesign}
        savedProjects={savedProjects}
        onLoadProject={handleLoadProject}
        onDeleteProject={handleDeleteProject}
        onRenameProject={handleRenameProject}
        onExportImage={handleExportImage}
        onNewDeco={handleNewDeco}
        myParts={myParts}
        onAddMyPart={handleAddMyPart}
        onDeleteMyPart={handleDeleteMyPart}
        nativeMode
      />
    );
  }

  // ---- Browser (Web) render ----
  return (
    <div className={`min-h-screen flex flex-col ${APP_BG_CLASS} text-slate-700`}>
      {/* Draft resume prompt */}
      {draftPrompt && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-7 mx-4 max-w-sm w-full shadow-2xl text-center">
            <div className="text-3xl mb-3">✨</div>
            <h3 className="font-extrabold text-lg text-slate-800 mb-1.5">前回の続きがあります</h3>
            <p className="text-sm text-slate-500 mb-6">前回の作業を続けますか？</p>
            <div className="flex gap-3">
              <button
                onClick={() => { handleLoadDraft(draftPrompt); setDraftPrompt(null); }}
                className="flex-1 py-3 bg-gradient-to-r from-pink-400 to-rose-400 text-white font-extrabold rounded-full shadow-cute transition active:scale-95"
              >
                続きから
              </button>
              <button
                onClick={() => { storageRemove('lightdeco_draft_v1').catch(() => {}); setDraftPrompt(null); }}
                className="flex-1 py-3 border border-slate-200 text-slate-600 font-bold rounded-full transition hover:bg-slate-50 active:scale-95"
              >
                新しく作る
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Top Header */}
      <header className="h-[68px] bg-white/95 backdrop-blur-md border-b border-pink-100 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-40 shadow-xs">
        {/* Left Title Logo */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="font-cursive text-2xl sm:text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-pink-500 via-rose-400 to-blue-400 drop-shadow-xs">
              Light Deco ♡
            </span>
          </div>
          <span className="hidden lg:inline text-xs font-bold text-pink-500/90 tracking-wide bg-pink-50 px-3 py-1 rounded-full border border-pink-100">
            ＼ あなただけの推しペンライトをデコろう ／
          </span>
        </div>

        {/* Center / Right Mode Switcher & Deco Toggle */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Toggle View Bare Penlight vs Decorated */}
          <button
            onClick={() => setShowDecorations(!showDecorations)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all border ${
              !showDecorations
                ? 'bg-purple-600 text-white border-purple-500 shadow-cute'
                : 'bg-white text-slate-600 border-pink-200 hover:bg-pink-50 hover:text-pink-600'
            }`}
            title="デコレーションの表示/非表示を切り替え"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{showDecorations ? '素のペンライトを見る' : 'デコを表示する'}</span>
            <span className="sm:hidden">{showDecorations ? '素の状態' : 'デコ表示'}</span>
          </button>

          <div className="flex items-center bg-pink-50/80 p-1 rounded-2xl border border-pink-100">
            <button
              onClick={() => setViewMode('desktop')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                viewMode === 'desktop'
                  ? 'bg-white text-pink-600 shadow-cute'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Web試作品 (PC・タブレット)</span>
              <span className="sm:hidden">Web版</span>
            </button>
            <button
              onClick={() => setViewMode('mobile')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                viewMode === 'mobile'
                  ? 'bg-white text-pink-600 shadow-cute'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">スマホアプリ版</span>
              <span className="sm:hidden">スマホ版</span>
            </button>
          </div>

          <button
            onClick={handleClearAllDecorations}
            className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition"
            title="デコを全消去してまっさらにする"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          <button
            onClick={handleResetToDefault}
            className="p-2 rounded-xl text-slate-400 hover:text-pink-600 hover:bg-pink-50 transition"
            title="サンプル完成デコに戻す"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Viewport Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {viewMode === 'desktop' ? (
          <DesktopAppView
            config={showDecorations ? config : { ...config, insidePhotoUrl: null }}
            stickers={showDecorations ? stickers : []}
            selectedId={selectedId}
            onSelectSticker={setSelectedId}
            onUpdateSticker={handleUpdateSticker}
            onCommitSticker={handleCommitSticker}
            onDeleteSticker={handleDeleteSticker}
            onDuplicateSticker={handleDuplicateSticker}
            onBringForward={handleBringForward}
            onSendBackward={handleSendBackward}
            onAddSticker={handleAddSticker}
            onUpdateConfig={handleUpdateConfig}
            onUndo={handleUndo}
            onRedo={handleRedo}
            canUndo={historyIndex > 0}
            canRedo={historyIndex < history.length - 1}
            onSaveCurrentDesign={handleSaveCurrentDesign}
            savedProjects={savedProjects}
            onLoadProject={handleLoadProject}
            onDeleteProject={handleDeleteProject}
            onExportImage={handleExportImage}
            canvasRef={canvasRef}
            myParts={myParts}
            onAddMyPart={handleAddMyPart}
            onDeleteMyPart={handleDeleteMyPart}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-3 sm:p-6 bg-gradient-to-br from-pink-100/30 via-purple-100/20 to-blue-100/30">
            <MobileAppView
              config={showDecorations ? config : { ...config, insidePhotoUrl: null }}
              stickers={showDecorations ? stickers : []}
              selectedId={selectedId}
              onSelectSticker={setSelectedId}
              onUpdateSticker={handleUpdateSticker}
              onCommitSticker={handleCommitSticker}
              onDeleteSticker={handleDeleteSticker}
              onDuplicateSticker={handleDuplicateSticker}
              onSendBackward={handleSendBackward}
              onAddSticker={handleAddSticker}
              onUpdateConfig={handleUpdateConfig}
              onUndo={handleUndo}
              onRedo={handleRedo}
              canUndo={historyIndex > 0}
              canRedo={historyIndex < history.length - 1}
              onSaveCurrentDesign={handleSaveCurrentDesign}
              onSaveCompleteDesign={handleSaveCompleteDesign}
              savedProjects={savedProjects}
              onLoadProject={handleLoadProject}
              onDeleteProject={handleDeleteProject}
              onRenameProject={handleRenameProject}
              onExportImage={handleExportImage}
              onNewDeco={handleNewDeco}
              myParts={myParts}
              onAddMyPart={handleAddMyPart}
              onDeleteMyPart={handleDeleteMyPart}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
