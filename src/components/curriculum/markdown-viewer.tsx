"use client";

import * as React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { Check, Copy } from "lucide-react";

export interface MarkdownViewerProps {
  content: string;
}

export function MarkdownViewer({ content }: MarkdownViewerProps) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  // Scrollable KaTeX display blocks need keyboard focus to satisfy
  // scrollable-region-focusable; KaTeX owns their markup so tabIndex is set here.
  React.useEffect(() => {
    rootRef.current
      ?.querySelectorAll<HTMLElement>(".katex-display")
      .forEach((el) => { el.tabIndex = 0; });
  }, [content]);
  return (
    <div ref={rootRef} className="min-w-0 space-y-4 break-words text-base leading-[1.8] text-foreground selection:bg-accent-cyan/20 [&_.katex-display]:overflow-x-auto [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.9em]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          // BUG-09: lesson markdown repeats the title as a content `#` heading,
          // producing a second visible <h1>. Render markdown h1s as h2 so the
          // page keeps exactly one level-1 heading (the workspace header).
          h1: ({ children }) => (
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-8 first:mt-0 mb-4 text-foreground pb-2 border-b border-border">
              {children}
            </h2>
          ),
          h2: ({ children }) => (
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight mt-6 mb-3 text-foreground">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-lg sm:text-xl font-semibold tracking-tight mt-4 mb-2 text-foreground">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="text-base leading-[1.8] text-foreground/90 my-4">
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc list-outside pl-5 my-4 space-y-2 text-base text-foreground/90">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal list-outside pl-5 my-4 space-y-2 text-base text-foreground/90">
              {children}
            </ol>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-accent-cyan bg-accent-cyan/5 p-4 rounded-r-lg my-4 italic text-sm text-foreground">
              {children}
            </blockquote>
          ),
          pre: ({ children }) => {
            if (!React.isValidElement<{ children?: string; className?: string }>(children) || typeof children.props.children !== "string") {
              return <pre tabIndex={0} className="overflow-x-auto rounded-lg bg-muted p-4">{children}</pre>;
            }

            return <CodeBlock code={children.props.children.replace(/\n$/, "")} className={children.props.className} />;
          },
          table: ({ children }) => (
            <div className="overflow-x-auto my-4 border border-border rounded-lg" tabIndex={0}>
              <table className="w-full text-sm text-left">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="bg-muted px-4 py-2 font-semibold text-foreground border-b border-border">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-2 text-muted-foreground border-b border-border">
              {children}
            </td>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-cyan underline decoration-accent-cyan/60 underline-offset-4 hover:decoration-accent-cyan"
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function CodeBlock({ code, className }: { code: string; className?: string }) {
  const [copyState, setCopyState] = React.useState<"idle" | "copied" | "failed">("idle");
  const language = className ? className.replace("language-", "") : "text";

  React.useEffect(() => {
    if (copyState === "idle") return;
    const timer = window.setTimeout(() => setCopyState("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <div className="relative my-4 rounded-lg overflow-hidden border border-border bg-[#161512] text-[#f2ede2]">
      <div className="flex items-center justify-between px-4 py-2 bg-[#1e1c18] border-b border-border/60 text-xs text-[#b8b0a0] font-mono">
        <span>{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex min-h-9 items-center gap-1.5 px-2 py-1 rounded hover:bg-[#2a2722] text-[#f2ede2] transition-colors"
          aria-label="Copy code snippet"
        >
          {copyState === "copied" ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#70d8a7]" />
              <span className="text-[11px] text-[#70d8a7]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span className="text-xs">{copyState === "failed" ? "Copy unavailable" : "Copy"}</span>
            </>
          )}
        </button>
      </div>
      <span className="sr-only" role="status">{copyState === "copied" ? "Code copied" : copyState === "failed" ? "Copy unavailable. Select the code to copy it manually." : ""}</span>
      <pre tabIndex={0} className="p-4 overflow-x-auto text-sm font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}
