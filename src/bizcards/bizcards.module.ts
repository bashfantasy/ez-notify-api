import { Module } from '@nestjs/common';
import { BizcardsController } from './bizcards.controller.js';
import { BizcardsService } from './bizcards.service.js';

@Module({
  controllers: [BizcardsController],
  providers: [BizcardsService],
})
export class BizcardsModule {}
