import type { Metadata } from 'next'
import Link from 'next/link'
import LegalDoc from '@/components/legal/LegalDoc'
import { bookSourcePhase, nlSourcePhase } from '@/lib/bookSource'

export const metadata: Metadata = {
  title: '이용약관 | 책육아정원',
  alternates: { canonical: '/terms' },
}

// 이용약관 (2026.11 — 개인 운영 무료 서비스 기준)
// ⚠️ '서비스 내용'과 '책임의 한계'·'서비스의 변경과 중단'에 책 정보 출처가 적혀 있음 — 검색 API를 바꾸면 함께 수정 (CLAUDE.md 13.1 메모)
// 2026.11.17: 예스24 전환 — YES24_START_AT(lib/bookSource) 전에는 지금 문구 + 변경 예정 공지, 그 뒤엔 새 문구·새 시행일.
// 2026.12.02: 국립중앙도서관 전환 — NL_START_AT(2027.01.02) 10일 전부터 공지, 그 뒤엔 새 문구·새 시행일(카카오 책 검색 삭제).
const CONTACT = 'aylinative@gmail.com'

// 시행일이 지나면 새 문구로 바뀌도록 1시간마다 다시 만든다
export const revalidate = 3600

export default function TermsPage() {
  const { phase, startLabel } = bookSourcePhase()
  const nl = nlSourcePhase()
  const nlActive = nl.phase === 'active'
  const active = phase === 'active'
  const bookSource = active ? '예스24(장애 시 카카오 책 검색)' : '카카오 책 검색'
  return (
    <LegalDoc
      title="이용약관"
      effectiveDate={nlActive ? nl.startLabel : active ? startLabel : '2026년 11월 5일'}
      intro={
        <>
          {nl.phase === 'upcoming' && (
            <p className="mb-3 rounded-xl bg-main/10 p-3 text-xs">
              📢 <b>{nl.startLabel}</b>부터 예스24에 없는 책 정보는 <b>국립중앙도서관</b>에서 받아 옵니다(기존 카카오). 바뀌는
              조항: 서비스 내용, 서비스의 변경과 중단, 책임의 한계.
            </p>
          )}
          {phase === 'upcoming' && (
            <p className="mb-3 rounded-xl bg-main/10 p-3 text-xs">
              📢 <b>{startLabel}</b>부터 책 정보(제목·표지·출판사·소개 등)를 받아 오는 곳이 카카오 책 검색에서 <b>예스24</b>로
              바뀝니다(예스24 장애 시에는 카카오 책 검색). 바뀌는 조항: 서비스 내용, 서비스의 변경과 중단, 책임의 한계.
            </p>
          )}
          <p>
            이 약관은 책육아정원(이하 &lsquo;서비스&rsquo;)을 이용하는 조건과 절차, 이용자와 운영자의 권리·의무를 정합니다.
            서비스는 개인(서점 다니는 워킹맘)이 운영하는 무료 서비스입니다.
          </p>
        </>
      }
      sections={[
        {
          title: '서비스 내용',
          body: (
            <p>
              서비스는 아이와 함께 읽은 그림책을 기록하는 &lsquo;책육아 일기&rsquo;와, 기록이 모여 만들어지는 시기별 그림책
              추천·검색 기능을 제공합니다.{' '}
              {nlActive
                ? '책 정보는 예스24에서 받아 보여주며, 예스24에 없는 책은 국립중앙도서관 자료를 이용합니다.'
                : `책 정보(제목·표지·출판사 등)는 ${bookSource}에서 받아 보여줍니다.`}
            </p>
          ),
        },
        {
          title: '회원 가입과 계정',
          body: (
            <ul>
              <li>카카오·구글·Apple 계정으로 로그인하면 가입됩니다. 이 약관과 개인정보처리방침에 동의한 것으로 봅니다.</li>
              <li>계정은 본인만 사용해야 하며, 다른 사람의 계정을 쓰거나 계정을 넘길 수 없습니다.</li>
            </ul>
          ),
        },
        {
          title: '이용자의 의무',
          body: (
            <>
              <p>이용자는 다음 행위를 해서는 안 됩니다.</p>
              <ul>
                <li>다른 사람의 개인정보, 특히 아이의 이름·얼굴 등 알아볼 수 있는 정보를 동의 없이 올리는 행위</li>
                <li>다른 사람의 저작권 등 권리를 침해하는 글·사진을 올리는 행위 (책 본문 전체 촬영본 게시 등)</li>
                <li>욕설·혐오·음란·광고·도배 등 다른 이용자에게 불쾌감을 주거나 서비스 목적과 맞지 않는 게시</li>
                <li>서비스 운영을 방해하거나 비정상적인 방법으로 데이터를 수집하는 행위</li>
              </ul>
            </>
          ),
        },
        {
          title: '게시물의 권리와 이용',
          body: (
            <ul>
              <li>이용자가 작성한 기록과 사진의 권리는 작성자에게 있습니다.</li>
              <li>
                작성자는 서비스가 기록을 다른 이용자에게 보여주고, 시기별 추천·검색·통계에 활용하며, 검색엔진과 공유 화면에
                노출하는 데 필요한 범위에서 이용하는 것을 허락합니다. 이 허락은 기록을 삭제하거나 탈퇴하면 끝납니다.
              </li>
              <li>기록은 언제든 직접 수정·삭제할 수 있습니다.</li>
            </ul>
          ),
        },
        {
          title: '운영자의 게시물 관리',
          body: (
            <p>
              운영자는 3번의 의무를 어긴 게시물이나 서비스 목적과 맞지 않는 게시물을 숨길 수 있습니다. 반복되거나 심한 경우
              이용을 제한할 수 있습니다. 숨김에 이의가 있으면 {CONTACT}로 알려 주세요.
            </p>
          ),
        },
        {
          title: '서비스의 변경과 중단',
          body: (
            <ul>
              <li>서비스는 무료로 제공되며, 더 나은 서비스를 위해 기능을 바꾸거나 추가·종료할 수 있습니다.</li>
              <li>
                점검·장애·외부 서비스(
                {nlActive ? '예스24, 국립중앙도서관, 카카오(로그인)' : active ? '카카오, 예스24' : '카카오'}, 구글, Apple, 호스팅 업체 등) 문제로 일시 중단될 수 있습니다. 서비스를 완전히 종료할 때는 최소
                30일 전에 알리고, 기록을 내려받거나 정리할 수 있는 방법을 안내합니다.
              </li>
            </ul>
          ),
        },
        {
          title: '책임의 한계',
          body: (
            <ul>
              <li>
                기록과 추천은 이용자들의 경험을 모은 참고 정보입니다. 아이에게 맞는 책인지는 보호자가 판단해 주세요.
              </li>
              <li>
                {nlActive
                  ? '책 정보는 예스24·국립중앙도서관에서 받아 오며, 틀리거나 바뀔 수 있습니다.'
                  : `책 정보는 ${bookSource}에서 받아 오며, 내용이 틀리거나 바뀔 수 있습니다.`}
              </li>
              <li>이용자 사이의 다툼이나 이용자가 올린 게시물로 생긴 문제에 대해 운영자는 고의나 중대한 과실이 없는 한 책임지지 않습니다.</li>
            </ul>
          ),
        },
        {
          title: '회원 탈퇴',
          body: (
            <p>
              이용자는 언제든 마이페이지의 &lsquo;회원 탈퇴&rsquo;로 탈퇴할 수 있습니다. 탈퇴하면 계정과 모든 기록·사진이
              삭제되며 되돌릴 수 없습니다. 자세한 내용은 <Link href="/privacy" className="text-main underline">개인정보처리방침</Link>을
              확인해 주세요.
            </p>
          ),
        },
        {
          title: '약관의 변경',
          body: <p>약관이 바뀌면 시행 7일 전부터 서비스 화면을 통해 알립니다. 바뀐 약관에 동의하지 않으면 탈퇴할 수 있습니다.</p>,
        },
        {
          title: '문의와 분쟁',
          body: (
            <p>
              문의: {CONTACT}
              <br />이 약관은 대한민국 법을 따르며, 분쟁이 생기면 민사소송법에 따른 관할 법원에서 해결합니다.
            </p>
          ),
        },
      ]}
    />
  )
}
