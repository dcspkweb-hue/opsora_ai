/** Join class names, skipping falsy values. */
export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export const formatNumber = (n: number, opts?: Intl.NumberFormatOptions) => new Intl.NumberFormat("en-PK", opts).format(n);
export const formatPKR = (n: number) => `PKR ${formatNumber(n, { maximumFractionDigits: 0 })}`;
export const formatTime = (d: string | Date) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" });
export const formatDay = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", timeZone: "Asia/Karachi" });
