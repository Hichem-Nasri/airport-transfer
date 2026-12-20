export function flightTrackUrl(flightNumber: string | null | undefined): string | null {
  const code = flightNumber?.replace(/\s+/g, '').toLowerCase();
  return code && /^[a-z0-9]{3,8}$/.test(code) ? `https://www.flightradar24.com/data/flights/${code}` : null;
}
