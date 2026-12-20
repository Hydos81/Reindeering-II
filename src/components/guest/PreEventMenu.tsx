"use client";

import { useMemo, useState } from "react";
import { Coffee, MapPin, Search, X } from "lucide-react";
import { Brand } from "@/components/Brand";
import { EVENT_NAME, EVENT_VENUE } from "@/lib/config";
import type { CategoryWithItems } from "@/lib/types";

/**
 * Read-only menu shown before the event opens. No ticket form, no countdown,
 * no ordering controls — just the drinks the venue will serve.
 */
export function PreEventMenu({ categories }: { categories: CategoryWithItems[] }) {
  const [search, setSearch] = useState("");
  const sections = useMemo(
    () => categories.filter((category) => category.items.length > 0),
    [categories],
  );
  const total = sections.reduce((sum, category) => sum + category.items.length, 0);

  const query = search.trim().toLocaleLowerCase("vi");
  const filteredSections = useMemo(() => {
    if (!query) return sections;
    return sections
      .map((category) => ({
        ...category,
        items: category.items.filter((item) =>
          `${item.name} ${item.description ?? ""}`
            .toLocaleLowerCase("vi")
            .includes(query),
        ),
      }))
      .filter((category) => category.items.length > 0);
  }, [sections, query]);

  return (
    <div className="min-h-dvh pb-16">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center px-4 py-3 sm:px-6">
          <Brand compact />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="fade-up max-w-2xl">
          <p className="text-sm font-semibold text-terracotta-dark">
            Thực đơn sự kiện
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold leading-[1.05] text-ink sm:text-5xl">
            {`Menu sự kiện "${EVENT_NAME}"`}
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-relaxed text-muted sm:text-base">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 text-terracotta-dark" />
              {EVENT_VENUE}
            </span>
            <span className="text-line">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Coffee className="size-4 text-terracotta-dark" />
              {total} món
            </span>
          </p>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
            Đây là thực đơn tham khảo. Tính năng đặt nước theo vé sẽ mở khi sự kiện bắt đầu.
          </p>
        </div>

        {sections.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-line bg-cream/40 px-5 py-14 text-center">
            <Coffee className="mx-auto size-8 text-terracotta-dark" />
            <p className="mt-3 font-display text-xl font-semibold text-ink">
              Thực đơn đang được cập nhật
            </p>
            <p className="mt-1 text-sm text-muted">
              Quản trị viên chưa thêm món nào cho sự kiện này.
            </p>
          </div>
        ) : (
          <>
            <div className="sticky top-[64px] z-20 -mx-4 mt-7 bg-cream/90 px-4 py-3 backdrop-blur-lg sm:top-[68px] sm:mx-0 sm:rounded-2xl sm:px-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm món nước…"
                  aria-label="Tìm món nước"
                  className="h-11 w-full rounded-xl border border-line bg-paper pl-10 pr-10 text-base outline-none transition placeholder:text-muted focus:border-terracotta focus:ring-4 focus:ring-terracotta/10"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-cream-deep"
                    aria-label="Xoá tìm kiếm"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
              {filteredSections.length > 0 && (
                <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
                  {filteredSections.map((category) => (
                    <a
                      key={category.id}
                      href={`#menu-${category.id}`}
                      className="shrink-0 rounded-full border border-line bg-paper px-4 py-2 text-xs font-semibold text-coffee transition hover:border-terracotta/40 hover:text-terracotta-dark"
                    >
                      {category.name}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {filteredSections.length === 0 ? (
              <div className="mt-6 rounded-3xl border border-dashed border-line bg-cream/40 px-5 py-14 text-center">
                <Search className="mx-auto size-8 text-terracotta-dark" />
                <p className="mt-3 font-display text-xl font-semibold text-ink">
                  Không tìm thấy món phù hợp
                </p>
                <p className="mt-1 text-sm text-muted">
                  Không có món nào khớp với “{search.trim()}”. Thử từ khoá khác hoặc xoá tìm kiếm.
                </p>
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="mt-4 rounded-full border border-line bg-paper px-4 py-2 text-xs font-semibold text-coffee transition hover:border-terracotta/40 hover:text-terracotta-dark"
                >
                  Xoá tìm kiếm
                </button>
              </div>
            ) : (
              <div className="mt-6 space-y-12">
                {filteredSections.map((category) => (
                  <section
                    key={category.id}
                    id={`menu-${category.id}`}
                    className="scroll-mt-52"
                  >
                    <div className="mb-4 flex items-end justify-between gap-4">
                      <h2 className="font-display text-2xl font-semibold text-ink">
                        {category.name}
                      </h2>
                      <span className="text-xs text-muted">{category.items.length} món</span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {category.items.map((item) => (
                        <article
                          key={item.id}
                          className="flex h-full flex-col rounded-3xl border border-line bg-paper p-4 shadow-sm transition hover:border-terracotta/30"
                        >
                          <h3 className="font-display text-xl font-semibold leading-tight text-ink">
                            {item.name}
                          </h3>
                          {item.description ? (
                            <p className="mt-1.5 text-xs leading-relaxed text-muted break-words">
                              {item.description}
                            </p>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
