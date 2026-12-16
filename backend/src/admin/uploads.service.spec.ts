import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  UPLOADS_DISABLED,
  UploadsService,
  mediaTypeOf,
} from './uploads.service';

const KEYS = {
  CLOUDINARY_CLOUD_NAME: 'demo',
  CLOUDINARY_API_KEY: 'key',
  CLOUDINARY_API_SECRET: 'secret',
};

function config(env: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => env[key] } as unknown as ConfigService;
}

const png = { buffer: Buffer.from('png'), mimetype: 'image/png', size: 3 };

describe('UploadsService', () => {
  it('reports uploads as off when any Cloudinary key is missing or blank', () => {
    expect(new UploadsService(config({})).status()).toEqual({ enabled: false });
    expect(
      new UploadsService(
        config({ ...KEYS, CLOUDINARY_API_SECRET: ' ' }),
      ).status(),
    ).toEqual({ enabled: false });
    expect(new UploadsService(config(KEYS)).status()).toEqual({
      enabled: true,
    });
  });

  it('answers 503 with a code the panel can read, and never calls Cloudinary', async () => {
    const uploader = jest.fn();
    const service = new UploadsService(
      config({ CLOUDINARY_CLOUD_NAME: 'demo' }),
      uploader,
    );

    await expect(service.upload(png)).rejects.toMatchObject({
      status: 503,
      response: { code: UPLOADS_DISABLED },
    });
    expect(uploader).not.toHaveBeenCalled();
  });

  it('rejects a missing file, a wrong type and a file over 20 MB', async () => {
    const uploader = jest.fn();
    const service = new UploadsService(config(KEYS), uploader);

    await expect(service.upload(undefined)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.upload({ ...png, mimetype: 'application/pdf' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.upload({ ...png, size: 21 * 1024 * 1024 }),
    ).rejects.toThrow(BadRequestException);
    expect(uploader).not.toHaveBeenCalled();
  });

  it('returns the secure URL and the media type', async () => {
    const uploader = jest.fn().mockResolvedValue({
      secure_url: 'https://res.cloudinary.com/demo/a.gif',
    });
    const service = new UploadsService(config(KEYS), uploader);

    await expect(
      service.upload({ ...png, mimetype: 'image/gif' }),
    ).resolves.toEqual({
      url: 'https://res.cloudinary.com/demo/a.gif',
      mediaType: 'GIF',
    });
  });

  it('maps mime types to the exercise media types', () => {
    expect(mediaTypeOf('image/png')).toBe('IMAGE');
    expect(mediaTypeOf('image/gif')).toBe('GIF');
    expect(mediaTypeOf('video/mp4')).toBe('VIDEO');
  });
});
