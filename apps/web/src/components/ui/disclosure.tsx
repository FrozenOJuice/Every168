import { ChevronDown } from "lucide-react";
import type { DetailsHTMLAttributes } from "react";

export function Disclosure({
  label,
  children,
  className = "",
  ...details
}: DetailsHTMLAttributes<HTMLDetailsElement> & { label: string }) {
  return (
    <details className={`inline-editor ${className}`} {...details}>
      <summary className="inline-editor-heading">
        {label}
        <ChevronDown
          className="disclosure-chevron"
          size={16}
          aria-hidden="true"
        />
      </summary>
      <div className="disclosure-content">{children}</div>
    </details>
  );
}
