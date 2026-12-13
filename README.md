# CraftGrid Web Studio — Multi-Page Flat Build (v8)

All 16 files live in a **single flat folder** with **no subfolders**. `index.html` is a clean, simple landing page focused purely on website development, while Login, Register, Client Dashboard, and the 7-tab Admin Console remain accessible via the top navigation bar.

## Admin Console Features Included (`admin-dashboard.html`)
1. **Overview & Reports:** 5-Stage delivery pipeline bar chart, Collected vs Pending vs Overdue GST receivables chart, automated Overdue Invoice & Upcoming Deadline alerts, and one-click CSV exports.
2. **Projects & Deliverables Manager:** Create projects for any client, filter by Stage/Priority, assign developers, update status (`Active` / `On Hold` / `Completed`), manage per-project **Deliverables Task Checklists** (synced live to Client Dashboard with one-click Auto-Sync % progress), update staging URLs, and reply to client threads.
3. **GST Billing & Payments:** Filter Paid/Pending/Overdue bills, raise SAC 998314 invoices (auto-calculates unbilled remaining balance + CGST 9% + SGST 9%), **Record Payments** with custom method & UTR/Ref, launch **WhatsApp Payment Reminders**, print GST Tax Receipts, and export **GST Invoice Register CSV**.
4. **Clients CRM:** Add new clients, edit GSTIN/phone/company, reset client passwords, and **Suspend / Activate** accounts (enforced in `auth.js`).
5. **Public Leads CRM:** Filter leads, save internal follow-up notes, and **One-Click Convert Lead → Client + Active Project + 50% Kickoff GST Invoice**.
6. **Team & Agency Settings:** Manage agency developers, edit live Seller GSTIN / Legal Name / Address / SAC / Admin Invite Code, and **JSON Database Backup & Restore**.
7. **Security Audit Log:** Searchable IST activity trail with CSV export.

## Demo Login Credentials
| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@craftgrid.in` | `Admin@123` |
| **Client 1** | `arjun@vermatech.in` | `Client@123` |
| **Client 2** | `meera@spiceroute.in` | `Client@123` |

* **Default Admin Registration Invite Code:** `CRAFTGRID-ADMIN-2026` (editable inside Admin → Team & Agency Settings)
