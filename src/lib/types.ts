// Shared domain types. The same shapes are used by the SQLite and Supabase
// repositories, by API routes and by the client components.

export type OrderStatus = "new" | "done" | "delivered";

export type Ticket = {
  id: string;
  code: string;
  ticketNo: number;
  guestName: string;
  phone: string | null;
  email: string | null;
  note: string | null;
  sourceKey: string | null;
  groupIndex: number | null;
  checkedInAt: string | null;
  orderedAt: string | null;
  orderId: string | null;
  reservedAt: string | null;
  reservationToken: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Category = {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: string;
};

export type MenuItem = {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  isAvailable: boolean;
  sortOrder: number;
  createdAt: string;
};

export type CategoryWithItems = Category & { items: MenuItem[] };

export type OrderItem = {
  id: string;
  orderId: string;
  ticketId: string;
  ticketCode: string;
  menuItemId: string | null;
  itemName: string;
  itemImageUrl: string | null;
  quantity: number;
  note: string | null;
};

export type Order = {
  id: string;
  orderNo: number;
  guestName: string;
  seat: string;
  status: OrderStatus;
  guestToken: string;
  staffUrl?: string;
  createdAt: string;
  doneAt: string | null;
  deliveredAt: string | null;
  items: OrderItem[];
};

export type TicketDetails = {
  guestName: string;
  phone?: string | null;
  email?: string | null;
  note?: string | null;
};

export type TicketCreateInput = TicketDetails & { quantity?: number };

export type TicketImportRow = {
  sourceKey?: string | null;
  guestName: string;
  phone?: string | null;
  email?: string | null;
  quantity?: number;
  note?: string | null;
};

export type TicketImportGroup = {
  sourceKey: string | null;
  codes: string[];
};

export type TicketListFilter =
  | "all"
  | "checked_in"
  | "not_checked_in"
  | "ordered"
  | "not_ordered";

export type TicketListParams = {
  search?: string;
  filter?: TicketListFilter;
  page?: number;
  pageSize?: number;
};

export type TicketListResult = {
  items: Ticket[];
  total: number;
  page: number;
  pageSize: number;
};

export type InvalidTicketReason =
  | "NOT_FOUND"
  | "NOT_CHECKED_IN"
  | "ALREADY_ORDERED"
  | "RESERVED";

export type InvalidTicket = { code: string; reason: InvalidTicketReason };

export type ReserveResult =
  | { ok: true; tickets: Ticket[] }
  | { ok: false; invalid: InvalidTicket[] };

export type PlaceOrderInput = {
  guestName: string;
  seat: string;
  reservationToken: string;
  items: Array<{ code: string; menuItemId: string; note?: string | null }>;
  ttlMinutes?: number;
};

export type PlaceOrderResult =
  | { ok: true; order: Order }
  | {
      ok: false;
      error:
        | "RESERVATION_EXPIRED"
        | "ITEM_UNAVAILABLE"
        | "INVALID_ITEMS"
        | "ALREADY_ORDERED";
      message: string;
    };

export type Stats = {
  totalTickets: number;
  checkedIn: number;
  ordered: number;
  pendingOrders: number;
  doneOrders: number;
  deliveredOrders: number;
};

export type BulkTicketResult = {
  inserted: number;
  updated: number;
  skipped: number;
  groups: TicketImportGroup[];
  errors: string[];
};

export type PushSubscriptionRecord = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
};
