import type { GreetingStyle } from '../types';

export function buildGreeting(style: GreetingStyle, userName: string): string {
  const hour = new Date().getHours();
  const cleanName = userName.trim();
  const suffix = cleanName ? `, ${cleanName}` : '';

  const period =
    hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night';
  const titlePeriod = period.charAt(0).toUpperCase() + period.slice(1);

  if (style === 'minimal') {
    return cleanName ? `Hey${suffix}` : 'Welcome back';
  }

  if (style === 'poetic') {
    const line =
      period === 'morning'
        ? 'Soft light, fresh beats'
        : period === 'afternoon'
          ? 'Keep the rhythm moving'
          : period === 'evening'
            ? 'Unwind with warm sound'
            : 'Late-night echo mode';
    return cleanName ? `${line}, ${cleanName}` : line;
  }

  if (style === 'time-emoji') {
    const emoji =
      period === 'morning'
        ? '☀️'
        : period === 'afternoon'
          ? '🌤️'
          : period === 'evening'
            ? '🌆'
            : '🌙';
    return `${emoji} Good ${titlePeriod}${suffix}`;
  }

  return `Good ${titlePeriod}${suffix}`;
}
