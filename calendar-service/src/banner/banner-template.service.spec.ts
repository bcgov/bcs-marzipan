import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { DatabaseService } from '../database/database.service';
import { BannerTemplateService } from './banner-template.service';

const SAMPLE_BODY_RICH_TEXT = JSON.stringify({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Hello' }],
    },
  ],
});

describe('BannerTemplateService', () => {
  let service: BannerTemplateService;

  const mockDatabaseService = {
    db: {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const db = mockDatabaseService.db;
    db.select.mockReturnValue(db);
    db.from.mockReturnValue(db);
    db.where.mockReturnValue(db);
    db.orderBy.mockReturnValue(db);
    db.limit.mockReturnValue(db);
    db.insert.mockReturnValue(db);
    db.values.mockReturnValue(db);
    db.returning.mockResolvedValue([]);
    db.update.mockReturnValue(db);
    db.set.mockReturnValue(db);
    db.delete.mockReturnValue(db);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BannerTemplateService,
        { provide: DatabaseService, useValue: mockDatabaseService },
      ],
    }).compile();

    service = module.get<BannerTemplateService>(BannerTemplateService);
  });

  const validBody = {
    name: 'Maintenance',
    bodyRichText: SAMPLE_BODY_RICH_TEXT,
    appearancePreset: 'brand' as const,
    icon: 'info' as const,
    customBackgroundColor: null,
    primaryAction: null,
    secondaryAction: null,
    isDismissible: true,
  };

  it('throws ConflictException when at template cap', async () => {
    mockDatabaseService.db.from.mockResolvedValueOnce([{ count: 10 }]);

    await expect(service.createTemplate(validBody, 1)).rejects.toThrow(
      ConflictException
    );
  });
});
