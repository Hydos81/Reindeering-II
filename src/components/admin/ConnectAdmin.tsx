"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Image as ImageIcon,
  Link2,
  Loader2,
  QrCode,
  Send,
  Settings2,
  Smartphone,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { Toast } from "@/components/Toast";
import { Badge, Button, Card, SectionTitle } from "@/components/admin/AdminUi";
import { adminFetch, errorMessage } from "@/lib/admin-client";
import type { OverviewData } from "@/lib/admin-types";
import { APP_URL } from "@/lib/config";
import { pushPermission, pushSupport, subscribeToPush, unsubscribeFromPush } from "@/lib/push-client";
import { cn } from "@/lib/format";

type Notice = { message: string; tone: "success" | "error" | "info" };

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Badge tone={ok ? "sage" : "gold"}>
      {ok ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
      {label}
    </Badge>
  );
}

function CopyButton({
  value,
  label,
  onCopied,
}: {
  value: string;
  label?: string;
  onCopied: (message: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied("Đã sao chép vào bộ nhớ tạm.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopied("Trình duyệt không cho phép sao chép.");
    }
  }

  return (
    <Button size="sm" onClick={() => void copy()}>
      {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
      {copied ? "Đã chép" : (label ?? "Sao chép")}
    </Button>
  );
}

function Panel({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card padded={false}>
      <div className="flex items-start gap-3 border-b border-line/70 bg-cream/40 px-4 py-4 sm:px-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-coffee text-cream">
          <Icon className="size-4" />
        </span>
        <div>
          <h2 className="font-display text-2xl font-semibold leading-tight text-ink">
            {title}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>
        </div>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </Card>
  );
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="mt-2 space-y-2.5 text-xs leading-relaxed text-muted">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-cream text-[10px] font-bold text-coffee">
            {index + 1}
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

export function ConnectAdmin() {
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [subscribing, setSubscribing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [unsubscribing, setUnsubscribing] = useState(false);
  const [appUrl, setAppUrl] = useState("");
  const [appUrlSaving, setAppUrlSaving] = useState(false);
  const [appUrlTesting, setAppUrlTesting] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrUrl, setQrUrl] = useState(APP_URL);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const data = await adminFetch<OverviewData>("/api/admin/overview");
      setOverview(data);
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không tải được thông tin kết nối."),
        tone: "error",
      });
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await adminFetch<OverviewData>("/api/admin/overview");
        if (!cancelled) setOverview(data);
      } catch (error) {
        if (!cancelled) {
          setNotice({
            message: errorMessage(error, "Không tải được thông tin kết nối."),
            tone: "error",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await adminFetch<{ url?: string }>("/api/admin/sheets-app");
        if (!cancelled) setAppUrl(data.url ?? "");
      } catch {
        // Không chặn trang Kết nối nếu chưa đọc được cấu hình.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const local = (value: string) =>
        value.includes("localhost") || value.includes("127.0.0.1");
      const origin = window.location.origin;
      const target = local(APP_URL) && !local(origin) ? origin : APP_URL;
      try {
        const QRCode = (await import("qrcode")).default;
        const dataUrl = await QRCode.toDataURL(target, {
          width: 400,
          margin: 2,
          errorCorrectionLevel: "M",
          color: { dark: "#2a1c15", light: "#fffdf8" },
        });
        if (!cancelled) {
          setQrUrl(target);
          setQrDataUrl(dataUrl);
        }
      } catch {
        if (!cancelled) setQrDataUrl("");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sheets = overview?.integrations.sheets;
  const storage = overview?.integrations.storage;
  const push = overview?.integrations.push;
  const isLocal = (value: string | undefined) =>
    Boolean(value?.includes("localhost") || value?.includes("127.0.0.1"));

  const support = pushSupport();
  const permission = pushPermission();
  const isSubscribed = permission === "granted";

  async function handleSheetsAppUrl(action: "save" | "test") {
    const url = appUrl.trim();
    if (!url) {
      setNotice({ message: "Hãy dán URL Web App (kết thúc bằng /exec).", tone: "error" });
      return;
    }
    if (action === "save") setAppUrlSaving(true);
    else setAppUrlTesting(true);
    try {
      const result = await adminFetch<{ ok?: boolean; message?: string }>(
        "/api/admin/sheets-app",
        { method: "POST", body: JSON.stringify({ url, action }) },
      );
      if (action === "test") {
        setNotice({
          message: result.message ?? (result.ok ? "Kết nối thành công." : "Không kết nối được."),
          tone: result.ok ? "success" : "error",
        });
      } else {
        setNotice({ message: "Đã lưu URL Web App đồng bộ vé offline.", tone: "success" });
      }
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không lưu được URL Web App."),
        tone: "error",
      });
    } finally {
      if (action === "save") setAppUrlSaving(false);
      else setAppUrlTesting(false);
    }
  }

  async function handleSubscribe() {
    if (!push?.publicKey) {
      setNotice({
        message: "Chưa cấu hình khoá VAPID trên máy chủ.",
        tone: "error",
      });
      return;
    }
    setSubscribing(true);
    try {
      const result = await subscribeToPush(push.publicKey);
      if (result.ok) {
        setNotice({
          message: "Thiết bị này sẽ nhận thông báo mỗi khi có đơn nước mới.",
          tone: "success",
        });
      } else if (result.reason === "denied" || result.reason === "default") {
        setNotice({
          message: "Bạn chưa cho phép nhận thông báo. Vui lòng bật trong trình duyệt.",
          tone: "error",
        });
      } else {
        setNotice({
          message: "Không hỗ trợ thông báo đẩy trên trình duyệt này.",
          tone: "error",
        });
      }
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không đăng ký được thiết bị."),
        tone: "error",
      });
    } finally {
      setSubscribing(false);
    }
  }

  async function handleUnsubscribe() {
    setUnsubscribing(true);
    try {
      await unsubscribeFromPush();
      setNotice({
        message: "Đã huỷ đăng ký thông báo trên thiết bị này.",
        tone: "info",
      });
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không huỷ được đăng ký."),
        tone: "error",
      });
    } finally {
      setUnsubscribing(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    try {
      await adminFetch("/api/admin/push/test", { method: "POST" });
      setNotice({ message: "Đã gửi thông báo thử.", tone: "success" });
    } catch (error) {
      setNotice({
        message: errorMessage(error, "Không gửi được thông báo thử."),
        tone: "error",
      });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div>
      <SectionTitle
        eyebrow="Hệ thống · Kết nối"
        title="Kết nối & tích hợp"
        description="Thông báo đẩy cho thiết bị quản trị và đồng bộ vé từ Google Sheets."
        actions={
          <Button onClick={() => void load()} loading={loading}>
            <Settings2 className="size-4" />
            Làm mới
          </Button>
        }
      />

      {loading && !overview ? (
        <div className="flex items-center justify-center gap-2 rounded-3xl border border-line bg-paper/80 py-20 text-sm text-muted">
          <Loader2 className="size-4 animate-spin" />
          Đang tải thông tin kết nối…
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="rounded-2xl!" padded>
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <Smartphone className="size-3.5 text-terracotta" />
                Thông báo đẩy
              </p>
              <p className="mt-2 font-display text-lg font-semibold text-ink">
                {push?.configured ? "Đã cấu hình" : "Chưa cấu hình VAPID"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <StatusPill
                  ok={Boolean(push?.configured)}
                  label="Khoá VAPID"
                />
                <StatusPill
                  ok={(push?.devices ?? 0) > 0}
                  label={`${push?.devices ?? 0} thiết bị`}
                />
              </div>
            </Card>
            <Card className="rounded-2xl!" padded>
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <FileSpreadsheet className="size-3.5 text-sage" />
                Google Sheets
              </p>
              <p className="mt-2 font-display text-lg font-semibold text-ink">
                {sheets?.secretConfigured ? "Sẵn sàng" : "Chưa có mã bí mật"}
              </p>
              <div className="mt-2">
                <StatusPill ok={Boolean(sheets?.secretConfigured)} label="Webhook secret" />
              </div>
            </Card>
            <Card className="rounded-2xl!" padded>
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <Cloud className="size-3.5 text-gold" />
                Lưu trữ ảnh
              </p>
              <p className="mt-2 font-display text-lg font-semibold text-ink">
                {storage?.supabaseConfigured ? "Supabase Storage" : "Máy chủ nội bộ"}
              </p>
              <p className="mt-1 truncate text-[10px] text-muted">
                {storage?.bucket ? `Bucket: ${storage.bucket}` : "Chưa cấu hình bucket"}
              </p>
            </Card>
          </div>

          {isLocal(sheets?.url) && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              URL Sheets đang trỏ về localhost nên Google Apps Script sẽ không gọi
              tới được. Hãy đặt{" "}
              <code className="rounded bg-white/60 px-1 font-mono">
                NEXT_PUBLIC_APP_URL
              </code>{" "}
              thành tên miền công khai khi triển khai.
            </div>
          )}

          <Panel
            icon={Smartphone}
            title="Thông báo đẩy cho thiết bị quản trị"
            description="Mỗi thiết bị được hỏi quyền sau khi đăng nhập. Đăng xuất sẽ huỷ đăng ký thiết bị đó."
          >
            <div className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-terracotta">
                  Cách kích hoạt
                </p>
                <Steps
                  items={[
                    <>
                      Đăng nhập vào trang quản trị trên thiết bị muốn nhận thông
                      báo.
                    </>,
                    <>
                      Bấm <strong>Bật thông báo</strong> và cho phép trình duyệt
                      hiển thị thông báo.
                    </>,
                    <>
                      iPhone/iPad: hãy “Thêm vào Màn hình chính” trước, rồi mới
                      bật thông báo (iOS 16.4+).
                    </>,
                    <>
                      Mỗi đơn nước mới sẽ hiện pop-up ngay cả khi trình duyệt
                      đang đóng.
                    </>,
                  ]}
                />
              </div>

              <div className="space-y-3">
                <div className="rounded-2xl border border-line/80 bg-cream/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                      Trạng thái thiết bị này
                    </p>
                    {push && push.configured && (
                      <CopyButton
                        value={push.publicKey ?? ""}
                        label="Chép khoá công khai"
                        onCopied={(message) => setNotice({ message, tone: "success" })}
                      />
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <span className="text-xs font-semibold text-coffee">
                      {support === "unsupported" ? "Không được hỗ trợ" : support === "insecure" ? "Cần HTTPS" : "Sẵn sàng"}
                    </span>
                    <Badge
                      tone={
                        isSubscribed ? "sage" : support === "ready" ? "gold" : "neutral"
                      }
                    >
                      {isSubscribed
                        ? "Đã đăng ký"
                        : support === "ready"
                          ? "Chưa đăng ký"
                          : support === "insecure"
                            ? "Cần HTTPS"
                            : "Không hỗ trợ"}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    {isSubscribed ? (
                      <Button
                        variant="secondary"
                        onClick={() => void handleUnsubscribe()}
                        disabled={unsubscribing}
                        className="flex-1"
                      >
                        {unsubscribing ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Smartphone className="size-4" />
                        )}
                        Huỷ đăng ký
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="primary"
                          onClick={() => void handleSubscribe()}
                          disabled={subscribing || support !== "ready"}
                          className="flex-1"
                        >
                          {subscribing ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Smartphone className="size-4" />
                          )}
                          Bật thông báo
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => void handleTest()}
                          disabled={testing || !isSubscribed}
                          className="flex-1"
                        >
                          {testing ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Send className="size-4" />
                          )}
                          Gửi thử
                        </Button>
                      </>
                    )}
                    {!push?.configured && (
                      <p className="text-[10px] leading-relaxed text-amber-700">
                        Cần thiết lập <code>VAPID_PRIVATE_KEY</code> và
                        <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> trên máy chủ.
                      </p>
                    )}
                    {support === "insecure" && (
                      <p className="text-[10px] leading-relaxed text-amber-700">
                        Thông báo đẩy cần kết nối an toàn (HTTPS). Trên localhost
                        trình duyệt thường cho phép.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </Panel>

          <Panel
            icon={FileSpreadsheet}
            title="Đồng bộ vé từ Google Sheets"
            description="Dán trực tiếp hoặc dùng Apps Script để tự đẩy danh sách vé về web."
          >
            <div className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-terracotta">
                  Cách đồng bộ
                </p>
                <Steps
                  items={[
                    <>
                      Tạo Sheet có các cột{" "}
                      <strong>Tên khách, SĐT, Email, Số lượng, Ghi chú</strong>.{" "}
                      Dòng tiêu đề không bắt buộc.
                    </>,
                    <>
                      Mở <strong>Tiện ích mở rộng → Apps Script</strong>, dán{" "}
                      <a
                        href="/google-apps-script/Code.gs"
                        target="_blank"
                        className="font-semibold text-terracotta underline decoration-terracotta/30 underline-offset-2"
                      >
                        Code.gs
                      </a>
                      .
                    </>,
                    <>
                      Trong <strong>Thuộc tính tập lệnh</strong>, thêm{" "}
                      <code className="font-mono text-coffee">WEBHOOK_URL</code> và{" "}
                      <code className="font-mono text-coffee">WEBHOOK_SECRET</code>{" "}
                      (bằng <code>SHEETS_WEBHOOK_SECRET</code> trên máy chủ).
                    </>,
                    <>
                      Chạy <strong>setup()</strong> một lần để cấp quyền, rồi bấm{" "}
                      <strong>Đồng bộ & gửi vé</strong> trong menu Sheet.
                    </>,
                    <>
                      Muốn nhập vé trực tiếp trên web: <strong>Triển khai → Ứng dụng web</strong>{" "}
                      (Thực thi: Tôi, Truy cập: Mọi người), rồi dán URL <code>/exec</code> vào ô
                      bên dưới.
                    </>,
                  ]}
                />
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-cream/50 px-3 py-2.5 text-[10px] leading-relaxed text-muted">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-terracotta" />
                  Mỗi lần nhập lại cùng mã nguồn (Dấu thời gian) sẽ trả lại mã{" "}
                  vé cũ, không sinh vé trùng.
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-2xl border border-line/80 bg-cream/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                      Sheets webhook URL
                    </p>
                    {sheets?.url && (
                      <CopyButton
                        value={sheets.url}
                        label="Chép URL"
                        onCopied={(message) => setNotice({ message, tone: "success" })}
                      />
                    )}
                  </div>
                  <code className="mt-1.5 block break-all font-mono text-[10px] leading-relaxed text-coffee">
                    {sheets?.url ?? "Đang tải…"}
                  </code>
                  <div className="mt-2.5">
                    <StatusPill ok={Boolean(sheets?.secretConfigured)} label="Webhook secret" />
                  </div>
                </div>

                <a href="/google-apps-script/Code.gs" download className={cn(
                  "inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-paper px-4 py-2.5 text-sm font-semibold text-coffee transition hover:border-terracotta/30 hover:text-terracotta",
                )}>
                  <FileSpreadsheet className="size-4" />
                  Tải Code.gs
                </a>

                <div className="rounded-2xl border border-line/80 bg-paper p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                    Vé bán offline → Google Sheet
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-muted">
                    Dán URL Web App của Apps Script để vé tạo trên web được ghi vào Sheet và
                    gửi email xác nhận (không kèm phí ship, địa chỉ, thanh toán).
                  </p>
                  <input
                    value={appUrl}
                    onChange={(event) => setAppUrl(event.target.value)}
                    placeholder="https://script.google.com/macros/s/…/exec"
                    className="mt-2 w-full rounded-xl border border-line bg-cream/40 px-3 py-2 font-mono text-[10px] text-coffee outline-none focus:border-terracotta/50"
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void handleSheetsAppUrl("save")}
                      disabled={appUrlSaving || appUrlTesting}
                    >
                      {appUrlSaving ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
                      Lưu URL
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => void handleSheetsAppUrl("test")}
                      disabled={appUrlSaving || appUrlTesting}
                    >
                      {appUrlTesting ? <Loader2 className="size-3 animate-spin" /> : <Send className="size-3" />}
                      Kiểm tra
                    </Button>
                  </div>
                </div>

                <div className="rounded-xl border border-line/70 bg-paper px-3 py-2.5 text-[10px] leading-relaxed text-muted">
                  <p className="flex items-center gap-1.5 font-bold text-coffee">
                    <Link2 className="size-3.5 text-terracotta" />
                    Hoặc dán thủ công
                  </p>
                  <p className="mt-1">
                    Vào{" "}
                    <Link href="/admin/tickets" className="font-semibold text-terracotta">
                      Khách & vé → Nhập danh sách
                    </Link>{" "}
                    rồi dán vùng dữ liệu từ Sheets.
                  </p>
                </div>

                {!sheets?.secretConfigured && (
                  <p className="text-[10px] leading-relaxed text-amber-700">
                    Cần đặt <code>SHEETS_WEBHOOK_SECRET</code> trên máy chủ trước khi
                    dùng Apps Script.
                  </p>
                )}
                {isLocal(sheets?.url) && (
                  <p className="text-[10px] leading-relaxed text-amber-700">
                    URL đang là localhost; Google Apps Script sẽ không gọi được. Hãy
                    dùng tên miền công khai.
                  </p>
                )}
              </div>
            </div>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              icon={Cloud}
              title="Lưu trữ ảnh menu"
              description="Ảnh tải lên được lưu ở Supabase Storage hoặc trên máy chủ khi chạy local."
            >
              <div className="space-y-3 text-xs leading-relaxed text-muted">
                <div className="flex items-start gap-2.5 rounded-xl border border-line bg-cream/40 p-3">
                  <Database className="mt-0.5 size-4 shrink-0 text-terracotta" />
                  <div>
                    <p className="font-bold text-coffee">
                      {storage?.supabaseConfigured
                        ? "Đang dùng Supabase Storage"
                        : "Đang lưu trên máy chủ"}
                    </p>
                    <p className="mt-0.5">
                      Bucket:{" "}
                      <code className="font-mono">
                        {storage?.bucket ?? "chưa cấu hình"}
                      </code>
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <ImageIcon className="mt-0.5 size-4 shrink-0 text-sage" />
                  <p>
                    Trên Vercel cần{" "}
                    <code className="font-mono text-coffee">NEXT_PUBLIC_SUPABASE_URL</code>
                    ,{" "}
                    <code className="font-mono text-coffee">
                      SUPABASE_SERVICE_ROLE_KEY
                    </code>{" "}
                    và bucket công khai{" "}
                    <code className="font-mono text-coffee">menu-images</code>.
                  </p>
                </div>
              </div>
            </Panel>

            <Panel
              icon={QrCode}
              title="Mã QR trang khách"
              description="Một mã duy nhất mở thẳng tên miền chính. In dán ở quầy để khách tự quét."
            >
              <div className="flex flex-col items-center gap-3">
                <div className="rounded-2xl border border-line bg-white p-3 shadow-sm">
                  {qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrDataUrl}
                      alt={`Mã QR mở ${qrUrl}`}
                      className="size-40"
                    />
                  ) : (
                    <div className="grid size-40 place-items-center">
                      <Loader2 className="size-6 animate-spin text-terracotta" />
                    </div>
                  )}
                </div>
                <p className="w-full break-all rounded-xl bg-cream/50 px-3 py-2 text-center font-mono text-[10px] text-coffee">
                  {qrUrl}
                </p>
                <div className="flex w-full flex-wrap items-center justify-center gap-2">
                  {qrDataUrl && (
                    <a
                      href={qrDataUrl}
                      download="qr-trang-khach.png"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-paper px-3 py-2 text-xs font-semibold text-coffee transition hover:border-terracotta/30 hover:text-terracotta"
                    >
                      <Download className="size-3.5" />
                      Tải ảnh QR
                    </a>
                  )}
                  <CopyButton
                    value={qrUrl}
                    label="Sao chép link"
                    onCopied={(message) => setNotice({ message, tone: "success" })}
                  />
                </div>
                {isLocal(qrUrl) && (
                  <p className="text-center text-[10px] leading-relaxed text-amber-700">
                    Đang dùng localhost — điện thoại sẽ không quét được. Đặt{" "}
                    <code className="font-mono">NEXT_PUBLIC_APP_URL</code> thành tên miền
                    công khai.
                  </p>
                )}
              </div>
            </Panel>

            <Panel
              icon={ExternalLink}
              title="Trang khách & thông tin đêm nhạc"
              description="Kiểm tra nhanh trang khách trước khi phát vé cho khán giả."
            >
              <div className="space-y-3 text-xs leading-relaxed text-muted">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                    Đêm nhạc
                  </p>
                  <p className="mt-1 font-display text-xl font-semibold leading-tight text-ink">
                    {overview?.event.name}
                  </p>
                  <p className="mt-0.5">{overview?.event.venue}</p>
                </div>
                <a href="/" target="_blank" className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-paper px-4 py-2.5 text-sm font-semibold text-coffee transition hover:border-terracotta/30 hover:text-terracotta">
                  <ExternalLink className="size-4" />
                  Mở trang đặt nước của khách
                </a>
                <p className="text-[10px]">
                  Tên và địa điểm đổi qua biến{" "}
                  <code>NEXT_PUBLIC_EVENT_*</code>.
                </p>
              </div>
            </Panel>
          </div>
        </div>
      )}

      <Toast message={notice?.message ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />
    </div>
  );
}
