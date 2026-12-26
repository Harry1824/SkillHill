import { Router } from "express";

export function createContentRouter(): Router {
  const router = Router();

  router.get("/faqs", (_req, res) => {
    res.status(200).json({
      success: true,
      data: [
        {
          id: "faq-1",
          question: "How do contests on SkillHill work?",
          answer:
            "Contests feature a set of algorithmic problems. When a contest goes live, participants solve problems in our web workspace. Scoring is based on the number of accepted test cases and time to submit.",
        },
        {
          id: "faq-2",
          question: "What programming languages are supported in the judge?",
          answer:
            "SkillHill currently supports Python 3, JavaScript (Node.js), TypeScript, Java, and C++.",
        },
        {
          id: "faq-3",
          question: "How is code evaluated?",
          answer:
            "All submissions run in an isolated execution sandbox against comprehensive hidden test cases with strict CPU, memory, and timeout limits.",
        },
        {
          id: "faq-4",
          question: "What are the rules regarding plagiarism and fair play?",
          answer:
            "SkillHill enforces strict anti-cheat and plagiarism checks. Any accounts detected copying solutions or using unauthorized tools will be flagged and disqualified.",
        },
        {
          id: "faq-5",
          question: "Are real-money payments active on this deployment?",
          answer:
            "No. All financial transactions and payment transfers are held in this build (PAYMENT_ENABLED=false). All competitions and practice modules are free to enter.",
        },
      ],
    });
  });

  router.get("/why-choose-us", (_req, res) => {
    res.status(200).json({
      success: true,
      data: [
        {
          id: "why-1",
          title: "Real-Time Leaderboards",
          description:
            "Instant ranking updates as participants submit solutions and pass automated test cases.",
        },
        {
          id: "why-2",
          title: "Zero-Latency Cloud Sandbox",
          description:
            "Run and benchmark your algorithms in microseconds inside our sandboxed execution engine.",
        },
        {
          id: "why-3",
          title: "Rigorous Fair Play",
          description:
            "Authoritative server-side evaluation and anti-cheat validation protect the integrity of every contest.",
        },
        {
          id: "why-4",
          title: "Comprehensive Curriculum",
          description:
            "From dynamic programming to graph theory, master competitive coding with curated problem sets.",
        },
      ],
    });
  });

  router.get("/prizes/recent", (_req, res) => {
    res.status(200).json({
      success: true,
      data: [
        { id: "w1", username: "alex_coder", contestTitle: "Weekly Algorithm Challenge #42", prizeAmount: "₹2,500", rank: 1, date: "Yesterday" },
        { id: "w2", username: "code_ninja99", contestTitle: "Weekly Algorithm Challenge #42", prizeAmount: "₹1,500", rank: 2, date: "Yesterday" },
        { id: "w3", username: "divya_k", contestTitle: "Weekly Algorithm Challenge #42", prizeAmount: "₹1,000", rank: 3, date: "Yesterday" },
        { id: "w4", username: "rahul_dev", contestTitle: "Dynamic Programming Sprint #18", prizeAmount: "₹3,000", rank: 1, date: "3 days ago" },
        { id: "w5", username: "samuel_p", contestTitle: "Dynamic Programming Sprint #18", prizeAmount: "₹1,800", rank: 2, date: "3 days ago" },
      ],
    });
  });

  return router;
}
