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

// A lone "l" reads like the digit 1.
export function unitLabel(unit: Unit): string {
  return unit === 'l' ? 'litre' : unit;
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

export function formatGoods(value: number, unit: Unit): string {
  return `${formatNumber(value, categoryOf(unit) === 'volume' ? 2 : 3)} ${unitLabel(unit)}`;
}

export function formatMoney(value: number): string {
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// The same amount the way it is spoken: "2.381 kg" is "2 kg 381 g".
export function spokenGoods(value: number, unit: Unit): string {
  if (unit === 'quintal' || unit === 'ton') return formatGoods((value * SIZE[unit]) / 1000, 'kg');
  if (SIZE[unit] === 1) return '';
  const smallest = Math.round(value * 1000);
  const rest = smallest % 1000;
  const whole = (smallest - rest) / 1000;
  return rest ? `${whole.toLocaleString('en-IN')} ${unitLabel(unit)} ${rest} ${unit === 'l' ? 'ml' : 'g'}` : '';
}

// What a number box holds after a keypad key: one dot, no leading zeros, and
// never more digits than the box can show.
export function appendKey(value: string, key: string): string {
  if (key === '.' && value.includes('.')) return value;
  const next = (value === '' && key === '.' ? '0.' : value + key).replace(/^0+(?=\d)/, '');
  const [whole, decimals = ''] = next.split('.');
  return whole.length > 8 || decimals.length > 3 ? value : next;
}
