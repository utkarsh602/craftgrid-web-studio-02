/* ==========================================================================
   CraftGrid Web Studio — Full-Featured Admin Console Controller (v7)
   ========================================================================== */

(function (window) {
  "use strict";

  const S = window.CraftStore;
  const A = window.CraftAuth;

  let currentUser = null;
  let selectedProjectId = null;

  function renderDashboard() {
    const db = S.loadDB();
    currentUser = db.users.find(u => u.id === currentUser.id) || currentUser;

    document.getElementById("admin-sidebar-user").innerHTML = `
      <strong>${S.escapeHTML(currentUser.name)}</strong>
      <span>Agency Administrator</span>
      <span>${S.escapeHTML(currentUser.email)}</span>
    `;

    const clients = db.users.filter(u => u.role === "client");
    const unpaidInvoices = db.invoices.filter(i => i.status !== "Paid");
    const overdueInvoices = unpaidInvoices.filter(S.isInvoiceOverdue);
    const revenuePaid = db.invoices.filter(i => i.status === "Paid").reduce((s, i) => s + Number(i.amount), 0);
    const gstCollected = db.invoices.filter(i => i.status === "Paid").reduce((s, i) => s + Number(i.gstTotal || 0), 0);
    const pendingTotal = unpaidInvoices.reduce((s, i) => s + Number(i.amount), 0);
    const newLeads = db.leads.filter(l => l.status === "New").length;

    // Sidebar badges
    const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setText("nav-count-projects", db.projects.length);
    setText("nav-count-unpaid", unpaidInvoices.length);
    setText("nav-count-clients", clients.length);
    setText("nav-count-leads", newLeads);

    // KPI Cards
    document.getElementById("admin-kpis").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Revenue Collected</div>
        <div class="kpi-value text-success">${S.formatINR(revenuePaid)}</div>
        <div class="kpi-sub">Incl. ${S.formatINR(gstCollected)} GST collected</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pending Receivables</div>
        <div class="kpi-value text-warning">${S.formatINR(pendingTotal)}</div>
        <div class="kpi-sub">${unpaidInvoices.length} unpaid (${overdueInvoices.length} overdue)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Active Projects</div>
        <div class="kpi-value text-primary">${db.projects.length}</div>
        <div class="kpi-sub">${clients.length} client(s) · ${(db.team || []).length} team member(s)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Public Leads</div>
        <div class="kpi-value">${db.leads.length}</div>
        <div class="kpi-sub">${newLeads} new · ${db.leads.filter(l => l.status === "Converted").length} converted</div>
      </div>
    `;

    renderOverview(db);
    renderWorkManager(db);
    renderBilling(db);
    renderClients(db);
    renderLeads(db);
    renderSettings(db);
    renderAuditLog(db);
  }

  /* ---------- TAB 1: OVERVIEW & ANALYTICS ---------- */
  function renderOverview(db) {
    const totalProjects = db.projects.length || 1;
    document.getElementById("analytics-stage-bars").innerHTML = S.STAGES.map(st => {
      const count = db.projects.filter(p => p.stage === st.num).length;
      const pct = Math.round((count / totalProjects) * 100);
      return `
        <div>
          <div class="bar-row-head">
            <span>Stage ${st.num}: ${st.name}</span>
            <span>${count} project(s) (${pct}%)</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join("");

    const paidAmt = db.invoices.filter(i => i.status === "Paid").reduce((s, i) => s + Number(i.amount), 0);
    const overdueAmt = db.invoices.filter(S.isInvoiceOverdue).reduce((s, i) => s + Number(i.amount), 0);
    const upcomingAmt = db.invoices.filter(i => i.status !== "Paid" && !S.isInvoiceOverdue(i)).reduce((s, i) => s + Number(i.amount), 0);
    const grandTotal = (paidAmt + overdueAmt + upcomingAmt) || 1;

    document.getElementById("analytics-revenue-bars").innerHTML = `
      <div>
        <div class="bar-row-head"><span>Collected (Paid Incl. GST)</span><strong style="color:var(--success);">${S.formatINR(paidAmt)} (${Math.round(paidAmt / grandTotal * 100)}%)</strong></div>
        <div class="bar-track"><div class="bar-fill green" style="width:${Math.round(paidAmt / grandTotal * 100)}%"></div></div>
      </div>
      <div>
        <div class="bar-row-head"><span>Pending (Not Yet Due)</span><strong style="color:var(--warning);">${S.formatINR(upcomingAmt)} (${Math.round(upcomingAmt / grandTotal * 100)}%)</strong></div>
        <div class="bar-track"><div class="bar-fill amber" style="width:${Math.round(upcomingAmt / grandTotal * 100)}%"></div></div>
      </div>
      <div>
        <div class="bar-row-head"><span>Overdue Receivables</span><strong style="color:var(--danger);">${S.formatINR(overdueAmt)} (${Math.round(overdueAmt / grandTotal * 100)}%)</strong></div>
        <div class="bar-track"><div class="bar-fill red" style="width:${Math.round(overdueAmt / grandTotal * 100)}%"></div></div>
      </div>
    `;

    // Alerts: Overdue Invoices & Upcoming Deadlines
    const alerts = [];
    db.invoices.filter(S.isInvoiceOverdue).forEach(inv => {
      const client = db.users.find(u => u.id === inv.clientId);
      alerts.push(`
        <div class="alert-item urgent">
          <div>
            <strong style="color:var(--danger);">Overdue Invoice ${S.escapeHTML(inv.id)}</strong>
            <div class="muted small">${S.escapeHTML(client ? client.name : "-")} · ${S.formatINR(inv.amount)} · Due ${S.escapeHTML(inv.dueDate)}</div>
          </div>
          <div class="action-group">
            <button type="button" class="btn btn-whatsapp btn-sm" onclick="AdminApp.sendWhatsAppReminder('${inv.id}')">WhatsApp</button>
            <button type="button" class="btn btn-success btn-sm" onclick="AdminApp.openRecordPayment('${inv.id}')">Record Payment</button>
          </div>
        </div>
      `);
    });

    db.projects.filter(p => p.status !== "Completed" && p.progress < 100).forEach(p => {
      const days = S.daysUntil(p.deadline);
      if (days !== null && days <= 14) {
        alerts.push(`
          <div class="alert-item ${days < 0 ? "urgent" : "warn"}">
            <div>
              <strong>${days < 0 ? "Deadline Passed" : `Launching in ${days} day(s)`} — ${S.escapeHTML(p.title)}</strong>
              <div class="muted small">${S.escapeHTML(p.id)} · Stage ${p.stage}/5 (${p.progress}%) · Lead: ${S.escapeHTML(p.assignedTo || "Unassigned")}</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.jumpToProject('${p.id}')">Open Project</button>
          </div>
        `);
      }
    });

    document.getElementById("overview-alerts").innerHTML = alerts.length
      ? alerts.join("")
      : `<div class="alert-success" style="margin:0;">All clear! No overdue invoices or urgent deadline risks right now.</div>`;

    const recentAudit = (db.auditLog || []).slice(0, 5);
    document.getElementById("overview-recent-audit").innerHTML = recentAudit.length
      ? recentAudit.map(l => `<div class="small" style="padding:5px 0; border-bottom:1px solid var(--border);"><strong>${S.escapeHTML(l.actor)}</strong> — ${S.escapeHTML(l.action)} <span class="muted">(${S.escapeHTML(l.time)})</span></div>`).join("")
      : `<p class="muted small">No recent activity yet.</p>`;
  }

  function jumpToProject(projectId) {
    selectedProjectId = projectId;
    switchTab("work");
    renderWorkManager();
  }

  /* ---------- TAB 2: PROJECTS & TASKS MANAGER ---------- */
  function renderWorkManager(dbInput) {
    const db = dbInput || S.loadDB();
    const q = (document.getElementById("admin-project-search")?.value || "").trim().toLowerCase();
    const stageFilter = document.getElementById("admin-project-stage-filter")?.value || "all";
    const prioFilter = document.getElementById("admin-project-priority-filter")?.value || "all";

    const filtered = db.projects.filter(p => {
      const client = db.users.find(u => u.id === p.clientId);
      const hay = `${p.id} ${p.title} ${p.assignedTo || ""} ${client ? client.name + " " + client.company : ""}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (stageFilter !== "all" && String(p.stage) !== stageFilter) return false;
      if (prioFilter !== "all" && (p.priority || "Normal") !== prioFilter) return false;
      return true;
    });

    if (!selectedProjectId || !db.projects.some(p => p.id === selectedProjectId)) {
      selectedProjectId = (filtered[0] && filtered[0].id) || (db.projects[0] && db.projects[0].id) || null;
    }

    const listEl = document.getElementById("admin-projects-sidebar");
    if (!filtered.length) {
      listEl.innerHTML = `<p class="muted small">No projects match the current filter.</p>`;
    } else {
      listEl.innerHTML = filtered.map(p => {
        const client = db.users.find(u => u.id === p.clientId);
        const pBadge = p.priority === "Urgent" ? "status-danger" : (p.priority === "High" ? "status-warning" : "status-primary");
        return `
          <div class="admin-proj-item ${p.id === selectedProjectId ? "selected" : ""}" onclick="AdminApp.selectProject('${p.id}')">
            <div style="display:flex; justify-content:space-between; gap:6px; align-items:flex-start;">
              <strong>${S.escapeHTML(p.title)}</strong>
              <span class="status-pill ${pBadge}" style="font-size:0.68rem;">${S.escapeHTML(p.priority || "Normal")}</span>
            </div>
            <small>${S.escapeHTML(client ? `${client.name} · ${client.company}` : "Unknown")}</small>
            <small>Lead: ${S.escapeHTML(p.assignedTo || "Unassigned")}</small>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px;">
              <span class="status-pill status-primary">Stage ${p.stage}/5</span>
              <strong style="font-size:0.84rem; color:var(--success);">${p.progress}%</strong>
            </div>
          </div>
        `;
      }).join("");
    }

    const editorEl = document.getElementById("admin-project-editor");
    const proj = db.projects.find(p => p.id === selectedProjectId);
    if (!proj) {
      editorEl.innerHTML = `<div class="empty-state"><h3>No project selected</h3><button type="button" class="btn btn-primary" onclick="AdminApp.openCreateProjectModal()">+ Create First Project</button></div>`;
      return;
    }

    const client = db.users.find(u => u.id === proj.clientId);
    const fin = S.getProjectFinancials(db, proj);
    const stageOptions = S.STAGES.map(st =>
      `<option value="${st.num}" ${proj.stage === st.num ? "selected" : ""}>Stage ${st.num}: ${st.name} (${st.minPct}–${st.maxPct}%)</option>`
    ).join("");

    const teamNames = (db.team || []).map(t => t.name);
    if (proj.assignedTo && !teamNames.includes(proj.assignedTo)) teamNames.unshift(proj.assignedTo);
    const devOptions = `<option value="Unassigned">Unassigned</option>` + teamNames.map(n =>
      `<option value="${S.escapeHTML(n)}" ${proj.assignedTo === n ? "selected" : ""}>${S.escapeHTML(n)}</option>`
    ).join("");

    const tasks = proj.tasks || [];
    const doneCount = tasks.filter(t => t.done).length;
    const tasksHTML = tasks.length
      ? tasks.map(t => `
          <div class="task-item ${t.done ? "done" : ""}">
            <label>
              <input type="checkbox" ${t.done ? "checked" : ""} onchange="AdminApp.toggleTask('${proj.id}', '${t.id}')" />
              <span>${S.escapeHTML(t.text)}</span>
            </label>
            <button type="button" class="btn-icon-del" title="Remove task" onclick="AdminApp.deleteTask('${proj.id}', '${t.id}')">&times;</button>
          </div>
        `).join("")
      : `<p class="muted small">No deliverables added yet. Add checklist items below to share milestone transparency with the client.</p>`;

    const msgsHTML = (proj.messages || []).length
      ? proj.messages.map(m => `
          <div class="msg-item ${m.sender === "client" ? "msg-client" : "msg-admin"}">
            <div class="msg-head">
              <span>${S.escapeHTML(m.senderName)}</span>
              <span>${S.escapeHTML(m.time)}</span>
            </div>
            <div>${S.escapeHTML(m.text)}</div>
          </div>
        `).join("")
      : `<p class="muted small">No client messages yet.</p>`;

    editorEl.innerHTML = `
      <div class="card-header-row" style="border-bottom:1px solid var(--border); padding-bottom:12px;">
        <div>
          <h3>${S.escapeHTML(proj.title)}</h3>
          <div class="muted small">
            ${S.escapeHTML(proj.id)} · Client: <strong>${S.escapeHTML(client ? `${client.name} (${client.company})` : "-")}</strong>
          </div>
        </div>
        <div class="action-group">
          <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.openCreateInvoiceModal('${proj.id}')">+ Raise Bill</button>
          <button type="button" class="btn btn-danger-outline btn-sm" onclick="AdminApp.deleteProject('${proj.id}')">Delete</button>
        </div>
      </div>

      <div class="fin-strip">
        <div><span>Contract (Incl. GST)</span><strong>${S.formatINR(fin.contractInclGST)}</strong></div>
        <div><span>Paid</span><strong style="color:var(--success);">${S.formatINR(fin.paidInclGST)}</strong></div>
        <div><span>Pending Due</span><strong style="color:var(--warning);">${S.formatINR(fin.dueInclGST)}</strong></div>
        <div><span>Unbilled Base</span><strong>${S.formatINR(fin.remainingUnbilledBase)}</strong></div>
      </div>

      <div style="background:#f8fafc; padding:12px 14px; border-radius:10px; margin-bottom:14px; font-size:0.89rem;">
        <strong>Client Brief:</strong> ${S.escapeHTML(proj.brief)}
      </div>

      <form onsubmit="AdminApp.saveProjectUpdate(event, '${proj.id}')">
        <div class="form-row-2">
          <div class="form-group">
            <label for="adm-stage">Workflow Stage</label>
            <select id="adm-stage" onchange="AdminApp.onStageChange(this.value)">${stageOptions}</select>
          </div>
          <div class="form-group">
            <label for="adm-developer">Assigned Developer / Lead</label>
            <select id="adm-developer">${devOptions}</select>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label for="adm-status">Project Status</label>
            <select id="adm-status">
              <option value="Active" ${(proj.status || "Active") === "Active" ? "selected" : ""}>Active</option>
              <option value="On Hold" ${proj.status === "On Hold" ? "selected" : ""}>On Hold</option>
              <option value="Completed" ${proj.status === "Completed" ? "selected" : ""}>Completed</option>
            </select>
          </div>
          <div class="form-group">
            <label for="adm-priority">Priority</label>
            <select id="adm-priority">
              <option value="Normal" ${(proj.priority || "Normal") === "Normal" ? "selected" : ""}>Normal</option>
              <option value="High" ${proj.priority === "High" ? "selected" : ""}>High</option>
              <option value="Urgent" ${proj.priority === "Urgent" ? "selected" : ""}>Urgent</option>
            </select>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label for="adm-deadline">Target Launch Date</label>
            <input type="date" id="adm-deadline" value="${S.escapeHTML(proj.deadline)}" required />
          </div>
          <div class="form-group">
            <label for="adm-url">Staging / Live Preview URL</label>
            <input type="url" id="adm-url" value="${S.escapeHTML(proj.referenceUrl || "")}" placeholder="https://staging.craftgrid.in/..." />
          </div>
        </div>

        <div class="form-group">
          <label for="adm-progress">Completion Progress (Synced Live to Client Portal)</label>
          <div class="range-row">
            <input type="range" id="adm-progress" min="0" max="100" value="${proj.progress}" oninput="document.getElementById('adm-progress-val').textContent = this.value + '%'" />
            <span class="range-badge" id="adm-progress-val">${proj.progress}%</span>
          </div>
        </div>

        <div class="form-group">
          <label for="adm-note">Developer Status Note (Visible to Client)</label>
          <textarea id="adm-note" rows="3" required>${S.escapeHTML(proj.developerNote)}</textarea>
        </div>

        <button type="submit" class="btn btn-primary">Save &amp; Sync Update to Client</button>
      </form>

      <!-- Deliverables Checklist -->
      <div class="thread-box">
        <div class="card-header-row" style="margin-bottom:8px;">
          <h4 style="font-size:0.94rem; margin:0;">Deliverables &amp; Milestone Tasks (${doneCount}/${tasks.length})</h4>
          ${tasks.length ? `<button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.syncProgressFromTasks('${proj.id}')">Auto-Sync % From Tasks</button>` : ""}
        </div>
        <div class="task-list">${tasksHTML}</div>
        <form class="thread-form" onsubmit="AdminApp.addTask(event, '${proj.id}')">
          <input type="text" id="new-task-${proj.id}" required placeholder="Add deliverable (e.g., SSL Setup, SEO Meta Tags, Payment QA)..." />
          <button type="submit" class="btn btn-outline btn-sm">+ Add Task</button>
        </form>
      </div>

      <!-- Client Conversation -->
      <div class="thread-box">
        <h4 style="font-size:0.94rem; margin-bottom:10px;">Client Conversation &amp; Inputs</h4>
        <div class="thread-messages">${msgsHTML}</div>
        <form class="thread-form" onsubmit="AdminApp.sendReply(event, '${proj.id}')">
          <input type="text" id="admin-msg-${proj.id}" required placeholder="Write a status reply or clarification to the client..." />
          <button type="submit" class="btn btn-success btn-sm">Send Reply</button>
        </form>
      </div>
    `;
  }

  function onStageChange(stageNum) {
    const st = S.STAGES[Number(stageNum) - 1];
    const slider = document.getElementById("adm-progress");
    const badge = document.getElementById("adm-progress-val");
    if (st && slider && badge) {
      slider.value = st.defaultPct;
      badge.textContent = st.defaultPct + "%";
    }
  }

  function selectProject(id) {
    selectedProjectId = id;
    renderWorkManager();
  }

  function saveProjectUpdate(e, projectId) {
    e.preventDefault();
    const db = S.loadDB();
    const proj = db.projects.find(p => p.id === projectId);
    if (!proj) return;
    let stage = Number(document.getElementById("adm-stage").value);
    const progress = Number(document.getElementById("adm-progress").value);
    const status = document.getElementById("adm-status").value;
    if (progress === 100 && stage < 5) stage = 5;

    proj.stage = stage;
    proj.progress = progress;
    proj.status = progress === 100 ? "Completed" : status;
    proj.priority = document.getElementById("adm-priority").value;
    proj.assignedTo = document.getElementById("adm-developer").value;
    proj.deadline = document.getElementById("adm-deadline").value;
    proj.referenceUrl = document.getElementById("adm-url").value.trim();
    proj.developerNote = document.getElementById("adm-note").value.trim();
    proj.updatedAt = S.nowIST();

    S.addAudit(db, currentUser.name, `Updated ${proj.id} (${proj.status} · Stage ${stage} · ${progress}% · Lead: ${proj.assignedTo})`);
    S.saveDB(db);
    renderDashboard();
    S.showToast(`Synced ${proj.id} to Client Portal!`);
  }

  function addTask(e, projectId) {
    e.preventDefault();
    const input = document.getElementById(`new-task-${projectId}`);
    const text = (input ? input.value : "").trim();
    if (!text) return;
    const db = S.loadDB();
    const proj = db.projects.find(p => p.id === projectId);
    if (!proj) return;
    proj.tasks = proj.tasks || [];
    proj.tasks.push({ id: "t-" + Date.now(), text, done: false });
    proj.updatedAt = S.nowIST();
    S.addAudit(db, currentUser.name, `Added task "${text}" to ${proj.id}`);
    S.saveDB(db);
    renderDashboard();
    S.showToast("Deliverable task added.");
  }

  function toggleTask(projectId, taskId) {
    const db = S.loadDB();
    const proj = db.projects.find(p => p.id === projectId);
    if (!proj || !proj.tasks) return;
    const task = proj.tasks.find(t => t.id === taskId);
    if (!task) return;
    task.done = !task.done;
    proj.updatedAt = S.nowIST();
    S.saveDB(db);
    renderDashboard();
  }

  function deleteTask(projectId, taskId) {
    const db = S.loadDB();
    const proj = db.projects.find(p => p.id === projectId);
    if (!proj || !proj.tasks) return;
    proj.tasks = proj.tasks.filter(t => t.id !== taskId);
    S.saveDB(db);
    renderDashboard();
  }

  function syncProgressFromTasks(projectId) {
    const db = S.loadDB();
    const proj = db.projects.find(p => p.id === projectId);
    if (!proj || !proj.tasks || !proj.tasks.length) return;
    const pct = Math.round((proj.tasks.filter(t => t.done).length / proj.tasks.length) * 100);
    proj.progress = pct;
    const matchingStage = S.STAGES.find(st => pct >= st.minPct && pct <= st.maxPct);
    if (matchingStage) proj.stage = matchingStage.num;
    if (pct === 100) proj.status = "Completed";
    proj.updatedAt = S.nowIST();
    S.addAudit(db, currentUser.name, `Auto-synced ${proj.id} progress to ${pct}% from tasks`);
    S.saveDB(db);
    renderDashboard();
    S.showToast(`Project progress synced to ${pct}%!`);
  }

  function deleteProject(projectId) {
    if (!confirm(`Delete project ${projectId}? Existing paid invoices will remain in accounting records.`)) return;
    const db = S.loadDB();
    db.projects = db.projects.filter(p => p.id !== projectId);
    db.invoices = db.invoices.filter(i => !(i.projectId === projectId && i.status !== "Paid"));
    S.addAudit(db, currentUser.name, `Deleted project ${projectId}`);
    S.saveDB(db);
    selectedProjectId = null;
    renderDashboard();
    S.showToast(`Project ${projectId} deleted.`);
  }

  function openCreateProjectModal() {
    const db = S.loadDB();
    const clients = db.users.filter(u => u.role === "client");
    if (!clients.length) return S.showToast("Please add a client first before creating a project.", "error");

    document.getElementById("acp-client").innerHTML = clients.map(c =>
      `<option value="${c.id}">${S.escapeHTML(c.name)} (${S.escapeHTML(c.company)})</option>`
    ).join("");

    document.getElementById("acp-developer").innerHTML = `<option value="Unassigned">Unassigned</option>` + (db.team || []).map(t =>
      `<option value="${S.escapeHTML(t.name)}">${S.escapeHTML(t.name)} — ${S.escapeHTML(t.role)}</option>`
    ).join("");

    const d = new Date();
    d.setDate(d.getDate() + 28);
    document.getElementById("acp-deadline").value = d.toISOString().split("T")[0];
    document.getElementById("modal-create-project").classList.remove("hidden");
  }

  function syncProjectBudgetFromPkg() {
    const val = document.getElementById("acp-package").value;
    const base = Number(val.split("|")[1] || 50000);
    document.getElementById("acp-base").value = base;
  }

  function handleAdminCreateProject(e) {
    e.preventDefault();
    const db = S.loadDB();
    const company = S.getCompany(db);
    const clientId = document.getElementById("acp-client").value;
    const pkgName = document.getElementById("acp-package").value.split("|")[0];
    const baseBudget = Math.round(Number(document.getElementById("acp-base").value || 0));
    if (baseBudget < 1000) return S.showToast("Base budget must be at least ₹1,000.", "error");

    const projId = S.nextProjectId(db);
    const full = S.calculateGST(baseBudget);
    const project = {
      id: projId,
      clientId,
      title: document.getElementById("acp-title").value.trim(),
      packageName: pkgName,
      baseBudget,
      budgetInclGST: full.grandTotal,
      stage: 1,
      progress: 10,
      status: "Active",
      priority: document.getElementById("acp-priority").value,
      assignedTo: document.getElementById("acp-developer").value,
      deadline: document.getElementById("acp-deadline").value,
      referenceUrl: "",
      brief: document.getElementById("acp-brief").value.trim(),
      developerNote: "Project initiated by Agency Admin. Kickoff checklist prepared.",
      createdAt: S.todayISO(),
      updatedAt: S.nowIST(),
      tasks: [
        { id: "t-" + Date.now() + "-1", text: "Discovery & Scope Sign-Off", done: false },
        { id: "t-" + Date.now() + "-2", text: "UI/UX Wireframes & Prototype", done: false },
        { id: "t-" + Date.now() + "-3", text: "Development & QA Testing", done: false }
      ],
      messages: [
        { sender: "admin", senderName: `${currentUser.name} (Admin)`, text: `Project ${projId} has been set up and assigned to ${document.getElementById("acp-developer").value}.`, time: S.nowIST() }
      ]
    };

    db.projects.unshift(project);
    if (document.getElementById("acp-auto-invoice").checked) {
      const invId = S.nextInvoiceId(db);
      db.invoices.unshift(S.makeInvoice(
        invId, projId, clientId,
        "Milestone 1 — Project Kickoff & Discovery (50%)",
        Math.round(baseBudget * 0.5),
        S.todayISO(),
        "Pending", "", "", "", company.sacCode
      ));
    }

    S.addAudit(db, currentUser.name, `Created project ${projId} (${project.title})`);
    S.saveDB(db);
    e.target.reset();
    closeModal("modal-create-project");
    selectedProjectId = projId;
    switchTab("work");
    renderDashboard();
    S.showToast(`Project ${projId} created!`);
  }

  function sendReply(e, projectId) {
    e.preventDefault();
    const input = document.getElementById(`admin-msg-${projectId}`);
    const text = (input ? input.value : "").trim();
    if (!text) return;
    const db = S.loadDB();
    const proj = db.projects.find(p => p.id === projectId);
    if (!proj) return;
    proj.messages = proj.messages || [];
    proj.messages.push({ sender: "admin", senderName: `${currentUser.name} (Admin)`, text, time: S.nowIST() });
    proj.updatedAt = S.nowIST();
    S.addAudit(db, currentUser.name, `Replied to client on ${proj.id}`);
    S.saveDB(db);
    renderDashboard();
    S.showToast("Reply posted to Client Dashboard.");
  }

  /* ---------- TAB 3: GST BILLING & PAYMENTS ---------- */
  function renderBilling(dbInput) {
    const db = dbInput || S.loadDB();
    const q = (document.getElementById("billing-search")?.value || "").trim().toLowerCase();
    const statusFilter = document.getElementById("billing-status-filter")?.value || "all";

    const filtered = db.invoices.filter(inv => {
      const client = db.users.find(u => u.id === inv.clientId);
      const proj = db.projects.find(p => p.id === inv.projectId);
      const overdue = S.isInvoiceOverdue(inv);
      if (statusFilter === "Paid" && inv.status !== "Paid") return false;
      if (statusFilter === "Pending" && (inv.status === "Paid" || overdue)) return false;
      if (statusFilter === "Overdue" && !overdue) return false;
      const hay = `${inv.id} ${inv.description} ${client ? client.name + " " + client.company : ""} ${proj ? proj.title : ""}`.toLowerCase();
      return !q || hay.includes(q);
    });

    const tbody = document.getElementById("admin-invoices-tbody");
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:24px;" class="muted">No invoices match your filter.</td></tr>`;
      return;
    }
    tbody.innerHTML = filtered.map(inv => {
      const client = db.users.find(u => u.id === inv.clientId);
      const proj = db.projects.find(p => p.id === inv.projectId);
      const isPaid = inv.status === "Paid";
      const overdue = S.isInvoiceOverdue(inv);
      return `
        <tr>
          <td><strong>${S.escapeHTML(inv.id)}</strong><div class="muted small">SAC ${S.escapeHTML(inv.sacCode || "998314")}</div></td>
          <td><strong>${S.escapeHTML(client ? client.name : "-")}</strong><div class="muted small">${S.escapeHTML(client ? client.company : "")}</div></td>
          <td><strong>${S.escapeHTML(proj ? proj.title : inv.projectId)}</strong><div class="muted small">${S.escapeHTML(inv.description)}</div></td>
          <td>${S.formatINR(inv.baseAmount)}</td>
          <td>${S.formatINR(inv.gstTotal)}</td>
          <td><strong>${S.formatINR(inv.amount)}</strong></td>
          <td>
            <span class="status-pill ${isPaid ? "status-success" : (overdue ? "status-danger" : "status-warning")}">
              ${isPaid ? "Paid" : (overdue ? "Overdue" : "Pending")}
            </span>
            <div class="muted small">${isPaid ? "Paid " + S.escapeHTML(inv.paidAt) : "Due " + S.escapeHTML(inv.dueDate)}</div>
          </td>
          <td>
            <div class="action-group">
              ${isPaid
                ? `<button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.openReceipt('${inv.id}')">GST Receipt</button>`
                : `<button type="button" class="btn btn-success btn-sm" onclick="AdminApp.openRecordPayment('${inv.id}')">Record Pay</button>
                   <button type="button" class="btn btn-whatsapp btn-sm" onclick="AdminApp.sendWhatsAppReminder('${inv.id}')">Remind</button>
                   <button type="button" class="btn btn-danger-outline btn-sm" onclick="AdminApp.deleteInvoice('${inv.id}')">Del</button>`
              }
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function openRecordPayment(invoiceId) {
    const db = S.loadDB();
    const inv = db.invoices.find(i => i.id === invoiceId);
    if (!inv) return;
    const client = db.users.find(u => u.id === inv.clientId);
    document.getElementById("rp-invoice-id").value = inv.id;
    document.getElementById("rp-date").value = S.todayISO();
    document.getElementById("rp-ref").value = "UTR" + Date.now().toString().slice(-10);
    document.getElementById("rp-summary").innerHTML = `
      <div class="receipt-row"><span>Invoice #</span><strong>${S.escapeHTML(inv.id)}</strong></div>
      <div class="receipt-row"><span>Client</span><strong>${S.escapeHTML(client ? client.name : "-")}</strong></div>
      <div class="receipt-row grand"><span>Total Payable (Incl. 18% GST)</span><span style="color:var(--success);">${S.formatINR(inv.amount)}</span></div>
    `;
    document.getElementById("modal-record-payment").classList.remove("hidden");
  }

  function handleRecordPayment(e) {
    e.preventDefault();
    const db = S.loadDB();
    const invId = document.getElementById("rp-invoice-id").value;
    const inv = db.invoices.find(i => i.id === invId);
    if (!inv) return;
    inv.status = "Paid";
    inv.paidAt = document.getElementById("rp-date").value || S.todayISO();
    inv.method = document.getElementById("rp-method").value;
    inv.txnRef = document.getElementById("rp-ref").value.trim();
    S.addAudit(db, currentUser.name, `Recorded payment for ${inv.id} (${S.formatINR(inv.amount)} via ${inv.method}, Ref: ${inv.txnRef})`);
    S.saveDB(db);
    closeModal("modal-record-payment");
    renderDashboard();
    S.showToast(`Payment recorded for ${inv.id}!`);
  }

  function sendWhatsAppReminder(invoiceId) {
    const db = S.loadDB();
    const inv = db.invoices.find(i => i.id === invoiceId);
    if (!inv) return;
    const client = db.users.find(u => u.id === inv.clientId);
    const company = S.getCompany(db);
    const digits = S.phoneToWhatsAppDigits(client ? client.phone : "");
    const msg = `Hi ${client ? client.name : "Client"}, friendly reminder from ${company.legalName} regarding Invoice ${inv.id} (${inv.description}) for ${S.formatINR(inv.amount)} (incl. 18% GST), due on ${inv.dueDate}. You can pay via UPI/Card in your Client Portal. Thank you!`;
    const url = `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener");
    S.showToast(`Opened WhatsApp payment reminder for ${inv.id}.`);
  }

  function deleteInvoice(invoiceId) {
    if (!confirm(`Delete pending invoice ${invoiceId}?`)) return;
    const db = S.loadDB();
    db.invoices = db.invoices.filter(i => i.id !== invoiceId);
    S.addAudit(db, currentUser.name, `Deleted unpaid invoice ${invoiceId}`);
    S.saveDB(db);
    renderDashboard();
    S.showToast(`Invoice ${invoiceId} deleted.`);
  }

  function openCreateInvoiceModal(preselectProjectId) {
    const db = S.loadDB();
    if (!db.projects.length) return S.showToast("No projects available to bill.", "error");
    const select = document.getElementById("ci-project");
    select.innerHTML = db.projects.map(p => {
      const client = db.users.find(u => u.id === p.clientId);
      const fin = S.getProjectFinancials(db, p);
      return `<option value="${p.id}" data-remaining="${fin.remainingUnbilledBase}" ${preselectProjectId === p.id ? "selected" : ""}>${S.escapeHTML(p.id)} — ${S.escapeHTML(p.title)} (${S.escapeHTML(client ? client.name : "")}) · Unbilled Base: ${S.formatINR(fin.remainingUnbilledBase)}</option>`;
    }).join("");

    const due = new Date();
    due.setDate(due.getDate() + 10);
    document.getElementById("ci-due").value = due.toISOString().split("T")[0];
    onInvoiceProjectChange();
    document.getElementById("modal-create-invoice").classList.remove("hidden");
  }

  function onInvoiceProjectChange() {
    const select = document.getElementById("ci-project");
    const opt = select.options[select.selectedIndex];
    const rem = opt ? Number(opt.dataset.remaining || 0) : 0;
    if (rem >= 500) document.getElementById("ci-amount").value = rem;
    updateInvoiceGSTPreview();
  }

  function updateInvoiceGSTPreview() {
    const base = Number(document.getElementById("ci-amount").value || 0);
    const g = S.calculateGST(base);
    const box = document.getElementById("ci-gst-preview");
    if (box) {
      box.innerHTML = `Taxable Base: <strong>${S.formatINR(g.base)}</strong> + CGST (9%): <strong>${S.formatINR(g.cgst)}</strong> + SGST (9%): <strong>${S.formatINR(g.sgst)}</strong> = Grand Total: <strong style="color:var(--primary);">${S.formatINR(g.grandTotal)}</strong>`;
    }
  }

  function handleCreateInvoice(e) {
    e.preventDefault();
    const db = S.loadDB();
    const company = S.getCompany(db);
    const projId = document.getElementById("ci-project").value;
    const proj = db.projects.find(p => p.id === projId);
    if (!proj) return;

    const baseAmt = Math.round(Number(document.getElementById("ci-amount").value || 0));
    if (baseAmt < 500) return S.showToast("Base amount must be at least ₹500.", "error");

    const invId = S.nextInvoiceId(db);
    const inv = S.makeInvoice(
      invId, proj.id, proj.clientId,
      document.getElementById("ci-desc").value.trim(),
      baseAmt,
      document.getElementById("ci-due").value,
      "Pending", "", "", "", company.sacCode
    );

    db.invoices.unshift(inv);
    S.addAudit(db, currentUser.name, `Raised GST Invoice ${invId} for ${S.formatINR(inv.amount)}`);
    S.saveDB(db);
    e.target.reset();
    closeModal("modal-create-invoice");
    renderDashboard();
    S.showToast(`Raised ${invId} for ${S.formatINR(inv.amount)} (incl. 18% GST).`);
  }

  /* ---------- TAB 4: CLIENTS CRM ---------- */
  function renderClients(dbInput) {
    const db = dbInput || S.loadDB();
    const q = (document.getElementById("clients-search")?.value || "").trim().toLowerCase();
    const stFilter = document.getElementById("clients-status-filter")?.value || "all";

    const clients = db.users.filter(u => {
      if (u.role !== "client") return false;
      const st = u.status || "Active";
      if (stFilter !== "all" && st !== stFilter) return false;
      const hay = `${u.name} ${u.company} ${u.email} ${u.phone} ${u.gstin || ""}`.toLowerCase();
      return !q || hay.includes(q);
    });

    const tbody = document.getElementById("admin-clients-tbody");
    if (!clients.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px;" class="muted">No matching clients found.</td></tr>`;
      return;
    }
    tbody.innerHTML = clients.map(c => {
      const projCount = db.projects.filter(p => p.clientId === c.id).length;
      const paidSum = db.invoices.filter(i => i.clientId === c.id && i.status === "Paid").reduce((s, i) => s + Number(i.amount), 0);
      const dueSum = db.invoices.filter(i => i.clientId === c.id && i.status !== "Paid").reduce((s, i) => s + Number(i.amount), 0);
      const isSuspended = c.status === "Suspended";
      return `
        <tr>
          <td>
            <strong>${S.escapeHTML(c.name)}</strong>
            <div style="margin-top:4px;"><span class="status-pill ${isSuspended ? "status-danger" : "status-success"}">${isSuspended ? "Suspended" : "Active"}</span></div>
          </td>
          <td>${S.escapeHTML(c.company)}<div class="muted small">${c.gstin ? "GSTIN: " + S.escapeHTML(c.gstin) : "Unregistered / Individual"}</div></td>
          <td>
            <div>${S.escapeHTML(c.email)}</div>
            <div class="muted small">${S.escapeHTML(c.phone)} · Joined ${S.escapeHTML(c.joinedAt)}</div>
          </td>
          <td><span class="status-pill status-primary">${projCount} project(s)</span></td>
          <td>
            <strong style="color:var(--success);">${S.formatINR(paidSum)}</strong>
            <div class="muted small">Due: ${S.formatINR(dueSum)}</div>
          </td>
          <td>
            <div class="action-group">
              <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.openEditClientModal('${c.id}')">Edit / PW</button>
              <button type="button" class="btn ${isSuspended ? "btn-success" : "btn-danger-outline"} btn-sm" onclick="AdminApp.toggleClientStatus('${c.id}')">
                ${isSuspended ? "Activate" : "Suspend"}
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function openAddClientModal() {
    document.getElementById("cf-modal-title").textContent = "Add New Client Account";
    document.getElementById("cf-id").value = "";
    document.getElementById("admin-client-form").reset();
    document.getElementById("cf-email").disabled = false;
    document.getElementById("cf-password").value = "Client@123";
    document.getElementById("modal-client-form").classList.remove("hidden");
  }

  function openEditClientModal(userId) {
    const db = S.loadDB();
    const c = db.users.find(u => u.id === userId);
    if (!c) return;
    document.getElementById("cf-modal-title").textContent = "Edit Client & Reset Password";
    document.getElementById("cf-id").value = c.id;
    document.getElementById("cf-name").value = c.name;
    document.getElementById("cf-company").value = c.company;
    document.getElementById("cf-email").value = c.email;
    document.getElementById("cf-email").disabled = true;
    document.getElementById("cf-phone").value = c.phone;
    document.getElementById("cf-gstin").value = c.gstin || "";
    document.getElementById("cf-password").value = "";
    document.getElementById("modal-client-form").classList.remove("hidden");
  }

  function handleAdminClientSubmit(e) {
    e.preventDefault();
    const db = S.loadDB();
    const id = document.getElementById("cf-id").value;
    const name = document.getElementById("cf-name").value.trim();
    const company = document.getElementById("cf-company").value.trim();
    const email = document.getElementById("cf-email").value.trim().toLowerCase();
    const phoneNorm = S.normalizeIndianPhone(document.getElementById("cf-phone").value.trim());
    const gstin = document.getElementById("cf-gstin").value.trim().toUpperCase();
    const password = document.getElementById("cf-password").value.trim();

    if (name.length < 2 || company.length < 2) return S.showToast("Enter valid name and company.", "error");
    if (!phoneNorm) return S.showToast("Enter a valid 10-digit Indian phone number.", "error");
    if (!S.validateGSTIN(gstin)) return S.showToast("Invalid 15-character GSTIN format.", "error");

    if (id) {
      const user = db.users.find(u => u.id === id);
      if (!user) return;
      user.name = name;
      user.company = company;
      user.phone = phoneNorm;
      user.gstin = gstin;
      if (password) {
        if (!S.checkPasswordStrength(password).valid) return S.showToast("New password needs 8+ chars with upper, lower & number.", "error");
        const salt = "cg_s_" + Date.now();
        user.salt = salt;
        user.passwordHash = S.hashPassword(password, salt);
      }
      S.addAudit(db, currentUser.name, `Updated client profile for ${user.email}${password ? " (password reset)" : ""}`);
      S.saveDB(db);
      closeModal("modal-client-form");
      renderDashboard();
      S.showToast("Client account updated.");
    } else {
      if (!S.validateEmail(email)) return S.showToast("Enter a valid email address.", "error");
      if (db.users.some(u => u.email.toLowerCase() === email)) return S.showToast("Email already exists.", "error");
      if (!S.checkPasswordStrength(password).valid) return S.showToast("Initial password needs 8+ chars with upper, lower & number.", "error");
      const salt = "cg_s_" + Date.now() + "_" + Math.floor(Math.random() * 999);
      db.users.push({
        id: "usr-client-" + Date.now(),
        name,
        company,
        email,
        phone: phoneNorm,
        gstin,
        role: "client",
        status: "Active",
        salt,
        passwordHash: S.hashPassword(password, salt),
        joinedAt: S.todayISO()
      });
      S.addAudit(db, currentUser.name, `Onboarded new client ${name} (${email})`);
      S.saveDB(db);
      closeModal("modal-client-form");
      renderDashboard();
      S.showToast(`Client ${name} added! Login password: ${password}`);
    }
  }

  function toggleClientStatus(userId) {
    const db = S.loadDB();
    const user = db.users.find(u => u.id === userId);
    if (!user) return;
    user.status = user.status === "Suspended" ? "Active" : "Suspended";
    S.addAudit(db, currentUser.name, `${user.status === "Suspended" ? "Suspended" : "Activated"} client account ${user.email}`);
    S.saveDB(db);
    renderDashboard();
    S.showToast(`${user.name} is now ${user.status}.`);
  }

  /* ---------- TAB 5: PUBLIC LEADS INBOX & CONVERSION ---------- */
  function renderLeads(dbInput) {
    const db = dbInput || S.loadDB();
    const q = (document.getElementById("leads-search")?.value || "").trim().toLowerCase();
    const stFilter = document.getElementById("leads-status-filter")?.value || "all";

    const leads = db.leads.filter(l => {
      if (stFilter !== "all" && l.status !== stFilter) return false;
      const hay = `${l.id} ${l.name} ${l.email} ${l.phone} ${l.packageName} ${l.message}`.toLowerCase();
      return !q || hay.includes(q);
    });

    const tbody = document.getElementById("admin-leads-tbody");
    if (!leads.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:24px;" class="muted">No leads match your filter.</td></tr>`;
      return;
    }
    tbody.innerHTML = leads.map(l => {
      const pill = l.status === "Converted" ? "status-success" : (l.status === "Contacted" ? "status-primary" : "status-warning");
      return `
        <tr>
          <td>
            <strong>${S.escapeHTML(l.name)}</strong>
            <div class="muted small">${S.escapeHTML(l.email)}</div>
            <div class="muted small">${S.escapeHTML(l.phone)} · ${S.escapeHTML(l.createdAt)}</div>
          </td>
          <td style="max-width:280px;">
            <strong>${S.escapeHTML(l.packageName)}</strong>
            <div class="muted small">${S.escapeHTML(l.message)}</div>
          </td>
          <td style="min-width:190px;">
            <input type="text" value="${S.escapeHTML(l.note || "")}" placeholder="Add follow-up note..." style="width:100%; padding:6px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem;" onblur="AdminApp.saveLeadNote('${l.id}', this.value)" />
          </td>
          <td>
            <span class="status-pill ${pill}" style="margin-bottom:6px;">${S.escapeHTML(l.status)}</span><br/>
            <select class="btn btn-outline btn-sm" onchange="AdminApp.updateLeadStatus('${l.id}', this.value)">
              <option value="New" ${l.status === "New" ? "selected" : ""}>New</option>
              <option value="Contacted" ${l.status === "Contacted" ? "selected" : ""}>Contacted</option>
              <option value="Converted" ${l.status === "Converted" ? "selected" : ""}>Converted</option>
            </select>
          </td>
          <td>
            <div class="action-group">
              ${l.status !== "Converted" ? `<button type="button" class="btn btn-success btn-sm" onclick="AdminApp.openConvertLeadModal('${l.id}')">Convert → Project</button>` : ""}
              <button type="button" class="btn btn-danger-outline btn-sm" onclick="AdminApp.deleteLead('${l.id}')">Del</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function saveLeadNote(leadId, note) {
    const db = S.loadDB();
    const lead = db.leads.find(l => l.id === leadId);
    if (!lead || lead.note === note) return;
    lead.note = note.trim();
    S.saveDB(db);
    S.showToast(`Follow-up note saved on ${leadId}.`);
  }

  function updateLeadStatus(leadId, status) {
    const db = S.loadDB();
    const lead = db.leads.find(l => l.id === leadId);
    if (!lead) return;
    lead.status = status;
    S.addAudit(db, currentUser.name, `Marked lead ${leadId} as ${status}`);
    S.saveDB(db);
    renderDashboard();
    S.showToast(`Lead ${leadId} updated to ${status}.`);
  }

  function deleteLead(leadId) {
    if (!confirm(`Delete lead ${leadId}?`)) return;
    const db = S.loadDB();
    db.leads = db.leads.filter(l => l.id !== leadId);
    S.addAudit(db, currentUser.name, `Deleted lead ${leadId}`);
    S.saveDB(db);
    renderDashboard();
    S.showToast(`Lead ${leadId} removed.`);
  }

  function openConvertLeadModal(leadId) {
    const db = S.loadDB();
    const lead = db.leads.find(l => l.id === leadId);
    if (!lead) return;
    document.getElementById("cl-lead-id").value = lead.id;
    document.getElementById("cl-lead-banner").innerHTML = `Converting <strong>${S.escapeHTML(lead.name)}</strong> (${S.escapeHTML(lead.email)} · ${S.escapeHTML(lead.phone)})`;
    document.getElementById("cl-company").value = lead.name.split(" ")[0] + " Enterprises";
    document.getElementById("cl-title").value = `${lead.name.split(" ")[0]} — Website Build`;
    let base = 65000;
    if (/25,000|Starter/i.test(lead.packageName)) base = 25000;
    else if (/1,50,000|Enterprise/i.test(lead.packageName)) base = 150000;
    document.getElementById("cl-base").value = base;
    const d = new Date();
    d.setDate(d.getDate() + 30);
    document.getElementById("cl-deadline").value = d.toISOString().split("T")[0];
    document.getElementById("modal-convert-lead").classList.remove("hidden");
  }

  function handleConvertLead(e) {
    e.preventDefault();
    const db = S.loadDB();
    const companySettings = S.getCompany(db);
    const leadId = document.getElementById("cl-lead-id").value;
    const lead = db.leads.find(l => l.id === leadId);
    if (!lead) return;

    const clientCompany = document.getElementById("cl-company").value.trim();
    const tempPw = document.getElementById("cl-temp-pw").value.trim();
    if (!S.checkPasswordStrength(tempPw).valid) return S.showToast("Temp password needs 8+ chars with upper, lower & number.", "error");

    // Reuse existing client or create new one
    let client = db.users.find(u => u.email.toLowerCase() === lead.email.toLowerCase());
    if (!client) {
      const salt = "cg_s_" + Date.now();
      client = {
        id: "usr-client-" + Date.now(),
        name: lead.name,
        company: clientCompany,
        email: lead.email.toLowerCase(),
        phone: lead.phone,
        gstin: "",
        role: "client",
        status: "Active",
        salt,
        passwordHash: S.hashPassword(tempPw, salt),
        joinedAt: S.todayISO()
      };
      db.users.push(client);
    }

    const baseBudget = Math.round(Number(document.getElementById("cl-base").value || 65000));
    const projId = S.nextProjectId(db);
    const proj = {
      id: projId,
      clientId: client.id,
      title: document.getElementById("cl-title").value.trim(),
      packageName: lead.packageName.split("(")[0].trim() || "Custom Scope",
      baseBudget,
      budgetInclGST: S.calculateGST(baseBudget).grandTotal,
      stage: 1,
      progress: 10,
      status: "Active",
      priority: "High",
      assignedTo: (db.team && db.team[0]) ? db.team[0].name : "Unassigned",
      deadline: document.getElementById("cl-deadline").value,
      referenceUrl: "",
      brief: lead.message,
      developerNote: "Converted from website inquiry. Discovery kickoff initiated.",
      createdAt: S.todayISO(),
      updatedAt: S.nowIST(),
      tasks: [
        { id: "t-" + Date.now() + "-1", text: "Discovery Call & Finalize Sitemap", done: false },
        { id: "t-" + Date.now() + "-2", text: "UI/UX Design Mockups", done: false }
      ],
      messages: [
        { sender: "admin", senderName: `${currentUser.name} (Admin)`, text: `Welcome ${client.name}! Your inquiry has been converted to Project ${projId}.`, time: S.nowIST() }
      ]
    };
    db.projects.unshift(proj);

    const invId = S.nextInvoiceId(db);
    db.invoices.unshift(S.makeInvoice(
      invId, projId, client.id,
      "Milestone 1 — Project Kickoff & Discovery (50%)",
      Math.round(baseBudget * 0.5),
      S.todayISO(),
      "Pending", "", "", "", companySettings.sacCode
    ));

    lead.status = "Converted";
    S.addAudit(db, currentUser.name, `Converted lead ${lead.id} → Client ${client.email} + Project ${projId} + Invoice ${invId}`);
    S.saveDB(db);

    closeModal("modal-convert-lead");
    selectedProjectId = projId;
    switchTab("work");
    renderDashboard();
    S.showToast(`Lead converted! Project ${projId} & Invoice ${invId} created.`);
  }

  /* ---------- TAB 6: TEAM & AGENCY SETTINGS ---------- */
  function renderSettings(db) {
    const teamGrid = document.getElementById("admin-team-grid");
    const team = db.team || [];
    teamGrid.innerHTML = team.length
      ? team.map(m => `
          <div class="team-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong>${S.escapeHTML(m.name)}</strong>
              <span class="status-pill ${m.status === "Available" ? "status-success" : "status-warning"}">${S.escapeHTML(m.status)}</span>
            </div>
            <div class="muted small">${S.escapeHTML(m.role)}</div>
            <div class="muted small">${S.escapeHTML(m.email)}</div>
            <div style="margin-top:6px; display:flex; gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.toggleTeamStatus('${m.id}')">Toggle Status</button>
              <button type="button" class="btn btn-danger-outline btn-sm" onclick="AdminApp.removeTeamMember('${m.id}')">Remove</button>
            </div>
          </div>
        `).join("")
      : `<p class="muted small">No team members added yet.</p>`;

    const c = S.getCompany(db);
    document.getElementById("set-legal").value = c.legalName;
    document.getElementById("set-gstin").value = c.gstin;
    document.getElementById("set-address").value = c.address;
    document.getElementById("set-email").value = c.email;
    document.getElementById("set-phone").value = c.phone;
    document.getElementById("set-sac").value = c.sacCode;
    document.getElementById("set-invite").value = c.adminInviteCode || S.ADMIN_INVITE_CODE;
  }

  function handleAddTeamMember(e) {
    e.preventDefault();
    const db = S.loadDB();
    db.team = db.team || [];
    const name = document.getElementById("tm-name").value.trim();
    const role = document.getElementById("tm-role").value.trim();
    const email = document.getElementById("tm-email").value.trim().toLowerCase();
    const status = document.getElementById("tm-status").value;
    if (!S.validateEmail(email)) return S.showToast("Enter a valid team email.", "error");
    db.team.push({ id: "tm-" + Date.now(), name, role, email, status });
    S.addAudit(db, currentUser.name, `Added team member ${name} (${role})`);
    S.saveDB(db);
    e.target.reset();
    renderDashboard();
    S.showToast(`Added ${name} to engineering team.`);
  }

  function toggleTeamStatus(memberId) {
    const db = S.loadDB();
    const m = (db.team || []).find(t => t.id === memberId);
    if (!m) return;
    m.status = m.status === "Available" ? "Busy" : "Available";
    S.saveDB(db);
    renderDashboard();
  }

  function removeTeamMember(memberId) {
    const db = S.loadDB();
    db.team = (db.team || []).filter(t => t.id !== memberId);
    S.saveDB(db);
    renderDashboard();
    S.showToast("Team member removed.");
  }

  function handleSaveSettings(e) {
    e.preventDefault();
    const gstin = document.getElementById("set-gstin").value.trim().toUpperCase();
    if (!S.validateGSTIN(gstin)) return S.showToast("Invalid 15-character Seller GSTIN format.", "error");
    const db = S.loadDB();
    db.settings = Object.assign({}, S.getCompany(db), {
      legalName: document.getElementById("set-legal").value.trim(),
      gstin,
      address: document.getElementById("set-address").value.trim(),
      email: document.getElementById("set-email").value.trim(),
      phone: document.getElementById("set-phone").value.trim(),
      sacCode: document.getElementById("set-sac").value.trim(),
      adminInviteCode: document.getElementById("set-invite").value.trim()
    });
    S.addAudit(db, currentUser.name, "Updated Agency & GST Settings");
    S.saveDB(db);
    renderDashboard();
    S.showToast("Agency & GST settings saved! Applied to invoices & footer.");
  }

  /* ---------- TAB 7: AUDIT LOG & CSV EXPORTS ---------- */
  function renderAuditLog(dbInput) {
    const db = dbInput || S.loadDB();
    const q = (document.getElementById("audit-search")?.value || "").trim().toLowerCase();
    const logs = (db.auditLog || []).filter(l => !q || `${l.actor} ${l.action} ${l.time}`.toLowerCase().includes(q));
    const tbody = document.getElementById("admin-audit-tbody");
    tbody.innerHTML = logs.length
      ? logs.map(entry => `
          <tr>
            <td style="white-space:nowrap;">${S.escapeHTML(entry.time)}</td>
            <td><strong>${S.escapeHTML(entry.actor)}</strong></td>
            <td>${S.escapeHTML(entry.action)}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="3" style="text-align:center;" class="muted">No audit entries match.</td></tr>`;
  }

  function exportInvoicesCSV() {
    const db = S.loadDB();
    const headers = ["Invoice #", "SAC Code", "Project ID", "Client Name", "Company", "Buyer GSTIN", "Description", "Base Amount (INR)", "CGST 9%", "SGST 9%", "Total GST", "Grand Total (INR)", "Due Date", "Status", "Paid Date", "Method", "Txn Ref"];
    const rows = db.invoices.map(inv => {
      const c = db.users.find(u => u.id === inv.clientId) || {};
      return [inv.id, inv.sacCode || "998314", inv.projectId, c.name || "", c.company || "", c.gstin || "", inv.description, inv.baseAmount, inv.cgst, inv.sgst, inv.gstTotal, inv.amount, inv.dueDate, inv.status, inv.paidAt, inv.method, inv.txnRef];
    });
    S.exportCSV(`craftgrid-gst-register-${S.todayISO()}.csv`, headers, rows);
    S.showToast("GST Invoice Register exported as CSV.");
  }

  function exportProjectsCSV() {
    const db = S.loadDB();
    const headers = ["Project ID", "Title", "Client", "Package", "Base Budget", "Budget Incl GST", "Stage", "Progress %", "Status", "Priority", "Lead", "Deadline"];
    const rows = db.projects.map(p => {
      const c = db.users.find(u => u.id === p.clientId) || {};
      return [p.id, p.title, c.name || "", p.packageName, p.baseBudget, p.budgetInclGST, p.stage, p.progress, p.status || "Active", p.priority || "Normal", p.assignedTo || "", p.deadline];
    });
    S.exportCSV(`craftgrid-projects-${S.todayISO()}.csv`, headers, rows);
    S.showToast("Projects report exported as CSV.");
  }

  function exportClientsCSV() {
    const db = S.loadDB();
    const headers = ["Client ID", "Name", "Company", "Email", "Phone", "GSTIN", "Status", "Joined Date"];
    const rows = db.users.filter(u => u.role === "client").map(c => [c.id, c.name, c.company, c.email, c.phone, c.gstin || "", c.status || "Active", c.joinedAt]);
    S.exportCSV(`craftgrid-clients-${S.todayISO()}.csv`, headers, rows);
    S.showToast("Clients CRM exported as CSV.");
  }

  function exportAuditCSV() {
    const db = S.loadDB();
    S.exportCSV(`craftgrid-audit-log-${S.todayISO()}.csv`, ["Timestamp (IST)", "Actor", "Action"], (db.auditLog || []).map(l => [l.time, l.actor, l.action]));
    S.showToast("Security Audit Log exported as CSV.");
  }

  function downloadBackupJSON() {
    const db = S.loadDB();
    S.downloadFile(`craftgrid-backup-${S.todayISO()}.json`, JSON.stringify(db, null, 2), "application/json");
    S.showToast("Full database JSON backup downloaded.");
  }

  function restoreBackupJSON(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.projects) || !Array.isArray(parsed.invoices)) {
          return S.showToast("Invalid CraftGrid backup file format.", "error");
        }
        S.saveDB(parsed);
        selectedProjectId = null;
        renderDashboard();
        S.showToast("Database restored successfully from JSON backup!");
      } catch (err) {
        S.showToast("Failed to parse backup JSON file.", "error");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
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
          <div class="muted small">Paid On: ${S.escapeHTML(inv.paidAt || S.todayISO())}</div>
        </div>
      </div>
      <div class="receipt-row"><span>Client</span><strong>${S.escapeHTML(client ? `${client.name} (${client.company})` : "-")}</strong></div>
      ${client && client.gstin ? `<div class="receipt-row"><span>Buyer GSTIN</span><strong>${S.escapeHTML(client.gstin)}</strong></div>` : ""}
      <div class="receipt-row"><span>Project</span><strong>${S.escapeHTML(proj ? proj.title : inv.projectId)}</strong></div>
      <div class="receipt-row"><span>Description</span><span>${S.escapeHTML(inv.description)}</span></div>
      <div class="receipt-row"><span>Base Amount (SAC ${S.escapeHTML(inv.sacCode || c.sacCode)})</span><span>${S.formatINR(inv.baseAmount)}</span></div>
      <div class="receipt-row"><span>CGST @ 9% + SGST @ 9%</span><span>${S.formatINR(inv.cgst)} + ${S.formatINR(inv.sgst)}</span></div>
      <div class="receipt-row"><span>Payment Mode / Ref</span><span>${S.escapeHTML(inv.method || "Online")} · ${S.escapeHTML(inv.txnRef || "-")}</span></div>
      <div class="receipt-row grand"><span>Grand Total Paid</span><span style="color:var(--success);">${S.formatINR(inv.amount)}</span></div>
      <div class="muted small" style="margin-top:10px;"><strong>Amount in Words:</strong> ${S.escapeHTML(S.amountToIndianWords(inv.amount))}</div>
    `;
    document.getElementById("modal-receipt").classList.remove("hidden");
  }

  function switchTab(tab) {
    document.querySelectorAll("[data-admin-tab]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.adminTab === tab);
    });
    ["overview", "work", "billing", "clients", "leads", "settings", "audit"].forEach(t => {
      const el = document.getElementById("admin-tab-" + t);
      if (el) el.classList.toggle("hidden", t !== tab);
    });
    const titles = {
      overview: ["Agency Overview & Reports", "Real-time financials, overdue alerts, project pipeline, and one-click CSV exports."],
      work: ["Projects, Developers & Deliverables", "Manage stages, progress sliders, task checklists, priorities, and client replies."],
      billing: ["GST Billing & Receivables", "Raise SAC 998314 invoices, record UTR payments, send WhatsApp reminders, and export GST CSV."],
      clients: ["Clients CRM & Account Controls", "Onboard clients, update GSTINs, reset passwords, or suspend/activate accounts."],
      leads: ["Public Website Leads Inbox", "Qualify inquiries, save follow-up notes, and convert leads into active projects in one click."],
      settings: ["Team & Agency Settings", "Manage developers, Seller GSTIN/address, Admin Invite Code, and JSON database backups."],
      audit: ["Security & Activity Audit Log", "Chronological IST trail of logins, registrations, project updates, and billing changes."]
    };
    document.getElementById("admin-page-title").textContent = titles[tab][0];
    document.getElementById("admin-page-subtitle").textContent = titles[tab][1];
  }

  function resetDemoData() {
    if (!confirm("Reset all demo projects, invoices, registrations, leads, team, and settings to factory defaults?")) return;
    S.resetDB();
    selectedProjectId = null;
    renderDashboard();
    S.showToast("Factory demo data restored.");
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  }

  document.addEventListener("DOMContentLoaded", function () {
    currentUser = A.requireRole("admin");
    if (!currentUser) return;

    document.getElementById("admin-create-project-form").addEventListener("submit", handleAdminCreateProject);
    document.getElementById("create-invoice-form").addEventListener("submit", handleCreateInvoice);
    document.getElementById("ci-amount").addEventListener("input", updateInvoiceGSTPreview);
    document.getElementById("record-payment-form").addEventListener("submit", handleRecordPayment);
    document.getElementById("admin-client-form").addEventListener("submit", handleAdminClientSubmit);
    document.getElementById("convert-lead-form").addEventListener("submit", handleConvertLead);
    document.getElementById("add-team-form").addEventListener("submit", handleAddTeamMember);
    document.getElementById("agency-settings-form").addEventListener("submit", handleSaveSettings);

    document.querySelectorAll(".modal-backdrop").forEach(b => {
      b.addEventListener("click", e => { if (e.target === b) b.classList.add("hidden"); });
    });
    window.addEventListener("storage", e => { if (e.key === S.DB_KEY) renderDashboard(); });
    renderDashboard();
  });

  window.AdminApp = {
    switchTab,
    jumpToProject,
    selectProject,
    onStageChange,
    saveProjectUpdate,
    addTask,
    toggleTask,
    deleteTask,
    syncProgressFromTasks,
    deleteProject,
    openCreateProjectModal,
    syncProjectBudgetFromPkg,
    sendReply,
    renderWorkManager,
    renderBilling,
    openRecordPayment,
    sendWhatsAppReminder,
    deleteInvoice,
    openCreateInvoiceModal,
    onInvoiceProjectChange,
    renderClients,
    openAddClientModal,
    openEditClientModal,
    toggleClientStatus,
    renderLeads,
    saveLeadNote,
    updateLeadStatus,
    deleteLead,
    openConvertLeadModal,
    toggleTeamStatus,
    removeTeamMember,
    renderAuditLog,
    exportInvoicesCSV,
    exportProjectsCSV,
    exportClientsCSV,
    exportAuditCSV,
    downloadBackupJSON,
    restoreBackupJSON,
    openReceipt,
    resetDemoData,
    closeModal
  };
})(window);
