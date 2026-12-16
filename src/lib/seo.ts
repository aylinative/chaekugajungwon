// 검색엔진·AI 답변용 정보 (2026.12.16 운영자 — SEO 1번 묶음)
// - 페이지 설명(description): 실제 정보(시기·기록 수·아이 반응·주제)를 넣어 검색 결과·AI가 인용하기 좋게
// - 구조화 데이터(JSON-LD): '이 책 = 그림책, 대상 연령, 양육자 기록'을 기계가 읽는 형식으로
// ⚠️ 남에게 보이지 않는 정보(나만 보기 일기·아이 나이 등)는 절대 넣지 말 것 — 화면에 공개된 것만.
import { AGE_LABEL_FULL, RECOMMEND_GROUPS } from '@/lib/groups'
import { REACTION_BY_VALUE } from '@/lib/reactions'

export const SITE_NAME = '책육아정원'

// 시기 → 대상 나이(년, schema.org PeopleAudience는 년 단위 숫자). 어른은 나이 대신 audienceType
const AGE_YEARS: Record<string, { min: number; max?: number }> = {
  씨앗: { min: 0, max: 0.9 },
  새싹: { min: 1, max: 1.5 },
  꽃잎: { min: 1.6, max: 2.5 },
  열매: { min: 2.6, max: 3.9 },
  나무: { min: 4 },
}

// <script> 안에 넣어도 태그가 깨지지 않게 '<'를 이스케이프
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

// 가장 많이 고른 아이 반응(동점이면 높은 쪽)
export function topReaction(reactions: number[]): string | null {
  if (reactions.length === 0) return null
  const freq = new Map<number, number>()
  reactions.forEach((r) => freq.set(r, (freq.get(r) ?? 0) + 1))
  const best = [...freq.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]
  return REACTION_BY_VALUE[best]?.label ?? null
}

interface BookSeoInput {
  title: string
  author: string | null
  label: string | null // 대표 시기(한글 라벨)
  recordCount: number
  peopleCount: number
  reactions: number[]
  topics: string[]
}

// 예: "달님 안녕(하야시 아키코) — 씨앗(0~11개월) 그림책. 양육자 3명의 책육아 기록 4개, 아이 반응 '자꾸 꺼내봐요'. 주제 #잠자리 #달"
export function bookDescription(b: BookSeoInput): string {
  const who = b.author ? `${b.title}(${b.author.split(',')[0].trim()})` : b.title
  const period = b.label ? `${b.label}(${AGE_LABEL_FULL[b.label] ?? ''}) 그림책` : '그림책'
  const parts = [`${who} — ${period}.`]
  if (b.recordCount > 0) {
    const reaction = topReaction(b.reactions)
    parts.push(
      `양육자 ${b.peopleCount}명의 책육아 기록 ${b.recordCount}개${reaction ? `, 아이 반응 '${reaction}'` : ''}.`
    )
  } else {
    parts.push('아이와 함께 읽고 우리 아이 반응을 첫 기록으로 남겨 보세요.')
  }
  if (b.topics.length > 0) parts.push(`주제 ${b.topics.slice(0, 4).map((t) => `#${t}`).join(' ')}`)
  return clip(parts.join(' '), 160)
}

interface BookJsonLdInput {
  url: string // 절대 주소
  isbn: string
  title: string
  author: string | null
  publisher: string | null
  publishedDate: string | null
  image: string | null
  description: string | null
  labels: string[] // 추천 시기(연령 오름차순)
  topics: string[]
  // ※ 기록(일기)을 Review로 넣지 않음 — 구글은 Review에 별점(reviewRating)을 요구해 서치콘솔에 오류로 잡힘.
  //   일기 글은 페이지 본문에 이미 있어 검색엔진·AI가 읽을 수 있다. (2026.12.16 Codex 지적)
}

export function bookJsonLd(b: BookJsonLdInput) {
  const ages = b.labels.map((l) => AGE_YEARS[l]).filter(Boolean)
  const audience =
    ages.length > 0
      ? {
          '@type': 'PeopleAudience',
          suggestedMinAge: Math.min(...ages.map((a) => a.min)),
          ...(ages.every((a) => a.max != null) ? { suggestedMaxAge: Math.max(...ages.map((a) => a.max!)) } : {}),
          audienceType: b.labels.map((l) => `${l}(${AGE_LABEL_FULL[l] ?? ''})`).join(', '),
        }
      : b.labels.includes('어른')
        ? { '@type': 'PeopleAudience', audienceType: '어른도 함께' }
        : undefined
  return {
    '@context': 'https://schema.org',
    '@type': 'Book',
    '@id': `${b.url}#book`,
    name: b.title,
    url: b.url,
    inLanguage: 'ko',
    genre: '그림책',
    ...(/^\d{13}$/.test(b.isbn) ? { isbn: b.isbn } : {}),
    ...(b.author ? { author: b.author.split(',').map((n) => ({ '@type': 'Person', name: n.trim() })) } : {}),
    ...(b.publisher ? { publisher: { '@type': 'Organization', name: b.publisher } } : {}),
    ...(b.publishedDate ? { datePublished: b.publishedDate } : {}),
    ...(b.image ? { image: b.image } : {}),
    ...(b.description ? { description: clip(b.description, 300) } : {}),
    ...(audience ? { audience } : {}),
    ...(b.topics.length > 0 ? { keywords: b.topics.join(', ') } : {}),
  }
}

// 시기별 페이지 설명 — 시기마다 다르게(예전엔 사이트 공통 문구라 검색 결과가 모두 같아 보였음)
export function groupDescription(label: string, bookCount: number): string {
  const age = AGE_LABEL_FULL[label] ?? ''
  const who = label === '어른' ? '어른도 함께' : `${age} 아이와`
  return clip(
    `${who} 읽기 좋은 그림책 ${bookCount}권 — 양육자들의 책육아 기록과 아이 반응·추천 시기·주제로 골라 보는 ${label}(${age}) 그림책 추천 목록. ${SITE_NAME}`,
    160
  )
}

export function groupJsonLd(input: { url: string; label: string; name?: string; books: { url: string; title: string }[] }) {
  const age = AGE_LABEL_FULL[input.label] ?? ''
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: input.name ?? `${input.label}(${age}) 그림책 추천`,
    url: input.url,
    numberOfItems: input.books.length,
    itemListElement: input.books.slice(0, 30).map((b, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: b.url,
      name: b.title,
    })),
  }
}

// llms.txt 등에서 쓰는 시기 목록
export const GROUP_PAGES = RECOMMEND_GROUPS.map((g) => ({
  value: g.value,
  label: g.label,
  age: AGE_LABEL_FULL[g.label] ?? '',
}))

// ---------- 시기 페이지·시기 × 주제 페이지 요약 (SEO 2번 묶음, 2026.12.16) ----------
// 화면 맨 위 요약 문단 — AI 답변이 그대로 인용하기 좋은 한두 문장. 실제 기록에서 나온 사실만.

// 대표 책 제목: 아이 반응이 '자꾸 꺼내봐요'인 기록 책(정렬 순서대로) 먼저, 모자라면 앞에서부터. 큐레이션 책은 뒤로
export function topPickTitles(cards: { title: string; reaction: number; isCurated: boolean }[], n = 3): string[] {
  const recorded = cards.filter((c) => !c.isCurated)
  const loved = recorded.filter((c) => c.reaction >= 3)
  const pool = [...loved, ...recorded.filter((c) => c.reaction < 3), ...cards.filter((c) => c.isCurated)]
  return [...new Set(pool.map((c) => c.title))].slice(0, n)
}

export function groupTopicTitle(label: string, topicName: string): string {
  return `${label}(${AGE_LABEL_FULL[label] ?? ''}) ${topicName} 그림책 추천`
}

export function groupTopicDescription(label: string, topicName: string, count: number, picks: string[]): string {
  const age = AGE_LABEL_FULL[label] ?? ''
  const who = label === '어른' ? '어른도 함께' : `${age} 아이와`
  const pickPart = picks.length > 0 ? ` 많이 꺼내 본 책: ${picks.map((t) => `『${t}』`).join(', ')}.` : ''
  return clip(`${who} 읽기 좋은 ${topicName} 그림책 ${count}권 — 양육자들의 책육아 기록으로 고른 목록.${pickPart} ${SITE_NAME}`, 160)
}
