import { useCallback, useState } from 'react';
import { usersApi } from '../api/endpoints';
import type { AdminUser, Lang } from '../api/types';
import { Banner, Loading } from '../components/ui';
import { formatDate } from '../lib/forms';
import { useLoad } from '../lib/useLoad';

const LANG_NAMES: Record<Lang, string> = {
  RU: 'Русский',
  KZ: 'Казахский',
  JA: 'Японский',
  EN: 'Английский',
};

export function Users() {
  const load = useCallback(() => Promise.all([usersApi.list(), usersApi.stats()]), []);
  const { data, error, loading } = useLoad(load);
  const [users, stats] = data ?? [[], null];
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AdminUser | null>(null);

  const q = query.trim().toLowerCase();
  const list = users.filter(
    (u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
  );

  return (
    <>
      <div className="page-head">
        <h1>Пользователи</h1>
        <span className="pill">Только просмотр</span>
      </div>
      {error ? <Banner kind="error">{error}</Banner> : null}
      <div className="stats">
        <div className="card stat">
          <div className="label">Аккаунтов</div>
          <div className="value">{stats?.users ?? '…'}</div>
        </div>
        <div className="card stat">
          <div className="label">Детей</div>
          <div className="value">{stats?.children ?? '…'}</div>
        </div>
        <div className="card stat">
          <div className="label">Занятий за 7 дней</div>
          <div className="value">{stats?.exerciseSessionsLastWeek ?? '…'}</div>
        </div>
      </div>
      <div className="split">
        <div className="card table-wrap" style={{ flex: '999 1 520px', minWidth: 0 }}>
          <div style={{ padding: 12 }}>
            <label className="field">
              <span className="visually-hidden">Поиск</span>
              <input
                type="search"
                placeholder="Имя или email"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>
          {loading && !data ? <Loading /> : null}
          <table className="data">
            <thead>
              <tr>
                <th>Имя и email</th>
                <th>Язык</th>
                <th>Детей</th>
                <th>Роль</th>
                <th>Создан</th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => (
                <tr
                  key={u.id}
                  className={`clickable${selected?.id === u.id ? ' on' : ''}`}
                  tabIndex={0}
                  onClick={() => setSelected(u)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelected(u);
                    }
                  }}
                >
                  <td>
                    <div style={{ fontWeight: 700 }}>{u.name}</div>
                    <div className="row-sub">{u.email}</div>
                  </td>
                  <td>{u.language}</td>
                  <td>{u.children.length}</td>
                  <td>
                    <span className={`badge ${u.role === 'ADMIN' ? 'admin' : 'user'}`}>
                      {u.role === 'ADMIN' ? 'админ' : 'родитель'}
                    </span>
                  </td>
                  <td className="row-sub" style={{ whiteSpace: 'nowrap' }}>
                    {formatDate(u.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && list.length === 0 ? <div className="empty">Никого не нашлось.</div> : null}
        </div>
        <div className="card form-pane" style={{ flex: '1 1 300px' }}>
          {selected ? (
            <>
              <h2>{selected.name}</h2>
              <span className="row-sub">
                {selected.email} · {LANG_NAMES[selected.language]} · с {formatDate(selected.createdAt)}
              </span>
              <div className="section-label">Дети</div>
              {selected.children.length === 0 ? (
                <span className="row-sub">Детей не добавлено.</span>
              ) : (
                selected.children.map((child) => (
                  <div key={child.id} className="option">
                    <div className="row-main">
                      <span className="row-title">
                        {child.name}, {child.age} {ageWord(child.age)}
                      </span>
                      <span className="row-sub">
                        Упражнений: {child._count.exerciseSessions} · Произношение:{' '}
                        {child._count.pronunciationSessions}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </>
          ) : (
            <p className="row-sub">Выбери пользователя, чтобы увидеть его детей.</p>
          )}
        </div>
      </div>
    </>
  );
}

export function ageWord(age: number) {
  const mod10 = age % 10;
  const mod100 = age % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'год';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'года';
  }
  return 'лет';
}
