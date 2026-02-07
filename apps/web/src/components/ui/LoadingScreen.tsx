export function LoadingScreen() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="flex items-center gap-3 text-sm text-slate-600">
        <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400" />
        Loading...
      </div>
    </div>
  );
}

