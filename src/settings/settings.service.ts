import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { EncryptionService } from '../common/crypto/encryption.service.js';
import {
  SETTING_DEFINITION_MAP,
  SETTING_DEFINITIONS,
  SETTING_KEYS,
  type SettingKey,
} from './settings.constants.js';
import { buildEventFlexMessage } from '../events/flex-message.util.js';

export interface SettingItemDto {
  key: string;
  category: string;
  label: string;
  description: string;
  isSecret: boolean;
  value: string;
  hasValue: boolean;
  updatedAt: string;
}

export interface UpdateSettingEntry {
  key: string;
  value?: string;
  clear?: boolean;
}

export interface DispatchChannelConfig {
  defaultChannels: string[];
  defaultImageUrl: string;
  timezone: string;
  line: {
    channelAccessToken: string | null;
    targetUserId: string | null;
  };
  telegram: {
    botToken: string | null;
    chatId: string | null;
  };
  email: {
    smtpHost: string | null;
    smtpPort: number;
    smtpUser: string | null;
    smtpPass: string | null;
    from: string | null;
    to: string | null;
  };
}

@Injectable()
export class SettingsService implements OnModuleInit {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureDefaultSettings();
    } catch (err) {
      this.logger.warn(
        `Skipping default setting seed on boot: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async ensureDefaultSettings(): Promise<void> {
    for (const def of SETTING_DEFINITIONS) {
      const existing = await this.prisma.appSetting.findUnique({
        where: { key: def.key },
      });
      if (!existing) {
        let valueEncrypted: string | null = null;
        let valuePlain: string | null = def.isSecret
          ? null
          : (def.defaultPlain ?? '');
        if (def.key === SETTING_KEYS.N8N_INTERNAL_API_KEY) {
          const generatedKey = randomBytes(24).toString('hex');
          valueEncrypted = this.encryption.encrypt(generatedKey);
        } else if (
          def.key === SETTING_KEYS.LINE_BOT_TARGET_USER_ID &&
          !valuePlain
        ) {
          valuePlain = process.env['OWNER_LINE_USER_ID']?.trim() ?? '';
        }
        await this.prisma.appSetting.create({
          data: {
            key: def.key,
            category: def.category,
            label: def.label,
            description: def.description,
            isSecret: def.isSecret,
            valuePlain,
            valueEncrypted,
          },
        });
      }
    }
  }

  async getPublicBootstrap() {
    const keys = [
      SETTING_KEYS.LIFF_ID,
      SETTING_KEYS.APP_DEFAULT_IMAGE_URL,
      SETTING_KEYS.APP_CLIPBOARD_BASE_URL,
      SETTING_KEYS.APP_TIMEZONE,
    ];
    const rows = await this.prisma.appSetting.findMany({
      where: { key: { in: keys }, isSecret: false },
    });
    const map = new Map(rows.map((r) => [r.key, r.valuePlain ?? '']));

    return {
      liffId: map.get(SETTING_KEYS.LIFF_ID) || '',
      defaultImageUrl: map.get(SETTING_KEYS.APP_DEFAULT_IMAGE_URL) || '',
      clipboardBaseUrl:
        map.get(SETTING_KEYS.APP_CLIPBOARD_BASE_URL) ||
        'https://ez-notify.netlify.app',
      timezone: map.get(SETTING_KEYS.APP_TIMEZONE) || 'Asia/Taipei',
    };
  }

  async getMaskedSettings(): Promise<SettingItemDto[]> {
    const rows = await this.prisma.appSetting.findMany();
    const rowMap = new Map(rows.map((r) => [r.key, r]));

    return SETTING_DEFINITIONS.map((def) => {
      const row = rowMap.get(def.key);
      if (!row) {
        return {
          key: def.key,
          category: def.category,
          label: def.label,
          description: def.description,
          isSecret: def.isSecret,
          value: def.isSecret ? '' : (def.defaultPlain ?? ''),
          hasValue: Boolean(!def.isSecret && def.defaultPlain),
          updatedAt: new Date(0).toISOString(),
        };
      }

      if (def.isSecret) {
        let decrypted: string | null = null;
        if (row.valueEncrypted) {
          try {
            decrypted = this.encryption.decrypt(row.valueEncrypted);
          } catch {
            decrypted = null;
          }
        }
        return {
          key: row.key,
          category: row.category,
          label: row.label,
          description: row.description,
          isSecret: true,
          value: EncryptionService.maskSecret(decrypted),
          hasValue: Boolean(decrypted && decrypted.length > 0),
          updatedAt: row.updatedAt.toISOString(),
        };
      }

      const plain = row.valuePlain ?? '';
      return {
        key: row.key,
        category: row.category,
        label: row.label,
        description: row.description,
        isSecret: false,
        value: plain,
        hasValue: plain.length > 0,
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  async updateSettings(
    entries: UpdateSettingEntry[],
  ): Promise<SettingItemDto[]> {
    for (const entry of entries) {
      const def = SETTING_DEFINITION_MAP.get(entry.key as SettingKey);
      if (!def) {
        throw new BadRequestException(`Unknown setting key: ${entry.key}`);
      }

      if (def.isSecret) {
        if (entry.clear) {
          await this.prisma.appSetting.upsert({
            where: { key: def.key },
            create: {
              key: def.key,
              category: def.category,
              label: def.label,
              description: def.description,
              isSecret: true,
              valuePlain: null,
              valueEncrypted: null,
            },
            update: {
              valuePlain: null,
              valueEncrypted: null,
            },
          });
          continue;
        }

        const trimmed = entry.value?.trim() ?? '';
        if (!trimmed) {
          // Preserve existing secret when blank
          continue;
        }

        const encrypted = this.encryption.encrypt(trimmed);
        await this.prisma.appSetting.upsert({
          where: { key: def.key },
          create: {
            key: def.key,
            category: def.category,
            label: def.label,
            description: def.description,
            isSecret: true,
            valuePlain: null,
            valueEncrypted: encrypted,
          },
          update: {
            valuePlain: null,
            valueEncrypted: encrypted,
          },
        });
      } else {
        const plain = entry.clear ? '' : (entry.value?.trim() ?? '');
        await this.prisma.appSetting.upsert({
          where: { key: def.key },
          create: {
            key: def.key,
            category: def.category,
            label: def.label,
            description: def.description,
            isSecret: false,
            valuePlain: plain,
            valueEncrypted: null,
          },
          update: {
            valuePlain: plain,
            valueEncrypted: null,
          },
        });
      }
    }

    return this.getMaskedSettings();
  }

  async getDecryptedValue(key: SettingKey): Promise<string | null> {
    const row = await this.prisma.appSetting.findUnique({ where: { key } });
    if (!row) {
      return null;
    }
    if (row.isSecret) {
      if (!row.valueEncrypted) {
        return null;
      }
      return this.encryption.decrypt(row.valueEncrypted);
    }
    return row.valuePlain && row.valuePlain.length > 0 ? row.valuePlain : null;
  }

  async getDispatchChannelConfig(): Promise<DispatchChannelConfig> {
    const rows = await this.prisma.appSetting.findMany();
    const map = new Map<string, string | null>();
    for (const row of rows) {
      if (row.isSecret) {
        map.set(
          row.key,
          row.valueEncrypted ? this.encryption.decrypt(row.valueEncrypted) : null,
        );
      } else {
        map.set(
          row.key,
          row.valuePlain && row.valuePlain.length > 0 ? row.valuePlain : null,
        );
      }
    }

    const rawChannels = map.get(SETTING_KEYS.APP_DEFAULT_CHANNELS) ?? 'line';
    const defaultChannels = rawChannels
      .split(',')
      .map((c) => c.trim().toLowerCase())
      .filter((c) => ['line', 'telegram', 'email'].includes(c));

    const smtpPort = Number.parseInt(
      map.get(SETTING_KEYS.EMAIL_SMTP_PORT) ?? '587',
      10,
    );

    return {
      defaultChannels: defaultChannels.length > 0 ? defaultChannels : ['line'],
      defaultImageUrl: map.get(SETTING_KEYS.APP_DEFAULT_IMAGE_URL) ?? '',
      timezone: map.get(SETTING_KEYS.APP_TIMEZONE) ?? 'Asia/Taipei',
      line: {
        channelAccessToken:
          map.get(SETTING_KEYS.LINE_BOT_CHANNEL_ACCESS_TOKEN) ?? null,
        targetUserId: map.get(SETTING_KEYS.LINE_BOT_TARGET_USER_ID) ?? null,
      },
      telegram: {
        botToken: map.get(SETTING_KEYS.TELEGRAM_BOT_TOKEN) ?? null,
        chatId: map.get(SETTING_KEYS.TELEGRAM_CHAT_ID) ?? null,
      },
      email: {
        smtpHost: map.get(SETTING_KEYS.EMAIL_SMTP_HOST) ?? null,
        smtpPort: Number.isNaN(smtpPort) ? 587 : smtpPort,
        smtpUser: map.get(SETTING_KEYS.EMAIL_SMTP_USER) ?? null,
        smtpPass: map.get(SETTING_KEYS.EMAIL_SMTP_PASS) ?? null,
        from: map.get(SETTING_KEYS.EMAIL_FROM) ?? null,
        to: map.get(SETTING_KEYS.EMAIL_TO) ?? null,
      },
    };
  }

  async testDispatch(channels?: string[], message?: string) {
    const webhookUrl = await this.getDecryptedValue(
      SETTING_KEYS.N8N_TEST_WEBHOOK_URL,
    );
    if (!webhookUrl) {
      throw new ServiceUnavailableException(
        'n8n.test_webhook_url is not configured in Settings',
      );
    }

    const channelConfig = await this.getDispatchChannelConfig();
    const internalKey = await this.getDecryptedValue(
      SETTING_KEYS.N8N_INTERNAL_API_KEY,
    );
    const activeChannels =
      channels && channels.length > 0
        ? channels
        : channelConfig.defaultChannels;
    const text =
      message?.trim() ||
      `EZ-Notify v2 測試推播成功！(${new Date().toISOString()})`;
    const imageUrl = channelConfig.defaultImageUrl || null;
    const lineFlexMessages = buildEventFlexMessage({
      message: text,
      imgUrl: imageUrl,
    });

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(internalKey ? { 'X-Internal-Api-Key': internalKey } : {}),
      },
      body: JSON.stringify({
        test: true,
        message: text,
        imgUrl: imageUrl,
        channels: activeChannels,
        lineFlexMessages,
        channelConfig,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const responseText = await response.text();
    if (!response.ok) {
      throw new ServiceUnavailableException(
        `n8n test webhook returned HTTP ${response.status}: ${responseText.slice(0, 300)}`,
      );
    }

    return {
      success: true,
      channels: activeChannels,
      n8nStatus: response.status,
      n8nResponse: responseText.slice(0, 500),
    };
  }

  async rotateInternalApiKey(): Promise<{ internalApiKey: string }> {
    const newKey = randomBytes(24).toString('hex');
    await this.updateSettings([
      { key: SETTING_KEYS.N8N_INTERNAL_API_KEY, value: newKey },
    ]);
    return { internalApiKey: newKey };
  }
}
