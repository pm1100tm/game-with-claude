import { expect, test } from 'vitest'
import { canExport, narrationHash, needsFactCheck, type Category } from '@/lib/domain'
import { ConflictError, createProject, deleteProject, getProject, listProjects, saveProject } from '@/lib/projects'
import { memDb, scene, withScenes } from './helpers'

const make = (category: Category = 'issue') => {
  const db = memDb()
  return { db, p: createProject(db, { title: 't', category }) }
}

test('새 프로젝트의 기본값은 25초, 장면 없음', () => {
  const { p } = make()
  expect(p).toMatchObject({ targetSec: 25, scenes: [], revision: 1, factCheck: null })
})

test('오래된 revision 저장은 ConflictError이고 앞선 수정이 남는다', () => {
  const { db, p } = make()
  saveProject(db, { ...p, title: '첫 탭' })
  expect(() => saveProject(db, { ...p, title: '둘째 탭' })).toThrow(ConflictError)
  expect(getProject(db, p.id)!.title).toBe('첫 탭')
})

test('AI 장면은 user로 되돌릴 수 없다', () => {
  const { db, p } = make()
  const s = scene({ origin: 'ai' })
  const saved = saveProject(db, withScenes(p, [s]))
  const again = saveProject(db, withScenes(saved, [{ ...s, text: '고친 문장', origin: 'user' }]))
  expect(again.scenes[0]).toMatchObject({ origin: 'ai', text: '고친 문장' })
})

test('user 장면은 ai로 올릴 수 있다', () => {
  const { db, p } = make()
  const s = scene()
  const saved = saveProject(db, withScenes(p, [s]))
  expect(saveProject(db, withScenes(saved, [{ ...s, origin: 'ai' }])).scenes[0].origin).toBe('ai')
})

test('문장을 고치면 사실 확인이 풀린다', () => {
  const { p } = make()
  const ai = withScenes(p, [scene({ origin: 'ai' })])
  const checked = { ...ai, factCheck: narrationHash(ai) }
  expect(canExport(ai)).toBe(false)
  expect(canExport(checked)).toBe(true)
  expect(canExport(withScenes(checked, [{ ...checked.scenes[0], text: '바뀐 문장' }]))).toBe(false)
})

test('배경만 바꾸면 사실 확인이 유지된다', () => {
  const { p } = make()
  const ai = withScenes(p, [scene({ origin: 'ai' })])
  const checked = { ...ai, factCheck: narrationHash(ai) }
  const bg = { kind: 'stock' as const, query: 'city', pick: null }
  expect(canExport(withScenes(checked, [{ ...checked.scenes[0], background: bg }]))).toBe(true)
})

test('유머와 직접 쓴 대본은 사실 확인이 필요 없다', () => {
  expect(needsFactCheck(withScenes(make('humor').p, [scene({ origin: 'ai' })]))).toBe(false)
  expect(needsFactCheck(withScenes(make('politics').p, [scene()]))).toBe(false)
})

test('기타 주제의 AI 대본은 사실 확인이 필요하다', () => {
  expect(needsFactCheck(withScenes(make('etc').p, [scene({ origin: 'ai' })]))).toBe(true)
})

test('직접 쓴 문장은 저장 후 글자 그대로다', () => {
  const { db, p } = make()
  const text = '  앞 공백, <b>&"\' 🎉 끝  '
  saveProject(db, withScenes(p, [scene({ text })]))
  expect(getProject(db, p.id)!.scenes[0].text).toBe(text)
})

test('장면 11개는 저장할 수 없다', () => {
  const { db, p } = make()
  expect(() => saveProject(db, withScenes(p, Array.from({ length: 11 }, () => scene())))).toThrow()
})

test('목록은 최근 수정 순, 삭제하면 사라진다', () => {
  const { db, p } = make()
  const b = createProject(db, { title: 'b', category: 'humor' })
  saveProject(db, { ...p, title: 'a2' })
  expect(listProjects(db).map(x => x.title)).toEqual(['a2', 'b'])
  deleteProject(db, b.id)
  expect(listProjects(db)).toHaveLength(1)
})
