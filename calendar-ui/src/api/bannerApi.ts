import type {
  ActiveRecurringLockoutBannerResponse,
  BannerSettings,
  CreateSystemBannerTemplateBody,
  RecurringLockoutBannerSettings,
  SystemBannerTemplate,
  UpdateSystemBannerTemplateBody,
  UpsertBannerSettingsBody,
  UpsertRecurringLockoutBannerSettingsBody,
} from '@corpcal/shared/api/types';

import api from './axios';

type WrappedResponse<T> = {
  success: true;
  data: T;
};

export async function fetchActiveBanner(): Promise<BannerSettings | null> {
  const res = await api.get<WrappedResponse<BannerSettings | null>>('/banner');
  return res.data.data;
}

export async function fetchBannerSettings(): Promise<BannerSettings | null> {
  const res =
    await api.get<WrappedResponse<BannerSettings | null>>('/banner/settings');
  return res.data.data;
}

export async function fetchActiveRecurringLockoutBannerState(): Promise<ActiveRecurringLockoutBannerResponse> {
  const res = await api.get<
    WrappedResponse<ActiveRecurringLockoutBannerResponse>
  >('/banner/recurring-lockout');
  return res.data.data;
}

export async function fetchRecurringLockoutBannerSettings(): Promise<RecurringLockoutBannerSettings | null> {
  const res = await api.get<
    WrappedResponse<RecurringLockoutBannerSettings | null>
  >('/banner/recurring-lockout/settings');
  return res.data.data;
}

export async function upsertBannerSettings(
  data: UpsertBannerSettingsBody
): Promise<BannerSettings> {
  const res = await api.patch<WrappedResponse<BannerSettings>>(
    '/banner/settings',
    data
  );
  return res.data.data;
}

export async function upsertRecurringLockoutBannerSettings(
  data: UpsertRecurringLockoutBannerSettingsBody
): Promise<RecurringLockoutBannerSettings> {
  const res = await api.patch<WrappedResponse<RecurringLockoutBannerSettings>>(
    '/banner/recurring-lockout/settings',
    data
  );
  return res.data.data;
}

export async function fetchBannerTemplates(): Promise<SystemBannerTemplate[]> {
  const res =
    await api.get<WrappedResponse<SystemBannerTemplate[]>>('/banner/templates');
  return res.data.data;
}

export async function createBannerTemplate(
  data: CreateSystemBannerTemplateBody
): Promise<SystemBannerTemplate> {
  const res = await api.post<WrappedResponse<SystemBannerTemplate>>(
    '/banner/templates',
    data
  );
  return res.data.data;
}

export async function updateBannerTemplate(
  id: number,
  data: UpdateSystemBannerTemplateBody
): Promise<SystemBannerTemplate> {
  const res = await api.patch<WrappedResponse<SystemBannerTemplate>>(
    `/banner/templates/${id}`,
    data
  );
  return res.data.data;
}

export async function deleteBannerTemplate(id: number): Promise<void> {
  await api.delete<WrappedResponse<null>>(`/banner/templates/${id}`);
}
