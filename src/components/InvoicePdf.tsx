import { forwardRef } from "react";
import { LogoMark } from "@/components/Logo";
import { date, initials, money } from "@/lib/format";
import type { Profile, PublicInvoice } from "@/lib/types";

type Business = Pick<Profile, "business_name" | "email" | "phone" | "address" | "payment_details">;
export type PdfInvoice = Omit<PublicInvoice, "business"> & { client_email?: string; client_phone?: string };

export type PdfOptions = {
  /** Shown as a styled card on the PDF. Empty hides it. */
  note: string;
  noteTitle: string;
  showPayment: boolean;
};

/** A4 at 96 dpi. The PDF is always laid out at this size, whatever the screen. */
export const PDF_WIDTH = 794;
export const PDF_HEIGHT = 1122;

const C = {
  brand: "#7a1d3f", brand800: "#3d0d20", rose: "#c0456b", gold: "#e8a83b", goldSoft: "#fdf3e0",
  ink: "#2a0914", text: "#3d2a31", muted: "#7a6670", line: "#efe3dc", cream: "#fdf7ec", tint: "#f8eee3", ok: "#1f7a4d",
};

const Label = ({ children, color = C.muted }: { children: React.ReactNode; color?: string }) => (
  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color }}>{children}</div>
);

/**
 * The invoice as it appears in the PDF: a fixed A4 layout, designed for paper rather than the screen.
 * Elements marked data-pdf-row are never split across two pages.
 */
const InvoicePdf = forwardRef<HTMLDivElement, { inv: PdfInvoice; business: Business | null; options: PdfOptions }>(
  function InvoicePdf({ inv, business, options }, ref) {
    const discount = Number(inv.discount);
    const tax = Number(inv.tax_rate);
    const paid = Number(inv.amount_paid);
    const showSubtotal = discount > 0 || tax > 0;
    const isPaid = inv.status === "paid";
    const isVoid = inv.status === "void";
    const name = business?.business_name || "";
    const contact = [business?.phone, business?.email].filter(Boolean).join("  ·  ");
    const note = options.note.trim();
    const payment = options.showPayment && !isVoid ? business?.payment_details?.trim() : "";

    const meta: [string, string, string?][] = [
      ["Issued", date(inv.issue_date, "long")],
      ["Due", date(inv.due_date, "long"), inv.is_overdue && !isPaid ? C.rose : undefined],
    ];
    if (inv.period_start) meta.push(["Period", `${date(inv.period_start)} – ${date(inv.period_end)}`]);
    meta.push([isPaid ? "Paid" : "Amount due", money(isPaid ? inv.total : inv.balance, inv.currency), C.brand]);

    return (
      <div
        ref={ref}
        style={{
          width: PDF_WIDTH, minHeight: PDF_HEIGHT, background: "#fff", color: C.text, position: "relative",
          display: "flex", flexDirection: "column", fontFamily: "var(--font-sans)", fontSize: 13, lineHeight: 1.5,
          overflow: "hidden",
        }}
      >
        {/* Header band */}
        <div
          data-pdf-row
          style={{
            position: "relative", overflow: "hidden", color: C.cream, padding: "34px 52px 40px",
            background: `linear-gradient(135deg, ${C.brand800} 0%, ${C.brand} 62%, #8f2a4c 100%)`,
          }}
        >
          <div style={{ position: "absolute", right: -70, top: -90, width: 280, height: 280, borderRadius: "50%", background: "rgba(232,168,59,0.16)" }} />
          <div style={{ position: "absolute", right: 120, bottom: -120, width: 220, height: 220, borderRadius: "50%", background: "rgba(192,69,107,0.28)" }} />
          <div style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
              <div style={{ width: 52, height: 52, borderRadius: 16, background: "rgba(255,255,255,0.12)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                {name
                  ? <span style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 18, color: C.gold }}>{initials(name)}</span>
                  : <LogoMark className="h-8 w-7 text-cream" />}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.25 }}>{name || "Invoice"}</div>
                {business?.address && <div style={{ fontSize: 11.5, opacity: 0.72, whiteSpace: "pre-line", marginTop: 2 }}>{business.address}</div>}
                {contact && <div style={{ fontSize: 11.5, opacity: 0.72, marginTop: 1 }}>{contact}</div>}
              </div>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 34, letterSpacing: "0.04em", lineHeight: 1 }}>INVOICE</div>
              <div style={{ marginTop: 10, display: "inline-block", padding: "4px 12px", borderRadius: 999, background: "rgba(232,168,59,0.18)", color: C.gold, fontWeight: 800, fontSize: 12.5, letterSpacing: "0.06em" }}>
                {inv.number}
              </div>
            </div>
          </div>
        </div>

        {/* Key facts, overlapping the band */}
        <div data-pdf-row style={{ padding: "0 52px", marginTop: -22, position: "relative" }}>
          <div style={{ display: "flex", background: "#fff", borderRadius: 16, border: `1px solid ${C.line}`, boxShadow: "0 10px 30px -14px rgba(61,13,32,0.35)" }}>
            {meta.map(([label, value, color], i) => (
              <div key={label} style={{ flex: i === meta.length - 1 ? 1.3 : 1, padding: "14px 18px", borderLeft: i ? `1px solid ${C.line}` : "none" }}>
                <Label>{label}</Label>
                <div style={{ marginTop: 3, fontWeight: 800, fontSize: i === meta.length - 1 ? 16 : 13, color: color ?? C.ink, whiteSpace: "nowrap" }}>{value}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ padding: "26px 52px 0", flex: 1, display: "flex", flexDirection: "column" }}>
          {/* Bill to */}
          <div data-pdf-row style={{ display: "flex", gap: 16 }}>
            <div style={{ flex: 1, borderRadius: 16, background: C.cream, padding: "16px 20px", borderLeft: `4px solid ${C.brand}` }}>
              <Label>Billed to</Label>
              <div style={{ fontWeight: 800, fontSize: 16, color: C.ink, marginTop: 4 }}>{inv.client_name}</div>
              {[inv.client_company, inv.client_phone, inv.client_email].filter(Boolean).length > 0 && (
                <div style={{ fontSize: 12, color: C.muted }}>{[inv.client_company, inv.client_phone, inv.client_email].filter(Boolean).join("  ·  ")}</div>
              )}
            </div>
            {inv.project_title && (
              <div style={{ flex: 1, borderRadius: 16, background: C.cream, padding: "16px 20px", borderLeft: `4px solid ${C.gold}` }}>
                <Label>Project</Label>
                <div style={{ fontWeight: 800, fontSize: 16, color: C.ink, marginTop: 4 }}>{inv.project_title}</div>
              </div>
            )}
          </div>

          {/* Line items */}
          <div style={{ marginTop: 24 }}>
            <div data-pdf-row style={{ display: "flex", padding: "10px 16px", borderRadius: 12, background: C.brand800, color: C.cream }}>
              <div style={{ flex: 1 }}><Label color="rgba(253,247,236,0.8)">Description</Label></div>
              <div style={{ width: 56, textAlign: "right" }}><Label color="rgba(253,247,236,0.8)">Qty</Label></div>
              <div style={{ width: 120, textAlign: "right" }}><Label color="rgba(253,247,236,0.8)">Price</Label></div>
              <div style={{ width: 130, textAlign: "right" }}><Label color="rgba(253,247,236,0.8)">Amount</Label></div>
            </div>
            {inv.items.map((it, i) => (
              <div
                key={i}
                data-pdf-row
                style={{ display: "flex", alignItems: "baseline", padding: "11px 16px", borderBottom: `1px solid ${C.line}`, background: i % 2 ? "#fffcf7" : "#fff" }}
              >
                <div style={{ flex: 1, paddingRight: 12, color: C.ink, fontWeight: 600, whiteSpace: "pre-line" }}>{it.description}</div>
                <div style={{ width: 56, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{Number(it.quantity)}</div>
                <div style={{ width: 120, textAlign: "right", fontVariantNumeric: "tabular-nums", color: C.muted }}>{money(it.unit_price, inv.currency)}</div>
                <div style={{ width: 130, textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 800, color: C.ink }}>{money(it.amount, inv.currency)}</div>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div data-pdf-row style={{ marginTop: 22, display: "flex", justifyContent: "flex-end", alignItems: "flex-start", gap: 24 }}>
            {(isPaid || isVoid) && (
              <div style={{ flex: 1, display: "flex", alignItems: "center", paddingTop: 18 }}>
                <div
                  style={{
                    transform: "rotate(-10deg)", border: `3px solid ${isPaid ? C.ok : "#999"}`, color: isPaid ? C.ok : "#999",
                    borderRadius: 14, padding: "6px 18px", fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 26, letterSpacing: "0.18em",
                  }}
                >
                  {isPaid ? "PAID" : "VOID"}
                </div>
              </div>
            )}
            <div style={{ width: 320, borderRadius: 18, overflow: "hidden", border: `1px solid ${C.line}` }}>
              <div style={{ padding: "14px 20px", display: "grid", gap: 6, fontSize: 12.5 }}>
                {showSubtotal && <Row k="Subtotal" v={money(inv.subtotal, inv.currency)} />}
                {discount > 0 && <Row k="Discount" v={`−${money(discount, inv.currency)}`} />}
                {tax > 0 && <Row k={`${inv.tax_label || "Tax"} (${tax}%)`} v={money(inv.tax_amount, inv.currency)} />}
                <Row k="Total" v={money(inv.total, inv.currency)} strong />
                {paid > 0 && <Row k="Paid" v={`−${money(paid, inv.currency)}`} color={C.ok} />}
              </div>
              <div style={{ background: `linear-gradient(135deg, ${C.brand800}, ${C.brand})`, color: C.cream, padding: "14px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontWeight: 700, fontSize: 12.5 }}>{isPaid ? "Balance" : "Total due"}</span>
                <span style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 20, color: C.gold, fontVariantNumeric: "tabular-nums" }}>
                  {money(inv.balance, inv.currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Note */}
          {note && (
            <div
              data-pdf-row
              style={{
                marginTop: 22, position: "relative", borderRadius: 18, padding: "20px 24px 20px 64px",
                background: `linear-gradient(135deg, ${C.goldSoft} 0%, ${C.cream} 100%)`, border: "1px solid rgba(232,168,59,0.35)",
              }}
            >
              <div style={{ position: "absolute", left: 20, top: 16, fontFamily: "Georgia, serif", fontSize: 54, lineHeight: 1, color: C.gold, fontWeight: 700 }}>“</div>
              <Label color="#9a6514">{options.noteTitle.trim() || "Note"}</Label>
              <div style={{ marginTop: 6, color: C.ink, fontSize: 13.5, lineHeight: 1.65, whiteSpace: "pre-line" }}>{note}</div>
              {name && <div style={{ marginTop: 10, fontSize: 12, fontWeight: 700, color: C.brand }}>— {name}</div>}
            </div>
          )}

          {/* How to pay */}
          {payment && (
            <div data-pdf-row style={{ marginTop: 14, borderRadius: 18, border: `1.5px dashed ${C.line}`, padding: "18px 22px", display: "flex", gap: 24 }}>
              <div style={{ flex: 1 }}>
                <Label>How to pay</Label>
                <div style={{ marginTop: 6, whiteSpace: "pre-line", color: C.ink, fontWeight: 600 }}>{payment}</div>
              </div>
              <div style={{ width: 170, borderRadius: 12, background: C.tint, padding: "12px 14px", alignSelf: "flex-start" }}>
                <Label>Reference</Label>
                <div style={{ marginTop: 3, fontWeight: 800, color: C.brand, fontSize: 15 }}>{inv.number}</div>
              </div>
            </div>
          )}

          {/* Footer sits at the bottom of the page */}
          <div data-pdf-row style={{ marginTop: "auto", paddingTop: 22, paddingBottom: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, borderTop: `1px solid ${C.line}`, paddingTop: 16 }}>
              <div>
                <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15, color: C.brand800 }}>Thank you!</div>
                <div style={{ fontSize: 11.5, color: C.muted }}>
                  {contact ? `Questions about this invoice? ${contact}` : "We appreciate your business."}
                </div>
              </div>
              <div style={{ fontSize: 10.5, color: C.muted, textAlign: "right" }}>{inv.number} · {date(inv.issue_date, "long")}</div>
            </div>
          </div>
        </div>
        <div style={{ height: 8, background: `linear-gradient(90deg, ${C.brand800}, ${C.brand}, ${C.gold})` }} />
      </div>
    );
  }
);

function Row({ k, v, strong, color }: { k: string; v: string; strong?: boolean; color?: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", color: color ?? (strong ? C.ink : C.muted), fontWeight: strong ? 800 : 500 }}>
      <span>{k}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{v}</span>
    </div>
  );
}

export default InvoicePdf;
