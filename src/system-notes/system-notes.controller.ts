import { Body, Controller, Get, Put } from '@nestjs/common';
import { IsString } from 'class-validator';
import { SystemNotesService } from './system-notes.service.js';

class UpdateSystemNoteDto {
  @IsString()
  contentHtml!: string;
}

@Controller('api/v1/system-notes')
export class SystemNotesController {
  constructor(private readonly service: SystemNotesService) {}

  @Get('main')
  async getMain() {
    return this.service.getMainNote();
  }

  @Put('main')
  async updateMain(@Body() dto: UpdateSystemNoteDto) {
    return this.service.updateMainNote(dto.contentHtml);
  }
}
