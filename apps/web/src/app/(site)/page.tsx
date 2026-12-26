import * as React from "react";
import { HeroSection } from "../../components/site/hero-section";
import { WinnersMarquee } from "../../components/site/winners-marquee";
import { WhySkillHill } from "../../components/site/why-skillhill";
import { HowItWorks } from "../../components/site/how-it-works";
import { LiveContestsSection } from "../../components/site/live-contests-section";
import { PracticeSection } from "../../components/site/practice-section";
import { FaqSection } from "../../components/site/faq-section";
import { SocialProof } from "../../components/site/social-proof";

export const metadata = {
  title: "SkillHill · Compete. Solve. Win Real Prizes.",
  description:
    "Pay ₹20 to enter a timed coding contest, race the clock against other developers, and climb the leaderboard for prize money. Skill-based programming arena.",
};

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <WinnersMarquee />
      <WhySkillHill />
      <HowItWorks />
      <LiveContestsSection />
      <PracticeSection />
      <FaqSection />
      <SocialProof />
    </>
  );
}
