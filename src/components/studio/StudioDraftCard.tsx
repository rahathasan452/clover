import React from 'react';
import {
  CheckCircle2,
  Loader2,
  X,
  Plus,
  AlertCircle,
  AlertTriangle,
  Zap,
  Tag,
  SkipForward,
  FolderPlus,
} from 'lucide-react';
import { StagedBookDraft } from './studioUtils';

interface StudioDraftCardProps {
  draft: StagedBookDraft;
  allCategories: string[];
  suggestedPool: string[];
  customTagInput: string;
  isCreatingCategory: boolean;
  newCategoryInput: string;
  isBatchIngesting: boolean;
  isAnyRunning: boolean;
  onUpdateDraft: (localKey: string, patch: Partial<StagedBookDraft>) => void;
  onRemoveDraft: (localKey: string) => void;
  onSetDuplicateAction: (localKey: string, action: 'replace' | 'skip' | 'version') => void;
  onStartCreateCategory: (localKey: string | null) => void;
  onNewCategoryInputChange: (localKey: string, value: string) => void;
  onCommitNewCategory: (localKey: string) => void;
  onToggleTag: (localKey: string, tag: string) => void;
  onCustomTagInputChange: (localKey: string, value: string) => void;
  onRunIngest: (draft: StagedBookDraft) => void;
}

export function StudioDraftCard({
  draft,
  allCategories,
  suggestedPool,
  customTagInput,
  isCreatingCategory,
  newCategoryInput,
  isBatchIngesting,
  isAnyRunning,
  onUpdateDraft,
  onRemoveDraft,
  onSetDuplicateAction,
  onStartCreateCategory,
  onNewCategoryInputChange,
  onCommitNewCategory,
  onToggleTag,
  onCustomTagInputChange,
  onRunIngest,
}: StudioDraftCardProps) {
  return (
    <div className="p-4 rounded-2xl bg-surface-elevated/70 border border-subtle space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex-1 min-w-[220px] grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="sm:col-span-2">
            <label className="text-[10px] font-semibold uppercase text-dim">Title</label>
            <input
              type="text"
              value={draft.title}
              disabled={draft.ingestStatus !== 'draft'}
              onChange={(e) => onUpdateDraft(draft.localKey, { title: e.target.value })}
              className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-surface dark:bg-black/25 border border-subtle text-xs font-semibold text-main outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase text-dim">Author</label>
            <input
              type="text"
              value={draft.author}
              disabled={draft.ingestStatus !== 'draft'}
              onChange={(e) => onUpdateDraft(draft.localKey, { author: e.target.value })}
              className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-surface dark:bg-black/25 border border-subtle text-xs text-main outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isBatchIngesting || draft.ingestStatus === 'running'}
          onClick={() => onRemoveDraft(draft.localKey)}
          className="p-1 text-dim hover:text-rose-400 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Remove from queue"
          aria-label={`Remove ${draft.title} from queue`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Duplicate Contingency Alert & Action Selector */}
      {draft.isDuplicate && draft.duplicateBook && draft.ingestStatus === 'draft' && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-amber-600 dark:text-amber-400 font-semibold">
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              <span>
                Already in library: &ldquo;{draft.duplicateBook.title}&rdquo; (
                {draft.duplicateBook.totalPages} pp.)
              </span>
            </div>
            <span className="font-mono text-[10px] text-amber-500/80">
              id: {draft.duplicateBook.id}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] text-muted font-medium mr-1">Action:</span>
            <button
              type="button"
              onClick={() => onSetDuplicateAction(draft.localKey, 'skip')}
              className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold transition-all ${
                (draft.duplicateAction || 'skip') === 'skip'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-surface text-muted hover:text-main border border-subtle'
              }`}
            >
              Skip (Keep Existing)
            </button>
            <button
              type="button"
              onClick={() => onSetDuplicateAction(draft.localKey, 'replace')}
              className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold transition-all ${
                draft.duplicateAction === 'replace'
                  ? 'bg-sky-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-surface text-muted hover:text-main border border-subtle'
              }`}
            >
              Re-OCR & Overwrite
            </button>
            <button
              type="button"
              onClick={() => onSetDuplicateAction(draft.localKey, 'version')}
              className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold transition-all ${
                draft.duplicateAction === 'version'
                  ? 'bg-purple-600 text-white font-bold shadow-sm'
                  : 'bg-surface text-muted hover:text-main border border-subtle'
              }`}
            >
              Keep Both (New Edition)
            </button>
          </div>
        </div>
      )}

      {draft.isAnalyzing ? (
        <div className="flex items-center gap-2 text-xs text-sky-400 font-mono">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Inspecting PDF & predicting tags...</span>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-muted">Category:</span>
            {isCreatingCategory ? (
              <div className="flex items-center gap-1.5 animate-fade-in">
                <FolderPlus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={newCategoryInput}
                  onChange={(e) => onNewCategoryInputChange(draft.localKey, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onCommitNewCategory(draft.localKey);
                    } else if (e.key === 'Escape') {
                      onStartCreateCategory(null);
                    }
                  }}
                  placeholder="New category name..."
                  className="px-2.5 py-1 rounded-lg bg-surface dark:bg-black/40 border border-emerald-500/60 text-xs font-semibold text-emerald-700 dark:text-emerald-200 outline-none w-44 focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => onCommitNewCategory(draft.localKey)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => onStartCreateCategory(null)}
                  className="p-1 rounded-lg bg-surface hover:bg-surface-elevated text-muted border border-subtle"
                  title="Cancel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <select
                  value={draft.category}
                  disabled={draft.ingestStatus !== 'draft'}
                  onChange={(e) => {
                    if (e.target.value === '__NEW_CATEGORY__') {
                      onStartCreateCategory(draft.localKey);
                    } else {
                      onUpdateDraft(draft.localKey, { category: e.target.value });
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-surface dark:bg-black/30 border border-subtle text-xs font-semibold text-sky-700 dark:text-sky-300 outline-none"
                >
                  {allCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option
                    value="__NEW_CATEGORY__"
                    className="text-emerald-600 dark:text-emerald-400 font-bold"
                  >
                    + Create New Category...
                  </option>
                </select>

                {draft.ingestStatus === 'draft' && (
                  <button
                    type="button"
                    onClick={() => onStartCreateCategory(draft.localKey)}
                    className="px-2 py-1 rounded-lg bg-surface hover:bg-surface-elevated text-dim hover:text-emerald-600 dark:hover:text-emerald-300 border border-subtle text-[11px] font-semibold flex items-center gap-1 transition-colors"
                    title="Create new category and assign to this book"
                  >
                    <FolderPlus className="w-3 h-3 text-emerald-500" />
                    <span>New</span>
                  </button>
                )}
              </div>
            )}

            {draft.totalPages > 0 && (
              <span className="text-[11px] font-mono text-dim">
                • {draft.totalPages} pages
              </span>
            )}
            {draft.suggestionSource && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-mono">
                Auto-tagged ({draft.suggestionSource})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-sky-500 mr-0.5" />
            {draft.tags.map((t) => (
              <button
                key={t}
                type="button"
                disabled={draft.ingestStatus !== 'draft'}
                onClick={() => onToggleTag(draft.localKey, t)}
                className="px-2.5 py-0.5 rounded-lg bg-sky-500 text-slate-950 font-bold text-[11px] flex items-center gap-1"
              >
                <span>{t}</span>
                <X className="w-2.5 h-2.5" />
              </button>
            ))}

            {suggestedPool
              .filter((t) => !draft.tags.includes(t))
              .slice(0, 6)
              .map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={draft.ingestStatus !== 'draft'}
                  onClick={() => onToggleTag(draft.localKey, t)}
                  className="px-2 py-0.5 rounded-lg bg-surface hover:bg-surface-elevated text-muted hover:text-main text-[11px] border border-subtle flex items-center gap-1"
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>{t}</span>
                </button>
              ))}

            {draft.ingestStatus === 'draft' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = customTagInput.trim();
                  if (clean && !draft.tags.includes(clean)) {
                    onToggleTag(draft.localKey, clean);
                  }
                  onCustomTagInputChange(draft.localKey, '');
                }}
                className="inline-flex items-center"
              >
                <input
                  type="text"
                  value={customTagInput}
                  onChange={(e) => onCustomTagInputChange(draft.localKey, e.target.value)}
                  placeholder="+ Custom tag..."
                  className="w-28 px-2 py-0.5 rounded-lg bg-surface dark:bg-black/25 border border-subtle text-[11px] text-main outline-none focus:border-sky-500"
                />
              </form>
            )}
          </div>
        </>
      )}

      {draft.ingestStatus === 'running' && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs font-mono text-sky-700 dark:text-sky-300">
            <span className="flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {draft.ingestStep}
            </span>
            <span>{draft.ingestPercent}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-300"
              style={{ width: `${draft.ingestPercent || 5}%` }}
            />
          </div>
        </div>
      )}

      {draft.ingestStatus === 'done' && (
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{draft.ingestStep}</span>
        </div>
      )}

      {draft.ingestStatus === 'error' && (
        <div className="flex items-center justify-between gap-2 text-xs text-rose-600 dark:text-rose-400">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {draft.error}
          </span>
          <button
            type="button"
            onClick={() => onRunIngest(draft)}
            className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-700 dark:text-rose-200 font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {!draft.isAnalyzing && draft.ingestStatus === 'draft' && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            disabled={isBatchIngesting || isAnyRunning}
            onClick={() => onRunIngest(draft)}
            className={`px-3.5 py-1.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
              draft.duplicateAction === 'skip'
                ? 'bg-amber-500/20 hover:bg-amber-500 hover:text-slate-950 text-amber-700 dark:text-amber-400 border border-amber-500/40'
                : draft.duplicateAction === 'version'
                ? 'bg-purple-500/20 hover:bg-purple-600 hover:text-white text-purple-700 dark:text-purple-300 border border-purple-500/40'
                : 'bg-sky-500/20 hover:bg-sky-500 hover:text-slate-950 text-sky-700 dark:text-sky-300 border border-sky-500/40'
            }`}
          >
            {draft.duplicateAction === 'skip' ? (
              <>
                <SkipForward className="w-3.5 h-3.5" />
                <span>Skip (Already in Library)</span>
              </>
            ) : draft.duplicateAction === 'version' ? (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Publish as New Edition</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5" />
                <span>
                  {draft.isDuplicate ? 'Re-OCR & Overwrite' : 'Extract, Linearize & Publish'}
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
