# Chart

Stack: Next.js 16.4.6 + React 19.3.0 + Tailwind CSS 4.3.3 (App Router, PWA)
Platforms: web — mobile-first guest PWA (iOS shortcut → `/admin`), desktop admin panel
Visits: on

## Top tasks
1. Guest orders a drink with a ticket code — starts on `/` (guest landing → menu → order status).
2. Staff checks tickets in and moves drink orders — `/admin/tickets`, `/admin/orders`, `/staff/order`.
3. Admin manages the menu and tickets — `/admin/menu`, `/admin/tickets`.

## Users and context
Event guests at MinH+ Coffee during a live music night: one-handed on phones, often in dim light, in a hurry between sets. Staff and bartenders on phones/tablets, moving fast and standing.

## Brand
- Color: warm cream/coffee/terracotta/gold from `src/app/globals.css` `@theme` tokens — cream `#fbf6ee`, paper `#fffdf8`, coffee `#4a3428`, terracotta `#c56b45`, gold `#e5b45a`, sage `#617f66`.
- Type: Be Vietnam Pro (`--font-body`, UI text) + Playfair Display (`--font-display`, headings) via `next/font/google` in `src/app/layout.tsx`.
- Keep: the warm paper palette, the serif display face, and the `Reindeering II: Giao thời` label. The custom `DrinkArt` cups and the Vietnamese display headline are the identity — do not replace with a template look.
- Style: none

## Accepted
- `?view=homepage` admin bypass on `/`: deliberate — keeps the iOS shortcut redirect to `/admin` without locking staff out of the guest view.
- Warm palette + serif display + `Reindeering II` label win over the "generated look" tells; they are the event brand.
- Light-only palette (`color-scheme: light`): the warm paper look is the product; dark mode is an Ask-first identity change, not an auto-fix.

## Off limits
- `/` → `/admin` redirect when an admin session exists (iOS shortcut behavior): keep.
- Admin ticket list sorted by `ticket_no` ascending (`compareTicketNo`): business rule, keep.
- `RESERVATION_MINUTES = 15` hold window (`src/lib/config.ts`): business rule; changing it needs a product decision, not a UI fix.
- Business logic, data flow, and analytics: do not change while treating UI.
