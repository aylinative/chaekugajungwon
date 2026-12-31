import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import { RECOMMEND_GROUPS, LABEL_TO_EMOJI, sortGroupLabelsByAge, AGE_LABEL_FULL } from '@/lib/groups'
import { REACTION_BY_VALUE } from '@/lib/reactions'
import { formatYmd } from '@/lib/date'
import { readOrderById, readOrderLabel } from '@/lib/readOrder'
import { getBookDistribution } from '@/lib/distribution'
import BookmarkButton from '@/components/BookmarkButton'
import BookIntro from '@/components/book/BookIntro'
import LibraryFind, { LibraryFindHoldings, LibraryFindLink } from '@/components/book/LibraryFind'
import { bookSourceName } from '@/lib/bookSource'
import RecommendButton, { ThumbIcon } from '@/components/RecommendButton'
import ShareButton from '@/components/ShareButton'
import TextDensityMeter from '@/components/TextDensityMeter'
import PostPhotos from '@/components/post/PostPhotos'
import BottomTabBar from '@/components/BottomTabBar'
import ScrollTopOnEnter from '@/components/ScrollTopOnEnter'
import PostActionsMenu from '@/components/post/PostActionsMenu'
import BlockedCover from '@/components/report/BlockedCover'
import RecordNudge from '@/components/book/RecordNudge'
import SourceLink from '@/components/book/SourceLink'
import { loadPrivateDiaries } from '@/lib/privateDiary'

const LABEL_TO_BADGE: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.label, g.selectedClass])
)

interface RawDetail {
  id: string
  text_density: number | null
  child_reaction: number
  content: string | null
  created_at: string
  diary_date: string | null
  diary_private: boolean | null // 일기 나만 보기 — 글은 본인만 읽는 표에 (2026.12.04)
  user_id: string
  book: {
    id: string
    book_key: string
    title: string | null
    author: string | null
    publisher: string | null
    published_date: string | null
    cover_image_url: string | null
    source_url: string | null
    is_out_of_print: boolean | null
    bookmark_count: number
    description?: string | null // 책 소개 — books.description 칸이 생긴 뒤부터 (2026.11.17)
  } | null
  author: { nickname: string | null } | null
  post_groups: { group_name: string }[] | null
  post_tags:
    | {
        custom_tag: string | null
        is_operator_tag: boolean
        operator_tags: { id: string; name: string; level: string; parent_id: string | null } | null
      }[]
    | null
  post_images: { image_url: string; sort_order: number }[] | null
}

const DETAIL_SELECT = `id, text_density, child_reaction, content, created_at, diary_date, diary_private, user_id,
  book:books ( * ),
  author:users!posts_user_id_fkey ( nickname ),
  post_groups ( group_name ),
  post_tags ( custom_tag, is_operator_tag, operator_tags ( id, name, level, parent_id ) ),
  post_images ( image_url, sort_order )`

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const supabase = await createServerSupabase()
  const { data } = await supabase
    .from('posts')
    .select('book:books(title, cover_image_url), post_groups(group_name)')
    .eq('id', id)
    .is('hidden_at', null)
    .maybeSingle()

  const raw = data as unknown as {
    book: { title: string | null; cover_image_url: string | null } | null
    post_groups: { group_name: string }[] | null
  } | null

  const bookTitle = raw?.book?.title
  if (!bookTitle) return { title: '게시물 | 책육아정원' }
  // 시기가 여러 개면 연령 오름차순 첫 번째(가장 어린 시기) — 책 페이지 규칙과 일관.
  // 개월범위를 함께 표기(책 페이지 title과 동일 형식): "꽃잎(19~30개월)"
  const group = sortGroupLabelsByAge((raw?.post_groups ?? []).map((g) => g.group_name))[0]
  const ageFull = group ? AGE_LABEL_FULL[group] : undefined
  const groupPart = group ? ` - ${group}${ageFull ? `(${ageFull})` : ''}` : ''
  const title = `${bookTitle}${groupPart} 그림책 추천 | 책육아정원`
  const description = `${bookTitle} 그림책을 아이와 함께 읽은 기록과 추천.`
  const image = raw?.book?.cover_image_url ?? undefined

  return {
    title,
    description,
    alternates: { canonical: `/posts/${id}` },
    openGraph: {
      title,
      description,
      type: 'article',
      url: `/posts/${id}`,
      images: image ? [image] : undefined,
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      images: image ? [image] : undefined,
    },
  }
}

export default async function PostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createServerSupabase()

  const { data: postData } = await supabase
    .from('posts')
    .select(DETAIL_SELECT)
    .eq('id', id)
    .is('hidden_at', null)
    .maybeSingle()

  if (!postData) notFound()
  const post = postData as unknown as RawDetail

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const isOperator = await getIsOperator(supabase, user?.id)
  const isOwner = Boolean(user && user.id === post.user_id)
  // 일기 나만 보기: 본인은 본인만 읽는 표에서 글을 가져와 보여 주고, 남에게는 '🔒 비공개 일기'만 (2026.12.04)
  const diaryPrivate = Boolean(post.diary_private)
  const privateDiary = diaryPrivate && isOwner ? (await loadPrivateDiaries(supabase, [post.id], user?.id)).get(post.id) ?? '' : ''
  const diaryText = diaryPrivate ? privateDiary : post.content ?? ''
  const canModeratePost = isOwner || isOperator // 게시물 숨김 권한
  // 내가 차단한 사람의 기록이면 내용 대신 안내(애플 1.2 차단 — 나에게만 안 보임, 2026.11.03)
  let isBlocked = false
  if (user && !isOwner) {
    const { data: block } = await supabase
      .from('user_blocks')
      .select('blocked_id')
      .eq('blocker_id', user.id)
      .eq('blocked_id', post.user_id)
      .maybeSingle()
    isBlocked = Boolean(block)
  }

  // '나도 추천해요'·저장 — 책 단위(likes·bookmarks.book_id)라 책 페이지·홈 카드와 같은 데이터.
  // 공유 링크로 들어온 사람이 바로 누를 수 있게 기록 상세에도 둔다(2026.11 재도입).
  // 추천 수는 책 페이지와 동일하게 분포 모수(추천+기록자, 유저별 합집합)를 쓴다.
  const bookId = post.book?.id
  let recommendCount = 0
  let likedByMe = false
  let myGroups: string[] = []
  let bookmarkedByMe = false
  let hasMyRecord = isOwner
  let myLatestPostId: string | null = null // 이 책의 내 가장 최근 기록(남의 기록을 볼 때 안내 상자용)
  if (bookId) {
    const [distribution, myLikeRes, myBookmarkRes, myRecordRes] = await Promise.all([
      getBookDistribution(supabase, bookId),
      user
        ? supabase.from('likes').select('group_names').eq('user_id', user.id).eq('book_id', bookId).maybeSingle()
        : Promise.resolve({ data: null }),
      user
        ? supabase.from('bookmarks').select('book_id').eq('user_id', user.id).eq('book_id', bookId).maybeSingle()
        : Promise.resolve({ data: null }),
      // 이 기록의 작성자가 아니어도 같은 책을 따로 기록했을 수 있다(책 페이지와 같은 판정)
      user && !isOwner
        ? supabase
            .from('posts')
            .select('id')
            .eq('book_id', bookId)
            .eq('user_id', user.id)
            .is('hidden_at', null)
            .order('diary_date', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(1)
        : Promise.resolve({ data: [] }),
    ])
    recommendCount = distribution.totalVoters
    likedByMe = Boolean(myLikeRes.data)
    myGroups = (myLikeRes.data as { group_names: string[] | null } | null)?.group_names ?? []
    bookmarkedByMe = Boolean((myBookmarkRes.data as { book_id: string } | null)?.book_id)
    myLatestPostId = ((myRecordRes.data as { id: string }[] | null) ?? [])[0]?.id ?? null
    hasMyRecord = isOwner || Boolean(myLatestPostId)
  }

  // 일기 날짜. 그날 아이 나이는 표시하지 않는다(2026.11.18 운영자 — 작성자 본인 화면에서도 삭제)
  const diaryYmd = post.diary_date ?? post.created_at.slice(0, 10)

  // 같은 책 재독 순번 — 이 작성자의 같은 책 기록(삭제 제외) 중 몇 번째인지 (2026.11.23, lib/readOrder)
  // + 공유 문구 '아이와 함께 읽은 N번째 기록' — 이 작성자의 기록(삭제 제외, 재독 포함) 중 쓴 순서(2026.12.24 운영자, 기록 완료 화면 '내 기록 N번째'와 같은 기준)
  let orderLabel: string | null = null
  const myOrdinalQuery = supabase
    .from('posts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', post.user_id)
    .is('hidden_at', null)
    .lte('created_at', post.created_at)
  if (bookId) {
    const { data: sameBook } = await supabase
      .from('posts')
      .select('id, user_id, diary_date, created_at')
      .eq('user_id', post.user_id)
      .eq('book_id', bookId)
      .is('hidden_at', null)
    const rows = (sameBook as { id: string; user_id: string; diary_date: string | null; created_at: string }[] | null) ?? []
    if (rows.length > 1) orderLabel = readOrderLabel(readOrderById(rows).get(post.id))
  }

  const { count: myOrdinal } = await myOrdinalQuery
  const shareRecordLabel = myOrdinal ? `아이와 함께 읽은 ${myOrdinal}번째 기록` : '아이와 함께 읽은 기록'

  const book = post.book
  const groups = sortGroupLabelsByAge((post.post_groups ?? []).map((g) => g.group_name))
  // 세부가 있으면 세부 이름만(그 주제는 생략), 숨김(개편 전) 태그도 그대로 표시 — work_order_part3 Step 3
  const tagRows = post.post_tags ?? []
  const parentsWithDetail = new Set(
    tagRows.map((t) => t.operator_tags).filter((o) => o?.level === 'detail' && o.parent_id).map((o) => o!.parent_id)
  )
  const topics = tagRows
    .filter((t) => !(t.operator_tags?.level === 'topic' && parentsWithDetail.has(t.operator_tags.id)))
    .map((t) => (t.is_operator_tag ? t.operator_tags?.name : t.custom_tag))
    .filter((t): t is string => Boolean(t))
  const images = (post.post_images ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)

  const pubInfo = [book?.publisher, book?.published_date].filter(Boolean).join(' · ')

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        <Link href="/" className="text-sm text-main">
          ‹ 홈
        </Link>
        <span className="flex-1 text-base font-semibold text-text">책육아 기록</span>
        {/* ⋯ 메뉴 = 삭제(숨김)·신고·차단. 작성자='삭제', 운영자 타인글='숨김'. 공유는 책 정보 영역 */}
        <PostActionsMenu
          postId={post.id}
          canEdit={false}
          canModerate={canModeratePost}
          moderateLabel={isOwner ? '삭제' : '숨김'}
          report={user && !isOwner ? { authorId: post.user_id, authorNickname: post.author?.nickname ?? null } : undefined}
          moderateConfirm={
            isOwner
              ? '이 기록을 삭제할까요? 목록에서 보이지 않게 됩니다.'
              : '이 기록을 숨길까요? 목록에서 보이지 않게 됩니다.'
          }
        />
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-10 pt-4">
        {/* ① 책 정보 영역 */}
        <section className="rounded-2xl bg-surface p-4 shadow-sm">
          {/* 표지·제목 쪽 전체 = 이 책 페이지(다른 사람 기록까지 모인 곳)로 (2026.11.24 운영자).
              링크 안에 링크를 넣을 수 없어, 영역을 덮는 링크를 깔고 '책 정보 보기'(외부)만 그 위로 올린다 */}
          {/* 도서관에서 찾기 — 책 페이지와 같은 카드 구성(2026.12.15 운영자: 기록 상세 책 정보 카드에도) */}
          <LibraryFind isbn={book?.book_key ?? ''} title={book?.title ?? ''}>
          <div className="relative flex gap-4">
            {book?.book_key && (
              <Link
                href={`/book/${encodeURIComponent(book.book_key)}`}
                aria-label={`${book.title ?? '이 책'} — 이 책의 모든 기록 보기`}
                className="absolute inset-0 z-0 rounded-lg active:bg-black/5"
              />
            )}
            <div className="h-32 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-surface-muted">
              {book?.cover_image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={book.cover_image_url}
                  alt={book.title ?? ''}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl">📖</div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-bold leading-snug text-text">
                {book?.title ?? '(제목 없음)'}
              </h1>
              {book?.author && (
                <p className="mt-1 text-sm text-text/70">{book.author}</p>
              )}
              {pubInfo && <p className="mt-0.5 text-xs text-text/50">{pubInfo}</p>}
              {book?.is_out_of_print && (
                <span className="mt-2 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[11px] text-red-500">
                  절판/품절
                </span>
              )}
              {/* ⚠️ 아이 나이는 표시하지 않는다 — 기록 시점 기준이라 실제 읽은 시기와
                  다를 수 있어 잘못된 정보가 된다. 시기 배지(②)가 그 역할을 한다. (10.1) */}
              {book?.source_url && (
                // 휴대폰에선 예스24 PC 주소를 모바일 주소로 바꿔 연다(SourceLink, 2027.01.01)
                <SourceLink href={book.source_url} className="relative z-10 mt-3 inline-block text-xs text-main underline">
                  책 정보 보기 ›
                </SourceLink>
              )}
              {/* 책 페이지로 가는 덮개 링크 위로 올림 */}
              {book?.book_key && (
                <div className="relative z-10">
                  <LibraryFindLink />
                  <LibraryFindHoldings />
                </div>
              )}
            </div>
          </div>
          </LibraryFind>
          {/* 책 소개 2줄 + 더보기, 예스24 책이면 출처 — 책 페이지와 같은 자리 (2026.11.17) */}
          <BookIntro
            description={book?.description ?? null}
            sourceUrl={book?.source_url ?? null}
            source={bookSourceName(book?.source_url)}
            libraryCredit={Boolean(book?.book_key)}
          />
          {/* 나도 추천해요 + 저장 + 공유 — 책 페이지 책 정보 영역과 같은 줄(책 단위). 공유 링크는 이 기록 */}
          {bookId && (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/5 pt-3">
              {hasMyRecord ? (
                // 내가 기록한 책은 이미 추천한 것 — self-like 대신 비활성 표시(책 페이지와 동일)
                <span className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-surface-muted px-2.5 py-1.5 text-xs text-text/40">
                  <ThumbIcon filled size={14} />
                  내가 추천한 책
                </span>
              ) : (
                <RecommendButton
                  bookId={bookId}
                  initialLiked={likedByMe}
                  initialCount={recommendCount}
                  initialGroups={myGroups}
                  isLoggedIn={Boolean(user)}
                  variant="detail"
                />
              )}
              <div className="flex items-center gap-2">
                <BookmarkButton
                  bookId={bookId}
                  initialBookmarked={bookmarkedByMe}
                  initialCount={book?.bookmark_count ?? 0}
                  isLoggedIn={Boolean(user)}
                  variant="detail"
                  wishTip
                />
                <ShareButton
                  path={`/posts/${id}`}
                  title={`${book?.title ?? '그림책'} | 책육아정원`}
                  text={`${book?.title ?? '그림책'} — ${shareRecordLabel}`}
                />
              </div>
            </div>
          )}
        </section>

        {/* ② 작성자 추천 카드 영역 — 차단한 사용자의 기록이면 안내만 */}
        {isBlocked ? (
          <section className="mt-4 overflow-hidden rounded-2xl bg-surface shadow-sm">
            <BlockedCover from={`/posts/${id}`} />
          </section>
        ) : (
        <section className="mt-4 space-y-4 rounded-2xl bg-surface p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-main/10 text-sm">
              🌿
            </span>
            <span className="text-sm font-medium text-text">
              {post.author?.nickname ?? '익명'}
            </span>
            <span className="ml-auto flex flex-col items-end text-xs leading-tight text-text/40">
              {orderLabel && <span className="text-[10px] text-text/45">{orderLabel}</span>}
              {formatYmd(diaryYmd)}
            </span>
          </div>

          {/* 추천 그룹 */}
          {groups.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {groups.map((g) => (
                <span
                  key={g}
                  aria-label={g}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-xl ${
                    LABEL_TO_BADGE[g] ?? 'bg-surface-muted'
                  }`}
                >
                  {LABEL_TO_EMOJI[g] ?? g}
                </span>
              ))}
            </div>
          )}

          {/* 주제 태그 */}
          {topics.length > 0 && (
            <p className="text-xs text-text/50">
              {topics.map((t) => `#${t}`).join(' ')}
            </p>
          )}

          {/* 글밥량 + 우리 아이 반응 (글밥량은 정보 없으면 숨김 — 임포트 도서 등) */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {post.text_density != null && (
              <span className="flex items-center gap-1.5">
                <span className="text-xs text-text/50">글밥량</span>
                <TextDensityMeter value={post.text_density} />
              </span>
            )}
            {REACTION_BY_VALUE[post.child_reaction] && (
              <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs text-text/70">
                {REACTION_BY_VALUE[post.child_reaction].emoji}{' '}
                {REACTION_BY_VALUE[post.child_reaction].label}
              </span>
            )}
          </div>

          {/* 추천 이유 */}
          {diaryText ? (
            <div className="rounded-xl bg-surface-muted p-3">
              {diaryPrivate && <p className="mb-1 text-[11px] text-text/45">🔒 나만 보기</p>}
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-text/80">{diaryText}</p>
            </div>
          ) : (
            diaryPrivate && <p className="text-xs text-text/40">🔒 비공개 일기</p>
          )}

          {/* 사진 */}
          {images.length > 0 && (
            <PostPhotos urls={images.map((img) => img.image_url)} />
          )}

          {/* 작성자 본인 — 이 기록 수정 (내용 바로 옆이라 직관적). 삭제는 상단 ⋯ 메뉴, 공유는 책 정보 영역. */}
          {isOwner && (
            <div className="flex justify-end gap-2 pt-1">
              <Link
                href={`/recommend/create?edit=${post.id}`}
                className="rounded-full bg-surface-muted px-4 py-1.5 text-xs font-medium text-text/70"
              >
                ✏️ 기록 수정
              </Link>
              {/* 같은 책을 다시 읽었으면 새 기록으로 — 이 기록 값(시기·반응·글밥량·주제)으로 채우고 일기만 새로 (2026.11.23) */}
              <Link
                href={`/recommend/create?again=${post.id}`}
                className="rounded-full bg-surface-muted px-4 py-1.5 text-xs font-medium text-text/70"
              >
                📖 또 읽었어요
              </Link>
            </div>
          )}
        </section>
        )}

        {/* 기여 넛지(남의 기록일 때, 로그인 전에도): 아직 기록 안 함 → 이 책 바로 기록 / 기록함 → 또 읽었어요 (책 페이지와 같은 부품) */}
        {!isOwner && book?.book_key && (
          <RecordNudge bookKey={book.book_key} myLatestPostId={myLatestPostId} isLoggedIn={Boolean(user)} />
        )}
      </main>

      <BottomTabBar />
      {/* 새로 들어오면 맨 위부터(뒤로 가기는 보던 위치 그대로) */}
      <ScrollTopOnEnter />
    </div>
  )
}
