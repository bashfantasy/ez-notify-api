import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { SETTING_KEYS } from '../settings/settings.constants.js';
import {
  computeNextRunAt,
  expandOccurrencesInRange,
  parseHm,
  parseYmd,
  type RecurrenceKind,
} from './recurrence.util.js';

export interface CreateEventInput {
  message: string;
  imgUrl?: string | null;
  startDate: string;
  notifyTime: string;
  timezone?: string;
  recurrenceType?: RecurrenceKind;
  recurrenceInterval?: number;
  endDate?: string | null;
  channels?: string[];
  isActive?: boolean;
}

export type UpdateEventInput = Partial<CreateEventInput>;

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
  ) {}

  async list(from?: string, to?: string) {
    const events = await this.prisma.scheduledEvent.findMany({
      orderBy: [{ startDate: 'asc' }, { notifyTime: 'asc' }],
    });

    if (!from || !to) {
      return { events, occurrences: [] };
    }

    try {
      parseYmd(from);
      parseYmd(to);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Invalid date range',
      );
    }

    const occurrences: Array<{
      eventId: string;
      date: string;
      notifyTime: string;
      message: string;
      imgUrl: string | null;
      recurrenceType: RecurrenceKind;
      isActive: boolean;
      channels: string[];
    }> = [];

    for (const ev of events) {
      const dates = expandOccurrencesInRange(
        {
          startDate: ev.startDate,
          notifyTime: ev.notifyTime,
          timezone: ev.timezone,
          recurrenceType: ev.recurrenceType as RecurrenceKind,
          recurrenceInterval: ev.recurrenceInterval,
          endDate: ev.endDate,
        },
        from,
        to,
      );
      for (const date of dates) {
        occurrences.push({
          eventId: ev.id,
          date,
          notifyTime: ev.notifyTime,
          message: ev.message,
          imgUrl: ev.imgUrl,
          recurrenceType: ev.recurrenceType as RecurrenceKind,
          isActive: ev.isActive,
          channels: ev.channels,
        });
      }
    }

    return { events, occurrences };
  }

  async create(input: CreateEventInput) {
    this.validateDateTimeInputs(
      input.startDate,
      input.notifyTime,
      input.endDate,
    );

    const defaultTz =
      (await this.settingsService.getDecryptedValue(SETTING_KEYS.APP_TIMEZONE)) ||
      'Asia/Taipei';
    const timezone = input.timezone?.trim() || defaultTz;
    const recurrenceType: RecurrenceKind = input.recurrenceType ?? 'NONE';
    const recurrenceInterval = Math.max(1, input.recurrenceInterval ?? 1);
    const isActive = input.isActive ?? true;

    const nextRunAt = isActive
      ? computeNextRunAt(
          {
            startDate: input.startDate,
            notifyTime: input.notifyTime,
            timezone,
            recurrenceType,
            recurrenceInterval,
            endDate: input.endDate ?? null,
          },
          new Date(),
          { inclusive: true },
        )
      : null;

    return this.prisma.scheduledEvent.create({
      data: {
        message: input.message.trim(),
        imgUrl: input.imgUrl?.trim() || null,
        startDate: input.startDate,
        notifyTime: input.notifyTime,
        timezone,
        recurrenceType,
        recurrenceInterval,
        endDate: input.endDate || null,
        channels: input.channels ?? [],
        isActive: isActive && nextRunAt !== null,
        nextRunAt,
      },
    });
  }

  async update(id: string, input: UpdateEventInput) {
    const existing = await this.prisma.scheduledEvent.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Event ${id} not found`);
    }

    const startDate = input.startDate ?? existing.startDate;
    const notifyTime = input.notifyTime ?? existing.notifyTime;
    const endDate = input.endDate !== undefined ? input.endDate : existing.endDate;
    this.validateDateTimeInputs(startDate, notifyTime, endDate);

    const timezone = input.timezone?.trim() || existing.timezone;
    const recurrenceType: RecurrenceKind =
      input.recurrenceType ?? (existing.recurrenceType as RecurrenceKind);
    const recurrenceInterval = Math.max(
      1,
      input.recurrenceInterval ?? existing.recurrenceInterval,
    );
    const isActive = input.isActive ?? existing.isActive;

    const nextRunAt = isActive
      ? computeNextRunAt(
          {
            startDate,
            notifyTime,
            timezone,
            recurrenceType,
            recurrenceInterval,
            endDate,
          },
          new Date(),
          { inclusive: true },
        )
      : null;

    return this.prisma.scheduledEvent.update({
      where: { id },
      data: {
        message:
          input.message !== undefined ? input.message.trim() : existing.message,
        imgUrl:
          input.imgUrl !== undefined
            ? input.imgUrl?.trim() || null
            : existing.imgUrl,
        startDate,
        notifyTime,
        timezone,
        recurrenceType,
        recurrenceInterval,
        endDate: endDate || null,
        channels: input.channels ?? existing.channels,
        isActive: isActive && nextRunAt !== null,
        nextRunAt,
      },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.scheduledEvent.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Event ${id} not found`);
    }
    await this.prisma.scheduledEvent.delete({ where: { id } });
    return { deleted: true, id };
  }

  async listDeliveries(eventId: string) {
    const existing = await this.prisma.scheduledEvent.findUnique({
      where: { id: eventId },
    });
    if (!existing) {
      throw new NotFoundException(`Event ${eventId} not found`);
    }
    const deliveries = await this.prisma.eventDelivery.findMany({
      where: { eventId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { deliveries };
  }

  private validateDateTimeInputs(
    startDate: string,
    notifyTime: string,
    endDate?: string | null,
  ) {
    try {
      parseYmd(startDate);
      parseHm(notifyTime);
      if (endDate) {
        parseYmd(endDate);
      }
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Invalid date or time value',
      );
    }
  }
}
