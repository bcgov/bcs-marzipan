import type { QueryClient } from '@tanstack/react-query';

import type { ActivityListItem } from '@corpcal/shared/api/types';

import { isLookAheadReportDataQueryKey } from './reportQueryKeys';

export type ActivityLockChangedPayload = {
  activityId: number;
  locked: boolean;
  lockedBy?: { userId: number; username: string };
};

/** Parses socket `activityLockChanged` payloads from the activities gateway. */
export function parseActivityLockChangedPayload(
  payload: unknown
): ActivityLockChangedPayload | null {
  if (payload == null || typeof payload !== 'object') {
    return null;
  }
  const record = payload as Record<string, unknown>;
  if (
    typeof record.activityId !== 'number' ||
    !Number.isFinite(record.activityId) ||
    typeof record.locked !== 'boolean'
  ) {
    return null;
  }
  if (record.locked) {
    const lockedBy = record.lockedBy;
    if (lockedBy == null || typeof lockedBy !== 'object') {
      return null;
    }
    const holder = lockedBy as Record<string, unknown>;
    if (
      typeof holder.userId !== 'number' ||
      typeof holder.username !== 'string'
    ) {
      return null;
    }
    return {
      activityId: record.activityId,
      locked: true,
      lockedBy: { userId: holder.userId, username: holder.username },
    };
  }
  return { activityId: record.activityId, locked: false };
}

/**
 * Updates cached activity list rows when an edit lock is acquired or released,
 * avoiding a full list refetch for lock-only changes.
 *
 * @returns Whether any cached list row was updated.
 */
export function applyActivityListEditLockFromSocket(
  queryClient: QueryClient,
  payload: ActivityLockChangedPayload
): boolean {
  const editLock = payload.locked ? (payload.lockedBy ?? null) : null;
  if (payload.locked && editLock == null) {
    return false;
  }

  let updated = false;
  queryClient.setQueriesData(
    { queryKey: ['activities', 'list'], exact: false },
    (
      cached: { items: ActivityListItem[] } | ActivityListItem[] | undefined
    ) => {
      if (cached == null) {
        return cached;
      }
      if (Array.isArray(cached)) {
        const index = cached.findIndex(
          (item) => item.id === payload.activityId
        );
        if (index === -1) {
          return cached;
        }
        updated = true;
        const next = [...cached];
        next[index] = { ...next[index], editLock };
        return next;
      }
      const index = cached.items.findIndex(
        (item) => item.id === payload.activityId
      );
      if (index === -1) {
        return cached;
      }
      updated = true;
      const nextItems = [...cached.items];
      nextItems[index] = { ...nextItems[index], editLock };
      return { ...cached, items: nextItems };
    }
  );
  return updated;
}

/** Debounce window for batched refresh after activity broadcasts or local saves. */
export const LIVE_ACTIVITY_REFRESH_DEBOUNCE_MS = 1_500;

/** Matches CSS animation duration used for `.live-row-highlight`. */
export const LIVE_ROW_HIGHLIGHT_ANIMATION_MS = 1_500;

/**
 * After a local save, the server still broadcasts `activityUpdated`; skip the
 * cross-user yellow flash for that activity so the editor does not see an echo.
 */
export const LIVE_ROW_HIGHLIGHT_LOCAL_ECHO_SUPPRESS_MS = 4_000;

const suppressedLiveRowHighlightUntil = new Map<number, number>();

export function suppressLiveRowHighlightForActivity(
  activityId: number,
  durationMs = LIVE_ROW_HIGHLIGHT_LOCAL_ECHO_SUPPRESS_MS
): void {
  suppressedLiveRowHighlightUntil.set(activityId, Date.now() + durationMs);
}

function isLiveRowHighlightSuppressed(activityId: number): boolean {
  const until = suppressedLiveRowHighlightUntil.get(activityId);
  if (until == null) return false;
  if (Date.now() > until) {
    suppressedLiveRowHighlightUntil.delete(activityId);
    return false;
  }
  return true;
}

export type RemoteHighlightQueue = {
  queueRemoteHighlight: (activityId: number) => void;
};

let remoteHighlightQueue: RemoteHighlightQueue | null = null;

let debounceFlushTimer: ReturnType<typeof setTimeout> | null = null;
let pendingInvalidateActivities = false;

/** Registers the React highlight queue (mount via {@link LiveActivitySyncProvider}). */
export function registerRemoteHighlightQueue(
  queue: RemoteHighlightQueue
): () => void {
  remoteHighlightQueue = queue;
  return () => {
    if (remoteHighlightQueue === queue) {
      remoteHighlightQueue = null;
    }
  };
}

function flushInvalidate(queryClient: QueryClient): void {
  debounceFlushTimer = null;
  const invalidateActivities = pendingInvalidateActivities;
  pendingInvalidateActivities = false;

  if (
    typeof document !== 'undefined' &&
    document.visibilityState === 'hidden'
  ) {
    // Skip Look Ahead bundle refetch in background; refresh other report previews.
    void queryClient.invalidateQueries({
      predicate: (query) =>
        query.queryKey[0] === 'report-data' &&
        !isLookAheadReportDataQueryKey(query.queryKey),
    });
  } else {
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey[0] === 'report-data',
    });
  }
  if (invalidateActivities) {
    void queryClient.invalidateQueries({ queryKey: ['activities'] });
  }
}

export type LiveActivityRefreshSource = 'remote' | 'local';

export interface ScheduleLiveActivityRefreshOptions {
  /** Included for `source: remote` WebSocket payloads to drive row flashes after refetch. */
  activityId?: number;
  source: LiveActivityRefreshSource;
  /**
   * For `source: local`, whether the debounced flush also invalidates activity lists.
   * Defaults to false because mutations already invalidate activities immediately.
   */
  invalidateActivities?: boolean;
}

/** Debounced invalidation of report data + activity lists (coalesces bursts). */
export function scheduleLiveActivityRefresh(
  queryClient: QueryClient,
  options: ScheduleLiveActivityRefreshOptions
): void {
  if (options.source === 'remote') {
    pendingInvalidateActivities = true;
    if (
      typeof options.activityId === 'number' &&
      Number.isFinite(options.activityId) &&
      !isLiveRowHighlightSuppressed(options.activityId)
    ) {
      remoteHighlightQueue?.queueRemoteHighlight(options.activityId);
    }
  } else if (options.invalidateActivities === true) {
    pendingInvalidateActivities = true;
  }

  if (debounceFlushTimer !== null) {
    clearTimeout(debounceFlushTimer);
  }
  debounceFlushTimer = setTimeout(() => {
    flushInvalidate(queryClient);
  }, LIVE_ACTIVITY_REFRESH_DEBOUNCE_MS);
}

/** @internal resets module timers (Vitest only). */
export function __resetLiveActivitySyncForTests(): void {
  if (debounceFlushTimer !== null) {
    clearTimeout(debounceFlushTimer);
    debounceFlushTimer = null;
  }
  pendingInvalidateActivities = false;
  remoteHighlightQueue = null;
  suppressedLiveRowHighlightUntil.clear();
}
