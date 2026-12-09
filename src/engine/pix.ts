export const PIX_KEY_CPF_DISPLAY = '384.134.308-28';
export const PIX_KEY_CPF_RAW = '38413430828';
export const PRO_ORIGINAL_PRICE_BRL = '29,90';
export const PRO_PROMO_PRICE_BRL = '14,90';
export const PRO_PROMO_PRICE_NUM = 14.9;

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function sanitizeAscii(input: string, maxLen: number): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Standard EMV CRC16-CCITT (poly 0x1021, init 0xFFFF)
 */
export function computePixCrc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function generatePixCopiaECola(options?: {
  amount?: number;
  txid?: string;
  description?: string;
}): string {
  const amount = (options?.amount ?? PRO_PROMO_PRICE_NUM).toFixed(2);
  const rawTxid = (options?.txid ?? 'TRUCOPRO1490')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 25);
  const txid = rawTxid || 'TRUCOPRO1490';
  const desc = sanitizeAscii(options?.description ?? 'Truco PRO Vitalicio', 25);

  const merchantAccountInfo =
    tlv('00', 'br.gov.bcb.pix') +
    tlv('01', PIX_KEY_CPF_RAW) +
    (desc ? tlv('02', desc) : '');

  const additionalData = tlv('05', txid);

  const payloadWithoutCrc =
    tlv('00', '01') +
    tlv('26', merchantAccountInfo) +
    tlv('52', '0000') +
    tlv('53', '986') +
    tlv('54', amount) +
    tlv('58', 'BR') +
    tlv('59', 'TRUCO MESTRE PRO') +
    tlv('60', 'BRASIL') +
    tlv('62', additionalData) +
    '6304';

  const crc = computePixCrc16(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}
