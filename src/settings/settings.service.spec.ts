import { randomBytes } from 'node:crypto';
import { EncryptionService } from '../common/crypto/encryption.service.js';
import { SettingsService } from './settings.service.js';
import { SETTING_KEYS } from './settings.constants.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('SettingsService', () => {
  const encKey = randomBytes(32).toString('base64');
  let store: Map<string, any>;
  let prismaMock: PrismaService;
  let encryption: EncryptionService;
  let service: SettingsService;

  beforeEach(() => {
    store = new Map();
    prismaMock = {
      appSetting: {
        findUnique: vi.fn(async ({ where }: any) => store.get(where.key) ?? null),
        findMany: vi.fn(async () => Array.from(store.values())),
        create: vi.fn(async ({ data }: any) => {
          const row = { ...data, updatedAt: new Date() };
          store.set(data.key, row);
          return row;
        }),
        upsert: vi.fn(async ({ where, create, update }: any) => {
          const existing = store.get(where.key);
          const row = existing
            ? { ...existing, ...update, updatedAt: new Date() }
            : { ...create, updatedAt: new Date() };
          store.set(where.key, row);
          return row;
        }),
      },
    } as unknown as PrismaService;
    encryption = new EncryptionService(encKey);
    service = new SettingsService(prismaMock, encryption);
  });

  it('encrypts secrets, masks them on read, and preserves existing secrets on blank update', async () => {
    await service.updateSettings([
      {
        key: SETTING_KEYS.IMGBB_API_KEY,
        value: 'e0be9688e688f2af910714b68edb592d',
      },
    ]);

    const rawRow = store.get(SETTING_KEYS.IMGBB_API_KEY);
    expect(rawRow.valuePlain).toBeNull();
    expect(rawRow.valueEncrypted).toMatch(/^v1:/);

    const maskedList = await service.getMaskedSettings();
    const imgbb = maskedList.find((s) => s.key === SETTING_KEYS.IMGBB_API_KEY);
    expect(imgbb?.value).toBe('••••592d');
    expect(imgbb?.hasValue).toBe(true);

    // Blank update preserves stored secret
    await service.updateSettings([
      { key: SETTING_KEYS.IMGBB_API_KEY, value: '' },
    ]);
    expect(
      await service.getDecryptedValue(SETTING_KEYS.IMGBB_API_KEY),
    ).toBe('e0be9688e688f2af910714b68edb592d');
  });

  it('forwards test dispatch payload to configured n8n test webhook', async () => {
    const origFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"ok":true}',
    }) as unknown as typeof fetch;

    try {
      await service.updateSettings([
        {
          key: SETTING_KEYS.N8N_TEST_WEBHOOK_URL,
          value: 'http://n8n.n8n.svc.cluster.local:5678/webhook/test',
        },
        {
          key: SETTING_KEYS.LINE_BOT_CHANNEL_ACCESS_TOKEN,
          value: 'line-secret-token',
        },
      ]);

      const res = await service.testDispatch(['line'], 'hello test');
      expect(res.success).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith(
        'http://n8n.n8n.svc.cluster.local:5678/webhook/test',
        expect.objectContaining({ method: 'POST' }),
      );
    } finally {
      global.fetch = origFetch;
    }
  });
});
