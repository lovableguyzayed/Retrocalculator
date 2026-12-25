// All the arithmetic and number formatting of the calculator, free of any UI.

export type Category = 'weight' | 'volume';
export type Unit = 'g' | 'kg' | 'quintal' | 'ton' | 'ml' | 'l';

export interface Rate {
  price: number;
  quantity: number;
  unit: Unit;
}

// Size of each unit in the smallest one of its category (g or ml).
const SIZE: Record<Unit, number> = { g: 1, kg: 1000, quintal: 100000, ton: 1000000, ml: 1, l: 1000 };

export const UNITS: Record<Category, Unit[]> = {
  weight: ['kg', 'g', 'quintal', 'ton'],
  volume: ['l', 'ml']
};

export function categoryOf(unit: Unit): Category {
  return UNITS.volume.includes(unit) ? 'volume' : 'weight';
}

// How much you get for this money. The answer stays in the unit of the rate;
// only g/ml step up to kg/litre, and amounts below 1 step down.
export function goodsFor(money: number, rate: Rate): { value: number; unit: Unit } {
  const value = (money * rate.quantity) / rate.price;
  const isSmallUnit = SIZE[rate.unit] === 1;
  if (value >= 1 && !isSmallUnit) return { value, unit: rate.unit };

  const smallest = value * SIZE[rate.unit];
  const [big, small]: [Unit, Unit] = categoryOf(rate.unit) === 'volume' ? ['l', 'ml'] : ['kg', 'g'];
  return smallest >= 1000 ? { value: smallest / 1000, unit: big } : { value: smallest, unit: small };
}

export function costOf(quantity: number, unit: Unit, rate: Rate): number {
  return (quantity * SIZE[unit] * rate.price) / (SIZE[rate.unit] * rate.quantity);
}

function formatNumber(value: number, decimals: number): string {
  return value.toLocaleString('en-IN', value < 1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: decimals });
}

export function goodsNumber(value: number, unit: Unit): string {
  return formatNumber(value, categoryOf(unit) === 'volume' ? 2 : 3);
}

export function formatGoods(value: number, unit: Unit, unitNames: Record<Unit, string>): string {
  return `${goodsNumber(value, unit)} ${unitNames[unit]}`;
}

export function formatMoney(value: number): string {
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function toKilos(value: number, unit: Unit): number {
  return (value * SIZE[unit]) / SIZE.kg;
}

// 2.381 kg (or litre) is 2 whole ones and 381 g (or ml). Rounded as text, so
// that it always agrees with the number that formatGoods shows.
export function splitGoods(value: number): { whole: number; rest: number } {
  const [whole, rest] = value
    .toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: false })
    .split('.')
    .map(Number);
  return { whole, rest };
}

// The same amount the way it is spoken: "2.381 kg" is "2 kg 381 g".
export function spokenGoods(value: number, unit: Unit, unitNames: Record<Unit, string>): string {
  if (unit === 'quintal' || unit === 'ton') return formatGoods(toKilos(value, unit), 'kg', unitNames);
  if (SIZE[unit] === 1) return '';
  const { whole, rest } = splitGoods(value);
  return rest ? `${whole.toLocaleString('en-IN')} ${unitNames[unit]} ${rest} ${unitNames[unit === 'l' ? 'ml' : 'g']}` : '';
}

// What a number box holds after a keypad key: one dot, no leading zeros, and
// never more digits than the box can show.
export function appendKey(value: string, key: string): string {
  if (key === '.' && value.includes('.')) return value;
  const next = (value === '' && key === '.' ? '0.' : value + key).replace(/^0+(?=\d)/, '');
  const [whole, decimals = ''] = next.split('.');
  return whole.length > 8 || decimals.length > 3 ? value : next;
}
