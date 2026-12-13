import { CustomizeCardsService } from './customize-cards.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SettingsService } from '../settings/settings.service.js';

describe('CustomizeCardsService', () => {
  it('auto-converts exported Bizcard JSON into LINE Flex bubble skipping hidden buttons', async () => {
    const createMock = vi.fn(async ({ data }: any) => ({
      id: 'cc-1',
      ...data,
    }));
    const prisma = {
      customizeCard: {
        create: createMock,
      },
    } as unknown as PrismaService;
    const settings = {
      getDecryptedValue: vi
        .fn()
        .mockResolvedValue('https://ez-notify.netlify.app'),
    } as unknown as SettingsService;

    const svc = new CustomizeCardsService(prisma, settings);
    const res = await svc.importCard({
      slug: 'card1',
      imgUrl: 'https://ik.imagekit.io/demo/poster.jpg',
      headStr: '我們的藍調時光 1',
      bodyStr: '佳喜與定俊在魚市場搶標。',
      headColor: '#111111',
      bodyColor: '#555555',
      buttons: [
        { label: '隱藏按鈕', value: 'https://a.test', behavior: 'hide', color: '#0284C7' },
        { label: '立即觀看', value: 'https://b.test', behavior: 'url', color: '#0284C7' },
        { label: '複製ID', value: 'my-id', behavior: 'clipboard', color: '#26A69A' },
      ],
    });

    expect(res.card.name).toBe('我們的藍調時光 1');
    const flex = res.card.flexJson as any;
    expect(flex.type).toBe('bubble');
    expect(flex.hero.url).toBe('https://ik.imagekit.io/demo/poster.jpg');
    expect(flex.footer.contents).toHaveLength(2);
    expect(flex.footer.contents[0].action.uri).toBe('https://b.test');
    expect(flex.footer.contents[1].action.uri).toContain(
      'https://ez-notify.netlify.app/clipboard.html?code=',
    );
  });

  it('imports raw LINE Flex bubble JSON using fallbackName', async () => {
    const prisma = {
      customizeCard: {
        create: vi.fn(async ({ data }: any) => ({ id: 'cc-2', ...data })),
      },
    } as unknown as PrismaService;

    const svc = new CustomizeCardsService(prisma);
    const res = await svc.importCard({
      fallbackName: 'FlexSimulatorCard',
      type: 'bubble',
      body: { type: 'box', layout: 'vertical', contents: [] },
    });

    expect(res.card.name).toBe('FlexSimulatorCard');
    expect((res.card.flexJson as any).type).toBe('bubble');
    expect((res.card.flexJson as any).fallbackName).toBeUndefined();
  });
});
