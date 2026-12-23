import { useRef, useState } from "react";
import { Pencil, Plus, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function Editable({
  value = "",
  label,
  save,
  mode = "text",
  multiline = false,
}: {
  value?: string;
  label: string;
  save: (value: string) => void;
  mode?: "text" | "rename" | "add" | "exclude";
  multiline?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [original, setOriginal] = useState(value);
  const changed = original !== value;
  const trigger = useRef<HTMLButtonElement>(null);
  const action =
    mode === "exclude" ? "Exclude" : mode === "add" ? "Add" : "Save";
  const name = mode === "text" ? "Edit " + label : label;
  const Icon = mode === "add" ? Plus : mode === "exclude" ? Ban : Pencil;
  function close() {
    setDraft(null);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  if (draft === null) {
    const props = {
      ref: trigger,
      "aria-label": name,
      title: name,
      onClick: () => {
        setOriginal(value);
        setDraft(value);
      },
    };
    return mode === "text" ? (
      <button className="editable" {...props}>
        {value || "Add " + label.toLowerCase()} <Pencil size={14} />
      </button>
    ) : (
      <Button variant="ghost" size={mode === "add" ? "sm" : "icon"} {...props}>
        <Icon />
        {mode === "add" && label}
      </Button>
    );
  }
  const Field = multiline ? Textarea : Input;
  return (
    <form
      className="grow min-w-0 flex flex-wrap gap-2 py-2 items-center"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed) return;
        const text = draft.trim();
        if (!text && !multiline) return;
        if (text !== value) save(text);
        close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <label className="grow min-w-0 basis-40 text-sm">
        {mode === "exclude"
          ? "Reason to " + label.replace(/^Exclude/, "exclude")
          : label}
        <Field
          autoFocus
          required={!multiline}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </label>
      {changed && (
        <p role="alert">
          The saved value changed while you were editing. Copy your draft and
          reopen the editor to review the latest version.
        </p>
      )}
      <Button size="sm" disabled={changed || (!multiline && !draft.trim())}>
        {action}
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={close}>
        Cancel
      </Button>
    </form>
  );
}
