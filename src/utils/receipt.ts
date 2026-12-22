import { ClassGroup, FeeType, PaymentRecord, Student } from '../types';
import { CARD_BLACK, CARD_FONT, CARD_FOOTER_HEIGHT, CARD_HEADER_HEIGHT, CARD_RED, drawCardFrame, roundRect } from './cardCanvas';
import { classLongLabel } from './classes';
import { formatReadableDate } from './dates';
import { cardCode } from './people';
import { formatMonthEnglish } from './whatsapp';

const FEE_TYPE_LABELS: Record<FeeType, string> = {
  full: 'Full fee',
  half: 'Half card',
  free: 'Free card',
};

/** What is printed on a fee receipt. */
export interface Receipt {
  code: string;
  name: string;
  classLabel: string;
  /** YYYY-MM the receipt is for. */
  month: string;
  amount: number;
  /** Date(s) the money was received. */
  paidOn: string;
  /** Institute classes: the fee card. */
  feeType?: string;
  /** Individual & Group classes: every class day that was paid. */
  days?: Array<{ date: string; amount: number }>;
}

/** Receipt for an institute class, paid once a month. */
export function monthReceipt(student: Student, cls: ClassGroup, payment: PaymentRecord): Receipt {
  return {
    code: cardCode(student),
    name: student.name,
    classLabel: classLongLabel(cls),
    month: payment.month,
    amount: payment.amount,
    paidOn: formatReadableDate(payment.paid_at),
    feeType: FEE_TYPE_LABELS[payment.card_type],
  };
}

/** Receipt for an Individual & Group class, paid per class day. */
export function dayReceipt(
  student: Student,
  cls: ClassGroup,
  month: string,
  payments: PaymentRecord[]
): Receipt {
  const paidDates = payments.map((p) => p.paid_at).sort();
  const first = paidDates[0];
  const last = paidDates[paidDates.length - 1];
  return {
    code: cardCode(student),
    name: student.name,
    classLabel: classLongLabel(cls),
    month,
    amount: payments.reduce((sum, p) => sum + p.amount, 0),
    paidOn:
      first === last
        ? formatReadableDate(first)
        : `${formatReadableDate(first)} – ${formatReadableDate(last)}`,
    days: payments.map((p) => ({ date: p.month, amount: p.amount })),
  };
}

export function receiptFileName(receipt: Receipt): string {
  return `Receipt-${receipt.code}-${receipt.month}.png`;
}

const WIDTH = 640;
const MARGIN = 44;
const ROW_HEIGHT = 54;
/** The image is drawn at twice its size so the text stays sharp when a parent zooms in. */
const SCALE = 2;

const rupees = (amount: number) => `Rs. ${amount.toLocaleString('en-US')}`;

/** Draws the receipt and returns it as a PNG file. */
export async function renderReceipt(receipt: Receipt): Promise<File> {
  const rows: Array<[label: string, value: string]> = [
    ['Class', receipt.classLabel],
    ['Month', formatMonthEnglish(receipt.month)],
  ];
  if (receipt.feeType) rows.push(['Fee type', receipt.feeType]);
  rows.push(['Paid on', receipt.paidOn]);

  const days = receipt.days ?? [];
  const rowsTop = CARD_HEADER_HEIGHT + 318;
  const daysTop = rowsTop + rows.length * ROW_HEIGHT + 24;
  const daysHeight = days.length > 0 ? 58 + days.length * 40 + 14 : 0;
  const thanksY = daysTop + daysHeight + (days.length > 0 ? 50 : 26);
  const height = thanksY + 34 + CARD_FOOTER_HEIGHT;

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported');
  ctx.scale(SCALE, SCALE);

  await drawCardFrame(ctx, WIDTH, height, 'Please keep this receipt for your records');

  // Title
  const top = CARD_HEADER_HEIGHT;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#525252';
  ctx.font = `700 24px ${CARD_FONT}`;
  ctx.fillText('PAYMENT RECEIPT', WIDTH / 2, top + 50);

  // Amount inside a thin red frame
  ctx.strokeStyle = CARD_RED;
  ctx.lineWidth = 4;
  roundRect(ctx, MARGIN, top + 76, WIDTH - MARGIN * 2, 128, 24);
  ctx.stroke();
  ctx.fillStyle = CARD_BLACK;
  ctx.font = `800 56px ${CARD_FONT}`;
  ctx.fillText(rupees(receipt.amount), WIDTH / 2, top + 143, WIDTH - MARGIN * 2 - 40);
  ctx.fillStyle = '#047857';
  ctx.font = `700 22px ${CARD_FONT}`;
  ctx.fillText('✓ Paid successfully', WIDTH / 2, top + 182);

  // Student name and code
  ctx.fillStyle = CARD_BLACK;
  ctx.font = `800 36px ${CARD_FONT}`;
  ctx.fillText(receipt.name, WIDTH / 2, top + 258, WIDTH - 60);
  ctx.fillStyle = CARD_RED;
  ctx.font = 'bold 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(receipt.code, WIDTH / 2, top + 290);

  // Details
  rows.forEach(([label, value], i) => {
    const y = rowsTop + i * ROW_HEIGHT;
    ctx.fillStyle = '#e5e5e5';
    ctx.fillRect(MARGIN, y, WIDTH - MARGIN * 2, 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#737373';
    ctx.font = `500 20px ${CARD_FONT}`;
    ctx.fillText(label, MARGIN, y + 35);
    ctx.textAlign = 'right';
    ctx.fillStyle = CARD_BLACK;
    ctx.font = `700 21px ${CARD_FONT}`;
    ctx.fillText(value, WIDTH - MARGIN, y + 35, 450);
  });

  // Paid class days
  if (days.length > 0) {
    ctx.fillStyle = '#f5f5f5';
    roundRect(ctx, MARGIN, daysTop, WIDTH - MARGIN * 2, daysHeight, 18);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#737373';
    ctx.font = `600 19px ${CARD_FONT}`;
    ctx.fillText(`Class days paid (${days.length})`, MARGIN + 22, daysTop + 36);
    days.forEach((d, i) => {
      const y = daysTop + 58 + i * 40 + 22;
      ctx.fillStyle = CARD_BLACK;
      ctx.font = `600 21px ${CARD_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(formatReadableDate(d.date), MARGIN + 22, y);
      ctx.textAlign = 'right';
      ctx.fillText(rupees(d.amount), WIDTH - MARGIN - 22, y);
    });
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#525252';
  ctx.font = `600 21px ${CARD_FONT}`;
  ctx.fillText('Thank you!', WIDTH / 2, thanksY);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not create the receipt image');
  return new File([blob], receiptFileName(receipt), { type: 'image/png' });
}
