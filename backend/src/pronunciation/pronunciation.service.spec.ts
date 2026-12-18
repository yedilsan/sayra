import { ConfigService } from '@nestjs/config';
import { Lang } from '@prisma/client';
import { ChildrenService } from '../children/children.service';
import { AI_KEY_MISSING } from '../common/api-keys/api-keys';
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
    {
      status: 'substituted',
      expected: 'R',
      expectedIpa: 'ɹ',
      heard: 'w',
      index: 0,
    },
    {
      status: 'correct',
      expected: 'AE1',
      expectedIpa: 'æ',
      heard: 'æ',
      index: 1,
    },
  ],
  errors: [{ index: 0, expected: 'ɹ', heard: 'w', type: 'substituted' }],
  score: 50,
  isCorrect: false,
  feedback: 'Nice try! The /ɹ/ sound came out like /w/.',
  tips: 'Pull your tongue back.',
  model: 'zipa-cr-small-500k/model.onnx',
  heardSpeech: true,
};

function build(zipaLanguages: string | undefined, withKeys = true) {
  const env: Record<string, string | undefined> = {
    OPENAI_API_KEY: withKeys ? 'test' : undefined,
    ANTHROPIC_API_KEY: withKeys ? 'test' : undefined,
    PRONUNCIATION_ZIPA_LANGUAGES: zipaLanguages,
  };
  const config = {
    get: (key: string) => env[key],
    getOrThrow: (key: string) => env[key],
  } as unknown as ConfigService;
  const createSession = jest.fn(({ data }) =>
    Promise.resolve({ id: 's1', ...data }),
  );
  const prisma = {
    pronunciationSession: { create: createSession },
  } as unknown as PrismaService;
  const children = {
    findOwned: jest.fn().mockResolvedValue({}),
  } as unknown as ChildrenService;
  const phoneAnalyze = jest.fn().mockResolvedValue(zipaResult);
  const phone = { analyze: phoneAnalyze } as unknown as PhoneServiceClient;
  const service = new PronunciationService(prisma, children, phone, config);
  return { service, phoneAnalyze, prisma, createSession };
}

const audio = {
  buffer: Buffer.from('x'),
  originalname: 'recording.m4a',
  mimetype: 'audio/m4a',
} as Express.Multer.File;

describe('PronunciationService', () => {
  it('sends English to the ZIPA phone service when enabled', async () => {
    const { service, phoneAnalyze } = build('EN');
    const session = await service.analyze('u1', audio, {
      childId: 'c1',
      targetWord: 'rabbit',
      language: Lang.EN,
    } as never);

    expect(phoneAnalyze).toHaveBeenCalledWith(
      audio,
      'rabbit',
      Lang.EN,
      undefined,
    );
    expect(session.transcript).toBe('wæ');
    const feedback = JSON.parse(session.aiFeedback as string) as {
      errors: unknown;
    };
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

  it('passes the practice sound on and keeps its result', async () => {
    const { service, phoneAnalyze } = build('EN');
    const target = {
      sound: 'r',
      ipa: 'ɹ',
      indices: [0],
      position: 'start' as const,
      correct: 0,
      total: 1,
    };
    phoneAnalyze.mockResolvedValueOnce({ ...zipaResult, score: 0, target });
    const session = await service.analyze('u1', audio, {
      childId: 'c1',
      targetWord: 'rabbit',
      language: Lang.EN,
      targetSound: 'r',
    } as never);

    expect(phoneAnalyze).toHaveBeenCalledWith(audio, 'rabbit', Lang.EN, 'r');
    expect(JSON.parse(session.aiFeedback as string)).toMatchObject({
      accuracy: 0,
      target,
    });
  });

  it('keeps Whisper for languages not listed', async () => {
    const { service, phoneAnalyze } = build('EN');
    const whisper = jest
      .spyOn(service as never, 'analyzeWithWhisper')
      .mockResolvedValue({
        transcript: 'рыба',
        feedback: { accuracy: 90 },
      } as never);
    await service.analyze('u1', audio, {
      childId: 'c1',
      targetWord: 'рыба',
      language: Lang.RU,
    } as never);
    expect(whisper).toHaveBeenCalled();
    expect(phoneAnalyze).not.toHaveBeenCalled();
  });

  it('keeps a stress mark for ZIPA but saves the word without it', async () => {
    const { service, phoneAnalyze, createSession } = build('EN,RU');
    await service.analyze('u1', audio, {
      childId: 'c1',
      targetWord: 'ры\u0301ба',
      language: Lang.RU,
      targetSound: 'р',
    } as never);
    expect(phoneAnalyze).toHaveBeenCalledWith(
      audio,
      'ры\u0301ба',
      Lang.RU,
      'р',
    );
    const [[saved]] = createSession.mock.calls as [
      [{ data: { targetWord: string } }],
    ];
    expect(saved.data.targetWord).toBe('рыба');
  });

  it('uses Whisper for everything when the flag is empty', async () => {
    const { service, phoneAnalyze } = build(undefined);
    jest.spyOn(service as never, 'analyzeWithWhisper').mockResolvedValue({
      transcript: 'rabbit',
      feedback: { accuracy: 90 },
    } as never);
    await service.analyze('u1', audio, {
      childId: 'c1',
      targetWord: 'rabbit',
      language: Lang.EN,
    } as never);
    expect(phoneAnalyze).not.toHaveBeenCalled();
  });

  describe('without OpenAI and Anthropic keys', () => {
    it('still scores English through ZIPA', async () => {
      const { service, phoneAnalyze } = build('EN', false);
      const session = await service.analyze('u1', audio, {
        childId: 'c1',
        targetWord: 'rabbit',
        language: Lang.EN,
      } as never);
      expect(phoneAnalyze).toHaveBeenCalled();
      expect(session.transcript).toBe('wæ');
    });

    it('answers 503 for Whisper languages and saves nothing', async () => {
      const { service, phoneAnalyze, createSession } = build('EN', false);
      await expect(
        service.analyze('u1', audio, {
          childId: 'c1',
          targetWord: 'рыба',
          language: Lang.RU,
        } as never),
      ).rejects.toMatchObject({
        status: 503,
        response: { code: AI_KEY_MISSING, key: 'OPENAI_API_KEY' },
      });
      expect(phoneAnalyze).not.toHaveBeenCalled();
      expect(createSession).not.toHaveBeenCalled();
    });
  });
});
