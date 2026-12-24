import { Checkbox } from "@/components/ui/checkbox";
import { toggleIn } from "@/lib/portal-data";

export function CheckList<T extends string>({
  legend,
  options,
  selected,
  onChange,
  empty,
}: {
  legend: string;
  options: { value: T; label: string }[];
  selected: T[];
  onChange: (next: T[]) => void;
  empty?: string;
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1.5 text-sm font-medium text-foreground">{legend}</legend>
      {options.length ? (
        <div className="grid max-h-48 gap-1.5 overflow-y-auto rounded-lg border p-2.5 sm:max-h-40 sm:grid-cols-2 sm:gap-2 sm:p-3">
          {options.map((o) => (
            <label
              key={o.value}
              className="flex min-h-[38px] cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm text-foreground transition-colors active:bg-muted sm:min-h-0 sm:px-0"
            >
              <Checkbox
                checked={selected.includes(o.value)}
                onCheckedChange={() => onChange(toggleIn(selected, o.value))}
              />
              <span className="truncate">{o.label}</span>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{empty ?? "Nothing to choose from yet."}</p>
      )}
    </fieldset>
  );
}
