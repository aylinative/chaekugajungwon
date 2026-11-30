import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import NewsEditor from '@/components/news/NewsEditor'

export const metadata: Metadata = { title: '새 소식 쓰기 | 책육아정원', robots: { index: false } }

// 정원 소식 새 글 (운영자 전용, 2026.12.01)
export default async function NewNewsPage() {
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !(await getIsOperator(supabase, user.id))) redirect('/')

  return <NewsEditor />
}
