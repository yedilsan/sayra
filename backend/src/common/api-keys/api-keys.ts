import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Error code the app gets when a feature needs an API key that isn't set. */
export const AI_KEY_MISSING = 'AI_KEY_MISSING';

export type ApiKeyName = 'OPENAI_API_KEY' | 'ANTHROPIC_API_KEY';

/** What stops working without each key. Shown in the startup warning. */
const FEATURES: Record<ApiKeyName, string> = {
  OPENAI_API_KEY:
    'AAC speech (POST /aac/tts) and Whisper pronunciation scoring for languages not in PRONUNCIATION_ZIPA_LANGUAGES',
  ANTHROPIC_API_KEY:
    'the AI assistant (POST /ai/chat) and Whisper pronunciation scoring for languages not in PRONUNCIATION_ZIPA_LANGUAGES',
};

/** Reads an optional key; empty or blank counts as missing. */
export function readApiKey(
  config: ConfigService,
  name: ApiKeyName,
): string | undefined {
  const value = config.get<string>(name)?.trim();
  return value ? value : undefined;
}

/** The 503 a request gets when its feature needs a key that isn't set. */
export function apiKeyMissing(
  name: ApiKeyName,
  feature: string,
): ServiceUnavailableException {
  return new ServiceUnavailableException({
    statusCode: 503,
    code: AI_KEY_MISSING,
    key: name,
    message: `${feature} is not available: ${name} is not set on the server.`,
  });
}

/**
 * Builds an API client the first time it's needed, so the server can start
 * without the key. Without the key, each call throws apiKeyMissing().
 */
export function lazyClient<T>(
  config: ConfigService,
  name: ApiKeyName,
  feature: string,
  create: (apiKey: string) => T,
): () => T {
  let client: T | undefined;
  return () => {
    if (client) {
      return client;
    }
    const apiKey = readApiKey(config, name);
    if (!apiKey) {
      throw apiKeyMissing(name, feature);
    }
    client = create(apiKey);
    return client;
  };
}

/** Logs one warning at startup for each missing key. Returns the missing names. */
export function warnAboutMissingApiKeys(
  config: ConfigService,
  logger: Pick<Logger, 'warn'> = new Logger('ApiKeys'),
): ApiKeyName[] {
  const missing = (Object.keys(FEATURES) as ApiKeyName[]).filter(
    (name) => !readApiKey(config, name),
  );
  for (const name of missing) {
    logger.warn(`${name} is not set: ${FEATURES[name]} will answer 503.`);
  }
  return missing;
}
