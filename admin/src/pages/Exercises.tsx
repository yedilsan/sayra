import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { exercisesApi, exerciseTypesApi } from '../api/endpoints';
import type { Exercise, ExerciseType, MediaType, OptionImage } from '../api/types';
import { ImageField } from '../components/ImageField';
import { LangBadges, LangTabs } from '../components/LangTabs';
import { Banner, ConfirmDelete, Field, Loading, Toast } from '../components/ui';
import { errorText } from '../lib/errors';
import { isHttpUrl, numberOrNull, textOrNull } from '../lib/forms';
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

/** The quiz type whose exercises carry answer pictures. */
export const LISTEN_SLUG = 'listen-and-point';
const TEXT_FIELDS = ['title', 'description', 'instruction'] as const;

type TextKey = `${(typeof TEXT_FIELDS)[number]}${LangSuffix}`;

type Form = Record<TextKey, string> & {
  typeId: string;
  difficulty: string;
  durationSeconds: string;
  order: string;
  mediaUrl: string;
  mediaType: MediaType;
  optionImages: OptionImage[];
};

function emptyText() {
  const text = {} as Record<TextKey, string>;
  for (const field of TEXT_FIELDS) {
    for (const lang of LANGS) {
      text[`${field}${lang}`] = '';
    }
  }
  return text;
}

function toForm(e: Exercise | null, typeId: string): Form {
  const text = emptyText();
  if (e) {
    for (const key of Object.keys(text) as TextKey[]) {
      text[key] = (e[key] as string | null) ?? '';
    }
  }
  return {
    ...text,
    typeId: e?.typeId ?? typeId,
    difficulty: String(e?.difficulty ?? 1),
    durationSeconds: e?.durationSeconds?.toString() ?? '',
    order: String(e?.order ?? 0),
    mediaUrl: e?.mediaUrl ?? '',
    mediaType: e?.mediaType ?? 'IMAGE',
    optionImages: e?.optionImages ?? [],
  };
}

function emptyOption(isCorrect: boolean): OptionImage {
  return { imageUrl: '', isCorrect, labelRu: '', labelKz: '', labelJa: '', labelEn: '' };
}

type Errors = Partial<Record<string, string>>;

export function validateExercise(form: Form, isListen: boolean): Errors {
  const errors: Errors = {};
  if (!form.typeId) {
    errors.typeId = 'Выбери тип.';
  }
  if (!form.titleRu.trim()) {
    errors.titleRu = 'Нужно название хотя бы на русском.';
  }
  const seconds = numberOrNull(form.durationSeconds);
  if (seconds !== null && (!Number.isInteger(seconds) || seconds < 0)) {
    errors.durationSeconds = 'Целое число секунд.';
  }
  const order = numberOrNull(form.order);
  if (order === null || !Number.isInteger(order) || order < 0) {
    errors.order = 'Целое число от 0.';
  }
  if (form.mediaUrl.trim() && !isHttpUrl(form.mediaUrl.trim())) {
    errors.mediaUrl = 'Нужна ссылка, которая начинается с https://';
  }
  if (isListen && form.optionImages.length > 0) {
    if (form.optionImages.filter((o) => o.isCorrect).length !== 1) {
      errors.options = 'Отметь ровно один правильный ответ.';
    }
    form.optionImages.forEach((o, i) => {
      if (!isHttpUrl(o.imageUrl.trim())) {
        errors[`option${i}`] = 'Нужна картинка.';
      } else if (LANGS.some((l) => !o[`label${l}`].trim())) {
        errors[`option${i}`] = 'Нужна подпись на всех четырёх языках: ребёнок слышит её.';
      }
    });
  }
  return errors;
}

function toPayload(form: Form, isListen: boolean) {
  const text = {} as Record<TextKey, string | null>;
  for (const key of Object.keys(emptyText()) as TextKey[]) {
    text[key] = textOrNull(form[key]);
  }
  return {
    ...text,
    typeId: form.typeId,
    difficulty: Number(form.difficulty),
    durationSeconds: numberOrNull(form.durationSeconds),
    order: Number(form.order),
    mediaUrl: textOrNull(form.mediaUrl),
    mediaType: form.mediaType,
    ...(isListen
      ? {
          optionImages: form.optionImages.length
            ? form.optionImages.map((o) => ({
                imageUrl: o.imageUrl.trim(),
                isCorrect: o.isCorrect,
                labelRu: o.labelRu.trim(),
                labelKz: o.labelKz.trim(),
                labelJa: o.labelJa.trim(),
                labelEn: o.labelEn.trim(),
              }))
            : null,
        }
      : {}),
  };
}

const DIFFICULTY = [
  { value: '1', label: '1 — легко' },
  { value: '2', label: '2 — средне' },
  { value: '3', label: '3 — сложно' },
];

export function Exercises() {
  const load = useCallback(
    () => Promise.all([exercisesApi.list(), exerciseTypesApi.list()]),
    [],
  );
  const { data, error, loading, reload } = useLoad(load);
  const [exercises, types] = data ?? [[], []];
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | 'new' | null>(null);
  const [lang, setLang] = useState<LangSuffix>('Ru');
  const [form, setForm] = useState<Form>(() => toForm(null, ''));
  const [errors, setErrors] = useState<Errors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const del = useDelete(async () => {
    setSelectedId(null);
    setToast('Удалено');
    await reload();
  });

  const typeById = useMemo(
    () => new Map<string, ExerciseType>(types.map((t) => [t.id, t])),
    [types],
  );
  const typeName = (id: string) => {
    const type = typeById.get(id);
    return type ? displayName(type, 'name', type.slug) : '—';
  };

  const select = (e: Exercise | 'new') => {
    const defaultType = typeFilter !== 'all' ? typeFilter : (types[0]?.id ?? '');
    setSelectedId(e === 'new' ? 'new' : e.id);
    setForm(toForm(e === 'new' ? null : e, defaultType));
    setErrors({});
    setSaveError(null);
    setLang('Ru');
  };

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const setOption = (index: number, patch: Partial<OptionImage>) =>
    setForm((f) => ({
      ...f,
      optionImages: f.optionImages.map((o, i) => {
        if (i === index) {
          return { ...o, ...patch };
        }
        // Picking a new correct answer unticks the old one.
        return patch.isCorrect ? { ...o, isCorrect: false } : o;
      }),
    }));

  const isListen = typeById.get(form.typeId)?.slug === LISTEN_SLUG;
  const missing = missingLangs(form, ['title']);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateExercise(form, isListen);
    setErrors(found);
    if (Object.keys(found).length) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const payload = toPayload(form, isListen);
      const saved =
        selectedId && selectedId !== 'new'
          ? await exercisesApi.update(selectedId, payload)
          : await exercisesApi.create(payload);
      await reload();
      select(saved);
      setToast('Сохранено');
    } catch (err) {
      setSaveError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const list = exercises
    .filter((e) => typeFilter === 'all' || e.typeId === typeFilter)
    .sort((a, b) => a.typeId.localeCompare(b.typeId) || a.order - b.order);

  return (
    <>
      <div className="page-head">
        <h1>Упражнения</h1>
        <Link className="btn secondary" to="/exercises/types" style={{ lineHeight: '44px', textDecoration: 'none' }}>
          Типы упражнений
        </Link>
        <button
          className="btn"
          type="button"
          disabled={types.length === 0}
          onClick={() => select('new')}
        >
          + Новое упражнение
        </button>
      </div>
      {error ? <Banner kind="error">{error}</Banner> : null}
      <div className="chips" role="group" aria-label="Тип">
        <button
          type="button"
          className={`chip${typeFilter === 'all' ? ' on' : ''}`}
          onClick={() => setTypeFilter('all')}
        >
          Все · {exercises.length}
        </button>
        {types.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`chip${typeFilter === t.id ? ' on' : ''}`}
            onClick={() => setTypeFilter(t.id)}
          >
            {displayName(t, 'name', t.slug)} · {exercises.filter((e) => e.typeId === t.id).length}
          </button>
        ))}
      </div>
      <div className="split">
        <div className="card list-pane">
          {loading && !data ? <Loading /> : null}
          {data && list.length === 0 ? <div className="empty">Упражнений пока нет.</div> : null}
          {list.map((e) => (
            <button
              key={e.id}
              type="button"
              className={`row-btn${e.id === selectedId ? ' on' : ''}`}
              onClick={() => select(e)}
            >
              <span className="row-sub" style={{ width: 28, fontWeight: 700 }}>
                #{e.order}
              </span>
              <span className="row-main">
                <span className="row-title">{displayName(e, 'title', 'Без названия')}</span>
                <span className="row-sub">{typeName(e.typeId)}</span>
              </span>
              <LangBadges missing={missingLangs(e, ['title'])} />
            </button>
          ))}
          <div className="list-foot">Серые метки языков: перевода ещё нет.</div>
        </div>

        {selectedId ? (
          <form className="card form-pane" onSubmit={(e) => void save(e)} noValidate>
            <h2>{selectedId === 'new' ? 'Новое упражнение' : form.titleRu || 'Упражнение'}</h2>
            {saveError ? <Banner kind="error">{saveError}</Banner> : null}
            <LangTabs value={lang} onChange={setLang} missing={missing} />
            {missing.includes(lang) ? <Banner kind="warn">{fallbackNote(lang)}</Banner> : null}
            <Field label={`Название (${LANG_LABELS[lang]})`} error={errors[`title${lang}`]}>
              <input
                value={form[`title${lang}`]}
                onChange={(e) => set(`title${lang}`, e.target.value)}
              />
            </Field>
            <Field label={`Описание (${LANG_LABELS[lang]})`}>
              <textarea
                rows={2}
                value={form[`description${lang}`]}
                onChange={(e) => set(`description${lang}`, e.target.value)}
              />
            </Field>
            <Field label={`Инструкция для родителя (${LANG_LABELS[lang]})`}>
              <textarea
                rows={3}
                value={form[`instruction${lang}`]}
                onChange={(e) => set(`instruction${lang}`, e.target.value)}
              />
            </Field>

            <div className="section-label">Общее для всех языков</div>
            <div className="grid-4">
              <Field label="Тип" error={errors.typeId}>
                <select value={form.typeId} onChange={(e) => set('typeId', e.target.value)}>
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {displayName(t, 'name', t.slug)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Сложность">
                <select value={form.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
                  {DIFFICULTY.some((d) => d.value === form.difficulty) ? null : (
                    <option value={form.difficulty}>{form.difficulty}</option>
                  )}
                  {DIFFICULTY.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Секунд" error={errors.durationSeconds}>
                <input
                  inputMode="numeric"
                  value={form.durationSeconds}
                  onChange={(e) => set('durationSeconds', e.target.value)}
                />
              </Field>
              <Field label="Порядок" error={errors.order}>
                <input
                  inputMode="numeric"
                  value={form.order}
                  onChange={(e) => set('order', e.target.value)}
                />
              </Field>
            </div>
            <ImageField
              label="Картинка, GIF или видео"
              value={form.mediaUrl}
              mediaType={form.mediaType}
              accept="image/*,video/mp4,video/webm"
              error={errors.mediaUrl}
              onChange={(url, mediaType) =>
                setForm((f) => ({ ...f, mediaUrl: url, mediaType: mediaType ?? f.mediaType }))
              }
            />
            <Field label="Вид медиа">
              <select
                value={form.mediaType}
                onChange={(e) => set('mediaType', e.target.value as MediaType)}
              >
                <option value="IMAGE">Картинка</option>
                <option value="GIF">GIF</option>
                <option value="VIDEO">Видео</option>
              </select>
            </Field>

            {isListen ? (
              <>
                <div className="section-label">Варианты ответа</div>
                <span className="row-sub">
                  Ребёнок слышит подпись правильной картинки и выбирает её среди остальных.
                </span>
                {errors.options ? <Banner kind="error">{errors.options}</Banner> : null}
                <div className="options">
                  {form.optionImages.map((o, i) => (
                    <div className={`option${o.isCorrect ? ' correct' : ''}`} key={i}>
                      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                        <ImageField
                          label={`Картинка ${i + 1}`}
                          value={o.imageUrl}
                          error={errors[`option${i}`]}
                          onChange={(url) => setOption(i, { imageUrl: url })}
                        />
                      </div>
                      <div className="grid-2" style={{ flex: '1 1 260px' }}>
                        {LANGS.map((l) => (
                          <Field key={l} label={`Подпись ${LANG_LABELS[l]}`}>
                            <input
                              value={o[`label${l}`]}
                              onChange={(e) => setOption(i, { [`label${l}`]: e.target.value })}
                            />
                          </Field>
                        ))}
                      </div>
                      <div className="actions" style={{ width: '100%' }}>
                        <label className="check">
                          <input
                            type="radio"
                            name="correct"
                            checked={o.isCorrect}
                            onChange={() => setOption(i, { isCorrect: true })}
                          />
                          Правильный ответ
                        </label>
                        <span className="spacer" />
                        <button
                          type="button"
                          className="btn link"
                          onClick={() =>
                            set(
                              'optionImages',
                              form.optionImages.filter((_, j) => j !== i),
                            )
                          }
                        >
                          Убрать
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {form.optionImages.length < 6 ? (
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() =>
                      set('optionImages', [
                        ...form.optionImages,
                        emptyOption(form.optionImages.length === 0),
                      ])
                    }
                  >
                    + Вариант
                  </button>
                ) : null}
              </>
            ) : null}

            <div className="actions">
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Сохраняю…' : 'Сохранить'}
              </button>
              <span className="spacer" />
              {selectedId !== 'new' ? (
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => del.ask(selectedId, () => exercisesApi.remove(selectedId))}
                >
                  Удалить
                </button>
              ) : null}
            </div>
          </form>
        ) : (
          <div className="card form-pane">
            <p className="row-sub">Выбери упражнение слева или создай новое.</p>
          </div>
        )}
      </div>
      {del.open ? (
        <ConfirmDelete
          what="упражнение"
          detail="Оно пропадёт из приложения. Если дети уже занимались по нему, сервер не даст удалить."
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
