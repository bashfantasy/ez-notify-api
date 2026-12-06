import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

function assertFlexJsonObject(
  value: unknown,
): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('flexJson must be a valid JSON object');
  }
}

@Injectable()
export class CustomizeCardsService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const cards = await this.prisma.customizeCard.findMany({
      orderBy: { updatedAt: 'desc' },
    });
    return { customizeCards: cards };
  }

  async create(name: string, flexJson: unknown) {
    assertFlexJsonObject(flexJson);
    const trimmed = name.trim();
    if (!trimmed) {
      throw new BadRequestException('Card name is required');
    }
    const card = await this.prisma.customizeCard.create({
      data: {
        name: trimmed,
        flexJson: flexJson as any,
      },
    });
    return { card };
  }

  async update(id: string, input: { name?: string; flexJson?: unknown }) {
    const existing = await this.prisma.customizeCard.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`CustomizeCard ${id} not found`);
    }
    if (input.flexJson !== undefined) {
      assertFlexJsonObject(input.flexJson);
    }
    const card = await this.prisma.customizeCard.update({
      where: { id },
      data: {
        name: input.name !== undefined ? input.name.trim() : existing.name,
        flexJson:
          input.flexJson !== undefined
            ? (input.flexJson as any)
            : (existing.flexJson as any),
      },
    });
    return { card };
  }

  async remove(id: string) {
    const existing = await this.prisma.customizeCard.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`CustomizeCard ${id} not found`);
    }
    await this.prisma.customizeCard.delete({ where: { id } });
    return { deleted: true, id };
  }

  async importCard(raw: Record<string, unknown>) {
    let payload = raw;
    if (typeof raw['encodedTpl'] === 'string') {
      try {
        const decoded = decodeURI(
          Buffer.from(raw['encodedTpl'].trim(), 'base64').toString('utf8'),
        );
        payload = JSON.parse(decoded) as Record<string, unknown>;
      } catch {
        throw new BadRequestException('Invalid legacy .tpl base64 payload');
      }
    }

    const rawName = payload['name'] ?? payload['cardName'];
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    const flexJson = payload['flexJson'] ?? payload['cardJson'];
    if (!name) {
      throw new BadRequestException('Imported card is missing name/cardName');
    }
    assertFlexJsonObject(flexJson);

    return this.create(name, flexJson);
  }
}
