const odd = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23]
const numericPart = '[0-9LMNPQRSTUV]'
const personal = new RegExp('^[A-Z]{6}' + numericPart + '{2}[ABCDEHLMPRST]' + numericPart + '{2}[A-Z]' + numericPart + '{3}[A-Z]$')

export const normalizeCuaa = (input: string) => input.trim().toUpperCase()

export function isValidFiscalNumber(value: string) {
  if (!/^\d{11}$/.test(value) || /^0+$/.test(value)) return false
  let sum = 0
  for (let i = 0; i < 11; i++) {
    const n = Number(value[i]) * (i % 2 ? 2 : 1)
    sum += n > 9 ? n - 9 : n
  }
  return sum % 10 === 0
}

// Controllo formale locale. L'assegnazione al titolare richiede una verifica esterna.
export function isValidCuaa(input: string) {
  const value = normalizeCuaa(input)
  if (isValidFiscalNumber(value)) return true
  if (!personal.test(value)) return false
  const digits = value.slice(9, 11).replace(/[LMNPQRSTUV]/g, c => String('LMNPQRSTUV'.indexOf(c)))
  const day = Number(digits) - (Number(digits) > 40 ? 40 : 0)
  const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]['ABCDEHLMPRST'.indexOf(value[8])]
  if (day < 1 || day > maxDay) return false
  let sum = 0
  for (let i = 0; i < 15; i++) {
    const index = value.charCodeAt(i) - (value[i] <= '9' ? 48 : 65)
    sum += i % 2 ? index : odd[index]
  }
  return value.charCodeAt(15) === 65 + sum % 26
}
