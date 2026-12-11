import { beforeEach, describe, expect, it, vi } from 'vitest';

import { categories, dateStatuses } from '@corpcal/database/schema';

import {
  applyLookAheadSectionAutomation,
  isDateStatusConfirmed,
  resolveCategoryLookAheadSection,
} from './look-ahead-section-automation';

function makeDb(handlers: {
  category?: { lookAheadSection: string | null } | undefined;
  dateStatusName?: string | undefined;
}) {
  const select = vi.fn().mockImplementation(() => {
    const chain: {
      from: ReturnType<typeof vi.fn>;
      where: ReturnType<typeof vi.fn>;
      limit: ReturnType<typeof vi.fn>;
    } = {
      from: vi.fn(),
      where: vi.fn(),
      limit: vi.fn(),
    };
    chain.from.mockReturnValue(chain);
    chain.where.mockReturnValue(chain);
    chain.limit.mockImplementation(() => {
      const table = chain.from.mock.calls.at(-1)?.[0];
      if (table === categories) {
        return Promise.resolve(
          handlers.category === undefined ? [] : [handlers.category]
        );
      }
      if (table === dateStatuses) {
        return Promise.resolve(
          handlers.dateStatusName === undefined
            ? []
            : [{ name: handlers.dateStatusName }]
        );
      }
      return Promise.resolve([]);
    });
    return chain;
  });

  return { select };
}

describe('resolveCategoryLookAheadSection', () => {
  it('returns null when category id is missing', async () => {
    const db = makeDb({});
    await expect(
      resolveCategoryLookAheadSection(db as never, null)
    ).resolves.toBeNull();
    expect(db.select).not.toHaveBeenCalled();
  });

  it('returns category mapping when present', async () => {
    const db = makeDb({ category: { lookAheadSection: 'events' } });
    await expect(resolveCategoryLookAheadSection(db as never, 3)).resolves.toBe(
      'events'
    );
    expect(db.select).toHaveBeenCalled();
  });
});

describe('isDateStatusConfirmed', () => {
  it('matches confirmed lookup names case-insensitively', async () => {
    const db = makeDb({ dateStatusName: 'Confirmed' });
    await expect(isDateStatusConfirmed(db as never, 2)).resolves.toBe(true);
  });

  it('returns false for non-confirmed statuses', async () => {
    const db = makeDb({ dateStatusName: 'tbd' });
    await expect(isDateStatusConfirmed(db as never, 1)).resolves.toBe(false);
  });
});

describe('applyLookAheadSectionAutomation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const baseParams = {
    isConfidential: false,
    isIssue: false,
    dateStatusId: 1,
    categoryId: 10,
    existingSection: null as string | null,
    existingIsManual: false,
    dtoSection: undefined as string | null | undefined,
    dtoIsManual: undefined as boolean | undefined,
    hasDtoSection: false,
    hasDtoIsManual: false,
  };

  it('skips db lookups when manual override stays in effect', async () => {
    const db = makeDb({
      category: { lookAheadSection: 'news' },
      dateStatusName: 'confirmed',
    });

    const result = await applyLookAheadSectionAutomation({
      db: db as never,
      ...baseParams,
      isIssue: true,
      existingSection: 'events',
      existingIsManual: true,
    });

    expect(result).toEqual({
      lookAheadSection: 'events',
      lookAheadSectionIsManual: true,
    });
    expect(db.select).not.toHaveBeenCalled();
  });

  it('loads category and date status when applying automatic rules', async () => {
    const db = makeDb({
      category: { lookAheadSection: 'news' },
      dateStatusName: 'confirmed',
    });

    const result = await applyLookAheadSectionAutomation({
      db: db as never,
      ...baseParams,
      existingIsManual: false,
    });

    expect(db.select).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      lookAheadSection: 'news',
      lookAheadSectionIsManual: false,
    });
  });

  it('infers manual flag when dto sends only section', async () => {
    const db = makeDb({
      category: { lookAheadSection: 'news' },
      dateStatusName: 'confirmed',
    });

    const result = await applyLookAheadSectionAutomation({
      db: db as never,
      ...baseParams,
      dtoSection: 'events',
      hasDtoSection: true,
      hasDtoIsManual: false,
    });

    expect(db.select).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      lookAheadSection: 'events',
      lookAheadSectionIsManual: true,
    });
  });
});
