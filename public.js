/* ==========================================================================
   CraftGrid Web Studio — Public Pages Interactivity (Portfolio, Pricing, Contact)
   ========================================================================== */

(function (window) {
  "use strict";
  const S = window.CraftStore;

  /* ---------- Portfolio Filter ---------- */
  function initPortfolioPage() {
    const filterBar = document.getElementById("portfolio-filters");
    if (!filterBar) return;
    filterBar.addEventListener("click", function (e) {
      const btn = e.target.closest(".filter-btn");
      if (!btn) return;
      const filter = btn.dataset.filter;
      filterBar.querySelectorAll(".filter-btn").forEach(b => b.classList.toggle("active", b === btn));
      document.querySelectorAll("#portfolio-grid .portfolio-card").forEach(card => {
        const show = filter === "all" || card.dataset.category === filter;
        card.classList.toggle("hidden", !show);
      });
    });
  }

  /* ---------- Interactive GST Quote Calculator (pricing.html) ---------- */
  function initPricingCalculator() {
    const pkgSelect = document.getElementById("calc-package");
    if (!pkgSelect) return;

    const addons = document.querySelectorAll(".calc-addon");
    function recalc() {
      const basePkg = Number(pkgSelect.value || 0);
      let addonSum = 0;
      const selectedLabels = [];
      addons.forEach(cb => {
        if (cb.checked) {
          addonSum += Number(cb.value || 0);
          selectedLabels.push(cb.dataset.label);
        }
      });

      const subTotal = basePkg + addonSum;
      const gst = S.calculateGST(subTotal);
      const milestone1 = S.calculateGST(Math.round(subTotal * 0.5));

      document.getElementById("q-pkg").textContent = S.formatINR(basePkg);
      document.getElementById("q-addons").textContent = S.formatINR(addonSum);
      document.getElementById("q-subtotal").textContent = S.formatINR(gst.base);
      document.getElementById("q-cgst").textContent = S.formatINR(gst.cgst);
      document.getElementById("q-sgst").textContent = S.formatINR(gst.sgst);
      document.getElementById("q-total").textContent = S.formatINR(gst.grandTotal);
      document.getElementById("q-words").textContent = S.amountToIndianWords(gst.grandTotal);
      document.getElementById("q-kickoff").textContent = S.formatINR(milestone1.grandTotal);

      const ctaLink = document.getElementById("q-contact-link");
      if (ctaLink) {
        const pkgName = pkgSelect.options[pkgSelect.selectedIndex].dataset.name || "Custom";
        const summary = encodeURIComponent(`${pkgName}${selectedLabels.length ? " + " + selectedLabels.join(", ") : ""} (Est. ${S.formatINR(gst.grandTotal)} incl. GST)`);
        ctaLink.href = `contact.html?plan=${summary}`;
      }
    }

    pkgSelect.addEventListener("change", recalc);
    addons.forEach(cb => cb.addEventListener("change", recalc));
    recalc();
  }

  /* ---------- Validated Contact Form (contact.html) ---------- */
  function initContactPage() {
    const form = document.getElementById("public-contact-form");
    if (!form) return;

    const params = new URLSearchParams(window.location.search);
    const planParam = params.get("plan");
    if (planParam) {
      const pkgInput = document.getElementById("lead-package");
      if (pkgInput) {
        const opt = document.createElement("option");
        opt.value = planParam;
        opt.textContent = planParam;
        opt.selected = true;
        pkgInput.prepend(opt);
      }
    }

    function setErr(id, msg) {
      const errEl = document.getElementById("err-" + id);
      const input = document.getElementById(id);
      if (errEl) errEl.textContent = msg || "";
      if (input) input.classList.toggle("input-invalid", !!msg);
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      ["lead-name", "lead-phone", "lead-email", "lead-message"].forEach(id => setErr(id, ""));

      const name = document.getElementById("lead-name").value.trim();
      const phoneRaw = document.getElementById("lead-phone").value.trim();
      const email = document.getElementById("lead-email").value.trim().toLowerCase();
      const pkg = document.getElementById("lead-package").value;
      const message = document.getElementById("lead-message").value.trim();

      let valid = true;
      if (name.length < 2) { setErr("lead-name", "Please enter your full name (at least 2 characters)."); valid = false; }
      const normPhone = S.normalizeIndianPhone(phoneRaw);
      if (!normPhone) { setErr("lead-phone", "Enter a valid 10-digit Indian mobile number (starts with 6–9)."); valid = false; }
      if (!S.validateEmail(email)) { setErr("lead-email", "Enter a valid email address."); valid = false; }
      if (message.length < 15) { setErr("lead-message", "Please share at least 15 characters describing your project."); valid = false; }
      if (!valid) return;

      const db = S.loadDB();
      const seq = db.meta.leadSeq || (301 + db.leads.length);
      db.meta.leadSeq = seq + 1;
      const lead = {
        id: `LEAD-${seq}`,
        name,
        phone: normPhone,
        email,
        packageName: pkg,
        message,
        createdAt: S.todayISO(),
        status: "New"
      };
      db.leads.unshift(lead);
      S.addAudit(db, name, `Submitted public inquiry ${lead.id}`);
      S.saveDB(db);
      form.reset();

      const successBanner = document.getElementById("contact-success");
      if (successBanner) {
        successBanner.innerHTML = `Inquiry <strong>${lead.id}</strong> received! Our lead architect will contact you on <strong>${S.escapeHTML(normPhone)}</strong> within 4 business hours.`;
        successBanner.classList.remove("hidden");
      }
      S.showToast(`Inquiry ${lead.id} submitted to Admin Inbox!`);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initPortfolioPage();
    initPricingCalculator();
    initContactPage();
  });
})(window);
