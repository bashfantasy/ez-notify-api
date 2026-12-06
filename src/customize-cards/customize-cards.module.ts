import { Module } from '@nestjs/common';
import { CustomizeCardsController } from './customize-cards.controller.js';
import { CustomizeCardsService } from './customize-cards.service.js';

@Module({
  controllers: [CustomizeCardsController],
  providers: [CustomizeCardsService],
})
export class CustomizeCardsModule {}
