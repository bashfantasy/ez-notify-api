import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { BizcardsService } from './bizcards.service.js';

class CreateBizcardDto {
  @IsOptional()
  @IsString()
  headStr?: string;
}

class UpdateBizcardDto {
  @IsOptional()
  @IsString()
  imgUrl?: string;

  @IsOptional()
  @IsString()
  headStr?: string;

  @IsOptional()
  @IsString()
  bodyStr?: string;

  @IsOptional()
  @IsString()
  headColor?: string;

  @IsOptional()
  @IsString()
  bodyColor?: string;
}

class UpdateBizcardButtonDto {
  @IsOptional()
  @IsString()
  label?: string;

  @IsOptional()
  @IsString()
  value?: string;

  @IsOptional()
  @IsIn(['url', 'phone', 'clipboard', 'hide'])
  behavior?: 'url' | 'phone' | 'clipboard' | 'hide';

  @IsOptional()
  @IsString()
  color?: string;
}

@Controller('api/v1/bizcards')
export class BizcardsController {
  constructor(private readonly bizcardsService: BizcardsService) {}

  @Get()
  async list() {
    return this.bizcardsService.list();
  }

  @Post()
  async create(@Body() dto: CreateBizcardDto) {
    return this.bizcardsService.createCard(dto.headStr);
  }

  @Delete(':id')
  async remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.bizcardsService.deleteCard(id);
  }

  @Put(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateBizcardDto,
  ) {
    return this.bizcardsService.updateCard(id, dto);
  }

  @Put(':id/buttons/:btnId')
  async updateButton(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('btnId', new ParseUUIDPipe()) btnId: string,
    @Body() dto: UpdateBizcardButtonDto,
  ) {
    return this.bizcardsService.updateButton(id, btnId, dto);
  }

  @Post(':id/reset')
  async reset(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.bizcardsService.resetCard(id);
  }

  @Post('import')
  async importCard(@Body() body: Record<string, unknown>) {
    return this.bizcardsService.importCard(body as any);
  }
}
