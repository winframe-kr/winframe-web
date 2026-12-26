{
  // 문의 접수 주소: Google Apps Script 웹 앱 URL (설치 후 붙여넣기)
  const FORM_ENDPOINT = "https://script.google.com/macros/s/AKfycbwLxSGi0viJeBfgevLA__M1Gl7iDzFdIskmpnc9KKeYHDNSK4AFNPaUr4e4P6wNKVwuaQ/exec";
  const MAX_FILES = 3, MAX_BYTES = 15 * 1024 * 1024;


  // 첫 화면 이미지 천천히 넘기기
  const slides = [...document.querySelectorAll(".hero .slide")];
  const dots = [...document.querySelectorAll(".hero .dots button")];
  if (slides.length > 1) {
    let cur = 0, timer = null;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const show = (i) => {
      cur = (i + slides.length) % slides.length;
      slides.forEach((s, k) => s.classList.toggle("is-on", k === cur));
      dots.forEach((d, k) => d.setAttribute("aria-pressed", k === cur ? "true" : "false"));
    };
    const play = () => { clearInterval(timer); timer = setInterval(() => show(cur + 1), still ? 8000 : 6000); };
    dots.forEach((d, k) => d.addEventListener("click", () => { show(k); play(); }));
    document.addEventListener("visibilitychange", () => document.hidden ? clearInterval(timer) : play());
    play();
  }

  // 시공사례 전체/창호/오피스 구분
  const fbtns = document.querySelectorAll(".filter button");
  for (const b of fbtns) {
    // 보여줄 사례가 없는 구분 버튼은 숨김 (사례가 생기면 자동으로 다시 보임)
    b.hidden = b.dataset.f !== "all" && !document.querySelector(`.work[data-cat="${b.dataset.f}"]`);
    b.addEventListener("click", () => {
      for (const x of fbtns) x.setAttribute("aria-pressed", x === b ? "true" : "false");
      for (const w of document.querySelectorAll(".work")) {
        w.hidden = b.dataset.f !== "all" && w.dataset.cat !== b.dataset.f;
      }
    });
  }


  // 시공사례 사진: 6초 자동 넘김 + 밀어서 보기 + 이전/다음 버튼(마우스) + 점 표시
  {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const box of document.querySelectorAll(".work-imgs")) {
      const imgs = box.querySelectorAll("img");
      if (imgs.length < 2) continue;
      const wrap = document.createElement("div");
      wrap.className = "work-slider";
      box.parentNode.insertBefore(wrap, box);
      wrap.appendChild(box);
      const mk = (cls, label, txt) => { const b = document.createElement("button"); b.type = "button"; b.className = "work-nav " + cls; b.setAttribute("aria-label", label); b.textContent = txt; return b; };
      const prev = mk("prev", "이전 사진", "‹"), nextBtn = mk("next", "다음 사진", "›");
      const dots = document.createElement("div"); dots.className = "work-dots"; dots.setAttribute("aria-hidden", "true");
      imgs.forEach(() => dots.appendChild(document.createElement("i")));
      wrap.append(prev, nextBtn, dots);
      const step = () => box.clientWidth + 6;
      const idx = () => Math.min(imgs.length - 1, Math.max(0, Math.round(box.scrollLeft / step())));
      const go = (i) => box.scrollTo({ left: ((i + imgs.length) % imgs.length) * step(), behavior: "smooth" });
      const mark = () => [...dots.children].forEach((d, k) => d.classList.toggle("on", k === idx()));
      box.addEventListener("scroll", mark, { passive: true });
      prev.addEventListener("click", () => go(idx() - 1));
      nextBtn.addEventListener("click", () => go(idx() + 1));
      box.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft") { e.preventDefault(); go(idx() - 1); }
        if (e.key === "ArrowRight") { e.preventDefault(); go(idx() + 1); }
      });
      mark();
      if (reduce) continue;
      let timer = null, paused = false;
      const tick = () => { if (!paused && !document.hidden) go(idx() + 1); };
      const start = () => { clearInterval(timer); timer = setInterval(tick, 6000); };
      const hold = () => { paused = true; clearInterval(timer); };
      const release = () => { paused = false; start(); };
      wrap.addEventListener("mouseenter", hold);
      wrap.addEventListener("mouseleave", release);
      wrap.addEventListener("focusin", hold);
      wrap.addEventListener("focusout", release);
      box.addEventListener("touchstart", hold, { passive: true });
      box.addEventListener("touchend", () => setTimeout(release, 4000), { passive: true });
      start();
    }
  }

  const form = document.getElementById("inquiry");
  const msg = document.getElementById("formMsg");
  if (form) {
    const say = (text, kind) => { msg.textContent = text; msg.className = "form-msg " + (kind || ""); };
    const toBase64 = (file) => new Promise((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(",")[1] || "");
      r.onerror = fail;
      r.readAsDataURL(file);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      let bad = null;
      for (const el of form.querySelectorAll("[required]")) {
        const ok = el.type === "checkbox" ? el.checked : el.value.trim() !== "" && el.checkValidity();
        el.setAttribute("aria-invalid", ok ? "false" : "true");
        if (!ok && !bad) bad = el;
      }
      if (bad) { say("필수 항목(*)을 확인해 주세요.", "err"); bad.focus(); return; }
      if (form.website.value) return; // 스팸 차단용 숨은 칸

      const files = [...(form.files.files || [])];
      const total = files.reduce((n, f) => n + f.size, 0);
      if (files.length > MAX_FILES || total > MAX_BYTES) {
        say("첨부는 최대 3개, 합계 15MB까지 가능합니다. 큰 파일은 info@winframe.co.kr 로 보내주세요.", "err");
        return;
      }
      if (!FORM_ENDPOINT) {
        say("온라인 접수 준비 중입니다. 010-2188-5536 또는 info@winframe.co.kr 로 연락 주세요.", "err");
        return;
      }

      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      say(files.length ? "파일을 올리는 중입니다…" : "보내는 중입니다…");
      try {
        const data = new URLSearchParams();
        for (const [k, v] of new FormData(form)) if (typeof v === "string") data.append(k, v);
        data.set("page", location.href);
        data.set("fileCount", String(files.length));
        for (let i = 0; i < files.length; i++) {
          data.set(`file${i}_name`, files[i].name);
          data.set(`file${i}_type`, files[i].type || "application/octet-stream");
          data.set(`file${i}_data`, await toBase64(files[i]));
        }
        const res = await fetch(FORM_ENDPOINT, { method: "POST", body: data });
        const out = await res.json();
        if (!out.ok) throw new Error(out.error || "fail");
        form.reset();
        say("문의가 접수되었습니다. 확인 후 연락드리겠습니다.", "ok");
      } catch (err) {
        say("접수 중 문제가 생겼습니다. 010-2188-5536 또는 info@winframe.co.kr 로 연락 주세요.", "err");
      } finally {
        btn.disabled = false;
      }
    });
  }
}
