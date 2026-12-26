import * as React from "react";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@skillhill/ui";

const FAQS = [
  {
    value: "cost",
    question: "How much does it cost to join a contest?",
    answer:
      "Most contests cost ₹20 to enter. Some warmup contests are completely free. The entry fee goes into the prize pool minus a small platform fee.",
  },
  {
    value: "payout-timing",
    question: "When do I get my prize money?",
    answer:
      "Prizes are credited to your platform wallet automatically within minutes after the contest is settled and rankings are finalized.",
  },
  {
    value: "withdraw",
    question: "How do I withdraw my winnings?",
    answer:
      "You can request a withdrawal directly to your verified bank account or UPI ID once your KYC is approved. Withdrawals are processed safely via RazorpayX.",
  },
  {
    value: "ties",
    question: "What happens if two people have the same score?",
    answer:
      "Ties are broken by the total time taken to solve problems (including penalty time for incorrect submissions). If scores and times are identical, the prize for those positions is split equally.",
  },
  {
    value: "payment-safety",
    question: "Is my payment information safe?",
    answer:
      "Yes. All payment transactions are processed securely through Razorpay. SkillHill never stores your credit card, debit card, or banking credentials directly on our servers.",
  },
  {
    value: "free-practice",
    question: "Can I practice without paying?",
    answer:
      "Absolutely. The practice problem library and warmup contests are completely free to access for all registered members with no entry fee.",
  },
];

export function FaqSection() {
  return (
    <section className="py-16 sm:py-24 border-t border-zinc-900">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="text-center mb-10">
          <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
            FAQ
          </span>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
            Frequently asked questions
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            Everything about entry fees, prizes, and how contests work.
          </p>
        </div>

        <Accordion type="single" defaultValue="cost" className="space-y-3">
          {FAQS.map((faq) => (
            <AccordionItem key={faq.value} value={faq.value}>
              <AccordionTrigger value={faq.value}>
                {faq.question}
              </AccordionTrigger>
              <AccordionContent value={faq.value}>
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
