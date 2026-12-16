import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSession } from '../api/client';
import { ImageField } from '../components/ImageField';

describe('ImageField without Cloudinary', () => {
  beforeEach(() => {
    setSession({ accessToken: 'a', refreshToken: 'r', email: 'admin@sayra.com' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ enabled: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setSession(null);
  });

  it('hides the upload button and asks for a link', async () => {
    render(<ImageField label="Фото" value="" onChange={() => {}} />);

    expect(
      await screen.findByText(/Загрузка выключена: на сервере нет ключей Cloudinary/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Фото/)).toHaveAttribute('type', 'url');
    expect(screen.queryByRole('button', { name: /Загрузить файл/ })).toBeNull();
  });
});
