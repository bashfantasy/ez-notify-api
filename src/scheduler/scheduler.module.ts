import { Module } from '@nestjs/common';
import { InternalApiKeyGuard } from '../auth/internal-api-key.guard.js';
import { SchedulerController } from './scheduler.controller.js';
import { SchedulerService } from './scheduler.service.js';

@Module({
  controllers: [SchedulerController],
  providers: [InternalApiKeyGuard, SchedulerService],
})
export class SchedulerModule {}
