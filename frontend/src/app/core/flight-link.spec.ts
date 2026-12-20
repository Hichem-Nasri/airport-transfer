import { flightTrackUrl } from './flight-link';

describe('flightTrackUrl', () => {
  it('construit le lien public sans espaces et en minuscules', () => {
    // Étant donné un numéro de vol avec espace / Quand on construit le lien / Alors il est normalisé
    expect(flightTrackUrl('AF 1234')).toBe('https://www.flightradar24.com/data/flights/af1234');
  });

  it('refuse un numéro vide ou invalide', () => {
    // Étant donné des numéros inutilisables / Quand on construit le lien / Alors il n’y a pas de lien
    expect(flightTrackUrl(null)).toBeNull();
    expect(flightTrackUrl('A/B')).toBeNull();
  });
});
