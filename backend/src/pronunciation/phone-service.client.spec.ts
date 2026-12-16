import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Lang } from '@prisma/client';
import { NO_SPEECH, PhoneServiceClient } from './phone-service.client';

const audio = {
  buffer: Buffer.from('x'),
  originalname: 'recording.webm',
  mimetype: 'audio/webm',
} as Express.Multer.File;

function client() {
  const config = { get: () => undefined } as unknown as ConfigService;
  return new PhoneServiceClient(config);
}

function respond(status: number, body: unknown) {
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe('PhoneServiceClient', () => {
  afterEach(() => jest.restoreAllMocks());

  it('turns a silent recording into a NO_SPEECH error, not a score', async () => {
    respond(422, {
      detail: { code: 'no_speech', reason: 'too_quiet', message: 'silent' },
    });
    const error = await client()
      .analyze(audio, 'yellow', Lang.EN)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject(
      { code: NO_SPEECH },
    );
  });

  it('keeps other 422s as bad requests', async () => {
    respond(422, { detail: 'no pronunciation for "qwzx"' });
    await expect(client().analyze(audio, 'qwzx', Lang.EN)).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('PhoneServiceClient.knownWords', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns the words phone-service can score', async () => {
    respond(200, { language: 'en', known: ['Mom'], unknown: ['Qwzx'] });
    await expect(
      client().knownWords(['Mom', 'Qwzx'], Lang.EN),
    ).resolves.toEqual(['Mom']);
  });

  it('throws when phone-service fails', async () => {
    respond(503, { detail: 'missing' });
    await expect(client().knownWords(['Mom'], Lang.EN)).rejects.toThrow();
  });
});
