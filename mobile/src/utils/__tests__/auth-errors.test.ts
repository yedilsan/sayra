import { AxiosError, AxiosHeaders } from 'axios';

import { isValidEmail, mapAuthError, validateAuthForm } from '@/utils/auth-errors';

const t = (key: string) => key;

function httpError(status: number, message?: string | string[]) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, null, {
    status,
    statusText: '',
    headers: {},
    config,
    data: message === undefined ? {} : { message },
  });
}

describe('validateAuthForm', () => {
  it('passes a complete signup', () => {
    expect(
      validateAuthForm({ mode: 'signup', name: 'Yedil', email: 'a@b.kz', password: '12345678', t }),
    ).toEqual({});
  });

  it('asks for every missing field', () => {
    expect(validateAuthForm({ mode: 'signup', name: ' ', email: '', password: '', t })).toEqual({
      name: 'auth.errorNameRequired',
      email: 'auth.errorEmailRequired',
      password: 'auth.errorPasswordRequired',
    });
  });

  it('checks the email format and the signup password length', () => {
    expect(
      validateAuthForm({ mode: 'signup', name: 'A', email: 'not-an-email', password: 'short', t }),
    ).toEqual({ email: 'auth.errorEmailInvalid', password: 'auth.errorPasswordShort' });
  });

  it('does not check the name or password length on login', () => {
    expect(validateAuthForm({ mode: 'login', name: '', email: 'a@b.kz', password: 'short', t })).toEqual(
      {},
    );
  });

  it('accepts an email with spaces around it', () => {
    expect(isValidEmail('  parent@example.com ')).toBe(true);
  });
});

describe('mapAuthError', () => {
  it('reports a network problem when the server did not answer', () => {
    const error = new AxiosError('Network Error', 'ERR_NETWORK');
    expect(mapAuthError(error, t)).toEqual({ fieldErrors: {}, formError: 'auth.errorNetwork' });
  });

  it('puts validation messages under their fields, first message wins', () => {
    const error = httpError(400, [
      'email must be an email',
      'password must be longer than or equal to 8 characters',
      'password should not be empty',
    ]);
    expect(mapAuthError(error, t)).toEqual({
      fieldErrors: {
        email: 'email must be an email',
        password: 'password must be longer than or equal to 8 characters',
      },
      formError: null,
    });
  });

  it('shows a general error for a 400 it cannot place', () => {
    expect(mapAuthError(httpError(400, 'bad request'), t).formError).toBe('common.somethingWentWrong');
  });

  it('marks the email as taken on 409', () => {
    expect(mapAuthError(httpError(409, 'Email already registered'), t)).toEqual({
      fieldErrors: { email: 'auth.errorEmailRegistered' },
      formError: null,
    });
  });

  it('says the credentials are wrong on 401', () => {
    expect(mapAuthError(httpError(401), t).formError).toBe('auth.errorIncorrect');
  });

  it('treats server errors as a network problem', () => {
    expect(mapAuthError(httpError(503), t).formError).toBe('auth.errorNetwork');
  });

  it('shows a general error for anything that is not an HTTP error', () => {
    expect(mapAuthError(new Error('boom'), t).formError).toBe('common.somethingWentWrong');
  });
});
