import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { SETTING_KEYS } from '../settings/settings.constants.js';
import {
  buildEventFlexBubble,
  buildEventFlexMessage,
} from '../events/flex-message.util.js';
import {
  computeNextRunAt,
  type RecurrenceKind,
} from '../events/recurrence.util.js';

export interface ReportDeliveryResultInput {
  status: 'SENT' | 'FAILED';
  channelResults?: Record<string, unknown>;
  errorMessage?: string;
}

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
  ) {}

  private buildCustomizeCardName(
    message: string,
    scheduledFor: Date,
    timezone: string,
    fallbackDate: string,
  ): string {
    let localDate = fallbackDate;
    try {
      localDate = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone || 'Asia/Taipei',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(scheduledFor);
    } catch {
      // Fallback to event startDate if timezone is invalid
    }
    const firstLine =
      message
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line.length > 0) || '排程提醒';
    return `[${localDate}] ${firstLine}`.slice(0, 160);
  }

  async claimDueEvents(now: Date = new Date()) {
    const dueEvents = await this.prisma.scheduledEvent.findMany({
      where: {
        isActive: true,
        nextRunAt: {
          not: null,
          lte: now,
        },
      },
      orderBy: { nextRunAt: 'asc' },
      take: 50,
    });

    const channelConfig = await this.settingsService.getDispatchChannelConfig();
    const claimed: Array<Record<string, unknown>> = [];

    for (const ev of dueEvents) {
      if (!ev.nextRunAt) {
        continue;
      }

      try {
        const delivery = await this.prisma.eventDelivery.create({
          data: {
            eventId: ev.id,
            scheduledFor: ev.nextRunAt,
            status: 'CLAIMED',
          },
        });

        const resolvedChannels =
          ev.channels && ev.channels.length > 0
            ? ev.channels
            : channelConfig.defaultChannels;
        const resolvedImgUrl = ev.imgUrl || channelConfig.defaultImageUrl || null;
        const lineFlexMessages = buildEventFlexMessage({
          message: ev.message,
          imgUrl: resolvedImgUrl,
        });

        if (resolvedChannels.includes('line')) {
          try {
            const cardName = this.buildCustomizeCardName(
              ev.message,
              ev.nextRunAt,
              ev.timezone,
              ev.startDate,
            );
            const cleanBubble = buildEventFlexBubble({
              message: ev.message,
              imgUrl: resolvedImgUrl,
            });
            await this.prisma.customizeCard?.create({
              data: {
                name: cardName,
                flexJson: cleanBubble as any,
              },
            });
          } catch (saveErr: unknown) {
            this.logger.warn(
              `Failed to auto-save scheduled event ${ev.id} to customize_cards: ${
                saveErr instanceof Error ? saveErr.message : String(saveErr)
              }`,
            );
          }
        }

        claimed.push({
          deliveryId: delivery.id,
          eventId: ev.id,
          scheduledFor: ev.nextRunAt.toISOString(),
          message: ev.message,
          imgUrl: resolvedImgUrl,
          recurrenceType: ev.recurrenceType,
          channels: resolvedChannels,
          lineFlexMessages,
        });
      } catch (err: unknown) {
        // P2002 = unique constraint (eventId, scheduledFor): already claimed, skip idempotently
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? (err as { code?: string }).code
            : undefined;
        if (code === 'P2002') {
          continue;
        }
        throw err;
      }
    }

    return {
      claimedAt: now.toISOString(),
      count: claimed.length,
      events: claimed,
      channelConfig,
    };
  }

  async reportDeliveryResult(
    deliveryId: string,
    input: ReportDeliveryResultInput,
    now: Date = new Date(),
  ) {
    const delivery = await this.prisma.eventDelivery.findUnique({
      where: { id: deliveryId },
      include: { event: true },
    });

    if (!delivery) {
      throw new NotFoundException(`Delivery ${deliveryId} not found`);
    }

    const updatedDelivery = await this.prisma.eventDelivery.update({
      where: { id: deliveryId },
      data: {
        status: input.status,
        channelResults: (input.channelResults ?? undefined) as any,
        errorMessage: input.errorMessage ?? null,
        completedAt: now,
      },
    });

    const ev = delivery.event;
    const referenceAfter =
      now.getTime() > delivery.scheduledFor.getTime()
        ? now
        : delivery.scheduledFor;

    const nextRunAt = computeNextRunAt(
      {
        startDate: ev.startDate,
        notifyTime: ev.notifyTime,
        timezone: ev.timezone,
        recurrenceType: ev.recurrenceType as RecurrenceKind,
        recurrenceInterval: ev.recurrenceInterval,
        endDate: ev.endDate,
      },
      referenceAfter,
      { inclusive: false },
    );

    const updatedEvent = await this.prisma.scheduledEvent.update({
      where: { id: ev.id },
      data: {
        lastNotifiedAt: input.status === 'SENT' ? now : ev.lastNotifiedAt,
        nextRunAt,
        isActive: nextRunAt !== null,
      },
    });

    return {
      delivery: updatedDelivery,
      event: {
        id: updatedEvent.id,
        isActive: updatedEvent.isActive,
        nextRunAt: updatedEvent.nextRunAt?.toISOString() ?? null,
        lastNotifiedAt: updatedEvent.lastNotifiedAt?.toISOString() ?? null,
      },
    };
  }

  async getN8nIntegrationConfig() {
    const [scrapeDoApiKey, farmingLineBotToken, resendApiKey] =
      await Promise.all([
        this.settingsService.getDecryptedValue(
          SETTING_KEYS.N8N_SCRAPE_DO_API_KEY,
        ),
        this.settingsService.getDecryptedValue(
          SETTING_KEYS.N8N_FARMING_LINE_BOT_TOKEN,
        ),
        this.settingsService.getDecryptedValue(
          SETTING_KEYS.EMAIL_RESEND_API_KEY,
        ),
      ]);
    return {
      scrapeDoApiKey: scrapeDoApiKey ?? null,
      farmingLineBotToken: farmingLineBotToken ?? null,
      resendApiKey: resendApiKey ?? null,
    };
  }
}
