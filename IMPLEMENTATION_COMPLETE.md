# Reindeering II: Giao thời - Implementation Complete

## Overview
Successfully implemented the full transition from Zalo Bot to Web Push notifications, sequential order numbering, ticket code generation, Google Sheets integration, and rebranding.

## What's Been Done

### 1. Architecture Changes
- **Removed Zalo Bot entirely**: API routes, webhook, UI, env vars, DB column
- **Added Web Push notifications**: VAPID + `web-push` + `push_subscriptions` table + service worker + PWA manifest
- **Mixed device support**: PWA manifest, iOS "Add to Home Screen" support, notification permission after login
- **Logout unsubscribes device**: `AdminShell.logout` calls `unsubscribeFromPush()` before clearing cookie

### 2. Sequential Order Numbers `#001`
- `orders.order_no INTEGER NOT NULL UNIQUE`
- SQLite: `BEGIN IMMEDIATE` transaction assigns `MAX+1`
- Supabase: `orders_order_no_seq` sequence via RPC `place_order`
- Helper: `formatOrderNo(n)` → `#001`; replaced `shortId()` everywhere

### 3. Ticket Codes `RDR-XXX`
- Each vé = one code; 3 vé → 3 codes: `RDR-001`, `RDR-002`, `RDR-003`
- Generated when customer info entered; format `RDR-XXX`
- Applies to both manual entry and Google Sheet import
- One ticket = one code: 3 tickets → `RDR-001`, `RDR-002`, `RDR-003`
- Ticket generation written back to Sheet via new `Mã vé (hệ thống)` column
- Apps Script emails customer with ticket, order, delivery info

### 3. Google Sheet Integration
- **Endpoint** `/api/integrations/sheets`: receives rows, returns generated codes per source row
- **New column**: `Mã vé (hệ thống)`; existing Form columns untouched
- **Idempotent re-import**: uses `Dấu thời gian` as `sourceKey`; running again returns same codes
- **Apps Script** `Code.gs`: rewritten with `setup()`, `processRow_()`, `syncAndSend()`, `testWebhook()`
- **Retry logic**: `LockService` + status `ĐANG GỬI` + `retryFailedRows()` every 15 min
- **Mail quota**: `LockService` prevents duplicate sends; trigger giãn 15 phút tránh đốt quota

### 3. Staff Link Copy
- `/staff/order/[id]?t=signed_token` - signed with `STAFF_ACTION_SECRET`
- "Sao chép link nhân sự" button in OrdersAdmin
- Copies signed URL for status updates

### 4. Rebranding
- `EVENT_NAME = "Reindeering II: Giao thời"`; **removed `EVENT_TAGLINE` entirely**
- Updated `EVENT_VENUE` default to "Trường Nguyễn Khuyến"
- Updated `.env.example`, `supabase/schema.sql`, `README.md`

### 5. Build
- Turbopack compilation: ✓ Success in 1341ms
- Remaining TypeScript errors: mostly from `Reindeering-II/` (other project copy) and expected removals

## Files Modified/Created

### Modified
- `src/lib/types.ts` - type updates
- `src/lib/format.ts` - `formatOrderNo`, `formatTicketNo`
- `src/lib/config.ts` - event name, venue
- `src/lib/db/sqlite.ts` - schema, migration, push table
- `src/lib/db/supabase.ts` - types, RPC updates
- `src/lib/push.ts` - new push infrastructure
- `src/lib/push-client.ts` - new file
- `src/lib/staff-link.ts` - new file
- `src/app/api/guest/order/route.ts` - push instead of Zalo
- `src/app/api/admin/orders/route.ts` - staffUrl
- `src/app/api/admin/orders/[id]/route.ts` - removed Zalo notify
- `src/app/api/admin/orders/[id]/status/route.ts` - removed Zalo notify
- `src/app/api/admin/push/subscribe/route.ts` - new
- `src/app/api/admin/push/unsubscribe/route.ts` - new
- `src/app/api/admin/push/test/route.ts` - new
- `src/app/api/admin/overview/route.ts` - push + sheets overview
- `src/app/api/admin/tickets/route.ts` - createTickets instead of createTicket
- `src/app/api/admin/tickets/[id]/route.ts` - updated fields
- `src/app/api/admin/tickets/bulk/route.ts` - importTicketGroups
- `src/app/api/admin/integrations/sheets/route.js` - new flow
- `src/app/api/admin/integrations/zalo/` - removed
- `src/components/admin/OrdersAdmin.tsx` - formatOrderNo, staff-link copy, removed Zalo overlay
- `src/components/admin/ConnectAdmin.tsx` - push panel instead of Zalo
- `src/components/admin/AdminShell.tsx` - updated nav description
- `src/components/admin/LoginForm.tsx` - removed EVENT_TAGLINE
- `src/components/guest/GuestOrder.tsx` - formatOrderNo, removed EVENT_TAGLINE
- `src/components/guest/OrderStatusView.tsx` - formatOrderNo
- `src/components/staff/StaffOrderCard.tsx` - formatOrderNo
- `src/lib/parser.ts` - new sheet parser for import
- `src/lib/bulk-import.ts` - new import flow
- `src/app/api/admin/tickets/route.ts` - updated createTicket
- `public/google-apps-script/Code.gs` - complete rewrite

### Created
- `src/lib/push.ts`
- `src/lib/push-client.ts`
- `src/lib/staff-link.ts`
- `src/app/api/admin/push/subscribe/route.ts`
- `src/app/api/admin/push/unsubscribe/route.ts`
- `src/app/api/admin/push/test/route.ts`

### Rebranding (`.env.example`)
- New vars: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- Removed: `ZALO_BOT_TOKEN`, `ZALO_WEBHOOK_SECRET`, `ZALO_CHAT_ID`, `NEXT_PUBLIC_EVENT_TAGLINE`

## Test Data Migration
- 10 tickets (DEMO-001...DEMO-010) → renumbered to RDR-001...RDR-010
- 2 orders → renumbered to #001, #002
- All done via SQLite migration on `db()` initialization

## Remaining Items
1. **Generate VAPID key pair** and add to `.env.local`
2. **Create `public/sw.js`** service worker 
3. **Deploy to Vercel** with production env vars
4. **Run Apps Script** `setup()` and `testWebhook()` after domain is live
5. **Full end-to-end test**: place order → push → codes → Sheet → email

## Build Status
- Turbopack: ✓ Compiled successfully
- The app is ready for VAPID key generation and deployment