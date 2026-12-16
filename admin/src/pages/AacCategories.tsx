import { useCallback, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { aacCategoriesApi } from '../api/endpoints';
import type { AacCategory } from '../api/types';
import { ImageField } from '../components/ImageField';
import { LangBadges } from '../components/LangTabs';
import { Banner, ConfirmDelete, Field, Loading, Toast } from '../components/ui';
import { errorText } from '../lib/errors';
import { isHttpUrl, textOrNull } from '../lib/forms';
import { displayName, LANG_LABELS, LANGS, missingLangs, type LangSuffix } from '../lib/langs';
import { useDelete } from '../lib/useDelete';
import { useLoad } from '../lib/useLoad';

type Form = Record<`name${LangSuffix}`, string> & { imageUrl: string; order: string };

function toForm(c: AacCategory | null, nextOrder: number): Form {
  return {
    imageUrl: c?.imageUrl ?? '',
    order: String(c?.order ?? nextOrder),
    nameRu: c?.nameRu ?? '',
    nameKz: c?.nameKz ?? '',
    nameJa: c?.nameJa ?? '',
    nameEn: c?.nameEn ?? '',
  };
}

export function AacCategories() {
  const load = useCallback(() => aacCategoriesApi.list(), []);
  const { data, error, loading, reload } = useLoad(load);
  const [selected, setSelected] = useState<AacCategory | 'new' | null>(null);
  const [form, setForm] = useState<Form>(() => toForm(null, 0));
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const del = useDelete(async () => {
    setSelected(null);
    setToast('Удалено');
    await reload();
  });

  const categories = data ?? [];
  const select = (c: AacCategory | 'new') => {
    const nextOrder = categories.reduce((max, x) => Math.max(max, x.order + 1), 0);
    setSelected(c);
    setForm(toForm(c === 'new' ? null : c, nextOrder));
    setErrors({});
    setSaveError(null);
  };
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const cardCount = selected && selected !== 'new' ? (selected._count?.cards ?? 0) : 0;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const found: Partial<Record<string, string>> = {};
    if (!isHttpUrl(form.imageUrl.trim())) {
      found.imageUrl = 'Нужна картинка.';
    }
    if (!form.nameRu.trim()) {
      found.nameRu = 'Нужно название хотя бы на русском.';
    }
    const order = Number(form.order);
    if (!Number.isInteger(order) || order < 0) {
      found.order = 'Целое число от 0.';
    }
    setErrors(found);
    if (Object.keys(found).length) {
      return;
    }
    const payload = {
      imageUrl: form.imageUrl.trim(),
      order,
      nameRu: textOrNull(form.nameRu),
      nameKz: textOrNull(form.nameKz),
      nameJa: textOrNull(form.nameJa),
      nameEn: textOrNull(form.nameEn),
    };
    setSaving(true);
    setSaveError(null);
    try {
      const saved =
        selected && selected !== 'new'
          ? await aacCategoriesApi.update(selected.id, payload)
          : await aacCategoriesApi.create(payload);
      const fresh = await aacCategoriesApi.list();
      await reload();
      select(fresh.find((c) => c.id === saved.id) ?? saved);
      setToast('Сохранено');
    } catch (err) {
      setSaveError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <h1>Категории AAC</h1>
        <Link to="/aac">← К карточкам</Link>
        <button className="btn" type="button" onClick={() => select('new')}>
          + Новая категория
        </button>
      </div>
      {error ? <Banner kind="error">{error}</Banner> : null}
      <div className="split">
        <div className="card list-pane">
          {loading && !data ? <Loading /> : null}
          {data && categories.length === 0 ? <div className="empty">Категорий пока нет.</div> : null}
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`row-btn${selected !== 'new' && selected?.id === c.id ? ' on' : ''}`}
              onClick={() => select(c)}
            >
              <span className="row-sub" style={{ width: 28, fontWeight: 700 }}>
                #{c.order}
              </span>
              <img className="thumb" src={c.imageUrl} alt="" />
              <span className="row-main">
                <span className="row-title">{displayName(c, 'name')}</span>
                <span className="row-sub">карточек: {c._count?.cards ?? 0}</span>
              </span>
              <LangBadges missing={missingLangs(c, ['name'])} />
            </button>
          ))}
        </div>
        {selected ? (
          <form className="card form-pane" onSubmit={(e) => void save(e)} noValidate>
            <h2>{selected === 'new' ? 'Новая категория' : form.nameRu || 'Категория'}</h2>
            {saveError ? <Banner kind="error">{saveError}</Banner> : null}
            <ImageField
              label="Картинка"
              value={form.imageUrl}
              error={errors.imageUrl}
              onChange={(url) => set('imageUrl', url)}
            />
            <div className="grid-2">
              {LANGS.map((lang) => (
                <Field key={lang} label={`Название ${LANG_LABELS[lang]}`} error={errors[`name${lang}`]}>
                  <input value={form[`name${lang}`]} onChange={(e) => set(`name${lang}`, e.target.value)} />
                </Field>
              ))}
            </div>
            <Field label="Порядок на доске" error={errors.order}>
              <input inputMode="numeric" value={form.order} onChange={(e) => set('order', e.target.value)} />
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
                  onClick={() => del.ask(selected.id, () => aacCategoriesApi.remove(selected.id))}
                >
                  Удалить
                </button>
              ) : null}
            </div>
            {selected !== 'new' && cardCount > 0 ? (
              <span className="field-hint">
                Удалить можно только пустую категорию. Сейчас в ней карточек: {cardCount}.
              </span>
            ) : null}
          </form>
        ) : (
          <div className="card form-pane">
            <p className="row-sub">Выбери категорию слева или создай новую.</p>
          </div>
        )}
      </div>
      {del.open ? (
        <ConfirmDelete
          what="категорию"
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
