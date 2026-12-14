(function () {
  "use strict";

  // ---- Settings you may want to change ----
  var CONFIG = {
    boardId: "zn5Kh3Tq",                                   // the code in the Trello board link
    boardUrl: "https://trello.com/b/zn5Kh3Tq/reykjavik-district-court",
    // "match" is part of the Trello list name (case-insensitive).
    dockets: [
      { match: "alexander zok", mount: "docket-zok" },
      { match: "jim hacker", mount: "docket-hacker" }
    ],
    snapshotFile: "data/docket.json",                      // saved copy, refreshed by the GitHub Action
    releasesFile: "data/releases.json"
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

  function renderDocket(cfg, lists) {
    var mount = document.getElementById(cfg.mount);
    var count = document.getElementById(cfg.mount + "-count");
    mount.textContent = "";
    var list = lists.filter(function (l) { return !l.closed && norm(l.name).indexOf(cfg.match) !== -1; })[0];
    if (!list) {
      mount.appendChild(el("p", "empty", "This docket was not found on the Trello board."));
      if (count) count.textContent = "";
      return;
    }
    var cards = (list.cards || []).filter(function (c) { return !c.closed; });
    if (count) count.textContent = cards.length + (cards.length === 1 ? " case" : " cases");
    if (!cards.length) mount.appendChild(el("p", "empty", "No cases are on this docket right now."));
    cards.forEach(function (c) { mount.appendChild(renderCase(c)); });
  }

  function loadDockets() {
    var status = document.getElementById("docket-status");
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
          var m = document.getElementById(cfg.mount);
          m.textContent = "";
          m.appendChild(el("p", "empty", "Unavailable right now."));
        });
      });
  }

  // ---------- Releases ----------
  function loadReleases() {
    var mount = document.getElementById("releases-list");
    getJSON(CONFIG.releasesFile)
      .then(function (items) {
        mount.textContent = "";
        items.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
        if (!items.length) { mount.appendChild(el("p", "empty", "No releases have been published yet.")); return; }
        items.forEach(function (r) {
          var d = el("details", "release");
          var s = el("summary");
          s.appendChild(el("span", "release-title", r.title));
          var meta = el("div", "meta");
          meta.appendChild(el("span", "", fmtDate(r.date)));
          if (r.type) meta.appendChild(el("span", "", r.type));
          if (r.case) meta.appendChild(el("span", "", "Case: " + r.case));
          s.appendChild(meta);
          d.appendChild(s);
          var body = el("div", "detail");
          if (r.summary) body.appendChild(el("p", "", r.summary));
          (r.body || []).forEach(function (para) { body.appendChild(el("p", "", para)); });
          d.appendChild(body);
          mount.appendChild(d);
        });
      })
      .catch(function () {
        mount.textContent = "";
        mount.appendChild(el("p", "empty", "Releases could not be loaded."));
      });
  }

  loadDockets();
  loadReleases();
})();
