import type { Metadata } from "next";
import PageShell from "@/components/pages/page-shell";
import ContactForm from "@/components/forms/contact-form";
import { getSitePage } from "@/lib/pages";

export const metadata: Metadata = {
  title: getSitePage("contact")!.metaTitle,
  description: getSitePage("contact")!.metaDescription,
};

const CHANNELS = [
  {
    title: "General & support",
    desc: "Product questions, account help, order issues and everything in between.",
    email: "hello@techpivo.com",
    note: "Replies within 24 hours on business days",
  },
  {
    title: "Marketplace orders",
    desc: "Order status, delivery updates, refunds and order disputes.",
    email: "support@techpivo.com",
    note: "Include your order reference for the fastest answer",
  },
  {
    title: "Press & partnerships",
    desc: "Media enquiries, collaborations, advertising and sponsorships.",
    email: "hello@techpivo.com",
    note: "We read every message — a human always replies",
  },
];

export default function ContactPage() {
  return (
    <PageShell slug="contact">
      <ContactForm />
      <div className="max-w-4xl mx-auto px-4 py-10">
        <h2 className="text-2xl font-bold mb-2">Other ways to reach us</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Techpivo is a remote-first team — email is the fastest way to get a real person.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          {CHANNELS.map((c) => (
            <div key={c.title} className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <h3 className="text-base font-semibold text-[#0F172A]">{c.title}</h3>
              <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">{c.desc}</p>
              <a
                href={`mailto:${c.email}`}
                className="mt-3 inline-block text-sm font-bold text-[#FF6B00] hover:underline"
              >
                {c.email}
              </a>
              <p className="mt-2 text-xs text-slate-400">{c.note}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
          <p className="text-sm text-slate-600">
            <strong className="text-[#0F172A]">Response times:</strong> every message sent through
            the form above gets an instant confirmation, and our team replies within 24 hours on
            business days. Order disputes are prioritised — include your order reference and we
            will get on it the same working day.
          </p>
        </div>
      </div>
    </PageShell>
  );
}
