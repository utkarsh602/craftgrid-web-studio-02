/* ==========================================================================
   CraftGrid Web Studio — Multi-Page Authentication, Suspension Guard & Shell
   ========================================================================== */

(function (window) {
  "use strict";

  const S = window.CraftStore;
  const LOCKOUT_KEY = "craftgrid_mp_lockout_v7";

  function getSession() {
    const raw = S.storage.get(S.SESSION_KEY, false) || S.storage.get(S.SESSION_KEY, true);
    if (!raw) return null;
    try {
      const sess = JSON.parse(raw);
      if (!sess || !sess.userId || !sess.expiresAt) return null;
      if (Date.now() > sess.expiresAt) {
        clearSession();
        return null;
      }
      const db = S.loadDB();
      const user = db.users.find(u => u.id === sess.userId);
      if (!user || user.status === "Suspended") {
        clearSession();
        return null;
      }
      return { session: sess, user };
    } catch (e) {
      return null;
    }
  }

  function createSession(user, remember) {
    const ttlMs = remember ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const sess = {
      token: S.sha256(user.id + "::" + Date.now() + "::" + Math.random()),
      userId: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
      createdAt: Date.now(),
      expiresAt: Date.now() + ttlMs
    };
    S.storage.remove(S.SESSION_KEY);
    S.storage.set(S.SESSION_KEY, JSON.stringify(sess), !remember);
    return sess;
  }

  function clearSession() {
    S.storage.remove(S.SESSION_KEY);
  }

  function getCurrentUser() {
    const active = getSession();
    return active ? active.user : null;
  }

  function getDashboardUrl(role) {
    return role === "admin" ? "admin-dashboard.html" : "client-dashboard.html";
  }

  function requireRole(expectedRole) {
    const active = getSession();
    if (!active) {
      const currentPage = window.location.pathname.split("/").pop() || getDashboardUrl(expectedRole);
      window.location.replace(`login.html?reason=auth_required&next=${encodeURIComponent(currentPage)}`);
      return null;
    }
    if (expectedRole && active.user.role !== expectedRole) {
      window.location.replace(getDashboardUrl(active.user.role));
      return null;
    }
    return active.user;
  }

  function getLockoutState(email) {
    try {
      const map = JSON.parse(S.storage.get(LOCKOUT_KEY, false) || "{}");
      return map[email] || { count: 0, lockedUntil: 0 };
    } catch (e) {
      return { count: 0, lockedUntil: 0 };
    }
  }

  function recordFailedAttempt(email) {
    try {
      const map = JSON.parse(S.storage.get(LOCKOUT_KEY, false) || "{}");
      const entry = map[email] || { count: 0, lockedUntil: 0 };
      entry.count += 1;
      if (entry.count >= 5) entry.lockedUntil = Date.now() + 30 * 1000;
      map[email] = entry;
      S.storage.set(LOCKOUT_KEY, JSON.stringify(map), false);
      return entry;
    } catch (e) {
      return { count: 1, lockedUntil: 0 };
    }
  }

  function clearFailedAttempts(email) {
    try {
      const map = JSON.parse(S.storage.get(LOCKOUT_KEY, false) || "{}");
      delete map[email];
      S.storage.set(LOCKOUT_KEY, JSON.stringify(map), false);
    } catch (e) {}
  }

  function login(email, password, remember) {
    const db = S.loadDB();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const lock = getLockoutState(cleanEmail);
    if (lock.lockedUntil && Date.now() < lock.lockedUntil) {
      const secs = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
      return { ok: false, error: `Too many failed attempts. Please wait ${secs}s before trying again.` };
    }

    const user = db.users.find(u => u.email.toLowerCase() === cleanEmail);
    if (!user) {
      recordFailedAttempt(cleanEmail);
      return { ok: false, error: `No account registered with "${cleanEmail}". Please register first or use a Demo account.` };
    }
    if (user.status === "Suspended") {
      return { ok: false, error: "This account has been suspended by the Agency Administrator. Please contact support." };
    }

    const expectedHash = S.hashPassword(password, user.salt);
    if (expectedHash !== user.passwordHash) {
      const st = recordFailedAttempt(cleanEmail);
      const remaining = Math.max(0, 5 - st.count);
      return {
        ok: false,
        error: remaining > 0
          ? `Incorrect password. ${remaining} attempt(s) remaining before temporary cooldown.`
          : "Too many failed attempts. Account sign-in paused for 30 seconds."
      };
    }

    clearFailedAttempts(cleanEmail);
    createSession(user, remember);
    S.addAudit(db, user.name, `Signed in (${user.role})`);
    S.saveDB(db);
    return { ok: true, user };
  }

  function demoLogin(role) {
    const db = S.loadDB();
    const targetEmail = role === "admin" ? "admin@craftgrid.in" : "arjun@vermatech.in";
    let user = db.users.find(u => u.email.toLowerCase() === targetEmail);
    if (!user) {
      const fresh = S.resetDB();
      user = fresh.users.find(u => u.email.toLowerCase() === targetEmail);
    }
    if (user.status === "Suspended") {
      user.status = "Active";
      S.saveDB(db);
    }
    clearFailedAttempts(targetEmail);
    createSession(user, true);
    S.addAudit(db, user.name, `Demo sign-in (${user.role})`);
    S.saveDB(db);
    window.location.href = getDashboardUrl(user.role);
  }

  function register(payload) {
    const db = S.loadDB();
    const company = S.getCompany(db);
    const cleanEmail = String(payload.email || "").trim().toLowerCase();
    if (db.users.some(u => u.email.toLowerCase() === cleanEmail)) {
      return { ok: false, field: "email", error: `An account with "${cleanEmail}" already exists. Please login instead.` };
    }

    const role = payload.role === "admin" ? "admin" : "client";
    const expectedInvite = company.adminInviteCode || S.ADMIN_INVITE_CODE;
    if (role === "admin" && String(payload.inviteCode || "").trim() !== expectedInvite) {
      return { ok: false, field: "inviteCode", error: `Invalid Admin Invite Code. Contact agency administrator.` };
    }

    const salt = "cg_s_" + Date.now() + "_" + Math.floor(Math.random() * 9999);
    const newUser = {
      id: `usr-${role}-${Date.now()}`,
      name: payload.name.trim(),
      company: payload.company.trim(),
      email: cleanEmail,
      phone: payload.phone,
      gstin: (payload.gstin || "").trim().toUpperCase(),
      role,
      status: "Active",
      salt,
      passwordHash: S.hashPassword(payload.password, salt),
      joinedAt: S.todayISO()
    };

    db.users.push(newUser);
    S.addAudit(db, newUser.name, `Registered new ${role} account (${newUser.email})`);
    S.saveDB(db);
    createSession(newUser, true);
    return { ok: true, user: newUser };
  }

  function logout() {
    const user = getCurrentUser();
    if (user) {
      const db = S.loadDB();
      S.addAudit(db, user.name, "Signed out");
      S.saveDB(db);
    }
    clearSession();
    window.location.href = "login.html?reason=logged_out";
  }

  function renderPublicShell(activePage) {
    const user = getCurrentUser();
    const company = S.getCompany();
    const navMount = document.getElementById("site-header");
    if (navMount) {
      const link = (href, label, key) =>
        `<a href="${href}" class="${activePage === key ? "active" : ""}">${label}</a>`;

      const authButtonsDesktop = user
        ? `<a href="${getDashboardUrl(user.role)}" class="btn btn-primary">${user.role === "admin" ? "Admin Console" : "Client Dashboard"}</a>
           <button type="button" class="btn btn-outline" onclick="CraftAuth.logout()">Logout</button>`
        : `<a href="login.html" class="btn btn-ghost">Login</a>
           <a href="register.html" class="btn btn-primary">Register</a>`;

      const authButtonsMobile = user
        ? `<a href="${getDashboardUrl(user.role)}" class="btn btn-primary full-width">${user.role === "admin" ? "Admin Console" : "Client Dashboard"}</a>
           <button type="button" class="btn btn-outline full-width" onclick="CraftAuth.logout()">Logout</button>`
        : `<a href="login.html" class="btn btn-outline full-width">Login</a>
           <a href="register.html" class="btn btn-primary full-width">Register</a>`;

      navMount.innerHTML = `
        <header class="navbar">
          <div class="container nav-inner">
            <a href="index.html" class="brand">
              <span class="brand-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
                  <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
                  <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
                  <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
                </svg>
              </span>
              <span class="brand-text">CraftGrid <span>Studio</span></span>
            </a>
            <nav class="nav-links">
              ${link("index.html", "Home", "home")}
              ${link("services.html", "Services", "services")}
              ${link("portfolio.html", "Portfolio", "portfolio")}
              ${link("pricing.html", "Pricing & GST", "pricing")}
              ${link("contact.html", "Contact", "contact")}
            </nav>
            <div class="nav-actions">${authButtonsDesktop}</div>
            <button type="button" class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Menu">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>
          </div>
          <div class="mobile-drawer hidden" id="mobile-drawer">
            ${link("index.html", "Home", "home")}
            ${link("services.html", "Services", "services")}
            ${link("portfolio.html", "Portfolio", "portfolio")}
            ${link("pricing.html", "Pricing & GST", "pricing")}
            ${link("contact.html", "Contact", "contact")}
            <div class="mobile-drawer-actions">${authButtonsMobile}</div>
          </div>
        </header>
      `;

      const menuBtn = document.getElementById("mobile-menu-btn");
      const drawer = document.getElementById("mobile-drawer");
      if (menuBtn && drawer) {
        menuBtn.addEventListener("click", () => drawer.classList.toggle("hidden"));
      }
    }

    const footerMount = document.getElementById("site-footer");
    if (footerMount) {
      footerMount.innerHTML = `
        <footer class="footer">
          <div class="container footer-grid">
            <div>
              <div class="brand" style="margin-bottom:10px;">
                <span class="brand-text" style="color:#fff;">CraftGrid <span>Studio</span></span>
              </div>
              <p class="small" style="color:#94a3b8; margin-bottom:8px;">${S.escapeHTML(company.legalName)}<br/>${S.escapeHTML(company.address)}</p>
              <p class="small" style="color:#94a3b8; margin:0;">GSTIN: <strong style="color:#e2e8f0;">${S.escapeHTML(company.gstin)}</strong> · SAC: ${S.escapeHTML(company.sacCode)}</p>
            </div>
            <div>
              <h4>Company Pages</h4>
              <ul>
                <li><a href="index.html">Home</a></li>
                <li><a href="services.html">Services &amp; SLA</a></li>
                <li><a href="portfolio.html">Portfolio</a></li>
                <li><a href="pricing.html">Pricing &amp; GST Calculator</a></li>
                <li><a href="contact.html">Contact Us</a></li>
              </ul>
            </div>
            <div>
              <h4>Client &amp; Admin Portal</h4>
              <ul>
                <li><a href="login.html">Portal Login</a></li>
                <li><a href="register.html">New Account Registration</a></li>
                <li><a href="client-dashboard.html">Client Dashboard</a></li>
                <li><a href="admin-dashboard.html">Admin Console</a></li>
              </ul>
            </div>
            <div>
              <h4>Direct Contact</h4>
              <ul>
                <li>${S.escapeHTML(company.email)}</li>
                <li>${S.escapeHTML(company.phone)}</li>
                <li>${S.escapeHTML(company.hours)}</li>
              </ul>
            </div>
          </div>
          <div class="container footer-bottom">
            <span>© 2026 ${S.escapeHTML(company.legalName)}. All rights reserved.</span>
            <span>All invoices compliant with 18% GST (CGST 9% + SGST 9%) · ₹ INR</span>
          </div>
        </footer>
      `;
    }
  }

  function togglePassword(inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input) return;
    const isPw = input.type === "password";
    input.type = isPw ? "text" : "password";
    if (btn) btn.textContent = isPw ? "Hide" : "Show";
  }

  window.CraftAuth = {
    getSession,
    getCurrentUser,
    getDashboardUrl,
    requireRole,
    login,
    demoLogin,
    register,
    logout,
    renderPublicShell,
    togglePassword
  };
})(window);
