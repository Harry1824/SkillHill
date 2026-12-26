import * as React from "react";
import { Card, CardHeader, CardTitle, CardContent, Button } from "@skillhill/ui";
import { MessageSquare, Mail, Clock, ShieldCheck } from "lucide-react";

const SUPPORT_TOPICS = [
  {
    title: "General Platform Inquiries",
    description: "Account access, profile updates, rules clarification, or tournament schedules.",
    message: "Hello SkillHill Team, I have a general question regarding the platform.",
  },
  {
    title: "Contest & Judging Assistance",
    description: "Questions regarding problem descriptions, compiler flags, or scoreboards.",
    message: "Hello SkillHill Team, I need assistance with a coding contest or problem evaluation.",
  },
  {
    title: "Payment & Wallet Queries",
    description: "Assistance regarding payment hold policies, entry fee deductions, or bank KYC.",
    message: "Hello SkillHill Team, I have an inquiry regarding payments or wallet balance.",
  },
];

export default function ContactPage() {
  return (
    <div className="py-10 sm:py-16">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        {/* Header */}
        <div className="mb-10 text-center max-w-2xl mx-auto">
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
            Support Center
          </span>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-zinc-100 sm:text-4xl">
            Customer Escalation &amp; Support
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Have a question or running into an issue? Our team is available through our official WhatsApp escalation line and email.
          </p>
        </div>

        {/* Primary Contact Banner */}
        <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/20 p-6 sm:p-8 mb-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-md mb-4">
            <MessageSquare className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-zinc-100">
            Official WhatsApp Support
          </h2>
          <p className="mt-2 text-sm text-zinc-400 max-w-md mx-auto">
            Directly connect with our operations and engineering team on WhatsApp for fastest assistance.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="https://wa.me/917479934748?text=Hello%20SkillHill%20Team%2C%20I%20need%20assistance%20with%20your%20platform."
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button
                variant="primary"
                size="md"
                className="bg-[#25D366] hover:bg-[#20ba5a] text-white gap-2 font-semibold shadow-md shadow-emerald-950"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Chat on WhatsApp (+91 7479934748)</span>
              </Button>
            </a>
          </div>
        </div>

        {/* Support Topics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          {SUPPORT_TOPICS.map((topic) => (
            <Card key={topic.title} className="bg-zinc-900/60 border-zinc-800 flex flex-col justify-between">
              <CardHeader>
                <CardTitle className="text-sm font-semibold text-zinc-100">
                  {topic.title}
                </CardTitle>
                <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                  {topic.description}
                </p>
              </CardHeader>
              <CardContent>
                <a
                  href={`https://wa.me/917479934748?text=${encodeURIComponent(topic.message)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-block"
                >
                  <Button variant="outline" size="sm" className="w-full text-xs gap-1.5 border-zinc-800">
                    <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Send Message</span>
                  </Button>
                </a>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Operating Hours & Email Info */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-orange-400 shrink-0" />
            <span>Response window: Monday – Sunday, 9:00 AM – 11:00 PM IST</span>
          </div>
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-sky-400 shrink-0" />
            <span>Email: support@skillhill.dev</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>Verified Customer Support</span>
          </div>
        </div>
      </div>
    </div>
  );
}
