// Small, safe Markdown renderer for Trello text. It builds page elements directly
// (never inserts raw HTML), so nothing typed on a Trello card can run code on the site.
(function () {
  "use strict";
  function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
  function safeUrl(u) { u = String(u || "").trim(); return /^(https?:\/\/|mailto:)/i.test(u) ? u : ""; }
  var INLINE = "(`+)([\\s\\S]*?[^`])\\1(?!`)|!\\[([^\\]]*)\\]\\(([^)\\s]+)(?:\\s+\"[^\"]*\")?\\)|\\[([^\\]]+)\\]\\(([^)\\s]+)(?:\\s+\"[^\"]*\")?\\)|\\*\\*([\\s\\S]+?)\\*\\*|__([\\s\\S]+?)__|~~([\\s\\S]+?)~~|\\*([^*\\s](?:[^*]*[^*\\s])?)\\*|(?<![A-Za-z0-9])_([^_\\s](?:[^_]*[^_\\s])?)_(?![A-Za-z0-9])|(https?:\\/\\/[^\\s<>]+[^\\s<>.,;:!?'\")\\]])";

  function link(parent, url, label) {
    var a = el("a"); var u = safeUrl(url);
    if (u) { a.href = u; a.target = "_blank"; a.rel = "noopener"; }
    if (typeof label === "string") a.textContent = label; else inline(label.text, a);
    parent.appendChild(a);
  }
  function wrap(parent, tag, text) { var n = el(tag); inline(text, n); parent.appendChild(n); }

  function inline(text, parent) {
    var re = new RegExp(INLINE, "g"), last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[2] != null) parent.appendChild(el("code", "", m[2].trim()));
      else if (m[4] != null) {
        var src = safeUrl(m[4]);
        if (src) { var img = el("img"); img.src = src; img.alt = m[3]; img.loading = "lazy"; parent.appendChild(img); }
        else parent.appendChild(document.createTextNode(m[3]));
      }
      else if (m[6] != null) link(parent, m[6], { text: m[5] });
      else if (m[7] != null || m[8] != null) wrap(parent, "strong", m[7] != null ? m[7] : m[8]);
      else if (m[9] != null) wrap(parent, "del", m[9]);
      else if (m[10] != null || m[11] != null) wrap(parent, "em", m[10] != null ? m[10] : m[11]);
      else if (m[12]) link(parent, m[12], m[12]);
      last = re.lastIndex;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }
  function lines(parent, arr) { arr.forEach(function (ln, i) { if (i) parent.appendChild(el("br")); inline(ln.trim(), parent); }); }

  var LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/, HR = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/, H = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
      FENCE = /^\s*(```|~~~)/, QUOTE = /^\s{0,3}>\s?/, SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  function isBlock(l) { return H.test(l) || FENCE.test(l) || QUOTE.test(l) || HR.test(l) || LIST.test(l); }
  function cells(l) { return l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) { return c.trim(); }); }

  function buildList(items, parent) {
    var stack = [];
    items.forEach(function (it) {
      while (stack.length && it.indent < stack[stack.length - 1].indent) stack.pop();
      var top = stack[stack.length - 1];
      if (!top || it.indent > top.indent) {
        var list = el(it.ordered ? "ol" : "ul");
        if (top) { var host = top.list.lastChild || top.list.appendChild(el("li")); host.appendChild(list); } else parent.appendChild(list);
        top = { indent: it.indent, list: list }; stack.push(top);
      }
      var li = el("li"); lines(li, it.lines); top.list.appendChild(li);
    });
  }

  function blocks(src, parent) {
    var i = 0, m;
    while (i < src.length) {
      var l = src[i];
      if (!l.trim()) { i++; continue; }
      if (FENCE.test(l)) {
        var buf = []; i++;
        while (i < src.length && !FENCE.test(src[i])) buf.push(src[i++]);
        i++;
        var pre = el("pre"); pre.appendChild(el("code", "", buf.join("\n"))); parent.appendChild(pre); continue;
      }
      if ((m = H.exec(l))) { var h = el("h" + Math.min(6, m[1].length + 3)); inline(m[2], h); parent.appendChild(h); i++; continue; }
      if (HR.test(l)) { parent.appendChild(el("hr")); i++; continue; }
      if (QUOTE.test(l)) {
        var q = [];
        while (i < src.length && QUOTE.test(src[i])) q.push(src[i++].replace(QUOTE, ""));
        var bq = el("blockquote"); blocks(q, bq); parent.appendChild(bq); continue;
      }
      if (l.indexOf("|") !== -1 && i + 1 < src.length && SEP.test(src[i + 1]) && src[i + 1].indexOf("-") !== -1) {
        var head = cells(l), rows = []; i += 2;
        while (i < src.length && src[i].trim() && src[i].indexOf("|") !== -1) rows.push(cells(src[i++]));
        var tw = el("div", "table-wrap"), t = el("table"), thead = el("thead"), hr = el("tr"), tb = el("tbody");
        head.forEach(function (c) { var th = el("th"); inline(c, th); hr.appendChild(th); });
        thead.appendChild(hr); t.appendChild(thead);
        rows.forEach(function (r) { var tr = el("tr"); r.forEach(function (c) { var td = el("td"); inline(c, td); tr.appendChild(td); }); tb.appendChild(tr); });
        t.appendChild(tb); tw.appendChild(t); parent.appendChild(tw); continue;
      }
      if (LIST.test(l)) {
        var items = [];
        while (i < src.length) {
          var ln = src[i].replace(/\t/g, "    "), lm = LIST.exec(ln);
          if (lm) { items.push({ indent: lm[1].length, ordered: /\d/.test(lm[2]), lines: [lm[3]] }); i++; }
          else if (!ln.trim() && i + 1 < src.length && LIST.test(src[i + 1])) i++;
          else if (ln.trim() && /^\s{2,}/.test(ln) && !isBlock(ln)) { items[items.length - 1].lines.push(ln); i++; }
          else break;
        }
        buildList(items, parent); continue;
      }
      var para = [];
      while (i < src.length && src[i].trim() && (!para.length || !isBlock(src[i]))) para.push(src[i++]);
      var p = el("p"); lines(p, para); parent.appendChild(p);
    }
  }

  window.TrelloMD = {
    safeUrl: safeUrl,
    render: function (text, parent) { blocks(String(text || "").replace(/\r\n?/g, "\n").split("\n"), parent); }
  };
})();
