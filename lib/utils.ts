export { cn } from 'cn';

/** First numeric value from a Base UI slider callback (number or number[]). */
export function firstSliderValue(
  value: number | readonly number[],
): number | null {
  if (typeof value === 'number') {
    return value;
  }
  const first = value[0];
  return typeof first === 'number' ? first : null;
}
