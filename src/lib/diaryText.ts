// 책육아 일기 최소 길이 (2026.12.04 운영자 — '..'처럼 대충 쓴 글을 막으려고)
// 공백·문장부호·기호는 빼고 글자(한글 자모 포함)·숫자만 센다 → '.....'·'   ..'은 통과 못 함.
// 서버(기록 저장·수정 API)와 화면(기록하기)이 같이 쓴다.
export const DIARY_MIN_CHARS = 5

export function diaryCharCount(text: string | null | undefined): number {
  return (text ?? '').match(/[\p{L}\p{N}]/gu)?.length ?? 0
}

export const isDiaryLongEnough = (text: string | null | undefined) => diaryCharCount(text) >= DIARY_MIN_CHARS

export const DIARY_TOO_SHORT_MESSAGE = `책육아 일기를 ${DIARY_MIN_CHARS}자 이상 적어주세요.`
