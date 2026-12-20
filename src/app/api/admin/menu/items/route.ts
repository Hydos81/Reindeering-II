import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";

export async function POST(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const payload = (await request.json().catch(() => null)) as {
      categoryId?: unknown;
      name?: unknown;
      description?: unknown;
      isAvailable?: unknown;
      sortOrder?: unknown;
    } | null;

    const categoryId =
      typeof payload?.categoryId === "string" ? payload.categoryId.trim() : "";
    const name = typeof payload?.name === "string" ? payload.name.trim() : "";
    if (!categoryId) return badRequest("Vui lòng chọn nhóm món.");
    if (!name) return badRequest("Vui lòng nhập tên món.");

    const item = await repo.createMenuItem({
      categoryId,
      name,
      description:
        typeof payload?.description === "string"
          ? payload.description.trim() || null
          : null,
      isAvailable: payload?.isAvailable !== false,
      sortOrder:
        typeof payload?.sortOrder === "number" && Number.isFinite(payload.sortOrder)
          ? payload.sortOrder
          : undefined,
    });
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    return apiError(error);
  }
}
