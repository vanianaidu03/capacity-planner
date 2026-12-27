export const money = (n) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const int = (n) => Math.round(n).toLocaleString('en-US')

export const percent = (n) => `${Math.round(n * 100)}%`