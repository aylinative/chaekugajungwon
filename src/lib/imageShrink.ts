// 올리기 전 사진 줄이기 (2026.12.15, 브라우저 전용) — 정원 소식 사진(작업지시서 4-1)
//   긴 변 1600px·JPEG 품질 80%. 캔버스에 다시 그리므로 위치 정보(EXIF)는 남지 않는다.
//   휴대폰 사진의 회전 정보는 그릴 때 반영(createImageBitmap imageOrientation, 지원 안 하면 <img>가 반영).
const MAX_SIDE = 1600
const QUALITY = 0.8

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close() }
    } catch {
      // HEIC 등 지원 안 하는 형식 → 아래 <img>로 한 번 더
    }
  }
  const url = URL.createObjectURL(file)
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('사진을 열지 못했어요.'))
    el.src = url
  })
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) }
}

export async function shrinkImage(file: File): Promise<Blob> {
  const { source, width, height, done } = await decode(file)
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('사진을 줄이지 못했어요.')
    // 투명한 PNG·WebP를 JPEG로 바꾸면 투명 부분이 검게 되므로 흰 바탕을 먼저 칠한다
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('사진을 줄이지 못했어요.'))), 'image/jpeg', QUALITY)
    )
  } finally {
    done()
  }
}
