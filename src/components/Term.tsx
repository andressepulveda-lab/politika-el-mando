import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GLOSSARY, type GlossaryId } from "../game/glossary";

function overlaps(a: DOMRect, b: DOMRect) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export function Term({ id }: { id: GlossaryId }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const item = GLOSSARY[id];

  useLayoutEffect(() => {
    if (!open || !tip.current || !root.current) return;
    const node = tip.current;
    const host = root.current;
    const pad = 12;

    const clampX = () => {
      node.style.left = "0px";
      node.style.right = "auto";
      const rect = node.getBoundingClientRect();
      if (rect.right > window.innerWidth - pad) {
        node.style.left = "auto";
        node.style.right = "0px";
      }
      const next = node.getBoundingClientRect();
      if (next.left < pad) {
        node.style.left = `${pad - next.left}px`;
        node.style.right = "auto";
      }
    };

    const place = (above: boolean) => {
      node.style.top = above ? "auto" : "calc(100% + 6px)";
      node.style.bottom = above ? "calc(100% + 6px)" : "auto";
      clampX();
    };

    const preferAbove = Boolean(host.closest(".status-strip"));
    place(preferAbove);

    const tipRect = node.getBoundingClientRect();
    const hitsControl = [...document.querySelectorAll("button, input, select, a, textarea, label, h1, h2")].some((el) => {
      if (host.contains(el)) return false;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      return overlaps(tipRect, rect);
    });
    const hitsEdge = preferAbove ? tipRect.top < pad : tipRect.bottom > window.innerHeight - pad;
    if ((hitsControl || hitsEdge) && !preferAbove) {
      const hostRect = host.getBoundingClientRect();
      if (hostRect.top - tipRect.height - 6 > pad) place(true);
    } else if (preferAbove && tipRect.top < pad) {
      place(false);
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
