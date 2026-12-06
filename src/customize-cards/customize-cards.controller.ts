import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';
import { CustomizeCardsService } from './customize-cards.service.js';

class CreateCustomizeCardDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsObject()
  flexJson!: Record<string, unknown>;
}

class UpdateCustomizeCardDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsObject()
  flexJson?: Record<string, unknown>;
}

@Controller('api/v1/customize-cards')
export class CustomizeCardsController {
  constructor(private readonly service: CustomizeCardsService) {}

  @Get()
  async list() {
    return this.service.list();
  }

  @Post()
  async create(@Body() dto: CreateCustomizeCardDto) {
    return this.service.create(dto.name, dto.flexJson);
  }

  @Patch(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCustomizeCardDto,
  ) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  async remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.remove(id);
  }

  @Post('import')
  async importCard(@Body() body: Record<string, unknown>) {
    return this.service.importCard(body);
  }
}
