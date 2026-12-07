#!/usr/bin/env node
// 큐레이션 책 등록 — docs/curation/books.csv를 DB에 반영 (2026.12.08, data 탭)
//
// 쓰는 법 (data 탭 폴더에서):
//   node scripts/curation/import-books.mjs            ← 미리보기만(바뀔 내용 표시, DB 변경 없음)
//   node scripts/curation/import-books.mjs --apply    ← 미리보기와 같은 내용을 한 트랜잭션으로 반영
//   --file 다른.csv 로 파일 지정 가능
//
// CSV: isbn,title,topics,density,periods
//   isbn     ISBN13(체크 자리 검사)
//   title    새 책일 때만 쓰는 제목(이미 있는 책의 제목은 바꾸지 않음)
//   topics   주제 이름 또는 slug, ';'로 여러 개. 세부를 고르면 상위 주제도 함께 붙음(기록 저장 규칙과 같음)
//   density  글밥량 0~5, 비우면 바꾸지 않음
//   periods  운영자 추천 시기(씨앗;새싹;꽃잎;열매;나무;어른) — 기록 0개일 때 홈 시기 섹션 배치에만 씀
//
// 원칙:
//   · 키는 .env.local(DATABASE_URL·YES24_API_KEY)에서 읽기만 하고 출력하지 않는다. .env.local은 커밋하지 않는다(.gitignore).
//   · 책의 객관 정보(제목·저자·출판사·출간일·표지·소개·예스24 링크·절판·보드북)는 예스24에서 받아 저장한다(2026.12.08 운영자).
//     이미 있는 책은 표지·소개가 비어 있을 때만 채운다(있는 값은 바꾸지 않음). 이용자 주관 기록(일기·반응 등)은 만들지 않는다.
//   · 같은 책·같은 주제는 다시 넣지 않는다(여러 번 실행해도 결과 같음). 운영자 주제는 지우지 않는다(추가만).
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const pg = require('pg')

const ROOT = process.cwd()
const GROUPS = ['씨앗', '새싹', '꽃잎', '열매', '나무', '어른']
const args = process.argv.slice(2)
const APPLY = args.includes('--apply')
const fileArg = args.indexOf('--file')
const CSV_PATH = path.resolve(ROOT, fileArg >= 0 ? args[fileArg + 1] : 'docs/curation/books.csv')

function readEnv(name) {
  const text = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8')
  const m = text.match(new RegExp(`^${name}=(.*)$`, 'm'))
  const v = m ? m[1].trim().replace(/^["']|["']$/g, '') : ''
  if (!v) throw new Error(`.env.local에 ${name}가 없습니다`)
  return v
}

// 따옴표("…, …")를 지원하는 간단한 CSV 파서
function parseCsv(text) {
  const rows = []
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    if (!line.trim()) continue
    const cells = []
    let cur = ''
    let quoted = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ }
        else if (ch === '"') quoted = false
        else cur += ch
      } else if (ch === '"') quoted = true
      else if (ch === ',') { cells.push(cur); cur = '' }
      else cur += ch
    }
    cells.push(cur)
    rows.push(cells.map((c) => c.trim()))
  }
  return rows
}

function isbn13Ok(s) {
  if (!/^\d{13}$/.test(s)) return false
  let t = 0
  for (let i = 0; i < 12; i++) t += Number(s[i]) * (i % 2 ? 3 : 1)
  return (10 - (t % 10)) % 10 === Number(s[12])
}

// 소개 HTML → 평문(앱 lib/bookSearch plainText와 같은 규칙), 최대 2,000자(lib/bookUpsert와 같음)
function plainText(html) {
  const s = (html ?? '')
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim()
  return s ? s.slice(0, 2000) : null
}

function toIsoDate(d) {
  const s = (d ?? '').trim()
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 예스24 ISBN 상세 — 새 책 정보·제목 확인용. 초당 한도(10)를 사용자 검색과 나눠 쓰므로 1초에 1건.
async function yes24Detail(isbn, key) {
  const url = new URL('https://apis.yes24.com/v1/goods/itemDetail')
  url.searchParams.set('searchType', 'ISBN13')
  url.searchParams.set('query', isbn)
  url.searchParams.set('detail', 'Y')
  const res = await fetch(url, { headers: { 'X-Api-Key': key }, signal: AbortSignal.timeout(8000) })
  const data = await res.json().catch(() => null)
  if (res.ok && data?.success) return (data.data?.items ?? []).find((it) => it.isbn13 === isbn) ?? null
  if (data?.errorCode === 'GOODS_002' || data?.errorCode === 'SEARCH_001') return null
  throw new Error(`예스24 오류 ${res.status} ${data?.errorCode ?? ''}`)
}

async function main() {
  const rows = parseCsv(fs.readFileSync(CSV_PATH, 'utf8'))
  const header = rows.shift()?.map((h) => h.toLowerCase())
  const need = ['isbn', 'title', 'topics', 'density', 'periods']
  if (!header || need.some((h) => !header.includes(h))) throw new Error(`CSV 머리줄은 ${need.join(',')} 이어야 합니다`)
  if (new Set(header).size !== header.length) throw new Error('CSV 머리줄에 같은 이름이 두 번 있습니다')
  const col = (r, name) => r[header.indexOf(name)] ?? ''

  const client = new pg.Client({ connectionString: readEnv('DATABASE_URL'), ssl: { rejectUnauthorized: false } })
  await client.connect()
  try {
    // 주제 사전: 활성 주제·세부(이름·slug) → id, 세부의 상위 주제
    const { rows: tags } = await client.query(
      `select id, name, slug, level, parent_id from operator_tags where is_active and slug is not null`
    )
    const byKey = new Map()
    for (const t of tags) { byKey.set(t.name, t); byKey.set(t.slug, t) }
    const byId = new Map(tags.map((t) => [t.id, t]))
    const { rows: ops } = await client.query(`select id from users where is_operator order by created_at limit 1`)
    const operatorId = ops[0]?.id ?? null

    const errors = []
    const plan = []
    const seen = new Set()
    let yesKey = null

    for (const [i, r] of rows.entries()) {
      const line = i + 2
      if (r.length !== header.length) { errors.push(`${line}행: 칸 수가 ${r.length}개(머리줄은 ${header.length}개) — 쉼표·따옴표 확인`); continue }
      const isbn = col(r, 'isbn').replace(/[\s-]/g, '')
      const title = col(r, 'title')
      const densityText = col(r, 'density')
      const periods = col(r, 'periods').split(/[;,]/).map((s) => s.trim()).filter(Boolean)
      const topicNames = col(r, 'topics').split(/[;,]/).map((s) => s.trim()).filter(Boolean)

      if (!isbn13Ok(isbn)) { errors.push(`${line}행: ISBN13이 아니거나 체크 자리가 틀림 (${isbn})`); continue }
      if (seen.has(isbn)) { errors.push(`${line}행: 같은 ISBN이 위에 또 있음 (${isbn})`); continue }
      seen.add(isbn)
      const badPeriods = periods.filter((p) => !GROUPS.includes(p))
      if (badPeriods.length) errors.push(`${line}행: 모르는 시기 ${badPeriods.join(',')}`)
      let density = null
      if (densityText !== '') {
        density = Number(densityText)
        if (!Number.isInteger(density) || density < 0 || density > 5) errors.push(`${line}행: 글밥량은 0~5 (${densityText})`)
      }
      const tagIds = new Set()
      for (const n of topicNames) {
        const t = byKey.get(n)
        if (!t) { errors.push(`${line}행: 활성 주제에 없는 이름 '${n}'`); continue }
        tagIds.add(t.id)
        if (t.level === 'detail' && t.parent_id) { // 세부 → 상위 주제도(활성일 때만)
          if (byId.has(t.parent_id)) tagIds.add(t.parent_id)
          else errors.push(`${line}행: '${n}'의 상위 주제가 숨김 상태 — 주제 관리 화면 확인`)
        }
      }
      if (!tagIds.size) errors.push(`${line}행: 주제가 하나도 없음`)

      const { rows: found } = await client.query(
        `select b.id, b.title, b.operator_groups, b.operator_density, b.cover_image_url, b.description,
                (select count(*)::int from posts p where p.book_id = b.id and p.hidden_at is null) as posts,
                (select count(*)::int from posts p where p.book_id = b.id and p.hidden_at is null and p.child_reaction >= 2) as feed_posts,
                coalesce((select array_agg(tag_id::text) from book_topics bt where bt.book_id = b.id), '{}') as tag_ids
           from books b where b.book_key = $1`,
        [isbn]
      )
      const book = found[0] ?? null
      let yes = null
      // 새 책이거나, 있는 책이라도 표지·소개가 비어 있으면 예스24에서 받는다
      const needInfo = !book || !book.cover_image_url || !book.description
      if (needInfo) {
        yesKey ??= readEnv('YES24_API_KEY')
        await sleep(1000)
        yes = await yes24Detail(isbn, yesKey)
        if (!yes && !book) errors.push(`${line}행: 예스24에 없는 ISBN (${isbn}) — 국립중앙도서관 책은 따로 처리`)
        else if (yes && !book && yes.title.replace(/\s/g, '') !== title.replace(/\s/g, '')) {
          errors.push(`${line}행: CSV 제목 '${title}' ≠ 예스24 제목 '${yes.title}' — CSV를 고치거나 확인 후 다시`)
        }
      }
      // 있는 책의 빈 표지·소개 채우기(있는 값은 그대로)
      const fillCover = book && !book.cover_image_url && yes?.cover ? yes.cover : null
      const fillDesc = book && !book.description ? plainText(yes?.contentDetail?.bookIntroduction) : null
      // 홈에 큐레이션으로 나오려면(반응 2 이상 기록이 없을 때) 추천 시기가 있어야 한다
      if (!periods.length && !(book?.feed_posts > 0)) errors.push(`${line}행: 기록 없는 책은 추천 시기(periods)가 필요`)
      const haveTags = new Set(book?.tag_ids ?? [])
      const addTags = [...tagIds].filter((id) => !haveTags.has(id))
      // 시기 칸이 비어 있으면 기존 값을 바꾸지 않는다(지우지 않음)
      const groupsChanged = periods.length > 0 &&
        (book ? JSON.stringify([...book.operator_groups].sort()) !== JSON.stringify([...periods].sort()) : true)
      const densityChanged = density !== null && (book?.operator_density ?? null) !== density
      plan.push({ line, isbn, title, book, yes, periods, density, addTags, groupsChanged, densityChanged, fillCover, fillDesc })
    }

    // 미리보기
    const newBooks = plan.filter((p) => !p.book)
    console.log(`\n파일: ${path.relative(ROOT, CSV_PATH)} — ${plan.length}권`)
    console.log(`새 책 ${newBooks.length}권 / 이미 있는 책 ${plan.length - newBooks.length}권` +
      ` (그중 홈 자격 기록(반응 2 이상) 있는 책 ${plan.filter((p) => p.book?.feed_posts > 0).length}권 — 운영자 시기는 그런 기록이 없을 때만 쓰임)`)
    console.table(plan.map((p) => ({
      행: p.line,
      ISBN: p.isbn,
      제목: (p.book?.title ?? p.title).slice(0, 24),
      상태: p.book ? (p.book.feed_posts > 0 ? `기록 ${p.book.posts}` : p.book.posts > 0 ? `기록 ${p.book.posts}(홈 자격 없음)` : '책만 있음') : '새 책',
      '주제 추가': p.addTags.map((id) => byId.get(id)?.name).join(',') || '-',
      시기: p.groupsChanged ? p.periods.join(',') : '(같음)',
      글밥량: p.densityChanged ? p.density : '-',
      '표지·소개': !p.book ? '새로 저장' : [p.fillCover && '표지', p.fillDesc && '소개'].filter(Boolean).join('·') + (p.fillCover || p.fillDesc ? ' 채움' : '') || '-',
    })))
    if (errors.length) {
      console.log(`\n❌ 오류 ${errors.length}건 — 고친 뒤 다시 실행하세요(아무것도 반영하지 않음):`)
      errors.forEach((e) => console.log('  · ' + e))
      process.exitCode = 1
      return
    }
    const changes = plan.filter((p) => !p.book || p.addTags.length || p.groupsChanged || p.densityChanged || p.fillCover || p.fillDesc)
    if (!changes.length) { console.log('\n바뀔 것이 없습니다.'); return }
    if (!APPLY) { console.log(`\n미리보기만 했습니다. 반영하려면 --apply 를 붙여 다시 실행하세요. (바뀔 책 ${changes.length}권)`); return }

    // 반영 — 한 트랜잭션
    await client.query('begin')
    let inserted = 0, topicRows = 0, updated = 0
    for (const p of changes) {
      let bookId = p.book?.id
      if (!bookId) {
        const y = p.yes
        const { rows: ins } = await client.query(
          `insert into books (book_key, title, author, publisher, published_date, source_url, is_out_of_print, is_board_book,
                              operator_groups, operator_density, cover_image_url, description)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           on conflict (book_key) do nothing returning id`,
          [p.isbn, p.title, y.author ?? null, y.publisher ?? null, toIsoDate(y.publishDate), y.link ?? null,
           /절판|품절/.test(y.itemStatus ?? ''), y.itemFormat === '보드북' || /보드북/.test(y.title),
           p.periods, p.density, y.cover || null, plainText(y.contentDetail?.bookIntroduction)]
        )
        if (!ins[0]) throw new Error(`${p.line}행: 그 사이 같은 책이 생김 — 다시 실행하세요`)
        bookId = ins[0].id
        inserted++
      } else if (p.groupsChanged || p.densityChanged || p.fillCover || p.fillDesc) {
        if (p.fillCover || p.fillDesc) {
          // 비어 있을 때만 채움(그 사이 누가 채웠으면 그대로)
          await client.query(
            `update books set cover_image_url = coalesce(cover_image_url, $2), description = coalesce(description, $3) where id = $1`,
            [bookId, p.fillCover, p.fillDesc]
          )
        }
        const u = await client.query(
          `update books set operator_groups = case when $4 then $2::text[] else operator_groups end,
                            operator_density = coalesce($3, operator_density) where id = $1`,
          [bookId, p.periods, p.density, p.groupsChanged]
        )
        if (u.rowCount !== 1) throw new Error(`${p.line}행: 책을 찾지 못함(그 사이 지워짐?) — 다시 실행하세요`)
        updated++
      }
      for (const tagId of p.addTags) {
        const r = await client.query(
          `insert into book_topics (book_id, tag_id, added_by_role, added_by) values ($1,$2,'operator',$3)
           on conflict (book_id, tag_id) do nothing`,
          [bookId, tagId, operatorId]
        )
        topicRows += r.rowCount
      }
    }
    await client.query('commit')
    console.log(`\n✅ 반영 완료: 새 책 ${inserted}권, 표지·소개·시기·글밥량 바뀐 책 ${updated}권, 주제 연결 ${topicRows}개`)
    console.log('   홈 집계 뷰(20261208_data_curation_feed_view.sql)가 적용돼 있어야 홈에 보입니다.')
  } catch (e) {
    await client.query('rollback').catch(() => {})
    throw e
  } finally {
    await client.end()
  }
}

// 오류 메시지에 키·접속 주소가 섞여 나오지 않게 가린다
function safeMessage(e) {
  let msg = String(e?.message ?? e)
  for (const name of ['DATABASE_URL', 'YES24_API_KEY']) {
    try { const v = readEnv(name); if (v) msg = msg.split(v).join('***') } catch { /* 없음 */ }
  }
  return msg.replace(/postgres(ql)?:\/\/[^\s]+/g, 'postgres://***')
}

main().catch((e) => { console.error('오류:', safeMessage(e)); process.exit(1) })
