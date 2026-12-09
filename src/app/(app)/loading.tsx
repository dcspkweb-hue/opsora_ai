/** Shown while a page in the app streams in: empty glass panels, like the reference video's first frames. */
export default function Loading() {
  return (
    <div className="grid grid-cols-12 gap-4 pt-16">
      {["xl:col-span-3", "xl:col-span-4", "xl:col-span-5", "xl:col-span-7", "xl:col-span-5", "xl:col-span-12"].map((c, i) => (
        <div key={i} className={`glass col-span-12 h-56 rounded-[var(--radius-glass)] ${c}`}>
          <div className="skeleton m-5 h-4 w-32 rounded-full" />
        </div>
      ))}
    </div>
  );
}
