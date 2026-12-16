import { useCallback, useState, type FormEvent } from 'react';
import { specialistsApi } from '../api/endpoints';
import type { Specialist } from '../api/types';
import { ImageField } from '../components/ImageField';
import { Banner, ConfirmDelete, Field, Loading, Toast } from '../components/ui';
import { errorText } from '../lib/errors';
import { isHttpUrl, numberOrNull, splitList, textOrNull } from '../lib/forms';
import { useDelete } from '../lib/useDelete';
import { useLoad } from '../lib/useLoad';

interface Form {
  name: string;
  photoUrl: string;
  city: string;
  phone: string;
  address: string;
  lat: string;
  lng: string;
  specializations: string[];
  bio: string;
}

const EMPTY: Form = {
  name: '',
  photoUrl: '',
  city: '',
  phone: '',
  address: '',
  lat: '',
  lng: '',
  specializations: [],
  bio: '',
};

function toForm(s: Specialist): Form {
  return {
    name: s.name,
    photoUrl: s.photoUrl ?? '',
    city: s.city ?? '',
    phone: s.phone ?? '',
    address: s.address ?? '',
    lat: s.lat?.toString() ?? '',
    lng: s.lng?.toString() ?? '',
    specializations: s.specializations,
    bio: s.bio ?? '',
  };
}

type Errors = Partial<Record<keyof Form, string>>;

export function validateSpecialist(form: Form) {
  const errors: Errors = {};
  if (!form.name.trim()) {
    errors.name = 'Нужно имя.';
  }
  if (form.photoUrl.trim() && !isHttpUrl(form.photoUrl.trim())) {
    errors.photoUrl = 'Нужна ссылка, которая начинается с https://';
  }
  const lat = numberOrNull(form.lat);
  const lng = numberOrNull(form.lng);
  if (lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90)) {
    errors.lat = 'Широта от -90 до 90.';
  }
  if (lng !== null && (Number.isNaN(lng) || lng < -180 || lng > 180)) {
    errors.lng = 'Долгота от -180 до 180.';
  }
  if ((lat === null) !== (lng === null)) {
    errors[lat === null ? 'lat' : 'lng'] = 'Нужны обе координаты или ни одной.';
  }
  return errors;
}

export function Specialists() {
  const load = useCallback(() => specialistsApi.list(), []);
  const { data, error, loading, reload } = useLoad(load);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const del = useDelete(async () => {
    setSelectedId(null);
    setToast('Удалено');
    await reload();
  });

  const select = (s: Specialist | 'new') => {
    setSelectedId(s === 'new' ? 'new' : s.id);
    setForm(s === 'new' ? EMPTY : toForm(s));
    setErrors({});
    setSaveError(null);
    setNewTag('');
  };

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const addTags = () => {
    const tags = splitList(newTag);
    if (tags.length) {
      set('specializations', Array.from(new Set([...form.specializations, ...tags])));
    }
    setNewTag('');
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateSpecialist(form);
    setErrors(found);
    if (Object.keys(found).length) {
      return;
    }
    const pending = splitList(newTag);
    const payload = {
      name: form.name.trim(),
      photoUrl: textOrNull(form.photoUrl),
      city: textOrNull(form.city),
      phone: textOrNull(form.phone),
      address: textOrNull(form.address),
      lat: numberOrNull(form.lat),
      lng: numberOrNull(form.lng),
      specializations: Array.from(new Set([...form.specializations, ...pending])),
      bio: textOrNull(form.bio),
    };
    setSaving(true);
    setSaveError(null);
    try {
      const saved =
        selectedId && selectedId !== 'new'
          ? await specialistsApi.update(selectedId, payload)
          : await specialistsApi.create(payload);
      await reload();
      select(saved);
      setToast('Сохранено');
    } catch (err) {
      setSaveError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const q = query.trim().toLowerCase();
  const list = (data ?? []).filter(
    (s) =>
      !q ||
      [s.name, s.city ?? '', ...s.specializations].some((v) =>
        v.toLowerCase().includes(q),
      ),
  );

  return (
    <>
      <div className="page-head">
        <h1>Логопеды</h1>
        <button className="btn" type="button" onClick={() => select('new')}>
          + Добавить логопеда
        </button>
      </div>
      {error ? <Banner kind="error">{error}</Banner> : null}
      <div className="split">
        <div className="card list-pane">
          <div style={{ padding: 12 }}>
            <Field label={<span className="visually-hidden">Поиск</span>}>
              <input
                type="search"
                placeholder="Имя, город или специализация"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </Field>
          </div>
          {loading && !data ? <Loading /> : null}
          {data && list.length === 0 ? (
            <div className="empty">
              {data.length === 0 ? 'Логопедов пока нет.' : 'Никого не нашлось.'}
            </div>
          ) : null}
          {list.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`row-btn${s.id === selectedId ? ' on' : ''}`}
              onClick={() => select(s)}
            >
              {s.photoUrl ? (
                <img className="thumb" src={s.photoUrl} alt="" />
              ) : (
                <span className="thumb" />
              )}
              <span className="row-main">
                <span className="row-title">{s.name}</span>
                <span className="row-sub">
                  {[s.city, s.specializations.join(', ')].filter(Boolean).join(' · ') ||
                    'Без города и специализаций'}
                </span>
              </span>
            </button>
          ))}
        </div>

        {selectedId ? (
          <form className="card form-pane" onSubmit={(e) => void save(e)} noValidate>
            <h2>{selectedId === 'new' ? 'Новый логопед' : form.name || 'Логопед'}</h2>
            {saveError ? <Banner kind="error">{saveError}</Banner> : null}
            <ImageField
              label="Фото"
              value={form.photoUrl}
              onChange={(url) => set('photoUrl', url)}
              error={errors.photoUrl}
            />
            <Field label="Имя" error={errors.name}>
              <input value={form.name} onChange={(e) => set('name', e.target.value)} />
            </Field>
            <div className="grid-2">
              <Field label="Город">
                <input value={form.city} onChange={(e) => set('city', e.target.value)} />
              </Field>
              <Field label="Телефон">
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => set('phone', e.target.value)}
                />
              </Field>
            </div>
            <Field label="Адрес">
              <input value={form.address} onChange={(e) => set('address', e.target.value)} />
            </Field>
            <div className="grid-2">
              <Field label="Широта" error={errors.lat} hint="Для карты в приложении">
                <input
                  inputMode="decimal"
                  value={form.lat}
                  onChange={(e) => set('lat', e.target.value)}
                />
              </Field>
              <Field label="Долгота" error={errors.lng}>
                <input
                  inputMode="decimal"
                  value={form.lng}
                  onChange={(e) => set('lng', e.target.value)}
                />
              </Field>
            </div>
            <div className="field">
              Специализации
              {form.specializations.length ? (
                <div className="tags">
                  {form.specializations.map((tag) => (
                    <span className="tag" key={tag}>
                      {tag}
                      <button
                        type="button"
                        aria-label={`Убрать ${tag}`}
                        onClick={() =>
                          set(
                            'specializations',
                            form.specializations.filter((t) => t !== tag),
                          )
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="actions">
                <input
                  aria-label="Новая специализация"
                  placeholder="Например, Дизартрия"
                  value={newTag}
                  style={{ flex: '1 1 200px' }}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTags();
                    }
                  }}
                />
                <button type="button" className="btn secondary" onClick={addTags}>
                  Добавить
                </button>
              </div>
            </div>
            <Field label="О специалисте">
              <textarea rows={4} value={form.bio} onChange={(e) => set('bio', e.target.value)} />
            </Field>
            <div className="actions">
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Сохраняю…' : 'Сохранить'}
              </button>
              <span className="spacer" />
              {selectedId !== 'new' ? (
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => del.ask(selectedId, () => specialistsApi.remove(selectedId))}
                >
                  Удалить
                </button>
              ) : null}
            </div>
          </form>
        ) : (
          <div className="card form-pane">
            <p className="row-sub">Выбери логопеда слева или добавь нового.</p>
          </div>
        )}
      </div>
      {del.open ? (
        <ConfirmDelete
          what="логопеда"
          detail="Он пропадёт из справочника в приложении. Это нельзя отменить."
          busy={del.busy}
          error={del.error}
          onConfirm={() => void del.confirm()}
          onCancel={del.cancel}
        />
      ) : null}
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}
