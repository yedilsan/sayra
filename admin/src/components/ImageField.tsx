import { useRef, useState } from 'react';
import type { MediaType } from '../api/types';
import { uploadsApi } from '../api/endpoints';
import { errorText } from '../lib/errors';
import { useUploadsEnabled } from '../lib/useUploadsEnabled';
import { Field } from './ui';

/**
 * A picture (or GIF/video) with a preview. Uploads go to Cloudinary through the
 * backend; when the server has no Cloudinary keys, only a link can be pasted.
 */
export function ImageField({
  label,
  value,
  onChange,
  error,
  accept = 'image/*',
  mediaType = 'IMAGE',
}: {
  label: string;
  value: string;
  onChange: (url: string, mediaType?: MediaType) => void;
  error?: string | null;
  accept?: string;
  mediaType?: MediaType;
}) {
  const uploadsEnabled = useUploadsEnabled();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    setBusy(true);
    setUploadError(null);
    try {
      const result = await uploadsApi.upload(file);
      onChange(result.url, result.mediaType);
    } catch (err) {
      setUploadError(errorText(err));
    } finally {
      setBusy(false);
      if (input.current) {
        input.current.value = '';
      }
    }
  };

  return (
    <div className="image-field">
      {value ? (
        mediaType === 'VIDEO' ? (
          <video className="preview" src={value} muted />
        ) : (
          <img className="preview" src={value} alt="" />
        )
      ) : (
        <div className="preview">Нет</div>
      )}
      <div className="controls">
        <Field
          label={label}
          error={error ?? uploadError}
          hint={
            uploadsEnabled === false
              ? 'Загрузка выключена: на сервере нет ключей Cloudinary. Вставь ссылку на картинку.'
              : undefined
          }
        >
          <input
            type="url"
            value={value}
            placeholder="https://…"
            onChange={(event) => onChange(event.target.value)}
          />
        </Field>
        {uploadsEnabled ? (
          <div className="actions">
            <button
              type="button"
              className="btn secondary"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {busy ? 'Загружаю…' : value ? 'Заменить файл' : 'Загрузить файл'}
            </button>
            <input
              ref={input}
              type="file"
              accept={accept}
              className="visually-hidden"
              tabIndex={-1}
              onChange={(event) => void pick(event.target.files?.[0])}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
