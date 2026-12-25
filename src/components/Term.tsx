import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GLOSSARY, type GlossaryId } from "../game/glossary";

export function Term({ id }: { id: GlossaryId }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const item = GLOSSARY[id];

  useLayoutEffect(() => {
    if (!open || !tip.current) return;
    const node = tip.current;
    node.style.left = "0px";
    node.style.right = "auto";
    const rect = node.getBoundingClientRect();
    const pad = 12;
    if (rect.right > window.innerWidth - pad) {
      node.style.left = "auto";
      node.style.right = "0px";
    }
    const next = node.getBoundingClientRect();
    if (next.left < pad) {
      node.style.left = `${pad - next.left}px`;
      node.style.right = "auto";
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <span className="term" ref={root}>
      {item.label}
      <button
        type="button"
        className="info"
        aria-label={`Qué es ${item.label}`}
        aria-expanded={open}
        onClick={(event) => {
          if (event.detail === 0) setOpen((value) => !value);
        }}
        onPointerUp={(event) => {
          if (event.pointerType !== "mouse") setOpen((value) => !value);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setOpen(false);
        }}
      >
        i
      </button>
      {open && (
        <span className="tip" role="tooltip" ref={tip}>
          {item.text}
        </span>
      )}
    </span>
  );
}
