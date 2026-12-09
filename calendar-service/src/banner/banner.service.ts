import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';

import {
  bannerSettings,
  recurringLockoutBannerSettings,
} from '@corpcal/database/schema';
import {
  BANNER_ICON_KEYS,
  BANNER_SCHEDULE_KINDS,
  getRecurringLockoutBannerPhase,
  isBannerIconKey,
  isSystemBannerScheduledVisible,
  normalizeBannerAppearancePreset,
  resolveBannerAppearance,
  resolveRecurringLockoutBannerContent,
  type BannerScheduleKind,
  type RecurringLockoutBannerScheduleSlice,
} from '@corpcal/shared';
import type {
  ActiveRecurringLockoutBanner,
  ActiveRecurringLockoutBannerResponse,
  BannerAction,
  BannerSettings,
  RecurringLockoutBannerSettings,
  UpsertBannerSettingsBody,
  UpsertRecurringLockoutBannerSettingsBody,
} from '@corpcal/shared/api/types';
import {
  DEFAULT_RECURRING_EDIT_LOCKOUT_BANNER_LEAD_MINUTES,
  DEFAULT_RECURRING_EDIT_LOCKOUT_COUNTDOWN_LEAD_MINUTES,
} from '@corpcal/shared/schemas';

import { ActivitiesGateway } from '../activities/activities.gateway';
import { DatabaseService } from '../database/database.service';
import { ApplicationSettingsService } from '../locks/application-settings.service';

type BannerSettingsRow = typeof bannerSettings.$inferSelect;
type RecurringLockoutBannerSettingsRow =
  typeof recurringLockoutBannerSettings.$inferSelect;

@Injectable()
export class BannerService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly activitiesGateway: ActivitiesGateway,
    private readonly applicationSettings: ApplicationSettingsService
  ) {}

  async getCurrentRecurringLockoutBannerSettings(): Promise<RecurringLockoutBannerSettings | null> {
    const row = await this.getLatestRecurringLockoutBannerRow();
    return row ? this.mapRecurringLockoutRow(row) : null;
  }

  async getActiveRecurringLockoutBanner(): Promise<ActiveRecurringLockoutBanner | null> {
    const response = await this.getActiveRecurringLockoutBannerState();
    return response.banner;
  }

  async getActiveRecurringLockoutBannerState(): Promise<ActiveRecurringLockoutBannerResponse> {
    const row = await this.getLatestRecurringLockoutBannerRow();

    if (!row) {
      return { banner: null, schedule: null };
    }

    const schedule = this.toBannerScheduleSlice(row);
    const phase = getRecurringLockoutBannerPhase(schedule);

    if (phase == null) {
      return { banner: null, schedule };
    }

    const mapped = this.mapRecurringLockoutRow(row);
    const { contactEmail } =
      await this.applicationSettings.getLookAheadReportCoverContact();
    const content = resolveRecurringLockoutBannerContent({
      phase,
      leadContent: mapped.leadContent,
      activeContent: mapped.activeContent,
      startTimeOfDay: mapped.startTimeOfDay,
      endTimeOfDay: mapped.endTimeOfDay,
      contactEmail,
    });

    return {
      banner: {
        ...mapped,
        content,
        phase,
      },
      schedule,
    };
  }

  async getCurrentBannerSettings(): Promise<BannerSettings | null> {
    const row = await this.getLatestBannerRow();
    return row ? this.mapRow(row) : null;
  }

  async getActiveBanner(): Promise<BannerSettings | null> {
    const row = await this.getLatestBannerRow();

    if (!row || !row.isActive) {
      return null;
    }

    const schedule = this.toSystemBannerScheduleSlice(row);
    if (!isSystemBannerScheduledVisible(schedule)) {
      return null;
    }

    return this.mapRow(row);
  }

  async upsertBannerSettings(
    body: UpsertBannerSettingsBody,
    userId: number
  ): Promise<BannerSettings> {
    const now = new Date();
    const appearance = resolveBannerAppearance({
      appearancePreset: body.appearancePreset,
      icon: body.icon,
      customBackgroundColor: body.customBackgroundColor,
    });

    const payload = {
      isActive: body.isActive,
      bodyRichText: body.bodyRichText,
      appearancePreset: body.appearancePreset,
      icon: appearance.icon,
      customBackgroundColor: body.customBackgroundColor,
      backgroundColor: appearance.backgroundColor,
      textColor: appearance.textColor,
      primaryActionLabel: body.primaryAction?.label ?? null,
      primaryActionHref: body.primaryAction?.href ?? null,
      primaryActionLinkKind: body.primaryAction?.linkKind ?? null,
      secondaryActionLabel: body.secondaryAction?.label ?? null,
      secondaryActionHref: body.secondaryAction?.href ?? null,
      secondaryActionLinkKind: body.secondaryAction?.linkKind ?? null,
      isDismissible: body.isDismissible,
      scheduleKind: body.scheduleKind,
      scheduleStartDate: body.scheduleStartDate,
      scheduleEndDate: body.scheduleEndDate,
      dailyStartTimeOfDay: body.dailyStartTimeOfDay,
      dailyEndTimeOfDay: body.dailyEndTimeOfDay,
      lastUpdatedDateTime: now,
      lastUpdatedBy: userId,
    };

    const existing = await this.getLatestBannerRow();

    let result: BannerSettings;

    if (existing) {
      const [updated] = await this.databaseService.db
        .update(bannerSettings)
        .set(payload)
        .where(eq(bannerSettings.id, existing.id))
        .returning();

      result = this.mapRow(updated);
    } else {
      const [created] = await this.databaseService.db
        .insert(bannerSettings)
        .values({
          ...payload,
          createdDateTime: now,
          createdBy: userId,
        })
        .returning();

      result = this.mapRow(created);
    }

    setImmediate(() => {
      this.activitiesGateway.broadcastSystemBannerSettingsUpdated();
    });

    return result;
  }

  async upsertRecurringLockoutBannerSettings(
    body: UpsertRecurringLockoutBannerSettingsBody,
    userId: number
  ): Promise<RecurringLockoutBannerSettings> {
    const now = new Date();
    const payload = {
      isActive: body.isActive,
      leadContent: body.leadContent.trim(),
      activeContent: body.activeContent.trim(),
      backgroundColor: body.backgroundColor,
      textColor: body.textColor,
      variant: body.variant,
      startTimeOfDay: body.startTimeOfDay,
      endTimeOfDay: body.endTimeOfDay,
      bannerLeadMinutes: body.bannerLeadMinutes,
      editCountdownLeadMinutes: body.editCountdownLeadMinutes,
      lastUpdatedDateTime: now,
      lastUpdatedBy: userId,
    };

    const existing = await this.getLatestRecurringLockoutBannerRow();

    let result: RecurringLockoutBannerSettings;

    if (existing) {
      const [updated] = await this.databaseService.db
        .update(recurringLockoutBannerSettings)
        .set(payload)
        .where(eq(recurringLockoutBannerSettings.id, existing.id))
        .returning();

      result = this.mapRecurringLockoutRow(updated);
    } else {
      const [created] = await this.databaseService.db
        .insert(recurringLockoutBannerSettings)
        .values({
          ...payload,
          createdDateTime: now,
          createdBy: userId,
        })
        .returning();

      result = this.mapRecurringLockoutRow(created);
    }

    setImmediate(() => {
      this.activitiesGateway.broadcastRecurringLockoutBannerSettingsUpdated();
    });

    return result;
  }

  private async getLatestBannerRow(): Promise<BannerSettingsRow | null> {
    const [row] = await this.databaseService.db
      .select()
      .from(bannerSettings)
      .orderBy(
        desc(bannerSettings.lastUpdatedDateTime),
        desc(bannerSettings.id)
      )
      .limit(1);

    return row ?? null;
  }

  private async getLatestRecurringLockoutBannerRow(): Promise<RecurringLockoutBannerSettingsRow | null> {
    const [row] = await this.databaseService.db
      .select()
      .from(recurringLockoutBannerSettings)
      .orderBy(
        desc(recurringLockoutBannerSettings.lastUpdatedDateTime),
        desc(recurringLockoutBannerSettings.id)
      )
      .limit(1);

    return row ?? null;
  }

  private toBannerScheduleSlice(
    row: RecurringLockoutBannerSettingsRow
  ): RecurringLockoutBannerScheduleSlice {
    return {
      isActive: row.isActive,
      startTimeOfDay: row.startTimeOfDay,
      endTimeOfDay: row.endTimeOfDay,
      bannerLeadMinutes: Number.isInteger(row.bannerLeadMinutes)
        ? Math.max(0, Number(row.bannerLeadMinutes))
        : DEFAULT_RECURRING_EDIT_LOCKOUT_BANNER_LEAD_MINUTES,
      editCountdownLeadMinutes: Number.isInteger(row.editCountdownLeadMinutes)
        ? Math.max(1, Number(row.editCountdownLeadMinutes))
        : DEFAULT_RECURRING_EDIT_LOCKOUT_COUNTDOWN_LEAD_MINUTES,
    };
  }

  private mapActionFromRow(
    label: string | null,
    href: string | null,
    linkKind: string | null
  ): BannerAction | null {
    if (!label || !href || !linkKind) {
      return null;
    }
    if (linkKind !== 'internal' && linkKind !== 'external') {
      return null;
    }
    return {
      label,
      href,
      linkKind,
    };
  }

  private formatScheduleDate(
    value: string | Date | null | undefined
  ): string | null {
    if (value == null) {
      return null;
    }
    if (typeof value === 'string') {
      return value;
    }
    return value.toISOString().slice(0, 10);
  }

  private toSystemBannerScheduleSlice(
    row: BannerSettingsRow
  ): Parameters<typeof isSystemBannerScheduledVisible>[0] {
    const scheduleKind = (BANNER_SCHEDULE_KINDS as readonly string[]).includes(
      row.scheduleKind
    )
      ? (row.scheduleKind as BannerScheduleKind)
      : 'none';

    return {
      scheduleKind,
      scheduleStartDate: this.formatScheduleDate(row.scheduleStartDate),
      scheduleEndDate: this.formatScheduleDate(row.scheduleEndDate),
      dailyStartTimeOfDay: row.dailyStartTimeOfDay ?? null,
      dailyEndTimeOfDay: row.dailyEndTimeOfDay ?? null,
    };
  }

  private mapRow(row: BannerSettingsRow): BannerSettings {
    const schedule = this.toSystemBannerScheduleSlice(row);

    const appearancePreset = normalizeBannerAppearancePreset(
      row.appearancePreset
    );

    const icon = isBannerIconKey(row.icon)
      ? row.icon
      : ('info' satisfies (typeof BANNER_ICON_KEYS)[number]);

    const appearance = resolveBannerAppearance({
      appearancePreset,
      icon,
      customBackgroundColor: row.customBackgroundColor,
    });

    return {
      id: row.id,
      isActive: row.isActive,
      bodyRichText: row.bodyRichText,
      appearancePreset,
      icon: appearance.icon,
      customBackgroundColor: row.customBackgroundColor ?? null,
      backgroundColor: row.backgroundColor ?? appearance.backgroundColor,
      textColor: row.textColor ?? appearance.textColor,
      primaryAction: this.mapActionFromRow(
        row.primaryActionLabel,
        row.primaryActionHref,
        row.primaryActionLinkKind
      ),
      secondaryAction: this.mapActionFromRow(
        row.secondaryActionLabel,
        row.secondaryActionHref,
        row.secondaryActionLinkKind
      ),
      isDismissible: row.isDismissible,
      scheduleKind: schedule.scheduleKind,
      scheduleStartDate: schedule.scheduleStartDate,
      scheduleEndDate: schedule.scheduleEndDate,
      dailyStartTimeOfDay: schedule.dailyStartTimeOfDay,
      dailyEndTimeOfDay: schedule.dailyEndTimeOfDay,
      createdDateTime: row.createdDateTime.toISOString(),
      lastUpdatedDateTime: row.lastUpdatedDateTime.toISOString(),
    };
  }

  private mapRecurringLockoutRow(
    row: RecurringLockoutBannerSettingsRow
  ): RecurringLockoutBannerSettings {
    const allowedVariants = ['info', 'warning', 'success'] as const;

    const variant =
      typeof row.variant === 'string' &&
      (allowedVariants as readonly string[]).includes(row.variant)
        ? (row.variant as RecurringLockoutBannerSettings['variant'])
        : 'warning';

    return {
      id: row.id,
      isActive: row.isActive,
      leadContent: row.leadContent,
      activeContent: row.activeContent,
      backgroundColor: row.backgroundColor,
      textColor: row.textColor,
      variant,
      startTimeOfDay: row.startTimeOfDay,
      endTimeOfDay: row.endTimeOfDay,
      bannerLeadMinutes: Number.isInteger(row.bannerLeadMinutes)
        ? Math.max(0, Number(row.bannerLeadMinutes))
        : DEFAULT_RECURRING_EDIT_LOCKOUT_BANNER_LEAD_MINUTES,
      editCountdownLeadMinutes: Number.isInteger(row.editCountdownLeadMinutes)
        ? Math.max(1, Number(row.editCountdownLeadMinutes))
        : DEFAULT_RECURRING_EDIT_LOCKOUT_COUNTDOWN_LEAD_MINUTES,
      createdDateTime: row.createdDateTime.toISOString(),
      lastUpdatedDateTime: row.lastUpdatedDateTime.toISOString(),
    };
  }
}
