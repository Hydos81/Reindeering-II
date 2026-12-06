# Dr. Unslopovich — review, 2026-12-06 08:12

```text
Dr. Unslopovich's diagnosis
Verdict: Warm, specific, and quick on a laptop; on a phone the menu makes you scroll past the art to learn a drink's name, and the staff header slides sideways at 320.
Stack: Next.js 16.4.6 + React 19.3 + Tailwind 4.3, web app (PWA shortcut to /admin), reviewed on Windows Chrome against a local build with seeded data.
Reviewed: Running app at 320/375/768/1280/1920, dark at 375. Guest landing, guest menu, guest order status, admin login, dashboard, tickets, orders, menu, connect, staff error page. Top tasks: guest orders a drink by ticket code; staff checks tickets in and moves drink orders.
Score: 16/24 Outpatient  Task path 3 · Truth 3 · Native fit 2 · States 3 · Access 2 · Specificity 3
Performance: Not profiled. Static leads: `next/image` with `fill` and no `sizes` (Brand.tsx:29) re-downloads the 512 px logo for a 44 px box, 20+ times per page; 13 `backdrop-blur` layers and a repeating `paper-grain` gradient sit on every scroll surface; the ticket table renders 20 rows of 10 px type with three badges each.
```

## Critical

- `src/components/admin/AdminShell.tsx:203` — at 320 px the sticky admin header does not reflow: measured `scrollWidth` 345 vs `clientWidth` 320, the Menu button spans x 263–345, so 25 px of the only navigation control sits off-screen and the page scrolls sideways. The wordmark link has no `min-w-0`. -> `min-w-0` on the link plus `truncate` on the brand title, or `shrink-0` on the button.

## Noticeable

- `src/components/guest/GuestOrder.tsx:618` — the drink image is `aspect-[4/3]` and the name sits in `p-4` below it, so the first menu screen at both 1280×900 and 375×812 shows three coloured cups and zero drink names (captured). People pick by colour, then scroll to find out what they picked. -> `aspect-[16/9]` or a square thumb and the name above the art, or overlay the name on the art.
- `src/app/globals.css:71` — no `prefers-reduced-motion` block. With the media feature set to `reduce`, `fade-up` still runs 0.55 s and `float-slow` 7 s (measured in-page); `pulse-soft` 2 s and the 3.8 s confetti are the same. -> one media query that zeroes the four animations.
- `text-[9px]/[10px]/[11px]` appears 114 times across `src/**/*.tsx`; the detector flags 74–95 sub-12 px nodes per screen. At that size contrast fails too: `RDR-002` at 9 px is 3.36:1 on paper, `Đã check-in` at 10 px is 3.78:1 on sage-soft (probe output, 15 nodes on `/admin/tickets`). -> 12 px floor for secondary text and `text-coffee`/`text-ink` instead of `text-muted` below 14 px.
- `src/components/guest/GuestOrder.tsx:1061` and `src/components/admin/AdminUi.tsx:9` — every input is `text-sm`, computed 14 px, so iOS Safari zooms the page on focus and stays zoomed while the guest types a ticket code. -> 16 px on inputs, or `text-base` on the mobile breakpoint.
- `src/components/admin/AdminUi.tsx` (StatCard label) — stat labels truncate rather than wrap: at 375 the dashboard reads `ĐÃ ĐẶT NƯỚ…`, `ĐƠN CHỜ LÀ…`, `ĐƠN ĐÃ XO…`, and at 1280 with six cards `ĐÃ CHEC…`, `ĐƠN CH…`. The hint line rescues the meaning, but the headline word is gone. -> shorter labels (`Check-in`, `Đã đặt nước`) or let the two-line label wrap and drop the icon tile when six are up.
- `src/components/guest/OrderStatusView.tsx:123` — the `Trang đặt nước` pill has no `whitespace-nowrap`, so at 375 it wraps into a three-line lozenge twice the height of the header (captured). -> `whitespace-nowrap`, or `Đặt nước` on small screens.
- `src/components/admin/TicketsAdmin.tsx` — the per-row checkbox is 16×16 (probe: `Chọn vé RDR-001 16x16`, twenty of them); WCAG 2.5.8 asks for 24×24. -> 20 px box inside a 40 px label hit area.
- `src/components/admin/OrdersAdmin.tsx:353` — the action buttons carry only `Xong món` / `Giao món`, repeated 4–5 times on one screen (probe `dupNames`); a screen-reader user hears five identical buttons with no order number. -> `aria-label={"Xong món cho đơn " + order.orderNo}`.
- `src/components/admin/TicketsAdmin.tsx:351`, `OrdersAdmin.tsx:202`, `MenuAdmin.tsx:539`, `GuestOrder.tsx:1078` — search and code fields are named by placeholder only, with no `<label>` or `aria-label`; the name disappears the moment anything is typed. -> visually hidden label or `aria-label`.
- `src/components/admin/MenuAdmin.tsx:387` and `:398` — both editor dialogs use `key={… : "closed"}`, so when both are shut React gets two children keyed `closed`; the dev overlay shows "2 Issues" and the console repeats the warning. -> `"category-closed"` / `"item-closed"`.

## Minor

- `src/components/guest/GuestOrder.tsx:630` — the add badge on a drink is `bg-coffee/25 backdrop-blur` over pastel art, so the active `+` reads as a disabled grey circle (captured); the same card also carries `Chạm để chọn` and a chevron. Three affordances for one action. -> one badge, opaque enough to look enabled.
- `src/components/Brand.tsx:29` — `fill` without `sizes`; Next prints the warning 20+ times per page and serves a 512 px file into a 44 px box.
- `src/components/guest/GuestOrder.tsx:944` (empty Sparkles pill in the header), `:1200` (heart-only footer) and the `Bàn 09` chip at `:462` look like controls and do nothing. -> drop the empty pill and footer glyph.
- Login page decorative ring is clipped by the panel edge, and `MenuAdmin.tsx:771` keeps `outline-none` with only a 1 px border change on focus. -> either finish the gesture or remove it.

## Ask first

- `src/app/globals.css:23` — `color-scheme: light` only; the app ignores a dark preference. Adding one changes the visual identity, and the warm paper palette is the product.
- `src/lib/config.ts:14` — the 15-minute reservation expires mid-queue and disables the whole menu (`GuestOrder.tsx:487` explains it kindly). Changing the window is a business rule, not a polish fix.
- 46 `uppercase tracking-*` eyebrow labels and a tinted icon square on nearly every admin row are the tasteful-default layer of the look. Trimming them is a deliberate style change to a working system, so it needs a yes.

## Waived

- Serif display face, cream/coffee/terracotta palette, and the `Reindeering II` label: this is the event's brand, and the palette holds up at 1280 in light. The guest side reads as this product, not a template.
- `?view=homepage` admin bypass on `/`: deliberate, keeps the iOS shortcut redirect without locking staff out of the guest view.

## Worth keeping

- Custom `DrinkArt` cups and the Vietnamese display headline carry the identity; nothing else in this review needs to touch them.
- State design is real: expired session with a reason and a way back, per-code invalid reasons, loading spinners, empty filters, "Bạn không cần làm gì thêm" on the status page, disabled transitions the API also enforces.
- Admin data is honest — ticket counts, check-in counts and order numbers match the seed and the API, and the ticket list sorts `RDR-001…RDR-020` in order on both SQLite and Supabase.
- Long notes wrap on separate lines in guest/staff views and inline on the order board; the confirm sheet previews every ticket before sending.

## Not checked

- Performance: not profiled, no Lighthouse or trace run.
- 200% browser zoom: page-scale emulation only magnifies, so reflow was checked at 320 px CSS width instead. Guest reflows cleanly (no overflow, no offenders); admin does not (see Critical).
- Dark mode beyond 375 px; the app is light-only by token anyway.
- Screen-reader pass: no NVDA or VoiceOver run; names come from the DOM probe, not from a spoken session.
- Real iOS Safari: the 14 px zoom is inferred from computed size, not observed on a device.
- Offline and network-failure states; detector exit code 1 on Windows despite printing findings for 72 files, so treat its silence as non-evidence.
