// 홈 피드 시기 섹션별 정렬 전환 (CLAUDE.md 6.2)
// - 해당 시기의 누적 기록 수 < 임계값 → (최근 3일 기록 먼저) + 나머지는 매일 랜덤
//   (초기에는 추천 수가 대부분 0이라 0끼리 최신순으로 고정하면 며칠씩 같은 순서 = '멈춘 서비스'처럼 보임.
//    새 기록은 계속 위에 노출해 작성자 이탈을 막되, 오래된 다수는 매일 순서를 섞어 생동감을 준다.)
// - 임계값 이상 → 그 시기 추천 수 → 대표 반응 → 매일 랜덤(동점 tie-break)
//   (2026.12.23 운영자: 책 전체 추천 수로 정렬하니 씨앗·새싹·꽃잎·열매 맨 앞이 모두 같은 3권 → 그 시기에 추천한 수로.
//    시기를 안 주면(옛 호출) 책 전체 추천 수)
// 6개 섹션이 서로 다른 정렬 상태일 수 있다. 통일하려 하지 말 것.
// - 큐레이션 책(기록 없이 운영자가 등록, 2026.12.08)은 섹션마다 기록 있는 책 뒤에, 큐레이션끼리는 매일 랜덤.
//   기록이 생기면 뷰가 큐레이션 표시를 떼서 자동으로 위 규칙으로 돌아간다.
export const RANKING_SWITCH_THRESHOLD = 5

// 새 기록으로 간주해 상단 노출을 보장하는 기간(최신순 유지) — 이후엔 매일 랜덤 풀로 편입.
const RECENT_MS = 3 * 24 * 60 * 60 * 1000

interface Rankable {
  bookId: string
  recommendUserCount: number
  groupRecommendCounts?: Record<string, number>
  reaction: number
  latestCreatedAt: string
  isCurated?: boolean
}

// 날짜(KST) 시드 — 하루 안에선 같은 순서(요청마다 안 흔들림), 자정(KST)마다 갱신.
export function kstDateSeed(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

// FNV-1a 해시 — 시드+bookId로 책마다 하루 고정 의사난수. 동점 tie-break에 사용.
function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function sortByGroupRanking<T extends Rankable>(
  cards: T[],
  groupRecordCount: number,
  groupLabel?: string
): T[] {
  const seed = kstDateSeed()
  const dailyShuffle = (a: T, b: T) => hash(seed + a.bookId) - hash(seed + b.bookId)
  const now = Date.now()
  const isRecent = (c: T) => now - Date.parse(c.latestCreatedAt) < RECENT_MS

  const curated = cards.filter((c) => c.isCurated).sort(dailyShuffle)
  const recorded = cards.filter((c) => !c.isCurated)
  const recommendOf = (c: T) =>
    groupLabel ? (c.groupRecommendCounts?.[groupLabel] ?? 0) : c.recommendUserCount
  return [...rankRecorded(recorded, groupRecordCount, dailyShuffle, isRecent, recommendOf), ...curated]
}

// 홈 시기 섹션 미리보기 전용(2026.12.10 운영자): 기록 책이 12칸을 다 채워 큐레이션 책이 안 보이던 문제 —
// 정렬된 목록(기록 책 → 큐레이션)에서 every번째 칸마다 큐레이션 책을 하나씩 끼운다(4 → 4·8·12번째).
// 기록 책끼리·큐레이션끼리의 순서는 그대로. 한쪽이 떨어지면 남은 쪽으로 채움. 시기 더보기는 기존대로(기록 책 뒤).
export function interleaveCurated<T extends { isCurated?: boolean }>(ranked: T[], every = 4): T[] {
  const recorded = ranked.filter((c) => !c.isCurated)
  const curated = ranked.filter((c) => c.isCurated)
  const out: T[] = []
  let r = 0
  let c = 0
  while (r < recorded.length || c < curated.length) {
    const curatedSlot = (out.length + 1) % every === 0
    if ((curatedSlot && c < curated.length) || r >= recorded.length) out.push(curated[c++])
    else out.push(recorded[r++])
  }
  return out
}

function rankRecorded<T extends Rankable>(
  cards: T[],
  groupRecordCount: number,
  dailyShuffle: (a: T, b: T) => number,
  isRecent: (c: T) => boolean,
  recommendOf: (c: T) => number
): T[] {
  if (groupRecordCount < RANKING_SWITCH_THRESHOLD) {
    return [...cards].sort((a, b) => {
      const ra = isRecent(a)
      const rb = isRecent(b)
      if (ra !== rb) return ra ? -1 : 1 // 최근 3일 기록 먼저(새 기록 노출 보장)
      if (ra && rb) return b.latestCreatedAt.localeCompare(a.latestCreatedAt) // 최근끼리는 최신순
      return dailyShuffle(a, b) // 오래된 다수는 매일 랜덤
    })
  }
  return [...cards].sort(
    (a, b) =>
      recommendOf(b) - recommendOf(a) ||
      b.reaction - a.reaction ||
      dailyShuffle(a, b)
  )
}

// ── 홈 시기 섹션 미리보기(2026.12.23 운영자 — 시기마다 맨 앞이 같은 책이라 '같은 책 반복'처럼 보여서) ──
// ① 앞 3칸 시기 간 중복 제거: 위 섹션(화면 순서)의 앞 3칸에 나온 책은 아래 섹션의 앞 3칸에 넣지 않는다.
//    빠진 책은 그 시기의 원래 순서 그대로 4번째 칸부터 이어진다(다시 정렬하지 않음). 시기 더보기 목록은 그대로.
// ② 3번째 칸 = 매일 바뀌는 자리: 그 시기 '자꾸 꺼내봐요'(반응 3) 책 중 날짜(KST) 시드로 1권(dailyPool 순서), ①의 중복 제외.
// ③ 큐레이션 책은 기존처럼 4·8·12번째(interleaveCurated). 기록 책이 모자라면 남은 쪽으로 채움.
// 서버·화면 공용(서버 전용 API import 금지 — FeedSections가 가져감).
export const HOME_FRONT_SLOTS = 3
export const HOME_PREVIEW_EXTRA = 18 // 앞 칸에서 밀린 책을 채울 여유분(위 섹션 앞 3칸 × 최대 5개 + 여유) — 서버가 12권보다 이만큼 더 보낸다

// 그 시기 '자꾸 꺼내봐요' 기록 책을 날짜 시드 순서로(앞 n권) — 3번째 칸 후보
export function dailyPickPool<T extends { bookId: string; reaction: number; isCurated?: boolean }>(
  cards: T[],
  groupLabel: string,
  n = 20
): string[] {
  const seed = kstDateSeed() + ':pick:' + groupLabel
  return cards
    .filter((c) => !c.isCurated && c.reaction >= 3)
    .sort((a, b) => hash(seed + a.bookId) - hash(seed + b.bookId))
    .slice(0, n)
    .map((c) => c.bookId)
}

// 한 섹션의 미리보기 — usedFront(위 섹션들의 앞 칸 책)는 읽기만, 이 섹션의 앞 칸 책은 돌려줌
export function buildHomePreview<T extends { bookId: string; isCurated?: boolean }>(
  ranked: T[],
  dailyPool: string[],
  usedFront: Set<string>,
  limit: number
): { cards: T[]; front: string[] } {
  const recorded = ranked.filter((c) => !c.isCurated)
  const curated = ranked.filter((c) => c.isCurated)
  const byId = new Map(recorded.map((c) => [c.bookId, c]))
  const front: T[] = []
  const taken = new Set<string>()
  const take = (c: T) => {
    front.push(c)
    taken.add(c.bookId)
  }
  const nextRanked = () => recorded.find((c) => !taken.has(c.bookId) && !usedFront.has(c.bookId))
  // 1·2번째 = 원래 순서에서 위 섹션 앞 칸에 없던 책
  for (let i = 0; i < HOME_FRONT_SLOTS - 1; i++) {
    const c = nextRanked()
    if (c) take(c)
  }
  // 3번째 = 오늘의 '자꾸 꺼내봐요' 1권(없으면 원래 순서의 다음 책)
  const pickId = dailyPool.find((id) => byId.has(id) && !taken.has(id) && !usedFront.has(id))
  const third = pickId ? byId.get(pickId) : nextRanked()
  if (third) take(third)
  // 앞 칸을 다 못 채우면(위 섹션과 다 겹침) 겹치는 책이라도 순서대로
  while (front.length < HOME_FRONT_SLOTS) {
    const c = recorded.find((r) => !taken.has(r.bookId))
    if (!c) break
    take(c)
  }
  const rest = recorded.filter((c) => !taken.has(c.bookId))
  const cards = interleaveCurated([...front, ...rest, ...curated]).slice(0, limit)
  return { cards, front: cards.slice(0, HOME_FRONT_SLOTS).map((c) => c.bookId) }
}
