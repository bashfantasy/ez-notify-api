import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { LinkPreviewService } from './link-preview.service.js';
import type { SettingsService } from '../settings/settings.service.js';

describe('LinkPreviewService', () => {
  it('blocks loopback, private IPs, and non-http schemes with 400', async () => {
    const settingsService = {
      getDecryptedValue: vi.fn().mockResolvedValue('lp-key'),
    } as unknown as SettingsService;
    const svc = new LinkPreviewService(settingsService);

    await expect(
      svc.fetchPreview('http://127.0.0.1:3000/secret'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.fetchPreview('http://10.43.130.238:5432'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.fetchPreview('http://n8n.n8n.svc.cluster.local:5678'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.fetchPreview('javascript:alert(1)'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws 503 when LinkPreview key is missing', async () => {
    const settingsService = {
      getDecryptedValue: vi.fn().mockResolvedValue(null),
    } as unknown as SettingsService;
    const svc = new LinkPreviewService(settingsService);

    await expect(
      svc.fetchPreview('https://example.com'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('returns preview metadata for valid public URLs', async () => {
    const origFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        title: 'Example Domain',
        description: 'Example description',
        image: 'https://example.com/og.png',
        url: 'https://example.com/',
      }),
    }) as unknown as typeof fetch;

    try {
      const settingsService = {
        getDecryptedValue: vi.fn().mockResolvedValue('lp-key'),
      } as unknown as SettingsService;
      const svc = new LinkPreviewService(settingsService);

      const res = await svc.fetchPreview('https://example.com');
      expect(res.title).toBe('Example Domain');
      expect(res.image).toBe('https://example.com/og.png');
    } finally {
      global.fetch = origFetch;
    }
  });
});
