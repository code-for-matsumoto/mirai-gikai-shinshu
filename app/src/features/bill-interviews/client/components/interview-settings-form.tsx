import { Save, Sparkles } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import {
  ActionForm,
  buttonClassName,
  SubmitButton,
  useActionFormState,
} from "#src/features/admin/client/components/action-form.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import type { PillarSuggestionResponse } from "../../server/services/pillar-suggestion-endpoint.ts";
import {
  MAX_INTERVIEW_GOAL_LENGTH,
  MAX_INTERVIEW_PILLAR_LENGTH,
  MAX_INTERVIEW_PILLARS,
  MIN_INTERVIEW_PILLARS,
} from "../../shared/utils/interview-settings.ts";

const INPUT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-3 py-2 aria-[invalid=true]:border-danger";

/** 柱の欄（MAX_INTERVIEW_PILLARS 個。並びは変わらない）。 */
const PILLAR_SLOTS = Array.from(
  { length: MAX_INTERVIEW_PILLARS },
  (_, index) => `pillar-${index + 1}`
);

/** 柱の案の API が断ったときの、決まった文。 */
function describeSuggestionFailure(
  reason: Extract<PillarSuggestionResponse, { ok: false }>["reason"] | "network"
): string {
  switch (reason) {
    case "unavailable":
      return "AI を呼ぶための設定がされていないため、案を作れません。";
    case "ai_failed":
      return "AI が案を作れませんでした。少し待ってから、もう一度押してください。";
    case "network":
      return "通信できませんでした。もう一度押してください。";
    default:
      return "案を作れませんでした。ページを読み込み直してから、もう一度押してください。";
  }
}

/** 柱の欄（5つ）。誤りは、柱の欄全体と、1つずつの欄の両方に出す。 */
function PillarFields({
  initial,
  inputsRef,
}: {
  initial: readonly string[];
  inputsRef: RefObject<(HTMLInputElement | null)[]>;
}) {
  const { errors, errorId } = useActionFormState();
  const messages = Object.entries(errors)
    .filter(([key]) => key === "pillars" || key.startsWith("pillars."))
    .map(([, message]) => message);
  const invalid = messages.length > 0 ? true : undefined;
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold">
        質問の柱（{MIN_INTERVIEW_PILLARS}〜{MAX_INTERVIEW_PILLARS}つ）
      </legend>
      <p id="interview-pillars-hint" className="text-sm text-ink-muted">
        AI は、この柱に沿って1つずつ質問します。1つ{MAX_INTERVIEW_PILLAR_LENGTH}
        文字まで。議案への賛否をたずねる柱や、答えを誘導する柱にしないでください。空の欄は使いません。
      </p>
      {PILLAR_SLOTS.map((slot, index) => (
        <div key={slot} className="space-y-1">
          <label
            htmlFor={`interview-pillar-${index}`}
            className="block text-sm"
          >
            柱 {index + 1}
          </label>
          <input
            ref={(element) => {
              inputsRef.current[index] = element;
            }}
            id={`interview-pillar-${index}`}
            name="pillars[]"
            type="text"
            defaultValue={initial[index] ?? ""}
            maxLength={MAX_INTERVIEW_PILLAR_LENGTH}
            className={INPUT_CLASS}
            aria-invalid={invalid}
            aria-describedby={`interview-pillars-hint ${errorId("pillars")}`}
          />
        </div>
      ))}
      <p id={errorId("pillars")} className="text-sm text-danger empty:hidden">
        {messages.join(" ")}
      </p>
    </fieldset>
  );
}

/**
 * インタビューの「聞きたいこと」と「質問の柱」のフォーム（管理画面）。
 * 「AI に柱の案を作らせる」は、案を柱の欄に入れるだけで、保存しない（管理者が直して
 * 「保存する」を押したときに初めて保存される）。
 */
export function InterviewSettingsForm({
  interviewId,
  goal,
  pillars,
  aiAvailable,
  open,
}: {
  interviewId: number;
  goal: string;
  pillars: readonly string[];
  aiAvailable: boolean;
  /** 開いているときは、柱を3つより少なくして保存できない。 */
  open: boolean;
}) {
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const [ready, setReady] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [alertText, setAlertText] = useState<string | null>(null);

  useEffect(() => {
    setReady(true);
  }, []);

  async function suggest() {
    const goalInput = document.getElementById(
      "interview-goal"
    ) as HTMLTextAreaElement | null;
    setSuggesting(true);
    setAlertText(null);
    setStatusText(
      "AI が柱の案を作っています（20秒ほどかかることがあります）。"
    );
    try {
      const response = await fetch(
        `/api/admin/interviews/${interviewId}/pillar-suggestions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ goal: goalInput?.value ?? "" }),
        }
      );
      const json = (await response
        .json()
        .catch(() => null)) as PillarSuggestionResponse | null;
      if (!json || !json.ok) {
        setStatusText("");
        setAlertText(describeSuggestionFailure(json?.reason ?? "error"));
        return;
      }
      inputsRef.current.forEach((input, index) => {
        if (input) {
          input.value = json.pillars[index] ?? "";
        }
      });
      setStatusText(
        `AI の案（${json.pillars.length}つ）を柱の欄に入れました。まだ保存していません。読んで直してから「保存する」を押してください。`
      );
      inputsRef.current[0]?.focus();
    } catch {
      setStatusText("");
      setAlertText(describeSuggestionFailure("network"));
    } finally {
      setSuggesting(false);
    }
  }

  return (
    <ActionForm
      action="/admin/interviews/[id]?save"
      params={{ id: String(interviewId) }}
      label="インタビューの設定"
      fields={["goal", "pillars"]}
      className="space-y-4"
    >
      <TextField
        id="interview-goal"
        name="goal"
        label="聞きたいこと"
        defaultValue={goal}
        maxLength={MAX_INTERVIEW_GOAL_LENGTH}
        multiline
        rows={4}
        hint="この議案で、どんな人の、どんな声を聞きたいか。インタビューのページにもそのまま出し、AI にも渡します。"
      />
      <PillarFields initial={pillars} inputsRef={inputsRef} />
      {aiAvailable && (
        <div className="space-y-2">
          <button
            type="button"
            className={buttonClassName("secondary")}
            disabled={!ready || suggesting}
            onClick={() => void suggest()}
          >
            <Sparkles aria-hidden="true" className="size-4" />
            {suggesting ? "案を作っています…" : "AI に柱の案を作らせる"}
          </button>
          <p className="text-sm text-ink-muted">
            議案の公開している解説と、上の「聞きたいこと」（保存する前のものでも）をもとに、案を作ります。いまの柱の欄は、案で置き換わります。
          </p>
        </div>
      )}
      <output className="block text-sm text-ink-muted empty:hidden">
        {statusText}
      </output>
      <div
        role="alert"
        className="rounded border border-danger px-3 py-2 text-sm text-danger empty:hidden"
      >
        {alertText}
      </div>
      {open && (
        <p className="text-sm text-ink-muted">
          開いている間は、聞きたいことを空にしたり、柱を{MIN_INTERVIEW_PILLARS}
          つより少なくしたりして保存できません。直した内容は、次に始める人から使います。
        </p>
      )}
      <SubmitButton variant="primary">
        <Save aria-hidden="true" className="size-4" />
        保存する
      </SubmitButton>
    </ActionForm>
  );
}
