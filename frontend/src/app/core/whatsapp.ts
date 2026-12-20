export function whatsappUrl(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  let digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) {
    digits = digits.slice(1);
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 10) {
    digits = '33' + digits.slice(1);
  }
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

export function telUrl(phone: string | null | undefined): string | null {
  const cleaned = phone?.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : null;
}
