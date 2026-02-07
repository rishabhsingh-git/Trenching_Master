type ErrorStateProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
};

export function ErrorState({
  title = "Something went wrong",
  description = "Please try again in a moment.",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="rounded-2xl border border-rose-100 bg-rose-50 p-6 text-sm text-rose-700">
      <h2 className="text-base font-semibold text-rose-800">{title}</h2>
      <p className="mt-1">{description}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

