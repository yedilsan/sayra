import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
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
  expected: { phone: string; ipa: string }[];
  heard: string[];
  alignment: PhoneAlignment[];
  errors: PhoneError[];
  score: number;
  isCorrect: boolean;
  feedback: string;
  tips: string;
  model: string;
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

  async analyze(
    audio: Express.Multer.File,
    targetWord: string,
    language: Lang,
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

    const detail = await response
      .json()
      .then((body: { detail?: unknown }) =>
        typeof body?.detail === 'string'
          ? body.detail
          : body?.detail == null
            ? ''
            : JSON.stringify(body.detail),
      )
      .catch(() => '');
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
