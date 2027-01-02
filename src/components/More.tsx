import { useState, type ReactNode } from "react";

export function More({ lead, children, testId }: { lead: string; children: ReactNode; testId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="more-fold" data-testid={testId}>
      <p>{lead}</p>
      <button type="button" className="text-link" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "Ver menos" : "Ver más"}
      </button>
      {open && <div className="more-body">{children}</div>}
    </div>
  );
}

export function SourceTip({ text, testId }: { text: string; testId?: string }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <span className="source-tip">
      <button type="button" className="source-toggle" aria-expanded={open} aria-label="Ver fuente" title={text} data-testid={testId} onClick={() => setOpen((value) => !value)}>ⓘ</button>
      {open && <small>{text}</small>}
    </span>
  );
}
