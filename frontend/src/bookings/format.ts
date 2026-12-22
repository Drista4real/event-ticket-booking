const wholeAmount = new Intl.NumberFormat('vi-VN')

export function money(amount: string, currency: string) {
  const [whole, fraction = ''] = amount.split('.')
  const decimals = /[1-9]/.test(fraction) ? ',' + fraction.padEnd(2, '0') : ''
  return wholeAmount.format(BigInt(whole)) + decimals + '\u00a0' + currency
}

export const showTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh'
})

export function seatNumbers(seats: {seatNumber: string}[]) {
  return seats.map(seat => seat.seatNumber).join(', ')
}

export function seatTotal(seats: {price: string}[]) {
  const cents = seats.reduce((sum, {price}) => {
    const [whole, fraction = ''] = price.split('.')
    return sum + BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
  }, 0n)
  return (cents / 100n).toString() + '.' + (cents % 100n).toString().padStart(2, '0')
}
