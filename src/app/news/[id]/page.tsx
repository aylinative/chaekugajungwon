import type { Metadata } from 'next'
import { cache } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import { getMyBookStates, getNewsDetail, getNewsList, newsDateLabel } from '@/lib/news'
import BottomTabBar from '@/components/BottomTabBar'
import ShareButton from '@/components/ShareButton'
import NewsBadge from '@/components/news/NewsBadge'
import NewsBookCard from '@/components/news/NewsBookCard'
import NewsPhotos from '@/components/news/NewsPhotos'
import LinkifiedText from '@/components/news/LinkifiedText'
import { photosOf } from '@/lib/newsShared'

// 같은 요청 안에서 generateMetadata와 본문이 조회를 나눠 쓴다
const loadPost = cache(async (id: string) => {
  const supabase = await createServerSupabase()
  return getNewsDetail(supabase, id)
})

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const post = await loadPost(id)
  if (!post || post.hidden) return { title: '정원 소식 | 책육아정원', robots: { index: false } }
  const description = post.intro ?? `${post.title} — 책육아정원 정원 소식`
  // 공유 미리보기 이미지: 글에 사진이 있으면 첫 사진, 없으면 사이트 기본 이미지(작업지시서 Step 3)
  const image = photosOf(post.blocks)[0]?.url ?? '/icon-512.png'
  return {
    title: `${post.title} | 정원 소식 | 책육아정원`,
    description,
    alternates: { canonical: `/news/${post.id}` },
    openGraph: { type: 'article', title: post.title, description, images: [image] },
    twitter: { card: image === '/icon-512.png' ? 'summary' : 'summary_large_image', title: post.title, description, images: [image] },
  }
}

// 정원 소식 상세 (2026.12.01) — 시안 PostBook.dc.html. 공지는 같은 틀에 배지만 '공지', 책이 없으면 문단만
export default async function NewsDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const post = await loadPost(id)
  if (!post) notFound()

  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  // 숨긴 글은 운영자만(RLS로 이미 걸러지지만, 운영자에겐 숨김 표시)
  if (post.hidden && !(user && (await getIsOperator(supabase, user.id)))) notFound()

  const [states, others] = await Promise.all([
    getMyBookStates(supabase, user?.id, post.books.map((b) => b.id)),
    getNewsList(supabase, 4),
  ])
  const otherPosts = others.filter((o) => o.id !== post.id).slice(0, 3)
  const paragraphs = post.blocks.flatMap((b) => (b.type === 'p' ? [b.text] : []))
  const photos = photosOf(post.blocks)

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        <Link href="/news" className="text-sm text-main">
          ‹ 정원 소식
        </Link>
        <span className="flex-1" />
        <ShareButton path={`/news/${post.id}`} title={post.title} text={post.intro ?? post.title} />
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-24 pt-4">
        {post.hidden && (
          <p className="rounded-xl bg-surface-muted px-3 py-2 text-xs text-text/60">숨긴 글이에요. 운영자에게만 보여요.</p>
        )}

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs text-text/45">
            <NewsBadge kind={post.kind} />
            {newsDateLabel(post.publishedAt)}
            {post.authorName && <span>· {post.authorName}</span>}
          </p>
          <h1 className="text-[23px] font-bold leading-snug text-text [text-wrap:balance]">{post.title}</h1>
        </div>

        {paragraphs.length > 0 && (
          <div className="space-y-3">
            {paragraphs.map((text, i) => (
              <p key={i} className="whitespace-pre-line text-base leading-[1.75] text-text">
                <LinkifiedText text={text} />
              </p>
            ))}
          </div>
        )}

        {/* 운영자가 올린 사진 — 본문 바로 아래, 누르면 크게 보기 */}
        {photos.length > 0 && <NewsPhotos photos={photos} />}

        {post.books.length > 0 && (
          <div className="space-y-3">
            {post.books.map((b) => (
              <NewsBookCard
                key={b.id}
                book={b}
                isLoggedIn={Boolean(user)}
                initialBookmarked={states.bookmarked.has(b.id)}
                recordedPostId={states.recorded.get(b.id) ?? null}
              />
            ))}
          </div>
        )}

        {post.showSource && (
          <p className="border-t border-black/5 pt-3 text-xs text-text/45">출처: {post.sourceText}</p>
        )}

        {otherPosts.length > 0 && (
          <section className="space-y-2 pt-3">
            <h2 className="text-[15px] font-bold text-text">다른 소식</h2>
            <ul className="divide-y divide-black/5 rounded-2xl bg-surface">
              {otherPosts.map((o) => (
                <li key={o.id}>
                  <Link href={`/news/${o.id}`} className="flex min-h-12 items-center gap-2 px-3.5 py-2.5">
                    <NewsBadge kind={o.kind} />
                    <span className="min-w-0 flex-1 truncate text-sm text-text">{o.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <BottomTabBar />
    </div>
  )
}
