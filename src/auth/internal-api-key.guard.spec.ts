import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { InternalApiKeyGuard } from './internal-api-key.guard.js';
import type { SettingsService } from '../settings/settings.service.js';

function mockCtx(key?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        headers: key ? { 'x-internal-api-key': key } : {},
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('InternalApiKeyGuard', () => {
  it('rejects missing or invalid X-Internal-Api-Key with 401', async () => {
    const settingsService = {
      getDecryptedValue: vi.fn().mockResolvedValue('secret-internal-key'),
    } as unknown as SettingsService;
    const guard = new InternalApiKeyGuard(settingsService);

    await expect(guard.canActivate(mockCtx())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(
      guard.canActivate(mockCtx('wrong-key')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('allows matching X-Internal-Api-Key', async () => {
    const settingsService = {
      getDecryptedValue: vi.fn().mockResolvedValue('secret-internal-key'),
    } as unknown as SettingsService;
    const guard = new InternalApiKeyGuard(settingsService);

    await expect(
      guard.canActivate(mockCtx('secret-internal-key')),
    ).resolves.toBe(true);
  });
});
