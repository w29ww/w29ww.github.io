/* Общий набор интерфейса для сайтов портфолио (без зависимостей).
   Подключение: <link rel="stylesheet" href="…/assets/kit.css"> и <script src="…/assets/kit.js"></script> в <head>.
   - <select data-kit> превращается в красивый выпадающий список (настоящий select остаётся для формы);
   - kit.confirm({...}) / kit.alert({...}) — своё окно вместо браузерного, возвращают Promise;
   - kit.toast("текст") — всплывающее уведомление снизу;
   - [data-reveal], [data-reveal-group] — плавное появление при прокрутке, [data-words] — заголовок по словам;
   - <html data-kit-i18n> — два языка: русский в разметке, английский в data-en (и data-en-<атрибут> + data-i18n),
     в скриптах — kit.t("рус", "eng"); язык выбирается сам, переключатель RU/EN — в углу страницы. */
(() => {
  const H = document.documentElement;
  H.classList.add("kit-js");

  // ===================== Язык (решаем до первой отрисовки) =====================
  // ?lang=en в ссылке → выбор посетителя (общий для всех страниц сайта) → язык браузера.
  const I18N = H.hasAttribute("data-kit-i18n");
  let lang = "ru";
  if (I18N) {
    let l = null;
    try { l = new URLSearchParams(location.search).get("lang") || localStorage.getItem("lang"); } catch {}
    if (l !== "ru" && l !== "en") l = (navigator.languages || [navigator.language || ""]).some((x) => /^(ru|be|kk|ky|hy)\b/i.test(x)) ? "ru" : "en";
    lang = l; H.lang = l;
    // пока английский текст не подставлен, страницу не показываем (с запасным таймером на случай ошибки)
    if (l === "en") { H.classList.add("i18n-wait"); setTimeout(() => H.classList.remove("i18n-wait"), 1500); }
  }
  const t = (ru, en) => (lang === "en" ? en : ru);
  // Подставляет английский один раз и снимает пометки, поэтому повторный вызов безопасен.
  // Страница зовёт kit.applyLang() первой строкой своего скрипта — дальше её код видит уже английский текст.
  function applyLang(root = document) {
    if (lang !== "en") return;
    root.querySelectorAll("[data-en]").forEach((el) => {
      if (el.tagName === "TITLE") document.title = el.dataset.en; else el.innerHTML = el.dataset.en;
      el.removeAttribute("data-en");
    });
    root.querySelectorAll("[data-i18n]").forEach((el) => {
      [...el.attributes].forEach(({ name, value }) => { const m = name.match(/^data-en-(.+)$/); if (m) { el.setAttribute(m[1], value); el.removeAttribute(name); } });
      el.removeAttribute("data-i18n");
    });
  }
  function langSwitch() {
    const box = document.createElement("div");
    box.className = "kit-lang";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", t("Язык", "Language"));
    box.innerHTML = ["ru", "en"].map((l) => `<button type="button" lang="${l}" data-l="${l}" aria-pressed="${l === lang}" title="${l === "ru" ? "Русский" : "English"}">${l.toUpperCase()}</button>`).join("");
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || b.dataset.l === lang) return;
      try { localStorage.setItem("lang", b.dataset.l); } catch {}
      const u = new URL(location.href); u.searchParams.set("lang", b.dataset.l);
      H.classList.add("kit-lang-leave");
      setTimeout(() => location.replace(u.href), 160);
    });
    // пустое место в конце страницы, чтобы переключатель не закрывал текст подвала
    const space = document.createElement("div");
    space.className = "kit-lang-space"; space.setAttribute("aria-hidden", "true");
    document.body.append(space, box);
    // при прокрутке вниз прячется, чтобы не закрывать текст; при прокрутке вверх, наверху и внизу страницы — снова виден
    let lastY = scrollY, ticking = false;
    addEventListener("scroll", () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = scrollY, end = y + innerHeight >= document.documentElement.scrollHeight - 40;
        if (Math.abs(y - lastY) < 6 && !end) return;
        box.classList.toggle("away", y > lastY && y > 120 && !end && !box.contains(document.activeElement));
        lastY = y;
      });
    }, { passive: true });
  }
  const ICONS = {
    chev: '<svg class="kit-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    check: '<svg class="kit-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8v5M12 16.5h.01"/><circle cx="12" cy="12" r="9"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/></svg>',
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let uid = 0;

  // ===================== Выпадающий список =====================
  function enhanceSelect(sel) {
    if (sel.dataset.kitReady) return;
    sel.dataset.kitReady = "1";
    const id = "kit" + ++uid;
    const wrap = document.createElement("div");
    wrap.className = "kit-select " + (sel.dataset.kitClass || "");
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    sel.classList.add("kit-native");
    sel.tabIndex = -1;
    sel.setAttribute("aria-hidden", "true");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "kit-trigger";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", id);
    const label = sel.getAttribute("aria-label") || (sel.labels && sel.labels[0] && sel.labels[0].textContent.trim());
    if (label) btn.setAttribute("aria-label", label);
    btn.innerHTML = `<span class="kit-val"></span>${ICONS.chev}`;
    wrap.appendChild(btn);
    if (sel.labels && sel.labels[0]) sel.labels[0].addEventListener("click", (e) => { e.preventDefault(); btn.focus(); });

    const list = document.createElement("ul");
    list.className = "kit-list down";
    list.id = id;
    list.setAttribute("role", "listbox");
    list.tabIndex = -1;
    if (label) list.setAttribute("aria-label", label);
    wrap.appendChild(list);
    const hl = document.createElement("li");
    hl.className = "kit-hl";
    hl.setAttribute("aria-hidden", "true");

    let opts = [], active = -1, isOpen = false;
    const val = btn.querySelector(".kit-val");

    function build() {
      list.innerHTML = "";
      list.appendChild(hl);
      opts = [...sel.options].map((o, i) => {
        const li = document.createElement("li");
        li.className = "kit-opt";
        li.id = `${id}-${i}`;
        li.setAttribute("role", "option");
        li.style.setProperty("--i", i);
        li.innerHTML = `<span>${esc(o.textContent)}</span>${ICONS.check}`;
        if (o.disabled) li.setAttribute("aria-disabled", "true");
        list.appendChild(li);
        return li;
      });
      sync(false);
    }
    function sync(animate) {
      const i = sel.selectedIndex;
      opts.forEach((li, k) => li.setAttribute("aria-selected", String(k === i)));
      const text = i >= 0 ? sel.options[i].textContent : "";
      if (val.textContent !== text) {
        val.textContent = text;
        if (animate) { val.classList.remove("kit-flip"); void val.offsetWidth; val.classList.add("kit-flip"); }
      }
    }
    function moveHl(i) {
      const li = opts[i];
      if (!li) { hl.style.opacity = "0"; return; }
      const first = hl.style.opacity !== "1";
      if (first) hl.style.transition = "none";
      hl.style.transform = `translateY(${li.offsetTop}px)`;
      hl.style.height = li.offsetHeight + "px";
      hl.style.opacity = "1";
      if (first) { void hl.offsetWidth; hl.style.transition = ""; }
    }
    function setActive(i, scroll) {
      if (i < 0 || i >= opts.length) return;
      active = i;
      list.setAttribute("aria-activedescendant", opts[i].id);
      moveHl(i);
      if (scroll) opts[i].scrollIntoView({ block: "nearest" });
    }
    function open() {
      if (isOpen) return;
      closeAll(wrap);
      isOpen = true;
      const r = btn.getBoundingClientRect();
      const below = innerHeight - r.bottom, above = r.top;
      const up = below < 260 && above > below;
      list.classList.toggle("up", up);
      list.classList.toggle("down", !up);
      list.classList.add("open");
      btn.setAttribute("aria-expanded", "true");
      hl.style.opacity = "0";
      requestAnimationFrame(() => { setActive(Math.max(0, sel.selectedIndex), true); list.focus({ preventScroll: true }); });
    }
    function close(focusBtn) {
      if (!isOpen) return;
      isOpen = false;
      list.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
      if (focusBtn) btn.focus({ preventScroll: true });
    }
    function choose(i) {
      if (i < 0 || opts[i].getAttribute("aria-disabled") === "true") return;
      const changed = sel.selectedIndex !== i;
      sel.selectedIndex = i;
      sync(changed);
      if (changed) { sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); }
      setTimeout(() => close(true), 140);
    }
    wrap._kitClose = () => close(false);

    btn.addEventListener("click", () => (isOpen ? close(true) : open()));
    btn.addEventListener("keydown", (e) => {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); open(); }
    });
    list.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive(Math.min(opts.length - 1, active + 1), true); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive(Math.max(0, active - 1), true); }
      else if (e.key === "Home") { e.preventDefault(); setActive(0, true); }
      else if (e.key === "End") { e.preventDefault(); setActive(opts.length - 1, true); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(active); }
      else if (e.key === "Escape") { e.preventDefault(); close(true); }
      else if (e.key === "Tab") close(false);
      else if (e.key.length === 1) {
        const k = opts.findIndex((li) => li.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase()));
        if (k >= 0) setActive(k, true);
      }
    });
    list.addEventListener("pointermove", (e) => { const li = e.target.closest(".kit-opt"); if (li) { const i = opts.indexOf(li); if (i !== active) setActive(i, false); } });
    list.addEventListener("click", (e) => { const li = e.target.closest(".kit-opt"); if (li) choose(opts.indexOf(li)); });
    sel.addEventListener("change", () => sync(true));
    new MutationObserver(build).observe(sel, { childList: true, subtree: true, characterData: true });
    build();
    sel.kitRefresh = () => sync(true);
  }
  function closeAll(except) { document.querySelectorAll(".kit-select").forEach((w) => w !== except && w._kitClose && w._kitClose()); }
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".kit-select")) closeAll(); });
  addEventListener("resize", () => closeAll());

  // ===================== Диалог =====================
  function dialog({ title = "", text = "", detail = "", ok = "OK", cancel = null, danger = false, icon } = {}) {
    return new Promise((resolve) => {
      const prev = document.activeElement;
      const m = document.createElement("div");
      m.className = "kit-modal";
      const tid = "kit-t" + ++uid, did = "kit-d" + uid;
      const ic = ICONS[icon || (danger ? "trash" : cancel ? "info" : "ok")] || "";
      m.innerHTML = `<div class="kit-backdrop"></div>
        <div class="kit-dialog${danger ? " danger" : ""}" role="${cancel ? "alertdialog" : "dialog"}" aria-modal="true" aria-labelledby="${tid}" aria-describedby="${did}">
          <div class="kit-icon">${ic}</div>
          <h2 id="${tid}">${esc(title)}</h2>
          <p id="${did}">${esc(text)}</p>
          ${detail ? `<div class="kit-detail">${detail}</div>` : ""}
          <div class="kit-actions${cancel ? " two" : ""}">
            ${cancel ? `<button type="button" class="kit-btn ghost" data-v="0">${esc(cancel)}</button>` : ""}
            <button type="button" class="kit-btn primary" data-v="1">${esc(ok)}</button>
          </div>
        </div>`;
      document.body.appendChild(m);
      const root = document.documentElement, overflow = root.style.overflow;
      root.style.overflow = "hidden";
      const btns = [...m.querySelectorAll(".kit-btn")];
      requestAnimationFrame(() => requestAnimationFrame(() => m.classList.add("open")));
      setTimeout(() => (btns.find((b) => b.dataset.v === "0") || btns[0]).focus({ preventScroll: true }), 30);
      let done = false;
      const finish = (v) => {
        if (done) return; done = true;
        m.classList.add("closing");
        m.classList.remove("open");
        document.removeEventListener("keydown", onKey, true);
        setTimeout(() => { m.remove(); root.style.overflow = overflow; if (prev && prev.focus) prev.focus({ preventScroll: true }); }, 280);
        resolve(v);
      };
      const onKey = (e) => {
        if (e.key === "Escape") { e.preventDefault(); finish(false); }
        if (e.key === "Tab") {
          const i = btns.indexOf(document.activeElement);
          e.preventDefault();
          btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
        }
      };
      document.addEventListener("keydown", onKey, true);
      m.querySelector(".kit-backdrop").addEventListener("click", () => finish(false));
      btns.forEach((b) => b.addEventListener("click", () => finish(b.dataset.v === "1")));
    });
  }

  // ===================== Уведомление =====================
  let toasts;
  function toast(text, { icon = "ok", ms = 2600 } = {}) {
    if (!toasts) { toasts = document.createElement("div"); toasts.className = "kit-toasts"; toasts.setAttribute("role", "status"); toasts.setAttribute("aria-live", "polite"); document.body.appendChild(toasts); }
    const t = document.createElement("div");
    t.className = "kit-toast";
    t.innerHTML = `${ICONS[icon] || ""}<span>${esc(text)}</span>`;
    toasts.appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 260); }, ms);
  }

  // ===================== Появление при прокрутке =====================
  function splitWords(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((p) => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            const w = document.createElement("span"); w.className = "kit-w";
            const s = document.createElement("span"); s.textContent = p; s.style.setProperty("--i", i++);
            w.appendChild(s); frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR" && !n.hasAttribute("data-no-split")) walk(n);
      });
    };
    if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
    walk(el);
  }
  function reveal(root = document) {
    const items = [];
    root.querySelectorAll("[data-words]").forEach((el) => { if (!el.dataset.kitSplit) { el.dataset.kitSplit = "1"; splitWords(el); } items.push(el); });
    root.querySelectorAll("[data-reveal]").forEach((el) => { el.style.setProperty("--kit-d", (el.dataset.delay || 0) + "ms"); items.push(el); });
    root.querySelectorAll("[data-reveal-group]").forEach((g) => {
      const step = +g.dataset.revealGroup || 80;
      [...g.children].forEach((c, k) => { c.style.setProperty("--kit-d", k * step + "ms"); items.push(c); });
    });
    items.forEach((el) => { if (!el.hasAttribute("data-words")) el.classList.add("kit-rv"); });
    pending.push(...items);
    check();
  }
  // Проверяем, какие блоки уже на экране: при загрузке, прокрутке и изменении размера.
  // Работает и после программной прокрутки (переход по якорю), где наблюдатель браузера иногда опаздывает.
  let pending = [], queued = false;
  function check() {
    queued = false;
    if (!pending.length) return;
    const limit = innerHeight - 24;
    pending = pending.filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < limit && r.bottom > 0) {
        el.classList.add("kit-in");
        // после появления убираем служебные классы: блок уже в обычном виде, а его собственные hover-анимации снова свободны
        if (el.classList.contains("kit-rv")) setTimeout(() => { el.classList.remove("kit-rv"); el.style.removeProperty("--kit-d"); }, (parseFloat(el.style.getPropertyValue("--kit-d")) || 0) + 1000);
        return false;
      }
      return true;
    });
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  addEventListener("load", queue);
  // запасной таймер: если кадры не идут (фоновая вкладка), всё равно догоняем
  setInterval(() => pending.length && check(), 400);

  function init() {
    if (I18N) { applyLang(); langSwitch(); H.classList.remove("i18n-wait"); }
    document.querySelectorAll("select[data-kit]").forEach(enhanceSelect);
    reveal();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  window.kit = {
    select: enhanceSelect,
    confirm: (o) => dialog({ ok: t("Да", "Yes"), cancel: t("Отмена", "Cancel"), ...o }),
    alert: (o) => dialog({ ok: t("Понятно", "OK"), ...o, cancel: null }),
    toast,
    reveal,
    get lang() { return lang; },
    t,
    applyLang,
  };
})();
