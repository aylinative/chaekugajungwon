'use client'

import { useState, useEffect, useRef, Suspense } from 'react'
import { DIARY_MAX_CHARS, DIARY_MIN_CHARS, DIARY_TOO_SHORT_MESSAGE, diaryCharCount, isDiaryLongEnough } from '@/lib/diaryText'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { RECOMMEND_GROUPS } from '@/lib/groups'
import { CHILD_REACTIONS } from '@/lib/reactions'
import { densityHint } from '@/lib/density'
import type { TopicPick, TaxonomyData } from '@/lib/topics'
import TopicPicker from '@/components/record/TopicPicker'
import BarcodeScanner, { CameraIcon } from '@/components/record/BarcodeScanner'
import BookCover from '@/components/BookCover'
import BottomTabBar from '@/components/BottomTabBar'
import { setLeaveGuard, confirmLeave } from '@/lib/leaveGuard'
import RecordDoneScreen, { type RecordDone } from '@/components/record/RecordDoneScreen'
import FirstRecordDoneScreen from '@/components/record/FirstRecordDoneScreen'
import { track } from '@/lib/ga'
import { isDevPreviewHost } from '@/lib/devPreview'
import hintStyles from '@/components/record/StepHint.module.css'
import { rotateImage } from '@/lib/photoRotate'
import { todayKST } from '@/lib/age'
import { formatYmd } from '@/lib/date'

interface BookItem {
  title: string
  author: string
  publisher: string
  pubDate: string
  cover: string
  link: string
  isbn13: string
  isOutOfPrint: boolean
  description?: string // 책 소개 — 주제 추천 매칭용 + 책에 저장(책 페이지 소개) (수정 화면에서는 없음)
  isBoardBook?: boolean // 판형·제목으로 본 보드북 여부 — 체크 미리 켜기용
}

const CURATION_KEY = 'record:curation'

// 글밥량 = 페이지당 글 양(중립 속성). 별점 연상을 피해 게이지+부연으로 표시.
const amountOptions = [0, 1, 2, 3, 4, 5] // 0 = 글 없는 그림책(바 채움 없음)
// 시기 라벨('씨앗')→폼 값('seed') 역매핑 — 편집 모드에서 기존 post_groups 프리필용
const GROUP_LABEL_TO_VALUE: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.label, g.value])
)

const PHOTO_MAX = 3
type PhotoItem = { key: string; url: string; file?: File; existing?: boolean; rotation: number }
const newPhoto = (file: File): PhotoItem => ({ key: crypto.randomUUID(), url: URL.createObjectURL(file), file, rotation: 0 })

function RecommendCreateInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  // 편집 모드(?edit=<postId>): 내 기록 수정. 책은 고정, 시기·반응·글밥량·주제·일기만 편집.
  const editId = searchParams.get('edit')
  const isEdit = Boolean(editId)
  // 재독 모드(?again=<postId>, 2026.11.23): 같은 책을 또 읽은 새 기록. 그 기록의 책·시기·반응·글밥량·주제·보드북으로 채우고
  // 일기·날짜(오늘)·사진만 새로. 책은 고정. 저장은 새 기록(POST, again_of)이라 원래 기록은 그대로.
  const againId = isEdit ? null : searchParams.get('again')
  const isAgain = Boolean(againId)
  const loadId = editId ?? againId
  // 이 책의 내 기존 기록 날짜들 — 이번 기록이 몇 번째인지 = 일기 날짜가 같거나 앞선 기록 수 + 1(카드·상세와 같은 규칙, lib/readOrder)
  const [againDays, setAgainDays] = useState<string[] | null>(null)
  // 검색 화면 '첫 기록 남기기'에서 넘어오면 책 제목이 미리 채워진다 → 진입 즉시 자동 검색
  const [query, setQuery] = useState(() => searchParams.get('query') ?? '')
  const [books, setBooks] = useState<BookItem[]>([])
  const [selectedBook, setSelectedBook] = useState<BookItem | null>(null)
  const selectedBookRef = useRef<BookItem | null>(null) // 비동기 콜백에서 '이미 고른 책'이 있는지 확인용
  useEffect(() => {
    selectedBookRef.current = selectedBook
  }, [selectedBook])
  // 편집 모드에서 책을 다시 검색·교체할 수 있게 하는 토글. '취소' 시 initialBook으로 복원.
  const [changingBook, setChangingBook] = useState(false)
  const [initialBook, setInitialBook] = useState<BookItem | null>(null)
  const [showDropdown, setShowDropdown] = useState(false)
  const [scanOpen, setScanOpen] = useState(false) // 바코드 스캔 화면
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedGroups, setSelectedGroups] = useState<string[]>([])
  const [selectedReaction, setSelectedReaction] = useState<number | null>(null)
  const [showReactionInfo, setShowReactionInfo] = useState(false)
  const [selectedAmount, setSelectedAmount] = useState<number | null>(null)
  // 주제 태그(2026.10 개편): 고른 주제·세부 slug + 고른 경로(source)
  const [topicPicks, setTopicPicks] = useState<TopicPick[]>([])
  const [taxonomy, setTaxonomy] = useState<TaxonomyData | null>(null)
  const [isBoardBook, setIsBoardBook] = useState(false) // 보드북 여부(책 속성)
  const [memo, setMemo] = useState('')
  const [diaryPrivate, setDiaryPrivate] = useState(false) // 일기 나만 보기 — 기본 꺼짐(또 읽었어요도 꺼짐) (2026.12.04)
  const [privateLoadFailed, setPrivateLoadFailed] = useState(false) // 수정: 나만 보기 글을 못 불러오면 저장 막음(빈 글로 덮어쓰지 않게)
  // 책육아 일기 날짜 — 기본 오늘(KST), 바꿀 수 있음. 마이 캘린더가 이 날짜 기준 (2026.11.17)
  const [diaryDate, setDiaryDate] = useState(() => todayKST())
  // 참고사진 (2026.11.06 — 새 기록·수정 모두에서 추가·촬영·회전·교체·삭제).
  // 새 사진은 File + blob 미리보기, 이미 올린 사진은 public URL. 회전은 화면에선 CSS로, 저장할 때 실제로 돌려 다시 올린다.
  const [photos, setPhotos] = useState<PhotoItem[]>([])
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const [submitError, setSubmitError] = useState('')
  // 저장 전 확인 문구는 입력을 고치면 바로 지움(예: 주제를 고르면 '주제를 하나 이상 골라주세요'가 사라짐, 2026.12.04 운영자)
  useEffect(() => {
    setSubmitError('') // eslint-disable-line react-hooks/set-state-in-effect -- 입력이 바뀌면 이전 확인 문구 지우기
  }, [selectedBook, selectedGroups, selectedReaction, selectedAmount, topicPicks, memo])
  const [editLoaded, setEditLoaded] = useState(false) // 수정 모드: 기존 기록 프리필 완료
  const [submitSuccess, setSubmitSuccess] = useState('')
  // 새 기록 저장 완료 화면(home-stats Step 3). 첫 기록(myOrdinal 1)은 캘린더 완료 화면이라 표지·일기 날짜도 같이 둔다 (2026.12.31)
  const [done, setDone] = useState<(RecordDone & { cover: string; title: string; diaryDate: string }) | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  // 큐레이션으로 등록(운영자 전용, 2026.12.22) — 체크하면 기록 대신 책을 큐레이션 칸에(/api/curation). 체크 상태는 그 세션 동안 기억(연속 입력)
  const [isOperator, setIsOperator] = useState(false)
  const [curation, setCuration] = useState(() => {
    try {
      return typeof window !== 'undefined' && sessionStorage.getItem(CURATION_KEY) === '1'
    } catch {
      return false
    }
  })
  const [curationDone, setCurationDone] = useState<{ title: string; bookKey: string } | null>(null)

  const runSearch = async (keyword: string) => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(
        `/api/books/search?query=${encodeURIComponent(keyword)}`
      )
      const data = await response.json()

      if (!response.ok || data.error) {
        throw new Error(data.error || '검색에 실패했습니다.')
      }

      setBooks(data.items || [])
      setShowDropdown(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : '검색 중 오류가 발생했습니다.')
      setBooks([])
    } finally {
      setLoading(false)
    }
  }

  // 입력 시 300ms 디바운스 후 자동 검색 (자동완성 드롭다운)
  useEffect(() => {
    // 편집 모드에서는 기본적으로 책 고정. '책 변경'을 눌러 changingBook=true일 때만 검색.
    if (isEdit && !changingBook) return
    const keyword = query.replace(/\s+/g, ' ').trim()
    // 책을 막 선택해 제목이 채워진 경우엔 재검색하지 않음
    if (selectedBook && keyword === selectedBook.title.replace(/\s+/g, ' ').trim()) return
    // 한 글자 제목('점' 등)도 검색 가능해야 하므로 최소 길이는 1
    if (keyword.length < 1) {
      setBooks([])
      setShowDropdown(false)
      return
    }
    const timer = setTimeout(() => runSearch(keyword), 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  // 바코드로 읽은 ISBN13 → 카카오 ISBN 검색(이미 있는 target=isbn 분기). 1권이면 바로 선택, 여러 권이면 목록, 없으면 안내.
  const handleBarcode = async (isbn: string) => {
    setScanOpen(false)
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/books/search?query=${encodeURIComponent(isbn)}`)
      const data = await res.json()
      if (!res.ok || data.error) throw new Error(data.error || '검색에 실패했습니다.')
      const items: BookItem[] = data.items || []
      if (items.length === 1) selectBook(items[0])
      else if (items.length > 1) {
        setBooks(items)
        setShowDropdown(true)
      } else setError(`바코드(${isbn})로 책을 찾지 못했어요. 책 제목으로 검색해 주세요.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : '검색 중 오류가 발생했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const selectBook = (book: BookItem) => {
    setSelectedBook(book)
    setQuery(book.title)
    setShowDropdown(false)
    setBooks([])
    setChangingBook(false) // 새 책을 골랐으면 변경 모드 종료(편집 모드에서만 의미 있음)
    // 판형이 '보드북'이거나 제목에 '보드북'이면 체크를 미리 켠다 — 확인만 하고 틀리면 끄면 된다 (2026.11.17)
    // (판형 정보가 빠진 보드북이 많아 자동 판정으로 체크박스를 대신하지는 않는다)
    // 예스24 전환(2026.11.25) 후 판형 정보가 생겨 기본값으로 — 고른 책 기준으로 켜고 끈다(보드북 책에서 다른 책으로 바꾸면 꺼짐)
    setIsBoardBook(Boolean(book.isBoardBook))
  }

  // 로그인 가드: 이 페이지는 클라이언트 컴포넌트라 서버 인증을 거치지 않는다.
  // 세션 없는 브라우저에서 URL로 직접 진입하면(예: 링크 공유) 폼이 그대로 떠서
  // 저장 시점에야 '로그인이 필요합니다'만 뜨고 로그인 수단이 없었다 → 홈(로그인 화면)으로 보낸다.
  const [authChecked, setAuthChecked] = useState(false)
  const [myUserId, setMyUserId] = useState<string | null>(null)
  // 첫 기록(기록 0건인 사람의 새 기록, 2026.12.31 튜토리얼 작업 4절): 옛 '첫 기록 안내 팝업'(2026.11.05) 대신 화면 안에서 안내 —
  // 책을 고르기 전엔 책 찾기만, 고른 뒤엔 헤더 아래 진행 표시(시기·반응·글밥량·주제·일기). 수정·또 읽었어요·큐레이션은 그대로.
  const [firstRecord, setFirstRecord] = useState(false)
  useEffect(() => {
    async function checkAuth() {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        // 개발용 미리보기는 로그인 없이 그대로 둔다(개발 서버·Vercel 미리보기만, 운영자 확인용 2026.12.31): donePreview=완료 화면 / firstPreview=1 첫 기록 흐름(저장은 안 됨)
        if (isDevPreviewHost()) {
          const sp = new URLSearchParams(window.location.search)
          if (sp.get('donePreview')) return
          if (sp.get('firstPreview') === '1') {
            setFirstRecord(true)
            setAuthChecked(true)
            return
          }
        }
        // 홈 피드 + 로그인 시트('기록을 남기려면…'), 로그인하면 이 화면으로 돌아온다 (2026.11.04)
        router.replace(`/?login=record&next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
        return
      }
      setMyUserId(user.id)
      if (!editId && !againId) {
        const { data: me } = await supabase.from('users').select('is_operator').eq('id', user.id).maybeSingle()
        setIsOperator(Boolean((me as { is_operator: boolean } | null)?.is_operator))
        const { count } = await supabase
          .from('posts')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .is('hidden_at', null)
        setFirstRecord((count ?? 0) === 0)
      }
      setAuthChecked(true)
    }
    checkAuth()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 주제 목록(큰 분류·주제·세부·매칭어 + 자주 쓰는 주제)을 화면을 열 때 한 번만 불러옴 (하루 캐시 API)
  useEffect(() => {
    fetch('/api/topics')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: TaxonomyData | null) => d && Array.isArray(d.tags) && setTaxonomy(d))
      .catch(() => {})
  }, [])

  // 편집·재독 모드: 기존 기록을 불러와 프리필 (작성자 아니면 홈으로)
  useEffect(() => {
    if (!loadId) return
    async function loadPost() {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push('/')
        return
      }
      const { data } = await supabase
        .from('posts')
        .select(
          `id, user_id, book_id, child_reaction, text_density, content, diary_date, diary_private,
           book:books ( title, author, publisher, published_date, cover_image_url, source_url, book_key, is_out_of_print, is_board_book ),
           post_groups ( group_name ),
           post_tags ( source, operator_tags ( slug, is_active ) ),
           post_images ( image_url, sort_order )`
        )
        .eq('id', loadId)
        .is('hidden_at', null)
        .maybeSingle()

      const row = data as unknown as {
        user_id: string
        book_id: string
        child_reaction: number | null
        text_density: number | null
        content: string | null
        diary_date: string | null
        diary_private: boolean | null
        book: {
          title: string | null
          author: string | null
          publisher: string | null
          published_date: string | null
          cover_image_url: string | null
          source_url: string | null
          book_key: string | null
          is_out_of_print: boolean | null
          is_board_book: boolean | null
        } | null
        post_groups: { group_name: string }[] | null
        post_tags: { source: string | null; operator_tags: { slug: string | null; is_active: boolean } | null }[] | null
        post_images: { image_url: string; sort_order: number | null }[] | null
      } | null

      if (!row || row.user_id !== user.id) {
        router.push('/') // 없거나 내 기록이 아니면 접근 불가
        return
      }

      const b = row.book
      if (b) {
        const book: BookItem = {
          title: b.title ?? '',
          author: b.author ?? '',
          publisher: b.publisher ?? '',
          pubDate: b.published_date ?? '',
          cover: b.cover_image_url ?? '',
          link: b.source_url ?? '',
          isbn13: b.book_key ?? '',
          isOutOfPrint: Boolean(b.is_out_of_print),
        }
        setSelectedBook(book)
        setInitialBook(book) // '취소' 시 복원용 원본
        setQuery(b.title ?? '')
        setIsBoardBook(Boolean(b.is_board_book))
      }
      setSelectedGroups(
        (row.post_groups ?? [])
          .map((g) => GROUP_LABEL_TO_VALUE[g.group_name])
          .filter((v): v is string => Boolean(v))
      )
      if (row.child_reaction != null) setSelectedReaction(row.child_reaction)
      if (row.text_density != null) setSelectedAmount(row.text_density) // 0(글 없는 그림책)도 프리필
      // 활성 태그만 불러옴. 숨김 처리된 옛 태그는 화면에 없고, 서버가 그대로 보존한다.
      // 재독은 새 기록이라 '기존 연결' 대신 원래 고른 경로를 그대로 복사(운영자 확정 — 그 외 경로는 '주제 더보기'로)
      setTopicPicks(
        (row.post_tags ?? [])
          .filter((t) => t.operator_tags?.is_active && t.operator_tags.slug)
          .map((t) => ({
            slug: t.operator_tags!.slug as string,
            source: !againId
              ? ('existing' as const)
              : t.source === 'recommend' || t.source === 'others'
                ? t.source
                : ('all' as const),
          }))
      )
      if (againId) {
        // 재독: 일기·날짜·사진은 새로(빈 칸·오늘·없음). 이번이 몇 번째인지 = 이 책의 내 기록 수 + 1
        const { data: mine } = await supabase
          .from('posts')
          .select('diary_date, created_at')
          .eq('user_id', user.id)
          .eq('book_id', row.book_id)
          .is('hidden_at', null)
        setAgainDays(
          ((mine as { diary_date: string | null; created_at: string }[] | null) ?? []).map(
            (m) => m.diary_date ?? m.created_at.slice(0, 10)
          )
        )
        setEditLoaded(true)
        return
      }
      setMemo(row.content ?? '')
      // 나만 보기 일기 — 글은 본인만 읽는 표에 있음(posts.content는 비어 있음)
      if (row.diary_private) {
        setDiaryPrivate(true)
        const { data: priv, error: privError } = await supabase
          .from('post_private_diaries')
          .select('content')
          .eq('post_id', loadId)
          .maybeSingle()
        if (privError || !priv) setPrivateLoadFailed(true)
        else setMemo((priv as { content: string }).content)
      }
      if (row.diary_date) setDiaryDate(row.diary_date)
      setPhotos(
        [...(row.post_images ?? [])]
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
          .map((p) => ({ key: p.image_url, url: p.image_url, existing: true, rotation: 0 }))
      )
      setEditLoaded(true) // 이 시점 상태가 '수정 전' 기준(이탈 확인용)
    }
    loadPost()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadId])

  // 책 페이지에서 '기록 남기기'로 들어오면(?book=<book_key>) 그 책을 바로 골라 둔다 (2026.11.24 운영자).
  // 다시 검색하게 하면 같은 책의 다른 판형을 골라 기록이 판형마다 흩어진다 → 우리 DB의 그 책 정보를 그대로 쓴다.
  // 다른 판형이면 사용자가 '선택한 책 지우기(✕)'로 바꾸면 된다.
  const bookParam = isEdit || isAgain ? null : searchParams.get('book')
  useEffect(() => {
    if (!bookParam) return
    let alive = true
    createClient()
      .from('books')
      .select('*') // description 칸이 없는 DB에서도 오류 없이(책 페이지와 같은 방식)
      .eq('book_key', bookParam)
      .maybeSingle()
      .then(({ data }) => {
        const b = data as {
          title: string | null
          author: string | null
          publisher: string | null
          published_date: string | null
          cover_image_url: string | null
          source_url: string | null
          book_key: string
          is_out_of_print: boolean | null
          is_board_book: boolean | null
          description?: string | null
        } | null
        // 없는 책이면 평소처럼 검색해서 고르면 된다. 응답 전에 사용자가 다른 책을 골랐으면 그대로 둔다
        if (!alive || !b || selectedBookRef.current) return
        selectBook({
          title: b.title ?? '',
          author: b.author ?? '',
          publisher: b.publisher ?? '',
          pubDate: b.published_date ?? '',
          cover: b.cover_image_url ?? '',
          link: b.source_url ?? '',
          isbn13: b.book_key,
          isOutOfPrint: Boolean(b.is_out_of_print),
          description: b.description ?? undefined,
          isBoardBook: Boolean(b.is_board_book),
        })
      })
    return () => {
      alive = false
    }
  }, [bookParam])

  // 작성 중 이탈 확인 (lib/leaveGuard) — 입력한 게 있을 때만 묻는다.
  // 새 기록: 책·반응·글밥량·주제·보드북·일기·사진 중 하나라도 있으면(시기는 자동 체크라 제외).
  // 수정: 불러온 직후 상태와 달라졌으면.
  const formSnapshot = JSON.stringify({
    b: selectedBook ? selectedBook.isbn13 || selectedBook.title : null,
    g: [...selectedGroups].sort(),
    r: selectedReaction,
    a: selectedAmount,
    t: topicPicks,
    bb: isBoardBook,
    m: memo,
    mp: diaryPrivate, // 일기 나만 보기만 바꿔도 이탈 확인
    dd: diaryDate,
    p: photos.map((p) => `${p.key}:${p.rotation}`),
  })
  const [editBaseline, setEditBaseline] = useState<string | null>(null)
  if (editLoaded && editBaseline === null) setEditBaseline(formSnapshot) // 불러온 직후 1회(렌더 중 갱신 패턴)
  const prefilledFromBookPage = Boolean(bookParam && selectedBook?.isbn13 === bookParam)
  const isDirty = isEdit || isAgain
    ? editBaseline !== null && formSnapshot !== editBaseline
    : // 책 페이지에서 미리 골라 온 책(?book=)은 '입력'이 아니다 — 아무것도 안 쓰고 나가도 묻지 않게
      (Boolean(selectedBook) && !prefilledFromBookPage) ||
      selectedReaction !== null ||
      selectedAmount !== null ||
      topicPicks.length > 0 ||
      (isBoardBook && !(prefilledFromBookPage && Boolean(selectedBook?.isBoardBook))) ||
      memo.trim() !== '' ||
      diaryDate !== todayKST() ||
      photos.length > 0
  useEffect(() => {
    if (!isDirty || done) return // 저장 끝(완료 화면)이면 이탈 확인 없음
    setLeaveGuard(isEdit ? '수정한 내용이 저장되지 않아요. 나갈까요?' : '작성 중인 기록이 사라져요. 나갈까요?')
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      setLeaveGuard(null)
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [isDirty, isEdit, done])

  const toggleGroup = (groupValue: string) => {
    setSelectedGroups((current) =>
      current.includes(groupValue)
        ? current.filter((item) => item !== groupValue)
        : [...current, groupValue]
    )
  }

  // 촬영·파일 선택으로 추가 (교체 중이면 그 자리 사진을 바꾼다)
  const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    event.target.value = '' // 같은 파일 다시 선택 가능하도록 초기화
    if (files.length === 0) return
    if (replaceIndex !== null) {
      const idx = replaceIndex
      setReplaceIndex(null)
      setPhotos((current) => {
        const old = current[idx]
        if (old?.file) URL.revokeObjectURL(old.url)
        return current.map((p, i) => (i === idx ? newPhoto(files[0]) : p))
      })
      return
    }
    setPhotos((current) => [...current, ...files.map(newPhoto)].slice(0, PHOTO_MAX))
  }

  const removePhoto = (index: number) => {
    setPhotos((current) => {
      const target = current[index]
      if (target?.file) URL.revokeObjectURL(target.url)
      return current.filter((_, i) => i !== index)
    })
  }

  const rotatePhoto = (index: number) =>
    setPhotos((current) => current.map((p, i) => (i === index ? { ...p, rotation: (p.rotation + 90) % 360 } : p)))

  // 저장 직전: 새 사진·돌린 사진을 Storage(내 폴더)에 올리고, 바뀌지 않은 기존 사진은 URL 그대로 → 최종 URL 목록
  const uploadPhotos = async (userId: string): Promise<string[]> => {
    const supabase = createClient()
    return Promise.all(
      photos.map(async (p) => {
        if (p.existing && p.rotation === 0) return p.url
        const blob: Blob = p.rotation !== 0 ? await rotateImage(p.file ?? p.url, p.rotation) : p.file!
        const ext = p.rotation !== 0 ? 'jpg' : p.file?.name.split('.').pop()?.toLowerCase() || 'jpg'
        const path = `${userId}/${crypto.randomUUID()}.${ext}`
        const { error: upErr } = await supabase.storage
          .from('post-images')
          .upload(path, blob, { contentType: blob.type || undefined })
        if (upErr) throw new Error('사진 업로드에 실패했습니다.')
        return supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl
      })
    )
  }

  // 이미 기록한 책인지 — 책을 고르는 즉시 확인해 안내 (한 사람당 책 1기록, 저장 API도 409로 막음. 2026.11.04 운영자)
  // 책 식별자는 저장 API와 같은 규칙(ISBN13 → 링크 → 제목). 수정 중인 기록 자신은 제외.
  const selectedKey = selectedBook ? selectedBook.isbn13 || selectedBook.link || selectedBook.title : null
  const [duplicate, setDuplicate] = useState<{ key: string; postId: string } | null>(null)
  useEffect(() => {
    if (!selectedKey || !myUserId || againId) return
    let alive = true
    let q = createClient()
      .from('posts')
      .select('id, books!inner(book_key)')
      .eq('user_id', myUserId)
      .eq('books.book_key', selectedKey)
      .is('hidden_at', null)
      .order('diary_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1) // 가장 최근 기록 — '또 읽었어요'가 이 기록 값으로 채운다
    if (editId) q = q.neq('id', editId)
    q.then(({ data }) => {
      if (!alive) return
      const id = (data as { id: string }[] | null)?.[0]?.id
      setDuplicate(id ? { key: selectedKey, postId: id } : null)
    })
    return () => {
      alive = false
    }
  }, [selectedKey, myUserId, editId, againId])
  // 큐레이션 모드 — 운영자의 새 기록 화면에서만(수정·또 읽었어요에선 없음)
  const curationMode = isOperator && curation && !isEdit && !isAgain
  // 큐레이션 모드: 고른 책이 이미 큐레이션 책인지(막음)·양육자 기록이 있는지(알림) 확인 (2026.12.23 운영자)
  const [curationCheck, setCurationCheck] = useState<{ key: string; curated: boolean; records: number } | null>(null)
  useEffect(() => {
    if (!curationMode || !selectedKey) return
    let alive = true
    const supabase = createClient()
    supabase
      .from('books')
      .select('id, operator_groups')
      .eq('book_key', selectedKey)
      .maybeSingle()
      .then(async ({ data }) => {
        const book = data as { id: string; operator_groups: string[] | null } | null
        if (!book) {
          if (alive) setCurationCheck({ key: selectedKey, curated: false, records: 0 })
          return
        }
        const [{ count: topics }, { count: records }] = await Promise.all([
          supabase.from('book_topics').select('tag_id', { count: 'exact', head: true }).eq('book_id', book.id).eq('added_by_role', 'operator'),
          supabase.from('posts').select('id', { count: 'exact', head: true }).eq('book_id', book.id).is('hidden_at', null),
        ])
        if (alive) {
          setCurationCheck({
            key: selectedKey,
            curated: (book.operator_groups ?? []).length > 0 || (topics ?? 0) > 0,
            records: records ?? 0,
          })
        }
      })
    return () => {
      alive = false
    }
  }, [curationMode, selectedKey])
  const curationInfo = curationMode && curationCheck?.key === selectedKey ? curationCheck : null
  const alreadyCurated = Boolean(curationInfo?.curated)
  const initialKey = initialBook ? initialBook.isbn13 || initialBook.link || initialBook.title : null
  const duplicatePostId =
    duplicate && duplicate.key === selectedKey && !(isEdit && selectedKey === initialKey) ? duplicate.postId : null

  // 이 책에 '나도 추천해요'로 고른 시기가 있으면 시기 칩에 그대로 체크 (2026.11.06 운영자 — 안내 문구 없이 체크만).
  // 내가 이미 한 판단이라 프리셋 금지(10.3, 남의 판단 앵커링 방지)와 무관. 이미 고른 시기가 있으면 건드리지 않음. 새 기록에서만.
  useEffect(() => {
    if (!selectedKey || !myUserId || editId || againId) return
    let alive = true
    createClient()
      .from('likes')
      .select('group_names, books!inner(book_key)')
      .eq('user_id', myUserId)
      .eq('books.book_key', selectedKey)
      .limit(1)
      .then(({ data }) => {
        const labels = (data as { group_names: string[] | null }[] | null)?.[0]?.group_names ?? []
        const values = labels.map((l) => GROUP_LABEL_TO_VALUE[l]).filter(Boolean)
        if (alive && values.length) setSelectedGroups((current) => (current.length ? current : values))
      })
    return () => {
      alive = false
    }
  }, [selectedKey, myUserId, editId, againId])

  const handleSubmit = async () => {
    if (!selectedBook) {
      setSubmitError('책을 먼저 선택해주세요.')
      return
    }

    // 큐레이션 등록 — 책·시기·주제만 필수, 글밥량·보드북은 선택. 기록(posts)은 만들지 않음
    if (curationMode) {
      if (alreadyCurated) {
        setSubmitError('이미 큐레이션에 있는 책이에요.')
        return
      }
      if (selectedGroups.length === 0) {
        setSubmitError('추천 시기를 하나 이상 골라주세요.')
        return
      }
      if (topicPicks.length === 0) {
        setSubmitError('주제를 하나 이상 골라주세요.')
        return
      }
      setIsSubmitting(true)
      setSubmitError('')
      try {
        const res = await fetch('/api/curation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            book: { ...selectedBook, isBoardBook },
            groups: selectedGroups,
            reading_amount: selectedAmount,
            tags: topicPicks.map((p) => ({ slug: p.slug, source: p.source })),
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (res.status === 409 && data.alreadyCurated && selectedKey) {
          setCurationCheck((c) => ({ key: selectedKey, curated: true, records: c?.key === selectedKey ? c.records : 0 }))
        }
        if (!res.ok || data.error) throw new Error(data.error || '큐레이션 저장에 실패했어요.')
        // 다음 책을 바로 넣을 수 있게 폼 비우기 + 맨 위에 완료 안내
        setCurationDone({ title: selectedBook.title, bookKey: data.bookKey })
        setSelectedBook(null)
        setQuery('')
        setBooks([])
        setSelectedGroups([])
        setSelectedAmount(null)
        setTopicPicks([])
        setIsBoardBook(false)
        // 큐레이션에선 숨겨 둔 기록 칸도 비움 — 일반 기록으로 돌아갔을 때 옛 일기·반응이 다른 책에 붙지 않게
        setSelectedReaction(null)
        setMemo('')
        setDiaryPrivate(false)
        setDiaryDate(todayKST())
        photos.forEach((ph) => ph.file && URL.revokeObjectURL(ph.url))
        setPhotos([])
        window.scrollTo(0, 0)
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : '큐레이션 저장에 실패했어요.')
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    if (privateLoadFailed) {
      setSubmitError('나만 보기 일기를 불러오지 못했어요. 새로고침한 뒤 다시 수정해 주세요.')
      return
    }

    if (duplicatePostId) {
      setSubmitError("이미 기록한 책이에요. '또 읽었어요'로 새 기록을 남겨 주세요.")
      return
    }

    if (selectedGroups.length === 0) {
      setSubmitError('읽어주면 좋은 시기를 하나 이상 골라주세요.')
      return
    }

    if (selectedReaction === null) {
      setSubmitError('우리 아이 반응을 선택해주세요.')
      return
    }

    if (selectedAmount === null) {
      setSubmitError('페이지당 글밥량을 선택해주세요.')
      return
    }

    // 주제 필수 (2026.12.04 운영자 — 주제 조합 찾기의 재료). 주제 목록을 못 불러온 경우엔 막지 않음(고를 수가 없으니)
    if (topicPicks.length === 0 && (taxonomy?.tags.length ?? 0) > 0) {
      setSubmitError('주제를 하나 이상 골라주세요.')
      return
    }

    if (!memo.trim()) {
      setSubmitError('그림책 일기를 입력해주세요.')
      return
    }
    // 대충 쓴 글 막기 — 공백·문장부호 빼고 5자 이상 (2026.12.04 운영자)
    if (!isDiaryLongEnough(memo)) {
      setSubmitError(DIARY_TOO_SHORT_MESSAGE)
      return
    }

    if (taxonomy?.preview) {
      setSubmitError('개발용 미리보기에서는 저장할 수 없어요 (DB 개편 전).')
      return
    }

    setIsSubmitting(true)
    setSubmitError('')
    setSubmitSuccess('')

    try {
      // 편집 모드: 속성(시기·반응·글밥량·주제·일기) + 선택한 책을 PATCH.
      // 책을 바꾸면 백엔드가 book을 찾거나 새로 만들어 posts.book_id를 갱신한다. 사진은 그대로.
      if (isEdit && editId) {
        // 참고사진 최종 목록(새·돌린 사진은 먼저 업로드)
        const editPhotoUrls = myUserId ? await uploadPhotos(myUserId) : undefined
        const res = await fetch(`/api/posts/${editId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            book_title: selectedBook.title,
            book_author: selectedBook.author,
            book_publisher: selectedBook.publisher,
            book_pub_date: selectedBook.pubDate,
            book_cover: selectedBook.cover,
            book_link: selectedBook.link,
            book_isbn13: selectedBook.isbn13,
            book_is_out_of_print: selectedBook.isOutOfPrint,
            book_description: selectedBook.description,
            groups: selectedGroups,
            child_reaction: selectedReaction,
            reading_amount: selectedAmount,
            tags: topicPicks.map((p) => ({ slug: p.slug, source: p.source })),
            is_board_book: isBoardBook,
            memo,
            diary_private: diaryPrivate,
            diary_date: diaryDate,
            photo_urls: editPhotoUrls,
          }),
        })
        const data = await res.json()
        if (!res.ok || data.error) throw new Error(data.error || '수정에 실패했습니다.')
        setSubmitSuccess('기록을 수정했어요.')
        router.push(`/posts/${editId}`)
        return
      }

      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        setSubmitError('로그인이 필요합니다.')
        setIsSubmitting(false)
        return
      }

      // 사진을 Storage에 업로드해 public URL 확보 (경로: {user_id}/{uuid}.{ext}, 돌린 사진은 실제로 돌려서)
      const uploadedUrls = photos.length > 0 ? await uploadPhotos(user.id) : []

      const payload = {
        user_id: user.id,
        book_title: selectedBook.title,
        book_author: selectedBook.author,
        book_publisher: selectedBook.publisher,
        book_pub_date: selectedBook.pubDate,
        book_cover: selectedBook.cover,
        book_link: selectedBook.link,
        book_isbn13: selectedBook.isbn13,
        book_is_out_of_print: selectedBook.isOutOfPrint,
        book_description: selectedBook.description,
        groups: selectedGroups,
        child_reaction: selectedReaction,
        reading_amount: selectedAmount,
        tags: topicPicks.map((p) => ({ slug: p.slug, source: p.source })),
        is_board_book: isBoardBook,
        memo,
        diary_private: diaryPrivate,
        diary_date: diaryDate,
        photo_urls: uploadedUrls,
        ...(againId ? { again_of: againId } : {}),
      }

      const response = await fetch('/api/recommend', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (response.status === 409 && data.existingPostId && selectedKey) {
        setDuplicate({ key: selectedKey, postId: data.existingPostId })
      }
      if (!response.ok || data.error) {
        throw new Error(data.error || '등록에 실패했습니다.')
      }

      // 완료 화면 — '책육아정원의 N번째 기록' + '내 기록 N번째' (2026.12.10 home-stats Step 3). 순번을 못 받으면 예전처럼 바로 기록 상세로
      if (data.postId && typeof data.recordOrdinal === 'number' && typeof data.myOrdinal === 'number') {
        if (data.myOrdinal === 1) track('first_record_saved')
        setDone({
          postId: data.postId,
          recordOrdinal: data.recordOrdinal,
          myOrdinal: data.myOrdinal,
          cover: selectedBook.cover,
          title: selectedBook.title,
          diaryDate,
        })
        return
      }
      setSubmitSuccess('기록을 남겼어요.')
      // 첫 기록이든 아니든 방금 쓴 기록 상세로 (2026.11.05)
      if (data.postId) {
        router.push(`/posts/${data.postId}`)
        return
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : '등록 중 오류가 발생했습니다.'
      )
      setIsSubmitting(false)
    }
  }

  // 첫 기록 흐름(책 고르기 전 = 책 찾기 화면 / 고른 뒤 = 진행 표시). ?book=으로 책이 정해져 들어오면 찾기 화면은 건너뜀
  const firstFlow = firstRecord && !isEdit && !isAgain && !curationMode
  const findOnly = firstFlow && !selectedBook && !bookParam
  // 고른 책을 지우거나(✕) 검색칸에 다시 입력하면 책 찾기 화면으로 돌아간다 — 검색칸이 새로 그려지므로 초점을 다시 준다(입력 중 키보드가 닫히지 않게)
  const wasFindOnly = useRef(findOnly)
  useEffect(() => {
    if (findOnly && !wasFindOnly.current) document.getElementById('book-search')?.focus()
    wasFindOnly.current = findOnly
  }, [findOnly])

  // 첫 기록 안내(2026.12.31 운영자 — '다섯 가지' 진행 표시 대신): 입력칸을 순서대로 하나씩 — 지금 차례인 칸에만 테두리, 채우면 다음 칸으로 테두리가 옮겨 가고 그 칸으로 스크롤.
  // 완료 판정은 저장할 때의 검사와 같은 조건(handleSubmit). 주제 목록을 못 불러왔으면 주제 칸은 완료로. 다 채우면 '기록 남기기' 버튼을 감싼다
  const stepFlags: boolean[] | null = firstFlow && selectedBook
    ? [
        selectedGroups.length > 0,
        selectedReaction !== null,
        selectedAmount !== null,
        topicPicks.length > 0 || (taxonomy?.tags.length ?? 0) === 0,
        isDiaryLongEnough(memo),
      ]
    : null
  const currentStep = stepFlags ? stepFlags.indexOf(false) : -1 // -1 = 없음(첫 기록 아님) / 5 = 다 채움
  const stepKey = stepFlags ? stepFlags.map((f) => (f ? 1 : 0)).join('') : ''
  // 시기는 여러 개 고를 수 있어서, 첫 시기를 누르면 테두리를 바로 넘기지 않고 1초 머문다(그 사이 '여러 개 선택할 수 있어요'에 밑줄 모션).
  // 다른 칸을 먼저 누르면(stepKey가 또 바뀌면) 그 즉시 넘어감. 아이 생일로 미리 체크된 시기는 처음부터 완료라 이 모션 없음
  const [holdPeriod, setHoldPeriod] = useState(false)
  const [periodHint, setPeriodHint] = useState(false)
  const prevKeyRef = useRef('')
  const holdTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    const prev = prevKeyRef.current
    prevKeyRef.current = stepKey
    if (prev && stepKey && prev[0] === '0' && stepKey[0] === '1' && prev.slice(1) === stepKey.slice(1)) {
      setPeriodHint(true)
      setHoldPeriod(true)
      window.clearTimeout(holdTimer.current)
      holdTimer.current = window.setTimeout(() => setHoldPeriod(false), 1000)
    } else if (holdPeriod) {
      window.clearTimeout(holdTimer.current)
      setHoldPeriod(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- holdPeriod는 읽기만(의존성에 넣으면 끄는 순간 다시 돈다)
  }, [stepKey])
  useEffect(() => () => window.clearTimeout(holdTimer.current), [])
  const stepIndex = stepFlags ? (holdPeriod ? 0 : currentStep === -1 ? 5 : currentStep) : -1
  const prevStepRef = useRef<number | null>(null)
  useEffect(() => {
    const prev = prevStepRef.current
    prevStepRef.current = stepKey ? stepIndex : null
    // 처음 그려질 때(책을 막 골랐을 때)는 그대로 두고, 한 칸을 채워 차례가 바뀌었을 때만 다음 칸으로
    if (!stepKey || prev === null || prev === stepIndex) return
    // 일기를 치는 중에 5자가 되어 다 채워진 경우엔 스크롤하지 않는다(휴대폰 키보드 위로 글칸이 밀려 나가지 않게) — 버튼 링만
    if (stepIndex === 5 && document.activeElement?.tagName === 'TEXTAREA') return
    const el = document.querySelector(stepIndex === 5 ? '[data-step="submit"]' : `[data-step="${stepIndex}"]`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [stepKey, stepIndex])
  // 칸 테두리: 지금 차례 = 올리브 테두리, 그 외 = 투명(자리 고정). 첫 기록이 아니면 아무것도 안 붙임
  const stepBox = (i: number) =>
    stepFlags ? `relative -mx-2 rounded-xl border-2 px-2 py-2 transition-colors ${stepIndex === i ? 'border-main/70' : 'border-transparent'}` : ''
  const stepDone = (i: number) =>
    stepFlags && stepFlags[i] ? (
      <span aria-label="입력했어요" className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-main/15 text-main">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    ) : null

  // 개발 확인용: 완료 화면 미리보기(/recommend/create?donePreview=1 | =first, 개발 서버·Vercel 미리보기만 — 저장 안 함)
  if (isDevPreviewHost() && searchParams.get('donePreview') === '1') {
    return <RecordDoneScreen done={{ postId: 'preview', recordOrdinal: 1249, myOrdinal: 9 }} />
  }
  if (isDevPreviewHost() && searchParams.get('donePreview') === 'first') {
    return <FirstRecordDoneScreen recordOrdinal={701} diaryDate={searchParams.get('date') || todayKST()} cover="" title="나 진짜 화났어!" />
  }

  // 로그인 확인 전에는 폼을 그리지 않는다 (비로그인 진입 시 폼 깜빡임·오작동 방지)
  if (!authChecked) {
    return <main className="min-h-screen bg-bg" />
  }

  // 저장 완료 화면 — 같은 주소에서 폼 대신(새 화면을 늘리지 않음, WORK_ORDER 3장 ②). 첫 기록은 캘린더 완료 화면(2026.12.31)
  if (done) {
    if (done.myOrdinal === 1) return <FirstRecordDoneScreen recordOrdinal={done.recordOrdinal} diaryDate={done.diaryDate} cover={done.cover} title={done.title} />
    return <RecordDoneScreen done={done} />
  }

  const canScan = typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'

  // 책 검색칸(+자동완성·바코드) — 일반 화면과 첫 기록 '책 찾기' 화면이 같은 것을 쓴다
  const searchBox = (
    <>
      <div className="relative">
        <input
          id="book-search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            if (selectedBook) setSelectedBook(null)
          }}
          onFocus={() => {
            if (books.length > 0) setShowDropdown(true)
          }}
          onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
          placeholder="제목, 작가, ISBN으로 검색"
          autoComplete="off"
          className="w-full rounded-xl border border-gray-200 py-2 pl-3 pr-12 text-sm outline-none focus:border-main"
        />
        {loading ? (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">검색 중…</span>
        ) : (
          // 바코드 스캔 (2026.10.30) — 카메라를 쓸 수 있는 브라우저에서만
          canScan && (
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              aria-label="카메라로 바코드 찍어 찾기"
              className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-text/60"
            >
              <CameraIcon />
            </button>
          )
        )}

        {showDropdown && books.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
            {books.map((book) => (
              <li key={book.isbn13 || book.link}>
                <button
                  type="button"
                  // blur가 click보다 먼저 발생해 선택이 취소되는 것 방지
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectBook(book)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-muted"
                >
                  <BookCover src={book.cover} title={book.title} size="sm" className="h-14 w-10 flex-shrink-0 rounded" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text">{book.title}</span>
                    <span className="block truncate text-xs text-gray-500">{book.author}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
      {scanOpen && <BarcodeScanner onDetected={handleBarcode} onClose={() => setScanOpen(false)} />}
      {showDropdown && !loading && books.length === 0 && query.trim().length >= 2 && (
        <p className="mt-2 text-sm text-gray-400">검색 결과가 없어요.</p>
      )}
    </>
  )

  // 첫 기록 — 책을 고르기 전: 책 찾기만 (지시서 screens/05, 톤은 기존 폼에 맞춤 — 2026.12.31 운영자 2안). 다른 입력칸은 모두 숨김
  if (findOnly) {
    return (
      <main className="flex min-h-screen flex-col bg-bg text-text">
        <header className="sticky top-0 z-30 flex items-center justify-center border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
          <h1 className="text-base font-semibold">책 기록하기</h1>
        </header>
        <div className="mx-auto w-full max-w-md flex-1 px-4 pb-10 pt-5" style={{ wordBreak: 'keep-all' }}>
          <h2 className="px-1 text-[22px] font-bold leading-snug tracking-tight">
            오늘 아이와
            <br />
            어떤 책을 읽었나요?
          </h2>
          <p className="mt-1.5 px-1 text-sm text-text/60">예전에 읽은 책도, 집에 있는 책도 좋아요.</p>

          {/* 바코드 카드 — 카메라를 쓸 수 있을 때만. 카드 전체가 '찍기'. 주 행동이라 올리브 */}
          {canScan && (
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              className="relative mt-4 block h-[196px] w-full overflow-hidden rounded-2xl bg-main text-left text-white shadow-sm"
            >
              <svg aria-hidden viewBox="0 0 342 252" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMaxYMid slice">
                <g transform="translate(-16 4) rotate(-7 230 170)">
                  <path d="M150 84h176v210H150z" fill="#E98363" />
                  <path d="M316 84h10v210h-10z" fill="#CF6A4B" />
                  <rect x="168" y="106" width="96" height="7" rx="3.5" fill="#F7C2AE" />
                  <rect x="168" y="122" width="70" height="7" rx="3.5" fill="#F7C2AE" />
                  <rect x="196" y="158" width="104" height="66" rx="4" fill="#FFFFFF" />
                  <path d="M208 170v34M213 170v34M221 170v34M225 170v34M233 170v34M241 170v34M245 170v34M254 170v34M259 170v34M267 170v34M272 170v34M280 170v34M287 170v34" stroke="#2F2922" strokeWidth="2.6" />
                  <path d="M208 213h79" stroke="#2F2922" strokeWidth="4" strokeDasharray="4 3" />
                </g>
                <path transform="translate(-16 4)" d="M188 160v-18h18M312 126h18v18M338 206v18h-18M214 240h-18v-18" fill="none" stroke="#FBF6EC" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <b className="absolute left-4 top-4 text-[17px] font-semibold leading-snug tracking-tight">
                책 뒷면 바코드를
                <br />
                찍으면 바로 찾아요
              </b>
              <span className="absolute bottom-4 left-4 flex h-10 items-center gap-1.5 rounded-xl bg-bg px-4 text-sm font-semibold text-main">
                <CameraIcon className="h-5 w-5" />
                찍기
              </span>
            </button>
          )}

          <section className="mt-4 rounded-2xl bg-surface p-4 shadow-sm">
            <label htmlFor="book-search" className="mb-2 block text-sm font-medium">
              {canScan ? '책이 옆에 없다면' : '책 검색'}
              {/* 단행본 지향 안내 (2026.11.04 운영자) */}
              <span className="ml-1 text-xs font-normal text-text/45">(전집 말고 단행본 그림책을 기록해요)</span>
            </label>
            {searchBox}
          </section>
        </div>
        <BottomTabBar />
      </main>
    )
  }

  return (
    <main className="flex min-h-screen flex-col bg-bg text-text">
      {/* 다른 화면과 같은 상단 고정 헤더 — 아이폰 앱에서 시계와 겹치지 않게 pt-safe-3 (2026.11.13) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        {/* 새 기록: 왼쪽 버튼 없음(홈은 하단 탭 바). 수정: 들어온 화면으로 돌아가기 —
            iOS 앱은 뒤로 가기 제스처가 없어 버튼이 필요. 바로 열린 경우(기록 없음)엔 그 기록 상세로. */}
        {isEdit || isAgain ? (
          <button
            type="button"
            onClick={() => {
              if (!confirmLeave()) return
              if (window.history.length > 1) router.back()
              else router.push(`/posts/${loadId}`)
            }}
            className="w-16 py-1 text-left text-sm text-main"
          >
            ‹ 뒤로
          </button>
        ) : (
          <div className="w-16" />
        )}
        <h1 className="text-base font-semibold">
          {isEdit ? '기록 수정' : curationMode ? '큐레이션 등록' : '책 기록하기'}
        </h1>
        <div className="w-16 text-right text-xs font-medium text-main">
          {isAgain && againDays ? `${againDays.filter((d) => d <= diaryDate).length + 1}번째 기록` : ''}
        </div>
      </header>
      <div className="mx-auto w-full max-w-md flex-1 px-4 pb-10 pt-4">

        {/* 운영자 전용: 큐레이션으로 등록 — 체크하면 기록 대신 큐레이션 칸으로(기록·통계에 안 섞임) */}
        {isOperator && !isEdit && !isAgain && (
          <div className="mb-4 rounded-2xl border border-dashed border-main/40 bg-surface px-4 py-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={curation}
                onChange={(e) => {
                  const on = e.target.checked
                  setCuration(on)
                  setSubmitError('')
                  try {
                    if (on) sessionStorage.setItem(CURATION_KEY, '1')
                    else sessionStorage.removeItem(CURATION_KEY)
                  } catch {
                    // 저장소를 못 쓰면 이번 화면만
                  }
                }}
                className="h-4 w-4 accent-main"
              />
              큐레이션으로 등록 <span className="text-xs font-normal text-text/45">(운영자만 보여요)</span>
            </label>
            {curation && (
              <p className="mt-1 text-xs text-text/50">기록은 남지 않고, 책·추천 시기·주제가 큐레이션으로 들어가요. 같은 책은 시기·주제가 더해져요.</p>
            )}
            {curationDone && (
              <p className="mt-2 rounded-xl bg-main/10 px-3 py-2 text-xs text-text/80">
                ‘{curationDone.title}’을 큐레이션에 넣었어요 ·{' '}
                <Link href={`/book/${encodeURIComponent(curationDone.bookKey)}`} className="font-medium text-main underline underline-offset-2">
                  책 보기
                </Link>
              </p>
            )}
          </div>
        )}

        {((!isEdit && !isAgain) || changingBook) && (
        <section className={`rounded-2xl bg-surface p-4 shadow-sm ${isEdit ? 'mt-4' : ''}`}>
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="book-search" className="block text-sm font-medium">
              {changingBook ? '다른 책으로 바꾸기' : '책 검색'}
              {/* 단행본 지향 안내 (2026.11.04 운영자) — 검색 자체는 모든 책이 나오므로 '기록해요'로 안내 */}
              <span className="ml-1 text-xs font-normal text-text/45">(전집 말고 단행본 그림책을 기록해요)</span>
            </label>
            {/* 변경 취소 → 원래 고른 책으로 복원 */}
            {changingBook && initialBook && (
              <button
                type="button"
                onClick={() => {
                  setChangingBook(false)
                  setSelectedBook(initialBook)
                  setQuery(initialBook.title)
                  setBooks([])
                  setShowDropdown(false)
                }}
                className="text-xs font-medium text-text/50"
              >
                취소
              </button>
            )}
          </div>
          {searchBox}
        </section>
        )}

        {selectedBook && !changingBook && (
          <section className="mt-4 rounded-2xl bg-surface p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs text-gray-500">선택한 책</p>
              {/* 편집 모드: 잘못 고른 책을 다른 책으로 교체할 수 있게 한다 */}
              {isEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setChangingBook(true)
                    setQuery('')
                    setBooks([])
                  }}
                  className="text-xs font-medium text-main"
                >
                  책 변경
                </button>
              )}
              {/* 새 기록: 잘못 고른 책을 지우고 다시 검색 (2026.11.03). 재독은 책 고정 */}
              {!isEdit && !isAgain && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBook(null)
                    setQuery('')
                    setBooks([])
                    document.getElementById('book-search')?.focus()
                  }}
                  aria-label="선택한 책 지우기"
                  className="-mr-1 flex h-7 w-7 items-center justify-center rounded-full text-text/40 hover:bg-surface-muted"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                    <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </div>
            <div className="mt-2 flex gap-3">
              <BookCover
                src={selectedBook.cover}
                title={selectedBook.title}
                size="md"
                className="h-24 w-16 rounded-md"
              />
              <div>
                <h2 className="font-semibold">{selectedBook.title}</h2>
                <p className="text-sm text-gray-600">{selectedBook.author}</p>
                <p className="text-xs text-gray-500">
                  {selectedBook.publisher} · {selectedBook.pubDate}
                </p>
              </div>
            </div>
            {curationInfo && (curationInfo.curated || curationInfo.records > 0) && (
              <div className="mt-3 space-y-1 rounded-xl bg-point/10 px-3 py-2.5 text-xs text-text/80">
                {curationInfo.curated && (
                  <p className="font-medium">
                    이미 큐레이션에 있는 책이에요 ·{' '}
                    <Link href={`/book/${encodeURIComponent(selectedKey ?? '')}`} className="text-main underline underline-offset-2">
                      책 보기
                    </Link>
                  </p>
                )}
                {curationInfo.records > 0 && (
                  <p>양육자 기록이 {curationInfo.records}개 있는 책이에요. 홈에는 기록 기준으로 보여요.</p>
                )}
              </div>
            )}
            {duplicatePostId && !curationMode && (
              <div className="mt-3 rounded-xl bg-point/10 px-3 py-2.5 text-xs text-text/80">
                <p className="font-medium">이미 기록한 책이에요.</p>
                {/* 기록 보기(거기서 수정) / 또 읽었어요(재독 새 기록 — 가장 최근 기록 값으로 채움) (2026.11.23 운영자) */}
                <div className="mt-2 flex gap-2">
                  <Link
                    href={`/posts/${duplicatePostId}`}
                    className="rounded-full bg-surface px-3 py-1.5 font-medium text-text/70"
                  >
                    기록 보기
                  </Link>
                  <Link
                    href={`/recommend/create?again=${duplicatePostId}`}
                    className="rounded-full bg-surface px-3 py-1.5 font-medium text-text/70"
                  >
                    또 읽었어요
                  </Link>
                </div>
              </div>
            )}
          </section>
        )}

        <section className="mt-4 space-y-4 rounded-2xl bg-surface p-4 shadow-sm">
          <div data-step="0" className={stepBox(0)}>
            {stepDone(0)}
            <p className="mb-1 text-sm font-medium">이 시기 아이가 읽으면 좋아요</p>
            <p className="mb-3 text-xs text-text/50">
              읽어주면 좋은 시기를 직접 골라주세요.{' '}
              {/* 첫 기록에서 첫 시기를 고르면 밑줄이 그어지는 모션(동작 줄이기면 밑줄만) — 하나 더 골라도 된다는 신호 */}
              <span className={`whitespace-nowrap ${periodHint ? hintStyles.underline : ''}`}>여러 개 선택할 수 있어요.</span>
            </p>

            {/* 시기 아이콘 칩 — 6등분 그리드로 간격 균일(라벨 겹침 방지). 씨앗→어른 순서형 유지 */}
            <div className="grid grid-cols-6 gap-1">
              {RECOMMEND_GROUPS.map((group) => {
                const selected = selectedGroups.includes(group.value)
                return (
                  <button
                    key={group.value}
                    type="button"
                    onClick={() => toggleGroup(group.value)}
                    aria-pressed={selected}
                    className="flex flex-col items-center gap-1"
                  >
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-lg transition-shadow ${
                        selected
                          ? `${group.selectedClass} ring-2 ring-main/60 ring-offset-1`
                          : 'bg-surface-muted'
                      }`}
                    >
                      {group.emoji}
                    </span>
                    {/* 연령 범위(개월=M, 살=Y). 그리드 등분이라 라벨이 균일하게 배치됨 */}
                    <span
                      className={`text-center text-[9px] leading-tight tracking-tight ${
                        selected ? 'font-semibold text-text' : 'text-text/50'
                      }`}
                    >
                      {group.ageLabel}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {!curationMode && (
          <div data-step="1" className={stepBox(1)}>
            {stepDone(1)}
            <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
              우리 아이 반응
              <button
                type="button"
                onClick={() => setShowReactionInfo((v) => !v)}
                aria-label="우리 아이 반응 안내"
                aria-expanded={showReactionInfo}
                className="flex h-4 w-4 items-center justify-center rounded-full border border-text/30 text-[10px] text-text/50"
              >
                i
              </button>
            </p>
            {showReactionInfo && (
              <p className="mb-2 rounded-xl bg-surface-muted px-3 py-2 text-xs text-text/60">
                솔직한 반응이 다른 양육자들에게 도움이 돼요
              </p>
            )}
            <div className="flex gap-2">
              {CHILD_REACTIONS.map((reaction) => (
                <button
                  key={reaction.value}
                  type="button"
                  onClick={() => setSelectedReaction(reaction.value)}
                  className={`flex flex-1 flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-sm ${
                    selectedReaction === reaction.value
                      ? 'bg-main text-white'
                      : 'bg-surface-muted text-text'
                  }`}
                >
                  <span className="text-lg">{reaction.emoji}</span>
                  <span className="text-xs">{reaction.label}</span>
                </button>
              ))}
            </div>
          </div>
          )}

          <div data-step="2" className={stepBox(2)}>
            {stepDone(2)}
            <p className="mb-2 text-sm font-medium">
              페이지당 글밥량{curationMode && <span className="ml-1 text-xs font-normal text-text/45">(선택)</span>}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {amountOptions.map((level) => {
                const selected = selectedAmount === level
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setSelectedAmount(level)}
                    className={`rounded-2xl px-3 py-2 text-left text-sm ${
                      selected ? 'bg-point text-white' : 'bg-surface-accent text-text'
                    }`}
                  >
                    <span className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <span
                          key={i}
                          className={`h-1.5 w-4 rounded-full ${
                            i <= level
                              ? selected
                                ? 'bg-white'
                                : 'bg-main'
                              : selected
                                ? 'bg-white/30'
                                : 'bg-main/20'
                          }`}
                        />
                      ))}
                    </span>
                    <div className="mt-1.5 text-xs opacity-80">{densityHint(level)}</div>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={isBoardBook}
                onChange={(e) => setIsBoardBook(e.target.checked)}
                className="h-4 w-4 accent-main"
              />
              보드북이에요
            </label>
            <p className="mt-1 text-xs text-text/50">
              두껍고 튼튼한 보드북(조작·팝업 포함)인가요? 씨앗·새싹 시기에 유용한 정보예요.
            </p>
          </div>

          <div data-step="3" className={stepBox(3)}>
          {stepDone(3)}
          <TopicPicker
            taxonomy={taxonomy}
            picks={topicPicks}
            onChange={setTopicPicks}
            bookTitle={selectedBook?.title ?? ''}
            bookDescription={selectedBook?.description ?? ''}
            bookNames={selectedBook ? [selectedBook.publisher, ...selectedBook.author.split(',')] : []}
            bookKey={selectedBook ? selectedBook.isbn13 || selectedBook.link || selectedBook.title : null}
          />
          </div>

          {!curationMode && (
          <div>
            <div data-step="4" className={stepBox(4)}>
            {stepDone(4)}
            {/* 제목 줄 오른쪽 = 일기 날짜(기본 오늘, 눌러서 휴대폰 날짜 선택기). 그날 아이 나이는 표시 안 함(2026.11.19 운영자) */}
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-medium">그림책 일기</p>
              <label className="relative flex items-center gap-1 rounded-full bg-surface-muted px-3 py-1 text-xs text-text/70">
                📅 {formatYmd(diaryDate)}
                {diaryDate === todayKST() && <span className="text-text/40">(오늘)</span>}
                <span className="text-text/40">›</span>
                <input
                  type="date"
                  value={diaryDate}
                  max={todayKST()}
                  min="2000-01-01"
                  onChange={(e) => e.target.value && setDiaryDate(e.target.value)}
                  aria-label="일기 날짜"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            </div>
            <textarea
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              rows={4}
              placeholder={`최소 ${DIARY_MIN_CHARS}자 이상으로 읽어주기 꿀팁, 아이와 나눈 대화 등을 자유롭게 적어보세요.`}
              aria-describedby="diary-count"
              maxLength={DIARY_MAX_CHARS}
              className="block w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-main"
            />
            {/* 일기 칸 바로 아래 한 줄: 왼쪽 '🔒 나만 보기'(일기에 딸린 설정이라 칸에 붙여 둠), 오른쪽 글자 수 (2026.12.04 운영자)
                - '비공개'보다 '나만 보기': 누가 보는지가 바로 읽히고, 상세·책 페이지의 '🔒 나만 보기' 표시와 같은 말
                - 안내('반응·시기는 다른 양육자에게 보여요')는 켰을 때만 — 평소엔 한 줄로 짧게
                - 글자 수: 최소 5자 전엔 '3 / 최소 5자', 채우면 '12자'. 공백·문장부호는 안 셈(lib/diaryText) */}
            <div className="mt-1 flex items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-text/70">
                <input
                  type="checkbox"
                  checked={diaryPrivate}
                  onChange={(e) => setDiaryPrivate(e.target.checked)}
                  className="h-3.5 w-3.5 accent-main"
                />
                🔒 나만 보기
              </label>
              <p id="diary-count" aria-live="polite" className="text-[11px] tabular-nums text-text/45">
                {diaryCharCount(memo) < DIARY_MIN_CHARS
                  ? `${diaryCharCount(memo)} / 최소 ${DIARY_MIN_CHARS}자`
                  : `${diaryCharCount(memo)}자`}
              </p>
            </div>
            {diaryPrivate && <p className="mt-0.5 text-[11px] text-text/45">일기 글만 숨겨요. 반응·시기는 다른 양육자에게 보여요</p>}
            </div>

            {/* 참고사진 — 새 기록·수정 모두 (2026.11.06): 촬영/파일 선택으로 추가, 사진마다 회전·교체·삭제 */}
            <div className="mt-3">
              <label className="mb-2 block text-sm font-medium">참고사진 (선택 · 최대 {PHOTO_MAX}장)</label>
              <p className="mb-2 text-xs text-text/50">
                기록에 꼭 필요하진 않아요. 책의 한 장면 등 참고할 사진이 있으면 올려주세요.
              </p>
              {/* 숨긴 입력: 촬영(카메라 바로 열기) / 파일 선택(여러 장) / 교체(한 장) */}
              <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} className="hidden" />
              <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" />
              <input ref={replaceInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              {photos.length < PHOTO_MAX && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReplaceIndex(null)
                      cameraInputRef.current?.click()
                    }}
                    className="flex-1 rounded-xl border border-main/40 px-3 py-2 text-sm text-main"
                  >
                    📷 촬영
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplaceIndex(null)
                      fileInputRef.current?.click()
                    }}
                    className="flex-1 rounded-xl border border-main/40 px-3 py-2 text-sm text-main"
                  >
                    🖼 사진 선택
                  </button>
                </div>
              )}
              {photos.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {photos.map((photo, index) => (
                    <div key={photo.key}>
                      <div className="relative h-24 w-full overflow-hidden rounded-xl bg-surface-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.url}
                          alt={`참고사진 ${index + 1}`}
                          style={{ transform: `rotate(${photo.rotation}deg)` }}
                          className="h-full w-full object-contain transition-transform"
                        />
                        <button
                          type="button"
                          onClick={() => removePhoto(index)}
                          aria-label="사진 삭제"
                          className="absolute right-1 top-1 rounded-full bg-black/60 px-1.5 text-xs text-white"
                        >
                          ×
                        </button>
                      </div>
                      <div className="mt-1 flex justify-center gap-3 text-[11px] text-text/60">
                        <button type="button" onClick={() => rotatePhoto(index)} className="underline-offset-2 hover:underline">
                          ↻ 회전
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplaceIndex(index)
                            replaceInputRef.current?.click()
                          }}
                          className="underline-offset-2 hover:underline"
                        >
                          교체
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          )}
        </section>

        <section className="mt-4 space-y-3">
          {submitError && (
            <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{submitError}</p>
          )}
          {submitSuccess && (
            <p className="rounded-xl bg-green-50 p-3 text-sm text-green-700">
              {submitSuccess}
            </p>
          )}
          <button
            type="button"
            data-step="submit"
            onClick={handleSubmit}
            disabled={isSubmitting || alreadyCurated}
            className={`w-full rounded-2xl bg-main px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 ${stepIndex === 5 ? 'ring-4 ring-main/30' : ''}`}
          >
            {curationMode
              ? isSubmitting
                ? '넣는 중...'
                : '큐레이션에 넣기'
              : isEdit
              ? isSubmitting
                ? '수정 중...'
                : '수정 완료'
              : isSubmitting
                ? '기록 중...'
                : '기록 남기기'}
          </button>
        </section>
      </div>
      <BottomTabBar />
    </main>
  )
}

// 수정(?edit=)↔새 기록 사이를 오가면 폼을 새로 만든다 — 수정 화면에서 하단 '기록하기' 탭을 누르면
// 같은 화면이 재사용돼, 옛 기록 내용이 남은 '새 기록' 폼으로 저장(중복 기록)되는 것을 막는다.
function RecommendCreateKeyed() {
  const params = useSearchParams()
  const editId = params.get('edit')
  const againId = params.get('again')
  return <RecommendCreateInner key={editId ? `edit-${editId}` : againId ? `again-${againId}` : 'new'} />
}

// useSearchParams는 Suspense 경계가 필요하다 (Next.js CSR bailout)
export default function RecommendCreatePage() {
  return (
    <Suspense fallback={null}>
      <RecommendCreateKeyed />
    </Suspense>
  )
}
