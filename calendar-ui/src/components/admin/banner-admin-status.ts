import {
  isSystemBannerScheduledVisible,
  type BannerScheduleKind,
} from '@corpcal/shared';

export type BannerAdminVisibilityStatus =
  'off' | 'live' | 'scheduled' | 'outside_schedule';

type StatusInput = {
  isActive: boolean;
  scheduleKind: BannerScheduleKind;
  scheduleStartDate: string;
  scheduleEndDate: string;
  dailyStartTimeOfDay: string;
  dailyEndTimeOfDay: string;
};

function toScheduleSlice(form: StatusInput) {
  return {
    scheduleKind: form.scheduleKind,
    scheduleStartDate: form.scheduleStartDate.trim() || null,
    scheduleEndDate: form.scheduleEndDate.trim() || null,
    dailyStartTimeOfDay:
      form.scheduleKind === 'daily'
        ? form.dailyStartTimeOfDay.trim() || null
        : null,
    dailyEndTimeOfDay:
      form.scheduleKind === 'daily'
        ? form.dailyEndTimeOfDay.trim() || null
        : null,
  };
}

export function getBannerAdminVisibilityStatus(
  form: StatusInput,
  nowMs: number = Date.now()
): BannerAdminVisibilityStatus {
  if (!form.isActive) {
    return 'off';
  }

  const schedule = toScheduleSlice(form);
  if (schedule.scheduleKind === 'none') {
    return 'live';
  }

  if (isSystemBannerScheduledVisible(schedule, nowMs)) {
    return 'live';
  }

  return 'outside_schedule';
}

export function bannerAdminStatusLabel(
  status: BannerAdminVisibilityStatus
): string {
  switch (status) {
    case 'off':
      return 'Not shown to users';
    case 'live':
      return 'Live for signed-in users';
    case 'outside_schedule':
      return 'Active, but outside the current schedule window';
    case 'scheduled':
      return 'Scheduled';
    default:
      return '';
  }
}
