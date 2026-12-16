import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';

/** Error code the admin panel gets when Cloudinary isn't configured. */
export const UPLOADS_DISABLED = 'UPLOADS_DISABLED';

const CLOUDINARY_KEYS = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
] as const;

/** Pictures for cards, categories and specialists; GIFs and short videos for exercises. */
export const ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'video/mp4',
  'video/webm',
];

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export interface UploadedMedia {
  url: string;
  mediaType: 'IMAGE' | 'GIF' | 'VIDEO';
}

export interface UploadFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

type Uploader = (file: UploadFile) => Promise<UploadApiResponse>;

/**
 * Uploads media to Cloudinary for the admin panel. The keys are optional, like
 * the AI keys: without them the server starts, status() says uploads are off,
 * and upload() answers 503 with code UPLOADS_DISABLED. The panel then asks for
 * a picture link instead.
 */
@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  private configured = false;

  constructor(
    private readonly config: ConfigService,
    private readonly uploader?: Uploader,
  ) {}

  status() {
    return { enabled: this.missingKeys().length === 0 };
  }

  async upload(file: UploadFile | undefined): Promise<UploadedMedia> {
    const missing = this.missingKeys();
    if (missing.length > 0) {
      throw new ServiceUnavailableException({
        statusCode: 503,
        code: UPLOADS_DISABLED,
        message: `Uploads are not available: ${missing.join(', ')} not set on the server. Paste a link instead.`,
      });
    }
    if (!file) {
      throw new BadRequestException('Attach a file in the "file" field');
    }
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(
        `File type ${file.mimetype} is not allowed`,
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('File is larger than 20 MB');
    }

    const result = await (this.uploader ?? this.cloudinaryUpload)(file);
    return { url: result.secure_url, mediaType: mediaTypeOf(file.mimetype) };
  }

  /** Logged once at startup so a missing key is easy to spot. */
  warnIfDisabled() {
    const missing = this.missingKeys();
    if (missing.length > 0) {
      this.logger.warn(
        `${missing.join(', ')} not set: admin uploads will answer 503 and the panel will ask for links.`,
      );
    }
  }

  private missingKeys(): string[] {
    return CLOUDINARY_KEYS.filter(
      (key) => !this.config.get<string>(key)?.trim(),
    );
  }

  private readonly cloudinaryUpload: Uploader = (file) => {
    if (!this.configured) {
      cloudinary.config({
        cloud_name: this.config.get<string>('CLOUDINARY_CLOUD_NAME'),
        api_key: this.config.get<string>('CLOUDINARY_API_KEY'),
        api_secret: this.config.get<string>('CLOUDINARY_API_SECRET'),
        secure: true,
      });
      this.configured = true;
    }
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'sayra', resource_type: 'auto' },
        (error, result) => {
          if (error || !result) {
            reject(
              new Error(error?.message ?? 'Cloudinary returned no result'),
            );
            return;
          }
          resolve(result);
        },
      );
      stream.end(file.buffer);
    });
  };
}

export function mediaTypeOf(mimetype: string): UploadedMedia['mediaType'] {
  if (mimetype === 'image/gif') {
    return 'GIF';
  }
  return mimetype.startsWith('video/') ? 'VIDEO' : 'IMAGE';
}
