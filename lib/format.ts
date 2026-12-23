import { daysInMonth, todayIn } from '@/lib/date';

// `toLocaleDateString()` depends on the runtime's locale/timezone, which can
// differ between the server (SSR) and the browser (hydration) and causes a
// hydration mismatch. Pin locale and timeZone explicitly so the output is
// identical everywhere. Transaction dates are stored as UTC midnight, so
// formatting in UTC shows the calendar date the user entered, not a day
// shifted by the viewer's local offset.
const DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const DAY_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});

/** "Dec 21, 2026" */
export const formatDate = (date: string | Date): string =>
  DATE_FORMATTER.format(typeof date === 'string' ? new Date(date) : date);

/** "Mon, Dec 21", with the year added when it isn't this year. */
export const formatDay = (date: string | Date): string => {
  const value = typeof date === 'string' ? new Date(date) : date;
  const day = DAY_FORMATTER.format(value);
  const year = value.getUTCFullYear();
  return year === new Date().getUTCFullYear() ? day : `${day}, ${year}`;
};

const MONEY_FORMATTER = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** "$1,234.50", "-$12.00". The one formatter for dollar amounts. */
export const formatMoney = (value: string | number): string =>
  MONEY_FORMATTER.format(Number(value));

/** Same, without the cents when they are zero: "$840", "$11.38". */
export const formatAmount = (value: string | number): string =>
  formatMoney(value).replace(/\.00$/, '');

/** YYYYMM of the real current month in `timeZone` (the viewer's, from
 * `getViewerTimeZone`, on the server), for defaults and flagging a
 * still-in-progress month. */
export const currentMonthNumber = (timeZone = 'UTC'): number => todayIn(timeZone).month;

/** Days elapsed so far in `month` if it's the current month in `timeZone`,
 * else the full month length (a past month is complete; a future one hasn't
 * started). */
export const daysElapsedInMonth = (month: number, timeZone = 'UTC'): number => {
  const today = todayIn(timeZone);
  if (month === today.month) return today.day;
  return month > today.month ? 0 : daysInMonth(month);
};

/** "1st", "2nd", "3rd", "4th"... for a day-of-month number. */
export const ordinal = (n: number): string => {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
};
