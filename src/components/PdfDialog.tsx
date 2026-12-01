import { Download, Mail, MessageCircle, Send, Share2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import api from "@/api";
import InvoicePdf, { PDF_WIDTH, type PdfOptions } from "@/components/InvoicePdf";
import Modal from "@/components/Modal";
import { errorText } from "@/lib/format";
import { canShareFiles, downloadFile, renderPdf } from "@/lib/pdf";
import type { Invoice, Profile } from "@/lib/types";

const QUICK_NOTES = [
  "Thank you for your business! It's been a pleasure working with you.",
  "Kindly use the invoice number as the payment reference.",
  "Looking forward to our next project together.",
];

export const pdfFilename = (inv: Pick<Invoice, "number" | "client_name">) =>
  `${inv.number}${inv.client_name ? ` ${inv.client_name}` : ""}.pdf`.replace(/[\\/:*?"<>|]+/g, "");

/** A live preview of the PDF scaled to fit its column. */
function Preview({ inv, profile, options }: { inv: Invoice; profile: Profile | null; options: PdfOptions }) {
  const box = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !page.current) return;
      const s = box.current.clientWidth / PDF_WIDTH;
      setScale(s);
      setHeight(page.current.offsetHeight * s);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    if (page.current) ro.observe(page.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={box} className="relative w-full overflow-hidden rounded-xl shadow-[var(--shadow-lg)] ring-1 ring-line bg-white" style={{ height }}>
      <div style={{ position: "absolute", left: 0, top: 0, transform: `scale(${scale})`, transformOrigin: "top left", width: PDF_WIDTH }}>
        <InvoicePdf ref={page} inv={inv} business={profile} options={options} />
      </div>
    </div>
  );
}

/**
 * Download or send the invoice as a designed PDF, with an optional note printed on it.
 * "send" shares just the PDF file (phone share sheet); where a browser can't share files,
 * the PDF downloads and WhatsApp / email opens so it can be attached.
 */
export default function PdfDialog({
  mode, inv, profile, onClose, onSaved, onSent,
}: {
  mode: "download" | "send" | null;
  inv: Invoice;
  profile: Profile | null;
  onClose: () => void;
  onSaved: (inv: Invoice) => void;
  onSent?: () => void;
}) {
  const [note, setNote] = useState(inv.notes);
  const [noteTitle, setNoteTitle] = useState("Note");
  const [showPayment, setShowPayment] = useState(true);
  const [saveNote, setSaveNote] = useState(true);
  const [busy, setBusy] = useState(false);
  const pdfRef = useRef<HTMLDivElement>(null);
  const shareable = canShareFiles();
  const phone = inv.client_phone?.replace(/\D/g, "");
  const hasPayment = !!profile?.payment_details?.trim();
  const noteChanged = note.trim() !== inv.notes.trim();
  const options: PdfOptions = { note, noteTitle, showPayment: showPayment && hasPayment };

  // Start from the invoice's saved note each time the dialog opens.
  useEffect(() => {
    if (mode) { setNote(inv.notes); setSaveNote(true); }
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  async function build(): Promise<File | null> {
    if (!pdfRef.current) return null;
    if (noteChanged && saveNote) {
      try {
        const { data } = await api.patch<Invoice>(`/invoices/${inv.id}/`, { notes: note.trim() });
        onSaved(data);
      } catch (e) {
        toast.error(errorText(e, "Couldn't save the note, but the PDF still has it."));
      }
    }
    return renderPdf(pdfRef.current, pdfFilename(inv));
  }

  function afterSend() {
    onClose();
    if (inv.status === "draft" && onSent) {
      toast.success("PDF ready to send", { description: "Mark it as sent so overdue reminders start.", action: { label: "Mark as sent", onClick: onSent } });
    }
  }

  async function run(action: "download" | "share" | "whatsapp" | "email") {
    // Open the WhatsApp tab before any await so popup blockers allow it.
    const tab = action === "whatsapp" ? window.open("", "_blank") : null;
    setBusy(true);
    try {
      const file = await build();
      if (!file) return;
      if (action === "share") {
        try {
          await navigator.share({ files: [file], title: `Invoice ${inv.number}` });
          afterSend();
        } catch (e) {
          if ((e as Error)?.name !== "AbortError") { downloadFile(file); toast.message("Couldn't open sharing, so the PDF was downloaded."); }
        }
        return;
      }
      downloadFile(file);
      if (action === "download") {
        toast.success("PDF downloaded");
        onClose();
        return;
      }
      if (action === "whatsapp") {
        const url = `https://wa.me/${phone}`;
        if (tab) tab.location.href = url; else window.open(url, "_blank");
      } else {
        const subject = `Invoice ${inv.number}${profile?.business_name ? ` from ${profile.business_name}` : ""}`;
        window.location.href = `mailto:${inv.client_email}?subject=${encodeURIComponent(subject)}`;
      }
      toast.success("PDF downloaded: attach it to the chat", { description: file.name });
      afterSend();
    } catch {
      tab?.close();
      toast.error("Couldn't make the PDF. Try Print → Save as PDF instead.");
    } finally {
      setBusy(false);
    }
  }

  const send = mode === "send";
  const footer = (
    <>
      <button className="btn btn-outline mr-auto" onClick={onClose}>Cancel</button>
      {send && shareable && (
        <button className="btn btn-primary" disabled={busy} onClick={() => run("share")}><Share2 size={16} /> {busy ? "Making PDF…" : "Send PDF"}</button>
      )}
      {send && !shareable && phone && (
        <button className="btn bg-[#25d366] text-white hover:bg-[#1da851]" disabled={busy} onClick={() => run("whatsapp")}><MessageCircle size={16} /> WhatsApp</button>
      )}
      {send && !shareable && inv.client_email && (
        <button className="btn btn-outline" disabled={busy} onClick={() => run("email")}><Mail size={16} /> Email</button>
      )}
      <button className={`btn ${send ? "btn-outline" : "btn-primary"}`} disabled={busy} onClick={() => run("download")}>
        <Download size={16} /> {busy && !send ? "Making PDF…" : "Download"}
      </button>
    </>
  );

  return (
    <>
      <Modal
        open={!!mode}
        onClose={onClose}
        wide
        title={send ? `Send ${inv.number} as a PDF` : `Download ${inv.number}`}
        subtitle={send
          ? shareable ? "Only the PDF is sent, no message text. Pick WhatsApp, Mail or any app." : "Your browser can't attach files, so the PDF downloads and the chat opens: just attach it."
          : "A designed A4 PDF. Add a note and it prints right on it."}
        footer={footer}
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start">
          <div className="order-2 sm:order-1">
            <Preview inv={inv} profile={profile} options={options} />
            <p className="field-hint mt-2 text-center">Live preview</p>
          </div>

          <div className="order-1 sm:order-2 grid gap-4">
            <label className="field">
              <span className="field-label">Note heading</span>
              <input className="input" value={noteTitle} maxLength={40} onChange={(e) => setNoteTitle(e.target.value)} placeholder="Note" />
            </label>
            <label className="field">
              <span className="field-label">Note on the PDF</span>
              <textarea
                className="input min-h-[120px]" value={note} maxLength={1200} onChange={(e) => setNote(e.target.value)}
                placeholder="A thank-you, payment instructions, what's next… Leave empty for no note."
              />
              <span className="field-hint">Shown as a card on the PDF, signed with your business name.</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_NOTES.map((q) => (
                <button
                  key={q} type="button"
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand hover:text-brand transition-colors text-left"
                  onClick={() => setNote((n) => (n.trim() ? `${n.trim()}\n${q}` : q))}
                >
                  + {q.split(/[.!]/)[0]}
                </button>
              ))}
            </div>

            <div className="grid gap-2.5 rounded-2xl bg-white border border-line p-3.5">
              <label className={`flex items-center gap-2.5 text-sm font-semibold ${hasPayment ? "text-ink cursor-pointer" : "text-muted-foreground"}`}>
                <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" disabled={!hasPayment} checked={showPayment && hasPayment} onChange={(e) => setShowPayment(e.target.checked)} />
                Show how to pay {hasPayment ? "" : "(add it in Settings)"}
              </label>
              {noteChanged && (
                <label className="flex items-center gap-2.5 text-sm font-semibold text-ink cursor-pointer">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={saveNote} onChange={(e) => setSaveNote(e.target.checked)} />
                  Also save this note on the invoice
                </label>
              )}
            </div>

            {send && inv.status === "draft" && (
              <p className="field-hint flex items-center gap-1.5"><Send size={12} /> After sending, mark it as sent so overdue reminders start.</p>
            )}
          </div>
        </div>
      </Modal>

      {/* Full-size copy, off screen, that the PDF is made from. */}
      {mode && (
        <div aria-hidden style={{ position: "fixed", left: -10000, top: 0, pointerEvents: "none" }}>
          <InvoicePdf ref={pdfRef} inv={inv} business={profile} options={options} />
        </div>
      )}
    </>
  );
}
