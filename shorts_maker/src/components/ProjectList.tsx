'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CATEGORIES, CATEGORY_LABEL, type Category, type Project } from '@/lib/domain'
import { api, useAction, type Status } from '@/lib/client/api'
import { Settings } from './Settings'

type Item = Pick<Project, 'id' | 'title' | 'category' | 'updatedAt'>

export function ProjectList() {
  const router = useRouter()
  const [items, setItems] = useState<Item[] | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<Category>('issue')
  const act = useAction()
  const load = useCallback(async () => setItems(await api<Item[]>('/api/projects')), [])
  const { run } = act
  useEffect(() => {
    void run('load', load)
    api<Status>('/api/status').then(setStatus, () => {})
  }, [load, run])

  const create = (e: FormEvent) => {
    e.preventDefault()
    void run('create', async () => {
      const name = title.trim() || `${CATEGORY_LABEL[category]} ${new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}`
      const p = await api<Project>('/api/projects', 'POST', { title: name, category })
      router.push(`/p/${p.id}`)
    })
  }
  const remove = (p: Item) => {
    if (!confirm(`"${p.title.trim() || '제목 없음'}"과 만든 영상을 모두 지울까요? 되돌릴 수 없습니다.`)) return
    void run('delete', async () => { await api(`/api/projects/${p.id}`, 'DELETE'); await load() })
  }

  return (
    <main className="home">
      <section className="home-start mat-grid">
        <h1>오늘은 어떤<br />쇼츠를 만들까요?</h1>
        <form onSubmit={create}>
          <div className="stack" role="group" aria-label="카테고리">
            <h3>카테고리</h3>
            <div className="choices">
              {CATEGORIES.map(c => (
                <button key={c} type="button" className="choice" aria-pressed={category === c} onClick={() => setCategory(c)}>
                  {c === 'etc' ? '직접 입력' : CATEGORY_LABEL[c]}
                </button>
              ))}
            </div>
          </div>
          <label className="field">이름
            <input type="text" value={title} maxLength={200} onChange={e => setTitle(e.target.value)} placeholder="비워 두면 날짜로 정합니다" />
          </label>
          <button className="btn main big" disabled={act.busy === 'create'}>새 쇼츠 만들기</button>
          {act.error && <p className="note stop" role="alert">{act.error}</p>}
        </form>
      </section>
      <div className="home-list">
        <section className="stack">
          <h2>만들던 쇼츠</h2>
          {items?.length === 0 && <p className="muted">아직 없습니다. 카테고리를 고르고 첫 쇼츠를 만들어 보세요.</p>}
          {!!items?.length && (
            <ul className="slips">
              {items.map(p => (
                <li key={p.id} className="slip">
                  <span className="cat">{CATEGORY_LABEL[p.category]}</span>
                  <Link href={`/p/${p.id}`}>{p.title.trim() || '제목 없음'}</Link>
                  <span className="muted small">{new Date(p.updatedAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  <button className="btn quiet" onClick={() => remove(p)} aria-label={`${p.title.trim() || '제목 없음'} 지우기`}>지우기</button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <Settings status={status} />
      </div>
    </main>
  )
}
