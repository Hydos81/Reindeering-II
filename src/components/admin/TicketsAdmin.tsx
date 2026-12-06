"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock3,
  Coffee,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Ticket as TicketIcon,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { Modal } from "@/components/Modal";
import { Toast } from "@/components/Toast";
import {
  Button,
  Card,
  EmptyState,
  Field,
  SectionTitle,
  StatCard,
  fieldClass,
} from "@/components/admin/AdminUi";
import { adminFetch, errorMessage } from "@/lib/admin-client";
import type { OverviewData } from "@/lib/admin-types";
import { cn, formatDateTime, formatTicketNo, formatTime } from "@/lib/format";
import type { Ticket, TicketListFilter } from "@/lib/types";

type TicketListResponse = {
  ok: true;
  items: Ticket[];
  total: number;
  page: number;
  pageSize: number;
};

type Notice = { message: string; tone: "success" | "error" | "info" };

type BulkAction = "check_in" | "undo_check_in" | "delete" | "reset";

const BULK_META: Record<BulkAction, { label: string; done: string; tone: "warning" | "danger" }> = {
  check_in: { label: "Check-in hàng loạt", done: "đã check-in", tone: "warning" },
  undo_check_in: { label: "Bỏ check-in hàng loạt", done: "đã bỏ check-in", tone: "warning" },
  delete: { label: "Xoá hàng loạt", done: "đã xoá", tone: "danger" },
  reset: { label: "Hoàn tác hàng loạt", done: "đã hoàn tác", tone: "danger" },
};

const FILTERS: Array<{ value: TicketListFilter; label: string }> = [
  { value: "all", label: "Tất cả vé" },
  { value: "not_checked_in", label: "Chưa check-in" },
  { value: "checked_in", label: "Đã check-in" },
  { value: "not_ordered", label: "Chưa đặt nước" },
  { value: "ordered", label: "Đã đặt nước" },
];

const PAGE_SIZE = 50;

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

export function TicketsAdmin() {
  const [list, setList] = useState<TicketListResponse | null>(null);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<TicketListFilter>("all");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<string | null>(null);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<Ticket | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Ticket | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<BulkAction | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadOverview = useCallback(async () => {
    try {
      setOverview(await adminFetch<OverviewData>("/api/admin/overview"));
    } catch {
      // The ticket table stays usable even if the summary is unavailable.
    }
  }, []);

  useEffect(() => {
    // Mount-time fetch; the async loader updates state after the effect returns.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      const params = new URLSearchParams({
        search,
        filter,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      try {
        const result = await adminFetch<TicketListResponse>(
          `/api/admin/tickets?${params.toString()}`,
        );
        if (!active) return;
        if (result.total > 0 && result.items.length === 0 && page > 1) {
          setPage(Math.max(1, Math.ceil(result.total / result.pageSize)));
          return;
        }
        setList(result);
      } catch (error) {
        if (!active) return;
        setNotice({
          message: errorMessage(error, "Không tải được danh sách vé."),
          tone: "error",
        });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [search, filter, page, revision]);

  function refresh() {
    setRevision((value) => value + 1);
    void loadOverview();
  }

  useEffect(() => {
    // Keep batch selection scoped to the current search/filter.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelected(new Set());
  }, [search, filter]);

  function toggleSelect(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const pageIds = (list?.items ?? []).map((ticket) => ticket.id);
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  function toggleSelectAll() {
    setSelected((current) => {
      const next = new Set(current);
      if (allPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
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
      }>("/api/admin/tickets/bulk-actions", {
        method: "POST",
        body: JSON.stringify({ action: bulkAction, ids: [...selected] }),
      });
      const skippedText =
        result.skipped.length > 0
          ? ` Bỏ qua ${result.skipped.length} vé: ${result.skipped
              .slice(0, 3)
              .map((row) => `${row.code} (${row.reason})`)
              .join(", ")}${result.skipped.length > 3 ? "…" : ""}`
          : "";
      setNotice({
        message: `${meta.done} ${result.updated} vé.${skippedText}`,
        tone: result.updated > 0 ? "success" : "error",
      });
      setBulkAction(null);
      setSelected(new Set());
      refresh();
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không thực hiện được thao tác hàng loạt."),
        tone: "error",
      });
    } finally {
      setBulkBusy(false);
    }
  }

  async function toggleCheckIn(ticket: Ticket) {
    const key = `checkin:${ticket.id}`;
    setWorking(key);
    try {
      await adminFetch(`/api/admin/tickets/${ticket.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "check_in",
          checkedIn: !ticket.checkedInAt,
        }),
      });
      setNotice({
        message: ticket.checkedInAt
          ? `Đã bỏ check-in vé ${ticket.code}.`
          : `Đã check-in vé ${ticket.code}.`,
        tone: "success",
      });
      refresh();
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không cập nhật được check-in."),
        tone: "error",
      });
    } finally {
      setWorking(null);
    }
  }

  async function confirmReset() {
    if (!resetTarget) return;
    setWorking(`reset:${resetTarget.id}`);
    try {
      await adminFetch(`/api/admin/tickets/${resetTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "reset" }),
      });
      setNotice({
        message: `Đã hoàn tác đơn của vé ${resetTarget.code}.`,
        tone: "success",
      });
      setResetTarget(null);
      refresh();
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không hoàn tác được đơn nước."),
        tone: "error",
      });
    } finally {
      setWorking(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setWorking(`delete:${deleteTarget.id}`);
    try {
      await adminFetch(`/api/admin/tickets/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setNotice({ message: `Đã xoá vé ${deleteTarget.code}.`, tone: "success" });
      setDeleteTarget(null);
      refresh();
    } catch (error) {
      setNotice({ message: errorMessage(error, "Không xoá được vé."), tone: "error" });
    } finally {
      setWorking(null);
    }
  }

  const totalPages = Math.max(
    1,
    Math.ceil((list?.total ?? 0) / (list?.pageSize ?? PAGE_SIZE)),
  );
  const stats = overview?.stats;

  return (
    <div>
      <SectionTitle
        eyebrow="Vận hành · Vé & check-in"
        title="Check-in & danh sách vé"
        description="Tạo danh sách mã vé cho đêm nhạc, xác nhận check-in tại cửa và theo dõi vé đã đặt nước."
        actions={
          <>
            <Button onClick={refresh} loading={loading}>
              <RefreshCw className="size-4" />
              <span className="hidden sm:inline">Tải lại</span>
            </Button>
            <Button variant="primary" onClick={() => setGenerateOpen(true)}>
              <Plus className="size-4" />
              Tạo vé
            </Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard
          label="Tổng số vé"
          value={stats?.totalTickets ?? "—"}
          hint="Mã vé đã tạo"
          icon={TicketIcon}
          tone="coffee"
        />
        <StatCard
          label="Đã check-in"
          value={stats?.checkedIn ?? "—"}
          hint={stats ? `${percent(stats.checkedIn, stats.totalTickets)}% tổng vé` : undefined}
          icon={BadgeCheck}
          tone="sage"
        />
        <StatCard
          label="Đã đặt nước"
          value={stats?.ordered ?? "—"}
          hint={stats ? `${percent(stats.ordered, stats.totalTickets)}% tổng vé` : undefined}
          icon={Coffee}
          tone="terracotta"
        />
        <StatCard
          label="Đơn chờ làm"
          value={stats?.pendingOrders ?? "—"}
          hint={
            stats ? `${stats.doneOrders} xong · ${stats.deliveredOrders} đã giao` : undefined
          }
          icon={Clock3}
          tone="gold"
        />
      </div>

      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-line/70 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative w-full xl:max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Tìm mã vé…"
              aria-label="Tìm mã vé"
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
          <div className="flex items-center gap-2">
            <label htmlFor="ticket-filter" className="text-xs font-bold uppercase tracking-wide text-muted">
              Lọc
            </label>
            <select
              id="ticket-filter"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value as TicketListFilter);
                setPage(1);
              }}
              className={`${fieldClass} w-full min-w-0 sm:w-52`}
            >
              {FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-terracotta/20 bg-terracotta/[0.06] px-4 py-2.5 sm:px-5">
            <span className="mr-1 text-xs font-bold text-coffee">
              Đã chọn {selected.size} vé
            </span>
            <Button
              size="sm"
              onClick={() => setBulkAction("check_in")}
              disabled={bulkBusy}
            >
              <CheckCircle2 className="size-3.5" />
              Check-in
            </Button>
            <Button
              size="sm"
              onClick={() => setBulkAction("undo_check_in")}
              disabled={bulkBusy}
            >
              <Circle className="size-3.5" />
              Bỏ check-in
            </Button>
            <Button
              size="sm"
              onClick={() => setBulkAction("reset")}
              disabled={bulkBusy}
            >
              <RotateCcw className="size-3.5" />
              Hoàn tác
            </Button>
            <Button
              size="sm"
              onClick={() => setBulkAction("delete")}
              disabled={bulkBusy}
            >
              <Trash2 className="size-3.5" />
              Xoá
            </Button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="ml-auto rounded-full px-2.5 py-1 text-xs font-semibold text-muted transition hover:bg-cream hover:text-ink"
            >
              Bỏ chọn
            </button>
          </div>
        )}

        {loading && !list ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted">
            <Loader2 className="size-4 animate-spin" />
            Đang tải danh sách vé…
          </div>
        ) : (list?.items.length ?? 0) === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={TicketIcon}
              title={search ? "Không tìm thấy vé phù hợp" : "Chưa có vé nào"}
              description={
                search
                  ? "Thử từ khoá khác hoặc đổi bộ lọc."
                  : "Tạo danh sách mã vé theo số lượng để bắt đầu."
              }
              action={
                <Button variant="primary" onClick={() => setGenerateOpen(true)}>
                  <Plus className="size-4" />
                  Tạo vé
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-line/60 bg-cream/50 text-xs font-bold uppercase tracking-[0.12em] text-muted">
                  <tr>
                    <th className="w-10 px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={toggleSelectAll}
                        aria-label="Chọn tất cả vé trên trang"
                        className="size-5 cursor-pointer rounded border-line accent-terracotta"
                      />
                    </th>
                    <th className="px-5 py-2.5">Mã vé</th>
                    <th className="px-4 py-2.5">Check-in</th>
                    <th className="px-4 py-2.5">Nước</th>
                    <th className="px-5 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className={cn("divide-y divide-line/60", loading && "opacity-60")}>
                  {list?.items.map((ticket) => (
                    <tr key={ticket.id} className="transition hover:bg-cream/30">
                      <td className="px-3 py-3.5 align-top">
                        <input
                          type="checkbox"
                          checked={selected.has(ticket.id)}
                          onChange={() => toggleSelect(ticket.id)}
                          aria-label={`Chọn vé ${ticket.code}`}
                          className="mt-1 size-5 cursor-pointer rounded border-line accent-terracotta"
                        />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "grid size-9 shrink-0 place-items-center rounded-xl",
                              ticket.orderedAt
                                ? "bg-sage-soft text-sage"
                                : ticket.checkedInAt
                                  ? "bg-gold-soft text-coffee"
                                  : "bg-cream text-muted",
                            )}
                          >
                            {ticket.orderedAt ? (
                              <Coffee className="size-4" />
                            ) : (
                              <TicketIcon className="size-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate font-mono text-sm font-bold tracking-wide text-terracotta-dark">
                                {ticket.code}
                              </p>
                              {ticket.orderedAt && (
                                <span className="rounded-full bg-sage-soft px-2 py-0.5 text-xs font-bold uppercase text-sage">
                                  Đã dùng
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-muted">
                              {formatDateTime(ticket.createdAt)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <CheckInButton
                          ticket={ticket}
                          working={working}
                          onToggle={() => void toggleCheckIn(ticket)}
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <OrderState ticket={ticket} />
                      </td>
                      <td className="px-5 py-3.5">
                        <RowActions
                          ticket={ticket}
                          working={working}
                          onReset={() => setResetTarget(ticket)}
                          onDelete={() => setDeleteTarget(ticket)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={cn("divide-y divide-line/60 lg:hidden", loading && "opacity-60")}>
              {list?.items.map((ticket) => (
                <div key={ticket.id} className="px-4 py-4 sm:px-5">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selected.has(ticket.id)}
                      onChange={() => toggleSelect(ticket.id)}
                      aria-label={`Chọn vé ${ticket.code}`}
                      className="mt-2.5 size-5 shrink-0 cursor-pointer rounded border-line accent-terracotta"
                    />
                    <span
                      className={cn(
                        "mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl",
                        ticket.orderedAt
                          ? "bg-sage-soft text-sage"
                          : "bg-cream text-muted",
                      )}
                    >
                      <TicketIcon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm font-bold text-terracotta-dark">
                        {ticket.code}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {formatDateTime(ticket.createdAt)}
                      </p>
                    </div>
                    <RowActions
                      ticket={ticket}
                      working={working}
                      onReset={() => setResetTarget(ticket)}
                      onDelete={() => setDeleteTarget(ticket)}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 pl-12">
                    <CheckInButton
                      ticket={ticket}
                      working={working}
                      onToggle={() => void toggleCheckIn(ticket)}
                    />
                    <OrderState ticket={ticket} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="flex flex-col gap-3 border-t border-line/70 bg-cream/35 px-4 py-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="flex items-center gap-2">
            {loading && list && <Loader2 className="size-3.5 animate-spin" />}
            {list
              ? `${list.total.toLocaleString("vi-VN")} vé · Trang ${list.page}/${totalPages}`
              : "Đang tải…"}
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              <ChevronLeft className="size-3.5" />
              Trước
            </Button>
            <Button
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            >
              Sau
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      <GenerateDialog
        key={generateOpen ? "generate-open" : "generate-closed"}
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        onGenerated={(message) => {
          setGenerateOpen(false);
          setNotice({ message, tone: "success" });
          refresh();
        }}
      />

      <ConfirmModal
        open={Boolean(resetTarget)}
        title="Hoàn tác đặt nước?"
        description={resetTarget ? resetTarget.code : undefined}
        tone="warning"
        confirmLabel="Hoàn tác"
        busy={working !== null}
        onConfirm={() => void confirmReset()}
        onClose={() => {
          if (!working) setResetTarget(null);
        }}
      >
        <div className="space-y-3 text-sm leading-relaxed text-muted">
          <p>
            Món của vé này sẽ được gỡ khỏi đơn hiện tại để khách có thể đặt lại.
            Nếu đơn chỉ còn món này, toàn bộ đơn sẽ bị xoá.
          </p>
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            Chỉ dùng khi thao tác nhầm. Khách có thể đã thấy đơn này.
          </div>
        </div>
      </ConfirmModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xoá vé này?"
        description={deleteTarget ? deleteTarget.code : undefined}
        tone="danger"
        confirmLabel="Xoá vé"
        busy={working !== null}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!working) setDeleteTarget(null);
        }}
      >
        <p className="text-sm leading-relaxed text-muted">
          Vé sẽ bị xoá vĩnh viễn khỏi danh sách. Đơn nước đã ghi nhận trước đó
          vẫn giữ lại trong lịch sử.
        </p>
      </ConfirmModal>

      <ConfirmModal
        open={Boolean(bulkAction)}
        title={bulkAction ? BULK_META[bulkAction].label : "Thao tác hàng loạt"}
        description={
          bulkAction ? `${selected.size} vé đang được chọn` : undefined
        }
        tone={bulkAction ? BULK_META[bulkAction].tone : "warning"}
        confirmLabel="Thực hiện"
        busy={bulkBusy}
        onConfirm={() => void runBulk()}
        onClose={() => {
          if (!bulkBusy) setBulkAction(null);
        }}
      >
        <div className="space-y-3 text-sm leading-relaxed text-muted">
          {bulkAction === "check_in" && (
            <p>
              Các vé chưa check-in sẽ được xác nhận. Vé đã check-in trước đó được
              bỏ qua.
            </p>
          )}
          {bulkAction === "undo_check_in" && (
            <p>
              Các vé sẽ trở về trạng thái chưa check-in. Vé đã đặt nước được bỏ
              qua để không làm mất đơn.
            </p>
          )}
          {bulkAction === "delete" && (
            <p>
              Vé sẽ bị xoá vĩnh viễn. Vé đã đặt nước được bỏ qua để tránh đơn bị
              mồ côi.
            </p>
          )}
          {bulkAction === "reset" && (
            <p>
              Món của các vé đã đặt nước sẽ được gỡ khỏi đơn hiện tại. Đơn chỉ
              còn món này sẽ bị xoá; vé chưa đặt nước được bỏ qua.
            </p>
          )}
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            Vé không hợp lệ với thao tác này sẽ được bỏ qua và báo lại sau khi
            chạy.
          </div>
        </div>
      </ConfirmModal>

      <Toast message={notice?.message ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />
    </div>
  );
}

function CheckInButton({
  ticket,
  working,
  onToggle,
}: {
  ticket: Ticket;
  working: string | null;
  onToggle: () => void;
}) {
  const busy = working === `checkin:${ticket.id}`;
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        disabled={working !== null}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide ring-1 ring-inset transition disabled:opacity-60",
          ticket.checkedInAt
            ? "bg-sage-soft text-sage ring-sage/20 hover:bg-sage/15"
            : "bg-cream text-muted ring-line hover:bg-gold-soft hover:text-coffee",
        )}
      >
        {busy ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : ticket.checkedInAt ? (
          <CheckCircle2 className="size-3.5" />
        ) : (
          <Circle className="size-3.5" />
        )}
        {ticket.checkedInAt ? "Đã check-in" : "Check-in"}
      </button>
      <p className="mt-1 text-xs text-muted">
        {ticket.checkedInAt ? formatTime(ticket.checkedInAt) : "Chưa xác nhận"}
      </p>
    </div>
  );
}

function OrderState({ ticket }: { ticket: Ticket }) {
  if (!ticket.orderedAt) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-cream px-2.5 py-1 text-xs font-bold uppercase text-muted ring-1 ring-inset ring-line">
        <Circle className="size-3" />
        Chưa đặt
      </span>
    );
  }
  return (
    <div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-soft px-2.5 py-1 text-xs font-bold uppercase text-sage ring-1 ring-inset ring-sage/20">
        <Coffee className="size-3" />
        Đã đặt
      </span>
      <p className="mt-1 text-xs text-muted">{formatTime(ticket.orderedAt)}</p>
    </div>
  );
}

function RowActions({
  ticket,
  working,
  onReset,
  onDelete,
}: {
  ticket: Ticket;
  working: string | null;
  onReset: () => void;
  onDelete: () => void;
}) {
  const iconButton =
    "grid size-8 place-items-center rounded-lg border border-line bg-paper text-muted transition hover:border-coffee/20 hover:text-coffee disabled:opacity-50";
  return (
    <div className="flex items-center justify-end gap-1.5">
      {ticket.orderedAt && (
        <button
          type="button"
          onClick={onReset}
          disabled={working !== null}
          className={cn(iconButton, "text-amber-700 hover:border-amber-300 hover:bg-amber-50")}
          title="Hoàn tác đặt nước"
        >
          {working === `reset:${ticket.id}` ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <RotateCcw className="size-3.5" />
          )}
        </button>
      )}
      <button
        type="button"
        onClick={onDelete}
        disabled={working !== null || Boolean(ticket.orderedAt)}
        className={cn(iconButton, "hover:border-red-200 hover:bg-red-50 hover:text-red-600")}
        title={
          ticket.orderedAt
            ? "Hoàn tác đơn nước trước khi xoá vé"
            : "Xoá vé"
        }
      >
        {working === `delete:${ticket.id}` ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Trash2 className="size-3.5" />
        )}
      </button>
    </div>
  );
}

function ConfirmModal({
  open,
  title,
  description,
  children,
  tone,
  confirmLabel,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  children: React.ReactNode;
  tone: "warning" | "danger";
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} size="sm">
      {children}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button onClick={onClose} disabled={busy}>
          Giữ nguyên
        </Button>
        <Button
          variant="danger"
          onClick={onConfirm}
          disabled={busy}
          className={tone === "warning" ? "bg-amber-600 hover:bg-amber-700" : undefined}
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

function GenerateDialog({
  open,
  onClose,
  onGenerated,
}: {
  open: boolean;
  onClose: () => void;
  onGenerated: (message: string) => void;
}) {
  const [quantity, setQuantity] = useState("100");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = Math.trunc(Number(quantity) || 0);
  const valid = parsed >= 1 && parsed <= 1000;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError(null);
    try {
      const result = await adminFetch<{ ok: true; count: number }>(
        "/api/admin/tickets/generate",
        {
          method: "POST",
          body: JSON.stringify({ quantity: parsed }),
        },
      );
      onGenerated(
        result.count > 0
          ? `Đã tạo ${result.count} vé: ${formatTicketNo(0)} → ${formatTicketNo(result.count)}.`
          : "Đã tạo danh sách vé.",
      );
    } catch (saveError) {
      setError(errorMessage(saveError, "Không tạo được danh sách vé."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Tạo danh sách vé"
      description="Mã vé bắt đầu lại từ RDR-0, không nối tiếp danh sách cũ."
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="ticket-generate-form"
            disabled={saving || !valid}
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            Tạo vé
          </Button>
        </div>
      }
    >
      <form id="ticket-generate-form" onSubmit={(event) => void submit(event)} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        )}
        <Field
          label="Số lượng vé"
          htmlFor="ticket-generate-quantity"
          hint="Từ 1 đến 1000 vé. Mỗi vé nhận một mã riêng theo thứ tự."
        >
          <input
            id="ticket-generate-quantity"
            type="number"
            min={1}
            max={1000}
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className={fieldClass}
            required
          />
        </Field>
        <div className="rounded-xl border border-line bg-cream/50 px-3 py-2.5 text-xs leading-relaxed text-coffee">
          {valid ? (
            <p>
              Sẽ tạo <strong>{parsed}</strong> vé:{" "}
              <span className="font-mono font-bold">{formatTicketNo(0)}</span> →{" "}
              <span className="font-mono font-bold">{formatTicketNo(parsed - 1)}</span>
            </p>
          ) : (
            <p>Nhập số lượng từ 1 đến 1000 để xem trước danh sách mã vé.</p>
          )}
        </div>
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          Danh sách vé hiện tại sẽ được thay thế. Chỉ tạo lại được khi chưa có vé
          nào được check-in hoặc đặt nước.
        </div>
      </form>
    </Modal>
  );
}
