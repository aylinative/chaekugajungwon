// 주제 태그 표시·필터 규칙 (서버·클라이언트 공용 — 서버 전용 API import 금지)
// docs/taxonomy/work_order_part3.md Step 1 '필터 규칙' + Step 3 '표시', DECISIONS 9장

// 필터·표시에 쓰는 태그 1개 (숨김 태그 포함)
export interface FilterTag {
  id: string
  slug: string
  name: string
  level: 'topic' | 'detail'
  parent: string | null // 세부일 때 상위 주제 slug
  category: string // 큰 분류
  sortOrder: number
  isActive: boolean
}

// 2026.12.04 운영자: 주제 여러 개 고르기(조합 찾기) — tags에 고른 주제·세부 slug(고른 순서).
//   고른 주제·세부를 '모두' 가진 책만(책 단위 — 카드 tagSlugs = 그 책 기록들의 주제 합). 같은 주제의 세부끼리도 '모두'.
//   tags가 비어 있고 cat만 있으면 예전처럼 큰 분류 전체. cat은 tags가 있을 때는 '지금 펼친 분류 탭'일 뿐.
export interface TopicFilterValue {
  cat?: string // 큰 분류
  tags?: string[] // 고른 주제 또는 세부 slug (옛 ?tag=태그이름도 parseTopicTags로 받음)
}

type ParamValue = string | string[] | null | undefined
const asList = (v: ParamValue) => (Array.isArray(v) ? v : v ? [v] : [])

// 주소 값 → 고른 slug 목록. ?tags=a,b (새) + ?tag=a (옛 링크) 모두 받음, 같은 이름이 반복돼도(배열) 받음, 중복 제거
export function parseTopicTags(tags?: ParamValue, tag?: ParamValue): string[] {
  const list = [...asList(tags).flatMap((x) => x.split(',')), ...asList(tag)].map((x) => x.trim()).filter(Boolean)
  return [...new Set(list)]
}

// 주소의 큰 분류 값 — 반복되면 첫 번째
export const firstParam = (v: ParamValue): string | undefined => asList(v)[0] || undefined

// slug(또는 옛 링크의 태그 이름) → 태그
export function findTag(slugOrName: string, tags: FilterTag[]): FilterTag | undefined {
  return tags.find((x) => x.slug === slugOrName) ?? tags.find((x) => x.name === slugOrName)
}

// 보여줄 태그 이름: 세부가 있으면 세부 이름만(같은 기록·책에 그 주제가 함께 있으면 주제는 생략).
// 숨김 태그(개편 전)도 그대로 보여줌. 입력 순서 유지.
export function displayNames(slugs: string[], bySlug: Map<string, FilterTag>): string[] {
  const parentsWithDetail = new Set(
    slugs.map((s) => bySlug.get(s)).filter((t) => t?.level === 'detail' && t.parent).map((t) => t!.parent!)
  )
  const out: string[] = []
  for (const s of slugs) {
    const t = bySlug.get(s)
    if (!t) continue
    if (t.level === 'topic' && parentsWithDetail.has(t.slug)) continue
    if (!out.includes(t.name)) out.push(t.name)
  }
  return out
}

// 필터에 걸리는 태그 slug 집합
// - 세부: 그 세부만
// - 주제: 그 주제 + 그 주제의 세부 (개편 전 '과일'처럼 세부만 달린 기록도 '음식'에서 보이게)
// - 큰 분류: 그 큰 분류에 연결된 모든 태그 (숨김 포함 — 개편 전 '동물'이 '동물' 큰 분류에서 계속 보이게)
// (주제 하나 — 검색 '주제로 찾은 책' 등)
export function matchingSlugs(filter: { cat?: string; tag?: string }, tags: FilterTag[]): Set<string> | null {
  if (filter.tag) {
    // 옛 링크(?tag=태그이름)도 받음
    const t = tags.find((x) => x.slug === filter.tag) ?? tags.find((x) => x.name === filter.tag)
    if (!t) return new Set()
    if (t.level === 'detail' || !t.isActive) return new Set([t.slug])
    return new Set([t.slug, ...tags.filter((x) => x.parent === t.slug).map((x) => x.slug)])
  }
  if (filter.cat) return new Set(tags.filter((x) => x.category === filter.cat).map((x) => x.slug))
  return null // 필터 없음
}

export function passesFilter(cardSlugs: string[], match: Set<string> | null): boolean {
  return !match || cardSlugs.some((s) => match.has(s))
}

// 여러 개 고르기: 고른 주제마다 '걸리는 slug 묶음' 하나 — 책은 모든 묶음에 하나씩은 걸려야 통과(passesAll).
// - 주제: 주제 + 그 세부 / 세부: 그 세부(같은 주제의 세부를 여러 개 고르면 모두 가진 책) / 숨김(개편 전) 태그: 그 태그만
// - 고른 게 없고 큰 분류만: 그 분류 전체 묶음 하나 / 아무것도 없음: null(필터 없음)
export function matchingGroups(filter: TopicFilterValue, tags: FilterTag[]): Set<string>[] | null {
  const picked = filter.tags ?? []
  if (picked.length === 0) {
    const one = matchingSlugs({ cat: filter.cat }, tags)
    return one ? [one] : null
  }
  // 고른 것마다 묶음 하나 — 세부끼리도 '모두'(2026.12.04 운영자: 같은 주제의 세부도 모두 포함)
  return picked.map((s) => {
    const t = findTag(s, tags)
    if (!t) return new Set<string>() // 없는 태그 — 걸리는 책 없음(예전 한 개 필터와 같음)
    if (t.level === 'detail' || !t.isActive) return new Set([t.slug])
    return new Set([t.slug, ...tags.filter((x) => x.parent === t.slug).map((x) => x.slug)])
  })
}

export function passesAll(cardSlugs: string[], groups: Set<string>[] | null): boolean {
  return !groups || groups.every((g) => cardSlugs.some((s) => g.has(s)))
}

// 2026.12.05 운영자: 주제를 하나 이상 고른 뒤에는 '지금 걸린 책에 붙은 주제'만 더 고를 수 있게.
// 걸린 책들의 태그 slug 합 + 세부가 붙은 책이면 그 상위 주제도(주제 필터는 주제+세부를 같이 잡으므로).
export function availableSlugs(cards: { tagSlugs: string[] }[], tags: FilterTag[]): string[] {
  const bySlug = new Map(tags.map((t) => [t.slug, t]))
  const out = new Set<string>()
  for (const c of cards)
    for (const s of c.tagSlugs) {
      out.add(s)
      const parent = bySlug.get(s)?.parent
      if (parent) out.add(parent)
    }
  return [...out]
}
