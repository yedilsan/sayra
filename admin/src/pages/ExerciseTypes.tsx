import { useCallback, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { exerciseTypesApi } from '../api/endpoints';
import type { ExerciseType } from '../api/types';
import { LangBadges, LangTabs } from '../components/LangTabs';
import { Banner, ConfirmDelete, Field, Loading, Toast } from '../components/ui';
import { errorText } from '../lib/errors';
import { textOrNull } from '../lib/forms';
import {
  displayName,
  fallbackNote,
  LANG_LABELS,
  LANGS,
  missingLangs,
  type LangSuffix,
} from '../lib/langs';
import { useDelete } from '../lib/useDelete';
import { useLoad } from '../lib/useLoad';

/** The icon names the seed uses. */
const ICONS: { name: string; label: string; path: string }[] = [
  { name: 'mouth', label: 'Рот', path: 'M4 12c2-3 5-4 8-4s6 1 8 4c-2 3-5 4-8 4s-6-1-8-4zM4 12h16' },
  { name: 'lungs', label: 'Лёгкие', path: 'M12 4v8M12 12c-2-2-6-1-7 3-1 3 0 5 2 5s4-2 5-4M12 12c2-2 6-1 7 3 1 3 0 5-2 5s-4-2-5-4' },
  { name: 'ear', label: 'Ухо', path: 'M8 10a5 5 0 1 1 9 3c-1 1-2 2-2 4a3 3 0 0 1-6 0M11 10a2 2 0 1 1 3 2' },
  { name: 'quote', label: 'Фраза', path: 'M6 17c2 0 3-2 3-4V7H5v6h3M15 17c2 0 3-2 3-4V7h-4v6h3' },
  { name: 'music', label: 'Ритм', path: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z' },
];

type TextKey = `${'name' | 'description'}${LangSuffix}`;
type Form = Record<TextKey, string> & { slug: string; icon: string };

function toForm(t: ExerciseType | null): Form {
  const form = { slug: t?.slug ?? '', icon: t?.icon ?? 'mouth' } as Form;
  for (const lang of LANGS) {
    form[`name${lang}`] = t?.[`name${lang}`] ?? '';
    form[`description${lang}`] = t?.[`description${lang}`] ?? '';
  }
  return form;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function ExerciseTypes() {
  const load = useCallback(() => exerciseTypesApi.list(), []);
  const { data, error, loading, reload } = useLoad(load);
  const [selected, setSelected] = useState<ExerciseType | 'new' | null>(null);
  const [form, setForm] = useState<Form>(() => toForm(null));
  const [lang, setLang] = useState<LangSuffix>('Ru');
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const del = useDelete(async () => {
    setSelected(null);
    setToast('Удалено');
    await reload();
  });

  const select = (t: ExerciseType | 'new') => {
    setSelected(t);
    setForm(toForm(t === 'new' ? null : t));
    setErrors({});
    setSaveError(null);
    setLang('Ru');
  };
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const missing = missingLangs(form, ['name']);
  const exerciseCount = selected && selected !== 'new' ? (selected._count?.exercises ?? 0) : 0;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const found: Partial<Record<string, string>> = {};
    if (!SLUG.test(form.slug.trim())) {
      found.slug = 'Только латиница, цифры и дефис, например listen-and-point.';
    }
    if (!form.nameRu.trim()) {
      found.nameRu = 'Нужно название хотя бы на русском.';
    }
    setErrors(found);
    if (Object.keys(found).length) {
      return;
    }
    const payload: Record<string, string | null> = {
      slug: form.slug.trim(),
      icon: form.icon,
    };
    for (const lang of LANGS) {
      payload[`name${lang}`] = textOrNull(form[`name${lang}`]);
      payload[`description${lang}`] = textOrNull(form[`description${lang}`]);
    }
    setSaving(true);
    setSaveError(null);
    try {
      const saved =
        selected && selected !== 'new'
          ? await exerciseTypesApi.update(selected.id, payload)
          : await exerciseTypesApi.create(payload);
      const fresh = await exerciseTypesApi.list();
      await reload();
      select(fresh.find((t) => t.id === saved.id) ?? saved);
      setToast('Сохранено');
    } catch (err) {
      setSaveError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const slugChanged = selected && selected !== 'new' && form.slug.trim() !== selected.slug;

  return (
    <>
      <div className="page-head">
        <h1>Типы упражнений</h1>
        <Link to="/exercises">← К упражнениям</Link>
        <button className="btn" type="button" onClick={() => select('new')}>
          + Новый тип
        </button>
      </div>
      {error ? <Banner kind="error">{error}</Banner> : null}
      <div className="split">
        <div className="card list-pane">
          {loading && !data ? <Loading /> : null}
          {(data ?? []).map((t) => (
            <button
              key={t.id}
              type="button"
              className={`row-btn${selected !== 'new' && selected?.id === t.id ? ' on' : ''}`}
              onClick={() => select(t)}
            >
              <span className="row-main">
                <span className="row-title">{displayName(t, 'name', t.slug)}</span>
                <span className="row-sub">
                  {t.slug} · упражнений: {t._count?.exercises ?? 0}
                </span>
              </span>
              <LangBadges missing={missingLangs(t, ['name'])} />
            </button>
          ))}
        </div>
        {selected ? (
          <form className="card form-pane" onSubmit={(e) => void save(e)} noValidate>
            <h2>{selected === 'new' ? 'Новый тип' : form.nameRu || form.slug}</h2>
            {saveError ? <Banner kind="error">{saveError}</Banner> : null}
            <div className="field">
              Значок
              <div className="icon-picker" role="radiogroup" aria-label="Значок">
                {ICONS.map((icon) => (
                  <button
                    key={icon.name}
                    type="button"
                    role="radio"
                    aria-checked={form.icon === icon.name}
                    aria-label={icon.label}
                    title={icon.label}
                    className={`icon-choice${form.icon === icon.name ? ' on' : ''}`}
                    onClick={() => set('icon', icon.name)}
                  >
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={icon.path} />
                    </svg>
                  </button>
                ))}
              </div>
              <span className="field-hint">
                Сейчас приложение выбирает цвет и значок по slug, а для нового типа рисует звёздочку.
              </span>
            </div>
            <Field
              label="Slug"
              error={errors.slug}
              hint="Приложение узнаёт тип по slug, поэтому у готовых типов его лучше не менять."
            >
              <input value={form.slug} onChange={(e) => set('slug', e.target.value)} />
            </Field>
            {slugChanged ? (
              <Banner kind="warn">
                Если сменить slug, в приложении пропадут цвет и значок этого типа, а у
                «Слушай и показывай» перестанет работать квиз.
              </Banner>
            ) : null}
            <LangTabs value={lang} onChange={setLang} missing={missing} />
            {missing.includes(lang) ? <Banner kind="warn">{fallbackNote(lang)}</Banner> : null}
            <Field label={`Название (${LANG_LABELS[lang]})`} error={errors[`name${lang}`]}>
              <input value={form[`name${lang}`]} onChange={(e) => set(`name${lang}`, e.target.value)} />
            </Field>
            <Field label={`Описание (${LANG_LABELS[lang]})`}>
              <textarea
                rows={3}
                value={form[`description${lang}`]}
                onChange={(e) => set(`description${lang}`, e.target.value)}
              />
            </Field>
            <div className="actions">
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Сохраняю…' : 'Сохранить'}
              </button>
              <span className="spacer" />
              {selected !== 'new' ? (
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => del.ask(selected.id, () => exerciseTypesApi.remove(selected.id))}
                >
                  Удалить
                </button>
              ) : null}
            </div>
            {selected !== 'new' && exerciseCount > 0 ? (
              <span className="field-hint">
                Удалить можно только тип без упражнений. Сейчас их {exerciseCount}.
              </span>
            ) : null}
          </form>
        ) : (
          <div className="card form-pane">
            <p className="row-sub">Выбери тип слева или создай новый.</p>
          </div>
        )}
      </div>
      {del.open ? (
        <ConfirmDelete
          what="тип упражнений"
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
