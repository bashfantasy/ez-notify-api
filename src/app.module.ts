import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { MediaModule } from './media/media.module.js';
import { LinkPreviewModule } from './link-preview/link-preview.module.js';
import { BizcardsModule } from './bizcards/bizcards.module.js';
import { CustomizeCardsModule } from './customize-cards/customize-cards.module.js';
import { EventsModule } from './events/events.module.js';
import { SchedulerModule } from './scheduler/scheduler.module.js';
import { SystemNotesModule } from './system-notes/system-notes.module.js';
import { HealthController } from './health/health.controller.js';
import { LineOwnerGuard } from './auth/line-owner.guard.js';

@Module({
  imports: [
    PrismaModule,
    SettingsModule,
    MediaModule,
    LinkPreviewModule,
    BizcardsModule,
    CustomizeCardsModule,
    EventsModule,
    SchedulerModule,
    SystemNotesModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: LineOwnerGuard,
    },
  ],
})
export class AppModule {}
