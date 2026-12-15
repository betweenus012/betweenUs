// "1 day", "2 days" — and Arabic's singular, dual and plural forms.
export function daysLabel(n: number, locale: "en" | "ar"): string {
  if (locale === "ar") {
    const num = new Intl.NumberFormat("ar-SA-u-nu-latn").format(n);
    if (n === 1) return "يوم واحد";
    if (n === 2) return "يومان";
    if (n >= 3 && n <= 10) return `${num} أيام`;
    return `${num} يومًا`;
  }
  return n === 1 ? "1 day" : `${n} days`;
}
