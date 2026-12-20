/** "$9.99/mo" style label from a Stripe price. Exported for tests. */
export function formatStripePrice(unitAmount: number, currency: string, interval: string | null, locale = "en-US"): string {
  const amount = new Intl.NumberFormat(locale, { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: unitAmount % 100 ? 2 : 0 }).format(unitAmount / 100);
  const per = interval === "month" ? "/mo" : interval === "year" ? "/yr" : interval === "week" ? "/wk" : interval === "day" ? "/day" : "";
  return `${amount}${per}`;
}
