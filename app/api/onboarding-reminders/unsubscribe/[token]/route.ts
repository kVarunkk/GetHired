import { NextResponse } from "next/server";
import { unsubscribeFromReminders } from "@/helpers/user/reminder-unsubscribe";

/**
 * OB-REQ-084: the reminder email's `List-Unsubscribe` target. Mail clients POST
 * `List-Unsubscribe=One-Click` here (RFC 8058) with no session; the signed
 * token is the only authority. Public (middleware). A GET does nothing, so a
 * link scanner can't unsubscribe anyone; people use the page.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await unsubscribeFromReminders(decodeURIComponent(token));
  if (!result.ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
