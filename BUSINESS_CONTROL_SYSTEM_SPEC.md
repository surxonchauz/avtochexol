# BUSINESS CONTROL SYSTEM — Technical Specification

> Project: Existing Next.js + PostgreSQL application  
> Purpose: Add a secure business-management module for orders, materials, cash flow, expenses, debts, profit/loss, and reporting.

## Instructions for GitHub Copilot

You are acting as a senior full-stack engineer and software architect.

Implement this specification inside the **existing repository**. Do not create a separate demo project.

### Mandatory workflow

1. Inspect the repository before changing anything:
   - Next.js version and App Router/Pages Router usage
   - TypeScript configuration
   - Existing authentication and authorization
   - PostgreSQL access layer and ORM (Prisma, Drizzle, or other)
   - Existing UI components, styling system, and form conventions
   - Existing database schema and migration workflow
2. Summarize the architecture you found and propose an implementation plan.
3. Reuse the project's existing libraries and conventions. Do not introduce a new ORM, authentication system, or UI framework without a strong technical reason.
4. Implement in small, reviewable phases. Do not attempt to generate the entire system in one response.
5. Before each phase, identify the files to create/change. After each phase, run relevant type checks, linting, migrations, and tests.
6. Never overwrite or break existing functionality. Do not use mock data for completed features.
7. If a requirement conflicts with the existing architecture, explain the conflict and propose the safest adaptation before proceeding.

---

# 1. Product goal

Build a private **Business Control System** (a lightweight ERP + CRM + inventory + finance system) inside the existing website.

It is intended for a small production/service business. The interface must be in Uzbek and all money values must be displayed in Uzbek so'm (UZS).

The system must manage:

- Daily jobs and customer orders
- Services and agreed selling prices
- Material purchases, stock, and material consumption
- Cash and bank/card balances
- Customer payments and outstanding debts
- Supplier purchases and outstanding payables
- Fixed, recurring, and one-off expenses
- Profit and loss
- Daily, monthly, and yearly reports
- Audit history and secure administration

Suggested private route: `/business-admin`. Protect it with real server-side authentication and authorization. Hiding the URL or excluding it from search engines is not security.

# 2. Security and access control

- Reuse the application's existing authentication where possible.
- Restrict access to authorized business administrators.
- Support roles such as `admin` and `operator` only if the existing project needs them.
- Enforce permissions on the server for every page, route handler, server action, and data mutation.
- Use secure, HttpOnly, SameSite cookies according to the existing auth architecture.
- Hash passwords using a modern password-hashing algorithm if local credentials are required.
- Add login rate limiting and safe error messages.
- Validate all incoming data on the server.
- Prevent unauthorized access to financial records and uploaded documents.
- Record important changes in an audit log.
- Do not rely on client-side checks for security.

# 3. Main dashboard

Provide date filters: today, yesterday, last 7 days, current month, previous month, current year, and custom range.

Show separate metrics for:

- Sales revenue
- Money actually received
- Expenses paid
- Gross profit
- Net profit
- Cash balance
- Bank/card balance
- Customer receivables
- Supplier payables
- Inventory valuation

Charts and summaries:

- Revenue vs expenses over time
- Gross and net profit over time
- Revenue by service
- Expenses by category
- Cash received by payment method
- Recent orders and transactions
- Low-stock warnings
- Overdue customer/supplier balances

Do not label revenue as cash received, or cash balance as profit. These are different metrics.

# 4. Services and daily orders

Administrators can create and manage service types, for example:

- Chexol polik
- Rol polik
- Chexol kiydirish
- Other custom services

Each order should support:

- Automatically generated order number
- Order date
- Customer
- One or more service/order items
- Quantity and unit
- Agreed unit selling price
- Discount
- Total selling amount
- Materials consumed
- Material quantities and cost
- Direct labor cost, if applicable
- Other direct costs
- Order status
- Payment status
- Notes

Suggested order statuses: new, in progress, ready, delivered, cancelled.

Calculations:

- Net sales = quantity × agreed unit price − discount − applicable sales returns
- Direct cost = consumed material cost + direct labor + other direct costs
- Gross profit = net sales − direct cost

Cancelled orders must not count as sales. If materials were already consumed, cancellation must create appropriate stock/cost reversal or correction records. Do not silently delete financial history.

# 5. Materials and inventory

Each material should have:

- Name
- SKU/code
- Category
- Unit (roll, meter, piece, kg, etc.)
- Current quantity
- Minimum stock threshold
- Costing method and current unit cost
- Notes

Material purchase/inward record:

- Date
- Supplier
- Material
- Quantity
- Unit cost
- Purchase total
- Delivery/landed cost, where applicable
- Amount paid
- Payment method/account
- Outstanding amount

Example: one roll of material purchased for 2,000,000 UZS.

On purchase, increase inventory and record the related cash/bank payment and supplier payable correctly.

Inventory movements must include:

- Purchase receipt
- Order consumption
- Customer/supplier return
- Stock adjustment
- Inventory count correction

Use **weighted average cost** unless the existing business rules require another method. Calculate material consumption cost using the valid cost at the time of consumption. Prevent negative stock by default; if exceptional negative stock is allowed, require explicit permission and audit it.

Every stock change must have a traceable movement record. Do not let users edit stock balances directly without a corresponding adjustment movement.

# 6. Cash, bank accounts, and cash flow

Support separate accounts such as:

- Cash
- Bank account
- Card account
- Other configured accounts

Record money movements:

- Customer payment
- Supplier payment
- Material purchase payment
- Expense payment
- Refund
- Transfer between own accounts
- Opening balance
- Authorized correction

Every transaction needs date, amount, account, type, reference to the related order/expense/purchase where applicable, and notes.

Transfers between the business's own accounts must decrease one account and increase the other without changing total business cash.

Cash/account balances must be derived from opening balances plus posted transactions. Do not manually edit calculated balances.

# 7. Customers and receivables

Customer fields:

- Name
- Phone
- Address (optional)
- Notes
- Order history

For each order, support full and partial payments.

Example:
- Order total: 500,000 UZS
- Customer paid: 300,000 UZS
- Remaining receivable: 200,000 UZS

Show total sales, total received, outstanding balance, payment history, and overdue balances.

A payment must be recorded as its own transaction and linked to the relevant customer/order. Prevent duplicate payment submissions. Handle overpayments explicitly as customer credit or require confirmation.

# 8. Suppliers and payables

Supplier fields:

- Name
- Phone
- Contact details
- Notes

Track purchases, total purchased, total paid, outstanding payable, due dates, and payment history. Support partial supplier payments.

# 9. Expenses

Provide editable categories.

Examples of fixed/recurring expenses:
- Rent
- Taxes
- Electricity
- Water
- Internet
- Other utilities

Examples of operating expenses:
- Salaries
- Transport
- Repairs
- Supplies
- Other operating expenses

Each expense should include category, amount, date, due date if relevant, payment status, payment account, recurrence settings, notes, and optional receipt/document attachment.

Recurring expenses may create scheduled/due records, but must **not** be marked as paid automatically. A payment is recorded only when it actually occurs.

Support custom expense categories.

# 10. Profit and loss rules

This section is critical. Keep accounting profit separate from cash flow.

Suggested management P&L:

1. Gross sales
2. Less discounts and sales returns
3. Net sales
4. Less cost of goods/services sold:
   - Consumed materials
   - Direct labor
   - Other direct costs
5. Gross profit
6. Less operating expenses:
   - Rent
   - Utilities
   - Salaries not already included in direct cost
   - Taxes and other operating expenses, classified consistently
7. Operating profit
8. Other income/expenses, if applicable
9. Net profit

**Do not double-count costs.** If labor or another cost is included as a direct order cost, do not subtract it again as an operating expense.

A material purchase is a cash outflow and increases inventory. It is not immediately a P&L expense while the material remains in stock. Its cost enters cost of sales when consumed by an order.

Define and document the reporting basis (cash or accrual) for each report. Do not mix the two silently. For a small-business management dashboard, show cash-flow reports and P&L reports separately.

# 11. Reports and period closing

Reports:

- Daily
- Weekly
- Monthly
- Yearly
- Custom date range

Include:

- Sales
- Payments received
- Expenses incurred and expenses paid (separately)
- Material consumption cost
- Gross profit
- Net profit
- Cash/account balances
- Customer receivables
- Supplier payables
- Inventory valuation

Compare the current period with the previous equivalent period, showing absolute and percentage changes where meaningful.

Provide month-end review/closing. A closed period should not be silently changed. Corrections to a closed period must require authorization and create an audit trail.

Export reports to Excel/CSV and PDF if supported by the existing stack.

# 12. Business insights and alerts

Use actual database data to answer:

- Which service generates the most gross profit?
- Which service has the highest direct cost?
- Which materials are used most?
- Which expense categories cost the most?
- Which customers order most frequently?
- Is profit increasing or decreasing?
- Are expenses exceeding revenue?
- Which materials are below minimum stock?
- Which customer/supplier balances are overdue?

Do not invent insights when there is insufficient data. Show the reporting period and calculation basis.

# 13. Suggested database domain

Adapt names and structure to the existing schema rather than blindly creating duplicate tables.

Potential entities:

- users / roles / permissions (reuse existing auth tables)
- customers
- suppliers
- services
- orders
- order_items
- order_materials
- materials
- material_categories
- inventory_movements
- purchases
- purchase_items
- expenses
- expense_categories
- recurring_expenses
- cash_accounts
- financial_transactions
- payments
- audit_logs
- business_settings

Use PostgreSQL `NUMERIC` for money and precise quantities where appropriate. Do not use JavaScript floating-point arithmetic for financial calculations. Use integer minor units only if the chosen currency model and precision are explicitly documented.

Use foreign keys, indexes, unique constraints, and appropriate deletion rules. Store timestamps consistently and display them in the business's configured timezone.

# 14. Data integrity and transaction safety

Related operations must be atomic.

For example, completing an order may need to:
- Save the order
- Record material consumption
- Update inventory through movements
- Record payments, if any
- Update receivables
- Create corresponding financial ledger entries

Perform these operations in a database transaction. If any step fails, roll back the entire operation.

Also:
- Use idempotency protection for payment/order submissions.
- Prevent duplicate ledger entries.
- Use reversal/correction entries instead of deleting posted financial transactions.
- Keep an audit trail of who changed what and when.
- Ensure reports are derived from authoritative records, not stale client-side totals.
- Define concurrency-safe stock updates.

# 15. User interface

Create a polished, responsive admin interface consistent with the existing application.

Suggested navigation:

1. Dashboard
2. Orders / Daily work
3. Services
4. Inventory
5. Material purchases
6. Customers
7. Suppliers
8. Cash and accounts
9. Expenses
10. Profit and loss
11. Reports
12. Settings / Users

UX requirements:
- Uzbek-language interface
- UZS currency formatting
- Date format DD.MM.YYYY
- Search, filters, sorting, and pagination
- Clear create/edit forms
- Confirmation for sensitive actions
- Loading, empty, success, and error states
- Mobile/tablet/desktop support
- Accessible labels and keyboard-friendly controls

# 16. Engineering quality

- Follow the existing Next.js routing and rendering architecture.
- Use TypeScript strict typing consistent with the repository.
- Use the existing ORM and migration approach.
- Validate input on the server (use the project's existing validation library, or Zod if appropriate).
- Keep business logic in reusable server-side domain/service functions, not duplicated across UI components.
- Use database indexes and pagination for large tables.
- Add structured error handling and useful logs without leaking secrets.
- Add automated tests for calculations, permissions, stock movements, payments, and reports.
- Add a backup/restore plan appropriate to the deployment environment.
- Never commit secrets or credentials.

# 17. Acceptance tests

Verify at least these scenarios:

1. Purchase one roll of material for 2,000,000 UZS. Inventory quantity/value and cash/payable records are correct.
2. Create a delivered order for 150,000 UZS with 60,000 UZS material cost and 10,000 UZS other direct cost. Gross profit is 80,000 UZS.
3. Customer pays 100,000 UZS against a 150,000 UZS order. Receivable is 50,000 UZS.
4. Customer pays the remaining 50,000 UZS. Receivable becomes zero.
5. Unsold stock remains an asset and is not incorrectly counted as consumed-material expense in P&L.
6. Record rent as an expense and payment. Cash flow and P&L each reflect it correctly without duplication.
7. Transfer money between two business accounts. Total cash does not change.
8. Submit the same payment request twice. It must not create duplicate payments.
9. Cancel an order after material consumption. Stock and financial records are corrected through traceable reversal entries.
10. An unauthorized user cannot access pages, APIs, server actions, or financial data.
11. Editing a record updates all relevant reports consistently.
12. Closed-period corrections require authorization and are audited.

---

# Implementation sequence

Work in these phases. Do not skip ahead.

**Phase 0 — Repository audit and architecture plan**
Inspect the codebase and report the current stack, relevant files, auth model, ORM, schema, and recommended integration design. Do not modify files yet.

**Phase 1 — Data model and security**
Design migrations, roles/permissions, private route protection, and audit logging. Review before proceeding.

**Phase 2 — Core operations**
Implement services, customers, orders, and order validation.

**Phase 3 — Inventory**
Implement purchases, weighted-average costing, inventory movements, and order material consumption.

**Phase 4 — Money management**
Implement accounts, payments, customer receivables, supplier payables, and expenses.

**Phase 5 — Financial reports**
Implement cash flow, P&L, period filters, comparisons, and month-end closing.

**Phase 6 — Dashboard and UX**
Build dashboard cards, charts, alerts, tables, and responsive screens using real data.

**Phase 7 — Verification**
Run migrations, type checks, lint, unit/integration tests, and acceptance scenarios. Fix issues before declaring completion.

## First action

Start with **Phase 0 only**. Inspect the repository and return:
1. Existing architecture summary
2. Relevant files and database models
3. Authentication and authorization approach
4. Recommended schema changes
5. Risks or ambiguities
6. A phased implementation plan

Do not start coding until the Phase 0 analysis is presented and reviewed.
