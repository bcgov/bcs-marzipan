import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, ne, sql } from 'drizzle-orm';

import { systemBannerTemplates } from '@corpcal/database/schema';
import {
  BANNER_ICON_KEYS,
  isBannerIconKey,
  normalizeBannerAppearancePreset,
  resolveBannerAppearance,
} from '@corpcal/shared';
import type {
  BannerAction,
  CreateSystemBannerTemplateBody,
  SystemBannerTemplate,
  UpdateSystemBannerTemplateBody,
} from '@corpcal/shared/api/types';
import { SYSTEM_BANNER_TEMPLATE_MAX_COUNT } from '@corpcal/shared/schemas';

import { DatabaseService } from '../database/database.service';

type SystemBannerTemplateRow = typeof systemBannerTemplates.$inferSelect;

@Injectable()
export class BannerTemplateService {
  constructor(private readonly databaseService: DatabaseService) {}

  async listTemplates(): Promise<SystemBannerTemplate[]> {
    const rows = await this.databaseService.db
      .select()
      .from(systemBannerTemplates)
      .orderBy(asc(systemBannerTemplates.name));

    return rows.map((row) => this.mapRow(row));
  }

  async getTemplate(id: number): Promise<SystemBannerTemplate> {
    const row = await this.findRowById(id);
    if (!row) {
      throw new NotFoundException(`Banner template ${id} not found`);
    }
    return this.mapRow(row);
  }

  async createTemplate(
    body: CreateSystemBannerTemplateBody,
    userId: number
  ): Promise<SystemBannerTemplate> {
    await this.assertUnderCap();
    const trimmedName = body.name.trim();
    await this.assertNameUnique(trimmedName);

    const now = new Date();
    const [created] = await this.databaseService.db
      .insert(systemBannerTemplates)
      .values({
        name: trimmedName,
        bodyRichText: body.bodyRichText,
        appearancePreset: body.appearancePreset,
        icon: body.icon,
        customBackgroundColor: body.customBackgroundColor,
        primaryActionLabel: body.primaryAction?.label ?? null,
        primaryActionHref: body.primaryAction?.href ?? null,
        primaryActionLinkKind: body.primaryAction?.linkKind ?? null,
        secondaryActionLabel: body.secondaryAction?.label ?? null,
        secondaryActionHref: body.secondaryAction?.href ?? null,
        secondaryActionLinkKind: body.secondaryAction?.linkKind ?? null,
        isDismissible: body.isDismissible,
        createdDateTime: now,
        createdBy: userId,
        lastUpdatedDateTime: now,
        lastUpdatedBy: userId,
      })
      .returning();

    return this.mapRow(created);
  }

  async updateTemplate(
    id: number,
    body: UpdateSystemBannerTemplateBody,
    userId: number
  ): Promise<SystemBannerTemplate> {
    const existing = await this.findRowById(id);
    if (!existing) {
      throw new NotFoundException(`Banner template ${id} not found`);
    }

    const trimmedName = body.name.trim();
    if (trimmedName.toLowerCase() !== existing.name.trim().toLowerCase()) {
      await this.assertNameUnique(trimmedName, id);
    }

    const now = new Date();
    const [updated] = await this.databaseService.db
      .update(systemBannerTemplates)
      .set({
        name: trimmedName,
        bodyRichText: body.bodyRichText,
        appearancePreset: body.appearancePreset,
        icon: body.icon,
        customBackgroundColor: body.customBackgroundColor,
        primaryActionLabel: body.primaryAction?.label ?? null,
        primaryActionHref: body.primaryAction?.href ?? null,
        primaryActionLinkKind: body.primaryAction?.linkKind ?? null,
        secondaryActionLabel: body.secondaryAction?.label ?? null,
        secondaryActionHref: body.secondaryAction?.href ?? null,
        secondaryActionLinkKind: body.secondaryAction?.linkKind ?? null,
        isDismissible: body.isDismissible,
        lastUpdatedDateTime: now,
        lastUpdatedBy: userId,
      })
      .where(eq(systemBannerTemplates.id, id))
      .returning();

    return this.mapRow(updated);
  }

  async deleteTemplate(id: number): Promise<void> {
    const existing = await this.findRowById(id);
    if (!existing) {
      throw new NotFoundException(`Banner template ${id} not found`);
    }

    await this.databaseService.db
      .delete(systemBannerTemplates)
      .where(eq(systemBannerTemplates.id, id));
  }

  private async findRowById(
    id: number
  ): Promise<SystemBannerTemplateRow | null> {
    const [row] = await this.databaseService.db
      .select()
      .from(systemBannerTemplates)
      .where(eq(systemBannerTemplates.id, id))
      .limit(1);

    return row ?? null;
  }

  private async assertUnderCap(): Promise<void> {
    const [result] = await this.databaseService.db
      .select({ count: sql<number>`count(*)::int` })
      .from(systemBannerTemplates);

    const count = result?.count ?? 0;
    if (count >= SYSTEM_BANNER_TEMPLATE_MAX_COUNT) {
      throw new ConflictException(
        `At most ${SYSTEM_BANNER_TEMPLATE_MAX_COUNT} banner templates are allowed`
      );
    }
  }

  private async assertNameUnique(
    name: string,
    excludeId?: number
  ): Promise<void> {
    const lowerName = name.trim().toLowerCase();

    const nameMatch = sql`lower(trim(${systemBannerTemplates.name})) = ${lowerName}`;
    const where =
      excludeId !== undefined
        ? and(nameMatch, ne(systemBannerTemplates.id, excludeId))
        : nameMatch;

    const [existing] = await this.databaseService.db
      .select({ id: systemBannerTemplates.id })
      .from(systemBannerTemplates)
      .where(where)
      .limit(1);

    if (existing) {
      throw new ConflictException(
        'A banner template with this name already exists'
      );
    }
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

  private mapRow(row: SystemBannerTemplateRow): SystemBannerTemplate {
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
      name: row.name,
      bodyRichText: row.bodyRichText,
      appearancePreset,
      icon: appearance.icon,
      customBackgroundColor: row.customBackgroundColor ?? null,
      backgroundColor: appearance.backgroundColor,
      textColor: appearance.textColor,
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
      createdDateTime: row.createdDateTime.toISOString(),
      lastUpdatedDateTime: row.lastUpdatedDateTime.toISOString(),
    };
  }
}
