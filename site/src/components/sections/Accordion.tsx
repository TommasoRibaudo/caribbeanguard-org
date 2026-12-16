"use client";

import { useId, useState } from "react";
import type { AccordionItem, Theme } from "@/lib/content-types";

type AccordionProps = {
  theme?: Theme;
  items: AccordionItem[];
  allowMultiple?: boolean;
};

export default function Accordion({
  theme = "white",
  items,
  allowMultiple = false,
}: AccordionProps) {
  const [openItems, setOpenItems] = useState<Set<number>>(new Set());
  const id = useId();

  const toggle = (index: number) => {
    setOpenItems((prev) => {
      const next = allowMultiple ? new Set(prev) : new Set<number>();
      if (prev.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  return (
    <section className={`theme-${theme} bg-background text-foreground`}>
      <div className="mx-auto max-w-3xl px-6 py-16 md:py-24">
        <div className="accordion-list">
          {items.map((item, i) => {
            const isOpen = openItems.has(i);
            return (
              <div className="accordion-item" key={item.title + i}>
                <button
                  type="button"
                  className="accordion-trigger"
                  aria-expanded={isOpen}
                  aria-controls={`${id}-${i}`}
                  onClick={() => toggle(i)}
                >
                  <span>{item.title}</span>
                  <span
                    className={`accordion-mark ${
                      isOpen ? "rotate-45" : ""
                    }`}
                    aria-hidden="true"
                  >
                    +
                  </span>
                </button>
                <div
                  id={`${id}-${i}`}
                  hidden={!isOpen}
                >
                  <div className="overflow-hidden">
                    <div
                      className="rich-text accordion-panel"
                      dangerouslySetInnerHTML={{ __html: item.contentHtml }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
