import { Module } from '@nestjs/common';

import { ActivitiesModule } from '../activities/activities.module';
import { DatabaseModule } from '../database/database.module';
import { LocksModule } from '../locks/locks.module';
import { BannerTemplateService } from './banner-template.service';
import { BannerTemplatesController } from './banner-templates.controller';
import { BannerController } from './banner.controller';
import { BannerService } from './banner.service';

@Module({
  imports: [DatabaseModule, ActivitiesModule, LocksModule],
  controllers: [BannerController, BannerTemplatesController],
  providers: [BannerService, BannerTemplateService],
  exports: [BannerService, BannerTemplateService],
})
export class BannerModule {}
