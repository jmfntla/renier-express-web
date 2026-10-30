"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useConfirmNavigation } from "./unsaved-changes";
import { Icon } from "@/components/ui/icon";
import { PHONE_LAYOUT_QUERY, useMediaQuery } from "@/lib/browser/media";

/**
 * The only order search entry point, always in the navbar. It searches recent
 * orders by reference or recipient and opens the Orders page with the
 * results. "/" anywhere focuses it; Escape clears it.
 */
export function OrderSearch() {
  const router = useRouter();
  const confirmNavigation = useConfirmNavigation();
  const pathname = usePathname();
  const params = useSearchParams();
  const onOrders = pathname === "/member/orders";
  const current = onOrders ? (params.get("search") ?? "") : "";
  const [value, setValue] = useState(current);
  const [shown, setShown] = useState(current);
  const input = useRef<HTMLInputElement>(null);
  const phone = useMediaQuery(PHONE_LAYOUT_QUERY);

  // Follow the Orders page's search when it changes there (for example "Clear search").
  if (shown !== current) {
    setShown(current);
    setValue(current);
  }

  useEffect(() => {
    function slash(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const typing =
        target?.closest("input, textarea, select, [contenteditable='true']") ||
        document.querySelector("dialog[open]");
      if (typing) return;
      event.preventDefault();
      input.current?.focus();
    }
    document.addEventListener("keydown", slash);
    return () => document.removeEventListener("keydown", slash);
  }, []);

  return (
    <form
      role="search"
      className="order-search"
      onSubmit={(event) => {
        event.preventDefault();
        const search = value.trim();
        const query = new URLSearchParams();
        if (search) query.set("search", search);
        const suffix = query.size ? `?${query}` : "";
        confirmNavigation(() => router.push(`/member/orders${suffix}`));
      }}
    >
      <label htmlFor="order-search" className="sr-only">
        Search orders
      </label>
      <Icon name="search" size={20} />
      <input
        ref={input}
        id="order-search"
        type="search"
        name="search"
        value={value}
        maxLength={100}
        autoComplete="off"
        enterKeyHint="search"
        placeholder={phone ? "Search orders" : "Search orders by reference or recipient"}
        aria-describedby="order-search-hint"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            setValue("");
          }
        }}
      />
      <kbd className="order-search-key" aria-hidden="true">
        /
      </kbd>
      <span id="order-search-hint" hidden>
        Opens the Orders page with the results. Press slash to come back here.
      </span>
    </form>
  );
}
