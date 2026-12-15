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
    title: "Editorial",
    desc: "Article corrections, feedback, pitches and story tips.",
    email: "editorial@techpivo.com",
    note: "Replies within 24 hours on business days",
  },
  {
    title: "Ads & Sponsorships",
    desc: "Advertising, sponsored content, media kits and rate cards.",
    email: "ads@techpivo.com",
    note: "Include your budget and audience for a faster quote",
  },
  {
    title: "Legal",
    desc: "DMCA notices, terms, privacy and other legal matters.",
    email: "legal@techpivo.com",
    note: "We respond to verified legal requests first",
  },
  {
    title: "General & Support",
    desc: "Product questions, account help, order issues and everything else.",
    email: "hello@techpivo.com",
    note: "A human reads every message — we reply within 24 hours",
  },
];

export default function ContactPage() {
  return (
    <PageShell slug="contact">
      <ContactForm />
      <div className="max-w-4xl mx-auto px-4 py-10">
        <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] mb-3">Other ways to reach us</h2>
        <p className="text-sm text-slate-600 mb-8">
          Techpivo is a remote-first team — email is the fastest way to get a real person.
        </p>
        <div className="grid gap-3 sm:grid-cols-4">
          {CHANNELS.map((c) => (
            <div
              key={c.email}
              className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-start gap-3">
                <div className="flex shrink-0 items-center justify-center w-9 h-9 rounded-xl bg-[#F1F5F9]">
                  <span className="text-[#FF6B00] font-bold">@</span>
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-semibold text-[#0F172A] leading-tight">{c.title}</h3>
                  <p className="mt-0.5 text-sm text-slate-500 leading-relaxed">{c.desc}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1">
                <a
                  href={`mailto:${c.email}`}
                  className="flex items-center gap-1 text-sm font-bold text-[#FF6B00] hover:underline"
                >
                  {c.email}
                </a>
              </div>
              <p className="mt-2 text-[11px] text-slate-400 leading-relaxed">{c.note}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-6">
          <p className="text-sm text-slate-600 leading-relaxed">
            <strong className="text-[#0F172A]">Techpivo Media</strong><br className="hidden sm:block" />
            123 Innovation Drive, San Francisco, CA 94105
          </p>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Every message sent through the form above gets an instant confirmation, and our team
            replies within 24 hours on business days. Order disputes are prioritised — include
            your order reference and we will get on it the same working day.
          </p>
        </div>
      </div>
    </PageShell>
  );
}
