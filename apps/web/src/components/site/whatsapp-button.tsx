import * as React from "react";
import { MessageSquare } from "lucide-react";

export interface WhatsAppButtonProps {
  phoneNumber?: string;
  message?: string;
  floating?: boolean;
}

export function WhatsAppButton({
  phoneNumber = "917479934748",
  message = "Hello SkillHill Team, I need assistance with your platform.",
  floating = true,
}: WhatsAppButtonProps) {
  const encodedMessage = encodeURIComponent(message);
  const href = `https://wa.me/${phoneNumber}?text=${encodedMessage}`;

  if (!floating) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-lg bg-[#25D366] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#20ba5a] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
      >
        <MessageSquare className="h-4 w-4 fill-current" aria-hidden="true" />
        <span>Chat on WhatsApp</span>
      </a>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contact SkillHill customer support on WhatsApp"
      className="fixed bottom-6 right-6 z-50 flex h-13 w-13 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/40 transition-all hover:scale-110 hover:bg-[#20ba5a] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 p-3.5"
    >
      <svg
        className="h-6 w-6 fill-current"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.711 2.598 2.664-.698c.969.585 1.961.936 3.125.937h.005c3.179 0 5.767-2.587 5.768-5.766 0-1.54-.6-2.988-1.688-4.077-1.088-1.088-2.535-1.687-4.414-1.687zm8.387 1.341c1.393 1.393 2.16 3.245 2.16 5.215 0 4.062-3.305 7.368-7.369 7.368-1.233 0-2.434-.316-3.504-.897l-4.705 1.234 1.256-4.582c-.672-1.164-1.026-2.492-1.026-3.856 0-4.062 3.305-7.368 7.369-7.368 1.97 0 3.822.767 5.215 2.16z" />
      </svg>
    </a>
  );
}
