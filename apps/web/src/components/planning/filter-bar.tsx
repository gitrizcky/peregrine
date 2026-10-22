import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Filters } from "@/lib/reporting/model";
export function PlanningFilters({
  filters,
  teams,
  projects,
  cycles,
  users,
  hidden = {},
  range,
}: {
  filters: Filters;
  teams: { id: string; name: string }[];
  projects: { id: string; name: string }[];
  cycles: { id: string; name: string }[];
  users: { id: string; name: string }[];
  hidden?: Record<string, string>;
  range?: { from: string; to: string };
}) {
  return (
    <form
      className={`grid grid-cols-2 items-end gap-2 rounded-xl border border-border bg-card p-3 ${range ? "md:grid-cols-3 xl:grid-cols-7" : "lg:grid-cols-5"}`}
      aria-label="Planning filters"
    >
      {Object.entries(hidden).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      {(
        [
          ["team", "Team", teams],
          ["project", "Project", projects],
          ["cycle", "Sprint", cycles],
          ["assignee", "Assignee", users],
        ] as const
      ).map(([key, label, options]) => (
        <label key={key} className="min-w-0 text-xs text-muted-foreground">
          {label}
          <NativeSelect
            name={key}
            defaultValue={filters[key] || ""}
            aria-label={label}
          >
            <option value="">All {label.toLowerCase()}s</option>
            {key === "assignee" && (
              <option value="unassigned">Unassigned</option>
            )}
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </NativeSelect>
        </label>
      ))}
      {range && (
        <>
          <label className="min-w-0 text-xs text-muted-foreground">
            From
            <Input type="date" name="from" defaultValue={range.from} required />
          </label>
          <label className="min-w-0 text-xs text-muted-foreground">
            To
            <Input type="date" name="to" defaultValue={range.to} required />
          </label>
        </>
      )}
      <Button
        type="submit"
        variant="outline"
        className="min-w-0 whitespace-normal"
      >
        Apply filters
      </Button>
    </form>
  );
}
export function queryLink(
  base: string,
  query: Record<string, string | string[] | undefined>,
  patch: Record<string, string | undefined>,
) {
  const result = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...query, ...patch }))
    if (typeof v === "string" && v) result.set(k, v);
  return base + "?" + result.toString();
}
