/** Drawing helpers shared by the images sent to parents and students (QR card, fee receipt). */

export const CARD_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const CARD_RED = '#dc2626';
export const CARD_BLACK = '#0a0a0a';
/** Height of the black brand header with its red stripe. */
export const CARD_HEADER_HEIGHT = 180;
export const CARD_FOOTER_HEIGHT = 48;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function roundRect(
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

/** White card with the brand header on top and a black footer line. */
export async function drawCardFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  footer: string
): Promise<void> {
  // White card background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Black brand header
  ctx.fillStyle = CARD_BLACK;
  ctx.fillRect(0, 0, width, CARD_HEADER_HEIGHT - 10);
  // Red accent stripe
  ctx.fillStyle = CARD_RED;
  ctx.fillRect(0, CARD_HEADER_HEIGHT - 10, width, 10);

  // Logo (white version) on the header
  const logo = await loadImage('/logo-white.png').catch(() => null);
  const logoH = 110;
  if (logo) {
    const logoW = (logo.width / logo.height) * logoH;
    ctx.drawImage(logo, 40, 30, logoW, logoH);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 40px ${CARD_FONT}`;
  ctx.fillText('THE MATHS CLASS', 140, 84);
  ctx.fillStyle = CARD_RED;
  ctx.font = `700 24px ${CARD_FONT}`;
  ctx.fillText('#themathsclz', 140, 122);

  // Black footer
  ctx.fillStyle = CARD_BLACK;
  ctx.fillRect(0, height - CARD_FOOTER_HEIGHT, width, CARD_FOOTER_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 19px ${CARD_FONT}`;
  ctx.fillText(footer, width / 2, height - 17, width - 40);
}
