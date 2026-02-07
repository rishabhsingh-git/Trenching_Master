type ToastProps = {
  message: string;
  tone?: "success" | "error" | "info";
  onClose?: () => void;
};

const tones: Record<NonNullable<ToastProps["tone"]>, string> = {
  success: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200",
  error: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200",
  info: "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-200"
};

export function Toast({ message, tone = "info", onClose }: ToastProps) {
  return (
    <div className="fixed bottom-6 right-6 z-50">
      <div
        className={`flex max-w-sm items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-lg backdrop-blur ${tones[tone]}`}
      >
        <span className="flex-1">{message}</span>
        {onClose ? (
          <button
            type="button"
            className="rounded-full px-2 py-1 text-xs uppercase tracking-wide"
            onClick={onClose}
          >
            Close
          </button>
        ) : null}
      </div>
    </div>
  );
}

