import { SchedulerService } from './scheduler.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SettingsService } from '../settings/settings.service.js';

describe('SchedulerService', () => {
  const channelConfig = {
    defaultChannels: ['line'],
    defaultImageUrl: 'https://example.com/default.jpg',
    timezone: 'Asia/Taipei',
    line: { channelAccessToken: 'tok-line', targetUserId: 'U_OWNER' },
    telegram: { botToken: null, chatId: null },
    email: {
      resendApiKey: null,
      from: null,
      to: null,
    },
  };

  it('claims due events idempotently and skips P2002 duplicates', async () => {
    const dueEvent = {
      id: 'ev-1',
      message: '慈濟打針提醒',
      imgUrl: 'https://example.com/img.jpg',
      startDate: '2026-12-06',
      notifyTime: '06:00',
      timezone: 'Asia/Taipei',
      recurrenceType: 'YEARLY',
      recurrenceInterval: 1,
      endDate: null,
      channels: ['line', 'telegram'],
      isActive: true,
      nextRunAt: new Date('2026-12-05T22:00:00.000Z'),
    };

    let createdOnce = false;
    const createCustomizeCard = vi.fn().mockResolvedValue({ id: 'cc-auto-1' });
    const prisma = {
      scheduledEvent: {
        findMany: vi.fn().mockResolvedValue([dueEvent]),
      },
      eventDelivery: {
        create: vi.fn(async () => {
          if (createdOnce) {
            throw Object.assign(new Error('Unique violation'), { code: 'P2002' });
          }
          createdOnce = true;
          return { id: 'del-1' };
        }),
      },
      customizeCard: {
        create: createCustomizeCard,
      },
    } as unknown as PrismaService;

    const settingsService = {
      getDispatchChannelConfig: vi.fn().mockResolvedValue(channelConfig),
    } as unknown as SettingsService;

    const svc = new SchedulerService(prisma, settingsService);
    const first = await svc.claimDueEvents(new Date('2026-12-05T22:01:00.000Z'));
    expect(first.count).toBe(1);
    expect(first.events[0]['deliveryId']).toBe('del-1');
    expect(first.events[0]['channels']).toEqual(['line', 'telegram']);
    expect(Array.isArray(first.events[0]['lineFlexMessages'])).toBe(true);
    expect(createCustomizeCard).toHaveBeenCalledTimes(1);
    const savedArg = (createCustomizeCard.mock.calls[0] as any)[0];
    expect(savedArg.data.name).toBe('[2026-12-06] 慈濟打針提醒');
    expect(savedArg.data.flexJson.type).toBe('bubble');
    expect(savedArg.data.flexJson.hero.url).toBe('https://example.com/img.jpg');
    expect(savedArg.data.flexJson.body.action).toBeUndefined();

    const second = await svc.claimDueEvents(
      new Date('2026-12-05T22:02:00.000Z'),
    );
    expect(second.count).toBe(0);
    expect(createCustomizeCard).toHaveBeenCalledTimes(1);
  });

  it('skips customizeCard creation when line channel is not enabled and tolerates save errors', async () => {
    const emailOnlyEvent = {
      id: 'ev-email',
      message: '僅寄信提醒',
      imgUrl: null,
      startDate: '2026-12-06',
      notifyTime: '06:00',
      timezone: 'Asia/Taipei',
      recurrenceType: 'NONE',
      recurrenceInterval: 1,
      endDate: null,
      channels: ['email'],
      isActive: true,
      nextRunAt: new Date('2026-12-05T22:00:00.000Z'),
    };
    const createCustomizeCard = vi.fn().mockRejectedValue(new Error('DB glitch'));
    const prisma = {
      scheduledEvent: {
        findMany: vi.fn().mockResolvedValue([emailOnlyEvent]),
      },
      eventDelivery: {
        create: vi.fn().mockResolvedValue({ id: 'del-email' }),
      },
      customizeCard: {
        create: createCustomizeCard,
      },
    } as unknown as PrismaService;
    const settingsService = {
      getDispatchChannelConfig: vi.fn().mockResolvedValue(channelConfig),
    } as unknown as SettingsService;

    const svc = new SchedulerService(prisma, settingsService);
    const res = await svc.claimDueEvents(new Date('2026-12-05T22:01:00.000Z'));
    expect(res.count).toBe(1);
    expect(createCustomizeCard).not.toHaveBeenCalled();

    // Now test LINE event when customizeCard.create fails: claim must still succeed
    (prisma.scheduledEvent.findMany as any).mockResolvedValueOnce([
      { ...emailOnlyEvent, id: 'ev-line-err', channels: ['line'] },
    ]);
    const resWithErr = await svc.claimDueEvents(new Date('2026-12-05T22:01:00.000Z'));
    expect(resWithErr.count).toBe(1);
    expect(createCustomizeCard).toHaveBeenCalledTimes(1);
  });

  it('advances YEARLY event on SENT and deactivates NONE event on SENT', async () => {
    const updateEventMock = vi.fn(async ({ data }: any) => ({
      id: 'ev-yearly',
      ...data,
    }));

    const prismaYearly = {
      eventDelivery: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'del-1',
          scheduledFor: new Date('2026-12-05T22:00:00.000Z'),
          event: {
            id: 'ev-yearly',
            startDate: '2026-12-06',
            notifyTime: '06:00',
            timezone: 'Asia/Taipei',
            recurrenceType: 'YEARLY',
            recurrenceInterval: 1,
            endDate: null,
            lastNotifiedAt: null,
          },
        }),
        update: vi.fn().mockResolvedValue({ id: 'del-1', status: 'SENT' }),
      },
      scheduledEvent: { update: updateEventMock },
    } as unknown as PrismaService;

    const svc = new SchedulerService(
      prismaYearly,
      {} as unknown as SettingsService,
    );
    const res = await svc.reportDeliveryResult(
      'del-1',
      { status: 'SENT', channelResults: { line: 'ok' } },
      new Date('2026-12-05T22:01:00.000Z'),
    );
    expect(res.event.isActive).toBe(true);
    expect(res.event.nextRunAt).toBe('2027-12-05T22:00:00.000Z');

    // One-time event
    const prismaOnce = {
      eventDelivery: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'del-2',
          scheduledFor: new Date('2026-12-05T22:00:00.000Z'),
          event: {
            id: 'ev-once',
            startDate: '2026-12-06',
            notifyTime: '06:00',
            timezone: 'Asia/Taipei',
            recurrenceType: 'NONE',
            recurrenceInterval: 1,
            endDate: null,
            lastNotifiedAt: null,
          },
        }),
        update: vi.fn().mockResolvedValue({ id: 'del-2', status: 'SENT' }),
      },
      scheduledEvent: {
        update: vi.fn(async ({ data }: any) => ({ id: 'ev-once', ...data })),
      },
    } as unknown as PrismaService;

    const svcOnce = new SchedulerService(
      prismaOnce,
      {} as unknown as SettingsService,
    );
    const resOnce = await svcOnce.reportDeliveryResult(
      'del-2',
      { status: 'SENT' },
      new Date('2026-12-05T22:01:00.000Z'),
    );
    expect(resOnce.event.isActive).toBe(false);
    expect(resOnce.event.nextRunAt).toBeNull();
  });

  it('returns decrypted integration keys for internal n8n config', async () => {
    const settingsService = {
      getDecryptedValue: vi.fn(async (key: string) => {
        if (key === 'n8n.scrape_do_api_key') return 'scrapedo-secret-token';
        if (key === 'n8n.farming_line_bot_token') return 'farming-line-token';
        if (key === 'email.resend_api_key') return 're_test_key';
        return null;
      }),
    } as unknown as SettingsService;
    const svc = new SchedulerService({} as unknown as PrismaService, settingsService);
    const config = await svc.getN8nIntegrationConfig();
    expect(config).toEqual({
      scrapeDoApiKey: 'scrapedo-secret-token',
      farmingLineBotToken: 'farming-line-token',
      resendApiKey: 're_test_key',
    });
  });
});
