"use client";
import { useEffect, useId, useState } from "react";

export function SearchBox({
  label,
  placeholder,
  suggestions,
  onQueryChange,
  onSubmit,
  debounceMs = 250,
  noResultsLabel,
}: {
  label: string;
  placeholder: string;
  suggestions: string[];
  onQueryChange?: (q: string) => void;
  onSubmit?: (q: string) => void;
  debounceMs?: number;
  noResultsLabel?: (query: string) => string;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const t = setTimeout(() => onQueryChange?.(query), debounceMs);
    return () => clearTimeout(t);
  }, [query, debounceMs, onQueryChange]);

  const show = open && query.trim().length > 0;
  const listId = `${id}-list`;
  const choose = (value: string) => {
    setQuery(value);
    setOpen(false);
    setActive(-1);
    onSubmit?.(value);
  };

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="sr-only">
        {label}
      </label>
      <input
        id={`${id}-input`}
        type="search"
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        className="min-h-11 w-full rounded-md border border-border bg-surface px-4 text-text placeholder:text-text-2"
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, suggestions.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            choose(active >= 0 ? (suggestions[active] ?? query) : query);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={label}
        hidden={!show}
        className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-md border border-border bg-surface-2 shadow-md"
      >
        {suggestions.length === 0 && noResultsLabel ? (
          <li
            role="option"
            aria-selected="false"
            aria-disabled="true"
            className="px-4 py-3 text-sm text-text-2"
          >
            {noResultsLabel(query)}
          </li>
        ) : null}
        {suggestions.map((s, i) => (
          <li
            key={s}
            id={`${id}-opt-${i}`}
            role="option"
            aria-selected={i === active}
            className={`cursor-pointer px-4 py-3 text-sm ${i === active ? "bg-border" : ""}`}
            onMouseDown={(e) => {
              e.preventDefault();
              choose(s);
            }}
          >
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}
