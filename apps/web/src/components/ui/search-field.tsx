import { Search } from "lucide-react";
import type { InputHTMLAttributes } from "react";

export function SearchField({
  label,
  className = "",
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string }) {
  return (
    <label className={`search-field ${className}`}>
      <span className="sr-only">{label}</span>
      <Search size={18} aria-hidden="true" />
      <input
        autoComplete="off"
        type="search"
        placeholder={label + "…"}
        {...input}
      />
    </label>
  );
}
