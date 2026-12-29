import { ClassGroup } from '../types';

export const DEFAULT_CLASSES: ClassGroup[] = [
  // Ja-Ela — Mathematics (Grades 6 - 11)
  { id: 'ja-ela-g6', town: 'Ja-Ela', town_si: 'ජා-ඇළ', grade: 6, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 1500 },
  { id: 'ja-ela-g7', town: 'Ja-Ela', town_si: 'ජා-ඇළ', grade: 7, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 1500 },
  { id: 'ja-ela-g8', town: 'Ja-Ela', town_si: 'ජා-ඇළ', grade: 8, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 1500 },
  { id: 'ja-ela-g9', town: 'Ja-Ela', town_si: 'ජා-ඇළ', grade: 9, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 2000 },
  { id: 'ja-ela-g10', town: 'Ja-Ela', town_si: 'ජා-ඇළ', grade: 10, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 2000 },
  { id: 'ja-ela-g11', town: 'Ja-Ela', town_si: 'ජා-ඇළ', grade: 11, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 2500 },
  // Ja-Ela — Combined Mathematics (Grades 12 - 13)
  { id: 'ja-ela-g12', town: 'Ja-Ela', town_si: 'ජා-ඇළ', grade: 12, subject: 'Combined Mathematics', subject_si: 'සංයුක්ත ගණිතය', monthly_fee: 3500 },
  { id: 'ja-ela-g13', town: 'Ja-Ela', town_si: 'ජා-ඇළ', grade: 13, subject: 'Combined Mathematics', subject_si: 'සංයුක්ත ගණිතය', monthly_fee: 3500 },
  // Welipillewa — Mathematics (Grades 6 - 11)
  { id: 'welipillewa-g6', town: 'Welipillewa', town_si: 'වැලිපිල්ලෑව', grade: 6, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 1500 },
  { id: 'welipillewa-g7', town: 'Welipillewa', town_si: 'වැලිපිල්ලෑව', grade: 7, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 1500 },
  { id: 'welipillewa-g8', town: 'Welipillewa', town_si: 'වැලිපිල්ලෑව', grade: 8, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 1500 },
  { id: 'welipillewa-g9', town: 'Welipillewa', town_si: 'වැලිපිල්ලෑව', grade: 9, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 2000 },
  { id: 'welipillewa-g10', town: 'Welipillewa', town_si: 'වැලිපිල්ලෑව', grade: 10, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 2000 },
  { id: 'welipillewa-g11', town: 'Welipillewa', town_si: 'වැලිපිල්ලෑව', grade: 11, subject: 'Mathematics', subject_si: 'ගණිතය', monthly_fee: 2500 },
];

export function calculateExpectedFee(monthlyFee: number, feeType: 'full' | 'half' | 'free'): number {
  if (feeType === 'free') return 0;
  if (feeType === 'half') return Math.round(monthlyFee / 2);
  return monthlyFee;
}

export function generateStudentCode(classGroup: ClassGroup, existingCodes: string[]): string {
  const isPrivate = classGroup.kind === 'private' || classGroup.town === 'Private';
  const townPrefix = classGroup.town === 'Ja-Ela' ? 'JE' : 'WP';
  // Classes added at an institute have no grade: "JE-001"
  const grade = classGroup.grade ? String(classGroup.grade).padStart(2, '0') : '';
  const prefix = isPrivate ? 'PV-' : `${townPrefix}${grade}-`;
  let maxNum = 0;
  for (const code of existingCodes) {
    if (code.startsWith(prefix)) {
      const num = parseInt(code.slice(prefix.length), 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}
