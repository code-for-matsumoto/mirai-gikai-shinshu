import {
  type ActionResult,
  ErrorsContext,
  getValidationErrors,
  action as runAction,
} from "@void/react";
import {
  createContext,
  type FormEvent,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  type FormObject,
  formEntriesToObject,
} from "../../shared/utils/form-entries.ts";
import { ConfirmDialog, type ConfirmOptions } from "./confirm-dialog.tsx";

/**
 * 管理画面のフォーム。ページの action に送る。
 *
 * - `method="post"` と `action` の URL を持つ、ふつうのフォームとして描く。
 *   画面の JavaScript が動かないまま送られても、Void がフォームの値を読んで action を動かす
 * - 画面の JavaScript が動き出すまで、送信のボタンは押せない（SubmitButton）。
 *   押せないボタンしかないフォームは、Enter キーでも送られない
 * - 動き出したあとは、ページを読み込み直さずに送り（action()）、結果で画面を更新する
 * - confirm を渡すと、送る前に確認の画面をはさむ（取り消しにくい操作のため）。
 *   確認の画面に、確かめる項目のチェックを出すこともできる（confirm の checklist）
 * - 入力の誤りは、欄ごと（FieldError）と、フォームの上の知らせ（role="alert"）に出す
 */

type ActionUrl = Parameters<typeof runAction>[0];

type FormState = {
  ready: boolean;
  pending: boolean;
  errors: Record<string, string>;
  /** エラーの文を置く要素の id を、欄の名前から作る（aria-describedby に使う）。 */
  errorId: (name: string) => string;
};

const FormStateContext = createContext<FormState>({
  ready: false,
  pending: false,
  errors: {},
  errorId: (name) => name,
});

export function useActionFormState(): FormState {
  return useContext(FormStateContext);
}

/** `/admin/bills/[id]?save` の `[id]` を、params の値で埋める。 */
function fillParams(pattern: string, params?: Record<string, string>): string {
  if (!params) {
    return pattern;
  }
  return pattern.replace(/\[([^\]]+)\]/g, (_, name: string) =>
    encodeURIComponent(params[name] ?? "")
  );
}

type Props = {
  action: ActionUrl;
  params?: Record<string, string>;
  /** 送る前に確認する。送る値から、確認の文を作れる。 */
  confirm?: ConfirmOptions | ((data: FormObject) => ConfirmOptions | null);
  /** 送ったあと、入力を初めの値に戻す（一覧のチェックを外すため）。 */
  resetOnSuccess?: boolean;
  /** 送ったあとに、スクロールの位置を保つ（一覧の途中の操作のため）。 */
  preserveScroll?: boolean;
  /** 入力の誤りの知らせの前に付ける、フォームの名前（「議案の編集」など）。 */
  label?: string;
  /**
   * このフォームの欄の名前（一番上の階層。`steps[0][step]` なら steps）。
   * JavaScript が動かないまま送って誤りが返ったとき、どのフォームの誤りかを見分けるのに使う。
   */
  fields?: string[];
  className?: string;
  children: ReactNode;
};

export function ActionForm({
  action,
  params,
  confirm,
  resetOnSuccess = false,
  preserveScroll,
  label,
  fields = [],
  className,
  children,
}: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const idPrefix = useId();
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [localErrors, setLocalErrors] = useState<Record<string, string> | null>(
    null
  );
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{
    options: ConfirmOptions;
    data: FormObject;
  } | null>(null);
  // JavaScript が動かないまま送ったときの、サーバーが返した入力の誤り。
  const serverErrors = useContext(ErrorsContext);

  useEffect(() => {
    setReady(true);
  }, []);

  const errors =
    localErrors ??
    Object.fromEntries(
      Object.entries(serverErrors ?? {}).filter(([key]) =>
        fields.includes(key.split(".")[0])
      )
    );
  const url = fillParams(action, params);

  async function submit(data: FormObject) {
    setPending(true);
    setMessage(null);
    let result: ActionResult;
    try {
      result = await (
        runAction as (
          url: string,
          options: {
            params?: Record<string, string>;
            data: FormObject;
            preserveScroll?: boolean;
          }
        ) => Promise<ActionResult>
      )(action, { params, data, preserveScroll });
    } catch {
      setPending(false);
      setLocalErrors({});
      setMessage(
        "送れませんでした。通信の状態を確かめるか、ページを読み込み直してから、もう一度送ってください。"
      );
      return;
    }
    setPending(false);
    if (result.ok) {
      setLocalErrors({});
      if (resetOnSuccess) {
        formRef.current?.reset();
      }
      return;
    }
    const fieldErrors = getValidationErrors(result.error.body);
    setLocalErrors(fieldErrors ?? {});
    setMessage(
      fieldErrors
        ? "入力を確かめてください。"
        : result.error.message || "送れませんでした。"
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = formEntriesToObject(
      new FormData(event.currentTarget, submitter)
    );
    const options = typeof confirm === "function" ? confirm(data) : confirm;
    if (options) {
      setConfirming({ options, data });
      return;
    }
    void submit(data);
  }

  const fieldMessages = Object.values(errors);
  const alertText =
    message ?? (fieldMessages.length > 0 ? "入力を確かめてください。" : null);

  return (
    <FormStateContext.Provider
      value={{
        ready,
        pending,
        errors,
        errorId: (name) => `${idPrefix}-error-${name.replace(/\W/g, "-")}`,
      }}
    >
      <form
        ref={formRef}
        method="post"
        action={url}
        onSubmit={handleSubmit}
        aria-busy={pending}
        className={className}
      >
        {/*
         * 読み上げで伝わるように、知らせる場所（role="alert"）は最初から置いておき、
         * 中身だけを入れ替える。
         */}
        <div
          role="alert"
          className="rounded border border-danger px-3 py-2 text-sm text-danger empty:hidden"
        >
          {alertText && (
            <>
              <p>
                {label ? `${label}: ` : ""}
                {alertText}
              </p>
              {fieldMessages.length > 0 && (
                <ul className="mt-1 list-disc pl-5">
                  {[...new Set(fieldMessages)].map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
        {children}
      </form>
      {confirming && (
        <ConfirmDialog
          options={confirming.options}
          onCancel={() => setConfirming(null)}
          onConfirm={(checked) => {
            const { data, options } = confirming;
            setConfirming(null);
            // 確認の画面で確かめた項目は、フォームの値に足して送る。
            void submit(
              options.checklist
                ? { ...data, [options.checklist.name]: checked }
                : data
            );
          }}
        />
      )}
    </FormStateContext.Provider>
  );
}

const BUTTON_STYLES = {
  primary:
    "bg-brand-gradient text-primary-ink border border-transparent font-bold",
  secondary: "border border-line-strong bg-surface text-ink",
  danger: "border border-danger bg-surface text-danger",
} as const;

/** 管理画面のボタンの見た目（フォームの外のリンクにも使う）。 */
export function buttonClassName(
  variant: keyof typeof BUTTON_STYLES = "secondary"
): string {
  return `inline-flex min-h-11 items-center justify-center gap-1.5 rounded px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60 ${BUTTON_STYLES[variant]}`;
}

/**
 * フォームの送信のボタン。画面の JavaScript が動き出すまでと、送っている間は押せない。
 * name と value を渡すと、押したボタンの値も送る（1つのフォームに、全部・選んだものの2つのボタンを置くとき）。
 */
export function SubmitButton({
  variant = "secondary",
  name,
  value,
  children,
  className = "",
  disabled = false,
}: {
  variant?: keyof typeof BUTTON_STYLES;
  name?: string;
  value?: string;
  children: ReactNode;
  className?: string;
  /** ほかの理由でも押せなくする（確かめる項目にチェックしていない など）。 */
  disabled?: boolean;
}) {
  const { ready, pending } = useActionFormState();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={!ready || pending || disabled}
      className={`${buttonClassName(variant)} ${className}`}
    >
      {children}
    </button>
  );
}

/** 欄ごとの入力の誤り。欄には aria-describedby={errorId(name)} を付ける。 */
export function FieldError({ name }: { name: string }) {
  const { errors, errorId } = useActionFormState();
  const text = errors[name];
  return (
    <p id={errorId(name)} className="text-sm text-danger empty:hidden">
      {text}
    </p>
  );
}

/** 欄に付ける、誤りの読み上げのための属性。 */
export function useFieldA11y(name: string): {
  "aria-invalid": boolean | undefined;
  "aria-describedby": string;
} {
  const { errors, errorId } = useActionFormState();
  return {
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errorId(name),
  };
}
