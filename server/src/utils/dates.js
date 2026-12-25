const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function pad2(num) {
  return String(num).padStart(2, '0');
}

export function formatLocalDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getTodayDateString(now = new Date()) {
  return formatLocalDate(now);
}

export function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const match = DATE_PATTERN.exec(dateStr);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

export function getDaysInMonth(year, month1Based) {
  return new Date(year, month1Based, 0).getDate();
}

export function getMonthToDateRange(dateStr) {
  const [year, month] = dateStr.split('-').map(Number);
  return {
    startDate: `${year}-${pad2(month)}-01`,
    endDate: dateStr,
  };
}

export function getPreviousMonthRange(dateStr) {
  const [year, month] = dateStr.split('-').map(Number);
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const lastDay = getDaysInMonth(prevYear, prevMonth);

  return {
    startDate: `${prevYear}-${pad2(prevMonth)}-01`,
    endDate: `${prevYear}-${pad2(prevMonth)}-${pad2(lastDay)}`,
  };
}

export function formatDisplayDate(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}

export function formatDisplayRange(startDate, endDate) {
  const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
  const [endYear, endMonth, endDay] = endDate.split('-').map(Number);

  if (startDate === endDate) {
    return `${endDay} ${MONTH_NAMES[endMonth - 1]} ${endYear}`;
  }

  if (startYear === endYear) {
    return `${startDay} ${MONTH_NAMES[startMonth - 1]} – ${endDay} ${MONTH_NAMES[endMonth - 1]} ${endYear}`;
  }

  return `${startDay} ${MONTH_NAMES[startMonth - 1]} ${startYear} – ${endDay} ${MONTH_NAMES[endMonth - 1]} ${endYear}`;
}
