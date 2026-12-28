"use client";

import { useState } from "react";
import { Download, Mail, MessageCircle, Printer, Share2 } from "lucide-react";

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
type Delivery = { email: string | null; phone: string | null; path: string; whatsappText: string };

export default function RemisionActions({ orderId }: { orderId: number }) {
  const endpoint = "/api/ventas/remision/" + orderId;
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function prepare() {
    setError("");
    setBusy(true);
    try {
      const response = await fetch(endpoint, { method: "POST", cache: "no-store" });
      if (!response.ok || response.redirected) throw new Error();
      const details: Delivery = await response.json();
      const publicLink = window.location.protocol === "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
      setDelivery({ ...details, path: publicLink ? new URL(details.path, window.location.origin).href : "" });
      if (typeof navigator.canShare === "function" && typeof navigator.share === "function") {
        const pdf = await fetch(endpoint, { cache: "no-store" });
        if (!pdf.ok || pdf.redirected || pdf.headers.get("Content-Type") !== "application/pdf") return;
        const attachment = new File([await pdf.blob()], `remision-${orderId}.pdf`, { type: "application/pdf" });
        if (navigator.canShare({ files: [attachment] })) setFile(attachment);
      }
    } catch {
      setError("No se pudo preparar el envío. Revisa tu sesión e intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function shareFile() {
    if (!file) return;
    try {
      await navigator.share({ title: "Nota de remisión #" + orderId, files: [file] });
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError("Puedes descargar el PDF y adjuntarlo desde tu aplicación de mensajería.");
    }
  }

  const digits = delivery?.phone?.replace(/\D/g, "") ?? "";
  const phone = digits.length === 10 ? "52" + digits : digits;
  const subject = "Nota de remisión #" + orderId + " - Pilas Panasonic Laguna";
  const message = encodeURIComponent("Hola, te comparto la nota de remisión de tu pedido #" + orderId +
    " de Pilas Panasonic Laguna." + (delivery?.path ? "\n\n" + delivery.path : ""));
  const whatsappMessage = encodeURIComponent((delivery?.whatsappText ?? "") +
    (delivery?.path ? "\n\nNota de remisión (PDF)\n" + delivery.path : ""));

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Nota de remisión">
      <h2 className="mb-3 text-lg font-bold">Nota de remisión</h2>
      <div className="flex flex-wrap gap-2">
        <a className={button} href={endpoint + "?descargar"} download>
          <Download size={17} aria-hidden="true" />Guardar PDF
        </a>
        <a className={button} href={endpoint} target="_blank" rel="noopener noreferrer">
          <Printer size={17} aria-hidden="true" />Ver e imprimir
        </a>
        <button type="button" className={button} disabled={busy} aria-expanded={Boolean(delivery)}
          onClick={() => {
            if (delivery) {
              setDelivery(null);
              setFile(null);
              setError("");
            } else {
              void prepare();
            }
          }}>
          <Share2 size={17} aria-hidden="true" />
          {busy ? "Preparando…" : delivery ? "Cerrar envío" : "Enviar"}
        </button>
      </div>
      {delivery && (
        <div className="mt-3 space-y-3 border-t border-slate-200 pt-3">
          <p className="text-sm text-slate-600">
            {delivery.path
              ? "El enlace a la nota dura 7 días. Quien tenga el enlace podrá abrirla."
              : "En local, guarda el PDF y adjúntalo al mensaje."}
          </p>
          <div className="flex flex-wrap gap-2">
            <a className={button} href={`mailto:${encodeURIComponent(delivery.email ?? "").replace("%40", "@")}?subject=${encodeURIComponent(subject)}&body=${message}`}>
              <Mail size={17} aria-hidden="true" />Correo
            </a>
            <a className={button} href={`https://wa.me/${phone}?text=${whatsappMessage}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={17} aria-hidden="true" />WhatsApp
            </a>
            {file && <button className={button} type="button" onClick={shareFile}>Compartir PDF</button>}
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
    </section>
  );
}
