document.addEventListener("DOMContentLoaded", function () {
  var box = document.getElementById("wq-register-page");
  if (!box) {
    box = document.createElement("section");
    box.id = "wq-register-page";
    box.className = "card";
    box.style.cssText = "display:none;max-width:560px;margin:14px auto;padding:16px;";
    var main = document.querySelector("main") || document.body;
    main.appendChild(box);
  }

  function addField(parent, labelText, el) {
    var w = document.createElement("div");
    w.style.marginBottom = "9px";
    var l = document.createElement("label");
    l.textContent = labelText;
    l.style.cssText = "display:block;font-size:12px;font-weight:700;margin-bottom:3px;";
    el.style.cssText = "width:100%;padding:8px;box-sizing:border-box;";
    w.appendChild(l);
    w.appendChild(el);
    parent.appendChild(w);
  }

  function isWhiteBackground(file) {
    return new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var c = document.createElement("canvas");
          c.width = 120;
          c.height = 120;
          var ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0, 120, 120);
          var d = ctx.getImageData(0, 0, 120, 120).data;
          var total = 0, white = 0;
          for (var y = 0; y < 120; y += 2) {
            for (var x = 0; x < 120; x += 2) {
              var inBorder = y < 16 || (y < 78 && (x < 14 || x >= 106));
              if (!inBorder) continue;
              var i = (y * 120 + x) * 4;
              var r = d[i], g = d[i + 1], b = d[i + 2];
              total++;
              if (r >= 220 && g >= 220 && b >= 220 && Math.max(r, g, b) - Math.min(r, g, b) <= 25) {
                white++;
              }
            }
          }
          resolve(total > 0 && white / total >= 0.72);
        };
        img.onerror = function () { resolve(false); };
        img.src = ev.target.result;
      };
      reader.onerror = function () { resolve(false); };
      reader.readAsDataURL(file);
    });
  }

  function render(mode) {
    box.replaceChildren();
    var h = document.createElement("h3");
    h.textContent = mode === "club" ? "Official Club Registration" : "Official Player Registration";
    box.appendChild(h);

    var pay = document.createElement("div");
    pay.className = "match-card";
    pay.style.cssText = "padding:10px 12px;margin-bottom:10px;font-size:13px;line-height:1.5;";
    pay.innerHTML =
      "<strong>Clubs:</strong> ₦2,000 · <strong>Players:</strong> ₦1,000<br>" +
      "<strong>Bank:</strong> OPay · <strong>Account:</strong> 9076901747<br>" +
      "<strong>Account Name:</strong> Ismail Isyaku";
    box.appendChild(pay);

    var switcher = document.createElement("div");
    switcher.style.cssText = "display:flex;gap:8px;margin-bottom:12px;";
    [["player", "Player Form (₦1,000)"], ["club", "Club Form (₦2,000)"]].forEach(function (pair) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = mode === pair[0] ? "btn btn-sm btn-gold" : "btn btn-sm";
      b.textContent = pair[1];
      b.onclick = function () { render(pair[0]); };
      switcher.appendChild(b);
    });
    box.appendChild(switcher);

    var msg = document.createElement("div");
    var isClub = mode === "club";
    var nameIn = document.createElement("input");
    var codeIn = document.createElement("input");
    var scopeIn = document.createElement("input"); scopeIn.value = "Both";
    var yearIn = document.createElement("input"); yearIn.value = "2020";
    var clubCodeIn = document.createElement("input");
    var posIn = document.createElement("input"); posIn.value = "Midfielder";
    var catIn = document.createElement("input"); catIn.value = "Senior";
    var dobIn = document.createElement("input"); dobIn.type = "date";
    var lgaIn = document.createElement("input"); lgaIn.value = "Aliero";
    var contractIn = document.createElement("input"); contractIn.placeholder = "e.g. Until 2029";
    var phoneIn = document.createElement("input");
    var refIn = document.createElement("input");
    var assetIn = document.createElement("input");
    assetIn.type = "file";
    assetIn.accept = isClub ? "image/png,.png" : "image/*";
    var receiptIn = document.createElement("input");
    receiptIn.type = "file";
    receiptIn.accept = "image/*";

    assetIn.onchange = async function () {
      var f = assetIn.files && assetIn.files[0];
      if (!f) return;
      if (isClub) {
        if (f.type !== "image/png" && !/\.png$/i.test(f.name || "")) {
          assetIn.value = "";
          msg.className = "alert alert-err";
          msg.textContent = "Club logo must be a PNG (.png) file.";
        } else {
          msg.textContent = "";
          msg.className = "";
        }
      } else {
        var ok = await isWhiteBackground(f);
        if (!ok) {
          assetIn.value = "";
          msg.className = "alert alert-err";
          msg.textContent = "Passport photo must have a plain white background.";
        } else {
          msg.textContent = "";
          msg.className = "";
        }
      }
    };

    addField(box, isClub ? "Club Name *" : "Player Full Name *", nameIn);
    if (isClub) {
      addField(box, "Club Code (2-5 Letters, e.g. 11S) *", codeIn);
      addField(box, "Category Scope (Senior / U17 / Both) *", scopeIn);
      addField(box, "Year Founded", yearIn);
    } else {
      addField(box, "Club Code (e.g. 11S) *", clubCodeIn);
      addField(box, "Position *", posIn);
      addField(box, "Category (Senior / U17) *", catIn);
      addField(box, "Date of Birth *", dobIn);
      addField(box, "Local Government Area (LGA) *", lgaIn);
      addField(box, "Contract Expiration (e.g. Until 2029) *", contractIn);
    }
    addField(box, "Phone / WhatsApp Number *", phoneIn);
    addField(box, "OPay Sender Name / Transfer Reference *", refIn);
    addField(box, isClub ? "Official Club Logo (PNG only) *" : "Passport Photo (White Background Only) *", assetIn);
    addField(box, "Evidence of Payment (OPay Receipt) *", receiptIn);

    var submit = document.createElement("button");
    submit.type = "button";
    submit.className = "btn btn-gold";
    submit.style.width = "100%";
    submit.textContent = isClub ? "Submit Club Registration (₦2,000)" : "Submit Player Registration (₦1,000)";
    submit.onclick = async function () {
      if (!assetIn.files[0] || !receiptIn.files[0]) {
        msg.className = "alert alert-err";
        msg.textContent = "Upload both the required image and your OPay payment receipt.";
        return;
      }
      var fd = new FormData();
      fd.append("app_type", mode);
      fd.append("name", nameIn.value.trim());
      fd.append("code", codeIn.value.trim().toUpperCase());
      fd.append("category_scope", scopeIn.value.trim());
      fd.append("founded_year", yearIn.value.trim());
      fd.append("club_code", clubCodeIn.value.trim().toUpperCase());
      fd.append("position", posIn.value.trim());
      fd.append("category", catIn.value.trim());
      fd.append("date_of_birth", dobIn.value.trim());
      fd.append("indigene_lga", lgaIn.value.trim());
      fd.append("contract_expiration", contractIn.value.trim());
      fd.append("phone", phoneIn.value.trim());
      fd.append("payment_ref", refIn.value.trim());
      fd.append("asset", assetIn.files[0]);
      fd.append("receipt", receiptIn.files[0]);

      var res = await fetch("/api/public/apply", { method: "POST", body: fd });
      var data = await res.json().catch(function () { return {}; });
      msg.className = res.ok ? "alert alert-ok" : "alert alert-err";
      msg.textContent = res.ok
        ? "Submitted (" + data.reference + "). Waiting for Admin approval."
        : (data.detail || "Could not submit registration.");
    };
    box.appendChild(submit);
    box.appendChild(msg);
  }

  render("player");

  document.addEventListener("click", function (e) {
    var btn = e.target.closest("#wq-menu-register");
    if (!btn) return;
    e.preventDefault();
    box.style.display = "block";
    box.scrollIntoView({ behavior: "smooth" });
  });
});
