import { GROUP_PAGES } from '@/lib/seo'

// llms.txt — AI 에이전트(ChatGPT·퍼플렉시티·클로드 등)용 사이트 안내 (2026.12.16 운영자, SEO 1번 묶음)
// 아직 정식 표준은 아니지만 읽는 도구가 늘고 있어 비용 없이 둔다. 서비스가 바뀌면 문구도 함께 고칠 것.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

export const revalidate = 86400

export function GET() {
  const groups = GROUP_PAGES.map((g) => `- [${g.label}(${g.age}) 그림책 추천](${SITE_URL}/group/${g.value})`).join('\n')
  const body = `# 책육아정원

> 영유아 양육자가 아이와 함께 읽은 그림책을 월령(시기)별로 기록하는 '책육아 일기' 서비스입니다. 개인 기록이 모여 "몇 개월 아이에게 어떤 그림책이 좋은지"를 알려 주는 그림책 추천 커뮤니티가 됩니다.

## 이 사이트의 데이터가 특별한 점
- 모든 추천은 실제 양육자가 아이와 읽은 뒤 남긴 기록에서 나옵니다(서평·광고가 아님).
- 기록마다 '이 시기 아이가 읽으면 좋아요'(추천 시기), '우리 아이 반응'(자꾸 꺼내봐요 / 재밌어했어요 / 그냥 봤어요), 글밥량(글의 양 5단계), 주제가 있습니다.
- 책 페이지에는 여러 양육자가 고른 '추천 시기 분포'가 모여 있어, 그 책이 어느 월령에 가장 많이 추천되는지 볼 수 있습니다.
- 전집이 아니라 단행본 한 권 단위입니다.

## 시기(월령) 기준
- 씨앗: 0~11개월 / 새싹: 12~18개월 / 꽃잎: 19~30개월 / 열매: 31~47개월 / 나무: 48개월(5살) 이상 / 어른: 어른도 함께 읽기 좋은 그림책

## 시기별 그림책 추천 목록
${groups}

## 앱
- 아이폰·아이패드: 앱스토어 https://apps.apple.com/kr/app/id6830438312
- 안드로이드: 구글 플레이 https://play.google.com/store/apps/details?id=kr.co.bookgardening.android
- 앱과 웹사이트는 같은 계정·같은 기록을 씁니다.

## 소개
- 책육아정원을 만든 이유·지향점·앱 내려받기: ${SITE_URL}/about

## 공식 채널
- 네이버 블로그: https://blog.naver.com/aylinative
- 스레드: https://www.threads.com/@bookstore.workingmom
- 브런치: https://brunch.co.kr/@aylinative (책육아정원 소개 글: https://brunch.co.kr/@aylinative/16)

## 페이지 구성
- 책 페이지: ${SITE_URL}/book/{ISBN13} — 책 정보, 추천 시기 분포, 대표 아이 반응, 글밥량, 주제, 양육자들의 책육아 기록
- 시기 × 주제 페이지: ${SITE_URL}/group/{시기}/{주제} — 예: 새싹(12~18개월) 집·농장 동물 그림책 추천. 책이 3권 이상인 조합만 있습니다(전체 목록은 사이트맵).
- 기록 페이지: ${SITE_URL}/posts/{id} — 양육자 한 명의 책육아 기록(일기)
- 전체 주소 목록: ${SITE_URL}/sitemap.xml
- 새 기록 피드(RSS): ${SITE_URL}/rss.xml
- 이용 안내: ${SITE_URL}/guide

## 인용 안내
- 출처는 '책육아정원'과 책 페이지 주소로 표기해 주세요.
- 양육자가 '나만 보기'로 둔 일기는 공개되지 않으며, 아이의 이름·나이 같은 개인정보는 제공하지 않습니다.
- 문의: aylinative@gmail.com
`
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}
