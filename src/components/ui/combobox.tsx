"use client";
import { useId, useState, type ReactNode, type RefObject } from "react";
import { Icon } from "./icon";

export type ComboOption = {
  id: string;
  label: string;
  detail?: string;
  group?: string;
  icon?: "pin" | "search";
  onChoose: () => void;
};

/**
 * A text input with a list of options (ARIA 1.2 combobox, list autocomplete).
 * Arrow keys move through the options, Enter chooses, Escape closes. The list
 * shows whenever the input has focus and there is something to show.
 */
export function Combobox({
  id,
  inputRef,
  value,
  onValueChange,
  options,
  status,
  placeholder,
  describedBy,
  invalid,
  disabled,
  onEscape,
  footer,
  open,
  onOpenChange,
  label,
}: {
  id: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  value: string;
  onValueChange: (value: string) => void;
  options: ComboOption[];
  /** A line under the options: "Searching…", or why search is unavailable. */
  status?: ReactNode;
  placeholder?: string;
  describedBy?: string;
  invalid?: boolean;
  disabled?: boolean;
  onEscape?: () => void;
  footer?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Accessible name when no <label for> points at the input. */
  label?: string;
}) {
  const listId = `${id}-list`;
  const base = useId().replace(/:/g, "");
  const [active, setActive] = useState(-1);
  const shown = open && (options.length > 0 || Boolean(status) || Boolean(footer));
  const activeId = active >= 0 && active < options.length ? `${base}-${active}` : undefined;

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    option.onChoose();
    setActive(-1);
  }

  return (
    <div className="combobox">
      <div className="combobox-field">
        <Icon name="search" size={20} />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={shown}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          placeholder={placeholder}
          disabled={disabled}
          value={value}
          onFocus={() => onOpenChange(true)}
          onChange={(event) => {
            onValueChange(event.target.value);
            setActive(-1);
            onOpenChange(true);
          }}
          onBlur={(event) => {
            const next = event.relatedTarget as Node | null;
            if (!next || !event.currentTarget.closest(".combobox")?.contains(next))
              onOpenChange(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              onOpenChange(true);
              setActive((index) => Math.min(options.length - 1, index + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => Math.max(0, index - 1));
            } else if (event.key === "Enter" && activeId) {
              event.preventDefault();
              choose(active);
            } else if (event.key === "Escape" && shown) {
              event.preventDefault();
              event.stopPropagation();
              onOpenChange(false);
              onEscape?.();
            }
          }}
        />
      </div>
      <div className="combobox-popup overlay" hidden={!shown}>
        <ul id={listId} role="listbox" aria-label={label ?? "Suggestions"}>
          {options.map((option, index) => {
            const previous = options[index - 1]?.group;
            const heading = option.group && option.group !== previous ? option.group : undefined;
            return (
              <li
                key={`${option.group ?? ""}-${option.id}`}
                id={`${base}-${index}`}
                role="option"
                aria-selected={index === active}
                className="combobox-option"
                data-group-start={heading ? "true" : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
              >
                {heading && (
                  <span className="combobox-group" aria-hidden="true">
                    {heading}
                  </span>
                )}
                <span className="combobox-option-main">
                  <Icon name={option.icon ?? "pin"} size={20} />
                  <span>
                    <span className="combobox-label">{option.label}</span>
                    {option.detail && <span className="combobox-detail">{option.detail}</span>}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        {status && (
          <p className="combobox-status" role="status">
            {status}
          </p>
        )}
        {footer && <div className="combobox-footer">{footer}</div>}
      </div>
    </div>
  );
}
