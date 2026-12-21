import QRCode from 'qrcode';
import { ClassGroup, Student } from '../types';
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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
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

  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const RED = '#dc2626';
  const BLACK = '#0a0a0a';

  // White card background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Black brand header
  ctx.fillStyle = BLACK;
  ctx.fillRect(0, 0, width, 170);
  // Red accent stripe
  ctx.fillStyle = RED;
  ctx.fillRect(0, 170, width, 10);

  // Logo (white version) on the header
  const logo = await loadImage('/logo-white.png').catch(() => null);
  const logoH = 110;
  if (logo) {
    const logoW = (logo.width / logo.height) * logoH;
    ctx.drawImage(logo, 40, 30, logoW, logoH);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 40px ${font}`;
  ctx.fillText('THE MATHS CLASS', 140, 84);
  ctx.fillStyle = RED;
  ctx.font = `700 24px ${font}`;
  ctx.fillText('#themathsclz', 140, 122);

  // Class line
  ctx.textAlign = 'center';
  ctx.fillStyle = '#525252';
  ctx.font = `600 24px ${font}`;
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
      dark: BLACK,
      light: '#ffffff',
    },
  });


  // QR inside a thin red frame
  const qrX = (width - 360) / 2;
  const qrY = 256;
  ctx.strokeStyle = RED;
  ctx.lineWidth = 4;
  roundRect(ctx, qrX - 16, qrY - 16, 392, 392, 24);
  ctx.stroke();
  ctx.drawImage(qrCanvas, qrX, qrY, 360, 360);

  // Student Name
  ctx.fillStyle = BLACK;
  ctx.font = `800 38px ${font}`;
  ctx.fillText(card.name, width / 2, 700, width - 60);

  // Student Code pill
  ctx.fillStyle = '#fef2f2';
  roundRect(ctx, width / 2 - 140, 722, 280, 52, 26);
  ctx.fill();
  ctx.fillStyle = RED;
  ctx.font = `bold 28px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(card.code, width / 2, 758);

  // Black footer
  ctx.fillStyle = BLACK;
  ctx.fillRect(0, height - 48, width, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 19px ${font}`;
  ctx.fillText('CLASS ATTENDANCE ID  •  Show this QR when you arrive', width / 2, height - 17);

  return canvas.toDataURL('image/png');
}
