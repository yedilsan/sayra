import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Lang } from '@prisma/client';

/** One expected sound and what the phone service heard in its place. */
export interface PhoneAlignment {
  status: 'correct' | 'substituted' | 'deleted' | 'inserted';
  expected: string | null;
  expectedIpa: string | null;
  heard: string | null;
  index: number | null;
}

export interface PhoneError {
  index: number;
  expected: string;
  heard: string | null;
  type: 'substituted' | 'deleted';
}

/** Response of POST /analyze on phone-service (see phone-service/app.py). */
export interface PhoneAnalysis {
  word: string;
  language: string;
  /** `letters`: the letters of the word that spell this sound (Russian, Kazakh). */
  expected: { phone: string; ipa: string; letters?: string }[];
  heard: string[];
  alignment: PhoneAlignment[];
  errors: PhoneError[];
  score: number;
  isCorrect: boolean;
  feedback: string;
  tips: string;
  model: string;
  heardSpeech: boolean;
  /** Set when only one practice sound was scored (see PhoneTarget). */
  target?: PhoneTarget | null;
}

/** The practice sound that was scored and where it sits in the word. */
export interface PhoneTarget {
  sound: string;
  ipa: string;
  indices: number[];
  position: 'start' | 'middle' | 'end';
  correct: number;
  total: number;
}

/** Error code the app shows as "I couldn't hear you, check the microphone and try again". */
export const NO_SPEECH = 'NO_SPEECH';

function isNoSpeech(detail: unknown): boolean {
  return (
    typeof detail === 'object' &&
    detail !== null &&
    (detail as { code?: unknown }).code === 'no_speech'
  );
}

const SERVICE_LANGUAGE: Record<Lang, string> = {
  EN: 'en',
  RU: 'ru',
  KZ: 'kk',
  JA: 'ja',
};

const TIMEOUT_MS = 30_000;

/** Talks to the local Python service that runs ZIPA (phone-service/ in this repo). */
@Injectable()
export class PhoneServiceClient {
  private readonly logger = new Logger(PhoneServiceClient.name);
  private readonly baseUrl: string;

  constructor(configService: ConfigService) {
    this.baseUrl = (
      configService.get<string>('PHONE_SERVICE_URL') ?? 'http://127.0.0.1:8001'
    ).replace(/\/+$/, '');
  }

  /** The words phone-service can score in this language (others fail /analyze). */
  async knownWords(words: string[], language: Lang): Promise<string[]> {
    const response = await fetch(`${this.baseUrl}/lexicon/known`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: SERVICE_LANGUAGE[language], words }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(
        `phone-service /lexicon/known answered ${response.status}`,
      );
    }
    const body = (await response.json()) as { known?: unknown };
    return Array.isArray(body.known)
      ? body.known.filter((w): w is string => typeof w === 'string')
      : [];
  }

  async analyze(
    audio: Express.Multer.File,
    targetWord: string,
    language: Lang,
    targetSound?: string,
  ): Promise<PhoneAnalysis> {
    const form = new FormData();
    form.append(
      'audio',
      new Blob([new Uint8Array(audio.buffer)], {
        type: audio.mimetype || 'application/octet-stream',
      }),
      audio.originalname || 'audio.m4a',
    );
    form.append('word', targetWord);
    form.append('language', SERVICE_LANGUAGE[language]);
    if (targetSound) {
      form.append('target', targetSound);
    }

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/analyze`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(
        `Phone service unreachable at ${this.baseUrl}`,
        error as Error,
      );
      throw new ServiceUnavailableException(
        'Pronunciation service is not running. Start phone-service (see README).',
      );
    }

    if (response.ok) {
      return (await response.json()) as PhoneAnalysis;
    }

    const raw = await response
      .json()
      .then((body: { detail?: unknown }) => body?.detail)
      .catch(() => undefined);
    if (response.status === 422 && isNoSpeech(raw)) {
      // Silent recording or dead microphone: no score, nothing saved, ask to try again.
      throw new UnprocessableEntityException({
        statusCode: 422,
        code: NO_SPEECH,
        message: 'No speech heard in the recording. Check the microphone.',
      });
    }
    const detail =
      typeof raw === 'string' ? raw : raw == null ? '' : JSON.stringify(raw);
    if (response.status === 400 || response.status === 422) {
      throw new BadRequestException(
        detail || 'Pronunciation service rejected the request',
      );
    }
    this.logger.error(`Phone service error ${response.status}: ${detail}`);
    throw new ServiceUnavailableException(
      detail || 'Pronunciation service failed',
    );
  }
}
