from pathlib import Path

code = r'''/* WorldclassQwallo registration module
 * Place this file at: static/register-page.js
 * Homepage trigger: an element with id="wq-menu-register"
 * API endpoint: POST /api/public/apply (multipart/form-data)
 */
(function () {
  "use strict";

  const API_URL = "/api/public/apply";
  const PAYMENT_INFO = {
    clubs: "₦2,000",
    players: "₦1,000",
    account: "9076901747",
    bank: "OPay",
    accountName: "Ismail Isyaku"
  };

  const styles = `
    #wq-register-page{display:none;max-width:760px;margin:18px auto;padding:18px;background:var(--card,#fff);color:var(--text,#172033);border:1px solid rgba(128,128,128,.22);border-radius:14px;box-sizing:border-box}
    #wq-register-page *{box-sizing:border-box}
    #wq-register-page h2{margin:0 0 8px;font-size:1.35rem}
    #wq-register-page .wq-intro{margin:0 0 15px;opacity:.8;font-size:.92rem;line-height:1.5}
    #wq-register-page .wq-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:14px 0}
    #wq-register-page .wq-tab{padding:10px 6px;border:1px solid #b7a36a;border-radius:9px;background:transparent;color:inherit;font-weight:700;cursor:pointer}
    #wq-register-page .wq-tab[aria-pressed="true"]{background:#b8953b;color:#fff;border-color:#b8953b}
    #wq-register-page .wq-payment{padding:12px;border-radius:10px;background:rgba(184,149,59,.12);font-size:.9rem;line-height:1.6;margin:12px 0}
    #wq-register-page .wq-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    #wq-register-page .wq-field{min-width:0}
    #wq-register-page .wq-field.full{grid-column:1/-1}
    #wq-register-page label{display:block;font-weight:700;font-size:.88rem;margin:0 0 5px}
    #wq-register-page input,#wq-register-page select,#wq-register-page textarea{width:100%;min-height:43px;padding:10px;border:1px solid #aab1bd;border-radius:8px;background:transparent;color:inherit;font:inherit}
    #wq-register-page input[type=file]{padding:8px}
    #wq-register-page .wq-hint{display:block;font-size:.78rem;opacity:.72;margin-top:4px}
    #wq-register-page .wq-submit{width:100%;margin-top:16px;padding:13px;border:0;border-radius:9px;background:#b8953b;color:#fff;font-weight:800;font-size:1rem;cursor:pointer}
    #wq-register-page .wq-submit:disabled{opacity:.6;cursor:wait}
    #wq-register-page .wq-message{margin-top:12px;padding:10px;border-radius:8px;display:none;line-height:1.45}
    #wq-register-page .wq-message.error{display:block;background:#b42318;color:#fff}
    #wq-register-page .wq-message.success{display:block;background:#16834a;color:#fff}
    #wq-register-page .wq-required{color:#c0392b}
    @media(max-width:560px){#wq-register-page{margin:12px 8px;padding:14px}#wq-register-page .wq-grid{grid-template-columns:1fr}#wq-register-page .wq-tabs{grid-template-columns:1fr}#wq-register-page .wq-field.full{grid-column:auto}}
  `;

  const field = (name, label, type = "text", options = {}) => ({
    name, label, type, required: options.required !== false,
    placeholder: options.placeholder || "",
    choices: options.choices || null,
    accept: options.accept || null,
    hint: options.hint || "",
    full: !!options.full
  });

  const FORMS = {
    player: [
      field("name", "Player's Full Name"),
      field("club_code", "Club Code", "text", { placeholder: "e.g. 11S" }),
      field("position", "Primary Position", "select", { choices: ["Goalkeeper", "Defender", "Midfielder", "Forward"] }),
      field("category", "Player Category", "select", { choices: ["Senior", "U17"] }),
      field("date_of_birth", "Date of Birth", "date"),
      field("indigene_lga", "Local Government Area (LGA)", "text", { placeholder: "e.g. Aliero" }),
      field("contract_expiration", "Contract Expiration", "text", { placeholder: "e.g. Until 2029" }),
      field("phone", "Phone / WhatsApp Number", "tel", { placeholder: "e.g. 080..." }),
      field("payment_ref", "OPay Sender Name / Transfer Reference"),
      field("asset", "Passport Photograph", "file", { accept: "image/*", hint: "Use a clear passport photograph with a plain white background." }),
      field("receipt", "Evidence of Payment (OPay Receipt)", "file", { accept: "image/*,.pdf", hint: "Upload a clear payment receipt.", full: true })
    ],
    coach: [
      field("name", "Coach / Team Official Full Name"),
      field("role", "Official Role", "select", { choices: ["Head Coach", "Assistant Coach", "Team Manager", "Technical Adviser", "Other"] }),
      field("club_name", "Club Name"),
      field("club_code", "Club Code", "text", { placeholder: "e.g. 11S" }),
      field("phone", "Phone / WhatsApp Number", "tel"),
      field("indigene_lga", "Local Government Area (LGA)", "text", { placeholder: "e.g. Aliero" }),
      field("experience", "Coaching / Football Administration Experience", "text", { required: false, placeholder: "Briefly state your experience" }),
      field("license", "Coaching Licence / Qualification", "text", { required: false, placeholder: "If applicable" }),
      field("payment_ref", "OPay Sender Name / Transfer Reference", "text", { required: false }),
      field("asset", "Passport Photograph", "file", { accept: "image/*", hint: "Upload a clear recent photograph." }),
      field("receipt", "Evidence of Payment (if applicable)", "file", { accept: "image/*,.pdf", required: false, full: true })
    ],
    club: [
      field("name", "Official Club Name"),
      field("code", "Club Code (2–5 letters)", "text", { placeholder: "e.g. 11S" }),
      field("category_scope", "Category Scope", "select", { choices: ["Senior", "U17", "Both"] }),
      field("founded_year", "Year Founded", "number", { placeholder: "e.g. 2020" }),
      field("phone", "Club Phone / WhatsApp Number", "tel"),
      field("contact_person", "Owner / Representative Full Name"),
      field("indigene_lga", "Local Government Area (LGA)", "text", { placeholder: "e.g. Aliero" }),
      field("payment_ref", "OPay Sender Name / Transfer Reference"),
      field("asset", "Official Club Logo (PNG only)", "file", { accept: "image/png,.png", hint: "Upload the club's official PNG logo." }),
      field("receipt", "Evidence of Payment (OPay Receipt)", "file", { accept: "image/*,.pdf", full: true })
    ]
  };

  function make(tag, attrs = {}, text) {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (key === "class") el.className = value;
      else if (key === "htmlFor") el.htmlFor = value;
      else if (key in el) el[key] = value;
      else el.setAttribute(key, value);
    });
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function init() {
    if (document.getElementById("wq-register-page")) return;

    const style = make("style");
    style.textContent = styles;
    document.head.appendChild(style);

    const root = make("section", { id: "wq-register-page", class: "card", hidden: true });
    root.setAttribute("aria-labelledby", "wq-register-title");
    const main = document.querySelector("main") || document.body;
    main.appendChild(root);

    let currentType = "player";

    function showMessage(message, type) {
      const node = root.querySelector(".wq-message");
      node.textContent = message;
      node.className = "wq-message " + type;
    }

    function render(type) {
      currentType = type;
      root.replaceChildren();

      const title = make("h2", { id: "wq-register-title" }, "WorldclassQwallo Registration");
      const intro = make("p", { class: "wq-intro" },
        "Complete the correct form carefully. Your application will be reviewed by the WorldclassQwallo administration before approval.");
      root.append(title, intro);

      const tabs = make("div", { class: "wq-tabs", role: "group", "aria-label": "Registration type" });
      [
        ["player", "Player"],
        ["coach", "Coach / Official"],
        ["club", "Club Owner"]
      ].forEach(([key, label]) => {
        const tab = make("button", { type: "button", class: "wq-tab" }, label);
        tab.setAttribute("aria-pressed", String(type === key));
        tab.addEventListener("click", () => render(key));
        tabs.appendChild(tab);
      });
      root.appendChild(tabs);

      const payment = make("div", { class: "wq-payment" });
      payment.append(
        make("strong", {}, "Registration payment information"),
        make("br"),
        document.createTextNode("Club registration: " + PAYMENT_INFO.clubs + " · Player registration: " + PAYMENT_INFO.players),
        make("br"),
        document.createTextNode("Bank: " + PAYMENT_INFO.bank + " · Account: " + PAYMENT_INFO.account),
        make("br"),
        document.createTextNode("Account Name: " + PAYMENT_INFO.accountName)
      );
      root.appendChild(payment);

      const form = make("form", { class: "wq-grid", id: "wq-registration-form", enctype: "multipart/form-data" });
      form.noValidate = true;
      const controls = {};

      FORMS[type].forEach((item, index) => {
        const id = "wq-" + type + "-" + item.name + "-" + index;
        const wrap = make("div", { class: "wq-field" + (item.full ? " full" : "") });
        const label = make("label", { htmlFor: id });
        label.append(document.createTextNode(item.label + " "));
        if (item.required) label.append(make("span", { class: "wq-required" }, "*"));
        wrap.appendChild(label);

        let input;
        if (item.type === "select") {
          input = make("select", { id, name: item.name });
          input.appendChild(make("option", { value: "" }, "Select " + item.label));
          item.choices.forEach(choice => input.appendChild(make("option", { value: choice }, choice)));
        } else {
          input = make("input", { id, name: item.name, type: item.type });
          if (item.placeholder) input.placeholder = item.placeholder;
          if (item.accept) input.accept = item.accept;
          if (item.type === "number") {
            input.min = "1900";
            input.max = String(new Date().getFullYear());
          }
        }
        input.required = item.required;
        controls[item.name] = input;
        wrap.appendChild(input);
        if (item.hint) wrap.appendChild(make("small", { class: "wq-hint" }, item.hint));
        form.appendChild(wrap);
      });

      const message = make("div", { class: "wq-message", role: "status", "aria-live": "polite" });
      const submit = make("button", { type: "submit", class: "wq-submit" },
        type === "player" ? "Submit Player Registration" :
        type === "coach" ? "Submit Coach / Official Application" : "Submit Club Registration");
      const submitWrap = make("div", { class: "full" });
      submitWrap.append(submit, message);
      form.appendChild(submitWrap);
      root.appendChild(form);

      form.addEventListener("submit", async event => {
        event.preventDefault();
        message.className = "wq-message";
        message.textContent = "";

        if (!form.reportValidity()) return;

        const photo = controls.asset && controls.asset.files[0];
        const receipt = controls.receipt && controls.receipt.files[0];

        if (type === "club" && photo && photo.type !== "image/png" && !/\.png$/i.test(photo.name)) {
          showMessage("The club logo must be a PNG file.", "error");
          return;
        }
        if (type === "player" && photo && !photo.type.startsWith("image/")) {
          showMessage("Please upload a valid passport image.", "error");
          return;
        }

        const data = new FormData(form);
        data.append("app_type", type);
        data.append("application_type", type);
        if (type === "club") data.append("role", "club_owner");
        if (type === "coach") data.append("role", controls.role.value);

        submit.disabled = true;
        submit.textContent = "Submitting…";

        try {
          const response = await fetch(API_URL, {
            method: "POST",
            body: data,
            headers: { "Accept": "application/json" }
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) {
            const detail = typeof result.detail === "string" ? result.detail :
              typeof result.message === "string" ? result.message :
              "The application could not be submitted. Please check your details and try again.";
            showMessage(detail, "error");
            return;
          }
          const reference = result.reference || result.application_id || result.id;
          showMessage(
            "Application submitted successfully" + (reference ? " (Reference: " + reference + ")" : "") +
            ". It is awaiting administrative review. Keep your reference for follow-up.",
            "success"
          );
          form.reset();
        } catch (error) {
          showMessage("Network error. Check your internet connection and try again.", "error");
        } finally {
          submit.disabled = false;
          submit.textContent = type === "player" ? "Submit Player Registration" :
            type === "coach" ? "Submit Coach / Official Application" : "Submit Club Registration";
        }
      });
    }

    render("player");

    // Delegated listener works even if the navigation is rendered after this file loads.
    document.addEventListener("click", event => {
      const trigger = event.target.closest("#wq-menu-register");
      if (!trigger) return;
      event.preventDefault();
      root.hidden = false;
      root.style.display = "block";
      render(currentType);
      root.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("main-nav")?.classList.remove("open");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
'''
path = Path("/mnt/data/register-page.js")
path.write_text(code, encoding="utf-8")
# Basic syntax validation using Node if available
import subprocess, json, os, textwrap, sys, pathlib
check = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
print("Created:", path.name)
print("Bytes:", path.stat().st_size)
print("JavaScript syntax check:", "PASSED" if check.returncode == 0 else "FAILED")
if check.returncode != 0:
    print(check.stderr)
