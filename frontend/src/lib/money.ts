// Amounts arrive as integer paise (D6); only the UI converts them to rupees.
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export function formatMoney(paise: number): string {
  if (paise === 0) return 'Free'
  return rupees.format(paise / 100)
}
