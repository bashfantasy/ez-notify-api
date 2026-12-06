import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isIP } from 'node:net';
import { SettingsService } from '../settings/settings.service.js';
import { SETTING_KEYS } from '../settings/settings.constants.js';

interface LinkPreviewApiResponse {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.svc.cluster.local')
  ) {
    return true;
  }

  const normalized = lower.replace(/^\[|\]$/g, '');
  const ipVersion = isIP(normalized);
  if (ipVersion === 4) {
    const octets = normalized.split('.').map((n) => Number.parseInt(n, 10));
    const [a, b] = octets;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  } else if (ipVersion === 6) {
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80')
    ) {
      return true;
    }
  }

  return false;
}

@Injectable()
export class LinkPreviewService {
  constructor(private readonly settingsService: SettingsService) {}

  validateTargetUrl(rawUrl: string): URL {
    let target: URL;
    try {
      target = new URL(rawUrl.trim());
    } catch {
      throw new BadRequestException('Invalid URL format');
    }

    if (
      !['http:', 'https:'].includes(target.protocol) ||
      target.username ||
      target.password
    ) {
      throw new BadRequestException(
        'Only public http/https URLs without embedded credentials are allowed',
      );
    }

    if (isBlockedHostname(target.hostname)) {
      throw new BadRequestException(
        'Loopback, local, and private network URLs are not allowed',
      );
    }

    return target;
  }

  async fetchPreview(rawUrl: string) {
    const target = this.validateTargetUrl(rawUrl);

    const apiKey = await this.settingsService.getDecryptedValue(
      SETTING_KEYS.LINK_PREVIEW_API_KEY,
    );
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'LinkPreview API key is not configured. Please set link_preview.api_key in Settings.',
      );
    }

    let response: Response;
    try {
      response = await fetch('https://api.linkpreview.net/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Linkpreview-Api-Key': apiKey,
        },
        body: JSON.stringify({ q: target.href }),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Failed to reach LinkPreview service',
      );
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `LinkPreview upstream returned HTTP ${response.status}`,
      );
    }

    const data = (await response.json()) as LinkPreviewApiResponse;
    return {
      title: data.title || target.href,
      description: data.description || '',
      image: data.image || '',
      url: data.url || target.href,
    };
  }
}
