'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { openLoginSheet } from '@/components/auth/LoginSheet'
import { PERIOD_ICONS } from '@/components/about/periodIcons'
import {
  endTutorial,
  getTutorialStep,
  markTutorialFromHome,
  markTutorialSeen,
  postOnboarded,
  setTutorialStep,
} from '@/lib/tutorial'
import { track } from '@/lib/ga'
import logo from '@/app/about/logo.png'
import styles from './tutorial.module.css'
import type { HomeStep, TutorialWho } from './HomeTutorialGate'

// 홈 첫 방문 튜토리얼 본체 (2026.12.31, 지시서 3절 — 시안 source/Main·S1~S4.dc.html 값 그대로)
// 환영 카드 → 1 시기(더보기 체험) → 2 주제 → 3 검색 → 4 기록하기. 모든 단계에 '건너뛰기'.
// - 표적은 data-tour 요소의 getBoundingClientRect()로 매번 계산(공지 띠·앱 안내 띠·기기마다 높이가 다름). 화면 크기가 바뀌면 다시.
// - 구멍 뚫린 막: #2F4526 80%(구멍 = box-shadow), 글이 있는 종이: #2F4526 불투명. PC에서도 최대 430px 가운데 안에서만 덮음.
// - 뒤 화면은 스크롤 잠금, 초점은 안에 머묾. 휴대폰 뒤로 가기 = 이전 단계(환영·1단계에선 닫기 — history에 한 칸만 얹어 둔다, LibraryRegionSheet 방식).
// - 1단계 '더보기' → sessionStorage 단계를 'group'으로 두고 실제 더보기 화면으로. 돌아오면 문지기(HomeTutorialGate)가 이어 준다.
// - 높이가 모자라면: 여섯 시기 그림 숨김 → 3단계 예시 카드 축소 → 책장 그림 축소. 제목·설명·버튼은 항상 보이게(종이 안 스크롤이 마지막 안전장치).

const DIM = 'rgba(47,69,38,.8)'
const PAPER = '#2F4526'
const MIN_SHEET = 300 // 종이 최소 높이(px) — 제목·설명·버튼이 들어가는 최소
const PERIOD_SIZES = [38, 42, 46, 50, 54, 46]
const BOOKMARKS = [
  { text: '잠들기 싫어할 때', cat: '몸·생활', width: 322, bg: '#F6DDB2', catColor: '#6B4E1C' },
  { text: '동생이 생겼을 때', cat: '가족', width: 286, bg: '#F2B08E', catColor: '#5E2F17' },
  { text: '어린이집에 처음 갈 때', cat: '친구·세상', width: 350, bg: '#C6D6AE', catColor: '#35502A' },
]

type Hole = { left: number; top: number; width: number; height: number; radius: string }
type Geom = { hole: Hole | null; sheetTop: number; sheetBottom: number; more: { right: number; top: number } | null }
type Book = { cover: string | null; title: string }

// 예시용 책: 홈 첫 섹션(표적)의 앞 3권 표지·제목 — 이미 화면에 있는 값을 읽는다(이 컴포넌트는 브라우저에서만 그려짐)
function readSectionBooks(): Book[] {
  if (typeof document === 'undefined') return []
  const sec = document.querySelector('[data-tour="group"]')
  const links = sec ? Array.from(sec.querySelectorAll<HTMLAnchorElement>('a[href^="/book/"]')).slice(0, 3) : []
  return links.map((a) => ({
    cover: a.querySelector('img')?.getAttribute('src') ?? null,
    title: (a.querySelector('p')?.textContent ?? '').trim(),
  }))
}

export default function HomeTutorial({
  initialStep,
  who,
  isLoggedIn,
  onClose,
}: {
  initialStep: HomeStep
  who: TutorialWho
  isLoggedIn: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const [step, setStep] = useState<HomeStep>(initialStep)
  const [geom, setGeom] = useState<Geom | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [books] = useState<Book[]>(readSectionBooks)
  const innerRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const stepRef = useRef<HomeStep>(initialStep)
  const closingRef = useRef(false)
  const aliveRef = useRef(true) // 닫힌 뒤엔 남은 측정 프레임이 아무것도 안 하게
  const frameRef = useRef<number | undefined>(undefined)
  const retryRef = useRef<number | undefined>(undefined)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
    stepRef.current = step
  })

  // '봤음' — 환영 카드에서 어느 버튼이든 누르거나 닫을 때(다시 보기에선 바꾸지 않음)
  const seen = useCallback(() => {
    if (who === 'replay') return
    markTutorialSeen()
    if (isLoggedIn) void postOnboarded()
  }, [who, isLoggedIn])

  // ── 표적 재기 ──
  const measure = useCallback((s: HomeStep, scroll: boolean) => {
    const inner = innerRef.current
    if (!inner) return
    const apply = () => {
      const ir = inner.getBoundingClientRect()
      const w = ir.width
      const h = ir.height
      setSize({ w, h })
      const rel = (r: DOMRect) => ({ left: r.left - ir.left, top: r.top - ir.top, right: r.right - ir.left, bottom: r.bottom - ir.top, width: r.width, height: r.height })
      // 종이는 최소 MIN_SHEET 높이를 지킨다 — 표적이 화면 대부분을 차지하면(가로 모드·아주 낮은 창) 표적 위로 올라와서라도 버튼이 보이게
      const setGeomClamped = (g: Geom) => setGeom(g.sheetBottom === 0 && h - g.sheetTop < MIN_SHEET ? { ...g, sheetTop: Math.max(0, h - MIN_SHEET) } : g)
      if (s === 'welcome') return setGeom({ hole: null, sheetTop: 0, sheetBottom: 0, more: null })
      if (s === 1) {
        const sec = document.querySelector('[data-tour="group"]')
        const moreEl = document.querySelector('[data-tour="group-more"]')
        if (!sec) return setGeom({ hole: null, sheetTop: Math.round(h * 0.5), sheetBottom: 0, more: null })
        const r = rel(sec.getBoundingClientRect())
        const hole = { left: 8, top: r.top - 2, width: w - 16, height: r.height + 4, radius: '18px' }
        const m = moreEl ? rel(moreEl.getBoundingClientRect()) : null
        return setGeomClamped({ hole, sheetTop: hole.top + hole.height + 6, sheetBottom: 0, more: m ? { right: w - m.right, top: m.top + (m.height - 32) / 2 } : null })
      }
      if (s === 2) {
        const el = document.querySelector('[data-tour="topics"]')
        if (!el) return setGeom({ hole: null, sheetTop: 160, sheetBottom: 0, more: null })
        const r = rel(el.getBoundingClientRect())
        const hole = { left: 8, top: r.top + 8, width: w + 40, height: r.height - 8, radius: '24px 0 0 24px' }
        return setGeomClamped({ hole, sheetTop: hole.top + hole.height + 14, sheetBottom: 0, more: null })
      }
      if (s === 3) {
        const el = document.querySelector('[data-tour="search"]')
        if (!el) return setGeom({ hole: null, sheetTop: 108, sheetBottom: 0, more: null })
        const r = rel(el.getBoundingClientRect())
        const cx = r.left + r.width / 2
        const cy = r.top + r.height / 2
        const hole = { left: cx - 23, top: cy - 23, width: 46, height: 46, radius: '50%' }
        return setGeomClamped({ hole, sheetTop: hole.top + hole.height + 15, sheetBottom: 0, more: null })
      }
      const el = document.querySelector('[data-tour="record-tab"]')
      if (!el) return setGeom({ hole: null, sheetTop: 0, sheetBottom: 90, more: null })
      const r = rel(el.getBoundingClientRect())
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      const hole = { left: cx - 29, top: cy - 29, width: 58, height: 58, radius: '50%' }
      setGeom({ hole, sheetTop: 0, sheetBottom: h - (hole.top - 4), more: null })
    }
    // 표적이 보이는 위치로 스크롤: 1단계는 섹션이 머리글 바로 아래, 2·3단계는 맨 위. 재기 직전에 한다(뒤로 가기로 돌아온 홈은 Next가 예전 스크롤 위치를 되돌리므로)
    const place = () => {
      if (!scroll) return
      document.body.style.overflow = '' // 잠깐 풀고 스크롤
      if (s === 1) {
        const sec = document.querySelector('[data-tour="group"]')
        const header = document.querySelector('[data-tour="search"]')?.closest('header')
        if (sec) {
          const headerBottom = header ? header.getBoundingClientRect().bottom : 0
          window.scrollBy({ top: sec.getBoundingClientRect().top - headerBottom - 8 })
        }
      } else if (s === 2 || s === 3) {
        window.scrollTo(0, 0)
      }
    }
    const run = () => {
      if (!aliveRef.current) return
      place()
      apply()
      document.body.style.overflow = 'hidden'
    }
    // 닫힌 뒤(언마운트·close)에 남은 프레임이 스크롤을 다시 잠그지 않게 aliveRef를 본다
    if (frameRef.current !== undefined) cancelAnimationFrame(frameRef.current)
    if (retryRef.current !== undefined) window.clearTimeout(retryRef.current)
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = requestAnimationFrame(() => {
        run()
        // 늦게 오는 스크롤 복원(뒤로 가기)·글꼴 로딩으로 위치가 바뀌었을 수 있어 한 번 더
        retryRef.current = window.setTimeout(run, 350)
      })
    })
  }, [])

  // 단계가 바뀔 때: 표적 재기 + 초점 + GA
  useEffect(() => {
    measure(step, true)
    if (typeof step === 'number') track('tutorial_step', { step })
    const t = window.setTimeout(() => dialogRef.current?.focus(), 50)
    return () => window.clearTimeout(t)
  }, [step, measure])

  // 화면 크기 변화 — 스크롤 없이 다시 재기
  useEffect(() => {
    const onResize = () => measure(stepRef.current, false)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [measure])

  // 시작 GA + 뒤로 가기 처리(한 칸만 얹음) + 스크롤 잠금 해제
  useEffect(() => {
    if (initialStep === 'welcome' || who === 'replay') track('tutorial_start', { who })
    const st = window.history.state ?? {}
    if (!st.__tour) window.history.pushState({ ...st, __tour: 1 }, '')
    const onPop = () => {
      if (closingRef.current) {
        closingRef.current = false
        onCloseRef.current()
        return
      }
      const cur = stepRef.current
      if (typeof cur === 'number' && cur > 1) {
        // 이전 단계로 — 얹어 둔 칸을 다시 올리고, 진행 기록도 그 단계로
        window.history.pushState({ ...(window.history.state ?? {}), __tour: 1 }, '')
        const prev = (cur - 1) as 1 | 2 | 3
        setTutorialStep(prev === 1 ? 'home-1' : prev === 2 ? 'home-2' : 'home-3')
        setStep(prev)
        return
      }
      // 환영·1단계에서 뒤로 가기 = 닫기(이미 한 칸 내려와 있음)
      if (cur === 'welcome') seen()
      track('tutorial_skip', { step: cur === 'welcome' ? 'welcome' : 1 })
      endTutorial()
      onCloseRef.current()
    }
    window.addEventListener('popstate', onPop)
    aliveRef.current = true
    return () => {
      window.removeEventListener('popstate', onPop)
      aliveRef.current = false
      if (frameRef.current !== undefined) cancelAnimationFrame(frameRef.current)
      if (retryRef.current !== undefined) window.clearTimeout(retryRef.current)
      document.body.style.overflow = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 닫기 — 얹어 둔 history 한 칸을 내리고 끝낸다
  const close = () => {
    endTutorial()
    aliveRef.current = false
    document.body.style.overflow = ''
    if (window.history.state?.__tour) {
      closingRef.current = true
      window.history.back()
    } else {
      onCloseRef.current()
    }
  }
  const skip = (label: string | number) => {
    track('tutorial_skip', { step: label })
    close()
  }
  const go = (next: 2 | 3 | 4) => {
    setTutorialStep(next === 2 ? 'home-2' : next === 3 ? 'home-3' : 'home-4')
    setStep(next)
  }
  const goGroup = () => {
    const href = document.querySelector('[data-tour="group-more"]')?.getAttribute('href')
    if (!href) return go(2)
    setTutorialStep('group')
    // 저장소를 못 쓰는 환경이면 더보기 화면이 단계를 못 받아 이어지지 않는다 → 더보기 체험 없이 2단계로
    if (getTutorialStep() !== 'group') return go(2)
    markTutorialFromHome()
    aliveRef.current = false
    document.body.style.overflow = ''
    router.push(href)
  }
  const finishRecord = () => {
    track('tutorial_complete', { action: 'record' })
    endTutorial()
    document.body.style.overflow = ''
    if (isLoggedIn) {
      router.push('/recommend/create')
      return
    }
    // 비회원: 튜토리얼을 닫고 기존 로그인 시트로(모양·문구 그대로)
    close()
    openLoginSheet('record', '/recommend/create')
  }
  const finishBrowse = () => {
    track('tutorial_complete', { action: 'browse' })
    close()
  }

  // 초점이 밖으로 나가지 않게(Tab 순환), Esc = 건너뛰기
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (step === 'welcome') seen()
      skip(step === 'welcome' ? 'welcome' : step)
      return
    }
    if (e.key !== 'Tab' || !dialogRef.current) return
    const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button, a[href]')).filter((el) => !el.hasAttribute('disabled'))
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    // 초점이 대화상자 자체(열릴 때)나 버튼이 아닌 곳에 있으면 뒤 화면으로 새지 않게 안쪽 첫/마지막으로
    if (!active || !items.includes(active as HTMLElement)) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
      return
    }
    if (e.shiftKey && active === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const label = step === 'welcome' ? '책육아정원 첫 안내' : `튜토리얼 4단계 중 ${step}단계`
  const sheetHeight = geom ? size.h - geom.sheetTop - geom.sheetBottom : 0

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-[70] outline-none"
      style={{ letterSpacing: '-0.02em', wordBreak: 'keep-all' }}
    >
      <div ref={innerRef} className="relative mx-auto h-full w-full max-w-[430px] overflow-hidden">
        {step === 'welcome' ? (
          <Welcome onShow={() => { seen(); setStep(1) }} onSkip={() => { seen(); skip('welcome') }} />
        ) : geom ? (
          <>
            {/* 구멍 뚫린 막 — 구멍 둘레의 큰 그림자가 막 역할 */}
            {geom.hole ? (
              <div aria-hidden style={{ position: 'absolute', left: geom.hole.left, top: geom.hole.top, width: geom.hole.width, height: geom.hole.height, borderRadius: geom.hole.radius, boxShadow: `0 0 0 9999px ${DIM}` }} />
            ) : (
              <div aria-hidden style={{ position: 'absolute', inset: 0, background: DIM }} />
            )}
            {/* 1단계: 섹션의 '더보기'를 살구색 알약으로 — 누르면 아래 버튼과 같게 */}
            {step === 1 && geom.more && (
              <button
                type="button"
                onClick={goGroup}
                aria-label="더보기 눌러보기"
                className={styles.btn}
                style={{ position: 'absolute', right: geom.more.right, top: geom.more.top, height: 32, padding: '0 13px', display: 'flex', alignItems: 'center' }}
              >
                <span className={styles.ring} style={{ height: 32, padding: '0 13px', margin: '0 -13px', display: 'flex', alignItems: 'center', borderRadius: 16, background: '#F2B08E', color: '#2F2922', fontSize: 14, fontWeight: 700 }}>
                  더보기 ›
                </span>
              </button>
            )}
            {/* 글이 있는 종이 */}
            <section
              className={`${styles.sheet} ${styles.up}`}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: geom.sheetTop,
                bottom: geom.sheetBottom,
                background: PAPER,
                color: '#FFFFFF',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                boxSizing: 'border-box',
                padding: step === 4 ? 'calc(env(safe-area-inset-top) + 48px) 24px 36px' : `${step === 1 ? 34 : step === 2 ? 38 : 32}px 24px calc(34px + env(safe-area-inset-bottom))`,
              }}
            >
              {step === 1 && <StepGroup sheetHeight={sheetHeight} onMore={goGroup} onSkip={() => skip(1)} />}
              {step === 2 && <StepTopics width={size.w} compact={sheetHeight < 540} onNext={() => go(3)} onSkip={() => skip(2)} />}
              {step === 3 && <StepSearch book={books[0]} compact={sheetHeight < 640} onNext={() => go(4)} onSkip={() => skip(3)} />}
              {step === 4 && <StepRecord books={books} compact={sheetHeight < 660} onRecord={finishRecord} onBrowse={finishBrowse} />}
            </section>
          </>
        ) : null}
      </div>
    </div>
  )
}

// ── 공통 조각 ──
// 제목·설명·버튼은 줄어들지 않는다(flexShrink 0) — 높이가 모자라면 그림(시기·책갈피·예시 카드)이 먼저 줄거나 잘린다
const counter: CSSProperties = { margin: '0 0 8px', fontSize: 14, fontWeight: 600, color: '#C6D6AE', flexShrink: 0 }
const h1: CSSProperties = { margin: 0, fontSize: 29, fontWeight: 800, lineHeight: 1.28, letterSpacing: '-0.04em', flexShrink: 0 }
const desc: CSSProperties = { margin: '10px 0 0', fontSize: 16, lineHeight: 1.55, color: '#DDE6D1', flexShrink: 0 }
const skipBtn: CSSProperties = { height: 52, paddingRight: 16, display: 'flex', alignItems: 'center', fontSize: 16, fontWeight: 500, color: '#DDE6D1' }
const primary = (width: number): CSSProperties => ({ width, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: '#FCEFDC', color: PAPER, fontSize: 17, fontWeight: 700 })

function Nav({ onSkip, onNext, nextLabel, nextWidth }: { onSkip: () => void; onNext: () => void; nextLabel: string; nextWidth: number }) {
  return (
    <nav aria-label="튜토리얼 이동" style={{ marginTop: 'auto', paddingTop: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
      <button type="button" onClick={onSkip} className={styles.btn} style={skipBtn}>
        건너뛰기
      </button>
      <button type="button" onClick={onNext} className={styles.btn} style={primary(nextWidth)}>
        {nextLabel}
      </button>
    </nav>
  )
}

function Welcome({ onShow, onSkip }: { onShow: () => void; onSkip: () => void }) {
  return (
    <>
      <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'rgba(38,48,30,.5)' }} />
      <section
        className={styles.rise}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: '#FCEFDC', color: '#2F2922', borderRadius: '28px 28px 0 0', padding: '14px 24px calc(38px + env(safe-area-inset-bottom))', maxHeight: '100%', overflowY: 'auto', boxSizing: 'border-box' }}
      >
        <Image
          src={logo}
          alt="책육아정원 로고. 펼친 책에서 나무가 자라고 그 품에 아기가 안겨 있는 그림"
          width={214}
          height={214}
          sizes="214px"
          priority
          style={{
            display: 'block',
            width: 214,
            height: 214,
            margin: '0 auto -2px',
            WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 7%, #000 94%, transparent 100%), linear-gradient(to right, transparent 0, #000 7%, #000 93%, transparent 100%)',
            WebkitMaskComposite: 'source-in',
            maskImage: 'linear-gradient(to bottom, transparent 0, #000 7%, #000 94%, transparent 100%), linear-gradient(to right, transparent 0, #000 7%, #000 93%, transparent 100%)',
            maskComposite: 'intersect',
          }}
        />
        <h2 style={{ margin: 0, fontSize: 34, fontWeight: 800, lineHeight: 1.24, letterSpacing: '-0.045em' }}>전집 말고,<br />단행본 한 권도<br />충분한 책육아</h2>
        <p style={{ margin: '14px 0 0', fontSize: 16, lineHeight: 1.6, color: '#574F45' }}>먼저 읽어본 양육자들의 반응으로<br />오늘 밤 읽어줄 그림책을 골라 보세요.</p>
        <button type="button" onClick={onShow} className={styles.btn} style={{ width: '100%', marginTop: 26, height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: '#3F5A31', color: '#FFFFFF', fontSize: 17, fontWeight: 700 }}>
          어떻게 쓰는지 볼게요
        </button>
        <button type="button" onClick={onSkip} className={styles.btn} style={{ width: '100%', marginTop: 4, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 600, color: '#3F5A31' }}>
          바로 둘러볼게요
        </button>
      </section>
    </>
  )
}

function StepGroup({ sheetHeight, onMore, onSkip }: { sheetHeight: number; onMore: () => void; onSkip: () => void }) {
  const showPeriods = sheetHeight >= 430 // 높이가 모자라면 여섯 시기 그림부터 숨김
  return (
    <>
      <p style={counter}>1 / 4</p>
      <h2 style={h1}>우리 아이 시기부터<br />골라 보세요</h2>
      <p style={desc}>
        아이가 자라는 여섯 시기로 책을 나눴어요.<br /><b style={{ fontWeight: 700, color: '#FFFFFF' }}>더보기</b>를 누르면 더 많은 책을 볼 수 있어요.
      </p>
      {showPeriods && (
        <ul aria-hidden style={{ margin: '34px -8px 0', padding: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', alignItems: 'end', textAlign: 'center', fontSize: 13, fontWeight: 600 }}>
          {PERIOD_ICONS.map((p, i) => (
            <li key={p.name}>
              <svg className={styles.paper} viewBox="0 0 120 120" width={PERIOD_SIZES[i]} height={PERIOD_SIZES[i]} style={{ display: 'block', margin: '0 auto 6px', overflow: 'visible' }} dangerouslySetInnerHTML={{ __html: p.svg }} />
              {p.name}
            </li>
          ))}
        </ul>
      )}
      <Nav onSkip={onSkip} onNext={onMore} nextLabel="더보기 눌러보기" nextWidth={168} />
    </>
  )
}

function StepTopics({ width, compact, onNext, onSkip }: { width: number; compact: boolean; onNext: () => void; onSkip: () => void }) {
  // compact(360×640처럼 종이가 낮을 때): 글자·책갈피 높이·여백을 줄여 책갈피 3개와 버튼이 한 화면에(462px 기준 453px)
  const bh = compact ? 44 : 56
  return (
    <>
      <p style={counter}>2 / 4</p>
      <h2 style={compact ? { ...h1, fontSize: 26 } : h1}>요즘 아이에게<br />필요한 주제로 찾아요</h2>
      <p style={compact ? { ...desc, fontSize: 15 } : desc}>주제를 누르면 그 이야기를 담은<br />그림책만 모아 볼 수 있어요.</p>
      {/* 책갈피 — 누르는 요소 아님. 종이 왼쪽 끝에서 시작하도록 좌우 여백만큼 당김. 그래도 높이가 모자라면 이 목록만 아래가 잘리고 버튼은 남는다 */}
      <ul aria-label="이럴 때 찾아보세요" style={{ margin: (compact ? 16 : 40) + 'px 0 0 -24px', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: compact ? 6 : 12, color: '#2F2922', fontSize: compact ? 17 : 19, fontWeight: 700, letterSpacing: '-0.03em', flex: '0 1 auto', minHeight: 0, overflow: 'hidden' }}>
        {BOOKMARKS.map((b, i) => (
          <li key={b.text} className={styles.slip} style={{ animationDelay: `${i * 0.08}s` }}>
            <div className={styles.paper}>
              <span style={{ boxSizing: 'border-box', width: Math.min(b.width, Math.max(width - 16, 240)), height: bh, padding: '0 34px 0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: b.bg, clipPath: 'polygon(0 0, 100% 0, calc(100% - 18px) 50%, 100% 100%, 0 100%)' }}>
                {b.text}
                <span style={{ fontSize: 14, fontWeight: 600, color: b.catColor }}>{b.cat}</span>
              </span>
            </div>
          </li>
        ))}
      </ul>
      <Nav onSkip={onSkip} onNext={onNext} nextLabel="다음" nextWidth={132} />
    </>
  )
}

function StepSearch({ book, compact, onNext, onSkip }: { book?: Book; compact: boolean; onNext: () => void; onSkip: () => void }) {
  const title = book?.title || '그림책 제목'
  const imgW = compact ? 112 : 152
  const imgH = compact ? 150 : 203
  return (
    <>
      <p style={counter}>3 / 4</p>
      <h2 style={h1}>궁금한 책은<br />바로 검색해요</h2>
      <p style={desc}>먼저 읽은 아이들의 반응을 보고 고르세요.<br />기록이 없는 책은 첫 기록을 남길 수 있어요.</p>
      <div aria-hidden className={`${styles.paper} ${styles.up}`} style={{ marginTop: compact ? 26 : 40, height: 56, boxSizing: 'border-box', padding: '0 18px', display: 'flex', alignItems: 'center', gap: 12, borderRadius: 12, background: '#FFFFFF', color: '#2F2922', fontSize: 18, fontWeight: 600, animationDelay: '.1s' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#56694A" strokeWidth="2.2" strokeLinecap="round" style={{ flex: 'none' }}>
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.35-4.35" />
        </svg>
        <span style={{ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{title}</span>
      </div>
      <div aria-hidden className={`${styles.paper} ${styles.up}`} style={{ marginTop: 16, boxSizing: 'border-box', padding: compact ? '16px 18px' : '22px 20px', display: 'flex', gap: 18, borderRadius: 12, background: '#FCEFDC', color: '#2F2922', animationDelay: '.18s' }}>
        {book?.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={book.cover} alt="" style={{ flex: 'none', width: imgW, height: imgH, objectFit: 'cover', borderRadius: 6, boxShadow: '0 6px 14px -4px rgba(63,45,20,.45)' }} />
        ) : (
          <div style={{ flex: 'none', width: imgW, height: imgH, borderRadius: 6, background: '#E4DFD2' }} />
        )}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: compact ? 10 : 14, fontSize: 15, lineHeight: 1.35 }}>
          {[
            ['읽기 좋은 시기', '몇 개월?'],
            ['아이 반응', '재밌어했나?'],
            ['글밥량', '길까, 짧을까?'],
          ].map(([k, v]) => (
            <span key={k}>
              <span style={{ display: 'block', fontSize: 13, color: '#6B5F4E' }}>{k}</span>
              <b style={{ fontSize: 17 }}>{v}</b>
            </span>
          ))}
        </div>
      </div>
      <Nav onSkip={onSkip} onNext={onNext} nextLabel="다음" nextWidth={132} />
    </>
  )
}

function StepRecord({ books, compact, onRecord, onBrowse }: { books: Book[]; compact: boolean; onRecord: () => void; onBrowse: () => void }) {
  const cw = compact ? 78 : 104
  const ch = compact ? 104 : 139
  const covers = [0, 1, 2].map((i) => books[i]?.cover ?? null)
  return (
    <>
      {/* 책장 위 세 권 — 마지막 한 권이 놓이는 그림 */}
      <div aria-hidden style={{ position: 'relative', margin: `${compact ? 0 : 12}px -24px 0`, height: ch + 22 + (compact ? 26 : 53) }}>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 22, background: '#E3BE86', borderBottom: '8px solid #B98F58', boxSizing: 'border-box' }} />
        <div style={{ position: 'absolute', left: 24, bottom: 22, display: 'flex', alignItems: 'flex-end', gap: 14 }}>
          {covers.map((c, i) => {
            const img = c ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} className={styles.paper} src={c} alt="" style={{ display: 'block', width: cw, height: ch, objectFit: 'cover', borderRadius: 4, ...(i === 2 ? { transform: 'translate(6px, -22px) rotate(7deg)' } : {}) }} />
            ) : (
              <div key={i} className={styles.paper} style={{ width: cw, height: ch, borderRadius: 4, background: ['#E98363', '#C6D6AE', '#F6DDB2'][i], ...(i === 2 ? { transform: 'translate(6px, -22px) rotate(7deg)' } : {}) }} />
            )
            return i === 2 ? (
              <div key="put" className={styles.put}>
                {img}
              </div>
            ) : (
              img
            )
          })}
        </div>
      </div>
      <div className={styles.up} style={{ marginTop: compact ? 24 : 44 }}>
        <p style={counter}>4 / 4</p>
        <h2 style={h1}>오늘 읽은 한 권을<br />남겨 보세요</h2>
        <p style={desc}>남긴 기록은 마이페이지 캘린더와 책장에<br />모이고, 다른 집에는 좋은 추천이 돼요.</p>
      </div>
      <nav aria-label="튜토리얼 이동" style={{ marginTop: compact ? 24 : 40, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <button type="button" onClick={onRecord} className={styles.btn} style={{ height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: '#FCEFDC', color: PAPER, fontSize: 17, fontWeight: 700 }}>
          첫 기록 남기기
        </button>
        <button type="button" onClick={onBrowse} className={styles.btn} style={{ height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 500, color: '#DDE6D1' }}>
          더 둘러볼게요
        </button>
      </nav>
      <p style={{ margin: 'auto 0 0', paddingTop: 20, textAlign: 'center', fontSize: 14, color: '#C6D6AE' }}>언제든 여기에서 시작할 수 있어요</p>
    </>
  )
}
