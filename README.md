# WINFRAME 홈페이지 (winframe.co.kr)

| 경로 | 내용 |
|---|---|
| index.html | 메인 (회사소개·사업 분야·시공사례 전체·견적 절차·문의) |
| window.html | 창호 제품 (슬라이딩·틸트앤턴·도어·커튼월·유리) + 창호 시공사례 |
| office.html | 오피스 파티션 (더블·싱글·공유오피스형·부스·공통 사양) + 오피스 시공사례 |
| assets/ | style.css, main.js(문의 폼·시공사례 구분), img/(제품 사진) |
| works/ | 시공사례 사진 — **자동 생성, 직접 넣지 않음** |
| scripts/sync_notion.py | 노션 「🌐 홈페이지 게시」 → 시공사례 반영 |
| .github/workflows/deploy.yml | 매일 09:00·18:00 자동 갱신 + 배포 |
| apps_script/Code.gs | 문의 폼 접수 (info@ 시트 기록 + 첨부 파일 드라이브 저장 + 메일 알림) |
| assets/works-state.css | 자동 생성 — 시공사례 0건이면 메뉴 링크 숨김 |
| robots.txt · sitemap.xml | 네이버 서치어드바이저 · 구글 서치콘솔 등록용 |

## 시공사례 올리는 법
1. 노션 「🌐 홈페이지 게시」에 새 줄: 게시 제목·지역·적용 제품·유리 사양·소개 문구·사진
2. 다 되면 **게시 승인** 체크
3. 적용 제품에 '오피스 파티션'이 있으면 오피스, 없으면 창호로 자동 구분
4. 다음 09:00 또는 18:00에 홈페이지에 반영되고 노션 상태가 '게시완료'로 바뀜
   (바로 반영: GitHub → Actions → 홈페이지 갱신 → Run workflow)
5. 내리려면 '게시 승인' 체크 해제 → 다음 갱신 때 빠지고 '게시대기'로 돌아감

## 설정값
- GitHub 저장소 Settings → Secrets → Actions: `NOTION_TOKEN`
- GitHub Pages 소스: GitHub Actions, 사용자 도메인 winframe.co.kr
- assets/main.js `FORM_ENDPOINT` = Apps Script 웹 앱 URL
