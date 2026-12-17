import { useCallback, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { aacCardsApi, aacCategoriesApi } from '../api/endpoints';
import type { AacCard } from '../api/types';
import { ImageField } from '../components/ImageField';
import { LangBadges } from '../components/LangTabs';
import { Banner, ConfirmDelete, Field, Loading, Toast } from '../components/ui';
import { errorText } from '../lib/errors';
import { isHttpUrl, textOrNull } from '../lib/forms';
import { displayName, LANG_LABELS, LANGS, missingLangs, type LangSuffix } from '../lib/langs';
import { useDelete } from '../lib/useDelete';
import { useLoad } from '../lib/useLoad';

type Form = Record<`text${LangSuffix}`, string> & {
  imageUrl: string;
  categoryId: string;
  order: string;
  isCore: boolean;
};

function toForm(card: AacCard | null, categoryId: string): Form {
  return {
    imageUrl: card?.imageUrl ?? '',
    categoryId: card?.categoryId ?? categoryId,
    order: String(card?.order ?? 0),
    isCore: card?.isCore ?? false,
    textRu: card?.textRu ?? '',
    textKz: card?.textKz ?? '',
    textJa: card?.textJa ?? '',
    textEn: card?.textEn ?? '',
  };
}

export function AacCards() {
  const load = useCallback(
    () => Promise.all([aacCardsApi.list(), aacCategoriesApi.list()]),
    [],
  );
  const { data, error, loading, reload } = useLoad(load);
  const [cards, categories] = data ?? [[], []];
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState<Form>(() => toForm(null, ''));
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const del = useDelete(async () => {
    setSelectedId(null);
    setToast('Удалено');
    await reload();
  });

  const select = (card: AacCard | 'new') => {
    const defaultCategory =
      categoryFilter !== 'all' && categoryFilter !== 'core'
        ? categoryFilter
        : (categories[0]?.id ?? '');
    setSelectedId(card === 'new' ? 'new' : card.id);
    setForm(toForm(card === 'new' ? null : card, defaultCategory));
    setErrors({});
    setSaveError(null);
  };
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const found: Partial<Record<string, string>> = {};
    if (!isHttpUrl(form.imageUrl.trim())) {
      found.imageUrl = 'Нужна картинка.';
    }
    if (!form.textRu.trim()) {
      found.textRu = 'Нужно слово хотя бы на русском.';
    }
    if (!form.categoryId) {
      found.categoryId = 'Выбери категорию.';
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
      categoryId: form.categoryId,
      order,
      isCore: form.isCore,
      textRu: textOrNull(form.textRu),
      textKz: textOrNull(form.textKz),
      textJa: textOrNull(form.textJa),
      textEn: textOrNull(form.textEn),
    };
    setSaving(true);
    setSaveError(null);
    try {
      const saved =
        selectedId && selectedId !== 'new'
          ? await aacCardsApi.update(selectedId, payload)
          : await aacCardsApi.create(payload);
      await reload();
      select(saved);
      setToast('Сохранено');
    } catch (err) {
      setSaveError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const list = cards
    .filter((c) =>
      categoryFilter === 'all'
        ? true
        : categoryFilter === 'core'
          ? c.isCore
          : c.categoryId === categoryFilter,
    )
    .sort((a, b) => a.order - b.order);

  return (
    <>
      <div className="page-head">
        <h1>AAC-карточки</h1>
        <Link className="btn secondary" to="/aac/categories" style={{ lineHeight: '44px', textDecoration: 'none' }}>
          Категории
        </Link>
        <button
          className="btn"
          type="button"
          disabled={categories.length === 0}
          onClick={() => select('new')}
        >
          + Новая карточка
        </button>
      </div>
      {error ? <Banner kind="error">{error}</Banner> : null}
      <div className="chips" role="group" aria-label="Категория">
        <button
          type="button"
          className={`chip${categoryFilter === 'all' ? ' on' : ''}`}
          onClick={() => setCategoryFilter('all')}
        >
          Все · {cards.length}
        </button>
        <button
          type="button"
          className={`chip${categoryFilter === 'core' ? ' on' : ''}`}
          onClick={() => setCategoryFilter('core')}
        >
          Ядро · {cards.filter((c) => c.isCore).length}
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`chip${categoryFilter === c.id ? ' on' : ''}`}
            onClick={() => setCategoryFilter(c.id)}
          >
            {displayName(c, 'name')} · {c._count?.cards ?? 0}
          </button>
        ))}
      </div>
      <div className={`split${selectedId ? '' : ' solo'}`}>
        <div className="card list-pane">
          {loading && !data ? <Loading /> : null}
          {data && list.length === 0 ? <div className="empty">Карточек нет.</div> : null}
          <div className="card-grid">
            {list.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`tile${c.id === selectedId ? ' on' : ''}`}
                onClick={() => select(c)}
              >
                <img src={c.imageUrl} alt="" loading="lazy" />
                <span className="row-title">{displayName(c, 'text', 'Без слова')}</span>
                <span className="actions" style={{ gap: 4 }}>
                  {c.isCore ? <span className="badge core">ядро</span> : null}
                  <LangBadges missing={missingLangs(c, ['text'])} />
                </span>
              </button>
            ))}
          </div>
        </div>
        {selectedId ? (
          <form className="card form-pane" onSubmit={(e) => void save(e)} noValidate>
            <h2>{selectedId === 'new' ? 'Новая карточка' : form.textRu || 'Карточка'}</h2>
            {saveError ? <Banner kind="error">{saveError}</Banner> : null}
            <ImageField
              label="Картинка"
              value={form.imageUrl}
              error={errors.imageUrl}
              onChange={(url) => set('imageUrl', url)}
            />
            <div className="grid-2">
              {LANGS.map((lang) => (
                <Field
                  key={lang}
                  label={`Слово ${LANG_LABELS[lang]}`}
                  error={errors[`text${lang}`]}
                >
                  <input
                    value={form[`text${lang}`]}
                    onChange={(e) => set(`text${lang}`, e.target.value)}
                  />
                </Field>
              ))}
            </div>
            <span className="field-hint">
              Пустое слово: приложение покажет и произнесёт его на другом языке.
            </span>
            <div className="grid-2">
              <Field label="Категория" error={errors.categoryId}>
                <select value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {displayName(c, 'name')}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Порядок" error={errors.order}>
                <input
                  inputMode="numeric"
                  value={form.order}
                  onChange={(e) => set('order', e.target.value)}
                />
              </Field>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={form.isCore}
                onChange={(e) => set('isCore', e.target.checked)}
              />
              Базовое слово: всегда видно в карусели на доске
            </label>
            <div className="actions">
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Сохраняю…' : 'Сохранить'}
              </button>
              <button className="btn secondary" type="button" onClick={() => setSelectedId(null)}>
                Закрыть
              </button>
              <span className="spacer" />
              {selectedId !== 'new' ? (
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => del.ask(selectedId, () => aacCardsApi.remove(selectedId))}
                >
                  Удалить
                </button>
              ) : null}
            </div>
          </form>
        ) : null}
      </div>
      {del.open ? (
        <ConfirmDelete
          what="карточку"
          detail="Она пропадёт с доски в приложении. Это нельзя отменить."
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
