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
        <div className="grid max-h-40 gap-2 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
          {options.map((o) => (
            <label key={o.value} className="flex items-center gap-2 text-sm text-foreground">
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
