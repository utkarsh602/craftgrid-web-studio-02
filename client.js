/* ==========================================================================
   CraftGrid Web Studio — Client Dashboard Controller (v7)
   ========================================================================== */

(function (window) {
  "use strict";

  const S = window.CraftStore;
  const A = window.CraftAuth;

  let currentUser = null;

  function renderDashboard() {
    const db = S.loadDB();
    currentUser = db.users.find(u => u.id === currentUser.id) || currentUser;

    document.getElementById("client-sidebar-user").innerHTML = `
      <strong>${S.escapeHTML(currentUser.name)}</strong>
      <span>${S.escapeHTML(currentUser.company)}</span>
      <span>${S.escapeHTML(currentUser.email)}</span>
      ${currentUser.gstin ? `<span style="color:#a5b4fc;">GSTIN: ${S.escapeHTML(currentUser.gstin)}</span>` : ""}
    `;

    const myProjects = db.projects.filter(p => p.clientId === currentUser.id);
    const myInvoices = db.invoices.filter(i => i.clientId === currentUser.id);

    const avgProgress = myProjects.length
      ? Math.round(myProjects.reduce((sum, p) => sum + Number(p.progress), 0) / myProjects.length)
      : 0;
    const totalPaid = myInvoices.filter(i => i.status === "Paid").reduce((s, i) => s + Number(i.amount), 0);
    const totalPending = myInvoices.filter(i => i.status !== "Paid").reduce((s, i) => s + Number(i.amount), 0);

    document.getElementById("client-kpis").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Active Projects</div>
        <div class="kpi-value text-primary">${myProjects.length}</div>
        <div class="kpi-sub">Synced live with engineering</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Average Completion</div>
        <div class="kpi-value">${avgProgress}%</div>
        <div class="kpi-sub">Across 5 delivery stages</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Paid (Incl. GST)</div>
        <div class="kpi-value text-success">${S.formatINR(totalPaid)}</div>
        <div class="kpi-sub">${myInvoices.filter(i => i.status === "Paid").length} GST invoice(s) settled</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pending Balance (Incl. GST)</div>
        <div class="kpi-value text-warning">${S.formatINR(totalPending)}</div>
        <div class="kpi-sub">${myInvoices.filter(i => i.status !== "Paid").length} invoice(s) awaiting payment</div>
      </div>
    `;

    renderProjects(db, myProjects);
    renderInvoices(db, myInvoices);
    populateProfile();
  }

  function renderProjects(db, myProjects) {
    const container = document.getElementById("client-projects-list");
    if (!myProjects.length) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>Welcome, ${S.escapeHTML(currentUser.name)}!</h3>
          <p class="muted">You haven't submitted a project yet. Submit your requirements to kick off development and receive an instant 50% GST kickoff invoice.</p>
          <button type="button" class="btn btn-primary" onclick="ClientApp.openNewProjectModal()">+ Submit Your First Project</button>
        </div>
      `;
      return;
    }

    container.innerHTML = myProjects.map(p => {
      const fin = S.getProjectFinancials(db, p);
      const stageMeta = S.STAGES[p.stage - 1] || S.STAGES[0];
      const stagesHTML = S.STAGES.map(st => {
        const cls = st.num < p.stage ? "completed" : (st.num === p.stage ? "active" : "");
        return `
          <div class="step-item ${cls}">
            <div class="step-num">${st.num < p.stage ? "✓" : st.num}</div>
            <div>${st.name}</div>
          </div>
        `;
      }).join("");

      const tasks = p.tasks || [];
      const doneTasks = tasks.filter(t => t.done).length;
      const tasksHTML = tasks.length
        ? `
          <div style="margin:14px 0;">
            <strong style="font-size:0.86rem;">Deliverables Checklist (${doneTasks}/${tasks.length} Completed)</strong>
            <div class="task-list">
              ${tasks.map(t => `
                <div class="task-item ${t.done ? "done" : ""}">
                  <span>${t.done ? "✓" : "○"} &nbsp;${S.escapeHTML(t.text)}</span>
                  <span class="status-pill ${t.done ? "status-success" : "status-warning"}">${t.done ? "Done" : "In Progress"}</span>
                </div>
              `).join("")}
            </div>
          </div>
        `
        : "";

      const msgsHTML = (p.messages || []).length
        ? p.messages.map(m => `
            <div class="msg-item ${m.sender === "client" ? "msg-client" : "msg-admin"}">
              <div class="msg-head">
                <span>${S.escapeHTML(m.senderName)}</span>
                <span>${S.escapeHTML(m.time)}</span>
              </div>
              <div>${S.escapeHTML(m.text)}</div>
            </div>
          `).join("")
        : `<p class="muted small">No messages yet. Share inputs, brand assets, or change requests below.</p>`;

      const statusPillCls = p.status === "On Hold" ? "status-warning" : (p.progress >= 100 || p.status === "Completed" ? "status-success" : "status-primary");

      return `
        <article class="project-card">
          <div class="project-card-top">
            <div>
              <h3>${S.escapeHTML(p.title)}</h3>
              <div class="project-meta-chips">
                <span class="chip">ID: ${S.escapeHTML(p.id)}</span>
                <span class="chip">${S.escapeHTML(p.packageName)}</span>
                <span class="chip">Lead: ${S.escapeHTML(p.assignedTo || "CraftGrid Team")}</span>
                <span class="chip">Priority: ${S.escapeHTML(p.priority || "Normal")}</span>
                <span class="chip">Target Launch: ${S.escapeHTML(p.deadline)}</span>
                ${p.referenceUrl ? `<a class="chip" href="${S.escapeHTML(p.referenceUrl)}" target="_blank" rel="noopener">Staging / Ref Link ↗</a>` : ""}
              </div>
            </div>
            <span class="status-pill ${statusPillCls}">
              ${p.status === "On Hold" ? "On Hold" : (p.progress >= 100 ? "Delivered" : `Stage ${p.stage}: ${stageMeta.name}`)} · ${p.progress}%
            </span>
          </div>

          <div class="progress-track light">
            <div class="progress-fill" style="width:${p.progress}%"></div>
          </div>

          <div class="milestone-stepper">${stagesHTML}</div>

          <div class="fin-strip">
            <div><span>Contract (Incl. 18% GST)</span><strong>${S.formatINR(fin.contractInclGST)}</strong></div>
            <div><span>Paid So Far</span><strong style="color:var(--success);">${S.formatINR(fin.paidInclGST)}</strong></div>
            <div><span>Pending Invoice Due</span><strong style="color:var(--warning);">${S.formatINR(fin.dueInclGST)}</strong></div>
            <div><span>Unbilled Remaining</span><strong>${S.formatINR(S.calculateGST(fin.remainingUnbilledBase).grandTotal)}</strong></div>
          </div>

          <div class="dev-note-box">
            <strong>Latest Developer Status Update</strong>
            <div>${S.escapeHTML(p.developerNote)}</div>
          </div>

          ${tasksHTML}

          <div class="muted small"><strong>Submitted Brief:</strong> ${S.escapeHTML(p.brief)}</div>

          <div class="thread-box">
            <h4 style="font-size:0.94rem; margin-bottom:10px;">Client Inputs &amp; Revision Feed</h4>
            <div class="thread-messages">${msgsHTML}</div>
            <form class="thread-form" onsubmit="ClientApp.sendMessage(event, '${p.id}')">
              <input type="text" id="client-msg-${p.id}" required placeholder="Provide an input, revision note, or Google Drive link..." />
              <button type="submit" class="btn btn-primary btn-sm">Send Input</button>
            </form>
          </div>
        </article>
      `;
    }).join("");
  }

  function renderInvoices(db, myInvoices) {
    const tbody = document.getElementById("client-invoices-tbody");
    if (!myInvoices.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:28px;" class="muted">No invoices yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = myInvoices.map(inv => {
      const proj = db.projects.find(p => p.id === inv.projectId);
      const isPaid = inv.status === "Paid";
      const overdue = S.isInvoiceOverdue(inv);
      return `
        <tr>
          <td><strong>${S.escapeHTML(inv.id)}</strong><div class="muted small">SAC ${S.escapeHTML(inv.sacCode || "998314")}</div></td>
          <td>
            <strong>${S.escapeHTML(proj ? proj.title : inv.projectId)}</strong>
            <div class="muted small">${S.escapeHTML(inv.description)}</div>
          </td>
          <td>${S.formatINR(inv.baseAmount)}</td>
          <td>${S.formatINR(inv.gstTotal)}<div class="muted small">9% + 9%</div></td>
          <td><strong>${S.formatINR(inv.amount)}</strong></td>
          <td>
            <span class="status-pill ${isPaid ? "status-success" : (overdue ? "status-danger" : "status-warning")}">
              ${isPaid ? "Paid" : (overdue ? "Overdue" : "Pending")}
            </span>
            <div class="muted small">Due ${S.escapeHTML(inv.dueDate)}</div>
          </td>
          <td>
            ${isPaid
              ? `<button type="button" class="btn btn-outline btn-sm" onclick="ClientApp.openReceipt('${inv.id}')">GST Receipt</button>`
              : `<button type="button" class="btn btn-success btn-sm" onclick="ClientApp.openPayment('${inv.id}')">Pay ${S.formatINR(inv.amount)}</button>`
            }
          </td>
        </tr>
      `;
    }).join("");
  }

  function populateProfile() {
    document.getElementById("prof-name").value = currentUser.name;
    document.getElementById("prof-company").value = currentUser.company;
    document.getElementById("prof-email").value = currentUser.email;
    document.getElementById("prof-phone").value = currentUser.phone;
    document.getElementById("prof-gstin").value = currentUser.gstin || "";
  }

  function switchTab(tab) {
    document.querySelectorAll("[data-client-tab]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.clientTab === tab);
    });
    ["projects", "payments", "profile"].forEach(t => {
      const el = document.getElementById("client-tab-" + t);
      if (el) el.classList.toggle("hidden", t !== tab);
    });
    const titles = {
      projects: ["My Projects & Live Status", "Track 5-stage progress, deliverables checklist, and developer notes."],
      payments: ["GST Invoices & Payments", "Every invoice includes an exact 18% GST breakdown (CGST 9% + SGST 9%)."],
      profile: ["Account & Billing Profile", "Update your business contact details and optional GSTIN for tax invoices."]
    };
    document.getElementById("client-page-title").textContent = titles[tab][0];
    document.getElementById("client-page-subtitle").textContent = titles[tab][1];
  }

  function openNewProjectModal() {
    const d = new Date();
    d.setDate(d.getDate() + 28);
    document.getElementById("np-deadline").value = d.toISOString().split("T")[0];
    updateNewProjectPricePreview();
    document.getElementById("modal-new-project").classList.remove("hidden");
  }

  function updateNewProjectPricePreview() {
    const val = document.getElementById("np-package").value;
    const base = Number(val.split("|")[1] || 0);
    const full = S.calculateGST(base);
    const kickoff = S.calculateGST(Math.round(base * 0.5));
    const box = document.getElementById("np-price-preview");
    if (box) {
      box.innerHTML = `Base: <strong>${S.formatINR(full.base)}</strong> + 18% GST (${S.formatINR(full.gstTotal)}) = <strong>${S.formatINR(full.grandTotal)}</strong> · 50% Kickoff Invoice: <strong>${S.formatINR(kickoff.grandTotal)}</strong>`;
    }
  }

  function handleNewProject(e) {
    e.preventDefault();
    const title = document.getElementById("np-title").value.trim();
    const brief = document.getElementById("np-brief").value.trim();
    if (title.length < 4) return S.showToast("Project title must be at least 4 characters.", "error");
    if (brief.length < 15) return S.showToast("Please describe your requirements in at least 15 characters.", "error");

    const [packageName, baseStr] = document.getElementById("np-package").value.split("|");
    const baseBudget = Number(baseStr);
    const fullGST = S.calculateGST(baseBudget);

    const db = S.loadDB();
    const company = S.getCompany(db);
    const projId = S.nextProjectId(db);
    const project = {
      id: projId,
      clientId: currentUser.id,
      title,
      packageName,
      baseBudget,
      budgetInclGST: fullGST.grandTotal,
      stage: 1,
      progress: 10,
      status: "Active",
      priority: "Normal",
      assignedTo: (db.team && db.team[0]) ? db.team[0].name : "Unassigned",
      deadline: document.getElementById("np-deadline").value,
      referenceUrl: document.getElementById("np-refs").value.trim(),
      brief,
      developerNote: "Project brief received! Our solution architect is preparing your scope document and wireframes.",
      createdAt: S.todayISO(),
      updatedAt: S.nowIST(),
      tasks: [
        { id: "t-" + Date.now() + "-1", text: "Requirements Discovery & Sitemap Sign-Off", done: false },
        { id: "t-" + Date.now() + "-2", text: "UI/UX Wireframes & Mobile Layout", done: false },
        { id: "t-" + Date.now() + "-3", text: "Core Development & Staging Deployment", done: false }
      ],
      messages: [
        {
          sender: "admin",
          senderName: "CraftGrid Onboarding",
          text: `Welcome aboard! Project ${projId} has been queued. Your 50% kickoff GST invoice has been generated under GST Invoices & Payments.`,
          time: S.nowIST()
        }
      ]
    };

    const invId = S.nextInvoiceId(db);
    const inv = S.makeInvoice(
      invId, projId, currentUser.id,
      "Milestone 1 — Project Kickoff & Discovery (50%)",
      Math.round(baseBudget * 0.5),
      S.todayISO(),
      "Pending", "", "", "", company.sacCode
    );

    db.projects.unshift(project);
    db.invoices.unshift(inv);
    S.addAudit(db, currentUser.name, `Submitted project ${projId} & generated invoice ${invId}`);
    S.saveDB(db);

    e.target.reset();
    closeModal("modal-new-project");
    switchTab("projects");
    renderDashboard();
    S.showToast(`Project ${projId} created with exact GST invoice ${invId}!`);
  }

  function sendMessage(e, projectId) {
    e.preventDefault();
    const input = document.getElementById(`client-msg-${projectId}`);
    const text = (input ? input.value : "").trim();
    if (!text) return;
    const db = S.loadDB();
    const proj = db.projects.find(p => p.id === projectId && p.clientId === currentUser.id);
    if (!proj) return;
    proj.messages = proj.messages || [];
    proj.messages.push({ sender: "client", senderName: currentUser.name, text, time: S.nowIST() });
    proj.updatedAt = S.nowIST();
    S.addAudit(db, currentUser.name, `Posted input on ${projectId}`);
    S.saveDB(db);
    renderDashboard();
    S.showToast("Input sent to the engineering team.");
  }

  function openPayment(invoiceId) {
    const db = S.loadDB();
    const inv = db.invoices.find(i => i.id === invoiceId && i.clientId === currentUser.id);
    if (!inv) return;
    const proj = db.projects.find(p => p.id === inv.projectId);
    document.getElementById("pay-invoice-id").value = inv.id;
    document.getElementById("payment-invoice-summary").innerHTML = `
      <div class="receipt-row"><span>Invoice #</span><strong>${S.escapeHTML(inv.id)}</strong></div>
      <div class="receipt-row"><span>Project</span><strong>${S.escapeHTML(proj ? proj.title : inv.projectId)}</strong></div>
      <div class="receipt-row"><span>Base Amount</span><span>${S.formatINR(inv.baseAmount)}</span></div>
      <div class="receipt-row"><span>CGST (9%) + SGST (9%)</span><span>${S.formatINR(inv.cgst)} + ${S.formatINR(inv.sgst)}</span></div>
      <div class="receipt-row grand"><span>Payable Total</span><span style="color:var(--primary);">${S.formatINR(inv.amount)}</span></div>
    `;
    document.getElementById("modal-payment").classList.remove("hidden");
  }

  function togglePayFields() {
    const checked = document.querySelector('input[name="payMethod"]:checked');
    const method = checked ? checked.value : "UPI";
    document.getElementById("pay-upi-fields").classList.toggle("hidden", method !== "UPI");
    document.getElementById("pay-card-fields").classList.toggle("hidden", method !== "Card");
  }

  function handlePayment(e) {
    e.preventDefault();
    const invId = document.getElementById("pay-invoice-id").value;
    const method = (document.querySelector('input[name="payMethod"]:checked') || {}).value || "UPI";
    if (method === "UPI") {
      const upi = document.getElementById("pay-upi-id").value.trim();
      if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi)) {
        return S.showToast("Enter a valid UPI ID (e.g., name@okicici or mobile@ybl).", "error");
      }
    } else {
      const cardNum = document.getElementById("pay-card-num").value.replace(/\D/g, "");
      if (cardNum.length < 12) return S.showToast("Enter at least 12 digits for demo card number.", "error");
    }

    const db = S.loadDB();
    const inv = db.invoices.find(i => i.id === invId && i.clientId === currentUser.id);
    if (!inv) return;
    inv.status = "Paid";
    inv.paidAt = S.todayISO();
    inv.method = method;
    inv.txnRef = (method === "UPI" ? "UPI" : "CRD") + Date.now().toString().slice(-10);
    S.addAudit(db, currentUser.name, `Paid ${inv.id} (${S.formatINR(inv.amount)} via ${method})`);
    S.saveDB(db);
    closeModal("modal-payment");
    renderDashboard();
    S.showToast(`Payment confirmed! Ref: ${inv.txnRef}`);
  }

  function openReceipt(invoiceId) {
    const db = S.loadDB();
    const inv = db.invoices.find(i => i.id === invoiceId);
    if (!inv) return;
    const proj = db.projects.find(p => p.id === inv.projectId);
    const client = db.users.find(u => u.id === inv.clientId);
    const c = S.getCompany(db);

    document.getElementById("receipt-content").innerHTML = `
      <div class="receipt-header">
        <div>
          <h3 style="margin-bottom:2px;">${S.escapeHTML(c.legalName)}</h3>
          <div class="muted small">${S.escapeHTML(c.address)}</div>
          <div class="muted small">GSTIN: <strong>${S.escapeHTML(c.gstin)}</strong> · State: ${S.escapeHTML(c.state)}</div>
        </div>
        <div style="text-align:right;">
          <span class="status-pill status-success">TAX INVOICE / PAID</span>
          <div class="small" style="margin-top:6px;"><strong>${S.escapeHTML(inv.id)}</strong></div>
          <div class="muted small">Date: ${S.escapeHTML(inv.paidAt || S.todayISO())}</div>
        </div>
      </div>
      <div class="receipt-grid">
        <div>
          <div class="muted small">BILLED TO</div>
          <strong>${S.escapeHTML(client ? client.name : "-")}</strong>
          <div class="small">${S.escapeHTML(client ? client.company : "")}</div>
          <div class="muted small">${S.escapeHTML(client ? client.email : "")} · ${S.escapeHTML(client ? client.phone : "")}</div>
          ${client && client.gstin ? `<div class="small">Buyer GSTIN: <strong>${S.escapeHTML(client.gstin)}</strong></div>` : ""}
        </div>
        <div>
          <div class="muted small">PAYMENT DETAILS</div>
          <div class="small">Mode: <strong>${S.escapeHTML(inv.method || "Online")}</strong></div>
          <div class="small">Txn Ref: <strong>${S.escapeHTML(inv.txnRef || "CONFIRMED")}</strong></div>
          <div class="small">SAC Code: <strong>${S.escapeHTML(inv.sacCode || c.sacCode)}</strong></div>
        </div>
      </div>
      <div class="receipt-row"><span>Project</span><strong>${S.escapeHTML(proj ? proj.title : inv.projectId)}</strong></div>
      <div class="receipt-row"><span>Milestone Description</span><span>${S.escapeHTML(inv.description)}</span></div>
      <div class="receipt-row"><span>Taxable Value (Base Amount)</span><span>${S.formatINR(inv.baseAmount)}</span></div>
      <div class="receipt-row"><span>CGST @ 9%</span><span>${S.formatINR(inv.cgst)}</span></div>
      <div class="receipt-row"><span>SGST @ 9%</span><span>${S.formatINR(inv.sgst)}</span></div>
      <div class="receipt-row grand"><span>Grand Total Paid</span><span style="color:var(--success);">${S.formatINR(inv.amount)}</span></div>
      <div class="muted small" style="margin-top:10px;"><strong>Amount in Words:</strong> ${S.escapeHTML(S.amountToIndianWords(inv.amount))}</div>
    `;
    document.getElementById("modal-receipt").classList.remove("hidden");
  }

  function handleProfileUpdate(e) {
    e.preventDefault();
    const name = document.getElementById("prof-name").value.trim();
    const company = document.getElementById("prof-company").value.trim();
    const phoneNorm = S.normalizeIndianPhone(document.getElementById("prof-phone").value.trim());
    const gstin = document.getElementById("prof-gstin").value.trim().toUpperCase();

    if (name.length < 2) return S.showToast("Name must be at least 2 characters.", "error");
    if (!phoneNorm) return S.showToast("Enter a valid 10-digit Indian phone number.", "error");
    if (!S.validateGSTIN(gstin)) return S.showToast("Invalid 15-character GSTIN format (e.g., 36AABCV8821M1Z2).", "error");

    const db = S.loadDB();
    const user = db.users.find(u => u.id === currentUser.id);
    if (!user) return;
    user.name = name;
    user.company = company || user.company;
    user.phone = phoneNorm;
    user.gstin = gstin;
    S.addAudit(db, user.name, "Updated billing profile details");
    S.saveDB(db);
    currentUser = user;
    renderDashboard();
    S.showToast("Billing profile updated.");
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  }

  document.addEventListener("DOMContentLoaded", function () {
    currentUser = A.requireRole("client");
    if (!currentUser) return;

    document.getElementById("new-project-form").addEventListener("submit", handleNewProject);
    document.getElementById("np-package").addEventListener("change", updateNewProjectPricePreview);
    document.getElementById("payment-form").addEventListener("submit", handlePayment);
    document.getElementById("client-profile-form").addEventListener("submit", handleProfileUpdate);

    document.querySelectorAll(".modal-backdrop").forEach(b => {
      b.addEventListener("click", e => { if (e.target === b) b.classList.add("hidden"); });
    });

    window.addEventListener("storage", e => { if (e.key === S.DB_KEY) renderDashboard(); });
    renderDashboard();
  });

  window.ClientApp = {
    switchTab,
    openNewProjectModal,
    sendMessage,
    openPayment,
    togglePayFields,
    openReceipt,
    closeModal
  };
})(window);
