// 도서관 찾기 — 지역(서울 25·경기 31)별 대표 통합 도서관 사이트 (2026.12.10 조사, scripts/library/build-sites.mjs가 생성)
// search는 '감정호텔' 검색으로 실제 결과를 확인한 곳만. 없으면 폴백(첫 화면 열기 + 제목 복사).
// 조사 원본·메모: data/library-sites-survey.csv — 손으로 고치지 말고 data/library-survey-results.json을 고친 뒤 다시 생성할 것.

export type LibrarySearch =
  | { method: 'GET'; action: string; keywordField: string; extraFields?: Record<string, string> }
  // POST는 action의 쿼리(예: 금천 ?selfId=1097)를 주소에 그대로 두고 keywordField·extraFields만 본문으로
  | { method: 'POST'; action: string; keywordField: string; extraFields?: Record<string, string> }
  // 검색어가 주소 경로나 # 뒤에 들어가는 사이트: {keyword} 자리에 encodeURIComponent(제목)
  | { method: 'TEMPLATE'; template: string }

export type LibrarySite = {
  sido: '서울' | '경기'
  area: string
  name: string
  home: string
  search?: LibrarySearch
  // 이 지역에 교육청 소속 도서관이 있음 → EDU_OFFICE_SITES[sido]를 보조 링크('교육청 도서관에서도 찾기')로
  hasEduOffice?: true
}

// 교육청 통합도서관 — 구·시 통합검색에 안 나오는 교육청 소속 도서관용
export const EDU_OFFICE_SITES: Record<'서울' | '경기', Omit<LibrarySite, 'sido' | 'area' | 'hasEduOffice'>> = {
  "서울": {
    "name": "서울특별시교육청 통합도서관",
    "home": "https://lib.sen.go.kr/lib/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.sen.go.kr/lib/intro/search/index.do",
      "keywordField": "search_text",
      "extraFields": {
        "menu_idx": "0",
        "booktype": "BOOKANDNONBOOK"
      }
    }
  },
  "경기": {
    "name": "경기도교육청 통합도서관",
    "home": "https://lib.goe.go.kr/lib/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.goe.go.kr/lib/intro/search/index.do",
      "keywordField": "search_text",
      "extraFields": {
        "menu_idx": "0",
        "booktype": "BOOKANDNONBOOK"
      }
    }
  }
}

export const LIBRARY_SITES: LibrarySite[] = [
  {
    "sido": "서울",
    "area": "강남구",
    "name": "강남구립도서관 통합검색",
    "home": "https://library.gangnam.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://library.gangnam.go.kr/intro/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL",
        "searchLibrary": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "강동구",
    "name": "강동구립도서관 소장자료검색",
    "home": "https://www.gdlibrary.or.kr/portal/main",
    "search": {
      "method": "GET",
      "action": "https://www.gdlibrary.or.kr/portal/menu/38/book/search/collection",
      "keywordField": "searchInput",
      "extraFields": {
        "searchType": "normal",
        "tabSearch": "false",
        "form_code": "",
        "media_code": "",
        "doc_type": "",
        "title": "",
        "author": "",
        "publisher": "",
        "isbn": "",
        "keyword": "",
        "pub_year_from": "",
        "pub_year_to": "",
        "manage_code": "MH,MF,MA,MB,BR,MC,MD,ME",
        "smart_manage_code": "GD,BR_150,MC_310,MB_250,ME_620,MD_550,MA_026,ME_619,MF_F012,MH_MH05,GD",
        "small_manage_code": ""
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "강북구",
    "name": "강북구립도서관 통합검색",
    "home": "https://www.gblib.or.kr/",
    "search": {
      "method": "TEMPLATE",
      "template": "https://www.gblib.or.kr/search/gate.do?a_lib=#a_qf=Z&a_lib=&a_q={keyword}"
    }
  },
  {
    "sido": "서울",
    "area": "강서구",
    "name": "강서구립도서관 통합검색",
    "home": "https://lib.gangseo.seoul.kr/",
    "search": {
      "method": "TEMPLATE",
      "template": "https://lib.gangseo.seoul.kr/KeywordSearchResult/{keyword}"
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "관악구",
    "name": "관악구립도서관 통합검색",
    "home": "https://lib.gwanak.go.kr/galib/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.gwanak.go.kr/galib/program/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "BOOK",
        "searchKey": "ALL",
        "searchLibrary": "ALL"
      }
    }
  },
  {
    "sido": "서울",
    "area": "광진구",
    "name": "광진구립도서관 통합검색",
    "home": "https://www.gwangjinlib.seoul.kr/intro.do",
    "search": {
      "method": "GET",
      "action": "https://www.gwangjinlib.seoul.kr/gjinfo/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL",
        "searchLibrary": "ALL"
      }
    }
  },
  {
    "sido": "서울",
    "area": "구로구",
    "name": "구로통합도서관 지혜의 등대",
    "home": "https://lib.guro.go.kr/",
    "search": {
      "method": "TEMPLATE",
      "template": "https://lib.guro.go.kr/#/search/ex?all=1%7Ck%7Ca%7C{keyword}"
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "금천구",
    "name": "금천구립도서관 통합자료검색",
    "home": "https://geumcheonlib.seoul.kr/",
    "search": {
      "method": "POST",
      "action": "https://geumcheonlib.seoul.kr/geumcheonlib/uce/search/totalList.do?selfId=1097",
      "keywordField": "searchKeyword",
      "extraFields": {
        "page": "1",
        "article": "SCORE",
        "display": "10"
      }
    }
  },
  {
    "sido": "서울",
    "area": "노원구",
    "name": "노원구립도서관 통합검색",
    "home": "https://www.nowonlib.kr/",
    "search": {
      "method": "TEMPLATE",
      "template": "https://www.nowonlib.kr/KeywordSearchResult/{keyword}"
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "도봉구",
    "name": "도봉구통합도서관",
    "home": "http://www.unilib.dobong.kr/main.do",
    "search": {
      "method": "GET",
      "action": "http://www.unilib.dobong.kr/site/search/search00.do",
      "keywordField": "search_txt",
      "extraFields": {
        "cmd_name": "bookandnonbooksearch",
        "search_type": "detail",
        "search_item": "",
        "manage_code": "MA,MB,MC,ME,MG,MJ,MF,MH,SA,MD,SB,SL,SM,SN,SO,SP,SK,SQ,SR,SS,ST,SU,SG,SH,SC"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "동대문구",
    "name": "동대문구립도서관 통합검색",
    "home": "https://www.l4d.or.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.l4d.or.kr/intro/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "BOOK",
        "searchLibrary": "ALL",
        "searchKey": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "동작구",
    "name": "동작구립도서관 통합검색",
    "home": "https://lib.dongjak.go.kr/dj/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.dongjak.go.kr/dj/intro/search/index.do",
      "keywordField": "search_text",
      "extraFields": {
        "menu_idx": "111",
        "booktype": "BOOK",
        "libraryCodes": "lib_MA,lib_MD,lib_MF,lib_ME,lib_MH,lib_MJ,lib_MK,lib_ML,lib_MC,lib_MN,lib_MP",
        "search_type": "L_TITLE"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "마포구",
    "name": "마포구립도서관 통합검색",
    "home": "https://mplib.mapo.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://mplib.mapo.go.kr/mcl/PGM3007/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "서대문구",
    "name": "서대문구립도서관 통합검색",
    "home": "https://lib.sdm.or.kr/sdmlib/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.sdm.or.kr/sdmlib/program/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL",
        "searchManageCode": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "서초구",
    "name": "서초구립도서관(통합)",
    "home": "https://public.seocholib.or.kr/",
    "search": {
      "method": "TEMPLATE",
      "template": "https://public.seocholib.or.kr/KeywordSearchResult/{keyword}"
    }
  },
  {
    "sido": "서울",
    "area": "성동구",
    "name": "성동구립도서관",
    "home": "https://www.sdlib.or.kr/main/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.sdlib.or.kr/main/site/search/search00.do",
      "keywordField": "search_txt",
      "extraFields": {
        "cmd_name": "bookandnonbooksearch",
        "search_type": "detail",
        "search_item": "search_title"
      }
    }
  },
  {
    "sido": "서울",
    "area": "성북구",
    "name": "성북구립도서관 통합도서관",
    "home": "https://www.sblib.seoul.kr/library/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.sblib.seoul.kr/library/menu/10012/program/30003/searchResultList.do",
      "keywordField": "query"
    }
  },
  {
    "sido": "서울",
    "area": "송파구",
    "name": "송파구통합도서관",
    "home": "https://www.splib.or.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.splib.or.kr/intro/menu/10003/program/30001/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "양천구",
    "name": "양천구 통합도서관",
    "home": "https://lib.yangcheon.or.kr/main/main.do",
    "search": {
      "method": "GET",
      "action": "https://lib.yangcheon.or.kr/main/site/search/bookSearch.do",
      "keywordField": "search_txt",
      "extraFields": {
        "cmd_name": "bookandnonbooksearch",
        "search_type": "detail",
        "search_item": "search_title"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "영등포구",
    "name": "영등포구립도서관",
    "home": "https://www.ydplib.or.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.ydplib.or.kr/intro/menu/10003/program/30001/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "용산구",
    "name": "용산구립통합도서관",
    "home": "https://www.yslibrary.or.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.yslibrary.or.kr/dream/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "은평구",
    "name": "은평구립도서관",
    "home": "https://www.eplib.or.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.eplib.or.kr/intro/menu/10003/program/30006/alpasq/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchManageCode": "ALL"
      }
    }
  },
  {
    "sido": "서울",
    "area": "종로구",
    "name": "종로구립도서관",
    "home": "https://lib.jongno.go.kr/",
    "search": {
      "method": "GET",
      "action": "https://lib.jongno.go.kr/menu/subpage/subpage_02/sub01.php",
      "keywordField": "search_value",
      "extraFields": {
        "library": "ALL",
        "search_type": "normal"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "서울",
    "area": "중구",
    "name": "중구도서관",
    "home": "https://www.junggulib.or.kr/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.junggulib.or.kr/SJGL/program/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchManageCode": "ALL"
      }
    }
  },
  {
    "sido": "서울",
    "area": "중랑구",
    "name": "중랑구립도서관",
    "home": "https://www.jungnanglib.seoul.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.jungnanglib.seoul.kr/intro/menu/10003/program/30001/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchManageCode": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "가평군",
    "name": "가평군립도서관",
    "home": "https://www.gaplib.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.gaplib.go.kr/intro/menu/10035/program/30005/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "BOOK",
        "searchLibrary": "ALL",
        "searchKey": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "고양시",
    "name": "고양시도서관센터",
    "home": "https://www.goyanglib.or.kr/center/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.goyanglib.or.kr/center/program/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchManageCode": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "과천시",
    "name": "과천시도서관",
    "home": "https://www.gclib.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.gclib.go.kr/lib/program/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchManageCode": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "경기",
    "area": "광명시",
    "name": "광명시도서관",
    "home": "https://gmlib.gm.go.kr/front/",
    "search": {
      "method": "GET",
      "action": "https://gmlib.gm.go.kr/front/index.php",
      "keywordField": "searchWord",
      "extraFields": {
        "g_page": "search",
        "m_page": "search01"
      }
    }
  },
  {
    "sido": "경기",
    "area": "광주시",
    "name": "광주시립도서관",
    "home": "https://lib.gjcity.go.kr/",
    "search": {
      "method": "GET",
      "action": "https://lib.gjcity.go.kr/lay1/program/S1T446C461/jnet/resourcessearch/resultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL",
        "searchLibrary": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "경기",
    "area": "구리시",
    "name": "구리시립도서관",
    "home": "https://www.gurilib.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.gurilib.go.kr/inlib/program/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchManageCode": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "군포시",
    "name": "군포시도서관",
    "home": "https://www.gunpolib.go.kr/",
    "search": {
      "method": "TEMPLATE",
      "template": "https://www.gunpolib.go.kr/#/search/si?all=1%7Ck%7Ca%7C{keyword}"
    }
  },
  {
    "sido": "경기",
    "area": "김포시",
    "name": "김포시도서관",
    "home": "https://www.gimpo.go.kr/lib/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.gimpo.go.kr/modam/bookSearchList.do",
      "keywordField": "searchKrwd",
      "extraFields": {
        "allCheck": "ALL",
        "rep": "1",
        "key": "11488",
        "manageCode": "BR,DK,GC,GR,HS,JG,MA,MS,PM,TJ,YG,YY,MD"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "경기",
    "area": "남양주시",
    "name": "남양주시도서관",
    "home": "https://lib.nyj.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.nyj.go.kr/jyy/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "ALL",
        "searchLibrary": "ALL",
        "searchKey": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "동두천시",
    "name": "동두천시도서관",
    "home": "https://lib.ddc.go.kr/ddclib/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.ddc.go.kr/ddclib/selectPopularBookDetail2.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "key": "708"
      }
    }
  },
  {
    "sido": "경기",
    "area": "부천시",
    "name": "부천시도서관",
    "home": "https://www.bcl.go.kr/",
    "search": {
      "method": "TEMPLATE",
      "template": "https://alpasq.bcl.go.kr/search/keyword/{keyword}"
    }
  },
  {
    "sido": "경기",
    "area": "성남시",
    "name": "성남시도서관",
    "home": "https://www.snlib.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.snlib.go.kr/intro/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "경기",
    "area": "수원시",
    "name": "수원시도서관",
    "home": "https://www.suwonlib.go.kr/",
    "search": {
      "method": "POST",
      "action": "https://mob.suwonlib.go.kr/search",
      "keywordField": "searchWord",
      "extraFields": {
        "login": "N"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "경기",
    "area": "시흥시",
    "name": "시흥시도서관",
    "home": "https://lib.siheung.go.kr/",
    "search": {
      "method": "TEMPLATE",
      "template": "https://lib.siheung.go.kr/#/search/si?all=1%7Ck%7Ca%7C{keyword}"
    }
  },
  {
    "sido": "경기",
    "area": "안산시",
    "name": "안산시도서관",
    "home": "https://lib.ansan.go.kr/",
    "search": {
      "method": "TEMPLATE",
      "template": "https://lib.ansan.go.kr/KeywordSearchResult/{keyword}"
    }
  },
  {
    "sido": "경기",
    "area": "안성시",
    "name": "안성시립도서관",
    "home": "https://www.anseong.go.kr/library/main.do",
    "search": {
      "method": "GET",
      "action": "https://www.anseong.go.kr/library/search/search.do",
      "keywordField": "searchTxt",
      "extraFields": {
        "mId": "0101010100",
        "searchKeyType": "K",
        "searchType": "ALL",
        "branchId": "0"
      }
    }
  },
  {
    "sido": "경기",
    "area": "안양시",
    "name": "안양시립도서관",
    "home": "https://lib.anyang.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.anyang.go.kr/intro/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchManageCode": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "양주시",
    "name": "양주시립도서관",
    "home": "https://www.libyj.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.libyj.go.kr/ojlake/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "ALL",
        "searchLibrary": "ALL",
        "searchKey": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "양평군",
    "name": "양평군 통합도서관",
    "home": "https://www.yplib.go.kr/"
  },
  {
    "sido": "경기",
    "area": "여주시",
    "name": "여주시립도서관",
    "home": "https://www.yjlib.go.kr/web/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.yjlib.go.kr/web/program/searchResultList.do",
      "keywordField": "searchWord",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "ALL",
        "searchLibrary": "ALL",
        "searchField": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "경기",
    "area": "연천군",
    "name": "연천군립도서관",
    "home": "https://library.yeoncheon.go.kr/index.do",
    "search": {
      "method": "GET",
      "action": "https://library.yeoncheon.go.kr/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "ALL",
        "searchLibrary": "ALL",
        "searchKey": "TITLE"
      }
    }
  },
  {
    "sido": "경기",
    "area": "오산시",
    "name": "오산시립도서관",
    "home": "https://www.osanlibrary.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.osanlibrary.go.kr/intro/program/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "용인시",
    "name": "용인시립도서관",
    "home": "https://lib.yongin.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.yongin.go.kr/intro/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "BOOK",
        "searchKey": "ALL",
        "searchTotalPbLibrary": "ALL",
        "searchPbLibrary": "ALL",
        "SearchStLibrary": "ALL",
        "SearchSmLibrary": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "의왕시",
    "name": "의왕시도서관",
    "home": "https://www.uwlib.or.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.uwlib.or.kr/jungang/program/searchResultList.do",
      "keywordField": "searchWord",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "ALL",
        "searchLibrary": "ALL",
        "searchPbLibrary": "ALL",
        "searchSmLibrary": "ALL",
        "searchField": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "의정부시",
    "name": "의정부시 도서관",
    "home": "https://www.uilib.go.kr/main/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.uilib.go.kr/main/intro/search/index.do",
      "keywordField": "title",
      "extraFields": {
        "menu_idx": "9",
        "booktype": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "경기",
    "area": "이천시",
    "name": "이천시 통합 도서관",
    "home": "https://www.icheonlib.go.kr/",
    "search": {
      "method": "GET",
      "action": "https://www.icheonlib.go.kr/search/tot/result",
      "keywordField": "q",
      "extraFields": {
        "si": "TOTAL",
        "st": "KWRD"
      }
    }
  },
  {
    "sido": "경기",
    "area": "파주시",
    "name": "파주시립도서관",
    "home": "https://lib.paju.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.paju.go.kr/jalib/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "ALL",
        "searchLibrary": "ALL",
        "searchKey": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "평택시",
    "name": "평택시립도서관",
    "home": "https://www.ptlib.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.ptlib.go.kr/intro/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "경기",
    "area": "포천시",
    "name": "포천시립도서관",
    "home": "https://lib.pocheon.go.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://lib.pocheon.go.kr/intro/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchKey": "ALL"
      }
    },
    "hasEduOffice": true
  },
  {
    "sido": "경기",
    "area": "하남시",
    "name": "하남시립도서관",
    "home": "https://www.hanamlib.go.kr/",
    "search": {
      "method": "GET",
      "action": "https://www.hanamlib.go.kr/kolaseek/search/plusSearchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE",
        "searchCategory": "ALL",
        "searchKey": "ALL"
      }
    }
  },
  {
    "sido": "경기",
    "area": "화성시",
    "name": "화성시립도서관",
    "home": "https://www.hscitylib.or.kr/intro/index.do",
    "search": {
      "method": "GET",
      "action": "https://www.hscitylib.or.kr/intro/program/searchResultList.do",
      "keywordField": "searchKeyword",
      "extraFields": {
        "searchType": "SIMPLE"
      }
    },
    "hasEduOffice": true
  }
]
