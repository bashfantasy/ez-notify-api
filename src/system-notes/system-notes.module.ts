import { Module } from '@nestjs/common';
import { SystemNotesController } from './system-notes.controller.js';
import { SystemNotesService } from './system-notes.service.js';

@Module({
  controllers: [SystemNotesController],
  providers: [SystemNotesService],
})
export class SystemNotesModule {}
