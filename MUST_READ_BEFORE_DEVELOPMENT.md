# Must Read Before Development

> **Important:** Any developer or AI assistant must read this file **and `log.txt`** before starting any work on this project. Reading `log.txt` helps you understand what has already been built, changed, or left pending.

## 1. Project Overview
A website for our college E-Cell (Entrepreneurship Cell).

## 2. Public Pages (No Login Required)
Regular visitors and students can view the public pages without logging in:
- **Home**
- **Team**
- **About**
- **Events**
- **Blog**

## 3. Team Access & Multi-Role Tag System
- E-Cell team members have role-based logins.
- **Roles work like tags:** A single team member can hold **one or more roles** at the same time.
- A member's admin/portal page dynamically shows **only** the portals and tools for the role tags assigned to them.

## 4. Roles & Responsibilities
*(Note: These role definitions can be changed or updated by the project owner.)*

- **Super Admin**
  - Full access to everything across the website and admin portal.
  - Can create, edit, and delete any content, events, blogs, or settings as wished.

- **Content Verifier** *(Verification Team - Part 1)*
  - Reviews and verifies blogs and event updates.
  - Blogs and event updates are only published/posted publicly if accepted by a Content Verifier (approval by any one Content Verifier is sufficient).

- **Document Verifier** *(Verification Team - Part 2)*
  - Accesses per-event folders (each event has a dedicated folder containing descriptions, photos, bills, attendance CSVs, etc.).
  - Can **upload, download, and delete** files inside those event folders.

- **Blog Creator**
  - Can create new blogs and edit **only the blogs they posted themselves** (whereas Super Admins can edit/delete any blog).

- **Event Manager**
  - Can create events and edit event details (time, photos, description, etc.).

- **People Representative**
  - Can add **pre-event photos** to created events.
  - These pre-event photos are removed from public view after the event ends and new post-event photos are uploaded (e.g., by Event Management).

## 5. AI & Developer Workflow Rules
1. **Read `log.txt` first:** Before making any changes, read `ecell-website/log.txt` to understand what has been done and what has not.
2. **Confirm before changing role logic:** If anything about a role's permissions or workflow is unclear, ask the project owner before building.
3. **Update `log.txt`:** Every time an AI assistant edits or builds anything in this project, it must add an entry to `ecell-website/log.txt` describing what it edited and what it did.
