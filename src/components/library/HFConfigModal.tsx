import React, { useState, useEffect, useCallback } from 'react';
import { Cloud, Check, Key, Database, RefreshCw, Info, HardDrive, Trash2 } from 'lucide-react';
import { Modal } from '../common/Modal';
import { getHFConfig, saveHFConfig } from '../../services/hfStorage';
import {
  getCacheStats,
  clearAllRangeChunks,
  clearAllOfflineBooks,
  clearSearchIndexCache,
  CacheStats,
} from '../../services/pdfCacheService';

interface HFConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshCatalog: () => void;
}

function formatStorageSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function HFConfigModal({ isOpen, onClose, onRefreshCatalog }: HFConfigModalProps) {
  const [source, setSource] = useState<'hf' | 'local'>('hf');
  const [hfRepo, setHfRepo] = useState('');
  const [hfToken, setHfToken] = useState('');
  const [saved, setSaved] = useState(false);

  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const [confirmOfflineClear, setConfirmOfflineClear] = useState(false);

  const loadStats = useCallback(async () => {
    const stats = await getCacheStats();
    setCacheStats(stats);
  }, []);

  useEffect(() => {
    if (isOpen) {
      const current = getHFConfig();
      setSource(current.source);
      setHfRepo(current.hfRepo);
      setHfToken(current.hfToken);
      setCacheNotice(null);
      setConfirmOfflineClear(false);
      void loadStats();
    }
  }, [isOpen, loadStats]);

  const handleSave = () => {
    saveHFConfig({
      source,
      hfRepo,
      hfToken,
    });
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
      onRefreshCatalog();
    }, 500);
  };

  const handleClearStreamCache = async () => {
    await clearAllRangeChunks();
    await loadStats();
    setCacheNotice('Cleared cached PDF streaming chunks.');
  };

  const handleClearSearchIndex = async () => {
    await clearSearchIndexCache();
    setCacheNotice('Cleared local search index cache. Reloading...');
    onRefreshCatalog();
  };

  const handleClearOfflineBooks = async () => {
    if (!confirmOfflineClear) {
      setConfirmOfflineClear(true);
      return;
    }
    await clearAllOfflineBooks();
    await loadStats();
    setConfirmOfflineClear(false);
    setCacheNotice('Removed all offline pinned PDF books.');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Cloud Storage & Dataset Settings">
      <div className="space-y-5">
        <div>
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">
            Storage Provider
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSource('local')}
              className={`p-3.5 rounded-xl border flex items-center gap-3 transition-all ${
                source === 'local'
                  ? 'bg-sky-500/15 border-sky-500 text-main font-medium shadow-sm'
                  : 'bg-surface-elevated/60 border-subtle text-muted hover:border-strong'
              }`}
            >
              <Database className="w-5 h-5 text-sky-500 shrink-0" />
              <div className="text-left">
                <div className="text-sm font-semibold">Local Storage</div>
                <div className="text-[11px] text-muted">Direct files from public/data</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSource('hf')}
              className={`p-3.5 rounded-xl border flex items-center gap-3 transition-all ${
                source === 'hf'
                  ? 'bg-sky-500/15 border-sky-500 text-main font-medium shadow-sm'
                  : 'bg-surface-elevated/60 border-subtle text-muted hover:border-strong'
              }`}
            >
              <Cloud className="w-5 h-5 text-sky-500 shrink-0" />
              <div className="text-left">
                <div className="text-sm font-semibold">Hugging Face Dataset CDN</div>
                <div className="text-[11px] text-muted">Online reading & hybrid search</div>
              </div>
            </button>
          </div>
        </div>

        {source === 'hf' && (
          <div className="space-y-4 animate-fade-in">
            <div>
              <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-1.5">
                Hugging Face Dataset Repository
              </label>
              <input
                type="text"
                value={hfRepo}
                onChange={(e) => setHfRepo(e.target.value)}
                placeholder="learner20011/CloverTexts-Data"
                className="w-full px-4 py-2.5 rounded-xl bg-surface-elevated/60 border border-subtle focus:border-sky-500 text-main text-sm outline-none"
              />
              <p className="text-[11px] text-dim mt-1">
                Streams linearized PDFs & pre-built Arctic hybrid search index from:{' '}
                <code className="text-sky-600 dark:text-sky-400 font-mono break-all">
                  https://huggingface.co/datasets/{hfRepo || '<repo>'}/resolve/main/
                </code>
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1.5 flex items-center justify-between">
                <span>HF Read Token (Optional)</span>
                <span className="text-[11px] text-dim lowercase font-normal">
                  Only needed if dataset is private
                </span>
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={hfToken}
                  onChange={(e) => setHfToken(e.target.value)}
                  placeholder="hf_..."
                  className="w-full px-4 py-2.5 pl-10 rounded-xl bg-surface-elevated/60 border border-subtle focus:border-sky-500 text-main text-sm outline-none"
                />
                <Key className="w-4 h-4 text-dim absolute left-3.5 top-3" />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/20 flex gap-3 text-xs text-sky-800 dark:text-sky-300">
              <Info className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400 mt-0.5" />
              <div>
                To add new books locally (Hybrid OCR + Linearization + Arctic Vectors + 1-click HF upload), run on your PC:
                <div className="mt-1.5 font-mono text-[11px] bg-slate-900 p-2 rounded border border-white/10 text-sky-200">
                  npm run studio
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Local Browser Cache & Offline Storage Management */}
        <div className="p-3.5 rounded-2xl bg-surface-elevated/50 border border-subtle space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-main">
              <HardDrive className="w-4 h-4 text-sky-500" />
              <span>Browser Cache & Offline Storage</span>
            </div>
            {cacheStats && (
              <span className="text-[11px] font-mono text-dim">
                {cacheStats.offlineBooksCount} offline ({formatStorageSize(cacheStats.offlineBytes)}) •{' '}
                {cacheStats.rangeChunksCount} chunks ({formatStorageSize(cacheStats.rangeChunksBytes)})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleClearStreamCache}
              className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-elevated border border-subtle text-xs font-medium text-muted hover:text-main transition-colors flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5 text-sky-500" />
              <span>Clear Stream Cache</span>
            </button>

            <button
              type="button"
              onClick={handleClearSearchIndex}
              className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-elevated border border-subtle text-xs font-medium text-muted hover:text-main transition-colors flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-500" />
              <span>Refresh Search Index</span>
            </button>

            {cacheStats && cacheStats.offlineBooksCount > 0 && (
              <button
                type="button"
                onClick={handleClearOfflineBooks}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-1.5 ml-auto ${
                  confirmOfflineClear
                    ? 'bg-rose-500 text-white border-rose-500'
                    : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/30'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {confirmOfflineClear ? 'Click Again to Confirm' : 'Clear Offline Books'}
                </span>
              </button>
            )}
          </div>

          {cacheNotice && (
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              {cacheNotice}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-subtle">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-muted hover:text-main hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold flex items-center gap-2 shadow-lg shadow-sky-600/30 transition-all"
          >
            {saved ? <Check className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
            <span>{saved ? 'Saved!' : 'Save & Reload'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
