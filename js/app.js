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
      { title: "Jim Hacker's Docket", match: "jim hacker" },
      { title: "Sam Sung's Docket", match: "sam sung" }
    ],
    // The Case archive page works the same way. For a "Vol. 2 Case Archive" list, add a line here.
    archives: [
      { title: "Vol. 1 Case Archive", match: "vol. 1 case archive" }
    ],
    snapshotFile: "data/docket.json",                      // saved copy, refreshed by the GitHub Action
    releasesFile: "data/releases.json",
    latestOnHome: 3
  };

  var LIVE_URL = "https://api.trello.com/1/boards/" + CONFIG.boardId +
    "/lists?cards=open&card_fields=id,name,desc,labels,due,shortUrl,closed,badges&fields=name,closed";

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

  // ---------- Cases (used by the Dockets page and the Case archive page) ----------
  var API = "https://api.trello.com/1/cards/";
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function fmtSize(b) { return !b ? "" : b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1048576).toFixed(1) + " MB"; }

  function subBlock(box, label, n) {
    var det = el("details", "sub");
    var sm = el("summary", "", label + (n ? " (" + n + ")" : ""));
    var body = el("div", "sub-body");
    body.appendChild(el("p", "empty", "Loading…"));
    det.appendChild(sm); det.appendChild(body); box.appendChild(det);
    return { sm: sm, body: body };
  }
  function failed(body, what) {
    body.textContent = "";
    body.appendChild(el("p", "empty", what + " could not be loaded from Trello right now. Open the case on Trello to see them."));
  }

  // Comments and files are fetched only when a case is opened, and only if the card has any.
  function loadExtras(card, box) {
    var b = card.badges, nC = b ? b.comments : null, nF = b ? b.attachments : null, any = false;
    if (nC == null || nC > 0) {
      any = true;
      var c = subBlock(box, "Comments", nC);
      getJSON(API + card.id + "/actions?filter=commentCard&limit=1000&memberCreator_fields=fullName,username")
        .then(function (acts) {
          c.body.textContent = "";
          if (!acts.length) { c.body.appendChild(el("p", "empty", "No comments.")); return; }
          c.sm.textContent = "Comments (" + acts.length + ")";
          acts.slice().reverse().forEach(function (a) {
            var w = el("div", "comment"), h = el("div", "comment-head");
            var who = (a.memberCreator && (a.memberCreator.fullName || a.memberCreator.username)) || "Unknown";
            h.appendChild(el("strong", "", who));
            h.appendChild(document.createTextNode(", " + fmtDate(a.date)));
            var t = el("div", "md");
            window.TrelloMD.render((a.data && a.data.text) || "", t);
            w.appendChild(h); w.appendChild(t); c.body.appendChild(w);
          });
        })
        .catch(function () { failed(c.body, "Comments"); });
    }
    if (nF == null || nF > 0) {
      any = true;
      var f = subBlock(box, "Files", nF);
      getJSON(API + card.id + "/attachments?fields=name,url,bytes,date,isUpload")
        .then(function (files) {
          f.body.textContent = "";
          if (!files.length) { f.body.appendChild(el("p", "empty", "No files are attached.")); return; }
          f.sm.textContent = "Files (" + files.length + ")";
          var ul = el("ul", "files");
          files.forEach(function (x) {
            var u = window.TrelloMD.safeUrl(x.url);
            if (!u) return;
            var li = el("li"), a = el("a");
            a.href = u; a.target = "_blank"; a.rel = "noopener";
            a.appendChild(el("span", "name", x.name || u));
            if (x.bytes) a.appendChild(el("span", "size", "(" + fmtSize(x.bytes) + ")"));
            li.appendChild(a); ul.appendChild(li);
          });
          f.body.appendChild(ul);
        })
        .catch(function () { failed(f.body, "Files"); });
    }
    return any;
  }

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
    var bd = card.badges || {};
    if (bd.comments) meta.appendChild(el("span", "", plural(bd.comments, "comment")));
    if (bd.attachments) meta.appendChild(el("span", "", plural(bd.attachments, "file")));
    if (meta.childNodes.length) s.appendChild(meta);
    d.appendChild(s);

    var body = el("div", "detail");
    d.appendChild(body);
    d._hay = norm(card.name + " " + (card.desc || ""));
    var done = false;
    d.addEventListener("toggle", function () {      // build the details only when first opened
      if (!d.open || done) return;
      done = true;
      var desc = el("div", "md");
      if (card.desc) window.TrelloMD.render(card.desc, desc);
      else desc.appendChild(el("p", "", "No details have been published for this case."));
      body.appendChild(desc);
      var extras = el("div", "extras");
      if (loadExtras(card, extras)) body.appendChild(extras);
      var p = el("p");
      var a = el("a", "", "View this case on Trello");
      a.href = card.shortUrl || CONFIG.boardUrl;
      a.rel = "noopener";
      p.appendChild(a);
      body.appendChild(p);
    });
    return d;
  }

  function slug(t) { return norm(t).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }

  // One empty block per entry in the list, so the layout never depends on hand-written HTML.
  function buildShells(o) {
    var grid = document.getElementById(o.grid), jump = document.getElementById(o.jump);
    if (!grid) return false;
    grid.textContent = "";
    if (jump) { jump.textContent = ""; jump.hidden = o.items.length < 3; }
    o.items.forEach(function (cfg, i) {
      cfg.id = o.prefix + "-" + (slug(cfg.title) || "d") + "-" + (i + 1);
      var sec = el("section", "docket");
      sec.id = cfg.id;
      sec.setAttribute("aria-labelledby", cfg.id + "-h");
      var h = el("h2", "", cfg.title || "Docket");
      h.id = cfg.id + "-h";
      cfg.countEl = el("span", "count");
      h.appendChild(cfg.countEl);
      cfg.casesEl = el("div", "cases");
      cfg.casesEl.appendChild(el("p", "empty", "Loading…"));
      sec.appendChild(h); sec.appendChild(cfg.casesEl); grid.appendChild(sec);
      if (jump) { var a = el("a", "", cfg.title || "Docket"); a.href = "#" + cfg.id; jump.appendChild(a); }
    });
    return true;
  }

  function renderDocket(cfg, lists) {
    var mount = cfg.casesEl;
    mount.textContent = "";
    cfg.nodes = [];
    var key = norm(cfg.match);
    var list = key && lists.filter(function (l) { return !l.closed && norm(l.name).indexOf(key) !== -1; })[0];
    if (!list) {
      console.warn("\"" + cfg.title + "\": no open Trello list contains \"" + cfg.match + "\".");
      mount.appendChild(el("p", "empty", "This list was not found on the Trello board."));
      cfg.countEl.textContent = "";
      return;
    }
    var skip = cfg.skip != null ? cfg.skip : CONFIG.skipTopCards;
    var cards = (list.cards || []).filter(function (c) { return !c.closed; }).slice(skip);
    cfg.countEl.textContent = plural(cards.length, "case");
    if (!cards.length) { mount.appendChild(el("p", "empty", "No cases are on this list right now.")); return; }
    cards.forEach(function (c) { var n = renderCase(c); cfg.nodes.push(n); mount.appendChild(n); });
    cfg.noMatch = el("p", "empty", "No cases match your search.");
    cfg.noMatch.hidden = true;
    mount.appendChild(cfg.noMatch);
  }

  function applyFilter(items, q) {
    q = norm(q);
    items.forEach(function (cfg) {
      if (!cfg.nodes || !cfg.nodes.length) return;
      var n = 0;
      cfg.nodes.forEach(function (d) { var hit = !q || d._hay.indexOf(q) !== -1; d.hidden = !hit; if (hit) n++; });
      cfg.countEl.textContent = (q ? n + " of " : "") + plural(cfg.nodes.length, "case");
      if (cfg.noMatch) cfg.noMatch.hidden = !(q && !n);
    });
  }

  function loadBoard(o) {
    var status = document.getElementById(o.status), input = document.getElementById("case-filter");
    if (!buildShells(o)) return;
    if (input) input.addEventListener("input", function () { applyFilter(o.items, input.value); });
    function show(lists, msg, warn) {
      o.items.forEach(function (cfg) { renderDocket(cfg, lists); });
      status.textContent = msg;
      status.className = "status" + (warn ? " warn" : "");
      if (input && input.value) applyFilter(o.items, input.value);
    }
    getJSON(LIVE_URL)
      .then(function (lists) { show(lists, "Live from Trello. Loaded " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) + "."); })
      .catch(function () {
        return getJSON(CONFIG.snapshotFile)
          .then(function (lists) { show(lists, "Trello could not be reached, so this is the last saved copy. Comments and files may not load.", true); });
      })
      .catch(function () {
        status.textContent = "This page could not be loaded. Open the Trello board directly to see current cases.";
        status.className = "status warn";
        o.items.forEach(function (cfg) {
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

  // ---------- Legal sources and Forms (simple lists read from a JSON file) ----------
  function loadResources() {
    var m = document.getElementById("resource-list");
    if (!m) return;
    getJSON(m.dataset.file)
      .then(function (items) {
        m.textContent = "";
        if (!items.length) m.appendChild(el("p", "empty", "Nothing has been added here yet."));
        items.forEach(function (r) {
          var row = el("article", "resource"), txt = el("div", "resource-text");
          txt.appendChild(el("h3", "", r.title));
          if (r.description) txt.appendChild(el("p", "", r.description));
          row.appendChild(txt);
          var u = window.TrelloMD.safeUrl(r.url) || (r.file ? encodeURI(r.file) : "");
          if (u) {
            var a = el("a", "button", r.button || m.dataset.label || "Open");
            a.href = u; a.target = "_blank"; a.rel = "noopener";
            row.appendChild(a);
          }
          m.appendChild(row);
        });
      })
      .catch(function () { m.textContent = ""; m.appendChild(el("p", "empty", "This list could not be loaded.")); });
  }

  if (document.getElementById("docket-grid")) loadBoard({ items: CONFIG.dockets, grid: "docket-grid", jump: "docket-jump", status: "docket-status", prefix: "docket" });
  if (document.getElementById("archive-grid")) loadBoard({ items: CONFIG.archives, grid: "archive-grid", jump: "archive-jump", status: "archive-status", prefix: "archive" });
  loadReleases();
  loadResources();
})();
