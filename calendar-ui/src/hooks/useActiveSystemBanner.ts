import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import {
  getMsUntilNextSystemBannerBoundary,
  isSystemBannerScheduledVisible,
  systemBannerScheduleSliceFromSettings,
  type SystemBannerScheduleSlice,
} from '@corpcal/shared';
import type { BannerSettings } from '@corpcal/shared/api/types';
import { fetchActiveBanner } from '@/api/bannerApi';

export const ACTIVE_SYSTEM_BANNER_QUERY_KEY = ['banner', 'active'] as const;

const ACTIVE_SYSTEM_BANNER_FALLBACK_REFETCH_MS = 60_000;

export const SYSTEM_BANNER_BOUNDARY_SETTLE_MS = 250;

function getSystemBannerScheduleKey(
  schedule: SystemBannerScheduleSlice | null
): string | null {
  if (!schedule) {
    return null;
  }
  return [
    schedule.scheduleKind,
    schedule.scheduleStartDate,
    schedule.scheduleEndDate,
    schedule.dailyStartTimeOfDay,
    schedule.dailyEndTimeOfDay,
  ].join(':');
}

function useSystemBannerBoundaryClock(
  schedule: SystemBannerScheduleSlice | null
): number {
  const queryClient = useQueryClient();
  const [boundaryNowMs, setBoundaryNowMs] = useState(() => Date.now());
  const scheduleKey = getSystemBannerScheduleKey(schedule);

  useEffect(() => {
    if (!schedule || scheduleKey == null) {
      return;
    }

    const delayMs = getMsUntilNextSystemBannerBoundary(schedule);
    if (delayMs == null) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setBoundaryNowMs(Date.now());
      void queryClient.invalidateQueries({
        queryKey: ACTIVE_SYSTEM_BANNER_QUERY_KEY,
      });
    }, delayMs + SYSTEM_BANNER_BOUNDARY_SETTLE_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [boundaryNowMs, queryClient, schedule, scheduleKey]);

  useEffect(() => {
    const resync = (): void => {
      if (document.visibilityState === 'visible') {
        setBoundaryNowMs(Date.now());
      }
    };
    window.addEventListener('focus', resync);
    document.addEventListener('visibilitychange', resync);
    return () => {
      window.removeEventListener('focus', resync);
      document.removeEventListener('visibilitychange', resync);
    };
  }, []);

  return boundaryNowMs;
}

/**
 * Active system banner from the API, re-evaluated at schedule boundaries so the
 * strip hides promptly when a daily window or date range ends.
 */
export function useActiveSystemBanner(): BannerSettings | null {
  const { data: banner } = useQuery({
    queryKey: ACTIVE_SYSTEM_BANNER_QUERY_KEY,
    queryFn: fetchActiveBanner,
    staleTime: 30_000,
    refetchInterval: ACTIVE_SYSTEM_BANNER_FALLBACK_REFETCH_MS,
  });

  const schedule = useMemo(
    () => (banner ? systemBannerScheduleSliceFromSettings(banner) : null),
    [banner]
  );
  const boundaryNowMs = useSystemBannerBoundaryClock(schedule);

  return useMemo(() => {
    if (!banner) {
      return null;
    }
    const slice = systemBannerScheduleSliceFromSettings(banner);
    if (!isSystemBannerScheduledVisible(slice, boundaryNowMs)) {
      return null;
    }
    return banner;
  }, [banner, boundaryNowMs]);
}
