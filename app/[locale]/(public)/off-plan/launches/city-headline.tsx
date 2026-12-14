"use client";

/**
 * The launches headline with its city as a dropdown: "Every launch in
 * [Abu Dhabi ▾]." Picking another city opens that city's page.
 *
 * The list is placed by CSS alone rather than by a popover library: the public
 * site is drawn with CSS `zoom` on mid-width desktops (globals.css), and a
 * menu positioned from measured coordinates lands on top of the headline
 * there.
 */

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/i18n/link";

export function CityHeadline({
  before,
  after,
  emirate,
  cities,
}: {
  /** The headline either side of the city's name. */
  before: string;
  after: string;
  emirate: string;
  cities: { slug: string; label: string; href: string }[];
}) {
  const t = useTranslations("common");
  const current = cities.find((c) => c.slug === emirate);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      {before}
      {/* Keeps the full stop on the city's line. */}
      <span className="whitespace-nowrap">
        <span
          ref={rootRef}
          className="relative inline-block"
          // Tabbing past the last city closes the list.
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
          }}
        >
          <button
            ref={buttonRef}
            type="button"
            title={t("emirate")}
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 border-b-2 border-bz-teal text-bz-teal transition-colors hover:border-bz-navy hover:text-bz-navy focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bz-teal md:gap-2.5"
          >
            {current?.label}
            <ChevronDown aria-hidden strokeWidth={1.5} className="size-[0.6em]" />
          </button>
          {open ? (
            // `start-0` grows the list towards the end of the line; on a phone
            // the city wraps to the start of its line, so it stays on screen.
            <span
              id={listId}
              className="absolute start-0 top-full z-30 mt-2 flex w-44 flex-col rounded-lg border border-bz-border bg-bz-surface p-1 font-sans text-[15px] leading-normal tracking-normal shadow-lg"
            >
              {cities.map((c) => (
                <Link
                  key={c.slug}
                  href={c.href}
                  aria-current={c.slug === emirate ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center justify-between gap-6 rounded-md px-3 text-bz-ink hover:bg-bz-surface-2"
                >
                  {c.label}
                  {c.slug === emirate ? <Check aria-hidden size={15} /> : null}
                </Link>
              ))}
            </span>
          ) : null}
        </span>
        {after}
      </span>
    </>
  );
}
