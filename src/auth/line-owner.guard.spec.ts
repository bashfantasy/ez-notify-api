import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { LineOwnerGuard } from './line-owner.guard.js';

function createMockContext(authHeader?: string): {
  ctx: ExecutionContext;
  req: Record<string, any>;
} {
  const req: Record<string, any> = {
    headers: authHeader ? { authorization: authHeader } : {},
  };
  const ctx = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
  return { ctx, req };
}

describe('LineOwnerGuard', () => {
  const origChannel = process.env['LINE_LOGIN_CHANNEL_ID'];
  const origOwner = process.env['OWNER_LINE_USER_ID'];
  const origFetch = global.fetch;

  beforeEach(() => {
    process.env['LINE_LOGIN_CHANNEL_ID'] = '1657367397';
    process.env['OWNER_LINE_USER_ID'] = 'U_OWNER_123';
  });

  afterEach(() => {
    process.env['LINE_LOGIN_CHANNEL_ID'] = origChannel;
    process.env['OWNER_LINE_USER_ID'] = origOwner;
    global.fetch = origFetch;
  });

  it('allows @Public routes without token', async () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => key === 'isPublic'),
    } as unknown as Reflector;
    const guard = new LineOwnerGuard(reflector);
    const { ctx } = createMockContext();

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('rejects missing bearer token with 401', async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => false),
    } as unknown as Reflector;
    const guard = new LineOwnerGuard(reflector);
    const { ctx } = createMockContext();

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects non-owner LINE ID Token with 403 after access-token fallback', async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => false),
    } as unknown as Reflector;
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false }) // access token verify fails
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          sub: 'U_STRANGER_999',
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
      }) as unknown as typeof fetch;

    const guard = new LineOwnerGuard(reflector);
    const { ctx } = createMockContext('Bearer hdr.payload.sig');

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows configured owner with valid LINE ID Token via fallback', async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => false),
    } as unknown as Reflector;
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false }) // access token verify fails
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          sub: 'U_OWNER_123',
          name: 'Stanley',
          picture: 'https://example.com/pic.jpg',
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
      }) as unknown as typeof fetch;

    const guard = new LineOwnerGuard(reflector);
    const { ctx, req } = createMockContext('Bearer hdr.owner.sig');

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.owner).toEqual({
      userId: 'U_OWNER_123',
      name: 'Stanley',
      picture: 'https://example.com/pic.jpg',
    });
  });

  it('allows configured owner with 3-part JWT LINE Access Token', async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => false),
    } as unknown as Reflector;
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          client_id: '1657367397',
          expires_in: 43200,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          userId: 'U_OWNER_123',
          displayName: 'Stanley',
          pictureUrl: 'https://example.com/pic.jpg',
        }),
      }) as unknown as typeof fetch;

    const guard = new LineOwnerGuard(reflector);
    const { ctx, req } = createMockContext(
      'Bearer eyJhbGci.eyJjbGllbnRfaWQi.signature',
    );

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.owner).toEqual({
      userId: 'U_OWNER_123',
      name: 'Stanley',
      picture: 'https://example.com/pic.jpg',
    });
  });

  it('rejects LINE Access Token from a different channel with 401', async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => false),
    } as unknown as Reflector;
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          client_id: '9999999999',
          expires_in: 43200,
        }),
      })
      .mockResolvedValueOnce({ ok: false }) as unknown as typeof fetch;

    const guard = new LineOwnerGuard(reflector);
    const { ctx } = createMockContext('Bearer eyJ.foreign.sig');

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
