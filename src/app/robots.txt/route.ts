// robots.txt — 개인·비콘텐츠 경로는 크롤링 제외, 콘텐츠(홈·책·기록·시기별·검색)만 색인.
// 2026.12.16: MetadataRoute(robots.ts)는 주석 줄을 못 넣어서 직접 텍스트로 — 다음(Daum) 웹마스터 소유확인 줄이 주석 형식이라.
// ⚠️ 아래 #DaumWebMasterTool 줄을 지우면 다음 웹마스터 인증이 풀림(운영자가 PIN으로 등록, 2026.12.16).
// 배포 시 NEXT_PUBLIC_SITE_URL을 실제 도메인으로 설정할 것 (sitemap 절대 URL용)
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

const DAUM_VERIFICATION =
  '#DaumWebMasterTool:e8e145917bc166862ed9d7d963c9af01195f50cc9f2b14dfce56fcc2e7cc3d4b:NL+/hHI9BCi+CkEzk7qTug=='

export function GET() {
  // 다음 인증 줄은 맨 아래(다음 안내대로). 2026.12.17 PIN 재발급 — 새 줄로 교체
  const body = [
    'User-Agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /mypage',
    'Disallow: /moderation',
    'Disallow: /onboarding',
    'Disallow: /auth/',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
    DAUM_VERIFICATION,
    '',
  ].join('\n')
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' },
  })
}
