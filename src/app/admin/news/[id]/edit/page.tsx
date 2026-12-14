import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import NewsEditor, { type EditorInitial } from '@/components/news/NewsEditor'
import { photosOf, type NewsBlock, type NewsKind } from '@/lib/newsShared'

export const metadata: Metadata = { title: '소식 수정 | 책육아정원', robots: { index: false } }

interface Row {
  id: string
  kind: NewsKind
  title: string
  body_raw: string | null
  blocks: NewsBlock[] | null
  show_source: boolean
  source_text: string | null
  is_pinned: boolean
  show_on_home: boolean
  news_post_books: {
    sort: number
    note: string | null
    books: { id: string; title: string; author: string | null; publisher: string | null; cover_image_url: string | null } | null
  }[]
}

// 정원 소식 글 수정 (운영자 전용, 2026.12.01)
export default async function EditNewsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !(await getIsOperator(supabase, user.id))) redirect('/')

  const { data } = await supabase
    .from('news_posts')
    .select(
      'id, kind, title, body_raw, blocks, show_source, source_text, is_pinned, show_on_home, news_post_books(sort, note, books(id, title, author, publisher, cover_image_url))'
    )
    .eq('id', id)
    .maybeSingle()
  if (!data) notFound()
  const row = data as unknown as Row

  const initial: EditorInitial = {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body_raw ?? '',
    showSource: row.show_source,
    sourceText: row.source_text ?? '',
    isPinned: row.is_pinned,
    showOnHome: row.show_on_home,
    photos: photosOf(row.blocks),
    books: [...row.news_post_books]
      .sort((a, b) => a.sort - b.sort)
      .flatMap((nb) =>
        nb.books
          ? [
              {
                bookId: nb.books.id,
                title: nb.books.title,
                author: nb.books.author ?? '',
                publisher: nb.books.publisher ?? '',
                cover: nb.books.cover_image_url ?? '',
                note: nb.note ?? '',
              },
            ]
          : []
      ),
  }

  return <NewsEditor initial={initial} />
}
