# Powerbireportingportal

Project: Power BI Enterprise Reporting Portal

Build a professional enterprise web application that acts as a centralized portal for embedding and accessing our existing Microsoft Power BI reports.

IMPORTANT: Do not recreate Power BI dashboards, charts, tables or visuals. I already have existing Power BI reports. I only want to embed those reports inside this web application using Power BI Embedded or secure Power BI report embedding.

1. Technology

React + TypeScript

Tailwind CSS

shadcn/ui

Lucide icons

React Router

Microsoft Power BI JavaScript Client SDK

Neon Managed Auth (email and password)

Responsive Progressive Web Application (PWA)

2. Application Design

Create a professional corporate reporting portal inspired by Power BI Service.

Design:

White background.

Coca-Cola red accent colour.

Clean enterprise interface.

Modern left sidebar.

Desktop-first responsive layout.

Professional typography.

3. Navigation Structure

Create a left sidebar:

Home

Companies

Business Units

All Reports

Favourites

Recently Viewed

Administration

Settings

4. Company Structure

Create a company selector.

Initial company:

Brindavan Beverages Pvt Ltd.

Create business unit selection:

LE2

BRLY

Allow administrators to add more companies and business units later.

5. Report Categories

Create these categories:

Sales Reports

Inventory Reports

Procurement Reports

Finance Reports

Production Reports

Quality Control Reports

Distribution Reports

Management Reports

Each category should display its assigned Power BI reports.

6. Report Listing

Display reports as professional cards.

Each card should contain:

Report name.

Report category.

Company.

Business unit.

Description.

Favourite icon.

Open Report option.

Example reports:

Sales:

Sales Dashboard

Customer Sales

Distributor Performance

Sales Register

Inventory:

Inventory Dashboard

Inventory Ageing

Stock Movement

Inventory Valuation

Finance:

Customer Trial Balance

Outstanding Receivables

Payables

7. Power BI Report Embedding

This is the most important functionality.

When a user clicks a report, open the actual existing Power BI report inside the application.

Requirements:

Use Microsoft Power BI JavaScript Client SDK.

Support secure Power BI embedding.

Preserve existing Power BI visuals, slicers, filters, bookmarks and drill-through functionality.

Support report page navigation.

Support full-screen mode.

Support refresh.

Support responsive report display.

Display loading indicators and error messages.

Show report name and breadcrumbs above the embedded report.

Provide a back-to-reports button.

Do not use screenshots or static dashboard images.

Do not create replacement charts or tables.

8. Report Configuration

Create an administrator-only report management page.

Administrators should be able to:

Add a report.

Edit report details.

Delete or deactivate a report.

Assign a company.

Assign a business unit.

Assign a report category.

Configure Power BI Workspace ID.

Configure Power BI Report ID.

Configure display name and description.

Assign report visibility to users or roles.

Store report metadata securely in the backend.

9. User Management

Create roles:

Super Administrator

Company Administrator

Business Unit Manager

Department Manager

Report Viewer

Administrators can assign users to companies, business units and reports.

Enforce permissions on the backend and within Power BI itself.

10. Home Page

Display:

Welcome message.

Selected company and business unit.

Total available reports.

Recently viewed reports.

Favourite reports.

Recently added reports.

11. Security and Architecture

Use Neon Managed Auth for user identity and sessions. Portal roles and report scopes are still
managed by the application.

Use the appropriate Power BI embedding architecture:

User owns data, or

App owns data (Power BI Embedded).

Never expose client secrets, embed tokens or access tokens in frontend code.

Generate embed tokens securely through a backend API where required.

Do not use public "Publish to web" links for confidential business reports.

Keep Power BI workspace and report configuration in the backend.

12. Development Instructions

Build in phases:

Phase 1: Create the complete portal UI with sample report metadata.

Phase 2: Build report listing, navigation and report viewer.

Phase 3: Implement secure Neon Managed Auth authentication.

Phase 4: Implement Power BI embedding using the official JavaScript SDK.

Phase 5: Implement company, business unit and user permissions.

Start with Phase 1. Do not generate fake Power BI dashboards. The actual Power BI reports will be connected later.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://powerbireportingportal.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/d29f5700-a7d1-5176-9e93-99affa79e291).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Neon Auth

User credentials and sessions are managed by Neon Auth. Portal roles, company scopes, and report
permissions remain in `.portal-data/portal-store.json`; only verified Neon users matching an
invited portal profile can access the portal.

Set `NEON_AUTH_BASE_URL` and `VITE_NEON_AUTH_URL` to the Neon Auth URL for the environment's
branch. The production branch must require email verification and trust the deployed app origin.
Existing portal users must create or reset their password through Neon Auth; legacy passwords are
not migrated.
