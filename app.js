// Papers viewer for Shaista's Kitchen, opened from the Telegram bot. v2 CANDIDATE, 2026-12-26.
// All text is put on the page as plain text; nothing from the server is treated as HTML.
(function () {
  "use strict";
  var tg = window.Telegram && window.Telegram.WebApp;
  var API = window.SK_PAPERS_API;
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var data = null, loadedAt = 0, shop = 0, ownShop = 0, view = "papers", zoom = 1, busy = null, listTop = 0;

  function nice(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return m ? m[3] + "-" + MON[+m[2] - 1] + "-" + m[1] : ""; }
  function daysLeft(iso) { return Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(data.today + "T00:00:00Z")) / 86400000); }
  function say(text) { $("msg").textContent = text || ""; $("msg").hidden = !text; }

  var WHY = {
    not_telegram: "Please open this from the Shaista's Kitchen bot in Telegram: send /docs and tap the button.",
    not_registered: "Your phone is not registered. Please tell Waqar.",
    no_branch: "Your phone is not linked to a branch yet. Please tell Waqar."
  };

  function load() {
    if (busy) return busy;
    if (!tg || !tg.initData) { say(WHY.not_telegram); return Promise.resolve(false); }
    busy = fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ initData: tg.initData }), cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (j) {
        if (!j || !j.ok || !Array.isArray(j.shops) || !j.shops.length) {
          data = null; $("list").textContent = ""; $("shops").hidden = $("views").hidden = true;
          say(WHY[j && j.why] || "The papers did not open. Please close this and try again in a few minutes, or call Waqar.");
          window.scrollTo(0, 0);
          return false;
        }
        data = j; loadedAt = Date.now(); if (shop >= j.shops.length) shop = 0;
        draw(); return true;
      })
      .catch(function () { say("No connection. Please check the internet and try again."); window.scrollTo(0, 0); return false; })
      .then(function (ok) { busy = null; return ok; });
    return busy;
  }
  function stale() { return !data || Date.now() - loadedAt > (data.link_seconds || 900) * 1000 * 0.6; }

  // Tabs only the owner's phone gets, and only when the server sent them.
  function has(v) { return v === "papers" || v === "needed" || (v === "waiting" && Array.isArray(data.waiting)) || (v === "owner" && !!data.owner && Array.isArray(data.owner.shops) && data.owner.shops.length > 0); }
  function current() { return view === "owner" ? data.owner.shops[ownShop] : data.shops[shop]; }

  function draw() {
    if (!has(view)) view = "papers";
    if (view === "owner" && ownShop >= data.owner.shops.length) ownShop = 0;
    var s = current(), list = $("list"), many = 0;
    list.textContent = "";
    Array.prototype.forEach.call($("views").children, function (b) { b.hidden = !has(b.getAttribute("data-view")); if (!b.hidden) many++; });
    $("views").className = "tabs" + (many > 2 ? " many" : "");
    var asOf = view === "owner" ? data.owner.as_of : data.as_of;
    $("sub").textContent = view === "waiting" ? "Papers you sent that are not filed yet" : s.name + (asOf ? " · list checked " + nice(asOf) : "");
    var choice = view === "owner" ? data.owner.shops : data.shops;
    var shops = $("shops"); shops.textContent = ""; shops.hidden = view === "waiting" || choice.length < 2;
    choice.forEach(function (x, i) {
      var b = el("button", i === (view === "owner" ? ownShop : shop) ? "on" : "", x.name); b.type = "button";
      b.addEventListener("click", function () { if (view === "owner") ownShop = i; else shop = i; draw(); }); shops.appendChild(b);
    });
    $("views").hidden = false;
    Array.prototype.forEach.call($("views").children, function (b) { b.className = b.getAttribute("data-view") === view ? "on" : ""; });
    if (view === "waiting") {
      if (!data.waiting.length) { say("Nothing is waiting."); return; }
      say("");
      data.waiting.forEach(function (w) {
        var c = el("div", "card"), t = el("div", "t");
        t.appendChild(el("b", "", w.what + (w.shop ? ", " + w.shop : "")));
        t.appendChild(el("span", "", w.status + (w.sent ? " · sent " + nice(w.sent) : "")));
        c.appendChild(t); list.appendChild(c);
      });
      return;
    }
    if (view === "needed") {
      if (!s.needed.length) { say("Nothing is missing."); return; }
      say("");
      list.appendChild(el("p", "muted", "For our team only. If you have one of these, send a clear photo in the branch WhatsApp group."));
      s.needed.forEach(function (g) {
        var c = el("div", "card need" + (g.urgent ? " urgent" : "")), t = el("div", "t");
        t.appendChild(el("b", "", g.label));
        var m = /^expired (\d{4}-\d\d-\d\d)$/.exec(g.why);
        t.appendChild(el("span", "", m ? "Expired " + nice(m[1]) : g.why.charAt(0).toUpperCase() + g.why.slice(1)));
        c.appendChild(t); list.appendChild(c);
      });
      return;
    }
    var own = view === "owner";
    if (!s.papers.length) { say(own ? "No papers on file here yet." : "No papers yet."); return; }
    say("");
    var group = null;
    s.papers.forEach(function (p) {
      if (p.group !== group) { group = p.group; list.appendChild(el("h2", "", group)); }
      var shut = own && p.state !== "ok";
      var c = el(shut ? "div" : "button", "card"); if (!shut) c.type = "button";
      var t = el("div", "t"); t.appendChild(el("b", "", p.label));
      if (own && (p.detail || p.day)) t.appendChild(el("span", "", [p.detail, nice(p.day)].filter(Boolean).join(", ")));
      if (shut) t.appendChild(el("span", "", closedText(p)));
      if (p.valid_to) { var d = daysLeft(p.valid_to); t.appendChild(el("span", "pill" + (d < 0 ? " over" : d <= 30 ? " soon" : ""), (d < 0 ? "Expired " : "Valid to ") + nice(p.valid_to))); }
      c.appendChild(t);
      if (!shut) { c.appendChild(el("span", "go", "›")); c.addEventListener("click", function () { open(p.id); }); }
      list.appendChild(c);
    });
  }

  function closedText(p) {
    if (p.state === "long") return "Too long to show here" + (data.owner.max_pages ? " (more than " + data.owner.max_pages + " pages)" : "") + ". It is on file.";
    if (p.state === "kept") return "Kept in: " + (p.note || "another system");
    if (p.state === "missing") return "Marked as held, but the file was not found.";
    return "This paper cannot be shown here. It is on file.";
  }

  function open(id) {
    var own = view === "owner";
    var go = function () {
      var place = data && current();
      var p = place && place.papers.filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      zoom = 1;
      $("vtitle").textContent = p.label;
      $("vsub").textContent = place.name + (own && p.detail ? " · " + p.detail : "") + (p.valid_to ? (daysLeft(p.valid_to) < 0 ? " · expired " : " · valid to ") + nice(p.valid_to) : "");
      var box = $("pages"); box.textContent = ""; box.scrollTop = 0;
      if (p.pages.length && p.page_count > p.pages.length) box.appendChild(el("p", "", own ? "A page is missing here. Go back and open it again." : "A page is missing here. Send /docs in the chat and tap the blue code to get the full paper."));
      if (!p.pages.length) box.appendChild(el("p", "", own ? "This paper cannot be shown right now. Please try again in a few minutes." : "This paper cannot be shown here yet. Send /docs in the chat and tap its blue code instead."));
      p.pages.forEach(function (u, i) {
        var im = el("img"); im.alt = p.label + ", page " + (i + 1); im.decoding = "async"; im.referrerPolicy = "no-referrer";
        im.addEventListener("error", function () { var n = el("p", "", "Page " + (i + 1) + " did not load. Go back and open it again."); box.replaceChild(n, im); });
        im.src = u; box.appendChild(im);
      });
      listTop = window.scrollY || 0;
      $("viewer").hidden = false; $("home").hidden = true;
      if (tg && tg.BackButton) tg.BackButton.show();
    };
    if (stale()) { say("Opening…"); window.scrollTo(0, 0); load().then(function (ok) { if (ok) go(); }); } else go();
  }
  function close() {
    $("viewer").hidden = true; $("home").hidden = false; $("pages").textContent = "";
    window.scrollTo(0, listTop);
    if (tg && tg.BackButton) tg.BackButton.hide();
  }
  function setZoom(z) {
    zoom = Math.max(1, Math.min(4, z));
    Array.prototype.forEach.call($("pages").querySelectorAll("img"), function (im) { im.style.width = zoom * 100 + "%"; });
  }

  $("back").addEventListener("click", close);
  $("zin").addEventListener("click", function () { setZoom(zoom + 0.5); });
  $("zout").addEventListener("click", function () { setZoom(zoom - 0.5); });
  Array.prototype.forEach.call($("views").children, function (b) {
    b.addEventListener("click", function () { view = b.getAttribute("data-view"); if (data) draw(); });
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && $("viewer").hidden && stale()) load(); });
  if (tg) { try { tg.ready(); tg.expand(); if (tg.disableVerticalSwipes) tg.disableVerticalSwipes(); if (tg.BackButton) tg.BackButton.onClick(close); } catch (e) { /* older Telegram */ } }
  load();
})();
