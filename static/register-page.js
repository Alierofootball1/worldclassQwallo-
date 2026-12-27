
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
        #wq-register-page {
            max-width: 760px;
            margin: 20px auto;
            padding: 18px;
            background: #fff;
            color: #172033;
            border-radius: 14px;
            box-shadow: 0 4px 20px rgba(0,0,0,.08);
            font-family: Arial, sans-serif;
        }
        #wq-register-page * { box-sizing: border-box; }
        #wq-register-page h2 {
            margin: 0 0 8px;
            color: #102b50;
        }
        #wq-register-page p {
            line-height: 1.5;
        }
        #wq-register-page label {
            display: block;
            margin: 13px 0 6px;
            font-weight: 600;
        }
        #wq-register-page input,
        #wq-register-page select {
            width: 100%;
            min-height: 44px;
            padding: 10px;
            border: 1px solid #ccd3df;
            border-radius: 7px;
            background: #fff;
            color: #172033;
            font-size: 15px;
        }
        #wq-register-page input[type="file"] {
            padding: 8px;
        }
        #wq-register-page button {
            border: 0;
            border-radius: 8px;
            padding: 12px 18px;
            font-size: 15px;
            font-weight: 700;
            cursor: pointer;
        }
        #wq-register-page .wq-submit {
            width: 100%;
            margin-top: 20px;
            background: #102b50;
            color: white;
        }
        #wq-register-page .wq-close {
            float: right;
            background: #edf0f5;
            color: #172033;
        }
        #wq-register-page .wq-payment {
            margin-top: 16px;
            padding: 14px;
            border-radius: 9px;
            background: #f0f5fb;
            border: 1px solid #d8e2ef;
        }
        #wq-register-page .wq-message {
            margin-top: 14px;
            padding: 12px;
            border-radius: 8px;
            display: none;
            overflow-wrap: anywhere;
        }
        #wq-register-page .wq-success {
            display: block;
            background: #e8f7ed;
            color: #176534;
        }
        #wq-register-page .wq-error {
            display: block;
            background: #fff0f0;
            color: #a32222;
        }
        #wq-register-page .wq-note {
            color: #596579;
            font-size: 13px;
        }
        @media(max-width:600px) {
            #wq-register-page {
                margin: 12px;
                padding: 15px;
            }
        }
    `;

    function addStyles() {
        if (document.getElementById("wq-register-styles")) return;

        const style = document.createElement("style");
        style.id = "wq-register-styles";
        style.textContent = styles;
        document.head.appendChild(style);
    }

    function createPage() {
        let page = document.getElementById("wq-register-page");

        if (page) return page;

        page = document.createElement("section");
        page.id = "wq-register-page";
        page.hidden = true;

        const main = document.querySelector("main") || document.body;
        main.appendChild(page);

        return page;
    }

    function field(label, name, type, required = true, extra = "") {
        return `
            <label for="wq-${name}">${label}</label>
            <input
                id="wq-${name}"
                name="${name}"
                type="${type}"
                ${required ? "required" : ""}
                ${extra}
            >
        `;
    }

    function selectField(label, name, options, required = true) {
        return `
            <label for="wq-${name}">${label}</label>
            <select id="wq-${name}" name="${name}" ${required ? "required" : ""}>
                <option value="">Select ${label}</option>
                ${options.map(option =>
                    `<option value="${option}">${option}</option>`
                ).join("")}
            </select>
        `;
    }

    function paymentNotice(type) {
        if (type === "coach") {
            return `
                <div class="wq-payment">
                    <strong>Coach registration</strong>
                    <p>No registration payment is required for this application.</p>
                </div>
            `;
        }

        const fee = type === "club"
            ? PAYMENT_INFO.clubs
            : PAYMENT_INFO.players;

        return `
            <div class="wq-payment">
                <strong>Registration payment: ${fee}</strong>
                <p>Bank: ${PAYMENT_INFO.bank}</p>
                <p>Account number: <strong>${PAYMENT_INFO.account}</strong></p>
                <p>Account name: <strong>${PAYMENT_INFO.accountName}</strong></p>
                <p class="wq-note">
                    Upload your payment receipt and enter your payment reference.
                </p>
            </div>
        `;
    }

    function formFields(type) {
        let html = "";

        if (type === "player") {
            html += field("Player's full name", "name", "text");
            html += field("Club code", "club_code", "text", true,
                'maxlength="5" placeholder="Example: GFC"');

            html += selectField("Playing position", "position", [
                "Goalkeeper",
                "Defender",
                "Centre Back",
                "Right Back",
                "Left Back",
                "Defensive Midfielder",
                "Midfielder",
                "Attacking Midfielder",
                "Right Winger",
                "Left Winger",
                "Striker"
            ]);

            html += selectField("Player category", "category", [
                "Senior",
                "U17"
            ]);

            html += field("Date of birth", "date_of_birth", "date");
            html += field("Indigene LGA", "indigene_lga", "text");
            html += field("Contract expiration date", "contract_expiration", "date", false);
            html += field("Phone number", "phone", "tel");
            html += field("Payment reference", "payment_ref", "text");
            html += field("Passport photograph (plain white background)", "asset", "file", true,
                'accept="image/jpeg,image/png,image/webp"');
            html += field("Payment receipt", "receipt", "file", true,
                'accept="image/jpeg,image/png,image/webp"');
        }

        if (type === "club") {
            html += field("Club name", "name", "text");
            html += field("Club code (2–5 letters)", "code", "text", true,
                'maxlength="5" placeholder="Example: GFC"');

            html += selectField("Club category", "category_scope", [
                "Both",
                "Senior",
                "U17"
            ]);

            html += field("Year established", "founded_year", "number", false,
                'min="1900" max="2100"');
            html += field("Indigene LGA", "indigene_lga", "text");
            html += field("Contact phone number", "phone", "tel");
            html += field("Contact person", "contact_person", "text");
            html += field("Payment reference", "payment_ref", "text");

            html += field("Club logo (PNG format only)", "asset", "file", true,
                'accept=".png,image/png"');
            html += field("Payment receipt", "receipt", "file", true,
                'accept="image/jpeg,image/png,image/webp"');
        }

        if (type === "coach") {
            html += field("Full name", "name", "text");

            html += selectField("Official role", "role", [
                "Head Coach",
                "Assistant Coach",
                "Goalkeeper Coach",
                "Team Manager",
                "Other"
            ]);

            html += field("Club code (if applicable)", "club_code", "text", false,
                'maxlength="5"');

            html += field("Phone number", "phone", "tel");
            html += field("Coaching qualification", "qualification", "text", false);
            html += field("Coaching experience", "experience", "text", false);

            html += field("Upload portrait or coaching certificate", "asset", "file", true,
                'accept="image/jpeg,image/png,image/webp"');
        }

        return html;
    }

    function showForm(type) {
        const page = createPage();

        page.innerHTML = `
            <button type="button" class="wq-close" id="wq-register-close">
                Close
            </button>

            <h2>WorldclassQwallo Registration</h2>
            <p>Complete the appropriate registration form below.</p>

            <label for="wq-application-type">Registration type</label>
            <select id="wq-application-type">
                <option value="player" ${type === "player" ? "selected" : ""}>Player</option>
                <option value="club" ${type === "club" ? "selected" : ""}>Club Owner</option>
                <option value="coach" ${type === "coach" ? "selected" : ""}>Coach / Team Official</option>
            </select>

            <div id="wq-payment-area">
                ${paymentNotice(type)}
            </div>

            <form id="wq-registration-form" enctype="multipart/form-data">
                <div id="wq-registration-fields">
                    ${formFields(type)}
                </div>

                <button type="submit" class="wq-submit" id="wq-submit-button">
                    Submit Registration
                </button>
            </form>

            <div id="wq-registration-message" class="wq-message" role="status"></div>
        `;

        page.hidden = false;
        page.scrollIntoView({ behavior: "smooth", block: "start" });

        document.getElementById("wq-application-type")
            .addEventListener("change", function () {
                showForm(this.value);
            });

        document.getElementById("wq-register-close")
            .addEventListener("click", function () {
                page.hidden = true;
            });

        document.getElementById("wq-registration-form")
            .addEventListener("submit", submitForm);
    }

    async function submitForm(event) {
        event.preventDefault();

        const form = event.currentTarget;
        const type = document.getElementById("wq-application-type").value;
        const button = document.getElementById("wq-submit-button");
        const message = document.getElementById("wq-registration-message");

        message.className = "wq-message";
        message.textContent = "";

        if (!form.reportValidity()) return;

        const formData = new FormData(form);
        formData.append("app_type", type);

        button.disabled = true;
        button.textContent = "Submitting...";

        try {
            const response = await fetch(API_URL, {
                method: "POST",
                body: formData
            });

            const result = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    result.detail || result.message || "Registration failed. Please try again."
                );
            }

            message.className = "wq-message wq-success";
            message.textContent =
                "Application submitted successfully. Reference: " +
                (result.reference || "Received") +
                ". Status: " + (result.status || "PENDING") +
                ". Please keep your reference.";

            form.reset();

        } catch (error) {
            message.className = "wq-message wq-error";
            message.textContent =
                error.message || "Network error. Please check your connection and try again.";

        } finally {
            button.disabled = false;
            button.textContent = "Submit Registration";
        }
    }

    function openRegistration() {
        addStyles();
        showForm("player");
    }

    document.addEventListener("click", function (event) {
        const trigger = event.target.closest("#wq-menu-register");

        if (!trigger) return;

        event.preventDefault();
        openRegistration();
    });

    addStyles();

})();
