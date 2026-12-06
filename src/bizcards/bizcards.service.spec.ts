import { BadRequestException } from '@nestjs/common';
import { BizcardsService } from './bizcards.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('BizcardsService', () => {
  it('creates a new bizcard with next available cardN slug and enforces 12-card limit', async () => {
    const cards = [
      { id: '1', slug: 'card1', sortOrder: 1, buttons: [] },
      { id: '2', slug: 'card2', sortOrder: 2, buttons: [] },
      { id: '3', slug: 'card3', sortOrder: 3, buttons: [] },
    ];
    const createMock = vi.fn(async ({ data }: any) => {
      const created = { id: '4', ...data, buttons: [] };
      cards.push(created);
      return created;
    });
    const prisma = {
      bizcard: {
        count: vi.fn(async () => cards.length),
        findMany: vi.fn(async () => [...cards]),
        create: createMock,
      },
    } as unknown as PrismaService;

    const svc = new BizcardsService(prisma);
    const res = await svc.createCard();
    expect(res.created.slug).toBe('card4');
    expect(res.bizcards).toHaveLength(4);

    // Simulate 12 cards already present
    const fullCards = Array.from({ length: 12 }, (_, i) => ({
      slug: `card${i + 1}`,
      sortOrder: i + 1,
    }));
    (prisma.bizcard.findMany as any).mockResolvedValueOnce(fullCards);
    await expect(svc.createCard()).rejects.toBeInstanceOf(BadRequestException);
  });

  it('prevents deleting the last remaining bizcard', async () => {
    const prisma = {
      bizcard: {
        count: vi.fn(async () => 1),
      },
    } as unknown as PrismaService;
    const svc = new BizcardsService(prisma);
    await expect(svc.deleteCard('only-id')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
