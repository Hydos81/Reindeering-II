/* eslint-disable @next/next/no-img-element */
import { Coffee, MapPin, Music2 } from "lucide-react";
import { Brand } from "@/components/Brand";
import { DrinkArt } from "@/components/DrinkArt";
import { EVENT_NAME, EVENT_VENUE } from "@/lib/config";
import type { CategoryWithItems } from "@/lib/types";

/**
 * Read-only menu shown before the event opens. No ticket form, no countdown,
 * no ordering controls — just the drinks the venue will serve.
 */
export function PreEventMenu({ categories }: { categories: CategoryWithItems[] }) {
  const sections = categories.filter((category) => category.items.length > 0);
  const total = sections.reduce((sum, category) => sum + category.items.length, 0);

  return (
    <div className="min-h-dvh pb-16">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <Brand compact />
          </div>
          <span className="hidden max-w-[52vw] shrink-0 items-center gap-1.5 truncate rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-coffee sm:inline-flex">
            <Music2 className="size-3.5 shrink-0 text-terracotta-dark" />
            <span className="truncate">{EVENT_NAME}</span>
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="fade-up max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-terracotta-dark">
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
            <div className="no-scrollbar sticky top-[64px] z-20 -mx-4 mt-7 flex gap-2 overflow-x-auto bg-cream/85 px-4 py-3 backdrop-blur-lg sm:top-[68px] sm:mx-0 sm:rounded-2xl sm:px-3">
              {sections.map((category) => (
                <a
                  key={category.id}
                  href={`#menu-${category.id}`}
                  className="shrink-0 rounded-full border border-line bg-paper px-4 py-2 text-xs font-semibold text-coffee transition hover:border-terracotta/40 hover:text-terracotta-dark"
                >
                  {category.name}
                </a>
              ))}
            </div>

            <div className="mt-6 space-y-12">
              {sections.map((category) => (
                <section
                  key={category.id}
                  id={`menu-${category.id}`}
                  className="scroll-mt-40"
                >
                  <div className="mb-4 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.2em] text-terracotta-dark">
                        Thực đơn
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-semibold text-ink">
                        {category.name}
                      </h2>
                    </div>
                    <span className="text-xs text-muted">{category.items.length} món</span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {category.items.map((item) => (
                      <article
                        key={item.id}
                        className="flex flex-col h-full overflow-hidden rounded-3xl border border-line bg-paper shadow-sm transition hover:border-terracotta/30"
                      >
                        <div className="relative aspect-[16/9] shrink-0 overflow-hidden">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              loading="lazy"
                              className="size-full object-cover"
                            />
                          ) : (
                            <DrinkArt name={item.name} className="size-full" />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-coffee/20 via-transparent to-transparent" />
                        </div>
                        <div className="flex flex-1 flex-col p-4">
                          <h3 className="font-display text-xl font-semibold leading-tight text-ink">
                            {item.name}
                          </h3>
                          {item.description ? (
                            <p className="mt-1.5 text-xs leading-relaxed text-muted break-words">
                              {item.description}
                            </p>
                          ) : null}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
