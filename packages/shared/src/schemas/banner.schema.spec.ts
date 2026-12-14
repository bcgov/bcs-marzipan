import { describe, expect, it } from 'vitest';

import {
  BANNER_BODY_PLAIN_TEXT_MAX_LENGTH,
  BANNER_CONTENT_MAX_LENGTH,
  BANNER_CTA_LABEL_MAX_LENGTH,
  createSystemBannerTemplateRequestSchema,
  DEFAULT_RECURRING_EDIT_LOCKOUT_BANNER_LEAD_MINUTES,
  DEFAULT_RECURRING_EDIT_LOCKOUT_COUNTDOWN_LEAD_MINUTES,
  upsertBannerSettingsRequestSchema,
  upsertRecurringLockoutBannerSettingsRequestSchema,
} from './banner.schema';

const SAMPLE_BODY_RICH_TEXT = JSON.stringify({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'System maintenance tonight.' }],
    },
  ],
});

function validBannerBody(overrides: Record<string, unknown> = {}) {
  return {
    isActive: true,
    bodyRichText: SAMPLE_BODY_RICH_TEXT,
    appearancePreset: 'brand',
    icon: 'info',
    customBackgroundColor: null,
    primaryAction: null,
    secondaryAction: null,
    isDismissible: true,
    scheduleKind: 'none',
    scheduleStartDate: null,
    scheduleEndDate: null,
    dailyStartTimeOfDay: null,
    dailyEndTimeOfDay: null,
    ...overrides,
  };
}

describe('upsertBannerSettingsRequestSchema', () => {
  it('accepts valid request', () => {
    const result = upsertBannerSettingsRequestSchema.parse(validBannerBody());
    expect(result.appearancePreset).toBe('brand');
  });

  it('rejects removed info appearance preset', () => {
    expect(() =>
      upsertBannerSettingsRequestSchema.parse(
        validBannerBody({ appearancePreset: 'info' })
      )
    ).toThrow();
  });

  it('enforces body plain-text max length', () => {
    const longText = 'a'.repeat(BANNER_BODY_PLAIN_TEXT_MAX_LENGTH + 1);
    const bodyRichText = JSON.stringify({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: longText }] },
      ],
    });

    expect(() =>
      upsertBannerSettingsRequestSchema.parse(validBannerBody({ bodyRichText }))
    ).toThrow();
  });

  it('accepts relaxed internal app path', () => {
    const result = upsertBannerSettingsRequestSchema.parse(
      validBannerBody({
        primaryAction: {
          label: 'Go',
          href: '/new-feature',
          linkKind: 'external',
        },
      })
    );
    expect(result.primaryAction?.linkKind).toBe('internal');
    expect(result.primaryAction?.href).toBe('/new-feature');
  });

  it('accepts catalog internal route', () => {
    const result = upsertBannerSettingsRequestSchema.parse(
      validBannerBody({
        primaryAction: {
          label: 'Settings',
          href: '/settings',
          linkKind: 'internal',
        },
      })
    );
    expect(result.primaryAction?.href).toBe('/settings');
  });

  it('enforces CTA label max length', () => {
    const result = upsertBannerSettingsRequestSchema.safeParse(
      validBannerBody({
        primaryAction: {
          label: 'x'.repeat(BANNER_CTA_LABEL_MAX_LENGTH + 1),
          href: '/settings',
          linkKind: 'internal',
        },
      })
    );
    expect(result.success).toBe(false);
  });

  it('rejects date_range when end date is before start date', () => {
    const result = upsertBannerSettingsRequestSchema.safeParse(
      validBannerBody({
        scheduleKind: 'date_range',
        scheduleStartDate: '2030-06-10',
        scheduleEndDate: '2030-06-01',
      })
    );

    expect(result.success).toBe(false);
    if (result.success) {
      throw new Error('Expected validation failure for invalid date range');
    }
    expect(result.error.issues[0]?.path).toEqual(['scheduleEndDate']);
  });

  it('rejects impossible calendar dates on schedule fields', () => {
    const result = upsertBannerSettingsRequestSchema.safeParse(
      validBannerBody({
        scheduleKind: 'date_range',
        scheduleStartDate: '2030-02-31',
        scheduleEndDate: null,
      })
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((i) => i.path.includes('scheduleStartDate'))
      ).toBe(true);
    }
  });
});

function validRecurringBannerBody(overrides: Record<string, unknown> = {}) {
  return {
    isActive: true,
    leadContent:
      'Updates to activities will be locked <lockStartTime> - <lockEndTime> PCT.',
    activeContent:
      'Updates to activities are locked out until <lockEndTime> PCT. Contact <report_look_ahead_cover_contact_email>.',
    backgroundColor: '#E6A635',
    textColor: '#000000',
    variant: 'warning',
    startTimeOfDay: '15:00',
    endTimeOfDay: '23:59',
    bannerLeadMinutes: 30,
    editCountdownLeadMinutes: 3,
    ...overrides,
  };
}

function validTemplateBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Maintenance',
    bodyRichText: SAMPLE_BODY_RICH_TEXT,
    appearancePreset: 'brand',
    icon: 'info',
    customBackgroundColor: null,
    primaryAction: null,
    secondaryAction: null,
    isDismissible: true,
    ...overrides,
  };
}

describe('createSystemBannerTemplateRequestSchema', () => {
  it('accepts valid template create body', () => {
    const result =
      createSystemBannerTemplateRequestSchema.parse(validTemplateBody());
    expect(result.name).toBe('Maintenance');
  });

  it('accepts internal action with any app path when linkKind is corrected', () => {
    const result = createSystemBannerTemplateRequestSchema.safeParse(
      validTemplateBody({
        primaryAction: {
          label: 'Go',
          href: '/not-a-route',
          linkKind: 'internal',
        },
      })
    );
    expect(result.success).toBe(true);
  });
});

describe('upsertRecurringLockoutBannerSettingsRequestSchema', () => {
  it('accepts valid request', () => {
    const result = upsertRecurringLockoutBannerSettingsRequestSchema.parse(
      validRecurringBannerBody()
    );
    expect(result.startTimeOfDay).toBe('15:00');
    expect(result.bannerLeadMinutes).toBe(30);
    expect(result.editCountdownLeadMinutes).toBe(3);
  });

  it('defaults edit countdown lead time when not provided', () => {
    const {
      bannerLeadMinutes: _unusedBannerLead,
      editCountdownLeadMinutes: _unusedCountdownLead,
      ...body
    } = validRecurringBannerBody();
    const result =
      upsertRecurringLockoutBannerSettingsRequestSchema.parse(body);

    expect(result.editCountdownLeadMinutes).toBe(
      DEFAULT_RECURRING_EDIT_LOCKOUT_COUNTDOWN_LEAD_MINUTES
    );
  });

  it('defaults banner lead time when not provided', () => {
    const { bannerLeadMinutes: _unusedLead, ...body } =
      validRecurringBannerBody();
    const result =
      upsertRecurringLockoutBannerSettingsRequestSchema.parse(body);

    expect(result.bannerLeadMinutes).toBe(
      DEFAULT_RECURRING_EDIT_LOCKOUT_BANNER_LEAD_MINUTES
    );
  });

  it('enforces content max length', () => {
    expect(() =>
      upsertRecurringLockoutBannerSettingsRequestSchema.parse(
        validRecurringBannerBody({
          leadContent: 'a'.repeat(BANNER_CONTENT_MAX_LENGTH + 1),
        })
      )
    ).toThrow();
  });

  it('rejects negative banner lead time', () => {
    const result = upsertRecurringLockoutBannerSettingsRequestSchema.safeParse(
      validRecurringBannerBody({ bannerLeadMinutes: -1 })
    );

    expect(result.success).toBe(false);
    if (result.success) {
      throw new Error('Expected validation failure for negative lead time');
    }
    expect(result.error.issues[0]?.path).toEqual(['bannerLeadMinutes']);
  });

  it('rejects zero edit countdown lead time', () => {
    const result = upsertRecurringLockoutBannerSettingsRequestSchema.safeParse(
      validRecurringBannerBody({ editCountdownLeadMinutes: 0 })
    );

    expect(result.success).toBe(false);
    if (result.success) {
      throw new Error(
        'Expected validation failure for zero edit countdown lead time'
      );
    }
    expect(result.error.issues[0]?.path).toEqual(['editCountdownLeadMinutes']);
  });

  it('rejects invalid time format', () => {
    const result = upsertRecurringLockoutBannerSettingsRequestSchema.safeParse(
      validRecurringBannerBody({ startTimeOfDay: '3:00 PM' })
    );

    expect(result.success).toBe(false);
  });

  it('rejects endTimeOfDay earlier than startTimeOfDay', () => {
    const result = upsertRecurringLockoutBannerSettingsRequestSchema.safeParse(
      validRecurringBannerBody({
        startTimeOfDay: '21:00',
        endTimeOfDay: '20:59',
      })
    );

    expect(result.success).toBe(false);
    if (result.success) {
      throw new Error('Expected validation failure for invalid time range');
    }
    expect(result.error.issues[0]?.path).toEqual(['endTimeOfDay']);
  });
});
