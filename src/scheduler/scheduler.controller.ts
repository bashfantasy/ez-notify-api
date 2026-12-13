import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsObject, IsOptional, IsString } from 'class-validator';
import { InternalOnly } from '../auth/public.decorator.js';
import { InternalApiKeyGuard } from '../auth/internal-api-key.guard.js';
import { SchedulerService } from './scheduler.service.js';

class ReportDeliveryResultDto {
  @IsIn(['SENT', 'FAILED'])
  status!: 'SENT' | 'FAILED';

  @IsOptional()
  @IsObject()
  channelResults?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  errorMessage?: string;
}

@Controller('api/v1/scheduler')
@InternalOnly()
@UseGuards(InternalApiKeyGuard)
export class SchedulerController {
  constructor(private readonly schedulerService: SchedulerService) {}

  @Post('claim-due')
  @HttpCode(HttpStatus.OK)
  async claimDue() {
    return this.schedulerService.claimDueEvents();
  }

  @Post('deliveries/:deliveryId/result')
  @HttpCode(HttpStatus.OK)
  async reportResult(
    @Param('deliveryId', new ParseUUIDPipe()) deliveryId: string,
    @Body() dto: ReportDeliveryResultDto,
  ) {
    return this.schedulerService.reportDeliveryResult(deliveryId, dto);
  }

  @Get('n8n-config')
  async getN8nConfig() {
    return this.schedulerService.getN8nIntegrationConfig();
  }
}
