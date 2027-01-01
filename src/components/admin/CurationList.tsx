'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import BookCover from '@/components/BookCover'
import TopicChip from '@/components/record/TopicChip'
import TopicSheet from '@/components/record/TopicSheet'
import { GROUP_LABELS_ORDERED, LABEL_TO_EMOJI, sortGroupLabelsByAge } from '@/lib/groups'
import { densityHint } from '@/lib/density'
import { indexTags, removeDetail, summaryChips, toggleDetailInBox, toggleTopic, type TaxonomyData, type TopicPick } from '@/lib/topics'

// 운영자 큐레이션 책 목록 — 책마다 [수정](펼침: 추천 시기·글밥량·주제) [삭제](큐레이션에서 빼기) (2027.01.01, data 탭 요청)
// 수정·삭제는 보조 버튼(선·회색 / 삭제는 붉은 글자), 저장만 올리브(14.7). 주제 고르기는 기록하기와 같은 전체 주제 시트(TopicSheet).
export interface CurationItem {
  id: string
  bookKey: string
  title: string
  cover: string | null
  groups: string[] // 한글 라벨
  density: number | null
  topicSlugs: string[] // 운영자 주제(book_topics added_by_role='operator')
  topicNames: string[] // 표시용(세부가 있으면 세부만)
}

type Draft = { groups: string[]; density: number | null; picks: TopicPick[] }

export default function CurationList({ items: initial, totalCurated }: { items: CurationItem[]; totalCurated: number }) {
  const [items, setItems] = useState(initial)
  const [removed, setRemoved] = useState(0) // 이 화면에서 큐레이션에서 뺀 수 — 머리글 숫자를 같이 맞춤
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [taxonomy, setTaxonomy] = useState<TaxonomyData | null>(null)
  const [taxonomyFailed, setTaxonomyFailed] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null) // 저장·삭제 중인 책 id
  const [error, setError] = useState<{ id: string; text: string } | null>(null)
  const idx = useMemo(() => (taxonomy ? indexTags(taxonomy.tags) : null), [taxonomy])

  const loadTaxonomy = () => {
    if (taxonomy) return
    fetch('/api/topics')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: TaxonomyData | null) => (d && Array.isArray(d.tags) ? setTaxonomy(d) : setTaxonomyFailed(true)))
      .catch(() => setTaxonomyFailed(true))
  }

  const startEdit = (it: CurationItem) => {
    loadTaxonomy()
    setError(null)
    setEditingId(it.id)
    setDraft({ groups: it.groups, density: it.density, picks: it.topicSlugs.map((slug) => ({ slug, source: 'existing' })) })
  }
  const cancelEdit = () => {
    setEditingId(null)
    setDraft(null)
    setSheetOpen(false)
  }

  // 표시 이름: 세부가 있으면 세부만(목록·책 페이지와 같은 규칙)
  const namesOf = (slugs: string[]) => {
    if (!idx) return null
    const tags = slugs.map((s) => idx.bySlug.get(s)).filter((t): t is NonNullable<typeof t> => Boolean(t))
    const parentsWithDetail = new Set(tags.filter((t) => t.level === 'detail').map((t) => t.parent))
    return tags.filter((t) => !parentsWithDetail.has(t.slug)).map((t) => t.name)
  }

  const save = async (it: CurationItem) => {
    if (!draft) return
    if (draft.groups.length === 0) {
      setError({ id: it.id, text: '추천 시기를 하나 이상 골라주세요. 시기가 없으면 홈에 안 나와요.' })
      return
    }
    setBusy(it.id)
    setError(null)
    try {
      const res = await fetch(`/api/curation/${it.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groups: draft.groups, density: draft.density, tags: draft.picks.map((p) => p.slug) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || '저장에 실패했어요.')
      // 서버가 최종 주제를 못 돌려주면(조회 실패) 보낸 목록을 그대로 — 숨긴 주제가 있던 책은 그 slug가 taxonomy에 없어 이름만 안 보일 뿐 서버 행은 그대로
      const slugs: string[] = Array.isArray(data.tags) ? data.tags : draft.picks.map((p) => p.slug)
      setItems((list) =>
        list.map((x) =>
          x.id === it.id
            ? { ...x, groups: data.groups ?? draft.groups, density: data.density ?? null, topicSlugs: slugs, topicNames: namesOf(slugs) ?? x.topicNames }
            : x
        )
      )
      // 저장을 시작한 책의 편집만 닫는다(저장 중엔 다른 책 [수정]을 막아 두지만 이중 안전)
      setEditingId((cur) => (cur === it.id ? null : cur))
      setDraft((d) => (editingId === it.id ? null : d))
      setSheetOpen(false)
    } catch (e) {
      setError({ id: it.id, text: e instanceof Error ? e.message : '저장에 실패했어요.' })
    } finally {
      setBusy(null)
    }
  }

  const remove = async (it: CurationItem) => {
    if (!window.confirm(`‘${it.title}’을 큐레이션에서 뺄까요? 책 정보와 기록은 그대로 남아요.`)) return
    setBusy(it.id)
    setError(null)
    try {
      const res = await fetch(`/api/curation/${it.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || '큐레이션에서 빼지 못했어요.')
      setItems((list) => list.filter((x) => x.id !== it.id))
      setRemoved((n) => n + 1)
      if (editingId === it.id) cancelEdit()
    } catch (e) {
      setError({ id: it.id, text: e instanceof Error ? e.message : '큐레이션에서 빼지 못했어요.' })
    } finally {
      setBusy(null)
    }
  }

  const header = (
    <div className="text-sm text-text/70">
      아직 기록 없는 큐레이션 책 <b className="text-text">{items.length}</b>권
      <span className="text-text/45"> · 전체 큐레이션 {totalCurated - removed}권</span>
      <p className="mt-1 text-xs text-text/45">기록이 생긴 책은 이 목록에서 빠져요(큐레이션 정보는 그대로). 등록순.</p>
    </div>
  )
  if (items.length === 0) {
    return (
      <>
        {header}
        <p className="py-10 text-center text-sm text-text/50">기록 없는 큐레이션 책이 없어요.</p>
      </>
    )
  }

  return (
    <>
    {header}
    <ul className="divide-y divide-black/5 rounded-2xl bg-surface shadow-sm">
      {items.map((it) => {
        const key = encodeURIComponent(it.bookKey)
        const editing = editingId === it.id && draft
        const topicCount = draft && idx ? draft.picks.filter((p) => idx.bySlug.get(p.slug)?.level === 'topic').length : draft?.picks.length ?? 0
        return (
          <li key={it.id} className="px-3 py-3">
            <div className="flex gap-3">
              <Link href={`/book/${key}`} className="shrink-0">
                <BookCover src={it.cover} title={it.title} size="sm" className="h-[72px] w-12 rounded" />
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/book/${key}`} className="line-clamp-2 text-sm font-medium text-text">
                  {it.title}
                </Link>
                {!editing && (
                  <>
                    <p className="mt-0.5 text-xs text-text/60">
                      {it.groups.length > 0 ? sortGroupLabelsByAge(it.groups).map((g) => `${LABEL_TO_EMOJI[g] ?? ''}${g}`).join(' ') : '시기 없음'}
                      {it.density !== null && <span className="text-text/45"> · 글밥 {densityHint(it.density)}</span>}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-text/45">
                      {it.topicNames.length > 0 ? it.topicNames.map((t) => `#${t}`).join(' ') : '주제 없음'}
                    </p>
                  </>
                )}
                <div className="mt-1.5 flex items-center gap-2 text-xs">
                  <Link href={`/recommend/create?book=${key}`} className="rounded-full border border-main/40 px-2.5 py-1 text-main">
                    기록 남기기
                  </Link>
                  <span className="flex-1" />
                  {!editing && (
                    <>
                      {/* 저장·삭제가 진행 중이면 다른 책도 잠깐 막는다(끝난 뒤 닫기 처리가 다른 책 편집을 건드리지 않게) */}
                      <button
                        type="button"
                        onClick={() => startEdit(it)}
                        disabled={busy !== null}
                        className="rounded-full border border-text/20 px-2.5 py-1 text-text/70 disabled:opacity-50"
                      >
                        수정
                      </button>
                      <button type="button" onClick={() => remove(it)} disabled={busy !== null} className="px-1.5 py-1 text-red-600 disabled:opacity-50">
                        {busy === it.id ? '…' : '삭제'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {editing && (
              <div className="mt-3 space-y-4 rounded-xl bg-surface-muted/60 p-3">
                {/* 추천 시기 — 다중, 1개 이상 */}
                <div>
                  <p className="mb-1.5 text-xs font-medium text-text/70">추천 시기 (1개 이상)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {GROUP_LABELS_ORDERED.map((g) => {
                      const on = draft.groups.includes(g)
                      return (
                        <button
                          key={g}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setDraft((d) => d && { ...d, groups: on ? d.groups.filter((x) => x !== g) : sortGroupLabelsByAge([...d.groups, g]) })
                          }
                          className={`h-9 rounded-full px-3 text-[13px] ${on ? 'bg-main font-medium text-white' : 'bg-surface text-text/75'}`}
                        >
                          {LABEL_TO_EMOJI[g] ?? ''} {g}
                        </button>
                      )
                    })}
                  </div>
                  {draft.groups.length === 0 && <p className="mt-1 text-xs text-red-600">시기가 없으면 홈에 안 나와요 — 하나 이상 골라주세요.</p>}
                </div>

                {/* 글밥량 — 0~5 또는 비움 */}
                <div>
                  <p className="mb-1.5 text-xs font-medium text-text/70">글밥량 (선택)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 1, 2, 3, 4, 5].map((lv) => {
                      const on = draft.density === lv
                      return (
                        <button
                          key={lv}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setDraft((d) => d && { ...d, density: lv })}
                          className={`h-9 rounded-full px-3 text-[13px] ${on ? 'bg-point font-medium text-white' : 'bg-surface text-text/75'}`}
                        >
                          {densityHint(lv)}
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      onClick={() => setDraft((d) => d && { ...d, density: null })}
                      className={`h-9 rounded-full px-3 text-[13px] ${draft.density === null ? 'border border-text/30 text-text' : 'text-text/50 underline underline-offset-2'}`}
                    >
                      비우기
                    </button>
                  </div>
                </div>

                {/* 주제 — 기록하기와 같은 전체 주제 시트에서 추가·빼기 */}
                <div>
                  <p className="mb-1.5 text-xs font-medium text-text/70">주제</p>
                  {!idx ? (
                    <p className="text-xs text-text/50">{taxonomyFailed ? '주제 목록을 불러오지 못했어요. 새로고침해 주세요.' : '주제 목록 불러오는 중…'}</p>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {summaryChips(draft.picks, idx).map((c) => (
                          <TopicChip
                            key={c.key}
                            topic={c.topic.name}
                            detail={c.detail?.name ?? null}
                            selected
                            ariaLabel={`${c.detail?.name ?? c.topic.name} 빼기`}
                            onClick={() =>
                              setDraft(
                                (d) =>
                                  d && { ...d, picks: c.detail ? removeDetail(d.picks, idx, c.detail.slug) : toggleTopic(d.picks, idx, c.topic.slug, 'all') }
                              )
                            }
                          />
                        ))}
                        <button
                          type="button"
                          onClick={() => setSheetOpen(true)}
                          className="h-9 rounded-full border border-dashed border-text/30 px-3 text-[13px] text-text/70"
                        >
                          + 주제 고르기
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-text/45">칩을 누르면 빠져요. 세부를 고르면 상위 주제도 함께 저장돼요.</p>
                      {topicCount === 0 && (
                        <p className="mt-1 text-xs text-point">주제가 없으면 홈에 안 나와요(운영자 주제 1개 이상 조건). 그래도 저장은 돼요.</p>
                      )}
                    </>
                  )}
                </div>

                {error?.id === it.id && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error.text}</p>}
                <div className="flex items-center justify-end gap-2">
                  <button type="button" onClick={cancelEdit} className="rounded-full px-3 py-1.5 text-xs text-text/60">
                    취소
                  </button>
                  <button
                    type="button"
                    onClick={() => save(it)}
                    disabled={busy === it.id || draft.groups.length === 0}
                    className="rounded-full bg-main px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {busy === it.id ? '저장 중…' : '저장'}
                  </button>
                </div>

                {sheetOpen && taxonomy && idx && (
                  <TopicSheet
                    tags={taxonomy.tags}
                    idx={idx}
                    picks={draft.picks}
                    onToggleTopic={(slug) => setDraft((d) => d && { ...d, picks: toggleTopic(d.picks, idx, slug, 'all') })}
                    onToggleDetail={(slug) => setDraft((d) => d && { ...d, picks: toggleDetailInBox(d.picks, idx, slug, 'all') })}
                    bookKey={it.bookKey}
                    onClose={() => setSheetOpen(false)}
                  />
                )}
              </div>
            )}
            {!editing && error?.id === it.id && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error.text}</p>}
          </li>
        )
      })}
    </ul>
    </>
  )
}
