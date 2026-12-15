import { ConfigService } from '@nestjs/config';
import { Lang } from '@prisma/client';
import { ChildrenService } from '../children/children.service';
import { PrismaService } from '../prisma/prisma.service';
import { PhoneAnalysis, PhoneServiceClient } from './phone-service.client';
import { PronunciationService } from './pronunciation.service';

const zipaResult: PhoneAnalysis = {
  word: 'rabbit',
  language: 'en',
  expected: [
    { phone: 'R', ipa: 'ɹ' },
    { phone: 'AE1', ipa: 'æ' },
  ],
  heard: ['w', 'æ'],
  alignment: [
    { status: 'substituted', expected: 'R', expectedIpa: 'ɹ', heard: 'w', index: 0 },
    { status: 'correct', expected: 'AE1', expectedIpa: 'æ', heard: 'æ', index: 1 },
  ],
  errors: [{ index: 0, expected: 'ɹ', heard: 'w', type: 'substituted' }],
  score: 50,
  isCorrect: false,
  feedback: 'Nice try! The /ɹ/ sound came out like /w/.',
  tips: 'Pull your tongue back.',
  model: 'zipa-cr-small-500k/model.onnx',
};

function build(zipaLanguages: string | undefined) {
  const env: Record<string, string | undefined> = {
    OPENAI_API_KEY: 'test',
    ANTHROPIC_API_KEY: 'test',
    PRONUNCIATION_ZIPA_LANGUAGES: zipaLanguages,
  };
  const config = {
    get: (key: string) => env[key],
    getOrThrow: (key: string) => env[key],
  } as unknown as ConfigService;
  const prisma = {
    pronunciationSession: { create: jest.fn(({ data }) => Promise.resolve({ id: 's1', ...data })) },
  } as unknown as PrismaService;
  const children = { findOwned: jest.fn().mockResolvedValue({}) } as unknown as ChildrenService;
  const phone = { analyze: jest.fn().mockResolvedValue(zipaResult) } as unknown as PhoneServiceClient;
  const service = new PronunciationService(prisma, children, phone, config);
  return { service, phone, prisma };
}

const audio = { buffer: Buffer.from('x'), originalname: 'recording.m4a', mimetype: 'audio/m4a' } as Express.Multer.File;

describe('PronunciationService', () => {
  it('sends English to the ZIPA phone service when enabled', async () => {
    const { service, phone } = build('EN');
    const session = await service.analyze('u1', audio, {
      childId: 'c1',
      targetWord: 'rabbit',
      language: Lang.EN,
    } as never);

    expect(phone.analyze).toHaveBeenCalledWith(audio, 'rabbit', Lang.EN);
    expect(session.transcript).toBe('wæ');
    const feedback = JSON.parse(session.aiFeedback as string);
    // The fields the app already reads keep their names and types.
    expect(feedback).toMatchObject({
      accuracy: 50,
      isCorrect: false,
      feedback: zipaResult.feedback,
      tips: zipaResult.tips,
      engine: 'zipa',
    });
    expect(feedback.errors).toEqual(zipaResult.errors);
  });

  it('keeps Whisper for languages not listed', async () => {
    const { service, phone } = build('EN');
    const whisper = jest
      .spyOn(service as never, 'analyzeWithWhisper')
      .mockResolvedValue({ transcript: 'рыба', feedback: { accuracy: 90 } } as never);
    await service.analyze('u1', audio, { childId: 'c1', targetWord: 'рыба', language: Lang.RU } as never);
    expect(whisper).toHaveBeenCalled();
    expect(phone.analyze).not.toHaveBeenCalled();
  });

  it('uses Whisper for everything when the flag is empty', async () => {
    const { service, phone } = build(undefined);
    jest
      .spyOn(service as never, 'analyzeWithWhisper')
      .mockResolvedValue({ transcript: 'rabbit', feedback: { accuracy: 90 } } as never);
    await service.analyze('u1', audio, { childId: 'c1', targetWord: 'rabbit', language: Lang.EN } as never);
    expect(phone.analyze).not.toHaveBeenCalled();
  });
});
