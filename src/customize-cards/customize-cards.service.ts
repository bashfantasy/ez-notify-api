import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { SETTING_KEYS } from '../settings/settings.constants.js';

interface BizcardLikeButton {
  label?: string;
  value?: string;
  behavior?: string;
  color?: string;
}

interface BizcardLikePayload {
  slug?: string;
  name?: string;
  imgUrl?: string;
  headStr?: string;
  bodyStr?: string;
  headColor?: string;
  bodyColor?: string;
  buttons?: BizcardLikeButton[];
  btns?: BizcardLikeButton[];
}

function assertFlexJsonObject(
  value: unknown,
): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('flexJson must be a valid JSON object');
  }
}

function isBizcardPayload(payload: Record<string, unknown>): boolean {
  if (payload['flexJson'] || payload['cardJson']) {
    return false;
  }
  if (payload['type'] === 'bubble' || payload['type'] === 'carousel') {
    return false;
  }
  return (
    typeof payload['headStr'] === 'string' ||
    typeof payload['bodyStr'] === 'string' ||
    Array.isArray(payload['buttons']) ||
    Array.isArray(payload['btns'])
  );
}

function convertBizcardToFlexBubble(
  card: BizcardLikePayload,
  clipboardBaseUrl: string,
): Record<string, unknown> {
  const cleanBase = clipboardBaseUrl.replace(/\/+$/, '');
  const rawButtons = Array.isArray(card.buttons)
    ? card.buttons
    : Array.isArray(card.btns)
      ? card.btns
      : [];

  const enabledButtons = rawButtons.filter((b) => b && b.behavior !== 'hide');
  const btnContents = enabledButtons.map((btn) => {
    const rawValue = typeof btn.value === 'string' ? btn.value : '';
    let uri = rawValue;
    if (btn.behavior === 'phone') {
      uri = `tel:${rawValue}`;
    } else if (btn.behavior === 'clipboard') {
      const code = Buffer.from(encodeURI(rawValue), 'utf8').toString('base64');
      uri = `${cleanBase}/clipboard.html?code=${encodeURIComponent(code)}`;
    }
    return {
      type: 'button',
      style: 'primary',
      margin: 'md',
      height: 'sm',
      color: btn.color || '#00B900',
      action: {
        type: 'uri',
        label: btn.label || '連結',
        uri: uri || 'https://lifeops.cc',
      },
    };
  });

  const bodyText = typeof card.bodyStr === 'string' && card.bodyStr ? card.bodyStr : ' ';
  const bodyLines = bodyText.split('\n').map((line) => ({
    type: 'box',
    layout: 'baseline',
    contents: [
      {
        type: 'text',
        text: line.trim() === '' ? ' ' : line,
        size: 'xs',
        wrap: true,
        margin: 'xs',
        flex: 0,
        color: card.bodyColor || '#444444',
      },
    ],
  }));

  const bubble: Record<string, unknown> = {
    type: 'bubble',
    size: 'giga',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'md',
      contents: [
        {
          type: 'text',
          text: card.headStr || '電子名片',
          size: 'xl',
          wrap: true,
          weight: 'bold',
          align: 'center',
          color: card.headColor || '#111111',
        },
        {
          type: 'box',
          layout: 'vertical',
          spacing: 'xs',
          contents: bodyLines,
        },
      ],
    },
  };

  if (typeof card.imgUrl === 'string' && /^https?:\/\//i.test(card.imgUrl.trim())) {
    bubble['hero'] = {
      type: 'image',
      url: card.imgUrl.trim(),
      size: 'full',
      aspectRatio: '20:13',
      aspectMode: 'cover',
    };
  }

  if (btnContents.length > 0) {
    bubble['footer'] = {
      type: 'box',
      layout: 'vertical',
      contents: btnContents,
    };
  }

  return bubble;
}

@Injectable()
export class CustomizeCardsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly settingsService?: SettingsService,
  ) {}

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
    const fallbackName =
      typeof raw['fallbackName'] === 'string' ? raw['fallbackName'].trim() : '';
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
    } else if (typeof raw['encodedDat'] === 'string') {
      try {
        const decoded = decodeURI(
          Buffer.from(raw['encodedDat'].trim(), 'base64').toString('utf8'),
        );
        payload = JSON.parse(decoded) as Record<string, unknown>;
      } catch {
        throw new BadRequestException('Invalid legacy .dat base64 payload');
      }
    }

    // Auto-convert exported Bizcard JSON / legacy .dat into LINE Flex Bubble JSON
    if (isBizcardPayload(payload)) {
      const biz = payload as unknown as BizcardLikePayload;
      const clipboardBaseUrl =
        (await this.settingsService?.getDecryptedValue(
          SETTING_KEYS.APP_CLIPBOARD_BASE_URL,
        )) || 'https://ez-notify.netlify.app';
      const bubble = convertBizcardToFlexBubble(biz, clipboardBaseUrl);
      const bizName =
        (typeof biz.headStr === 'string' && biz.headStr.trim()) ||
        fallbackName ||
        (typeof biz.slug === 'string' && biz.slug.trim()) ||
        (typeof biz.name === 'string' && biz.name.trim()) ||
        '電子名片匯入';
      return this.create(bizName, bubble);
    }

    // Auto-accept raw LINE Flex bubble/carousel JSON (e.g. from LINE Flex Simulator)
    if (payload['type'] === 'bubble' || payload['type'] === 'carousel') {
      const cleanFlex = { ...payload };
      delete cleanFlex['fallbackName'];
      const name = fallbackName || '匯入 Flex 卡片';
      return this.create(name, cleanFlex);
    }

    const rawName = payload['name'] ?? payload['cardName'];
    const name =
      (typeof rawName === 'string' ? rawName.trim() : '') || fallbackName;
    const flexJson = payload['flexJson'] ?? payload['cardJson'];
    if (!name) {
      throw new BadRequestException('Imported card is missing name/cardName');
    }
    assertFlexJsonObject(flexJson);

    return this.create(name, flexJson);
  }
}
