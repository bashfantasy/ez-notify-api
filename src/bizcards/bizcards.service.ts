import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface UpdateBizcardInput {
  imgUrl?: string;
  headStr?: string;
  bodyStr?: string;
  headColor?: string;
  bodyColor?: string;
}

export interface UpdateBizcardButtonInput {
  label?: string;
  value?: string;
  behavior?: 'url' | 'phone' | 'clipboard' | 'hide';
  color?: string;
}

export interface ImportBizcardPayload {
  targetCardId?: string;
  mode?: 'create' | 'overwrite' | 'legacy';
  encodedDat?: string;
  slug?: string;
  name?: string;
  imgUrl?: string;
  headStr?: string;
  bodyStr?: string;
  headColor?: string;
  bodyColor?: string;
  btns?: Array<{
    slug?: string;
    name?: string;
    label?: string;
    value?: string;
    behavior?: string;
    color?: string;
  }>;
  buttons?: Array<{
    slug?: string;
    name?: string;
    label?: string;
    value?: string;
    behavior?: string;
    color?: string;
  }>;
}

const MAX_BIZCARDS = 12;

const DEFAULT_CARDS = [
  { slug: 'card1', sortOrder: 1, headStr: '我的電子名片 1' },
  { slug: 'card2', sortOrder: 2, headStr: '我的電子名片 2' },
  { slug: 'card3', sortOrder: 3, headStr: '我的電子名片 3' },
];

const DEFAULT_BUTTONS = [
  { slug: 'btn1', sortOrder: 1, label: '官方網站', value: 'https://lifeops.cc', behavior: 'url', color: '#00B900' },
  { slug: 'btn2', sortOrder: 2, label: '聯絡電話', value: '0900000000', behavior: 'hide', color: '#1976D2' },
  { slug: 'btn3', sortOrder: 3, label: '複製資訊', value: 'LINE ID', behavior: 'hide', color: '#26A69A' },
  { slug: 'btn4', sortOrder: 4, label: '更多連結', value: '', behavior: 'hide', color: '#9C27B0' },
];

@Injectable()
export class BizcardsService implements OnModuleInit {
  private readonly logger = new Logger(BizcardsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureDefaultCards();
    } catch (err) {
      this.logger.warn(
        `Skipping default bizcard seed on boot: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async ensureDefaultCards(): Promise<void> {
    const count = await this.prisma.bizcard.count();
    if (count > 0) return;

    for (const tpl of DEFAULT_CARDS) {
      await this.prisma.bizcard.create({
        data: {
          slug: tpl.slug,
          sortOrder: tpl.sortOrder,
          imgUrl: '',
          headStr: tpl.headStr,
          bodyStr: '請編輯您的名片簡介內容',
          headColor: '#111111',
          bodyColor: '#555555',
          buttons: {
            create: DEFAULT_BUTTONS.map((b) => ({ ...b })),
          },
        },
      });
    }
  }

  async list() {
    await this.ensureDefaultCards();
    const cards = await this.prisma.bizcard.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        buttons: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    return { bizcards: cards };
  }

  async createCard(headStr?: string) {
    const existing = await this.prisma.bizcard.findMany({
      orderBy: { sortOrder: 'asc' },
      select: { slug: true, sortOrder: true },
    });

    if (existing.length >= MAX_BIZCARDS) {
      throw new BadRequestException(
        `最多只能建立 ${MAX_BIZCARDS} 張電子名片（LINE Flex Carousel 上限）`,
      );
    }

    const usedSlugs = new Set(existing.map((c) => c.slug));
    let nextNum = existing.length + 1;
    while (usedSlugs.has(`card${nextNum}`)) {
      nextNum++;
    }
    const slug = `card${nextNum}`;
    const maxOrder = existing.reduce((m, c) => Math.max(m, c.sortOrder), 0);

    const created = await this.prisma.bizcard.create({
      data: {
        slug,
        sortOrder: maxOrder + 1,
        imgUrl: '',
        headStr: headStr?.trim() || `我的電子名片 ${nextNum}`,
        bodyStr: '請編輯您的名片簡介內容',
        headColor: '#111111',
        bodyColor: '#555555',
        buttons: {
          create: DEFAULT_BUTTONS.map((b) => ({ ...b })),
        },
      },
      include: {
        buttons: { orderBy: { sortOrder: 'asc' } },
      },
    });

    const listResult = await this.list();
    return { ...listResult, created };
  }

  async deleteCard(id: string) {
    const count = await this.prisma.bizcard.count();
    if (count <= 1) {
      throw new BadRequestException('至少需保留 1 張電子名片');
    }
    const existing = await this.prisma.bizcard.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Bizcard ${id} not found`);
    }
    await this.prisma.bizcard.delete({ where: { id } });
    return this.list();
  }

  async updateCard(id: string, input: UpdateBizcardInput) {
    const existing = await this.prisma.bizcard.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Bizcard ${id} not found`);
    }

    await this.prisma.bizcard.update({
      where: { id },
      data: {
        imgUrl: input.imgUrl !== undefined ? input.imgUrl.trim() : existing.imgUrl,
        headStr: input.headStr !== undefined ? input.headStr : existing.headStr,
        bodyStr: input.bodyStr !== undefined ? input.bodyStr : existing.bodyStr,
        headColor: input.headColor ?? existing.headColor,
        bodyColor: input.bodyColor ?? existing.bodyColor,
      },
    });

    return this.list();
  }

  async updateButton(
    bizcardId: string,
    buttonId: string,
    input: UpdateBizcardButtonInput,
  ) {
    const existing = await this.prisma.bizcardButton.findFirst({
      where: { id: buttonId, bizcardId },
    });
    if (!existing) {
      throw new NotFoundException(
        `Button ${buttonId} on bizcard ${bizcardId} not found`,
      );
    }

    await this.prisma.bizcardButton.update({
      where: { id: buttonId },
      data: {
        label: input.label !== undefined ? input.label : existing.label,
        value: input.value !== undefined ? input.value : existing.value,
        behavior: input.behavior ?? existing.behavior,
        color: input.color ?? existing.color,
      },
    });

    return this.list();
  }

  async resetCard(id: string) {
    const existing = await this.prisma.bizcard.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Bizcard ${id} not found`);
    }

    await this.prisma.bizcard.update({
      where: { id },
      data: {
        imgUrl: '',
        headStr: `我的電子名片 (${existing.slug})`,
        bodyStr: '請編輯您的名片簡介內容',
        headColor: '#111111',
        bodyColor: '#555555',
      },
    });

    return this.list();
  }

  async importCard(raw: ImportBizcardPayload) {
    const targetCardId =
      typeof raw.targetCardId === 'string' && raw.targetCardId.trim()
        ? raw.targetCardId.trim()
        : undefined;
    const mode = raw.mode;
    let payload: ImportBizcardPayload;

    if (typeof raw.encodedDat === 'string' && raw.encodedDat.trim()) {
      try {
        const decoded = decodeURI(
          Buffer.from(raw.encodedDat.trim(), 'base64').toString('utf8'),
        );
        payload = JSON.parse(decoded) as ImportBizcardPayload;
      } catch {
        throw new BadRequestException('Invalid legacy .dat base64 payload');
      }
    } else {
      payload = raw;
    }

    let card: { id: string; slug: string };

    if (targetCardId) {
      const existing = await this.prisma.bizcard.findUnique({
        where: { id: targetCardId },
      });
      if (!existing) {
        throw new NotFoundException(`Bizcard ${targetCardId} not found`);
      }
      card = await this.prisma.bizcard.update({
        where: { id: existing.id },
        data: {
          imgUrl:
            payload.imgUrl !== undefined ? payload.imgUrl.trim() : existing.imgUrl,
          headStr: payload.headStr ?? existing.headStr,
          bodyStr: payload.bodyStr ?? existing.bodyStr,
          headColor: payload.headColor ?? existing.headColor,
          bodyColor: payload.bodyColor ?? existing.bodyColor,
        },
      });
    } else if (mode === 'create') {
      const existingList = await this.prisma.bizcard.findMany({
        orderBy: { sortOrder: 'asc' },
        select: { slug: true, sortOrder: true },
      });
      if (existingList.length >= MAX_BIZCARDS) {
        throw new BadRequestException(
          `最多只能建立 ${MAX_BIZCARDS} 張電子名片（LINE Flex Carousel 上限）`,
        );
      }
      const usedSlugs = new Set(existingList.map((c) => c.slug));
      let nextNum = existingList.length + 1;
      while (usedSlugs.has(`card${nextNum}`)) {
        nextNum++;
      }
      const nextSlug = `card${nextNum}`;
      const maxOrder = existingList.reduce((m, c) => Math.max(m, c.sortOrder), 0);

      card = await this.prisma.bizcard.create({
        data: {
          slug: nextSlug,
          sortOrder: maxOrder + 1,
          imgUrl: payload.imgUrl?.trim() ?? '',
          headStr: payload.headStr?.trim() || `我的電子名片 ${nextNum}`,
          bodyStr: payload.bodyStr ?? '',
          headColor: payload.headColor ?? '#111111',
          bodyColor: payload.bodyColor ?? '#555555',
        },
      });
    } else {
      const slug = (payload.slug || payload.name || 'card1').trim();
      if (!slug) {
        throw new BadRequestException('Bizcard slug/name is required');
      }

      const existing = await this.prisma.bizcard.findUnique({ where: { slug } });
      if (existing) {
        card = await this.prisma.bizcard.update({
          where: { id: existing.id },
          data: {
            imgUrl:
              payload.imgUrl !== undefined ? payload.imgUrl.trim() : existing.imgUrl,
            headStr: payload.headStr ?? existing.headStr,
            bodyStr: payload.bodyStr ?? existing.bodyStr,
            headColor: payload.headColor ?? existing.headColor,
            bodyColor: payload.bodyColor ?? existing.bodyColor,
          },
        });
      } else {
        const existingList = await this.prisma.bizcard.findMany({
          orderBy: { sortOrder: 'asc' },
          select: { sortOrder: true },
        });
        if (existingList.length >= MAX_BIZCARDS) {
          throw new BadRequestException(
            `最多只能建立 ${MAX_BIZCARDS} 張電子名片（LINE Flex Carousel 上限）`,
          );
        }
        const maxOrder = existingList.reduce((m, c) => Math.max(m, c.sortOrder), 0);
        card = await this.prisma.bizcard.create({
          data: {
            slug,
            sortOrder: maxOrder + 1,
            imgUrl: payload.imgUrl?.trim() ?? '',
            headStr: payload.headStr ?? slug,
            bodyStr: payload.bodyStr ?? '',
            headColor: payload.headColor ?? '#111111',
            bodyColor: payload.bodyColor ?? '#555555',
          },
        });
      }
    }

    const incomingButtons = payload.buttons ?? payload.btns ?? [];
    const normalizedButtons = DEFAULT_BUTTONS.map((def, idx) => {
      const btn = incomingButtons[idx];
      if (!btn) {
        return {
          slug: def.slug,
          sortOrder: idx + 1,
          label: def.label,
          value: def.value,
          behavior: 'hide',
          color: def.color,
        };
      }
      const btnSlug = (btn.slug || btn.name || def.slug).trim() || def.slug;
      const behavior = ['url', 'phone', 'clipboard', 'hide'].includes(
        btn.behavior ?? '',
      )
        ? (btn.behavior as string)
        : 'hide';
      return {
        slug: btnSlug,
        sortOrder: idx + 1,
        label: btn.label ?? '',
        value: btn.value ?? '',
        behavior,
        color: btn.color ?? def.color,
      };
    });

    for (const btn of normalizedButtons) {
      await this.prisma.bizcardButton.upsert({
        where: {
          bizcardId_slug: {
            bizcardId: card.id,
            slug: btn.slug,
          },
        },
        create: {
          bizcardId: card.id,
          slug: btn.slug,
          sortOrder: btn.sortOrder,
          label: btn.label,
          value: btn.value,
          behavior: btn.behavior,
          color: btn.color,
        },
        update: {
          sortOrder: btn.sortOrder,
          label: btn.label,
          value: btn.value,
          behavior: btn.behavior,
          color: btn.color,
        },
      });
    }

    const listResult = await this.list();
    const importedCard =
      listResult.bizcards.find((c) => c.id === card.id) ?? null;
    return { ...listResult, importedCard };
  }
}
