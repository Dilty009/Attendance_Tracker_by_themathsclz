import { classDescriptorSi, classDescriptorWithInstituteSi } from './classes';
import { ClassGroup, FeeType, Student } from '../types';

const SINHALA_MONTHS: Record<string, string> = {
  '01': 'ජනවාරි',
  '02': 'පෙබරවාරි',
  '03': 'මාර්තු',
  '04': 'අප්‍රේල්',
  '05': 'මැයි',
  '06': 'ජූනි',
  '07': 'ජූලි',
  '08': 'අගෝස්තු',
  '09': 'සැප්තැම්බර්',
  '10': 'ඔක්තෝබර්',
  '11': 'නොවැම්බර්',
  '12': 'දෙසැම්බර්',
};

export function formatMonthSinhala(ym: string): string {
  const [year, month] = ym.split('-');
  const mName = SINHALA_MONTHS[month] ?? month;
  return `${year} ${mName}`;
}

export function formatMonthEnglish(ym: string): string {
  const [year, month] = ym.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatFeeTypeSinhala(feeType: FeeType): string {
  if (feeType === 'free') return 'නොමිලේ කාඩ්පත';
  if (feeType === 'half') return 'අර්ධ ගාස්තු කාඩ්පත';
  return 'සම්පූර්ණ ගාස්තුව';
}

/**
 * Formats Sri Lankan mobile numbers to international WhatsApp format (e.g. 0771234567 -> 94771234567)
 */
export function formatSriLankaWhatsAppNumber(raw: string): string {
  // 0094771234567 and +94 077 123 4567 are also typed by hand.
  const digits = raw.replace(/\D/g, '').replace(/^00/, '').replace(/^940/, '94');
  if (!digits) return '';
  if (digits.startsWith('94')) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `94${digits.slice(1)}`;
  if (digits.length === 9 && digits.startsWith('7')) return `94${digits}`;
  return digits;
}

/** Number for the student's own messages (QR card); the parent's when the student has no phone. */
export function studentPhone(s: Student): string {
  return s.student_whatsapp?.trim() || s.parent_whatsapp.trim();
}

/** Number for parent messages (absence, receipts, reminders); the student's when the parent has no phone. */
export function parentPhone(s: Student): string {
  return s.parent_whatsapp.trim() || (s.student_whatsapp?.trim() ?? '');
}

export interface PhoneContact {
  who: 'student' | 'parent';
  phone: string;
}

/** Every number saved for a student. A number entered for both is listed once. */
export function phoneContacts(s: Student): PhoneContact[] {
  const contacts: PhoneContact[] = [];
  const student = s.student_whatsapp?.trim();
  const parent = s.parent_whatsapp.trim();
  if (student) contacts.push({ who: 'student', phone: student });
  if (parent && (!student || formatSriLankaWhatsAppNumber(parent) !== formatSriLankaWhatsAppNumber(student))) {
    contacts.push({ who: 'parent', phone: parent });
  }
  return contacts;
}

export function openWhatsApp(phone: string, message: string): void {
  const formatted = formatSriLankaWhatsAppNumber(phone);
  const encoded = encodeURIComponent(message);
  const url = formatted
    ? `https://wa.me/${formatted}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function buildAbsentMessage(student: Student, cls: ClassGroup, date: string): string {
  return [
    `ආයුබෝවන්,`,
    `${student.name} අද (${date}) ${classDescriptorSi(cls)} පන්තියට පැමිණ නැත.`,
    `කරුණාකර මේ පිළිබඳව අවධානය යොමු කරන්න.`,
    `ස්තූතියි!`,
  ].join('\n');
}

export function buildPaymentReceiptMessage(
  student: Student,
  cls: ClassGroup,
  month: string,
  amount: number,
  cardType: FeeType,
  paidAt: string
): string {
  const monthSi = formatMonthSinhala(month);
  const cardSi = formatFeeTypeSinhala(cardType);
  return [
    `ආයුබෝවන්,`,
    `${student.name} (${classDescriptorSi(cls)}) සඳහා ${monthSi} මාසයේ පන්ති ගාස්තුව (රු. ${amount.toLocaleString()} - ${cardSi}) ${paidAt} දින සාර්ථකව ගෙවා ඇත.`,
    `ස්තූතියි!`,
  ].join('\n');
}

export function buildFeeReminderMessage(
  student: Student,
  cls: ClassGroup,
  month: string,
  expectedAmount: number
): string {
  const monthSi = formatMonthSinhala(month);
  return [
    `ආයුබෝවන්,`,
    `${student.name} (${classDescriptorSi(cls)}) සඳහා ${monthSi} මාසයේ පන්ති ගාස්තුව (රු. ${expectedAmount.toLocaleString()}) තවමත් ගෙවා නොමැති බව කාරුණිකව සිහිපත් කරමු.`,
    `ස්තූතියි!`,
  ].join('\n');
}

/** "2026-12-06" -> "12/06"; several dates joined with commas. */
function formatDaysShort(dates: string[]): string {
  return dates.map((d) => `${d.slice(5, 7)}/${d.slice(8, 10)}`).join(', ');
}

/** Receipt for Individual & Group classes, which are paid per class day. */
export function buildDayReceiptMessage(
  student: Student,
  cls: ClassGroup,
  dates: string[],
  amount: number
): string {
  const when =
    dates.length === 1
      ? `${dates[0]} දින පන්තියේ`
      : `පන්ති දින ${dates.length}ක (${formatDaysShort(dates)})`;
  return [
    `ආයුබෝවන්,`,
    `${student.name} (${classDescriptorSi(cls)}) සඳහා ${when} ගාස්තුව රු. ${amount.toLocaleString()} සාර්ථකව ගෙවා ඇත.`,
    `ස්තූතියි!`,
  ].join('\n');
}

/** Reminder for unpaid class days (Individual & Group classes). */
export function buildDayReminderMessage(
  student: Student,
  cls: ClassGroup,
  dates: string[],
  amount: number
): string {
  const when =
    dates.length === 1
      ? `${dates[0]} දින පන්තියේ`
      : `පන්ති දින ${dates.length}ක (${formatDaysShort(dates)})`;
  return [
    `ආයුබෝවන්,`,
    `${student.name} (${classDescriptorSi(cls)}) සඳහා ${when} ගාස්තුව රු. ${amount.toLocaleString()} තවමත් ගෙවා නොමැති බව කාරුණිකව සිහිපත් කරමු.`,
    `ස්තූතියි!`,
  ].join('\n');
}

/**
 * Tidies a pasted WhatsApp group invite link: trims it and adds https:// when missing.
 * Returns '' for an empty input.
 */
export function normalizeGroupLink(raw: string): string {
  const link = raw.trim();
  if (!link) return '';
  return /^https?:\/\//i.test(link) ? link : `https://${link}`;
}

/** True for a WhatsApp group invite link such as https://chat.whatsapp.com/AbC123. */
export function isWhatsAppGroupLink(link: string): boolean {
  return /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+/i.test(normalizeGroupLink(link));
}

/** Message with a link that opens the student's QR card (WhatsApp links can't carry an image). */
export function buildQrCardMessage(student: Student, cls: ClassGroup, cardUrl: string): string {
  return [
    `ආයුබෝවන්,`,
    `${student.name} (${classDescriptorSi(cls)}) පන්තියට පැමිණීම සලකුණු කරන QR කාඩ්පත පහත link එකෙන් ලබාගන්න:`,
    cardUrl,
    `එය phone එකට save කරගෙන, පන්තියට එන විට පෙන්වන්න.`,
    `ස්තූතියි!`,
  ].join('\n');
}

/** Welcome message with the class's WhatsApp group invite link, sent to a new student and their parent. */
export function buildGroupInviteMessage(student: Student, cls: ClassGroup): string {
  return [
    `ආයුබෝවන්,`,
    `${student.name} ${classDescriptorWithInstituteSi(cls)} පන්තියට ලියාපදිංචි වූ බව සතුටින් දන්වමු.`,
    `පන්තියේ WhatsApp group එකට පහත link එකෙන් join වන්න:`,
    cls.whatsapp_group_link ?? '',
    `ස්තූතියි!`,
  ].join('\n');
}
