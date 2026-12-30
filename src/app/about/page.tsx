import type { Metadata } from 'next'
import type { CSSProperties, ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import localFont from 'next/font/local'
import { headers } from 'next/headers'
import { AboutDownloadButtons, AboutHeroButtons, type AboutVariant } from '@/components/about/AboutButtons'
import { jsonLdString } from '@/lib/seo'
import styles from './about.module.css'
import logo from './logo.png'
import homeShot from './home.webp'
import shelfShot from './shelf.webp'

// 책육아정원 소개 페이지 (2026.12.30, 지시서 소개페이지_작업묶음/WORK_ORDER.md — 디자인·문구는 about.html 확정 시안 그대로)
// - 이용 가이드(/guide)는 '사용법', 이 페이지는 '왜 만들었고 무엇을 지향하는지' + 앱 다운로드
// - 로그인 없이 봄. 하단 탭 바 없음(시안대로, 2026.12.30 운영자). 상단 앱 안내 띠는 숨김(AppBanner HIDDEN_PATHS — 하단 버튼과 중복)
// - 글꼴 Pretendard(한글 2,350자 서브셋)는 이 페이지에만. 색·간격·글자 크기는 시안 값을 inline으로 그대로 옮김(임의 변경 금지)
// - 스토어 버튼은 보는 곳에 따라(Step 2-1, 애플 심사 2.3.10) — components/about/AboutButtons. 요청마다 UA를 보므로 정적 캐시 안 함
// - 시안과 다른 점 두 가지뿐: '300명 가까운'→'300명이 넘는'(운영자), 상단 헤더에 아이폰 앱 시계 영역 여백(CLAUDE.md 5.2)
// - 숫자('300명이 넘는'·'800개'·'2026년 12월 기준'·막대 12·9·3·2명)는 고정값 — 바뀌면 기준 월과 함께 손으로 고침

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '책육아정원 소개 | 전집 말고 단행본 한 권도 충분한 책육아',
  description: '먼저 읽어본 양육자들의 반응으로, 오늘 밤 아이에게 읽어줄 그림책 한 권을 고르는 곳. 책육아정원을 만든 이유를 소개해요.',
  alternates: { canonical: '/about' },
  openGraph: {
    type: 'website',
    siteName: '책육아정원',
    title: '책육아정원 소개 | 전집 말고 단행본 한 권도 충분한 책육아',
    description: '먼저 읽어본 양육자들의 반응으로, 오늘 밤 아이에게 읽어줄 그림책 한 권을 고르는 곳. 책육아정원을 만든 이유를 소개해요.',
    locale: 'ko_KR',
    images: ['/icon-512.png'],
  },
}

// 검색엔진·AI용 구조화 데이터(2026.12.30, top 탭) — 이 페이지 = 책육아정원 소개, 사이트·운영 주체·두 스토어 앱은 layout.tsx의 @id로 연결
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
const ABOUT_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'AboutPage',
  '@id': `${SITE_URL}/about#page`,
  url: `${SITE_URL}/about`,
  name: '책육아정원 소개',
  description: '먼저 읽어본 양육자들의 반응으로, 오늘 밤 아이에게 읽어줄 그림책 한 권을 고르는 곳. 책육아정원을 만든 이유를 소개해요.',
  inLanguage: 'ko-KR',
  isPartOf: { '@id': `${SITE_URL}/#website` },
  about: { '@id': `${SITE_URL}/#organization` },
  // 앱 내려받기 — 아이폰=App Store, 안드로이드=Google Play
  mentions: [{ '@id': `${SITE_URL}/#app-ios` }, { '@id': `${SITE_URL}/#app-android` }],
}

const pretendard = localFont({ src: './pretendard.woff2', weight: '45 920', display: 'swap' })

const THREADS_URL = 'https://www.threads.com/@bookstore.workingmom'
const BRUNCH_URL = 'https://brunch.co.kr/@aylinative/16'

// ── 공통 스타일(시안 값) ──
const h2: CSSProperties = { margin: '0 0 12px', fontWeight: 800, fontSize: 31, lineHeight: 1.32, letterSpacing: '-0.04em' }
const body: CSSProperties = { margin: 0, color: '#574F45' }

// 책갈피 모양 질문 네 개(만든 이유)
const QUESTIONS: { text: string; width: number; bg: string; color?: string }[] = [
  { text: '몇 개월 아이가 읽었을까?', width: 304, bg: '#4B6A3C', color: '#FFFFFF' },
  { text: '아이 반응은 어땠을까?', width: 272, bg: '#F2B08E' },
  { text: '글밥은 얼마나 될까?', width: 248, bg: '#C6D6AE' },
  { text: '읽어준 양육자의 진짜 후기는?', width: 336, bg: '#F6DDB2' },
]

// 여섯 시기 그림(시안 SVG 그대로 — 그림 언어: 종이 오림)
const PERIODS: { name: string; age: string; size: number; top: number; svg: string }[] = [
  {
    name: '씨앗', age: '0~11개월', size: 52, top: 32,
    svg: '<ellipse cx="60" cy="109" rx="34" ry="8" fill="#8A6442"></ellipse><path d="M43 92c-5-17 8-33 25-31 13 2 17 14 9 21-6 5-9 6-10 13-1 11-20 12-24-3z" fill="#A65F3C"></path><path d="M50 82c1-7 7-13 15-13" fill="none" stroke="#D79A72" stroke-width="4" stroke-linecap="round"></path><path d="M28 109c10-9 54-9 64 0-12 7-52 7-64 0z" fill="#9B7350"></path>',
  },
  {
    name: '새싹', age: '12~18개월', size: 58, top: 26,
    svg: '<path d="M57 110c1-20 0-32 2-46h5c-2 14-1 28 0 46z" fill="#55753F"></path><path d="M61 68C40 70 25 58 24 38c22-2 36 9 37 30z" fill="#7FA05F"></path><path d="M62 72c-2-22 10-36 34-37 2 23-11 37-34 37z" fill="#5F8447"></path><path d="M32 45c10 4 19 11 27 21M88 43c-9 5-18 14-24 25" fill="none" stroke="#EDF2E1" stroke-width="2" stroke-linecap="round"></path>',
  },
  {
    name: '꽃잎', age: '19~30개월', size: 70, top: 14,
    svg: '<path d="M58 110V56h5v54z" fill="#55753F"></path><path d="M60 98c-16 1-25-6-27-19 16-1 26 6 27 19zM62 90c1-13 10-20 25-20 0 14-9 21-25 20z" fill="#6F9152"></path><g fill="#EFA6A8"><ellipse cx="60" cy="20" rx="12" ry="15"></ellipse><ellipse cx="60" cy="20" rx="12" ry="15" transform="rotate(72 60 40)"></ellipse><ellipse cx="60" cy="20" rx="12" ry="15" transform="rotate(144 60 40)"></ellipse><ellipse cx="60" cy="20" rx="12" ry="15" transform="rotate(216 60 40)"></ellipse><ellipse cx="60" cy="20" rx="12" ry="15" transform="rotate(288 60 40)"></ellipse></g><circle cx="60" cy="40" r="10" fill="#F6CE72"></circle>',
  },
  {
    name: '열매', age: '31~47개월', size: 78, top: 6,
    svg: '<path d="M55 110c2-16 2-26 1-40h9c-1 14-1 24 2 40z" fill="#6B5136"></path><path d="M24 62c-6-16 5-29 19-28 3-16 30-20 37-4 16-2 25 15 17 29-6 14-22 16-32 11-13 9-35 7-41-8z" fill="#7FA05F"></path><g fill="#D9573F"><circle cx="43" cy="55" r="8.5"></circle><circle cx="64" cy="38" r="8.5"></circle><circle cx="82" cy="57" r="8.5"></circle></g><path d="M43 47l3-5M64 30l3-5M82 49l3-5" stroke="#4B6A3C" stroke-width="2.5" stroke-linecap="round"></path>',
  },
  {
    name: '나무', age: '48개월~', size: 86, top: -2,
    svg: '<path d="M47 110c7-14 6-30 2-48h23c-5 18-5 34 3 48z" fill="#5A4630"></path><path d="M30 58C22 28 40 4 64 6c26 2 38 26 30 52z" fill="#6A8E4F"></path><path d="M8 62c-3-15 10-26 23-21 9-9 27-3 27 11 8 10 0 24-13 23-14 8-34 3-37-13z" fill="#83A463"></path><path d="M62 58c-2-14 12-23 24-17 12-4 24 6 22 18 4 12-6 21-17 18-13 5-29-3-29-19z" fill="#5F8447"></path>',
  },
  {
    name: '어른', age: '어른도 함께', size: 66, top: 18,
    svg: '<path d="M22 96h70v13H22z" fill="#4B6A3C"></path><path d="M26 99h66v7H26z" fill="#FFF7E6"></path><path d="M80 62c18-5 22 22 0 21v-7c10 1 9-10 0-8z" fill="#E98363"></path><path d="M32 54h50c1 24-3 42-14 42H46c-11 0-15-18-14-42z" fill="#E98363"></path><ellipse cx="57" cy="54" rx="25" ry="6" fill="#6E4A32"></ellipse><path d="M48 40c-6-8 6-11 0-20M65 40c-6-8 6-11 0-20" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"></path>',
  },
]

// 책장 위 한 권(지향하는 바) — 시안 SVG 그대로
const SHELF_SCENE =
  '<rect x="0" y="196" width="430" height="14" fill="#E3BE86"></rect><rect x="0" y="210" width="430" height="8" fill="#B98F58"></rect><rect x="0" y="218" width="430" height="18" fill="#263A1E"></rect><ellipse cx="318" cy="196" rx="62" ry="4" fill="#243819"></ellipse><g class="' +
  styles.paper +
  '" transform="rotate(11 330 196)"><rect x="236" y="70" width="96" height="126" rx="3" fill="#E98363"></rect><rect x="236" y="70" width="13" height="126" rx="3" fill="#CF6A4B"></rect><rect x="260" y="86" width="60" height="70" rx="30" fill="#FCEFDC"></rect><path d="M290 134c-17-11-15-25-6-26 4 0 6 3 6 6 0-3 2-6 6-6 9 1 11 15-6 26z" fill="#4B6A3C"></path><path d="M288 156v-24h4v24z" fill="#4B6A3C"></path><rect x="266" y="170" width="48" height="6" rx="3" fill="#FCEFDC"></rect></g>'

// ── 특징 네 가지의 그림(이미지가 아니라 HTML) ──
const chip: CSSProperties = { aspectRatio: '1', borderRadius: '50%', background: '#F4EEE1', display: 'flex', alignItems: 'center', justifyContent: 'center' }
const reactionChip: CSSProperties = { padding: '12px 2px', borderRadius: 14, background: '#F4EEE1' }
const gauge = (on: boolean): CSSProperties => ({ height: 9, borderRadius: 5, background: on ? '#4B6A3C' : '#E4DFD2' })

function RecordCard() {
  return (
    <div
      style={{
        marginTop: 26,
        padding: '22px 20px 20px',
        background: '#FFFFFF',
        borderRadius: 20,
        boxShadow: '0 1px 2px rgba(63,45,20,.10), 0 18px 40px -12px rgba(63,45,20,.20)',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        fontSize: 15,
        lineHeight: 1.4,
      }}
    >
      <div>
        <b style={{ fontSize: 17 }}>아이 시기·개월</b>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 9, marginTop: 12, fontSize: 22, lineHeight: 1 }}>
          {['🫘', '🌱', '🌸', '🍎', '🌳', '☕'].map((e, i) => (
            <span
              key={e}
              aria-hidden
              style={i === 2 ? { ...chip, background: '#E9A9BB', boxShadow: '0 0 0 2px #FFFFFF, 0 0 0 4px #4B6A3C' } : chip}
            >
              {e}
            </span>
          ))}
        </div>
      </div>
      <div>
        <b style={{ fontSize: 17 }}>아이 반응</b>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 12, textAlign: 'center', fontWeight: 500, letterSpacing: '-0.04em' }}>
          <span style={{ ...reactionChip, background: '#4B6A3C', color: '#FFFFFF' }}>
            <span aria-hidden style={{ display: 'block', fontSize: 25 }}>🥰</span>자꾸 꺼내봐요
          </span>
          <span style={reactionChip}>
            <span aria-hidden style={{ display: 'block', fontSize: 25 }}>😄</span>재밌어했어요
          </span>
          <span style={reactionChip}>
            <span aria-hidden style={{ display: 'block', fontSize: 25 }}>🙂</span>그냥 봤어요
          </span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <b style={{ fontSize: 17 }}>글밥량</b>
        <span aria-hidden style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}>
          {[true, true, false, false, false].map((on, i) => (
            <i key={i} style={gauge(on)} />
          ))}
        </span>
        <span style={{ color: '#6A6154' }}>1문장 내외</span>
      </div>
      <div>
        <b style={{ fontSize: 17 }}>그림책 일기</b>
        <div aria-hidden style={{ height: 28, marginTop: 4, background: 'repeating-linear-gradient(transparent 0 27px, #E4DFD2 27px 28px)' }} />
      </div>
    </div>
  )
}

function PhoneFrame() {
  return (
    <div
      style={{
        margin: '28px auto 0',
        maxWidth: 334,
        height: 330,
        overflow: 'hidden',
        border: '9px solid #26221D',
        borderBottom: 0,
        borderRadius: '44px 44px 0 0',
        background: '#FBF6EC',
        boxShadow: '0 24px 48px -8px rgba(38,56,28,.35)',
      }}
    >
      <Image
        src={homeShot}
        alt="홈 화면. 12~18개월, 19~30개월 시기별로 그림책이 추천순으로 보여요"
        sizes="334px"
        style={{ display: 'block', width: '100%', height: 'auto', paddingTop: 14 }}
      />
    </div>
  )
}

function ShelfImage() {
  return (
    <div style={{ margin: '24px -24px 0', padding: '18px 8px 8px', background: '#FBF6EC' }}>
      <Image
        src={shelfShot}
        alt="아이와 읽고 싶은 책 목록. 저장한 그림책 표지가 책장에 놓여 있어요"
        sizes="(max-width: 430px) 100vw, 430px"
        style={{ display: 'block', width: '100%', height: 'auto' }}
      />
    </div>
  )
}

// 『사과가 쿵!』 추천 시기 — 2026-12-28 값 고정(12·9·3·2명)
const BARS = [
  { name: '씨앗', age: '0~11개월', n: 12, h: 132 },
  { name: '새싹', age: '12~18개월', n: 9, h: 99 },
  { name: '꽃잎', age: '19~30개월', n: 3, h: 33 },
  { name: '열매', age: '31~47개월', n: 2, h: 22 },
]

function Chart() {
  const grid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, textAlign: 'center' }
  return (
    <figure style={{ margin: '20px 0 24px' }}>
      <div
        role="img"
        aria-label="사과가 쿵! 추천 시기. 씨앗 12명, 새싹 9명, 꽃잎 3명, 열매 2명"
        style={{ ...grid, height: 174, alignItems: 'end', fontWeight: 700, lineHeight: 1.3 }}
      >
        {BARS.map((b, i) => (
          <div key={b.name}>
            <span style={i === 0 ? { fontSize: 24, color: '#3F5A31' } : undefined}>{b.n}명</span>
            <div style={{ height: b.h, marginTop: 4, borderRadius: '10px 10px 0 0', background: i === 0 ? '#4B6A3C' : '#BFCFA8' }} />
          </div>
        ))}
      </div>
      <div aria-hidden style={{ ...grid, paddingTop: 10, borderTop: '2px solid #2F2922', fontSize: 14, lineHeight: 1.4, color: '#6A6154' }}>
        {BARS.map((b) => (
          <span key={b.name}>
            <b style={{ fontSize: 16, color: '#2F2922' }}>{b.name}</b>
            <br />
            {b.age}
          </span>
        ))}
      </div>
      <figcaption style={{ marginTop: 18, fontSize: 14, color: '#6A6154' }}>『사과가 쿵!』을 추천한 양육자들이 고른 시기</figcaption>
    </figure>
  )
}

// 특징 — 항목 추가·순서 변경이 쉽게 배열로(나중에 '그림책 3권 큐레이션' 한 항목 추가 예정)
const FEATURES: { key: string; bg: string; padding: string; title: ReactNode; bodyColor: string; body: string; visual: ReactNode; after?: ReactNode }[] = [
  {
    key: 'record',
    bg: '#FBF6EC',
    padding: '58px 24px 56px',
    title: <>내 기록이<br />다른 집의 추천이 돼요</>,
    bodyColor: '#574F45',
    body: '아이가 재밌게 읽은 단행본 그림책을 기록해 보세요. 나에게는 책육아 일기가 되고, 다른 양육자에게는 ‘N개월에 좋았던 책’ 추천이 돼요.',
    visual: <RecordCard />,
  },
  {
    key: 'browse',
    bg: '#DCE6CC',
    padding: '58px 24px 0',
    title: <>전집 없이,<br />한 권씩 골라 읽어요</>,
    bodyColor: '#4B4A3B',
    body: '서점 마케터 워킹맘이 시작하고 양육자들이 함께 채워가는 단행본 그림책 커뮤니티예요. 우리 아이와 비슷한 시기의 아이들이 재밌게 읽은 책부터 만나보세요.',
    visual: <PhoneFrame />,
  },
  {
    key: 'save',
    bg: '#FFFFFF',
    padding: '58px 24px 0',
    title: <>저장해두고,<br />사거나 빌리거나</>,
    bodyColor: '#574F45',
    body: 'SNS에서 추천받은 그림책, ‘나에게 보내기’ 해두고 잊은 적 있으시죠? ‘아이와 읽고 싶은 책’에 저장해두면 필요할 때 바로 꺼내볼 수 있어요. 마음에 드는 책은 서점으로 바로 이어지고, 우리 동네 도서관에 있는지도 확인할 수 있어요.',
    visual: <ShelfImage />,
  },
  {
    key: 'review',
    bg: '#FBF6EC',
    padding: '58px 24px 56px',
    title: <>유명한 책보다,<br />먼저 읽어본 집의 후기</>,
    bodyColor: '#574F45',
    body: '유명한 수상작이라고 우리 아이도 재밌게 볼까요? 지금 우리 아이 개월에 읽어주기 좋은 책인지는, 아이와 직접 읽어본 집이 가장 잘 알아요.',
    visual: <Chart />,
    after: (
      <p style={body}>
        그래서 추천 시기, 아이 반응과 글밥량은 AI로 채우지 않아요. 읽어본 양육자가 직접 남긴, <b style={{ color: '#2F2922', whiteSpace: 'nowrap' }}>광고 없는 찐 후기</b>만 모아요.
      </p>
    ),
  },
]

const profileLink: CSSProperties = {
  minHeight: 54,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  borderTop: '1px solid #E8E1D3',
  color: '#2F2922',
  textDecoration: 'none',
}

export default async function AboutPage() {
  // 보는 곳 판별(서버) — 앱 UA가 iPhone도 포함하므로 앱 먼저. 아이패드 앱은 UA가 Macintosh라 BookgardeningApp으로만 잡힘
  const ua = (await headers()).get('user-agent') ?? ''
  const variant: AboutVariant = /BookgardeningApp/.test(ua)
    ? 'ios-app'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'ios'
      : /Android/i.test(ua)
        ? 'android'
        : 'desktop'

  return (
    <div className={`${styles.root} ${pretendard.className}`}>
      <main style={{ maxWidth: 430, margin: '0 auto', overflow: 'hidden', background: '#FFFFFF' }}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ABOUT_JSON_LD) }} />
        {/* 헤더 — 시안 그대로 + 아이폰 앱 시계 영역 여백 */}
        <header style={{ background: '#FCEFDC', display: 'flex', alignItems: 'center', gap: 10, padding: '4px 20px', paddingTop: 'calc(4px + env(safe-area-inset-top))' }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', minHeight: 48, textDecoration: 'none', fontWeight: 500 }}>
            ‹ 홈
          </Link>
          <span style={{ fontWeight: 700 }}>책육아정원 소개</span>
        </header>

        {/* 1. 첫 화면 */}
        <section style={{ background: '#FCEFDC', padding: '16px 24px 32px' }}>
          <h1 style={{ position: 'relative', zIndex: 1, margin: 0, fontWeight: 800, fontSize: 46, lineHeight: 1.2, letterSpacing: '-0.045em' }}>
            전집 말고,<br />단행본 한 권도<br />충분한 책육아
          </h1>
          <Image
            src={logo}
            alt="책육아정원 로고. 펼친 책에서 나무가 자라고 그 품에 아기가 안겨 있는 그림"
            priority
            sizes="(max-width: 430px) 90vw, 387px"
            style={{
              display: 'block',
              width: '90%',
              height: 'auto',
              margin: '-12px auto -6px',
              WebkitMaskImage:
                'linear-gradient(to bottom, transparent 0, #000 9%, #000 94%, transparent 100%), linear-gradient(to right, transparent 0, #000 10%, #000 90%, transparent 100%)',
              WebkitMaskComposite: 'source-in',
              maskImage:
                'linear-gradient(to bottom, transparent 0, #000 9%, #000 94%, transparent 100%), linear-gradient(to right, transparent 0, #000 10%, #000 90%, transparent 100%)',
              maskComposite: 'intersect',
            }}
          />
          <p style={{ margin: 0, fontSize: 18, lineHeight: 1.55, fontWeight: 500 }}>
            먼저 읽어본 양육자들의 반응으로,<br />오늘 밤 아이에게 읽어줄<br />그림책 한 권을 고르는 곳이에요.
          </p>
          <AboutHeroButtons variant={variant} />
        </section>

        {/* 2. 만든 이유 */}
        <section style={{ padding: '58px 24px 58px' }}>
          <h2 style={{ ...h2, margin: '0 0 18px' }}>어떤 책을 읽어줘야 할지,<br />저도 막막했어요</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, color: '#574F45' }}>
            <p style={{ margin: 0 }}>
              서점 마케터이자 두 아들의 엄마인 저도 아이가 어떤 그림책을 좋아할지 몰라 서점 베스트셀러, 도서관 대출 상위 목록, SNS 추천과 공구 리스트를 찾아보곤 했어요. 하지만 이제 막 책을 만나는 아이를 위한 책보다는 4~5살 이상의 이미 그림책을 읽어본 아이들을 위한 책들이 대부분이었어요.
            </p>
            <p style={{ margin: 0 }}>전집을 들여도 절반은 아이가 안 보거나, 지금 시기에 맞지 않기도 했고요. 정작 제가 궁금했던 건 책 소개 글이 아니라 이런 것들이었어요.</p>
          </div>
          <ul style={{ margin: '28px -24px', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8, fontWeight: 700, fontSize: 19, lineHeight: 1.3, letterSpacing: '-0.03em' }}>
            {QUESTIONS.map((q) => (
              <li key={q.text} className={styles.paper}>
                <span
                  style={{
                    boxSizing: 'border-box',
                    width: q.width,
                    height: 52,
                    paddingLeft: 24,
                    display: 'flex',
                    alignItems: 'center',
                    background: q.bg,
                    color: q.color,
                    clipPath: 'polygon(0 0, 100% 0, calc(100% - 18px) 50%, 100% 100%, 0 100%)',
                  }}
                >
                  {q.text}
                </span>
              </li>
            ))}
          </ul>
          <p style={body}>
            그래서 퇴근하고 아이들을 재운 뒤, 새벽마다 책육아정원을 만들기 시작했어요. 지인들과 먼저 사용해보다가 “우리만 쓰기 아깝다, 더 많은 양육자와 나누자”라는 말을 듣고 2026년 11월 모두에게 책육아정원의 문을 열었어요.
          </p>
        </section>

        {/* 3. 씨앗이 나무로 자라듯 — 여섯 시기 */}
        <section style={{ background: '#EDF2E1', paddingTop: 56 }}>
          <div style={{ padding: '0 24px' }}>
            <h2 style={h2}>씨앗이 나무로 자라듯</h2>
            <p style={body}>아이가 만나는 한 권 한 권의 그림책이 좋은 자양분이 되길 바라는 마음을 담았어요. 그래서 책도 아이가 자라는 여섯 시기로 나눠요.</p>
          </div>
          <ul
            style={{
              margin: '20px 0 0',
              padding: '0 6px 26px',
              listStyle: 'none',
              display: 'grid',
              gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
              textAlign: 'center',
              lineHeight: 1.35,
              background: 'linear-gradient(transparent 0 78px, #B7CB9B 78px)',
            }}
          >
            {PERIODS.map((p) => (
              <li key={p.name}>
                <svg
                  className={styles.paper}
                  aria-hidden
                  viewBox="0 0 120 120"
                  width={p.size}
                  height={p.size}
                  style={{ display: 'block', margin: `${p.top}px 0 0 50%`, transform: 'translateX(-50%)', overflow: 'visible' }}
                  dangerouslySetInnerHTML={{ __html: p.svg }}
                />
                <b style={{ display: 'block', marginTop: 10, fontSize: 16 }}>{p.name}</b>
                <span style={{ fontSize: 12.5, letterSpacing: '-0.04em', color: '#2F3B24' }}>{p.age}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* 4. 지향하는 바 */}
        <section style={{ background: '#2F4526', color: '#FFFFFF', padding: '60px 0 56px' }}>
          <h2 style={{ margin: 0, padding: '0 24px', fontWeight: 800, fontSize: 42, lineHeight: 1.22, letterSpacing: '-0.045em' }}>
            책육아는<br />잘해야 하는 숙제가<br />아니에요
          </h2>
          <svg aria-hidden viewBox="0 56 430 168" width="100%" style={{ display: 'block', margin: '0 0 30px' }} dangerouslySetInnerHTML={{ __html: SHELF_SCENE }} />
          <div style={{ padding: '0 24px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 19, fontWeight: 600, lineHeight: 1.5, letterSpacing: '-0.03em' }}>
              <p style={{ margin: 0 }}>비싼 전집으로 채우지 않아도 괜찮아요.</p>
              <p style={{ margin: 0 }}>잘 알려지지 않은 좋은 그림책도 많아요.</p>
              <p style={{ margin: 0 }}>오늘 밤 아이와 즐겁게 읽은<br />한 권이면 충분해요.</p>
            </div>
            <p style={{ margin: '22px 0 0', color: '#D3DEC6' }}>
              좋은 그림책을 소개하는 사람과 소개받고 싶은 사람을 이어주고, 그 추천이 다시 새로운 추천으로 이어지는 곳. 책육아정원이 가꾸고 싶은 모습이에요.
            </p>
          </div>
        </section>

        {/* 5. 특징 네 가지 */}
        {FEATURES.map((f) => (
          <section key={f.key} style={{ background: f.bg, padding: f.padding }}>
            <h2 style={h2}>{f.title}</h2>
            <p style={{ margin: 0, color: f.bodyColor }}>{f.body}</p>
            {f.visual}
            {f.after}
          </section>
        ))}

        {/* 6. 이용 현황 — 숫자는 고정값, 바뀌면 기준 월과 함께 수정 */}
        <section style={{ background: '#F2B08E', padding: '38px 24px' }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: 23, lineHeight: 1.45, letterSpacing: '-0.04em' }}>
            지금 300명이 넘는 양육자가 함께하고,<br />저를 포함한 양육자들이 직접 남긴 기록은 800개를 넘었어요.
          </p>
          <p style={{ margin: '8px 0 0', fontSize: 14, color: '#4A2F20' }}>2026년 12월 기준</p>
        </section>

        {/* 7. 만든 사람 */}
        <section style={{ background: '#FFFFFF', padding: '58px 24px 48px' }}>
          <h2 style={{ ...h2, margin: '0 0 20px' }}>서점 다니는 워킹맘이<br />가꾸고 있어요</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, color: '#574F45' }}>
            <p style={{ margin: 0 }}>
              단행본으로 책육아하는 서점 마케터이자, 두 아들과 5년째 그림책을 읽고 있는 엄마예요. 책을 읽어주다 보니 ‘그림책 발달 코칭 전문가’ 자격까지 따고 어린이와 책육아에 대해 양육자들과 고민을 나누고 있어요.
            </p>
            <p style={{ margin: 0 }}>책육아정원은 회사와 무관하게, 제 시간을 쪼개 만들고 운영하는 개인 프로젝트예요. 아쉬운 점은 편하게 말씀해 주세요. 하나씩 고쳐갈게요.</p>
          </div>
          <div style={{ marginTop: 22, fontWeight: 600 }}>
            {/* 외부 링크는 새 창 — 앱 안에서는 기존 방식대로 외부 브라우저로 열림 */}
            <a href={THREADS_URL} target="_blank" rel="noopener noreferrer" style={profileLink}>
              <span>스레드</span>
              <span aria-hidden style={{ color: '#8C8273', fontSize: 22 }}>›</span>
            </a>
            <a href={BRUNCH_URL} target="_blank" rel="noopener noreferrer" style={{ ...profileLink, borderBottom: '1px solid #E8E1D3' }}>
              <span>만든 이야기 더 읽기</span>
              <span aria-hidden style={{ color: '#8C8273', fontSize: 22 }}>›</span>
            </a>
          </div>
        </section>

        {/* 8. 앱 다운로드 */}
        <section id="download" style={{ background: '#FCEFDC', padding: '52px 24px 28px' }}>
          <Image
            src={logo}
            alt=""
            width={84}
            height={84}
            sizes="84px"
            style={{ display: 'block', width: 84, height: 84, borderRadius: 20, boxShadow: '0 1px 2px rgba(63,45,20,.18), 0 10px 22px -6px rgba(63,45,20,.28)' }}
          />
          <h2 style={{ margin: '28px 0 12px', fontWeight: 800, fontSize: 42, lineHeight: 1.22, letterSpacing: '-0.045em' }}>
            오늘 밤,<br />어떤 책 읽어줄까요?
          </h2>
          <AboutDownloadButtons variant={variant} />
        </section>
      </main>
    </div>
  )
}
