/**
 * 윈프레임 홈페이지 문의 접수 (Google Apps Script, info@winframe.co.kr 계정)
 *
 * 설치: info@ 드라이브에 Google 스프레드시트 "홈페이지 문의" 생성
 *      → 확장 프로그램 > Apps Script → 이 코드를 붙여넣고 저장
 *      → 함수 setup 을 한 번 실행해 권한 승인(시트·메일·드라이브)
 *      → 배포 > 새 배포 > 유형: 웹 앱 / 실행: 나(info@) / 액세스: 모든 사용자
 *      → 나온 웹 앱 URL을 홈페이지 assets/main.js 의 FORM_ENDPOINT 에 넣기
 *
 * 동작: 시트에 한 줄 기록 + 첨부 파일은 드라이브 "홈페이지 문의 첨부/날짜_회사" 폴더에 저장
 *      + info@ 로 알림 메일(첨부 폴더 링크 포함, 답장하면 문의자에게 바로 감)
 */
const NOTIFY_TO = "info@winframe.co.kr";
const SHEET_NAME = "문의";
const UPLOAD_ROOT = "홈페이지 문의 첨부";
const MAX_FILES = 3;
const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED = /\.(pdf|dwg|dxf|jpe?g|png|xlsx?|zip)$/i;
const HEADERS = ["접수시각", "성함/직급", "회사명", "연락처", "이메일", "현장", "품목", "문의 내용", "첨부", "처리 상태"];

function doPost(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.website) return json_({ ok: true });                 // 스팸 차단용 숨은 칸
    if (!p.name || !p.phone || !p.email || !p.message || !p.agree) {
      return json_({ ok: false, error: "missing" });
    }
    const clip = (v, n) => String(v || "").slice(0, n);
    const now = new Date();
    const row = {
      name: clip(p.name, 100), company: clip(p.company, 100), phone: clip(p.phone, 50),
      email: clip(p.email, 120), site: clip(p.site, 200), category: clip(p.category, 50),
      message: clip(p.message, 4000),
    };

    // 첨부 파일 저장
    let folderUrl = "";
    const count = Math.min(Number(p.fileCount || 0), MAX_FILES);
    if (count > 0) {
      const stamp = Utilities.formatDate(now, "Asia/Seoul", "yyMMdd_HHmm");
      const folder = folder_(UPLOAD_ROOT).createFolder(stamp + "_" + (row.company || row.name).replace(/[\\/:*?"<>|]/g, ""));
      let total = 0;
      for (let i = 0; i < count; i++) {
        const name = clip(p["file" + i + "_name"], 150);
        const data = p["file" + i + "_data"];
        if (!name || !data || !ALLOWED.test(name)) continue;
        const bytes = Utilities.base64Decode(data);
        total += bytes.length;
        if (total > MAX_BYTES) break;
        folder.createFile(Utilities.newBlob(bytes, p["file" + i + "_type"] || "application/octet-stream", name));
      }
      folderUrl = folder.getUrl();
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const values = [now, row.name, row.company, row.phone, row.email, row.site, row.category, row.message, folderUrl, "신규"];
      sheet_().appendRow(values.map(v => typeof v === "string" && /^[=+\-@]/.test(v) ? "'" + v : v));
    } finally {
      lock.releaseLock();
    }

    const body = [
      "홈페이지 문의가 접수되었습니다.", "",
      "성함/직급: " + row.name, "회사명: " + row.company, "연락처: " + row.phone, "이메일: " + row.email,
      "현장: " + row.site, "품목: " + row.category,
      folderUrl ? "첨부: " + folderUrl : "첨부: 없음",
      "", "[문의 내용]", row.message,
    ].join("\n");
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email);
    MailApp.sendEmail({
      to: NOTIFY_TO,
      subject: "[홈페이지 문의] " + (row.company || row.name) + (row.site ? " / " + row.site : ""),
      body: body,
      replyTo: isEmail ? row.email : NOTIFY_TO,
      name: "WINFRAME 홈페이지",
    });
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: "server" });
  }
}

function folder_(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 설치 직후 한 번 실행: 권한 승인 + 시트 머리글 + 첨부 폴더 생성 */
function setup() {
  sheet_();
  folder_(UPLOAD_ROOT);
}
