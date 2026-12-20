import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";

type MenuItemPatch = {
  categoryId?: unknown;
  name?: unknown;
  description?: unknown;
  isAvailable?: unknown;
  sortOrder?: unknown;
};

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const { id } = await params;
    const payload = (await request.json().catch(() => null)) as
      | MenuItemPatch
      | null;
    if (!payload || typeof payload !== "object") {
      return badRequest("Dữ liệu không hợp lệ.");
    }

    const item = await repo.updateMenuItem(id, {
      categoryId:
        typeof payload.categoryId === "string" && payload.categoryId.trim()
          ? payload.categoryId.trim()
          : undefined,
      name:
        typeof payload.name === "string" && payload.name.trim()
          ? payload.name.trim()
          : undefined,
      description:
        payload.description === undefined
          ? undefined
          : typeof payload.description === "string"
            ? payload.description.trim() || null
            : null,
      isAvailable:
        typeof payload.isAvailable === "boolean" ? payload.isAvailable : undefined,
      sortOrder:
        typeof payload.sortOrder === "number" && Number.isFinite(payload.sortOrder)
          ? payload.sortOrder
          : undefined,
    });
    if (!item) return NextResponse.json({ error: "Không tìm thấy món." }, { status: 404 });
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const { id } = await params;
    const removed = await repo.deleteMenuItem(id);
    if (!removed) return NextResponse.json({ error: "Không tìm thấy món." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
