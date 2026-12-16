// A quiet disclosure: one chevron row that folds longer explanatory copy away
// without removing it. Native <details>/<summary>, so it is keyboard and
// screen-reader accessible with no script, and the text stays in the export
// for search. Use it for explanation only, never for safety instructions.
import type { ReactNode } from "react";

export default function Fold({ summary, children, className }: { summary: ReactNode; children: ReactNode; className?: string }) {
  return <details className={className ? `fold ${className}` : "fold"}>
    <summary>{summary}<svg className="fold-chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg></summary>
    <div className="fold-body">{children}</div>
  </details>;
}
