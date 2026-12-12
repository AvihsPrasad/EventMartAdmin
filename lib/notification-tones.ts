import type { ToastTone } from "@/components/toast/Toaster";

/** Toast colour + action label for each admin notification kind (notifications.kind). */
const MAP: Record<string, { tone: ToastTone; action: string }> = {
  "business.submitted": { tone: "info", action: "Review now" },
  "support.request": { tone: "info", action: "Open support" },
  "business.review_overdue": { tone: "warning", action: "Review now" },
  "business.key_details_changed": { tone: "warning", action: "See what changed" },
  "business.suspended_with_bookings": { tone: "warning", action: "View bookings" },
  "booking.cancelled_by_vendor": { tone: "error", action: "View booking" },
  "admin.signin_failed": { tone: "error", action: "Open audit log" },
  "system.push_failed": { tone: "error", action: "See details" },
  "admin.create": { tone: "success", action: "View admins" },
  "admin.enable": { tone: "success", action: "View admins" },
  "admin.disable": { tone: "warning", action: "View admins" },
  "admin.set_role": { tone: "info", action: "View admins" },
  "admin.reset_password": { tone: "warning", action: "View admins" },
  "admin.reset_2fa": { tone: "warning", action: "View admins" },
};
export const toastFor = (kind: string) => MAP[kind] ?? { tone: "info" as ToastTone, action: "Open" };
