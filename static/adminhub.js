document.addEventListener("DOMContentLoaded", function () {
  var subnav = document.querySelector(".admin-subnav");
  var dash = document.getElementById("admin-dashboard");
  if (!subnav || !dash || document.getElementById("wq-hub-panel")) return;

  function tok() {
    return (typeof authToken !== "undefined" && authToken) || localStorage.getItem("wq_token") || "";
  }
  function hdr() {
    var t = tok();
    return t ? { "Authorization": "Bearer " + t } : {};
  }

  var panel = document.createElement("div");
  panel.id = "wq-hub-panel";
  panel.className = "card admin-panel";
  panel.style.display = "none";
  subnav.insertAdjacentElement("afterend", panel);

  function addField(parent, label, el) {
    var w = document.createElement("div");
    w.style.marginBottom = "8px";
    var l = document.createElement("label");
    l.textContent = label;
    l.style.cssText = "display:block;font-size:12px;font-weight:700;margin-bottom:3px;";
    el.style.cssText = "width:100%;padding:8px;box-sizing:border-box;";
    w.appendChild(l);
    w.appendChild(el);
    parent.appendChild(w);
  }

  function openHub(titleText, loader) {
    document.querySelectorAll(".admin-panel").forEach(function (p) {
      p.style.display = "none";
    });
    panel.style.display = "block";
    panel.replaceChildren();
    var h = document.createElement("h3");
    h.textContent = titleText;
    panel.appendChild(h);
    var status = document.createElement("div");
    panel.appendChild(status);
    var body = document.createElement("div");
    panel.appendChild(body);
    loader(body, status);
  }

  function addBtn(label, gold, fn) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = gold ? "btn btn-sm btn-gold" : "btn btn-sm";
    b.textContent = label;
    b.onclick = fn;
    subnav.appendChild(b);
  }

  addBtn("Edit Clubs", true, function () {
    openHub("Add / Edit Clubs", async function (body, status) {
      var res = await fetch("/api/public/clubs");
      var clubs = res.ok ? await res.json() : [];
      var editor = document.createElement("div");
      body.appendChild(editor);
      clubs.forEach(function (c) {
        var row = document.createElement("div");
        row.className = "match-card";
        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:8px;margin-bottom:6px;";
        var txt = document.createElement("span");
        txt.textContent = c.code + " — " + c.name;
        var eb = document.createElement("button");
        eb.type = "button";
        eb.className = "btn btn-sm btn-gold";
        eb.textContent = "Edit";
        eb.onclick = function () {
          editor.replaceChildren();
          var n = document.createElement("input"); n.value = c.name || "";
          var cd = document.createElement("input"); cd.value = c.code || "";
          var sc = document.createElement("input"); sc.value = c.scope || "Both";
          var yr = document.createElement("input"); yr.value = c.founded_year || "Unverified";
          var hi = document.createElement("textarea"); hi.rows = 2; hi.value = c.history || "";
          var ac = document.createElement("textarea"); ac.rows = 2; ac.value = c.achievements || "";
          var lg = document.createElement("input"); lg.type = "file"; lg.accept = "image/png,image/*";
          addField(editor, "Club Name", n);
          addField(editor, "Club Code", cd);
          addField(editor, "Scope (Senior / U17 / Both)", sc);
          addField(editor, "Founded Year", yr);
          addField(editor, "History", hi);
          addField(editor, "Achievements", ac);
          addField(editor, "Replace Logo", lg);
          var sv = document.createElement("button");
          sv.type = "button";
          sv.className = "btn btn-sm btn-gold";
          sv.textContent = "Save Club";
          sv.onclick = async function () {
            var fd = new FormData();
            fd.append("name", n.value);
            fd.append("code", cd.value);
            fd.append("category_scope", sc.value);
            fd.append("founded_year", yr.value);
            fd.append("history", hi.value);
            fd.append("achievements", ac.value);
            if (lg.files && lg.files[0]) fd.append("logo", lg.files[0]);
            var r = await fetch("/api/admin/clubs/" + c.id, { method: "PUT", headers: hdr(), body: fd });
            var d = await r.json().catch(function () { return {}; });
            status.className = r.ok ? "alert alert-ok" : "alert alert-err";
            status.textContent = r.ok ? "Club saved!" : (d.detail || "Could not save club.");
          };
          editor.appendChild(sv);
        };
        row.appendChild(txt);
        row.appendChild(eb);
        body.appendChild(row);
      });
    });
  });

  addBtn("Edit Players", false, function () {
    openHub("Edit Players & Passports", async function (body, status) {
      var [cRes, pRes] = await Promise.all([
        fetch("/api/public/clubs"),
        fetch("/api/admin/players", { headers: hdr() })
      ]);
      var clubs = cRes.ok ? await cRes.json() : [];
      var players = pRes.ok ? await pRes.json() : [];
      var editor = document.createElement("div");
      body.appendChild(editor);
      players.forEach(function (p) {
        var row = document.createElement("div");
        row.className = "match-card";
        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:8px;margin-bottom:6px;";
        var txt = document.createElement("span");
        txt.textContent = p.reg_number + " — " + p.full_name;
        var eb = document.createElement("button");
        eb.type = "button";
        eb.className = "btn btn-sm btn-gold";
        eb.textContent = "Edit";
        eb.onclick = function () {
          editor.replaceChildren();
          var fn = document.createElement("input"); fn.value = p.full_name || "";
          var cl = document.createElement("select");
          clubs.forEach(function (item) {
            var opt = document.createElement("option");
            opt.value = item.id;
            opt.textContent = item.name;
            if (item.id === p.club_id) opt.selected = true;
            cl.appendChild(opt);
          });
          var po = document.createElement("input"); po.value = p.position || "Midfielder";
          var ca = document.createElement("input"); ca.value = p.category || "Senior";
          var lg = document.createElement("input"); lg.value = p.indigene_lga || "Aliero";
          var st = document.createElement("input"); st.value = p.status || "ACTIVE";
          var ph = document.createElement("input"); ph.type = "file"; ph.accept = "image/*";
          addField(editor, "Full Name", fn);
          addField(editor, "Club", cl);
          addField(editor, "Position", po);
          addField(editor, "Category", ca);
          addField(editor, "Indigene LGA", lg);
          addField(editor, "Status", st);
          addField(editor, "Replace Passport", ph);
          var sv = document.createElement("button");
          sv.type = "button";
          sv.className = "btn btn-sm btn-gold";
          sv.textContent = "Save Player";
          sv.onclick = async function () {
            var fd = new FormData();
            fd.append("full_name", fn.value);
            fd.append("club_id", cl.value);
            fd.append("position", po.value);
            fd.append("category", ca.value);
            fd.append("indigene_lga", lg.value);
            fd.append("status", st.value);
            if (ph.files && ph.files[0]) fd.append("photo", ph.files[0]);
            var r = await fetch("/api/admin/players/" + p.id, { method: "PUT", headers: hdr(), body: fd });
            var d = await r.json().catch(function () { return {}; });
            status.className = r.ok ? "alert alert-ok" : "alert alert-err";
            status.textContent = r.ok ? "Player saved!" : (d.detail || "Could not save player.");
          };
          editor.appendChild(sv);
        };
        row.appendChild(txt);
        row.appendChild(eb);
        body.appendChild(row);
      });
    });
  });

  addBtn("Competitions", false, function () {
    openHub("Add / Edit Competitions (Aliero, Jega, Kebbi)", async function (body, status) {
      var res = await fetch("/api/public/matchcenter");
      var data = res.ok ? await res.json() : { competitions: [] };
      var editId = "";
      var nm = document.createElement("input"); nm.placeholder = "e.g. Jega Champions League 2026";
      var fmt = document.createElement("select");
      [["group", "Cup (Group A, Group B...)"], ["league", "League (Single Table)"]].forEach(function (pair) {
        var o = document.createElement("option");
        o.value = pair[0];
        o.textContent = pair[1];
        fmt.appendChild(o);
      });
      var town = document.createElement("input"); town.value = "Aliero";
      addField(body, "Competition Name", nm);
      addField(body, "Table Format", fmt);
      addField(body, "Town / Scope", town);
      var sv = document.createElement("button");
      sv.type = "button";
      sv.className = "btn btn-sm btn-gold";
      sv.textContent = "Save Competition";
      sv.onclick = async function () {
        var fd = new FormData();
        if (editId) fd.append("id", editId);
        fd.append("name", nm.value);
        fd.append("format", fmt.value);
        fd.append("town", town.value);
        var r = await fetch("/api/admin/matchcenter/competition", { method: "POST", headers: hdr(), body: fd });
        status.className = r.ok ? "alert alert-ok" : "alert alert-err";
        status.textContent = r.ok ? "Competition saved!" : "Enter a competition name.";
      };
      body.appendChild(sv);
      (data.competitions || []).forEach(function (c) {
        var row = document.createElement("div");
        row.className = "match-card";
        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:8px;margin-top:8px;";
        var txt = document.createElement("span");
        txt.textContent = c.name + " (" + c.format + ")";
        var eb = document.createElement("button");
        eb.type = "button";
        eb.className = "btn btn-sm";
        eb.textContent = "Edit";
        eb.onclick = function () {
          editId = String(c.id);
          nm.value = c.name;
          fmt.value = c.format;
          town.value = c.town;
        };
        row.appendChild(txt);
        row.appendChild(eb);
        body.appendChild(row);
      });
    });
  });

  addBtn("News & Updates", false, function () {
    openHub("Add / Edit News", async function (body, status) {
      var editId = "";
      var t = document.createElement("input"); t.placeholder = "Headline";
      var b = document.createElement("textarea"); b.rows = 3; b.placeholder = "Match report or announcement";
      addField(body, "Headline", t);
      addField(body, "Story", b);
      var sv = document.createElement("button");
      sv.type = "button";
      sv.className = "btn btn-sm btn-gold";
      sv.textContent = "Publish / Update News";
      sv.onclick = async function () {
        var fd = new FormData();
        if (editId) fd.append("id", editId);
        fd.append("title", t.value);
        fd.append("body", b.value);
        var r = await fetch("/api/admin/hub-news", { method: "POST", headers: hdr(), body: fd });
        status.className = r.ok ? "alert alert-ok" : "alert alert-err";
        status.textContent = r.ok ? "News saved!" : "Headline and story are required.";
      };
      body.appendChild(sv);
      var res = await fetch("/api/public/hub-news");
      var list = res.ok ? await res.json() : [];
      list.forEach(function (n) {
        var row = document.createElement("div");
        row.className = "match-card";
        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:8px;margin-top:8px;";
        var txt = document.createElement("span");
        txt.textContent = n.title;
        var eb = document.createElement("button");
        eb.type = "button";
        eb.className = "btn btn-sm";
        eb.textContent = "Edit";
        eb.onclick = function () { editId = String(n.id); t.value = n.title; b.value = n.body; };
        row.appendChild(txt);
        row.appendChild(eb);
        body.appendChild(row);
      });
    });
  });

  [["Stats", "wq-stat-logger"], ["Pending Receipts", "wq-pending-apps-card"], ["Bulk CSV", "wq-bulk-csv-card"], ["Matches", "wq-mc-admin"]].forEach(function (pair) {
    addBtn(pair[0], false, function () {
      var target = document.getElementById(pair[1]);
      if (target) target.scrollIntoView({ behavior: "smooth" });
    });
  });
});

