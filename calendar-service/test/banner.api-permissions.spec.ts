import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { createAuthRequest, e2eLogin } from './test-helpers';

const SAMPLE_BODY_RICH_TEXT = JSON.stringify({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'test' }],
    },
  ],
});

describe('Banner API permissions', () => {
  let app: INestApplication;
  let nonAdminToken: string;
  let systemAdminToken: string;

  const upsertBody = {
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
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    nonAdminToken = await e2eLogin(app, 'thomas.garcia');
    systemAdminToken = await e2eLogin(app, 'daniel.robinson');
  });

  afterAll(async () => {
    await app.close();
  });

  it('forbids non-admin users from updating banner', async () => {
    await createAuthRequest(app, nonAdminToken)
      .patch('/banner/settings')
      .send(upsertBody)
      .expect(403);
  });

  it('allows system admins to update banner', async () => {
    const res = await createAuthRequest(app, systemAdminToken)
      .patch('/banner/settings')
      .send(upsertBody)
      .expect(200);

    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('data');
  });

  const templateBody = {
    name: `e2e-template-${Date.now()}`,
    bodyRichText: SAMPLE_BODY_RICH_TEXT,
    appearancePreset: 'brand',
    icon: 'info',
    customBackgroundColor: null,
    primaryAction: null,
    secondaryAction: null,
    isDismissible: true,
  };

  it('forbids non-admin users from listing banner templates', async () => {
    await createAuthRequest(app, nonAdminToken)
      .get('/banner/templates')
      .expect(403);
  });

  it('allows system admins to save custom appearance', async () => {
    await createAuthRequest(app, systemAdminToken)
      .patch('/banner/settings')
      .send({
        ...upsertBody,
        appearancePreset: 'custom',
        customBackgroundColor: '#112233',
      })
      .expect(200);
  });

  it('allows system admins to manage banner templates', async () => {
    await createAuthRequest(app, systemAdminToken)
      .get('/banner/templates')
      .expect(200);

    const created = await createAuthRequest(app, systemAdminToken)
      .post('/banner/templates')
      .send(templateBody)
      .expect(201);

    const id = created.body.data.id as number;

    await createAuthRequest(app, systemAdminToken)
      .patch(`/banner/templates/${id}`)
      .send({ ...templateBody, name: `${templateBody.name}-updated` })
      .expect(200);

    await createAuthRequest(app, systemAdminToken)
      .delete(`/banner/templates/${id}`)
      .expect(200);
  });
});
