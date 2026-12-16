import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AacService } from './aac/aac.service';
import { AiService } from './ai/ai.service';
import { UPLOADS_DISABLED, UploadsService } from './admin/uploads.service';
import { AppModule } from './app.module';
import { AI_KEY_MISSING } from './common/api-keys/api-keys';
import { PronunciationService } from './pronunciation/pronunciation.service';

// Everything the server needs, minus the OpenAI and Anthropic keys.
const env: Record<string, string> = {
  DATABASE_URL: 'postgresql://user:password@localhost:5432/sayra',
  JWT_SECRET: 'test',
  JWT_REFRESH_SECRET: 'test',
  JWT_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  PRONUNCIATION_ZIPA_LANGUAGES: 'EN',
};

const config = {
  get: (key: string) => env[key],
  getOrThrow: (key: string) => {
    if (!(key in env)) {
      throw new TypeError(`Configuration key "${key}" does not exist`);
    }
    return env[key];
  },
};

describe('AppModule without OpenAI and Anthropic keys', () => {
  it('builds every service, and key features answer 503 when used', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(config)
      .compile();

    expect(moduleRef.get(PronunciationService)).toBeDefined();
    const aac = moduleRef.get(AacService);
    const ai = moduleRef.get(AiService);

    await expect(aac.synthesizeSpeech('hi', 'alloy')).rejects.toMatchObject({
      response: { code: AI_KEY_MISSING, key: 'OPENAI_API_KEY' },
    });
    await expect(ai.chat('u1', { message: 'hi' })).rejects.toMatchObject({
      response: { code: AI_KEY_MISSING, key: 'ANTHROPIC_API_KEY' },
    });

    // Without Cloudinary keys the admin panel falls back to links.
    const uploads = moduleRef.get(UploadsService);
    expect(uploads.status()).toEqual({ enabled: false });
    await expect(
      uploads.upload({
        buffer: Buffer.from(''),
        mimetype: 'image/png',
        size: 0,
      }),
    ).rejects.toMatchObject({ response: { code: UPLOADS_DISABLED } });
  });
});
