"use client";

import { useEffect } from "react";
import { X, Stethoscope, Salad, Brain, Phone } from "lucide-react";

const RESOURCES = [
  {
    Icon: Stethoscope,
    title: "Sports medicine physician",
    body: "For persistent or worsening joint/tendon pain, suspected stress injuries, illness that lingers, or a resting HR that stays high. Ask your GP for a referral, or look for a board-certified sports medicine doctor.",
  },
  {
    Icon: Salad,
    title: "Registered dietitian (RD), ideally sports-specialised",
    body: "For ongoing low energy, missed or irregular periods, frequent injuries, or uncertainty about fuelling for your training. Look for credentials such as RD/RDN, CSSD (US) or SENr (UK).",
  },
  {
    Icon: Brain,
    title: "Sports psychologist / mental health professional",
    body: "For persistent low mood, guilt around rest or food, body-image pressure from content creation, or feeling like training controls you.",
  },
];

export function SupportDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div
        className={`absolute inset-0 bg-black/50 transition-opacity ${open ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Support and resources"
        className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl transition-transform ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold">Support &amp; Resources</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <p className="text-sm text-muted">
            This app can point out patterns. People who know you and your body can do much more. Reaching out early is a smart
            training decision, not a weakness.
          </p>
          {RESOURCES.map(({ Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-line bg-surface-2 p-4">
              <div className="mb-1.5 flex items-center gap-2">
                <Icon className="h-4 w-4 text-sage" aria-hidden />
                <h3 className="text-sm font-semibold">{title}</h3>
              </div>
              <p className="text-sm leading-relaxed text-muted">{body}</p>
            </div>
          ))}
          <div className="rounded-xl border border-coral/40 bg-coral-soft p-4">
            <div className="mb-1.5 flex items-center gap-2">
              <Phone className="h-4 w-4 text-coral" aria-hidden />
              <h3 className="text-sm font-semibold">If you need help right now</h3>
            </div>
            <p className="text-sm leading-relaxed text-muted">
              Chest pain, fainting, or trouble breathing: contact emergency services. If you&apos;re struggling with thoughts of
              self-harm or with eating, contact your local crisis line or emergency number. You deserve support today.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
