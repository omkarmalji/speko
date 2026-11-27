import type { Issue } from "../lib/checks";
import { display, eyeFields, eyes, fieldLabel, type Field, type Grid, valueOf } from "../lib/prescription";

export function PrescriptionGrid({ grid, issues = [], changed = [], draft = {}, onEdit, onBlur }: {
  grid: Grid;
  issues?: Issue[];
  changed?: Field[];
  draft?: Partial<Record<Field, string>>;
  onEdit?: (field: Field, input: string) => void;
  onBlur?: (field: Field) => void;
}) {
  const renderField = (field: Field) => {
    const cell = grid[field];
    const value = valueOf(cell);
    const formatted = value === undefined ? "" : display(field, value);
    const issue = issues.find(issue => issue.field === field);
    if (!onEdit) return <span className="record-value">{formatted || "·"}</span>;
    return <input
      type="text"
      spellCheck={false}
      autoComplete="off"
      className={["rx-value", issue?.level, changed.includes(field) && "changed"].filter(Boolean).join(" ")}
      aria-label={fieldLabel(field)}
      aria-invalid={issue?.level === "blocked" || undefined}
      id={field.replace(".", "-")}
      data-long={(draft[field] ?? formatted).length > 5}
      placeholder={cell.status === "needs choice" ? "?" : "·"}
      value={draft[field] ?? formatted}
      onChange={event => onEdit(field, event.target.value)}
      onBlur={() => onBlur?.(field)}
    />;
  };
  return <>
    <table className="rx-table" aria-label="Prescription">
      <thead><tr><th scope="col">Eye</th>{eyeFields.map(field => <th key={field} scope="col">{field[0].toUpperCase() + field.slice(1)}</th>)}</tr></thead>
      <tbody>
        {eyes.map(eye => <tr key={eye} className={eye}>
          <th scope="row"><span className="eye-code">{eye === "right" ? "R" : "L"}</span><span>{eye === "right" ? "Right" : "Left"}</span></th>
          {eyeFields.map(field => <td key={field}>{renderField(`${eye}.${field}`)}</td>)}
        </tr>)}
      </tbody>
    </table>
    <div className="pd-row"><span>Pupillary distance</span><span className="pd-number">{renderField("pd")} <span>mm</span></span></div>
  </>;
}
