import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SettingsService } from './settings.service.js';

class SettingEntryInput {
  @IsString()
  key!: string;

  @IsOptional()
  @IsString()
  value?: string;

  @IsOptional()
  @IsBoolean()
  clear?: boolean;
}

class UpdateSettingsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SettingEntryInput)
  settings!: SettingEntryInput[];
}

class TestDispatchDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  channels?: string[];

  @IsOptional()
  @IsString()
  message?: string;
}

@Controller('api/v1/settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async list() {
    const settings = await this.settingsService.getMaskedSettings();
    return { settings };
  }

  @Put()
  async update(@Body() dto: UpdateSettingsDto) {
    const settings = await this.settingsService.updateSettings(dto.settings);
    return { settings };
  }

  @Post('rotate-internal-key')
  async rotateInternalKey() {
    return this.settingsService.rotateInternalApiKey();
  }

  @Post('test-dispatch')
  async testDispatch(@Body() dto: TestDispatchDto) {
    return this.settingsService.testDispatch(dto.channels, dto.message);
  }
}
