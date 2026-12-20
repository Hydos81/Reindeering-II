"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Armchair,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Coffee,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import { ItemNote } from "@/components/ItemNote";
import { Modal } from "@/components/Modal";
import { StatusBadge } from "@/components/StatusBadge";
import { Toast } from "@/components/Toast";
import {
  Button,
  Card,
  EmptyState,
  SectionTitle,
  StatCard,
} from "@/components/admin/AdminUi";
import { adminFetch, errorMessage } from "@/lib/admin-client";
import { cn, formatDateTime, formatTime, formatOrderNo, STATUS_LABEL } from "@/lib/format";
import type { Order, OrderStatus } from "@/lib/types";

type OrdersResponse = { ok: true; orders: Order[] };
type Filter = "all" | OrderStatus;
type Notice = { message: string; tone: "success" | "error" | "info" };
type BulkAction = "done" | "delivered";

const BULK_META: Record<
  BulkAction,
  { label: string; done: string; description: string }
> = {
  done: {
    label: "Xong món hàng loạt",
    done: "đã xong món",
    description: "Các đơn đang chờ làm sẽ được đánh dấu đã xong món.",
  },
  delivered: {
    label: "Giao món hàng loạt",
    done: "đã giao",
    description: "Các đơn đã xong món sẽ được đánh dấu đã giao. Đơn chưa xong món sẽ được bỏ qua.",
  },
};

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "new", label: "Chờ làm" },
  { value: "done", label: "Đã xong" },
  { value: "delivered", label: "Đã giao" },
];

const REFRESH_MS = 15_000;

export function OrdersAdmin() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [working, setWorking] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<BulkAction | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const data = await adminFetch<OrdersResponse>("/api/admin/orders");
      setOrders(data.orders);
      setLastUpdated(new Date());
    } catch (error) {
      if (!quiet) {
        setNotice({
          message: errorMessage(error, "Không tải được danh sách đơn."),
          tone: "error",
        });
      }
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await load();
    })();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load, revision]);

  async function updateStatus(order: Order, status: "done" | "delivered") {
    setWorking(order.id);
    try {
      const data = await adminFetch<{ ok: true; order: Order }>(
        `/api/admin/orders/${order.id}`,
        { method: "PATCH", body: JSON.stringify({ status }) },
      );
      setOrders((current) =>
        current.map((row) => (row.id === data.order.id ? data.order : row)),
      );
      setNotice({
        message:
          status === "done"
            ? `Đơn ${formatOrderNo(order.orderNo)} đã xong món.`
            : `Đơn ${formatOrderNo(order.orderNo)} đã được giao.`,
        tone: "success",
      });
      window.setTimeout(() => void load(true), 1200);
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không cập nhật được trạng thái đơn."),
        tone: "error",
      });
      void load(true);
    } finally {
      setWorking(null);
    }
  }

  async function openStaffLink(order: Order) {
    const url = order.staffUrl;
    if (!url) return;
    try {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      if (isIOS) {
        window.location.href = url;
      } else {
        window.open(url, "_blank");
      }
      setNotice({
        message: `Đã mở link nhân sự đơn ${formatOrderNo(order.orderNo)}.`,
        tone: "success",
      });
    } catch {
      setNotice({
        message: "Không thể mở link.",
        tone: "error",
      });
    }
  }

  const counts = useMemo(
    () => ({
      all: orders.length,
      new: orders.filter((order) => order.status === "new").length,
      done: orders.filter((order) => order.status === "done").length,
      delivered: orders.filter((order) => order.status === "delivered").length,
    }),
    [orders],
  );

  const visible = useMemo(() => {
    const needle = search.toLocaleLowerCase("vi");
    return orders
      .filter((order) => filter === "all" || order.status === filter)
      .filter((order) => {
        if (!needle) return true;
        return [
          order.guestName,
          order.seat,
          formatOrderNo(order.orderNo),
          ...order.items.map((item) => `${item.itemName} ${item.ticketCode}`),
        ]
          .join(" ")
          .toLocaleLowerCase("vi")
          .includes(needle);
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
  }, [orders, filter, search]);

  useEffect(() => {
    // Keep batch selection scoped to the current search/filter.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelected(new Set());
  }, [search, filter]);

  const visibleIds = useMemo(() => visible.map((order) => order.id), [visible]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));

  function toggleSelect(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelected((current) => {
      const next = new Set(current);
      if (allVisibleSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  async function runBulk() {
    if (!bulkAction) return;
    const meta = BULK_META[bulkAction];
    setBulkBusy(true);
    try {
      const result = await adminFetch<{
        ok: true;
        updated: number;
        skipped: Array<{ code: string; reason: string }>;
      }>("/api/admin/orders/bulk-actions", {
        method: "POST",
        body: JSON.stringify({ action: bulkAction, ids: [...selected] }),
      });
      const skippedText =
        result.skipped.length > 0
          ? ` Bỏ qua ${result.skipped.length} đơn: ${result.skipped
              .slice(0, 3)
              .map((row) => `${row.code} (${row.reason})`)
              .join(", ")}${result.skipped.length > 3 ? "…" : ""}`
          : "";
      setNotice({
        message: `${meta.done} ${result.updated} đơn.${skippedText}`,
        tone: result.updated > 0 ? "success" : "error",
      });
      setBulkAction(null);
      setSelected(new Set());
      await load(true);
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không thực hiện được thao tác hàng loạt."),
        tone: "error",
      });
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div>
      <SectionTitle
        eyebrow="Vận hành · Pha chế & giao nước"
        title="Đơn nước"
        description="Đơn mới nhất hiện trước. Đánh dấu xong món rồi mới giao. Trang tự làm mới mỗi 15 giây."
        actions={
          <>
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-2 text-xs font-semibold text-muted sm:inline-flex">
              {lastUpdated
                ? `Cập nhật ${formatTime(lastUpdated.toISOString())}`
                : "Đang kết nối…"}
            </span>
            <Button onClick={() => setRevision((value) => value + 1)} loading={loading}>
              <RefreshCw className="size-4" />
              Tải lại
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Tổng đơn" value={counts.all} hint="Toàn bộ đêm nhạc" icon={ClipboardList} tone="coffee" />
        <StatCard label="Chờ làm món" value={counts.new} hint="Cần pha chế" icon={Clock3} tone="gold" />
        <StatCard label="Đã xong món" value={counts.done} hint="Chờ giao" icon={Coffee} tone="terracotta" />
        <StatCard label="Đã giao" value={counts.delivered} hint="Hoàn tất" icon={Truck} tone="sage" />
      </div>

      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-line/70 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative w-full xl:max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Tìm tên khách, chỗ ngồi, món, mã đơn…"
              aria-label="Tìm đơn nước"
              className="h-11 w-full rounded-xl border border-line bg-cream/40 pl-10 pr-10 text-base outline-none transition placeholder:text-muted focus:border-terracotta focus:bg-paper focus:ring-4 focus:ring-terracotta/10"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-cream-deep"
                aria-label="Xoá tìm kiếm"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition",
                  filter === option.value
                    ? "bg-coffee text-cream"
                    : "bg-cream/80 text-muted hover:bg-cream-deep hover:text-ink",
                )}
              >
                {option.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs",
                    filter === option.value
                      ? "bg-white/15 text-cream/80"
                      : "bg-paper text-muted",
                  )}
                >
                  {counts[option.value]}
                </span>
              </button>
            ))}
          </div>
        </div>

        {visible.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 px-4 py-2.5 sm:px-5">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-muted">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAll}
                aria-label="Chọn tất cả đơn đang hiển thị"
                className="size-5 cursor-pointer rounded border-line accent-terracotta"
              />
              Chọn tất cả ({visible.length})
            </label>
            {selected.size > 0 && (
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="rounded-full px-2.5 py-1 text-xs font-semibold text-muted transition hover:bg-cream hover:text-ink"
              >
                Bỏ chọn
              </button>
            )}
          </div>
        )}

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-terracotta/20 bg-terracotta/[0.06] px-4 py-2.5 sm:px-5">
            <span className="mr-1 text-xs font-bold text-coffee">
              Đã chọn {selected.size} đơn
            </span>
            <Button
              size="sm"
              onClick={() => setBulkAction("done")}
              disabled={bulkBusy}
            >
              <CheckCircle2 className="size-3.5" />
              Xong món
            </Button>
            <Button
              size="sm"
              onClick={() => setBulkAction("delivered")}
              disabled={bulkBusy}
            >
              <Truck className="size-3.5" />
              Giao món
            </Button>
          </div>
        )}

        <div className="p-4 sm:p-5">
          {loading && orders.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" />
              Đang tải đơn nước…
            </div>
          ) : visible.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={orders.length === 0 ? "Chưa có đơn nước nào" : "Không có đơn phù hợp"}
              description={
                orders.length === 0
                  ? "Khi khách gửi đơn, nội dung sẽ xuất hiện tại đây."
                  : "Thử từ khoá hoặc trạng thái khác."
              }
            />
          ) : (
            <div className="grid gap-3 xl:grid-cols-2 2xl:grid-cols-3">
              {visible.map((order) => {
                const isDone = order.status !== "new";
                const isDelivered = order.status === "delivered";
                const busy = working === order.id;
                return (
                  <article
                    key={order.id}
                    className={cn(
                      "relative overflow-hidden rounded-2xl border bg-paper transition",
                      order.status === "new" && "border-amber-200/80",
                      order.status === "done" && "border-sky-200/80",
                      order.status === "delivered" && "border-line/80 opacity-80",
                      selected.has(order.id) && "ring-2 ring-terracotta/30",
                    )}
                  >
                    <div
                      className={cn(
                        "h-1",
                        order.status === "new" && "bg-amber-400",
                        order.status === "done" && "bg-sky-400",
                        order.status === "delivered" && "bg-sage",
                      )}
                    />
                    <div className="p-3.5 sm:p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selected.has(order.id)}
                            onChange={() => toggleSelect(order.id)}
                            aria-label={`Chọn đơn ${formatOrderNo(order.orderNo)}`}
                            className="size-5 shrink-0 cursor-pointer rounded border-line accent-terracotta"
                          />
                          <span className="font-mono text-sm font-bold text-ink">
                            {formatOrderNo(order.orderNo)}
                          </span>
                          <span className="text-xs text-muted">
                            {formatTime(order.createdAt)}
                          </span>
                        </div>
                        <StatusBadge status={order.status} />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h2 className="min-w-0 truncate font-display text-xl font-semibold leading-tight text-ink">
                          {order.guestName}
                        </h2>
                        <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2 py-0.5 text-xs font-bold text-coffee ring-1 ring-line">
                          <Armchair className="size-3 text-terracotta-dark" />
                          {order.seat}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                          <UserRound className="size-3" />
                          {order.items.length} vé
                        </span>
                      </div>

                      <div className="mt-3 space-y-2 rounded-xl border border-line/70 bg-cream/40 p-2.5">
                        {order.items.map((item) => (
                          <div key={item.id} className="flex flex-col gap-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <p className="min-w-0 truncate font-semibold text-ink">
                                {item.quantity > 1 ? `${item.quantity}× ` : ""}
                                {item.itemName}
                              </p>
                              <span className="shrink-0 font-mono text-xs text-muted">
                                {item.ticketCode}
                              </span>
                            </div>
                            {item.note && <ItemNote note={item.note} />}
                          </div>
                        ))}
                      </div>

                      <div className="mt-3 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void updateStatus(order, "done")}
                          disabled={isDone || busy}
                          title={STATUS_LABEL.done}
                          aria-label={`${isDone ? "Đã xong món" : "Xong món"} cho đơn ${order.orderNo}`}
                          className={cn(
                            "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition",
                            !isDone
                              ? "bg-ink text-cream hover:bg-coffee"
                              : "bg-sky-50 text-sky-700",
                          )}
                        >
                          {busy ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="size-3.5" />
                          )}
                          {isDone ? "Đã xong món" : "Xong món"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateStatus(order, "delivered")}
                          disabled={!isDone || isDelivered || busy}
                          aria-label={`${isDelivered ? "Đã giao" : "Giao món"} cho đơn ${order.orderNo}`}
                          className={cn(
                            "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition",
                            isDone && !isDelivered
                              ? "bg-sage text-white hover:bg-sage/90"
                              : isDelivered
                                ? "bg-sage-soft text-sage"
                                : "cursor-not-allowed bg-cream text-muted",
                          )}
                        >
                          <Truck className="size-3.5" />
                          {isDelivered ? "Đã giao" : "Giao món"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void openStaffLink(order)}
                          disabled={!order.staffUrl}
                          className="grid size-8 shrink-0 place-items-center rounded-lg border border-line text-muted transition hover:border-terracotta/30 hover:text-terracotta-dark disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Mở link cập nhật đơn cho nhân sự"
                        >
                          <Link2 className="size-3.5" />
                        </button>
                      </div>

                      <p className="mt-2 text-xs text-muted">
                        Tạo lúc {formatDateTime(order.createdAt)}
                        {order.doneAt ? ` · Xong ${formatTime(order.doneAt)}` : ""}
                        {order.deliveredAt ? ` · Giao ${formatTime(order.deliveredAt)}` : ""}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </Card>

      <Modal
        open={bulkAction !== null}
        onClose={() => {
          if (!bulkBusy) setBulkAction(null);
        }}
        title={bulkAction ? BULK_META[bulkAction].label : "Thao tác hàng loạt"}
        description={bulkAction ? `${selected.size} đơn đang được chọn` : undefined}
        size="sm"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button onClick={() => setBulkAction(null)} disabled={bulkBusy}>
              Huỷ
            </Button>
            <Button variant="primary" onClick={() => void runBulk()} disabled={bulkBusy}>
              {bulkBusy && <Loader2 className="size-4 animate-spin" />}
              Xác nhận
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          {bulkAction ? BULK_META[bulkAction].description : ""}
        </p>
      </Modal>

      <Toast message={notice?.message ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />
    </div>
  );
}
