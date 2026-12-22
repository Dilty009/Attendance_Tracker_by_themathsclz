import QRCode from 'qrcode';
import { ClassGroup, Student } from '../types';
import { CARD_BLACK, CARD_FONT, CARD_RED, drawCardFrame, roundRect } from './cardCanvas';
import { classLongLabel } from './classes';
import { cardCode } from './people';

/** What is printed on a student's QR card. */
export interface QrCard {
  code: string;
  name: string;
  classLabel: string;
}

export function qrCardFor(student: Student, cls: ClassGroup): QrCard {
  return { code: cardCode(student), name: student.name, classLabel: classLongLabel(cls) };
}

const HASH_PREFIX = '#qr?';

/**
 * Link that shows the card without signing in. The details are in the part after "#",
 * so they are never sent to a server and the page needs no database access.
 */
export function qrCardUrl(card: QrCard): string {
  const params = new URLSearchParams({ code: card.code, name: card.name, class: card.classLabel });
  return `${window.location.origin}/${HASH_PREFIX}${params}`;
}

/** Reads the card from a link made by qrCardUrl; null for any other address. */
export function parseQrCardHash(hash: string): QrCard | null {
  if (!hash.startsWith(HASH_PREFIX)) return null;
  const params = new URLSearchParams(hash.slice(HASH_PREFIX.length));
  const code = params.get('code');
  if (!code) return null;
  return { code, name: params.get('name') ?? '', classLabel: params.get('class') ?? '' };
}

export function downloadQrCard(card: QrCard, dataUrl: string): void {
  const link = document.createElement('a');
  link.download = `${card.code}-${card.name.replace(/\s+/g, '_')}.png`;
  link.href = dataUrl;
  link.click();
}

/** Draws the card and returns it as a PNG data URL. */
export async function renderQrCard(card: QrCard): Promise<string> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported');

  const width = 640;
  const height = 840;
  canvas.width = width;
  canvas.height = height;

  await drawCardFrame(ctx, width, height, 'CLASS ATTENDANCE ID  •  Show this QR when you arrive');

  // Class line
  ctx.textAlign = 'center';
  ctx.fillStyle = '#525252';
  ctx.font = `600 24px ${CARD_FONT}`;
  ctx.fillText(
    card.classLabel,
    width / 2,
    228,
    width - 40
  );

  // Generate QR into offscreen canvas
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, card.code, {
    width: 360,
    margin: 1,
    color: {
      dark: CARD_BLACK,
      light: '#ffffff',
    },
  });


  // QR inside a thin red frame
  const qrX = (width - 360) / 2;
  const qrY = 256;
  ctx.strokeStyle = CARD_RED;
  ctx.lineWidth = 4;
  roundRect(ctx, qrX - 16, qrY - 16, 392, 392, 24);
  ctx.stroke();
  ctx.drawImage(qrCanvas, qrX, qrY, 360, 360);

  // Student Name
  ctx.fillStyle = CARD_BLACK;
  ctx.font = `800 38px ${CARD_FONT}`;
  ctx.fillText(card.name, width / 2, 700, width - 60);

  // Student Code pill
  ctx.fillStyle = '#fef2f2';
  roundRect(ctx, width / 2 - 140, 722, 280, 52, 26);
  ctx.fill();
  ctx.fillStyle = CARD_RED;
  ctx.font = `bold 28px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(card.code, width / 2, 758);

  return canvas.toDataURL('image/png');
}
