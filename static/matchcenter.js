document.addEventListener("DOMContentLoaded", function () {
  var activeCompId = null;
  var activeView = "fixtures";

  var host = document.createElement("section");
  host.id = "wq-mc-wrap";
  host.style.display = "none";
  var anchor = document.querySelector(".wq-footer");
  if (anchor && anchor.parentNode) {
    anchor.parentNode.insertBefore(host, anchor);
  } else {
    document.body.appendChild(host);
  }

  function tok() {
    return (typeof authToken !== "undefined" && authToken) || localStorage.getItem("wq_token") || "";
  }

  async function renderCenter() {
    var qs = activeCompId ? "?competition_id=" + encodeURIComponent(activeCompId) : "";
    var res = await fetch("/api/public/matchcenter" + qs);
    if (!res.ok) return;
    var data = await res.json();
    activeCompId = data.active.id;
    host.replaceChildren();

    var tabs = document.createElement("div");
    tabs.className = "wq-mc-tabs";
    data.competitions.forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "wq-mc-tab" + (c.id === activeCompId ? " active" : "");
      b.textContent = c.name;
      b.onclick = function () { activeCompId = c.id; renderCenter(); };
      tabs.appendChild(b);
    });
    host.appendChild(tabs);

    var sub = document.createElement("div");
    sub.className = "wq-mc-subbar";
    [["tables", "Tables"], ["fixtures", "Fixtures"]].forEach(function (pair) {
      var sb = document.createElement("button");
      sb.type = "button";
      sb.className = "wq-mc-subbtn" + (activeView === pair[0] ? " active" : "");
      sb.textContent = pair[1];
      sb.onclick = function () { activeView = pair[0]; renderCenter(); };
      sub.appendChild(sb);
    });
    host.appendChild(sub);

    if (activeView === "fixtures") {
      if (!data.matches.length) {
        var empty = document.createElement("div");
        empty.className = "wq-mc-match";
        empty.textContent = "No fixtures scheduled yet for " + data.active.name + ".";
        host.appendChild(empty);
        return;
      }
      var lastDate = "";
      data.matches.forEach(function (m) {
        if (m.match_date !== lastDate) {
          lastDate = m.match_date;
          var dh = document.createElement("div");
          dh.className = "wq-mc-date";
          dh.textContent = m.match_date;
          host.appendChild(dh);
        }
        var card = document.createElement("div");
        card.className = "wq-mc-match";

        var meta = document.createElement("div");
        meta.className = "wq-mc-meta";
        var leftMeta = document.createElement("span");
        leftMeta.textContent = data.active.name + (data.active.format === "group" ? " • " + m.group_name : "") + "  " + m.kickoff_time;
        var rightMeta = document.createElement("span");
        rightMeta.textContent = m.status;
        meta.appendChild(leftMeta);
        meta.appendChild(rightMeta);
        card.appendChild(meta);

        var row = document.createElement("div");
        row.className = "wq-mc-row";
        var hn = document.createElement("div");
        hn.className = "wq-mc-home";
        hn.textContent = m.home.name;
        var hl = document.createElement("img");
        hl.className = "wq-mc-crest";
        hl.src = m.home.logo;
        var sc = document.createElement("div");
        var isPlayed = m.home_score !== null && m.away_score !== null;
        sc.className = "wq-mc-score" + (m.status === "LIVE" ? " live" : "");
        sc.textContent = isPlayed ? (m.home_score + "  -  " + m.away_score) : m.kickoff_time;
        var al = document.createElement("img");
        al.className = "wq-mc-crest";
        al.src = m.away.logo;
        var an = document.createElement("div");
        an.className = "wq-mc-away";
        an.textContent = m.away.name;
        [hn, hl, sc, al, an].forEach(function (el) { row.appendChild(el); });
        card.appendChild(row);

        if (m.home_scorers.length || m.away_scorers.length) {
          var gr = document.createElement("div");
          gr.className = "wq-mc-goals";
          var hg = document.createElement("div");
          hg.className = "wq-mc-goals-home";
          m.home_scorers.forEach(function (line) {
            var d = document.createElement("div");
            d.textContent = line + " ⚽";
            hg.appendChild(d);
          });
          var ag = document.createElement("div");
          ag.className = "wq-mc-goals-away";
          m.away_scorers.forEach(function (line) {
            var d = document.createElement("div");
            d.textContent = "⚽ " + line;
            ag.appendChild(d);
          });
          gr.appendChild(hg);
          gr.appendChild(ag);
          card.appendChild(gr);
        }
        host.appendChild(card);
      });
    } else {
      var wrap = document.createElement("div");
      wrap.className = "wq-mc-tbl-wrap";
      data.tables.forEach(function (grp) {
        var hdr = document.createElement("div");
        hdr.className = "wq-mc-tbl-hdr";
        ["", grp.name, "P", "W", "D", "L", "F/A", "Pts"].forEach(function (label, idx) {
          var cell = document.createElement("div");
          cell.textContent = label;
          if (idx >= 2) cell.className = "wq-mc-num";
          hdr.appendChild(cell);
        });
        wrap.appendChild(hdr);

        grp.rows.forEach(function (r, idx) {
          var tr = document.createElement("div");
          var cls = "wq-mc-tbl-row";
          if (data.active.format === "group" && idx < 2) cls += " qual-cup";
          if (data.active.format === "league" && idx < 3) cls += " qual-top";
          if (data.active.format === "league" && idx === 3) cls += " qual-sub";
          tr.className = cls;

          var pos = document.createElement("div");
          pos.textContent = String(idx + 1);
          var team = document.createElement("div");
          team.className = "wq-mc-team";
          var img = document.createElement("img");
          img.className = "wq-mc-crest";
          img.style.width = "20px";
          img.style.height = "20px";
          img.src = r.logo;
          var nm = document.createElement("span");
          nm.textContent = r.name;
          team.appendChild(img);
          team.appendChild(nm);

          tr.appendChild(pos);
          tr.appendChild(team);
          [r.p, r.w, r.d, r.l, r.gf + "/" + r.ga, r.pts].forEach(function (val) {
            var c = document.createElement("div");
            c.className = "wq-mc-num";
            c.textContent = String(val);
            tr.appendChild(c);
          });
          wrap.appendChild(tr);
        });
      });
      host.appendChild(wrap);
    }
  }

  document.addEventListener("click", function (e) {
    var liveBtn = e.target.closest("#wq-livescores-btn");
    var stdBtn = e.target.closest(".wq-bnav-btn");
    if (liveBtn) {
      activeView = "fixtures";
      host.style.display = "block";
      renderCenter();
      host.scrollIntoView({ behavior: "smooth" });
    } else if (stdBtn && /standings|tables/i.test(stdBtn.textContent || "")) {
      activeView = "tables";
      host.style.display = "block";
      renderCenter();
      host.scrollIntoView({ behavior: "smooth" });
    }
  });

  var dash = document.getElementById("admin-dashboard");
  if (dash && !document.getElementById("wq-mc-admin")) {
    var box = document.createElement("div");
    box.id = "wq-mc-admin";
    box.className = "card";
    box.style.marginTop = "12px";
    var h = document.createElement("h4");
    h.textContent = "Post Fixture / Finish Match (Auto-Updates Table)";
    box.appendChild(h);
    var compSel = document.createElement("select");
    var grpIn = document.createElement("input"); grpIn.value = "Group A"; grpIn.placeholder = "Group A / Group B (cup only)";
    var dateIn = document.createElement("input"); dateIn.type = "date";
    var timeIn = document.createElement("input"); timeIn.value = "4:00 PM";
    var homeSel = document.createElement("select");
    var awaySel = document.createElement("select");
    var hsIn = document.createElement("input"); hsIn.type = "number"; hsIn.placeholder = "Home score (blank if upcoming)";
    var asIn = document.createElement("input"); asIn.type = "number"; asIn.placeholder = "Away score (blank if upcoming)";
    var hscIn = document.createElement("input"); hscIn.placeholder = "Home scorers e.g. Musa 29', Bello 56'";
    var ascIn = document.createElement("input"); ascIn.placeholder = "Away scorers e.g. Sani 76'";
    var stSel = document.createElement("select");
    ["UPCOMING", "LIVE", "FT"].forEach(function (v) {
      var o = document.createElement("option");
      o.value = v;
      o.textContent = v === "FT" ? "FT (Finished — updates table)" : v;
      stSel.appendChild(o);
    });
    var saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn btn-sm btn-gold";
    saveBtn.textContent = "Save Match";
    var msg = document.createElement("div");
    [compSel, grpIn, dateIn, timeIn, homeSel, awaySel, hsIn, asIn, hscIn, ascIn, stSel, saveBtn, msg].forEach(function (el) {
      el.style.cssText = "display:block;width:100%;margin:5px 0;box-sizing:border-box;";
      box.appendChild(el);
    });
    dash.appendChild(box);

    Promise.all([fetch("/api/public/matchcenter"), fetch("/api/public/clubs")])
      .then(function (rs) { return Promise.all([rs[0].json(), rs[1].json()]); })
      .then(function (both) {
        (both[0].competitions || []).forEach(function (c) {
          var o = document.createElement("option");
          o.value = c.id;
          o.textContent = c.name;
          compSel.appendChild(o);
        });
        (both[1] || []).forEach(function (cl) {
          [homeSel, awaySel].forEach(function (sel) {
            var o = document.createElement("option");
            o.value = cl.id;
            o.textContent = cl.name;
            sel.appendChild(o);
          });
        });
      });

    saveBtn.onclick = async function () {
      var fd = new FormData();
      fd.append("competition_id", compSel.value);
      fd.append("group_name", grpIn.value);
      fd.append("match_date", dateIn.value);
      fd.append("kickoff_time", timeIn.value);
      fd.append("home_club_id", homeSel.value);
      fd.append("away_club_id", awaySel.value);
      fd.append("home_score", hsIn.value);
      fd.append("away_score", asIn.value);
      fd.append("home_scorers", hscIn.value);
      fd.append("away_scorers", ascIn.value);
      fd.append("status", stSel.value);
      var r = await fetch("/api/admin/matchcenter/match", {
        method: "POST",
        headers: tok() ? { "Authorization": "Bearer " + tok() } : {},
        body: fd
      });
      msg.textContent = r.ok ? "Saved! Finished matches (FT) recalculate standings immediately." : "Check login and pick two different clubs.";
      if (r.ok && host.style.display === "block") renderCenter();
    };
  }
});
