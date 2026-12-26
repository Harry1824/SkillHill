import { TypingCategory, TypingDuration } from "./typing-test.js";

export interface TypingPassage {
  id: string;
  title: string;
  text: string;
  category: TypingCategory;
}

export const TYPING_PASSAGES: Record<TypingCategory, TypingPassage[]> = {
  programming: [
    {
      id: "prog-1",
      category: "programming",
      title: "Asynchronous Concurrency",
      text: "Asynchronous programming enables non-blocking input and output operations in modern web servers. By dispatching expensive tasks to background thread pools and listening on event loops, runtimes like Node.js maintain high throughput across thousands of concurrent network connections without allocating separate operating system threads for each client request.",
    },
    {
      id: "prog-2",
      category: "programming",
      title: "Data Structures & Big-O",
      text: "Hash tables provide average constant time complexity, or O(1), for key lookups, insertions, and deletions by computing deterministic integer hashes across buckets. However, when hash collisions occur frequently, degenerate search degrades toward linear O(n) performance unless dynamic resizing or balanced tree buckets are used.",
    },
    {
      id: "prog-3",
      category: "programming",
      title: "ACID Database Guarantees",
      text: "Relational and distributed document databases enforce atomicity, consistency, isolation, and durability to guarantee financial integrity. During high-concurrency ledger updates, write locks or multi-version concurrency controls prevent dirty reads, phantom rows, and double-spending across transactions.",
    },
  ],
  general: [
    {
      id: "gen-1",
      category: "general",
      title: "The Architecture of Deep Focus",
      text: "Deep work is the ability to focus without distraction on a cognitively demanding task. It is a skill that allows you to quickly master complicated information and produce better results in less time. In an economy defined by rapid technological change, deliberate concentration has become an exceptionally rare and valuable competitive advantage.",
    },
    {
      id: "gen-2",
      category: "general",
      title: "Engineering Craftsmanship",
      text: "True craftsmanship is not merely about writing code that compiles; it is about building systems that endure. Clear naming conventions, disciplined testing, deterministic logic, and respectful documentation transform fragile prototypes into resilient platforms that teams can evolve with confidence for decades.",
    },
    {
      id: "gen-3",
      category: "general",
      title: "Mental Models for Problem Solving",
      text: "First-principles thinking requires breaking down a complex problem into its most fundamental truths and reasoning upward from there. By challenging inherited assumptions and analyzing root causes, engineers discover creative solutions that conventional thinking routinely overlooks.",
    },
  ],
  literature: [
    {
      id: "lit-1",
      category: "literature",
      title: "On the Shortness of Life",
      text: "It is not that we have a short time to live, but that we waste a great deal of it. Life is long enough, and a sufficiently generous estimate has been given to us for the highest achievements, if it were all well invested. But when it is squandered in luxury and carelessness, we are forced at last to realize it has passed.",
    },
    {
      id: "lit-2",
      category: "literature",
      title: "The Practice of Mastery",
      text: "Excellence is never an accident. It is always the result of high intention, sincere effort, and intelligent execution; it represents the wise choice of many alternatives. Choice, not chance, determines your destiny, and consistent daily repetition turns modest skill into formidable mastery.",
    },
  ],
};

export function getPassageById(id: string): TypingPassage | undefined {
  for (const cat of Object.keys(TYPING_PASSAGES) as TypingCategory[]) {
    const found = TYPING_PASSAGES[cat].find((p) => p.id === id);
    if (found) return found;
  }
  return undefined;
}

export function getRandomPassage(category?: TypingCategory): TypingPassage {
  const cat = category && TYPING_PASSAGES[category] ? category : "programming";
  const passages = TYPING_PASSAGES[cat];
  const index = Math.floor(Math.random() * passages.length);
  return passages[index];
}
