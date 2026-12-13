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

  it('overwrites targetCardId ignoring old slug in JSON and syncs all 4 buttons', async () => {
    const card1 = { id: 'id-1', slug: 'card1', sortOrder: 1, headStr: 'Ep 11', bodyStr: 'b11', imgUrl: '', headColor: '#111', bodyColor: '#555', buttons: [] };
    const card6 = { id: 'id-6', slug: 'card6', sortOrder: 6, headStr: 'Default 6', bodyStr: 'd6', imgUrl: '', headColor: '#111', bodyColor: '#555', buttons: [] };
    const cards = [card1, card6];
    const upsertBtn = vi.fn(async () => ({}));
    const prisma = {
      bizcard: {
        count: vi.fn(async () => cards.length),
        findUnique: vi.fn(async ({ where }: any) => cards.find((c) => c.id === where.id || c.slug === where.slug) ?? null),
        findMany: vi.fn(async () => [...cards]),
        update: vi.fn(async ({ where, data }: any) => {
          const target = cards.find((c) => c.id === where.id)!;
          Object.assign(target, data);
          return target;
        }),
      },
      bizcardButton: {
        upsert: upsertBtn,
      },
    } as unknown as PrismaService;

    const svc = new BizcardsService(prisma);
    const res = await svc.importCard({
      targetCardId: 'id-6',
      slug: 'card1',
      headStr: '我們的藍調時光 1',
      bodyStr: '佳喜與定俊',
      imgUrl: 'https://i.ibb.co/demo.jpg',
      buttons: [
        { slug: 'btn1', label: '精彩預告', value: 'https://a.test', behavior: 'hide', color: '#0284C7' },
        { slug: 'btn2', label: '立即觀看', value: 'https://b.test', behavior: 'url', color: '#0284C7' },
      ],
    });

    expect(card1.headStr).toBe('Ep 11');
    expect(card6.headStr).toBe('我們的藍調時光 1');
    expect(res.importedCard?.id).toBe('id-6');
    expect(upsertBtn).toHaveBeenCalledTimes(4);
    expect((upsertBtn.mock.calls[0] as any)[0].where.bizcardId_slug.bizcardId).toBe('id-6');
  });

  it('creates a new card with next slug when mode is create and supports legacy .dat', async () => {
    const cards: any[] = [
      { id: 'id-1', slug: 'card1', sortOrder: 1, headStr: 'Ep 11', buttons: [] },
    ];
    const upsertBtn = vi.fn(async () => ({}));
    const prisma = {
      bizcard: {
        count: vi.fn(async () => cards.length),
        findMany: vi.fn(async () => [...cards]),
        create: vi.fn(async ({ data }: any) => {
          const created = { id: 'id-2', ...data, buttons: [] };
          cards.push(created);
          return created;
        }),
      },
      bizcardButton: {
        upsert: upsertBtn,
      },
    } as unknown as PrismaService;

    const svc = new BizcardsService(prisma);
    const encodedDat = Buffer.from(
      encodeURI(JSON.stringify({ name: 'card1', headStr: '舊版名片', bodyStr: 'hi', btns: [] })),
      'utf8',
    ).toString('base64');

    const res = await svc.importCard({ mode: 'create', encodedDat });
    expect(cards[0].headStr).toBe('Ep 11');
    expect(res.importedCard?.slug).toBe('card2');
    expect(res.importedCard?.headStr).toBe('舊版名片');
    expect(upsertBtn).toHaveBeenCalledTimes(4);
  });
});
