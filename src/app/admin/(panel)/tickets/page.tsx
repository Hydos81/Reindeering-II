import type { Metadata } from "next";
import { TicketsAdmin } from "@/components/admin/TicketsAdmin";

export const metadata: Metadata = {
  title: "Vé & check-in",
};

export const dynamic = "force-dynamic";

export default function AdminTicketsPage() {
  return <TicketsAdmin />;
}
