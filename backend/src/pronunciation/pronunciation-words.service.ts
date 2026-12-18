import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Lang } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PhoneServiceClient } from './phone-service.client';
import { parseZipaLanguages } from './zipa-languages';

/** One practice word for the pronunciation screen. */
export interface PronunciationWord {
  word: string;
  imageUrl: string;
}

export const DEFAULT_WORD_COUNT = 5;

/**
 * AAC cards that are pronouns (by their English text), so they are never practice words:
 * personal (I, you, he/she, we), question (who, what), possessive (mine, yours),
 * pointing (this) and "other". Add a card's English text here to leave it out.
 */
export const EXCLUDED_CARDS = new Set([
  'i',
  'you',
  'he/she',
  'we',
  'who',
  'what',
  'mine',
  'yours',
  'this',
  'other',
]);

type CardTexts = {
  imageUrl: string;
  textEn: string | null;
  textRu: string | null;
  textKz: string | null;
  textJa: string | null;
};

function cardText(card: CardTexts, language: Lang): string | null {
  switch (language) {
    case Lang.EN:
      return card.textEn;
    case Lang.RU:
      return card.textRu;
    case Lang.KZ:
      return card.textKz;
    case Lang.JA:
      return card.textJa;
  }
}

/** A single word: no spaces ("Thank you") and no either/or cards ("Can/May"). */
function isSingleWord(text: string): boolean {
  return !/[\s/]/.test(text);
}

/** Picks random pronunciation practice words from the AAC cards. */
@Injectable()
export class PronunciationWordsService {
  private readonly logger = new Logger(PronunciationWordsService.name);
  private readonly zipaLanguages: Set<Lang>;
  /** Swapped out in tests to make the shuffle predictable. */
  random: () => number = Math.random;

  constructor(
    private readonly prisma: PrismaService,
    private readonly phoneService: PhoneServiceClient,
    configService: ConfigService,
  ) {
    this.zipaLanguages = parseZipaLanguages(
      configService.get<string>('PRONUNCIATION_ZIPA_LANGUAGES'),
    );
  }

  /** Every AAC word that can be practised in this language, in card order. */
  async candidates(language: Lang): Promise<PronunciationWord[]> {
    const cards = await this.prisma.aacCard.findMany({
      select: {
        imageUrl: true,
        textEn: true,
        textRu: true,
        textKz: true,
        textJa: true,
      },
      orderBy: [{ category: { order: 'asc' } }, { order: 'asc' }],
    });

    const seen = new Set<string>();
    const words: PronunciationWord[] = [];
    for (const card of cards) {
      const text = cardText(card, language)?.trim();
      if (!text || !isSingleWord(text)) {
        continue;
      }
      if (EXCLUDED_CARDS.has((card.textEn ?? '').trim().toLowerCase())) {
        continue;
      }
      const key = text.toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      words.push({ word: text, imageUrl: card.imageUrl });
    }

    if (!this.zipaLanguages.has(language) || words.length === 0) {
      return words;
    }
    // ZIPA can only score words in its dictionary (CMUdict for English, the word lists
    // in phone-service/sayra_phones/languages/data for Russian and Kazakh).
    try {
      const known = new Set(
        await this.phoneService.knownWords(
          words.map((w) => w.word),
          language,
        ),
      );
      return words.filter((w) => known.has(w.word));
    } catch (error) {
      this.logger.warn(
        `Could not check words with the phone service: ${(error as Error).message}`,
      );
      return words;
    }
  }

  /** `count` different random words for one practice session. */
  async pick(
    language: Lang,
    count = DEFAULT_WORD_COUNT,
  ): Promise<PronunciationWord[]> {
    const words = await this.candidates(language);
    for (let i = words.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [words[i], words[j]] = [words[j], words[i]];
    }
    return words.slice(0, count);
  }
}
