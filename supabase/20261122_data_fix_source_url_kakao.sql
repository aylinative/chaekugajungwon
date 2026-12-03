-- 책 정보 링크(source_url)를 기본 책 검색 API(현재 카카오)로 통일 (2026.11.22, 운영자)
-- 대상: 2026.11.21 쏜맘·2026.11.22 린자매맘 입력 때 엑셀 D열(알라딘·네이버·예스24·교보·영풍) 링크로 넣은 책 19권 = DB에서 카카오 링크가 아닌 책 전부.
-- 링크는 ISBN으로 카카오를 조회해 받은 url. 옛 값과 같을 때만 바꿈(그 사이 바뀐 책은 건드리지 않음).
-- 원칙(운영자): 책 링크는 지금 기본 API 것 — 지금은 카카오, 예스24 전환(2026.11.25) 뒤엔 예스24.
begin;

-- 화난 거 아니래도!
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=7164121&q=%ED%99%94%EB%82%9C+%EA%B1%B0+%EC%95%84%EB%8B%88%EB%9E%98%EB%8F%84%21' where book_key='9788925569819' and source_url='https://m.ypbooks.co.kr/books/202602274897939171?gubun=NM&NaPm=ct%3Dmsvrtey0%7Cci%3D4f5201ae6d4be9edf5402bea7f8a1126d7bef605%7Ctr%3Dboksl1%7Csn%3D5295494%7Chk%3D9027777162fecffb3d7e20d825b4e4deb32675f1';
-- 화가 나서 그랬어!
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=499212&q=%ED%99%94%EA%B0%80+%EB%82%98%EC%84%9C+%EA%B7%B8%EB%9E%AC%EC%96%B4%21' where book_key='9788932374116' and source_url='https://product.kyobobook.co.kr/detail/S000000575369';
-- 노란 우산
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=590154&q=%EB%85%B8%EB%9E%80+%EC%9A%B0%EC%82%B0' where book_key='9788943306915' and source_url='https://search.shopping.naver.com/book/catalog/32438310849?cat_id=50006103&frm=MBOKPRO&query=%EB%85%B8%EB%9E%80%EC%9A%B0%EC%82%B0+%EC%B1%85&NaPm=ct%3Dmuglxjls%7Cci%3D3ccfe969c71ea6c27d73e0a2bbe44d7f55cf2bb1%7Ctr%3Dboknx%7Csn%3D95694%7Chk%3D71d731e4830d732caf9d488da84ababa9789f95f';
-- 숨바꼭질 ㄱㄴㄷ
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6411464&q=%EC%88%A8%EB%B0%94%EA%BC%AD%EC%A7%88+%E3%84%B1%E3%84%B4%E3%84%B7' where book_key='9791157413744' and source_url='https://www.aladin.co.kr/m/mproduct.aspx?itemid=322236171';
-- 숨바꼭질 ㅏㅑㅓㅕ
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6370312&q=%EC%88%A8%EB%B0%94%EA%BC%AD%EC%A7%88+%E3%85%8F%E3%85%91%E3%85%93%E3%85%95' where book_key='9791157413751' and source_url='https://www.aladin.co.kr/m/mproduct.aspx?ItemId=318858801';
-- 꽃처럼 말해요
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=7223919&q=%EA%BD%83%EC%B2%98%EB%9F%BC+%EB%A7%90%ED%95%B4%EC%9A%94' where book_key='9791158366230' and source_url='https://aladin.kr/p/TSeP6';
-- 난 (안) 무서워
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=5167364&q=%EB%82%9C+%28%EC%95%88%29+%EB%AC%B4%EC%84%9C%EC%9B%8C' where book_key='9791161721712' and source_url='https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=223287528';
-- 여름 소리
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6376972&q=%EC%97%AC%EB%A6%84+%EC%86%8C%EB%A6%AC' where book_key='9791161725963' and source_url='https://naver.me/5NeyjSwL';
-- 네 마음대로 그려 봐!
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=5110829&q=%EB%84%A4+%EB%A7%88%EC%9D%8C%EB%8C%80%EB%A1%9C+%EA%B7%B8%EB%A0%A4+%EB%B4%90%21' where book_key='9791164630455' and source_url='https://www.aladin.co.kr/m/mproduct.aspx?itemid=212927975';
-- 산책은 정말 즐거워
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6070081&q=%EC%82%B0%EC%B1%85%EC%9D%80+%EC%A0%95%EB%A7%90+%EC%A6%90%EA%B1%B0%EC%9B%8C' where book_key='9791164633005' and source_url='https://www.aladin.co.kr/m/mproduct.aspx?itemid=294585425';
-- 뜨거운 책
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6098613&q=%EB%9C%A8%EA%B1%B0%EC%9A%B4+%EC%B1%85' where book_key='9791164633203' and source_url='https://m.yes24.com/Goods/Detail/110171127?pid=157529&NaPm=ct%3Dms8qm194%7Cci%3D8c06362efb5e5aa3db439894e82c3f3f19e9da78%7Ctr%3Dboksl1%7Csn%3D187110%7Chk%3D9ef636f0c86d7638d5a1b983f93c459e865d05a4';
-- 엉망진창 시끄러운 쿵 쾅 퍽
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6280609&q=%EC%97%89%EB%A7%9D%EC%A7%84%EC%B0%BD+%EC%8B%9C%EB%81%84%EB%9F%AC%EC%9A%B4+%EC%BF%B5+%EC%BE%85+%ED%8D%BD' where book_key='9791164633913' and source_url='https://www.aladin.co.kr/m/mproduct.aspx?itemid=310504242';
-- 엄마는 언제나 나를 사랑하나요?
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6603762&q=%EC%97%84%EB%A7%88%EB%8A%94+%EC%96%B8%EC%A0%9C%EB%82%98+%EB%82%98%EB%A5%BC+%EC%82%AC%EB%9E%91%ED%95%98%EB%82%98%EC%9A%94%3F' where book_key='9791168630581' and source_url='https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=337493934';
-- 아주아주 배고픈 애벌레에 관한 모든 것 보드북
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6186058&q=%EC%95%84%EC%A3%BC%EC%95%84%EC%A3%BC+%EB%B0%B0%EA%B3%A0%ED%94%88+%EC%95%A0%EB%B2%8C%EB%A0%88%EC%97%90+%EA%B4%80%ED%95%9C+%EB%AA%A8%EB%93%A0+%EA%B2%83+%EB%B3%B4%EB%93%9C%EB%B6%81' where book_key='9791169251747' and source_url='https://aladin.kr/p/DQDYe';
-- 뱀이 너무 길어!
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=7285860&q=%EB%B1%80%EC%9D%B4+%EB%84%88%EB%AC%B4+%EA%B8%B8%EC%96%B4%21' where book_key='9791171259786' and source_url='https://www.aladin.co.kr/m/mproduct.aspx?itemid=400649010';
-- 잠자리가 말해요
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=7234377&q=%EC%9E%A0%EC%9E%90%EB%A6%AC%EA%B0%80+%EB%A7%90%ED%95%B4%EC%9A%94' where book_key='9791194028741' and source_url='https://www.aladin.co.kr/m/mproduct.aspx?ISBN=K422139749&start=pm_naver';
-- 바다 어항
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6713172&q=%EB%B0%94%EB%8B%A4+%EC%96%B4%ED%95%AD' where book_key='9791194246015' and source_url='https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=345846416';
-- 옥수수 옷벗기
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6880029&q=%EC%98%A5%EC%88%98%EC%88%98+%EC%98%B7%EB%B2%97%EA%B8%B0' where book_key='9791198106254' and source_url='https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=361574492';
-- We Play!
update books set source_url='https://search.daum.net/search?w=bookpage&bookId=6374477&q=We+Play%21' where book_key='9791198303707' and source_url='https://naver.me/FvTJMLit';

do $$ declare n int; begin
  select count(*) into n from books where source_url not like 'https://search.daum.net/%';
  if n <> 0 then raise exception '카카오 링크가 아닌 책이 % 권 남음 — 중단', n; end if;
end $$;

commit;
