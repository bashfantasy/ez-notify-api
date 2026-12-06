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
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

interface ImgBbResponse {
  success?: boolean;
  data?: {
    url?: string;
    display_url?: string;
    delete_url?: string;
  };
}

@Injectable()
export class MediaService {
  constructor(private readonly settingsService: SettingsService) {}

  async uploadToImgBb(file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Image file is required');
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        `Unsupported image type: ${file.mimetype}. Allowed: JPEG, PNG, WEBP, GIF`,
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Image exceeds maximum size of 2 MB');
    }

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
    };
  }
}
