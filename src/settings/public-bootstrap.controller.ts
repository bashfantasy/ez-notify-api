import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { SettingsService } from './settings.service.js';

@Controller('api/v1/public')
export class PublicBootstrapController {
  constructor(private readonly settingsService: SettingsService) {}

  @Public()
  @Get('bootstrap')
  async bootstrap() {
    return this.settingsService.getPublicBootstrap();
  }
}
