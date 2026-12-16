import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_KEY_MISSING,
  lazyClient,
  readApiKey,
  warnAboutMissingApiKeys,
} from './api-keys';

function config(env: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => env[key] } as unknown as ConfigService;
}

describe('api keys', () => {
  it('treats an empty or blank key as missing', () => {
    expect(readApiKey(config({}), 'OPENAI_API_KEY')).toBeUndefined();
    expect(
      readApiKey(config({ OPENAI_API_KEY: '  ' }), 'OPENAI_API_KEY'),
    ).toBeUndefined();
    expect(
      readApiKey(config({ OPENAI_API_KEY: ' sk-1 ' }), 'OPENAI_API_KEY'),
    ).toBe('sk-1');
  });

  it('does not build the client until it is needed', () => {
    const create = jest.fn((key: string) => ({ key }));
    const get = lazyClient(config({}), 'OPENAI_API_KEY', 'TTS', create);
    expect(create).not.toHaveBeenCalled();
    expect(get).toThrow(ServiceUnavailableException);
    expect(create).not.toHaveBeenCalled();
  });

  it('answers 503 with a code the app can read', () => {
    const get = lazyClient(config({}), 'ANTHROPIC_API_KEY', 'Chat', () => 1);
    try {
      get();
      throw new Error('expected a throw');
    } catch (err) {
      const e = err as ServiceUnavailableException;
      expect(e.getStatus()).toBe(503);
      expect(e.getResponse()).toMatchObject({
        code: AI_KEY_MISSING,
        key: 'ANTHROPIC_API_KEY',
        message:
          'Chat is not available: ANTHROPIC_API_KEY is not set on the server.',
      });
    }
  });

  it('builds the client once when the key is set', () => {
    const create = jest.fn((key: string) => ({ key }));
    const get = lazyClient(
      config({ OPENAI_API_KEY: 'sk-1' }),
      'OPENAI_API_KEY',
      'TTS',
      create,
    );
    expect(get()).toEqual({ key: 'sk-1' });
    expect(get()).toBe(get());
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('warns once per missing key at startup', () => {
    const warn = jest.fn<void, [string]>();
    expect(
      warnAboutMissingApiKeys(config({ OPENAI_API_KEY: 'sk-1' }), { warn }),
    ).toEqual(['ANTHROPIC_API_KEY']);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('ANTHROPIC_API_KEY is not set');

    warn.mockClear();
    expect(
      warnAboutMissingApiKeys(
        config({ OPENAI_API_KEY: 'a', ANTHROPIC_API_KEY: 'b' }),
        { warn },
      ),
    ).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });
});
