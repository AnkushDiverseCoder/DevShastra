/** Shown for a split second while a page that is not cached yet renders. */
export function Skeleton() {
  return (
    <div className="container-ds py-10" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-4 w-40" />
      <div className="skeleton mt-6 h-9 w-2/3" />
      <div className="skeleton mt-3 h-4 w-1/2" />
      <div className="mt-10 space-y-3">
        <div className="skeleton h-16 w-full" />
        <div className="skeleton h-16 w-full" />
        <div className="skeleton h-16 w-full" />
      </div>
    </div>
  );
}
