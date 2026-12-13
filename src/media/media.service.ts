import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SettingsService } from '../settings/settings.service.js';
import { SETTING_KEYS } from '../settings/settings.constants.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface ImgBbResponse {
  success?: boolean;
  data?: {
    url?: string;
    display_url?: string;
    delete_url?: string;
  };
}

interface ImageKitUploadResponse {
  url?: string;
  fileId?: string;
  thumbnailUrl?: string;
  message?: string;
}

@Injectable()
export class MediaService {
  constructor(private readonly settingsService: SettingsService) {}

  private validateFile(file: Express.Multer.File): void {
    if (!file) {
      throw new BadRequestException('Image file is required');
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        `Unsupported image type: ${file.mimetype}. Allowed: JPEG, PNG, WEBP, GIF`,
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Image exceeds maximum size of 5 MB');
    }
  }

  async upload(file: Express.Multer.File) {
    this.validateFile(file);
    const provider = (
      (await this.settingsService.getDecryptedValue(SETTING_KEYS.MEDIA_PROVIDER)) ??
      'imagekit'
    )
      .trim()
      .toLowerCase();

    if (provider === 'imgbb') {
      return this.uploadToImgBb(file);
    }
    return this.uploadToImageKit(file);
  }

  async uploadToImageKit(file: Express.Multer.File) {
    this.validateFile(file);

    const privateKey = await this.settingsService.getDecryptedValue(
      SETTING_KEYS.IMAGEKIT_PRIVATE_KEY,
    );
    if (!privateKey) {
      throw new ServiceUnavailableException(
        'ImageKit Private Key is not configured. Please set imagekit.private_key in Settings.',
      );
    }

    const rawFolder =
      (await this.settingsService.getDecryptedValue(SETTING_KEYS.IMAGEKIT_FOLDER)) ??
      '/ez-notify';
    const trimmedFolder = rawFolder.trim();
    const folder = trimmedFolder
      ? trimmedFolder.startsWith('/')
        ? trimmedFolder
        : `/${trimmedFolder}`
      : '/ez-notify';

    const ext = file.mimetype.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
    const safeFileName = (file.originalname || `upload.${ext}`)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^_+/, '') || `upload.${ext}`;

    const formData = new FormData();
    formData.append(
      'file',
      `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
    );
    formData.append('fileName', safeFileName);
    formData.append('folder', folder);
    formData.append('useUniqueFileName', 'true');

    const authHeader = `Basic ${Buffer.from(`${privateKey}:`).toString('base64')}`;

    let response: Response;
    try {
      response = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
        },
        body: formData,
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new ServiceUnavailableException('Failed to connect to ImageKit API');
    }

    if (!response.ok) {
      let detail = '';
      try {
        const errBody = (await response.json()) as ImageKitUploadResponse;
        if (errBody.message) {
          detail = `: ${errBody.message}`;
        }
      } catch {
        // Ignore non-JSON error bodies
      }
      throw new ServiceUnavailableException(
        `ImageKit upload failed with HTTP ${response.status}${detail}`,
      );
    }

    const payload = (await response.json()) as ImageKitUploadResponse;
    if (!payload.url) {
      throw new ServiceUnavailableException('ImageKit returned an invalid response');
    }

    return {
      url: payload.url,
      displayUrl: payload.url,
      deleteUrl: null,
      provider: 'imagekit' as const,
    };
  }

  async uploadToImgBb(file: Express.Multer.File) {
    this.validateFile(file);

    const apiKey = await this.settingsService.getDecryptedValue(
      SETTING_KEYS.IMGBB_API_KEY,
    );
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'ImgBB API key is not configured. Please set imgbb.api_key in Settings.',
      );
    }

    const formData = new FormData();
    formData.append('image', file.buffer.toString('base64'));
    if (file.originalname) {
      formData.append('name', file.originalname.replace(/\.[^.]+$/, ''));
    }

    let response: Response;
    try {
      response = await fetch(
        `https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          body: formData,
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch {
      throw new ServiceUnavailableException('Failed to connect to ImgBB API');
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `ImgBB upload failed with HTTP ${response.status}`,
      );
    }

    const payload = (await response.json()) as ImgBbResponse;
    if (!payload.success || !payload.data?.url) {
      throw new ServiceUnavailableException('ImgBB returned an invalid response');
    }

    return {
      url: payload.data.url,
      displayUrl: payload.data.display_url ?? payload.data.url,
      deleteUrl: payload.data.delete_url ?? null,
      provider: 'imgbb' as const,
    };
  }
}
