export function computeStats(readings) {
  if (!readings || readings.length === 0) {
    return {
      count: 0,
      highest: null,
      lowest: null,
      average: null,
    };
  }

  let highest = -Infinity;
  let lowest = Infinity;
  let sum = 0;

  for (const reading of readings) {
    const value = Number(reading.value);
    if (value > highest) highest = value;
    if (value < lowest) lowest = value;
    sum += value;
  }

  return {
    count: readings.length,
    highest,
    lowest,
    average: Math.round((sum / readings.length) * 10) / 10,
  };
}
