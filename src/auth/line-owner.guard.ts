import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_INTERNAL_KEY, IS_PUBLIC_KEY } from './public.decorator.js';

export interface VerifiedLineOwner {
  userId: string;
  name?: string;
  picture?: string;
}

interface CachedVerification {
  owner: VerifiedLineOwner;
  expiresAtMs: number;
}

interface LineVerifyResponse {
  sub?: string;
  name?: string;
  picture?: string;
  exp?: number;
}

@Injectable()
export class LineOwnerGuard implements CanActivate {
  private readonly cache = new Map<string, CachedVerification>();

  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const isInternal = this.reflector.getAllAndOverride<boolean>(
      IS_INTERNAL_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isInternal) {
      return true;
    }

    const req = context.switchToHttp().getRequest<
      Request & { owner?: VerifiedLineOwner }
    >();
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing LINE Bearer ID Token');
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      throw new UnauthorizedException('Empty LINE Bearer ID Token');
    }

    const ownerUserId = process.env['OWNER_LINE_USER_ID']?.trim();
    const channelId = process.env['LINE_LOGIN_CHANNEL_ID']?.trim();
    if (!ownerUserId || !channelId) {
      throw new UnauthorizedException(
        'LINE_LOGIN_CHANNEL_ID or OWNER_LINE_USER_ID is not configured',
      );
    }

    const verified = await this.verifyIdToken(idToken, channelId);
    if (verified.userId !== ownerUserId) {
      throw new ForbiddenException('Access restricted to the configured owner');
    }

    req.owner = verified;
    return true;
  }

  private async verifyIdToken(
    idToken: string,
    channelId: string,
  ): Promise<VerifiedLineOwner> {
    const now = Date.now();
    const cached = this.cache.get(idToken);
    if (cached && cached.expiresAtMs > now) {
      return cached.owner;
    }

    const body = new URLSearchParams({
      id_token: idToken,
      client_id: channelId,
    });

    let response: Response;
    try {
      response = await fetch('https://api.line.me/oauth2/v2.1/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new UnauthorizedException('Unable to reach LINE verification API');
    }

    if (!response.ok) {
      throw new UnauthorizedException('Invalid or expired LINE ID Token');
    }

    const data = (await response.json()) as LineVerifyResponse;
    if (!data.sub) {
      throw new UnauthorizedException('LINE ID Token missing subject');
    }

    const owner: VerifiedLineOwner = {
      userId: data.sub,
      name: data.name,
      picture: data.picture,
    };

    const expMs = data.exp ? data.exp * 1000 : now + 5 * 60 * 1000;
    const ttlMs = Math.min(expMs, now + 5 * 60 * 1000);
    if (ttlMs > now) {
      this.cache.set(idToken, { owner, expiresAtMs: ttlMs });
    }

    return owner;
  }
}
