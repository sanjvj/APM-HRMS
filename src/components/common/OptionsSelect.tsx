import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface OptionItem {
  value: string;
  label: string;
}

interface Props {
  value: string;
  onValueChange: (v: string) => void;
  options: OptionItem[] | undefined;
  isLoading?: boolean;
  isError?: boolean;
  /** Optional pseudo-option rendered first (e.g. "All", "None"). */
  leading?: { value: string; label: string };
  placeholder?: string;
  disabled?: boolean;
  emptyLabel?: string;
}

/**
 * Dropdown that consumes a dynamic option list (from a hook) and uniformly
 * handles loading, error, and empty states. Keeps screens free of branching.
 */
export function OptionsSelect({
  value,
  onValueChange,
  options,
  isLoading,
  isError,
  leading,
  placeholder,
  disabled,
  emptyLabel = "No options available",
}: Props) {
  const opts = options ?? [];
  const triggerText = isLoading
    ? "Loading…"
    : isError
    ? "Couldn't load options"
    : placeholder;

  return (
    <Select
      value={value}
      onValueChange={onValueChange}
      disabled={disabled || isLoading || isError}
    >
      <SelectTrigger>
        <SelectValue placeholder={triggerText} />
      </SelectTrigger>
      <SelectContent>
        {leading && <SelectItem value={leading.value}>{leading.label}</SelectItem>}
        {!isLoading && !isError && opts.length === 0 && (
          <div className="px-2 py-1.5 text-sm text-muted-foreground">{emptyLabel}</div>
        )}
        {opts.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
