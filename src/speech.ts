// Turns an answer into the words that the robot says, as names of the recorded
// words in src/assets/voice-hi.json and voice-en.json. "2.381 kg for ₹100" is
//   Hindi:   h1 rupees-for , n2 kg h3 n81 g.
//   English: h1 rupees , n2 kg h3 n80 n1 g.
// n = number up to 99, h = hundreds, "," = a short pause. A name that ends in
// "." is the last word of the sentence, and "-for" is "रुपये में" or "किलो के".

import { Unit, categoryOf, formatMoney, goodsNumber, splitGoods, toKilos } from "./calc";
import type { Language } from "./language";

type Part = { number: string[]; unit: string; isOne: boolean };

function sayNumber(n: number, language: Language): string[] {
  if (n === 0) return ['n0'];
  const words: string[] = [];
  for (const [name, size] of [['crore', 10000000], ['lakh', 100000], ['thousand', 1000]] as const) {
    const count = Math.floor(n / size);
    if (count) words.push(...sayNumber(count, language), name);
    n %= size;
  }
  if (n >= 100) words.push(`h${Math.floor(n / 100)}`);
  n %= 100;
  // Hindi has a word of its own for every number up to 99.
  if (language === 'en' && n > 20 && n % 10) words.push(`n${n - (n % 10)}`, `n${n % 10}`);
  else if (n) words.push(`n${n}`);
  return words;
}

// The digits after the point are read one by one: 14.286 is "14 point 2 8 6".
function sayDecimal(text: string, language: Language): string[] {
  const [whole, decimals = ''] = text.replace(/,/g, '').split('.');
  const words = sayNumber(Number(whole), language);
  return decimals ? [...words, 'point', ...[...decimals].map(digit => `n${digit}`)] : words;
}

function moneyParts(money: number, language: Language): Part[] {
  // Read from the text on the screen, so that both always round the same way.
  const [rupees, paise] = formatMoney(money).replace(/[₹,]/g, '').split('.').map(Number);
  const parts: Part[] = [];
  if (rupees) parts.push({ number: sayNumber(rupees, language), unit: 'rupees', isOne: rupees === 1 });
  if (paise) parts.push({ number: sayNumber(paise, language), unit: 'paise', isOne: paise === 1 });
  return parts;
}

function goodsParts(value: number, unit: Unit, language: Language): Part[] {
  const whole = (n: number, name: string): Part => ({ number: sayNumber(n, language), unit: name, isOne: n === 1 });

  if (unit === 'quintal' || unit === 'ton') {
    const shown = Number(goodsNumber(value, unit).replace(/,/g, ''));
    return Number.isInteger(shown) ? [whole(shown, unit)] : goodsParts(toKilos(value, unit), 'kg', language);
  }
  if (unit === 'g' || unit === 'ml') {
    if (value >= 100) return [whole(Math.round(value), unit)];
    const text = goodsNumber(value, unit);
    return [{ number: sayDecimal(text, language), unit, isOne: text === '1' }];
  }
  const split = splitGoods(value);
  const parts: Part[] = [];
  if (split.whole) parts.push(whole(split.whole, unit));
  if (split.rest) parts.push(whole(split.rest, categoryOf(unit) === 'volume' ? 'ml' : 'g'));
  return parts;
}

const ONE_HI: Record<string, string> = { rupees: 'rupee', paise: 'paisa' };
const ONE_EN: Record<string, string> = { ...ONE_HI, kg: 'kg1', g: 'g1', l: 'l1', quintal: 'quintal1', ton: 'ton1' };

function join(parts: Part[], language: Language, ending: '.' | '-for'): string[] {
  return parts.flatMap(({ number, unit, isOne }, i) => {
    const isLast = i === parts.length - 1;
    if (language === 'en') return [...number, ((isOne && ONE_EN[unit]) || unit) + (isLast && ending === '.' ? '.' : '')];
    // "एक रुपया", but "एक रुपये में"
    return [...number, ((isOne && ending === '.' && ONE_HI[unit]) || unit) + (isLast ? ending : '')];
  });
}

function sentence(asked: Part[], result: Part[], language: Language): string[] {
  const question = join(asked, language, '-for');
  return [...question, ...(question.length ? [','] : []), ...join(result, language, '.')];
}

export function sayGoodsFor(money: number, goods: { value: number; unit: Unit }, language: Language): string[] {
  return sentence(moneyParts(money, language), goodsParts(goods.value, goods.unit, language), language);
}

export function sayCostOf(goods: { value: number; unit: Unit }, cost: number, language: Language): string[] {
  const parts = moneyParts(cost, language);
  return sentence(
    goodsParts(goods.value, goods.unit, language),
    parts.length ? parts : [{ number: ['n0'], unit: 'rupees', isOne: false }],
    language
  );
}
