(function () {
  "use strict";

  // ---- Settings you may want to change ----
  // HOW TO ADD A DOCKET: copy one { title, match } line inside "dockets" below, put a comma
  // after the line before it, and change the two texts. "title" is the heading on the page.
  // "match" is a piece of the Trello LIST name (any capitals, must be unique to that list).
  // Optional: add  skip: 0  to a line if that list has no formatting cards at the top.
  var CONFIG = {
    boardId: "zn5Kh3Tq",                                   // the code in the Trello board link
    boardUrl: "https://trello.com/b/zn5Kh3Tq/reykjavik-district-court",
    skipTopCards: 2,                                       // the first cards of each list are board formatting, not cases
    dockets: [
      { title: "Alexander Zok's Docket", match: "alexander zok" },
      { title: "Jim Hacker's Docket", match: "jim hacker" }
    ],
    snapshotFile: "data/docket.json",                      // saved copy, refreshed by the GitHub Action
    releasesFile: "data/releases.json",
    latestOnHome: 3
  };

  var LIVE_URL = "https://api.trello.com/1/boards/" + CONFIG.boardId +
    "/lists?cards=open&card_fields=name,desc,labels,due,shortUrl,closed&fields=name,closed";

  function el(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").trim(); }
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }
  function getJSON(url, ms) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, ms || 8000);
    return fetch(url, { signal: ctrl.signal, cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .finally(function () { clearTimeout(timer); });
  }

  // ---------- Dockets ----------
  function renderCase(card) {
    var d = el("details", "case");
    var s = el("summary");
    s.appendChild(el("span", "case-title", card.name));
    var meta = el("div", "meta");
    (card.labels || []).forEach(function (l) {
      var chip = el("span", "chip", l.name || l.color || "Label");
      chip.dataset.color = l.color || "";
      meta.appendChild(chip);
    });
    if (card.due) meta.appendChild(el("span", "", "Date set: " + fmtDate(card.due)));
    if (meta.childNodes.length) s.appendChild(meta);
    d.appendChild(s);

    var body = el("div", "detail");
    body.appendChild(el("p", "desc", card.desc ? card.desc : "No details have been published for this case."));
    var p = el("p");
    var a = el("a", "", "View this case on Trello");
    a.href = card.shortUrl || CONFIG.boardUrl;
    a.rel = "noopener";
    p.appendChild(a);
    body.appendChild(p);
    d.appendChild(body);
    return d;
  }

  function slug(t) { return norm(t).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }

  // Builds one empty block per entry in CONFIG.dockets, so the page layout is
  // the same for 1, 2 or 20 dockets and never depends on hand-written HTML.
  function buildDocketShells() {
    var grid = document.getElementById("docket-grid");
    var jump = document.getElementById("docket-jump");
    if (!grid) return false;
    grid.textContent = "";
    if (jump) { jump.textContent = ""; jump.hidden = CONFIG.dockets.length < 3; }
    CONFIG.dockets.forEach(function (cfg, i) {
      cfg.id = "docket-" + (slug(cfg.title) || "d") + "-" + (i + 1);
      var sec = el("section", "docket");
      sec.id = cfg.id;
      sec.setAttribute("aria-labelledby", cfg.id + "-h");
      var h = el("h2", "", cfg.title || "Docket");
      h.id = cfg.id + "-h";
      cfg.countEl = el("span", "count");
      h.appendChild(cfg.countEl);
      cfg.casesEl = el("div", "cases");
      cfg.casesEl.appendChild(el("p", "empty", "Loading…"));
      sec.appendChild(h);
      sec.appendChild(cfg.casesEl);
      grid.appendChild(sec);
      if (jump) {
        var a = el("a", "", cfg.title || "Docket");
        a.href = "#" + cfg.id;
        jump.appendChild(a);
      }
    });
    return true;
  }

  function renderDocket(cfg, lists) {
    var mount = cfg.casesEl;
    mount.textContent = "";
    var key = norm(cfg.match);
    var list = key && lists.filter(function (l) { return !l.closed && norm(l.name).indexOf(key) !== -1; })[0];
    if (!list) {
      console.warn("Docket \"" + cfg.title + "\": no open Trello list contains \"" + cfg.match + "\".");
      mount.appendChild(el("p", "empty", "This docket was not found on the Trello board."));
      cfg.countEl.textContent = "";
      return;
    }
    var skip = cfg.skip != null ? cfg.skip : CONFIG.skipTopCards;
    var cards = (list.cards || []).filter(function (c) { return !c.closed; }).slice(skip);
    cfg.countEl.textContent = cards.length + (cards.length === 1 ? " case" : " cases");
    if (!cards.length) mount.appendChild(el("p", "empty", "No cases are on this docket right now."));
    cards.forEach(function (c) { mount.appendChild(renderCase(c)); });
  }

  function loadDockets() {
    var status = document.getElementById("docket-status");
    if (!buildDocketShells()) return;
    function show(lists, msg, warn) {
      CONFIG.dockets.forEach(function (cfg) { renderDocket(cfg, lists); });
      status.textContent = msg;
      status.className = "status" + (warn ? " warn" : "");
    }
    getJSON(LIVE_URL)
      .then(function (lists) { show(lists, "Live from Trello. Loaded " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) + "."); })
      .catch(function () {
        return getJSON(CONFIG.snapshotFile)
          .then(function (lists) { show(lists, "Trello could not be reached, so this is the last saved copy of the dockets.", true); });
      })
      .catch(function () {
        status.textContent = "The dockets could not be loaded. Open the Trello board directly to see current cases.";
        status.className = "status warn";
        CONFIG.dockets.forEach(function (cfg) {
          cfg.casesEl.textContent = "";
          cfg.casesEl.appendChild(el("p", "empty", "Unavailable right now."));
        });
      });
  }

  // ---------- Releases ----------
  function isPdf(path) { return /\.pdf(\?.*)?$/i.test(String(path || "")); }

  function releaseNode(r, compact) {
    var art = el("article", "release");
    if (r.id) art.id = r.id;
    art.appendChild(el("div", "release-date", fmtDate(r.date)));

    var main = el("div", "release-main");
    var h = el("h3");
    if (compact) {
      var link = el("a", "", r.title);
      link.href = "releases.html" + (r.id ? "#" + r.id : "");
      h.appendChild(link);
    } else {
      h.textContent = r.title;
    }
    main.appendChild(h);

    var meta = el("div", "meta");
    if (r.type) meta.appendChild(el("span", "tag", r.type));
    if (r.case) meta.appendChild(el("span", "", "Case " + r.case));
    if (meta.childNodes.length) main.appendChild(meta);

    if (r.summary) main.appendChild(el("p", "", r.summary));

    if (!compact) {
      if (r.body && r.body.length) {
        var det = el("details");
        det.appendChild(el("summary", "", "Read the full text"));
        var full = el("div", "fulltext");
        r.body.forEach(function (para) { full.appendChild(el("p", "", para)); });
        det.appendChild(full);
        main.appendChild(det);
      }
      var pdfs = (r.pdfs || []).filter(function (f) { return f && isPdf(f.file); });
      if (pdfs.length) {
        var ul = el("ul", "files");
        pdfs.forEach(function (f) {
          var li = el("li");
          var a = el("a");
          a.href = f.file;
          a.target = "_blank";
          a.rel = "noopener";
          a.appendChild(el("span", "pdf-badge", "PDF"));
          a.appendChild(el("span", "name", f.title || f.file.split("/").pop()));
          if (f.size) a.appendChild(el("span", "size", "(" + f.size + ")"));
          li.appendChild(a);
          ul.appendChild(li);
        });
        main.appendChild(ul);
      }
    }
    art.appendChild(main);
    return art;
  }

  function loadReleases() {
    var full = document.getElementById("releases-list");
    var latest = document.getElementById("latest-releases");
    if (!full && !latest) return;
    getJSON(CONFIG.releasesFile)
      .then(function (items) {
        items.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
        if (full) {
          full.textContent = "";
          if (!items.length) full.appendChild(el("p", "empty", "No releases have been published yet."));
          items.forEach(function (r) { full.appendChild(releaseNode(r, false)); });
          if (location.hash) {
            var t = document.getElementById(location.hash.slice(1));
            if (t) t.scrollIntoView();
          }
        }
        if (latest) {
          latest.textContent = "";
          if (!items.length) latest.appendChild(el("p", "empty", "No releases have been published yet."));
          items.slice(0, CONFIG.latestOnHome).forEach(function (r) { latest.appendChild(releaseNode(r, true)); });
        }
      })
      .catch(function () {
        [full, latest].forEach(function (m) {
          if (!m) return;
          m.textContent = "";
          m.appendChild(el("p", "empty", "Releases could not be loaded."));
        });
      });
  }

  if (document.getElementById("docket-grid")) loadDockets();
  loadReleases();
})();
