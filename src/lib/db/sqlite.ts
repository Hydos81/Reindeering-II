import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { formatTicketNo, normalizeCode } from "../format";
import { newId, newToken, nowIso } from "../ids";
import type {
  BulkTicketResult,
  Category,
  InvalidTicket,
  MenuItem,
  Order,
  OrderStatus,
  PlaceOrderInput,
  PlaceOrderResult,
  ReserveResult,
  Stats,
  Ticket,
  TicketCreateInput,
  TicketImportRow,
  TicketListParams,
  TicketListResult,
} from "../types";
import type { Repo } from "./interface";

type TicketRow = {
  id: string; code: string; ticket_no: number; guest_name: string; phone: string | null;
  email: string | null; note: string | null; source_key: string | null;
  group_index: number | null; checked_in_at: string | null; ordered_at: string | null;
  order_id: string | null; reserved_at: string | null; reservation_token: string | null;
  created_at: string; updated_at: string;
};
type CategoryRow = { id: string; name: string; sort_order: number; created_at: string };
type MenuRow = {
  id: string; category_id: string; name: string; description: string | null;
  image_url: string | null; is_available: number; sort_order: number; created_at: string;
};
type OrderRow = {
  id: string; order_no: number; guest_name: string; seat: string; status: OrderStatus;
  guest_token: string; created_at: string; done_at: string | null;
  delivered_at: string | null;
};
type ItemRow = {
  id: string; order_id: string; ticket_id: string; ticket_code: string;
  menu_item_id: string | null; item_name: string; item_image_url: string | null; quantity: number;
  note: string | null;
};

let connection: DatabaseSync | null = null;

function databasePath() {
  const configured = process.env.SQLITE_PATH || "data/app.db";
  return path.isAbsolute(configured)
    ? configured
    : path.join(/* turbopackIgnore: true */ process.cwd(), configured.replace(/^\.\//, ""));
}

function db() {
  if (connection) return connection;
  const file = databasePath();
  mkdirSync(path.dirname(file), { recursive: true });
  connection = new DatabaseSync(file);
  connection.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  connection.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL, description TEXT, image_url TEXT,
      is_available INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      ticket_no INTEGER NOT NULL, guest_name TEXT NOT NULL, phone TEXT, email TEXT, note TEXT,
      source_key TEXT, group_index INTEGER,
      checked_in_at TEXT, ordered_at TEXT, order_id TEXT, reserved_at TEXT, reservation_token TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, order_no INTEGER NOT NULL, guest_name TEXT NOT NULL, seat TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new', guest_token TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL, done_at TEXT, delivered_at TEXT);
    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      ticket_id TEXT NOT NULL UNIQUE, ticket_code TEXT NOT NULL, menu_item_id TEXT,
      item_name TEXT NOT NULL, item_image_url TEXT, quantity INTEGER NOT NULL DEFAULT 1,
      note TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY, endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL,
      auth TEXT NOT NULL, user_agent TEXT, created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_tickets_code ON tickets(code);
    CREATE INDEX IF NOT EXISTS idx_tickets_reservation ON tickets(reservation_token);
    CREATE INDEX IF NOT EXISTS idx_menu_category ON menu_items(category_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
  `);
  migrate(connection);
  return connection;
}

function columnNames(database: DatabaseSync, table: string) {
  return new Set(
    (database.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map(
      (row) => row.name,
    ),
  );
}

// Bring databases created by older versions up to the current schema, then
// assign sequential ticket/order numbers to legacy rows.
function migrate(database: DatabaseSync) {
  const ticketColumns = columnNames(database, "tickets");
  if (!ticketColumns.has("ticket_no")) database.exec("ALTER TABLE tickets ADD COLUMN ticket_no INTEGER");
  if (!ticketColumns.has("email")) database.exec("ALTER TABLE tickets ADD COLUMN email TEXT");
  if (!ticketColumns.has("source_key")) database.exec("ALTER TABLE tickets ADD COLUMN source_key TEXT");
  if (!ticketColumns.has("group_index")) database.exec("ALTER TABLE tickets ADD COLUMN group_index INTEGER");

  const orderColumns = columnNames(database, "orders");
  if (!orderColumns.has("order_no")) database.exec("ALTER TABLE orders ADD COLUMN order_no INTEGER");
  if (orderColumns.has("zalo_message_id")) database.exec("ALTER TABLE orders DROP COLUMN zalo_message_id");

  const itemColumns = columnNames(database, "order_items");
  if (!itemColumns.has("note")) database.exec("ALTER TABLE order_items ADD COLUMN note TEXT");

  const legacyTickets = database
    .prepare("SELECT id FROM tickets WHERE ticket_no IS NULL ORDER BY created_at ASC, id ASC")
    .all() as Array<{ id: string }>;
  if (legacyTickets.length > 0) {
    let next = (database.prepare("SELECT COALESCE(MAX(ticket_no), 0) AS value FROM tickets").get() as {
      value: number;
    }).value;
    const update = database.prepare("UPDATE tickets SET ticket_no = ?, code = ? WHERE id = ?");
    database.exec("BEGIN IMMEDIATE");
    try {
      for (const row of legacyTickets) {
        next += 1;
        update.run(next, formatTicketNo(next), row.id);
      }
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  const legacyOrders = database
    .prepare("SELECT id FROM orders WHERE order_no IS NULL ORDER BY created_at ASC, id ASC")
    .all() as Array<{ id: string }>;
  if (legacyOrders.length > 0) {
    let next = (database.prepare("SELECT COALESCE(MAX(order_no), 0) AS value FROM orders").get() as {
      value: number;
    }).value;
    const update = database.prepare("UPDATE orders SET order_no = ? WHERE id = ?");
    database.exec("BEGIN IMMEDIATE");
    try {
      for (const row of legacyOrders) {
        next += 1;
        update.run(next, row.id);
      }
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  database.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_ticket_no ON tickets(ticket_no);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_source_group
      ON tickets(source_key, group_index) WHERE source_key IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_order_no ON orders(order_no);
  `);
}

type Param = string | number | null;
const all = <T>(sql: string, ...args: Param[]) => db().prepare(sql).all(...args) as T[];
const one = <T>(sql: string, ...args: Param[]) => db().prepare(sql).get(...args) as T | undefined;
const run = (sql: string, ...args: Param[]) => db().prepare(sql).run(...args);

function transaction<T>(fn: () => T): T {
  db().exec("BEGIN IMMEDIATE;");
  try {
    const result = fn();
    db().exec("COMMIT;");
    return result;
  } catch (error) {
    db().exec("ROLLBACK;");
    throw error;
  }
}

const toTicket = (row: TicketRow): Ticket => ({
  id: row.id, code: row.code, ticketNo: row.ticket_no, guestName: row.guest_name,
  phone: row.phone, email: row.email, note: row.note, sourceKey: row.source_key,
  groupIndex: row.group_index, checkedInAt: row.checked_in_at, orderedAt: row.ordered_at,
  orderId: row.order_id, reservedAt: row.reserved_at, reservationToken: row.reservation_token,
  createdAt: row.created_at, updatedAt: row.updated_at,
});
const toCategory = (row: CategoryRow): Category => ({
  id: row.id, name: row.name, sortOrder: row.sort_order, createdAt: row.created_at,
});
const toMenuItem = (row: MenuRow): MenuItem => ({
  id: row.id, categoryId: row.category_id, name: row.name, description: row.description,
  imageUrl: row.image_url, isAvailable: Boolean(row.is_available),
  sortOrder: row.sort_order, createdAt: row.created_at,
});

function orderItems(orderId: string) {
  return all<ItemRow>("SELECT * FROM order_items WHERE order_id = ? ORDER BY created_at ASC", orderId).map(
    (row) => ({
      id: row.id, orderId: row.order_id, ticketId: row.ticket_id, ticketCode: row.ticket_code,
      menuItemId: row.menu_item_id, itemName: row.item_name,
      itemImageUrl: row.item_image_url, quantity: row.quantity, note: row.note,
    }),
  );
}
function hydrateOrder(row: OrderRow): Order {
  return {
    id: row.id, orderNo: row.order_no, guestName: row.guest_name, seat: row.seat,
    status: row.status, guestToken: row.guest_token,
    createdAt: row.created_at, doneAt: row.done_at, deliveredAt: row.delivered_at,
    items: orderItems(row.id),
  };
}
function getOrderSync(id: string) {
  const row = one<OrderRow>("SELECT * FROM orders WHERE id = ?", id);
  return row ? hydrateOrder(row) : null;
}
function ticketByCode(code: string) {
  return one<TicketRow>("SELECT * FROM tickets WHERE code = ? COLLATE NOCASE", normalizeCode(code));
}
function reservedTickets(token: string, ttlMinutes: number) {
  const cutoff = new Date(Date.now() - ttlMinutes * 60_000).toISOString();
  return all<TicketRow>(
    `SELECT * FROM tickets WHERE reservation_token = ? AND reserved_at IS NOT NULL
       AND reserved_at >= ? AND ordered_at IS NULL ORDER BY code ASC`,
    token, cutoff,
  );
}

export const sqliteRepo: Repo = {
  async listTickets(params: TicketListParams): Promise<TicketListResult> {
    const page = Math.max(1, Math.floor(params.page || 1));
    const pageSize = Math.min(200, Math.max(1, Math.floor(params.pageSize || 50)));
    const search = params.search?.trim().toLocaleLowerCase("vi") || "";
    let tickets = all<TicketRow>("SELECT * FROM tickets ORDER BY created_at DESC").map(toTicket);
    if (search) {
      tickets = tickets.filter((ticket) =>
        [ticket.code, ticket.guestName, ticket.phone || ""].join(" ").toLocaleLowerCase("vi").includes(search),
      );
    }
    switch (params.filter) {
      case "checked_in": tickets = tickets.filter((t) => t.checkedInAt); break;
      case "not_checked_in": tickets = tickets.filter((t) => !t.checkedInAt); break;
      case "ordered": tickets = tickets.filter((t) => t.orderedAt); break;
      case "not_ordered": tickets = tickets.filter((t) => !t.orderedAt); break;
    }
    return {
      items: tickets.slice((page - 1) * pageSize, page * pageSize),
      total: tickets.length, page, pageSize,
    };
  },

  async getTicketById(id) {
    const row = one<TicketRow>("SELECT * FROM tickets WHERE id = ?", id);
    return row ? toTicket(row) : null;
  },

  async getTicketsByCodes(codes) {
    const normalized = [...new Set(codes.map(normalizeCode))];
    if (normalized.length === 0) return [];
    const placeholders = normalized.map(() => "?").join(",");
    return all<TicketRow>(`SELECT * FROM tickets WHERE code IN (${placeholders})`, ...normalized).map(toTicket);
  },

  async createTickets(input: TicketCreateInput) {
    return transaction(() => {
      const quantity = Math.min(50, Math.max(1, Math.trunc(input.quantity || 1)));
      const now = nowIso();
      const ids: string[] = [];
      let next =
        one<{ value: number }>("SELECT COALESCE(MAX(ticket_no), 0) AS value FROM tickets")?.value || 0;
      for (let index = 0; index < quantity; index += 1) {
        next += 1;
        const id = newId();
        run(
          `INSERT INTO tickets (id, code, ticket_no, guest_name, phone, email, note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id, formatTicketNo(next), next, input.guestName.trim(),
          input.phone?.trim() || null, input.email?.trim() || null,
          input.note?.trim() || null, now, now,
        );
        ids.push(id);
      }
      return ids.map((id) => toTicket(one<TicketRow>("SELECT * FROM tickets WHERE id = ?", id)!));
    });
  },

  async updateTicket(id, input) {
    const existing = one<TicketRow>("SELECT * FROM tickets WHERE id = ?", id);
    if (!existing) return null;
    run(
      `UPDATE tickets SET guest_name = ?, phone = ?, email = ?, note = ?, updated_at = ? WHERE id = ?`,
      input.guestName.trim(), input.phone?.trim() || null,
      input.email?.trim() || null, input.note?.trim() || null, nowIso(), id,
    );
    return this.getTicketById(id);
  },

  async deleteTicket(id) {
    return Number(run("DELETE FROM tickets WHERE id = ?", id).changes) > 0;
  },

  async importTicketGroups(rows: TicketImportRow[]): Promise<BulkTicketResult> {
    return transaction(() => {
      const groups: BulkTicketResult["groups"] = [];
      const errors: string[] = [];
      let inserted = 0;
      let skipped = 0;
      const now = nowIso();
      const insert = db().prepare(
        `INSERT INTO tickets
           (id, code, ticket_no, guest_name, phone, email, note, source_key, group_index,
            created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      let next =
        one<{ value: number }>("SELECT COALESCE(MAX(ticket_no), 0) AS value FROM tickets")?.value || 0;

      for (const [position, row] of rows.entries()) {
        const guestName = row.guestName?.trim() || "";
        if (!guestName) {
          errors.push(`Dòng ${position + 1}: thiếu tên khách.`);
          skipped += 1;
          continue;
        }
        const quantity = Math.min(50, Math.max(1, Math.trunc(row.quantity || 1)));
        const sourceKey = row.sourceKey?.trim() || null;

        // Re-running an import must return the codes already handed out.
        if (sourceKey) {
          const existing = all<{ code: string }>(
            `SELECT code FROM tickets WHERE source_key = ? ORDER BY group_index ASC`,
            sourceKey,
          );
          if (existing.length > 0) {
            groups.push({ sourceKey, codes: existing.map((ticket) => ticket.code) });
            continue;
          }
        }

        const codes: string[] = [];
        for (let index = 0; index < quantity; index += 1) {
          next += 1;
          const code = formatTicketNo(next);
          insert.run(
            newId(), code, next, guestName, row.phone?.trim() || null,
            row.email?.trim() || null, row.note?.trim() || null, sourceKey, index, now, now,
          );
          codes.push(code);
          inserted += 1;
        }
        groups.push({ sourceKey, codes });
      }
      return { inserted, updated: 0, skipped, groups, errors };
    });
  },

  async setTicketCheckIn(id, checkedIn) {
    const ticket = one<TicketRow>("SELECT * FROM tickets WHERE id = ?", id);
    if (!ticket) return null;
    if (!checkedIn && ticket.ordered_at) throw new Error("TICKET_ALREADY_ORDERED");
    run(
      "UPDATE tickets SET checked_in_at = ?, updated_at = ? WHERE id = ?",
      checkedIn ? ticket.checked_in_at || nowIso() : null, nowIso(), id,
    );
    return this.getTicketById(id);
  },

  async resetTicketOrder(id) {
    return transaction(() => {
      const ticket = one<TicketRow>("SELECT * FROM tickets WHERE id = ?", id);
      if (!ticket) return { orderId: null, orderDeleted: false };
      const orderId = ticket.order_id;
      run("DELETE FROM order_items WHERE ticket_id = ?", id);
      run(
        `UPDATE tickets SET ordered_at = NULL, order_id = NULL, reserved_at = NULL,
           reservation_token = NULL, updated_at = ? WHERE id = ?`,
        nowIso(), id,
      );
      let orderDeleted = false;
      if (orderId) {
        const remaining = one<{ count: number }>(
          "SELECT COUNT(*) AS count FROM order_items WHERE order_id = ?", orderId,
        );
        if (!remaining || remaining.count === 0) {
          run("DELETE FROM orders WHERE id = ?", orderId);
          orderDeleted = true;
        }
      }
      return { orderId, orderDeleted };
    });
  },

  async listCategoriesWithItems(includeUnavailable) {
    const categories = all<CategoryRow>("SELECT * FROM categories ORDER BY sort_order ASC, created_at ASC").map(toCategory);
    const items = all<MenuRow>(
      `SELECT * FROM menu_items ${includeUnavailable ? "" : "WHERE is_available = 1"}
       ORDER BY sort_order ASC, created_at ASC`,
    ).map(toMenuItem);
    return categories.map((category) => ({
      ...category,
      items: items.filter((item) => item.categoryId === category.id),
    }));
  },

  async createCategory(input) {
    const max = one<{ value: number }>("SELECT COALESCE(MAX(sort_order), 0) AS value FROM categories");
    const id = newId();
    run("INSERT INTO categories (id, name, sort_order, created_at) VALUES (?, ?, ?, ?)",
      id, input.name.trim(), input.sortOrder ?? (max?.value || 0) + 1, nowIso());
    return toCategory(one<CategoryRow>("SELECT * FROM categories WHERE id = ?", id)!);
  },

  async updateCategory(id, input) {
    const existing = one<CategoryRow>("SELECT * FROM categories WHERE id = ?", id);
    if (!existing) return null;
    run("UPDATE categories SET name = ?, sort_order = ? WHERE id = ?",
      input.name.trim(), input.sortOrder ?? existing.sort_order, id);
    return toCategory(one<CategoryRow>("SELECT * FROM categories WHERE id = ?", id)!);
  },

  async deleteCategory(id) {
    return Number(run("DELETE FROM categories WHERE id = ?", id).changes) > 0;
  },

  async createMenuItem(input) {
    const max = one<{ value: number }>(
      "SELECT COALESCE(MAX(sort_order), 0) AS value FROM menu_items WHERE category_id = ?",
      input.categoryId,
    );
    const id = newId();
    run(
      `INSERT INTO menu_items
        (id, category_id, name, description, image_url, is_available, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id, input.categoryId, input.name.trim(), input.description?.trim() || null,
      input.imageUrl?.trim() || null, input.isAvailable === false ? 0 : 1,
      input.sortOrder ?? (max?.value || 0) + 1, nowIso(),
    );
    return toMenuItem(one<MenuRow>("SELECT * FROM menu_items WHERE id = ?", id)!);
  },

  async updateMenuItem(id, input) {
    const existing = one<MenuRow>("SELECT * FROM menu_items WHERE id = ?", id);
    if (!existing) return null;
    run(
      `UPDATE menu_items SET category_id = ?, name = ?, description = ?, image_url = ?,
         is_available = ?, sort_order = ? WHERE id = ?`,
      input.categoryId ?? existing.category_id, input.name?.trim() ?? existing.name,
      input.description !== undefined ? input.description?.trim() || null : existing.description,
      input.imageUrl !== undefined ? input.imageUrl?.trim() || null : existing.image_url,
      input.isAvailable === undefined ? existing.is_available : input.isAvailable ? 1 : 0,
      input.sortOrder ?? existing.sort_order, id,
    );
    return toMenuItem(one<MenuRow>("SELECT * FROM menu_items WHERE id = ?", id)!);
  },

  async deleteMenuItem(id) {
    return Number(run("DELETE FROM menu_items WHERE id = ?", id).changes) > 0;
  },

  async reserveTickets(codes, token, ttlMinutes): Promise<ReserveResult> {
    return transaction(() => {
      const cutoff = new Date(Date.now() - ttlMinutes * 60_000).toISOString();
      const normalized = codes.map(normalizeCode);
      const rows = new Map<string, TicketRow>();
      for (const code of normalized) {
        const row = ticketByCode(code);
        if (row) rows.set(code, row);
      }
      const invalid: InvalidTicket[] = [];
      for (const code of normalized) {
        const ticket = rows.get(code);
        if (!ticket) invalid.push({ code, reason: "NOT_FOUND" });
        else if (ticket.ordered_at) invalid.push({ code, reason: "ALREADY_ORDERED" });
        else if (!ticket.checked_in_at) invalid.push({ code, reason: "NOT_CHECKED_IN" });
        else if (ticket.reserved_at && ticket.reserved_at >= cutoff && ticket.reservation_token !== token) {
          invalid.push({ code, reason: "RESERVED" });
        }
      }
      if (invalid.length > 0) return { ok: false as const, invalid };

      const now = nowIso();
      for (const code of normalized) {
        run("UPDATE tickets SET reserved_at = ?, reservation_token = ?, updated_at = ? WHERE id = ?",
          now, token, now, rows.get(code)!.id);
      }
      return {
        ok: true as const,
        tickets: all<TicketRow>(
          "SELECT * FROM tickets WHERE reservation_token = ? ORDER BY code ASC", token,
        ).map(toTicket),
      };
    });
  },

  async getReservation(token, ttlMinutes) {
    return reservedTickets(token, ttlMinutes).map(toTicket);
  },

  async releaseReservation(token) {
    run(
      `UPDATE tickets SET reserved_at = NULL, reservation_token = NULL, updated_at = ?
       WHERE reservation_token = ? AND ordered_at IS NULL`,
      nowIso(), token,
    );
  },

  async placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
    return transaction(() => {
      const tickets = reservedTickets(input.reservationToken, input.ttlMinutes ?? 15);
      if (tickets.length === 0) {
        return {
          ok: false as const, error: "RESERVATION_EXPIRED" as const,
          message: "Phiên đặt nước đã hết hạn. Vui lòng tải lại trang và nhập lại mã vé.",
        };
      }

      const itemByCode = new Map<string, { menuItemId: string; note: string | null }>();
      for (const item of input.items) {
        const code = normalizeCode(item.code);
        if (itemByCode.has(code)) {
          return { ok: false as const, error: "INVALID_ITEMS" as const, message: "Mỗi mã vé chỉ được chọn một món." };
        }
        itemByCode.set(code, {
          menuItemId: item.menuItemId,
          note: item.note?.trim() || null,
        });
      }
      if (itemByCode.size !== tickets.length || tickets.some((ticket) => !itemByCode.has(ticket.code))) {
        return {
          ok: false as const, error: "INVALID_ITEMS" as const,
          message: "Vui lòng chọn đúng một món nước cho mỗi mã vé.",
        };
      }

      const selected = new Map<string, MenuRow>();
      for (const entry of itemByCode.values()) {
        const row = one<MenuRow>("SELECT * FROM menu_items WHERE id = ? AND is_available = 1", entry.menuItemId);
        if (!row) {
          return {
            ok: false as const, error: "ITEM_UNAVAILABLE" as const,
            message: "Có món vừa được cập nhật hoặc tạm hết. Vui lòng chọn món khác.",
          };
        }
        selected.set(entry.menuItemId, row);
      }

      const orderId = newId();
      const now = nowIso();
      const orderNo =
        (one<{ value: number }>("SELECT COALESCE(MAX(order_no), 0) AS value FROM orders")?.value || 0) + 1;
      run(
        `INSERT INTO orders (id, order_no, guest_name, seat, status, guest_token, created_at)
         VALUES (?, ?, ?, ?, 'new', ?, ?)`,
        orderId, orderNo, input.guestName.trim(), input.seat.trim(), newToken(24), now,
      );

      for (const ticket of tickets) {
        const entry = itemByCode.get(ticket.code)!;
        const menuRow = selected.get(entry.menuItemId)!;
        run(
          `INSERT INTO order_items
            (id, order_id, ticket_id, ticket_code, menu_item_id, item_name, item_image_url,
             quantity, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          newId(), orderId, ticket.id, ticket.code, menuRow.id, menuRow.name, menuRow.image_url,
          entry.note, now,
        );
        const updated = run(
          `UPDATE tickets SET ordered_at = ?, order_id = ?, reserved_at = NULL,
             reservation_token = NULL, updated_at = ?
           WHERE id = ? AND ordered_at IS NULL AND reservation_token = ?`,
          now, orderId, now, ticket.id, input.reservationToken,
        );
        if (Number(updated.changes) !== 1) throw new Error("TICKET_CHANGED");
      }

      return { ok: true as const, order: getOrderSync(orderId)! };
    });
  },

  async listOrders() {
    return all<OrderRow>("SELECT * FROM orders ORDER BY created_at DESC").map(hydrateOrder);
  },

  async getOrder(id) {
    return getOrderSync(id);
  },

  async getOrderByGuestToken(token) {
    const row = one<OrderRow>("SELECT * FROM orders WHERE guest_token = ?", token);
    return row ? hydrateOrder(row) : null;
  },

  async updateOrderStatus(id, status: OrderStatus) {
    const existing = one<OrderRow>("SELECT * FROM orders WHERE id = ?", id);
    if (!existing) return null;
    if (existing.status === status) return getOrderSync(id);
    if (existing.status === "delivered") throw new Error("INVALID_TRANSITION");
    if (status === "done" && existing.status !== "new") throw new Error("INVALID_TRANSITION");
    if (status === "delivered" && existing.status !== "done") throw new Error("INVALID_TRANSITION");

    const now = nowIso();
    if (status === "done") {
      run("UPDATE orders SET status = 'done', done_at = ? WHERE id = ?", now, id);
    } else {
      run("UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ?", now, id);
    }
    return getOrderSync(id);
  },

  async savePushSubscription(input) {
    const now = nowIso();
    run(
      `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, user_agent, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth,
         user_agent = excluded.user_agent, last_seen_at = excluded.last_seen_at`,
      newId(), input.endpoint, input.p256dh, input.auth, input.userAgent?.trim() || null, now, now,
    );
  },

  async deletePushSubscription(endpoint) {
    run("DELETE FROM push_subscriptions WHERE endpoint = ?", endpoint);
  },

  async listPushSubscriptions() {
    return all<{
      id: string; endpoint: string; p256dh: string; auth: string;
      user_agent: string | null; created_at: string; last_seen_at: string;
    }>("SELECT * FROM push_subscriptions ORDER BY created_at ASC").map((row) => ({
      id: row.id, endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth,
      userAgent: row.user_agent, createdAt: row.created_at, lastSeenAt: row.last_seen_at,
    }));
  },

  async getStats(): Promise<Stats> {
    const tickets = one<{ total: number; checked: number; ordered: number }>(
      `SELECT COUNT(*) AS total,
         SUM(CASE WHEN checked_in_at IS NOT NULL THEN 1 ELSE 0 END) AS checked,
         SUM(CASE WHEN ordered_at IS NOT NULL THEN 1 ELSE 0 END) AS ordered
       FROM tickets`,
    );
    const orders = one<{ pending: number; done: number; delivered: number }>(
      `SELECT
         SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done,
         SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered
       FROM orders`,
    );
    return {
      totalTickets: tickets?.total || 0,
      checkedIn: tickets?.checked || 0,
      ordered: tickets?.ordered || 0,
      pendingOrders: orders?.pending || 0,
      doneOrders: orders?.done || 0,
      deliveredOrders: orders?.delivered || 0,
    };
  },

  async getSetting(key) {
    return one<{ value: string }>("SELECT value FROM settings WHERE key = ?", key)?.value || null;
  },

  async setSetting(key, value) {
    run(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      key, value,
    );
  },
};
