/* ==========================================================================
   CraftGrid Web Studio — Core Data Store, Pure-JS SHA-256, GST Engine & CSV
   ========================================================================== */

(function (window) {
  "use strict";

  const DB_KEY = "craftgrid_mp_db_v7";
  const SESSION_KEY = "craftgrid_mp_session_v7";
  const DEFAULT_ADMIN_INVITE = "CRAFTGRID-ADMIN-2026";

  const DEFAULT_COMPANY = {
    legalName: "CraftGrid Web Studio Pvt. Ltd.",
    shortName: "CraftGrid Studio",
    address: "4th Floor, Cyber Towers Rd, HITEC City, Hyderabad, Telangana 500081",
    email: "hello@craftgrid.in",
    supportEmail: "support@craftgrid.in",
    phone: "+91 98480 12345",
    gstin: "36AABCC1234D1Z5",
    state: "Telangana (36)",
    sacCode: "998314",
    hours: "Mon–Sat, 10:00 AM – 7:00 PM IST",
    adminInviteCode: DEFAULT_ADMIN_INVITE
  };

  const STAGES = [
    { num: 1, name: "Discovery & Scope", minPct: 0, maxPct: 20, defaultPct: 15 },
    { num: 2, name: "UI/UX Design", minPct: 21, maxPct: 40, defaultPct: 35 },
    { num: 3, name: "Development", minPct: 41, maxPct: 75, defaultPct: 65 },
    { num: 4, name: "QA & Testing", minPct: 76, maxPct: 95, defaultPct: 90 },
    { num: 5, name: "Launch & Handover", minPct: 96, maxPct: 100, defaultPct: 100 }
  ];

  const PACKAGES = [
    { id: "starter", name: "Starter Website", basePrice: 25000, turnaroundDays: 15 },
    { id: "growth", name: "Business Growth", basePrice: 65000, turnaroundDays: 28 },
    { id: "enterprise", name: "Enterprise Custom", basePrice: 150000, turnaroundDays: 45 }
  ];

  /* ---------- Pure-JS SHA-256 (Offline & HTTPS Safe) ---------- */
  function sha256(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = "";
    const words = [];
    const asciiBitLength = ascii.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};

    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += "\x80";
    while ((ascii.length % 64) - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      if (j >> 8) return "";
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash[7] = hash[6];
        hash[6] = hash[5];
        hash[5] = hash[4];
        hash[4] = (hash[3] + temp1) | 0;
        hash[3] = hash[2];
        hash[2] = hash[1];
        hash[1] = hash[0];
        hash[0] = (temp1 + temp2) | 0;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }

    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  function hashPassword(password, salt) {
    return sha256(String(salt) + "::" + String(password));
  }

  /* ---------- Crash-Safe Storage ---------- */
  const memFallback = {};
  const storage = {
    get(key, useSessionOnly) {
      try {
        const target = useSessionOnly ? window.sessionStorage : window.localStorage;
        return target.getItem(key);
      } catch (e) {
        return Object.prototype.hasOwnProperty.call(memFallback, key) ? memFallback[key] : null;
      }
    },
    set(key, val, useSessionOnly) {
      memFallback[key] = val;
      try {
        const target = useSessionOnly ? window.sessionStorage : window.localStorage;
        target.setItem(key, val);
      } catch (e) {}
    },
    remove(key) {
      delete memFallback[key];
      try { window.localStorage.removeItem(key); } catch (e) {}
      try { window.sessionStorage.removeItem(key); } catch (e) {}
    }
  };

  /* ---------- Financial & GST Math ---------- */
  function calculateGST(baseAmount) {
    const base = Math.round(Number(baseAmount) || 0);
    const cgst = Math.round(base * 0.09);
    const sgst = Math.round(base * 0.09);
    const gstTotal = cgst + sgst;
    const grandTotal = base + gstTotal;
    return { base, cgst, sgst, gstTotal, grandTotal };
  }

  function formatINR(amount) {
    return "₹" + Math.round(Number(amount || 0)).toLocaleString("en-IN");
  }

  function amountToIndianWords(num) {
    num = Math.round(Number(num) || 0);
    if (num === 0) return "Zero Rupees Only";
    const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
      "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

    function twoDigits(n) {
      if (n < 20) return ones[n];
      return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    }
    function threeDigits(n) {
      const h = Math.floor(n / 100);
      const rem = n % 100;
      return (h ? ones[h] + " Hundred" + (rem ? " " : "") : "") + (rem ? twoDigits(rem) : "");
    }

    let words = "";
    const crore = Math.floor(num / 10000000); num %= 10000000;
    const lakh = Math.floor(num / 100000); num %= 100000;
    const thousand = Math.floor(num / 1000); num %= 1000;
    const hundred = num;

    if (crore) words += twoDigits(crore) + " Crore ";
    if (lakh) words += twoDigits(lakh) + " Lakh ";
    if (thousand) words += twoDigits(thousand) + " Thousand ";
    if (hundred) words += threeDigits(hundred) + " ";
    return words.trim() + " Rupees Only";
  }

  function todayISO() {
    return new Date().toISOString().split("T")[0];
  }

  function daysUntil(isoDate) {
    if (!isoDate) return null;
    const target = new Date(isoDate + "T00:00:00");
    const today = new Date(todayISO() + "T00:00:00");
    return Math.round((target - today) / (1000 * 60 * 60 * 24));
  }

  function nowIST() {
    return new Date().toLocaleString("en-IN", {
      day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true
    }) + " IST";
  }

  function escapeHTML(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------- Validators ---------- */
  function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());
  }

  function normalizeIndianPhone(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    let ten = digits;
    if (digits.length === 12 && digits.startsWith("91")) ten = digits.slice(2);
    else if (digits.length === 11 && digits.startsWith("0")) ten = digits.slice(1);
    if (!/^[6-9]\d{9}$/.test(ten)) return null;
    return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
  }

  function phoneToWhatsAppDigits(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (digits.length === 10) return "91" + digits;
    if (digits.length === 12 && digits.startsWith("91")) return digits;
    return digits;
  }

  function validateGSTIN(gstin) {
    if (!gstin || !gstin.trim()) return true;
    return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin.trim().toUpperCase());
  }

  function checkPasswordStrength(pw) {
    const s = String(pw || "");
    let score = 0;
    if (s.length >= 8) score++;
    if (/[a-z]/.test(s) && /[A-Z]/.test(s)) score++;
    if (/\d/.test(s)) score++;
    if (/[^A-Za-z0-9]/.test(s)) score++;
    if (s.length < 8) return { score: 1, label: "Too short (min. 8 chars)", color: "#dc2626", valid: false };
    if (score <= 2) return { score: 2, label: "Fair — add uppercase & numbers", color: "#d97706", valid: /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s) };
    if (score === 3) return { score: 3, label: "Strong password", color: "#059669", valid: true };
    return { score: 4, label: "Very strong password", color: "#047857", valid: true };
  }

  /* ---------- CSV & JSON Export Helpers ---------- */
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
  }

  function exportCSV(filename, headers, rows) {
    const esc = (val) => {
      const s = String(val == null ? "" : val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.map(esc).join(",")].concat(rows.map(r => r.map(esc).join(",")));
    downloadFile(filename, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8;");
  }

  /* ---------- Invoice Builder & Seed DB ---------- */
  function makeInvoice(id, projectId, clientId, description, baseAmount, dueDate, status, paidAt, method, txnRef, sacCode) {
    const g = calculateGST(baseAmount);
    return {
      id,
      projectId,
      clientId,
      sacCode: sacCode || DEFAULT_COMPANY.sacCode,
      description,
      baseAmount: g.base,
      cgst: g.cgst,
      sgst: g.sgst,
      gstTotal: g.gstTotal,
      amount: g.grandTotal,
      dueDate,
      status,
      paidAt: paidAt || "",
      method: method || "",
      txnRef: txnRef || ""
    };
  }

  function getSeedDB() {
    return {
      meta: { invoiceSeq: 5, projectSeq: 1003, leadSeq: 302 },
      settings: Object.assign({}, DEFAULT_COMPANY),
      team: [
        { id: "tm-1", name: "Ananya Reddy", role: "Lead Full-Stack Developer", email: "ananya@craftgrid.in", status: "Available" },
        { id: "tm-2", name: "Karthik Menon", role: "Senior UI/UX Designer", email: "karthik@craftgrid.in", status: "Busy" },
        { id: "tm-3", name: "Rohit Kulkarni", role: "Backend & DevOps Engineer", email: "rohit@craftgrid.in", status: "Available" }
      ],
      users: [
        {
          id: "usr-admin-1",
          name: "Vikramaditya Rao",
          company: DEFAULT_COMPANY.legalName,
          email: "admin@craftgrid.in",
          phone: "+91 98480 12345",
          gstin: DEFAULT_COMPANY.gstin,
          role: "admin",
          status: "Active",
          salt: "cg_salt_adm1",
          passwordHash: hashPassword("Admin@123", "cg_salt_adm1"),
          joinedAt: "2025-01-10"
        },
        {
          id: "usr-client-1",
          name: "Arjun Verma",
          company: "VermaTech Solutions Pvt. Ltd.",
          email: "arjun@vermatech.in",
          phone: "+91 98661 44510",
          gstin: "36AABCV8821M1Z2",
          role: "client",
          status: "Active",
          salt: "cg_salt_cli1",
          passwordHash: hashPassword("Client@123", "cg_salt_cli1"),
          joinedAt: "2026-09-14"
        },
        {
          id: "usr-client-2",
          name: "Meera Nair",
          company: "SpiceRoute Organics LLP",
          email: "meera@spiceroute.in",
          phone: "+91 90004 77821",
          gstin: "32AADCS4490K1Z8",
          role: "client",
          status: "Active",
          salt: "cg_salt_cli2",
          passwordHash: hashPassword("Client@123", "cg_salt_cli2"),
          joinedAt: "2026-10-22"
        }
      ],
      projects: [
        {
          id: "PRJ-1001",
          clientId: "usr-client-1",
          title: "VermaTech B2B Dealer & GST Quotation Portal",
          packageName: "Business Growth",
          baseBudget: 65000,
          budgetInclGST: 76700,
          stage: 3,
          progress: 72,
          status: "Active",
          priority: "High",
          assignedTo: "Ananya Reddy",
          deadline: "2026-12-28",
          referenceUrl: "https://vermatech-staging.craftgrid.in",
          brief: "B2B dealer portal with role-based pricing tiers, automated GST PDF quotation generator, and Razorpay UPI checkout.",
          developerNote: "Dealer catalog API and SAC/HSN PDF quotation module passed unit tests. Completing Razorpay UPI webhook verification.",
          createdAt: "2026-11-05",
          updatedAt: "12 Dec 2026, 05:40 PM IST",
          tasks: [
            { id: "t-1", text: "Wireframes & Dealer Pricing UX Sign-off", done: true },
            { id: "t-2", text: "Dealer Login & Role-Based Catalog API", done: true },
            { id: "t-3", text: "GST Quotation PDF Engine (SAC 998314)", done: true },
            { id: "t-4", text: "Razorpay UPI Webhook & Production SSL", done: false }
          ],
          messages: [
            {
              sender: "client",
              senderName: "Arjun Verma",
              text: "Please verify CGST 9% + SGST 9% split and display Grand Total in Indian numbering format on all PDFs.",
              time: "08 Dec 2026, 11:20 AM IST"
            },
            {
              sender: "admin",
              senderName: "Vikramaditya Rao (Admin)",
              text: "Verified and deployed to staging! Both tax split and INR formatting are live for your review.",
              time: "09 Dec 2026, 04:05 PM IST"
            }
          ]
        },
        {
          id: "PRJ-1002",
          clientId: "usr-client-2",
          title: "SpiceRoute D2C E-Commerce Storefront",
          packageName: "Enterprise Custom",
          baseBudget: 150000,
          budgetInclGST: 177000,
          stage: 4,
          progress: 88,
          status: "Active",
          priority: "Urgent",
          assignedTo: "Rohit Kulkarni",
          deadline: "2026-12-18",
          referenceUrl: "https://spiceroute-preview.craftgrid.in",
          brief: "High-speed D2C storefront for organic spices & teas with subscription boxes, pincode serviceability, and Shiprocket integration.",
          developerNote: "Checkout, UPI intent flow, and Shiprocket AWB generation passed QA. Final Lighthouse mobile optimization underway.",
          createdAt: "2026-10-25",
          updatedAt: "11 Dec 2026, 06:15 PM IST",
          tasks: [
            { id: "t-5", text: "Mobile Storefront & Product Filtering UI", done: true },
            { id: "t-6", text: "Subscription Box & Razorpay UPI Checkout", done: true },
            { id: "t-7", text: "Shiprocket Pincode & AWB Automation", done: true },
            { id: "t-8", text: "Final DNS Cutover & 90+ Lighthouse Pass", done: false }
          ],
          messages: [
            {
              sender: "admin",
              senderName: "Vikramaditya Rao (Admin)",
              text: "QA testing passed across Chrome, Safari, and Android devices. Ready for final sign-off before DNS cutover.",
              time: "11 Dec 2026, 06:15 PM IST"
            }
          ]
        }
      ],
      invoices: [
        makeInvoice("CG/2026-27/001", "PRJ-1001", "usr-client-1", "Milestone 1 — Project Kickoff & UI/UX Sign-off (50%)", 32500, "2026-11-15", "Paid", "2026-11-12", "UPI", "UPI2026111298421"),
        makeInvoice("CG/2026-27/002", "PRJ-1001", "usr-client-1", "Milestone 2 — Core Development & Staging Handover (50%)", 32500, "2026-12-10", "Pending"),
        makeInvoice("CG/2026-27/003", "PRJ-1002", "usr-client-2", "Milestone 1 & 2 — Architecture + Storefront Build (66.67%)", 100000, "2026-11-20", "Paid", "2026-11-18", "Card", "CRD2026111844201"),
        makeInvoice("CG/2026-27/004", "PRJ-1002", "usr-client-2", "Final Milestone — QA Sign-Off & Production Launch (33.33%)", 50000, "2026-12-22", "Pending")
      ],
      leads: [
        {
          id: "LEAD-301",
          name: "Siddharth Kulkarni",
          email: "sid@kulkarnibuilders.in",
          phone: "+91 98230 11223",
          packageName: "Business Growth (₹65,000 + GST)",
          message: "Need a real-estate project portal with interactive floor plans, RERA disclosures, and CRM lead sync.",
          createdAt: "2026-12-10",
          status: "New",
          note: "Follow up on Monday morning with real-estate portfolio deck."
        }
      ],
      auditLog: [
        { time: "12 Dec 2026, 05:40 PM IST", actor: "Vikramaditya Rao", action: "Updated PRJ-1001 to Stage 3 (72%)" },
        { time: "18 Nov 2026, 02:15 PM IST", actor: "Meera Nair", action: "Paid Invoice CG/2026-27/003 (₹1,18,000 via Card)" },
        { time: "12 Nov 2026, 11:05 AM IST", actor: "Arjun Verma", action: "Paid Invoice CG/2026-27/001 (₹38,350 via UPI)" }
      ]
    };
  }

  function loadDB() {
    try {
      const raw = storage.get(DB_KEY, false);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.projects) && Array.isArray(parsed.invoices)) {
          if (!parsed.settings) parsed.settings = Object.assign({}, DEFAULT_COMPANY);
          if (!Array.isArray(parsed.team)) parsed.team = getSeedDB().team;
          if (!Array.isArray(parsed.auditLog)) parsed.auditLog = [];
          if (!Array.isArray(parsed.leads)) parsed.leads = [];
          if (!parsed.meta) parsed.meta = { invoiceSeq: parsed.invoices.length + 1, projectSeq: 1003, leadSeq: 302 };
          return parsed;
        }
      }
    } catch (e) {}
    const seed = getSeedDB();
    saveDB(seed);
    return seed;
  }

  function saveDB(db) {
    storage.set(DB_KEY, JSON.stringify(db), false);
  }

  function resetDB() {
    storage.remove(DB_KEY);
    const seed = getSeedDB();
    saveDB(seed);
    return seed;
  }

  function getCompany(dbInput) {
    const db = dbInput || loadDB();
    return Object.assign({}, DEFAULT_COMPANY, db.settings || {});
  }

  function isInvoiceOverdue(inv) {
    if (!inv || inv.status === "Paid" || !inv.dueDate) return false;
    return inv.dueDate < todayISO();
  }

  function addAudit(db, actor, action) {
    db.auditLog = db.auditLog || [];
    db.auditLog.unshift({ time: nowIST(), actor, action });
    if (db.auditLog.length > 100) db.auditLog.length = 100;
  }

  function getProjectFinancials(db, project) {
    const invs = db.invoices.filter(i => i.projectId === project.id);
    const contractBase = Number(project.baseBudget || 0);
    const contractInclGST = calculateGST(contractBase).grandTotal;
    const billedBase = invs.reduce((s, i) => s + Number(i.baseAmount || 0), 0);
    const billedInclGST = invs.reduce((s, i) => s + Number(i.amount || 0), 0);
    const paidInclGST = invs.filter(i => i.status === "Paid").reduce((s, i) => s + Number(i.amount), 0);
    const dueInclGST = invs.filter(i => i.status !== "Paid").reduce((s, i) => s + Number(i.amount), 0);
    const remainingUnbilledBase = Math.max(0, contractBase - billedBase);
    return {
      contractBase,
      contractInclGST,
      billedBase,
      billedInclGST,
      paidInclGST,
      dueInclGST,
      remainingUnbilledBase
    };
  }

  function nextInvoiceId(db) {
    const seq = db.meta.invoiceSeq || (db.invoices.length + 1);
    db.meta.invoiceSeq = seq + 1;
    return `CG/2026-27/${String(seq).padStart(3, "0")}`;
  }

  function nextProjectId(db) {
    const seq = db.meta.projectSeq || (1001 + db.projects.length);
    db.meta.projectSeq = seq + 1;
    return `PRJ-${seq}`;
  }

  function showToast(message, type) {
    let container = document.getElementById("toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    const el = document.createElement("div");
    el.className = "toast" + (type === "error" ? " error" : "");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3800);
  }

  window.CraftStore = {
    DB_KEY,
    SESSION_KEY,
    ADMIN_INVITE_CODE: DEFAULT_ADMIN_INVITE,
    COMPANY: DEFAULT_COMPANY,
    STAGES,
    PACKAGES,
    storage,
    sha256,
    hashPassword,
    calculateGST,
    formatINR,
    amountToIndianWords,
    todayISO,
    daysUntil,
    nowIST,
    escapeHTML,
    validateEmail,
    normalizeIndianPhone,
    phoneToWhatsAppDigits,
    validateGSTIN,
    checkPasswordStrength,
    downloadFile,
    exportCSV,
    makeInvoice,
    loadDB,
    saveDB,
    resetDB,
    getCompany,
    isInvoiceOverdue,
    addAudit,
    getProjectFinancials,
    nextInvoiceId,
    nextProjectId,
    showToast
  };
})(window);
