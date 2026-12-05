import { NextResponse } from "next/server";
import { adminOnly, apiError } from "@/lib/api";
import { repo } from "@/lib/db";
import type { TicketListFilter } from "@/lib/types";

const SUPPORTED_FILTERS: readonly TicketListFilter[] = [
  "all",
  "checked_in",
  "not_checked_in",
  "ordered",
  "not_ordered",
];

function readFilter(value: string | null): TicketListFilter {
  return SUPPORTED_FILTERS.includes(value as TicketListFilter)
    ? (value as TicketListFilter)
    : "all";
}

function readPositiveNumber(value: string | null, fallback: number) {
  if (!value || value.trim() === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function GET(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const query = new URL(request.url).searchParams;
    const listing = await repo.listTickets({
      search: query.get("search") || "",
      filter: readFilter(query.get("filter")),
      page: readPositiveNumber(query.get("page"), 1),
      pageSize: readPositiveNumber(query.get("pageSize"), 50),
    });
    return NextResponse.json({ ok: true, ...listing });
  } catch (error) {
    return apiError(error);
  }
}
