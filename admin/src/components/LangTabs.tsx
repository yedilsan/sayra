import { LANG_LABELS, LANGS, type LangSuffix } from '../lib/langs';

export function LangTabs({
  value,
  onChange,
  missing,
}: {
  value: LangSuffix;
  onChange: (lang: LangSuffix) => void;
  /** Languages without text get a small dot. */
  missing: LangSuffix[];
}) {
  return (
    <div className="tabs" role="tablist" aria-label="Язык">
      {LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          role="tab"
          aria-selected={lang === value}
          className={`tab${lang === value ? ' on' : ''}`}
          onClick={() => onChange(lang)}
        >
          {LANG_LABELS[lang]}
          {missing.includes(lang) ? (
            <span className="dot" aria-label="нет текста" />
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function LangBadges({ missing }: { missing: LangSuffix[] }) {
  return (
    <span className="badges">
      {LANGS.map((lang) => (
        <span
          key={lang}
          className={`badge${missing.includes(lang) ? ' off' : ''}`}
          title={missing.includes(lang) ? 'Перевода нет' : 'Перевод есть'}
        >
          {LANG_LABELS[lang]}
        </span>
      ))}
    </span>
  );
}
