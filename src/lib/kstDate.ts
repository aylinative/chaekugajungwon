// 한국 날짜(YYYY-MM-DD, KST) — 하루 숫자 배너·튜토리얼이 '오늘 봤음'을 같은 기준으로 적게 (2026.12.31 공용으로 뺌)
export const kstToday = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
