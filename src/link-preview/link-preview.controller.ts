import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { IsString, IsNotEmpty } from 'class-validator';
import { LinkPreviewService } from './link-preview.service.js';

class LinkPreviewDto {
  @IsString()
  @IsNotEmpty()
  url!: string;
}

@Controller('api/v1/link-preview')
export class LinkPreviewController {
  constructor(private readonly linkPreviewService: LinkPreviewService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async preview(@Body() dto: LinkPreviewDto) {
    return this.linkPreviewService.fetchPreview(dto.url);
  }
}
