import { Form, useForm } from "@void/react";

type Props = {
  /** 送信先の named action。 */
  action: "/admin/smoke-check?record" | "/admin/smoke-check?startWorkflow";
  inputLabel: string;
  submitLabel: string;
};

export function SmokeCheckNoteForm({ action, inputLabel, submitLabel }: Props) {
  const form = useForm(action, { note: "" });

  return (
    <Form form={form} className="flex gap-2">
      <input
        name="note"
        aria-label={inputLabel}
        required
        maxLength={200}
        className="flex-1 rounded border border-line-strong px-3 py-2"
        value={form.data.note}
        onChange={(event) => form.setData("note", event.target.value)}
      />
      <button
        type="submit"
        disabled={form.pending}
        className="rounded bg-brand-gradient px-4 py-2 text-primary-ink disabled:opacity-60"
      >
        {submitLabel}
      </button>
    </Form>
  );
}
