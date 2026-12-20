import { telUrl, whatsappUrl } from './whatsapp';

describe('whatsappUrl', () => {
  it('garde un numéro international sans le plus', () => {
    // Étant donné un numéro tunisien formaté / Quand on construit le lien / Alors le lien contient les chiffres seuls
    expect(whatsappUrl('+216 20 111 222')).toBe('https://wa.me/21620111222');
  });

  it('remplace le 00 par le préfixe international', () => {
    // Étant donné un numéro en 00 / Quand on construit le lien / Alors le 00 disparaît
    expect(whatsappUrl('0033 6 12 34 56 78')).toBe('https://wa.me/33612345678');
  });

  it('suppose la France pour un numéro national à dix chiffres', () => {
    // Étant donné un numéro français sans indicatif / Quand on construit le lien / Alors on ajoute 33
    expect(whatsappUrl('06 12 34 56 78')).toBe('https://wa.me/33612345678');
  });

  it('refuse un numéro vide ou trop court', () => {
    // Étant donné des numéros inutilisables / Quand on construit le lien / Alors il n’y a pas de lien
    expect(whatsappUrl(null)).toBeNull();
    expect(whatsappUrl('12')).toBeNull();
  });

  it('construit un lien d’appel', () => {
    // Étant donné un numéro formaté / Quand on construit le lien d’appel / Alors seuls les chiffres et le plus restent
    expect(telUrl('+33 6 12 34 56 78')).toBe('tel:+33612345678');
  });
});
