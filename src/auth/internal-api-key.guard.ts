import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { SettingsService } from '../settings/settings.service.js';
import { SETTING_KEYS } from '../settings/settings.constants.js';

@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private readonly settingsService: SettingsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const provided = req.headers['x-internal-api-key'];
    const providedStr = Array.isArray(provided) ? provided[0] : provided;

    if (!providedStr || !providedStr.trim()) {
      throw new UnauthorizedException('Missing X-Internal-Api-Key header');
    }

    const expected = await this.settingsService.getDecryptedValue(
      SETTING_KEYS.N8N_INTERNAL_API_KEY,
    );
    if (!expected) {
      throw new UnauthorizedException('Internal API key is not configured');
    }

    const bufA = Buffer.from(providedStr.trim(), 'utf8');
    const bufB = Buffer.from(expected.trim(), 'utf8');
    if (bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) {
      throw new UnauthorizedException('Invalid X-Internal-Api-Key');
    }

    return true;
  }
}
