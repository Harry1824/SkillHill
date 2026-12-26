"use client";

import * as React from "react";
import { Copy, Check, RotateCcw } from "lucide-react";
import { Button } from "@skillhill/ui";

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  language: string;
  readOnly?: boolean;
  onReset?: () => void;
  hasDraft?: boolean;
}

export function CodeEditor({
  value,
  onChange,
  language,
  readOnly = false,
  onReset,
  hasDraft = false,
}: CodeEditorProps) {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = React.useRef<HTMLDivElement>(null);
  const [copied, setCopied] = React.useState(false);
  const [showResetConfirm, setShowResetConfirm] = React.useState(false);

  // Synchronize scroll between line numbers gutter and textarea
  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = e.currentTarget.scrollTop;
    }
  };

  // Calculate lines
  const lines = React.useMemo(() => {
    const count = (value.match(/\n/g) || []).length + 1;
    return Array.from({ length: Math.max(count, 15) }, (_, i) => i + 1);
  }, [value]);

  // Tab key handling for code indentation
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const indent = "    "; // 4 spaces

      if (e.shiftKey) {
        // Dedent current line
        const before = value.substring(0, start);
        const lastNewline = before.lastIndexOf("\n");
        const lineStart = lastNewline === -1 ? 0 : lastNewline + 1;
        const currentLine = value.substring(lineStart, start);

        if (currentLine.startsWith(indent)) {
          const newValue = value.substring(0, lineStart) + value.substring(lineStart + 4);
          onChange(newValue);
          setTimeout(() => {
            textarea.selectionStart = textarea.selectionEnd = Math.max(lineStart, start - 4);
          }, 0);
        }
      } else {
        // Indent
        const newValue = value.substring(0, start) + indent + value.substring(end);
        onChange(newValue);
        setTimeout(() => {
          textarea.selectionStart = textarea.selectionEnd = start + indent.length;
        }, 0);
      }
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col h-full rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden shadow-md">
      {/* Editor Top Bar */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 bg-zinc-900/90 px-3.5 py-2 text-xs font-mono">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-orange-500/80" />
          <span className="text-zinc-300 font-semibold uppercase">{language}</span>
          {hasDraft && (
            <span className="rounded bg-zinc-800/80 px-2 py-0.5 text-[10px] text-zinc-400">
              Draft saved locally
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors"
            title="Copy source code"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>

          {onReset && (
            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-400 hover:text-red-300 hover:bg-zinc-800/60 transition-colors"
              title="Reset code to starter template"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Editor Body: Line Numbers + Textarea */}
      <div className="relative flex-1 flex overflow-hidden min-h-[380px] sm:min-h-[460px]">
        {/* Line Numbers Gutter */}
        <div
          ref={lineNumbersRef}
          aria-hidden="true"
          className="w-12 select-none overflow-hidden bg-zinc-950 py-3 text-right font-mono text-xs text-zinc-600 border-r border-zinc-800/60 pr-2.5 leading-6"
        >
          {lines.map((num) => (
            <div key={num}>{num}</div>
          ))}
        </div>

        {/* Code Input Area */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={handleScroll}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="flex-1 resize-none bg-zinc-950 py-3 px-3 font-mono text-xs sm:text-[13px] text-zinc-100 leading-6 focus:outline-none selection:bg-orange-600/30 overflow-auto whitespace-pre font-normal"
          placeholder="// Write your solution here..."
        />
      </div>

      {/* Reset Confirmation Overlay */}
      {showResetConfirm && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-xl border border-zinc-700 bg-zinc-900 p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-white mb-1.5">Reset Code to Template?</h3>
            <p className="text-xs text-zinc-400 mb-4 leading-relaxed">
              Your current draft code will be replaced with the default starter code for {language}. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowResetConfirm(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  onReset?.();
                  setShowResetConfirm(false);
                }}
                className="text-xs font-semibold bg-red-600 hover:bg-red-500 text-white"
              >
                Reset Code
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
