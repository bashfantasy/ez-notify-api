import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { MediaService } from './media.service.js';
import type { SettingsService } from '../settings/settings.service.js';

describe('MediaService', () => {
  const sampleFile = {
    mimetype: 'image/png',
    size: 1024,
    originalname: 'card.png',
    buffer: Buffer.from('fake-png-bytes'),
  } as Express.Multer.File;

  it('throws 503 when ImgBB API key is not configured', async () => {
    const settingsService = {
      getDecryptedValue: vi.fn().mockResolvedValue(null),
    } as unknown as SettingsService;
    const svc = new MediaService(settingsService);

    await expect(svc.uploadToImgBb(sampleFile)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('rejects non-image MIME types with 400', async () => {
    const settingsService = {
      getDecryptedValue: vi.fn().mockResolvedValue('key-123'),
    } as unknown as SettingsService;
    const svc = new MediaService(settingsService);

    await expect(
      svc.uploadToImgBb({ ...sampleFile, mimetype: 'application/pdf' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('uploads valid image to ImgBB and returns hosted URL', async () => {
    const origFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          url: 'https://i.ibb.co/abc/card.png',
          display_url: 'https://i.ibb.co/abc/card.png',
        },
      }),
    }) as unknown as typeof fetch;

    try {
      const settingsService = {
        getDecryptedValue: vi.fn().mockResolvedValue('key-123'),
      } as unknown as SettingsService;
      const svc = new MediaService(settingsService);

      const res = await svc.uploadToImgBb(sampleFile);
      expect(res.url).toBe('https://i.ibb.co/abc/card.png');
    } finally {
      global.fetch = origFetch;
    }
  });

  it('uploads valid image to ImageKit using Basic auth when provider is imagekit', async () => {
    const origFetch = global.fetch;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        fileId: 'file_123',
        url: 'https://ik.imagekit.io/demo/ez-notify/card_abc.png',
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    try {
      const settingsService = {
        getDecryptedValue: vi.fn(async (key: string) => {
          if (key === 'media.provider') return 'imagekit';
          if (key === 'imagekit.private_key') return 'private_test_key';
          if (key === 'imagekit.folder') return '/ez-notify';
          return null;
        }),
      } as unknown as SettingsService;
      const svc = new MediaService(settingsService);

      const res = await svc.upload(sampleFile);
      expect(res.url).toBe('https://ik.imagekit.io/demo/ez-notify/card_abc.png');
      expect(res.provider).toBe('imagekit');
      expect(fetchMock).toHaveBeenCalledWith(
        'https://upload.imagekit.io/api/v1/files/upload',
        expect.objectContaining({
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from('private_test_key:').toString('base64')}`,
          },
        }),
      );
    } finally {
      global.fetch = origFetch;
    }
  });

  it('throws 503 when ImageKit private key is missing', async () => {
    const settingsService = {
      getDecryptedValue: vi.fn(async (key: string) =>
        key === 'media.provider' ? 'imagekit' : null,
      ),
    } as unknown as SettingsService;
    const svc = new MediaService(settingsService);

    await expect(svc.upload(sampleFile)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
