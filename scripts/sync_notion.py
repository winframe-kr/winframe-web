"""
노션 '🌐 홈페이지 게시' DB → 홈페이지 사례 자동 반영

- '게시 승인'이 체크된 건만 works.html(전체)·window.html(창호)·office.html(오피스)의 WORKS 자리에 넣는다.
  적용 제품에 '오피스 파티션'(또는 '사일런트 부스')이 있으면 오피스, 아니면 창호로 나눈다.
- 사진은 내려받아 works/ 폴더에 1600px JPEG로 줄여 저장한다 (노션 파일 주소는 1시간 뒤 만료되므로).
- 반영된 건은 노션에서 '게시 상태 = 게시완료', '게시일'(비어 있으면 오늘)로 표시한다.
- 승인이 해제된 건은 다음 실행 때 홈페이지에서 빠지고, 노션 상태가 '게시대기'로 돌아간다.
- 게시된 사례가 없으면 사례 구역과 메뉴 링크를 자동으로 숨긴다.
- '구분'(대표 담당 (당시 위드지스) / 공급 윈프레임)과 '추가 표기'(예: 설계 GDGG 건축사사무소)는
  제목 아래 작은 줄로 '구분 · 추가 표기' 형태로 보여 준다 (재직 중 현장을 윈프레임 실적처럼 보이지 않게).

환경변수: NOTION_TOKEN (노션 내부 통합 키)
시험 실행: python scripts/sync_notion.py --sample sample.json   (노션 없이 HTML만 생성)
"""
import datetime as dt
import hashlib
import html
import io
import json
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 페이지별 사례 자리: (파일, 표시 이름, 보여줄 구분)
TARGETS = [("works.html", "ALL", None)]
OFFICE_PRODUCTS = {"오피스 파티션", "사일런트 부스"}
WORKS_DIR = os.path.join(ROOT, "works")
DB_ID = "4268342b64be8140b91edcb7a32e0b85"  # 🌐 홈페이지 게시
API = "https://api.notion.com/v1"
NOTION_VERSION = "2022-06-28"
KST = dt.timezone(dt.timedelta(hours=9))
EMPTY = '<p class="empty">사례를 준비하고 있습니다.</p>'


def notion(method, path, body=None):
    req = urllib.request.Request(
        API + path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            "Authorization": "Bearer " + os.environ["NOTION_TOKEN"],
            "Notion-Version": NOTION_VERSION,
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def plain(prop):
    if not prop:
        return ""
    items = prop.get(prop["type"]) or []
    return "".join(t.get("plain_text", "") for t in items).strip()


def read_page(p):
    pr = p["properties"]
    files = []
    for f in (pr.get("사진") or {}).get("files", []):
        url = f["file"]["url"] if f["type"] == "file" else f["external"]["url"]
        files.append(url)
    date = (pr.get("게시일") or {}).get("date") or {}
    return {
        "id": p["id"],
        "title": plain(pr.get("게시 제목")),
        "region": plain(pr.get("지역")),
        "glass": plain(pr.get("유리 사양")),
        "intro": plain(pr.get("소개 문구")),
        "kind": ((pr.get("구분") or {}).get("select") or {}).get("name", ""),
        "note": plain(pr.get("추가 표기")),
        "products": [o["name"] for o in (pr.get("적용 제품") or {}).get("multi_select", [])],
        "date": date.get("start") or "",
        "status": ((pr.get("게시 상태") or {}).get("select") or {}).get("name", ""),
        "approved": (pr.get("게시 승인") or {}).get("checkbox", False),
        "photos": files,
    }


def category(products):
    return "office" if OFFICE_PRODUCTS & set(products) else "window"


def query_all(filter_=None):
    out, cursor = [], None
    while True:
        body = {"page_size": 100}
        if filter_:
            body["filter"] = filter_
        if cursor:
            body["start_cursor"] = cursor
        res = notion("POST", f"/databases/{DB_ID}/query", body)
        out += [read_page(p) for p in res["results"]]
        if not res.get("has_more"):
            return out
        cursor = res["next_cursor"]


def save_photo(url, key):
    """url 경로(쿼리 제외) 기준 이름으로 저장 → 같은 사진은 다시 받지 않음"""
    from PIL import Image, ImageOps

    name = f"{key[:8]}-{hashlib.sha1(url.split('?')[0].encode()).hexdigest()[:10]}.jpg"
    path = os.path.join(WORKS_DIR, name)
    if not os.path.exists(path):
        with urllib.request.urlopen(url, timeout=120) as r:
            raw = r.read()
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
        im.thumbnail((1600, 1600), Image.LANCZOS)
        im.save(path, "JPEG", quality=80, optimize=True, progressive=True)
    return name


def render(items, show_tag=False):
    if not items:
        return EMPTY
    e = html.escape
    cards = []
    for it in items:
        imgs = "".join(
            f'<img src="works/{e(n)}" alt="{e(it["title"])} 사진 {i + 1}" loading="lazy">'
            for i, n in enumerate(it["photo_files"])
        )
        if len(it["photo_files"]) > 1:
            fig = f'<div class="work-imgs" tabindex="0" aria-label="사진 넘겨보기">{imgs}</div>'
        elif imgs:
            fig = f'<figure class="work-img">{imgs}</figure>'
        else:
            fig = ""
        meta = " · ".join(x for x in [it["region"], ", ".join(it["products"])] if x)
        credit = " · ".join(x for x in [it.get("kind", ""), it.get("note", "")] if x)
        cat = it.get("cat") or category(it["products"])
        tag = f'<span class="work-tag">{"오피스" if cat == "office" else "창호"}</span>' if show_tag else ""
        cards.append(
            f'<article class="work" data-cat="{cat}">'
            + fig
            + tag
            + f"<h3>{e(it['title'])}</h3>"
            + (f'<p class="work-credit">{e(credit)}</p>' if credit else "")
            + (f'<p class="work-meta">{e(meta)}</p>' if meta else "")
            + (f'<p class="work-glass">유리 {e(it["glass"])}</p>' if it["glass"] else "")
            + (f"<p>{e(it['intro'])}</p>" if it["intro"] else "")
            + "</article>"
        )
    return '<div class="works">' + "".join(cards) + "</div>"


def write_page(fname, key, fragment):
    path = os.path.join(ROOT, fname)
    with open(path, encoding="utf-8") as f:
        src = f.read()
    start, end = f"<!-- WORKS:{key}:START -->", f"<!-- WORKS:{key}:END -->"
    pat = re.compile(re.escape(start) + r".*?" + re.escape(end), re.S)
    if not pat.search(src):
        sys.exit(f"{fname} 에 WORKS:{key} 표시가 없습니다.")
    new = pat.sub(lambda _: f"{start}\n    {fragment}\n    {end}", src)
    if new != src:
        with open(path, "w", encoding="utf-8") as f:
            f.write(new)
        return True
    return False


def main():
    os.makedirs(WORKS_DIR, exist_ok=True)
    sample = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--sample" else None

    if sample:
        with open(sample, encoding="utf-8") as f:
            pages = json.load(f)
        for p in pages:
            p.setdefault("photo_files", [])
    else:
        pages = query_all()
        for p in pages:
            p["photo_files"] = []
        for p in pages:
            if p["approved"]:
                p["photo_files"] = [save_photo(u, p["id"].replace("-", "")) for u in p["photos"]]

    shown = [p for p in pages if p.get("approved", True) and p["title"]]
    shown.sort(key=lambda p: p["date"] or "9999", reverse=True)

    for p in shown:
        p["cat"] = category(p["products"])
    changed = False
    for fname, key, cat in TARGETS:
        items = [p for p in shown if cat is None or p["cat"] == cat]
        changed |= write_page(fname, key, render(items, show_tag=cat is None))

    # 사례가 하나도 없으면 메뉴의 '사례' 링크 숨김
    state = os.path.join(ROOT, "assets", "works-state.css")
    css = "/* 자동 생성 파일 (scripts/sync_notion.py) — 사례가 없으면 메뉴의 사례 링크를 숨김 */\n"
    css += "" if shown else ".nav-works,.works-link{display:none}\n"
    old = open(state, encoding="utf-8").read() if os.path.exists(state) else None
    if old != css:
        with open(state, "w", encoding="utf-8") as f:
            f.write(css)
        changed = True

    # 쓰지 않는 사진 정리 (이 폴더는 스크립트 전용)
    keep = {n for p in shown for n in p["photo_files"]}
    for n in os.listdir(WORKS_DIR):
        if n.endswith(".jpg") and n not in keep:
            os.remove(os.path.join(WORKS_DIR, n))

    with open(os.path.join(WORKS_DIR, "works.json"), "w", encoding="utf-8") as f:
        json.dump(
            [{k: p[k] for k in ("id", "title", "cat", "kind", "note", "region", "products", "glass", "intro", "date", "photo_files")} for p in shown],
            f, ensure_ascii=False, indent=1,
        )

    if not sample:
        today = dt.datetime.now(KST).date().isoformat()
        for p in pages:
            props = {}
            if p["approved"] and p["title"] and p["status"] != "게시완료":
                props["게시 상태"] = {"select": {"name": "게시완료"}}
                if not p["date"]:
                    props["게시일"] = {"date": {"start": today}}
            elif not p["approved"] and p["status"] == "게시완료":
                props["게시 상태"] = {"select": {"name": "게시대기"}}
            if props:
                notion("PATCH", f"/pages/{p['id']}", {"properties": props})

    print(f"게시 {len(shown)}건 / 페이지 {'변경됨' if changed else '변경 없음'}")


if __name__ == "__main__":
    main()
