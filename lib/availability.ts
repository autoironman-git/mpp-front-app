export function resolveAvailabilityEndDate(
  latestDate: string | null | undefined,
  today: string,
): string {
  return latestDate && latestDate >= today ? latestDate : today;
}
