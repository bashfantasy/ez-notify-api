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

interface LineIdVerifyResponse {
  sub?: string;
  name?: string;
  picture?: string;
  exp?: number;
}

interface LineAccessVerifyResponse {
  client_id?: string;
  expires_in?: number;
}

interface LineProfileResponse {
  userId?: string;
  displayName?: string;
  pictureUrl?: string;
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
      throw new UnauthorizedException('Missing LINE Bearer Token');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('Empty LINE Bearer Token');
    }

    const ownerUserId = process.env['OWNER_LINE_USER_ID']?.trim();
    const channelId = process.env['LINE_LOGIN_CHANNEL_ID']?.trim();
    if (!ownerUserId || !channelId) {
      throw new UnauthorizedException(
        'LINE_LOGIN_CHANNEL_ID or OWNER_LINE_USER_ID is not configured',
      );
    }

    const verified = await this.verifyToken(token, channelId);
    if (verified.userId !== ownerUserId) {
      throw new ForbiddenException('Access restricted to the configured owner');
    }

    req.owner = verified;
    return true;
  }

  private async verifyToken(
    token: string,
    channelId: string,
  ): Promise<VerifiedLineOwner> {
    const now = Date.now();
    const cached = this.cache.get(token);
    if (cached && cached.expiresAtMs > now) {
      return cached.owner;
    }

    const isJwt = token.split('.').length === 3;
    const result = isJwt
      ? await this.verifyIdToken(token, channelId, now)
      : await this.verifyAccessToken(token, channelId, now);

    if (result.expiresAtMs > now) {
      this.cache.set(token, result);
    }

    return result.owner;
  }

  private async verifyIdToken(
    idToken: string,
    channelId: string,
    now: number,
  ): Promise<CachedVerification> {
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

    const data = (await response.json()) as LineIdVerifyResponse;
    if (!data.sub) {
      throw new UnauthorizedException('LINE ID Token missing subject');
    }

    const expMs = data.exp ? data.exp * 1000 : now + 5 * 60 * 1000;
    return {
      owner: {
        userId: data.sub,
        name: data.name,
        picture: data.picture,
      },
      expiresAtMs: Math.min(expMs, now + 5 * 60 * 1000),
    };
  }

  private async verifyAccessToken(
    accessToken: string,
    channelId: string,
    now: number,
  ): Promise<CachedVerification> {
    let verifyResp: Response;
    try {
      verifyResp = await fetch(
        `https://api.line.me/oauth2/v2.1/verify?access_token=${encodeURIComponent(accessToken)}`,
        {
          method: 'GET',
          signal: AbortSignal.timeout(8000),
        },
      );
    } catch {
      throw new UnauthorizedException('Unable to reach LINE verification API');
    }

    if (!verifyResp.ok) {
      throw new UnauthorizedException('Invalid or expired LINE Access Token');
    }

    const verifyData = (await verifyResp.json()) as LineAccessVerifyResponse;
    if (
      String(verifyData.client_id ?? '') !== channelId ||
      typeof verifyData.expires_in !== 'number' ||
      verifyData.expires_in <= 0
    ) {
      throw new UnauthorizedException(
        'LINE Access Token channel mismatch or expired',
      );
    }

    let profileResp: Response;
    try {
      profileResp = await fetch('https://api.line.me/v2/profile', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new UnauthorizedException('Unable to reach LINE profile API');
    }

    if (!profileResp.ok) {
      throw new UnauthorizedException('Failed to fetch LINE user profile');
    }

    const profile = (await profileResp.json()) as LineProfileResponse;
    if (!profile.userId) {
      throw new UnauthorizedException('LINE profile missing userId');
    }

    const ttlMs = Math.min(verifyData.expires_in * 1000, 5 * 60 * 1000);
    return {
      owner: {
        userId: profile.userId,
        name: profile.displayName,
        picture: profile.pictureUrl,
      },
      expiresAtMs: now + ttlMs,
    };
  }
}
