// Plan-editing drafts: autosaved (debounced) and immediately when the app leaves the foreground,
// so a killed app reopens with "Restored unsaved changes". Injected storage/timers for tests.
import type { KeyValueStorage } from '../run/session';
import type { SavedPlan } from './types';

export const DRAFT_KEY = 'paceiq.planDraft';
export const DRAFT_DEBOUNCE_MS = 500;

export interface StoredDraft {
  v: 1;
  /** The plan id being edited (a new plan has its own id from the start). */
  planId: string;
  draft: SavedPlan;
  savedAt: number;
}

export function parseDraft(raw: string | null): StoredDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (!d || d.v !== 1 || typeof d.planId !== 'string' || !d.draft || typeof d.draft.id !== 'string' || d.draft.id !== d.planId) return null;
    return d as StoredDraft;
  } catch {
    return null;
  }
}

export async function loadDraft(storage: KeyValueStorage, planId?: string): Promise<StoredDraft | null> {
  const d = parseDraft(await storage.getItem(DRAFT_KEY));
  if (!d) return null;
  return planId == null || d.planId === planId ? d : null;
}

export function createDraftSaver(storage: KeyValueStorage, now: () => number, delayMs = DRAFT_DEBOUNCE_MS) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: SavedPlan | null = null;
  let chain: Promise<void> = Promise.resolve();
  const write = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!pending) return chain;
    const value: StoredDraft = { v: 1, planId: pending.id, draft: pending, savedAt: now() };
    pending = null;
    chain = chain.then(() => storage.setItem(DRAFT_KEY, JSON.stringify(value))).catch(() => {});
    return chain;
  };
  return {
    /** Schedule a save DRAFT_DEBOUNCE_MS after the last change. */
    change(draft: SavedPlan) {
      pending = draft;
      if (timer) clearTimeout(timer);
      timer = setTimeout(write, delayMs);
    },
    /** Save now (app going to background/inactive). */
    flush: () => write(),
    /** The plan was saved or discarded: forget the draft. */
    clear() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
      chain = chain.then(() => storage.removeItem(DRAFT_KEY)).catch(() => {});
      return chain;
    },
  };
}
