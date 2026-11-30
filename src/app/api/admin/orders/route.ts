import { NextResponse } from "next/server";
import { adminOnly, apiError } from "@/lib/api";
import { baseUrlFromRequest } from "@/lib/auth";
import { repo } from "@/lib/db";
import { staffOrderUrl } from "@/lib/staff-link";

export async function GET(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const orders = await repo.listOrders();
    const baseUrl = baseUrlFromRequest(request);
    return NextResponse.json(
      {
        ok: true,
        orders: orders.map((order) => ({
          ...order,
          staffUrl: staffOrderUrl(baseUrl, order.id),
        })),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
