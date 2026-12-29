import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_CLASSES, generateStudentCode } from '../data/defaultClasses';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  AttendanceRecord,
  AttendanceStatus,
  CancelledClass,
  ClassGroup,
  FeeType,
  MarkedVia,
  PaymentRecord,
  SavingRecord,
  Student,
  Town,
} from '../types';
import { getTodayISO } from '../utils/dates';
import { orderClasses } from '../utils/classes';
import { cardCode, enrolmentsOf } from '../utils/people';

const STORAGE_KEYS = {
  classes: 'classtrack_classes_v1',
  students: 'classtrack_students_v1',
  attendance: 'classtrack_attendance_v1',
  payments: 'classtrack_payments_v1',
  cancelled: 'classtrack_cancelled_v1',
  savings: 'classtrack_savings_v1',
};

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

const GROUP_LINK_HINT =
  'To save WhatsApp group links, the database needs a one-time upgrade. Run supabase/upgrade-whatsapp-group-link.sql in the Supabase SQL Editor (safe to run again).';

const STUDENT_PHONE_HINT =
  "To save the student's own phone number, the database needs a one-time upgrade. Run supabase/upgrade-student-phone.sql in the Supabase SQL Editor (safe to run again).";

const MULTI_CLASS_HINT =
  'To put one student in several classes, the database needs a one-time upgrade. Run supabase/upgrade-multiple-classes.sql in the Supabase SQL Editor (safe to run again).';

const SAVINGS_HINT =
  'To keep savings, the database needs a one-time upgrade. Run supabase/upgrade-savings.sql in the Supabase SQL Editor (safe to run again).';

const UPGRADE_HINT =
  'The database needs a one-time upgrade. Run supabase/upgrade-private-classes.sql in the Supabase SQL Editor (safe to run again).';

/** True when the savings table hasn't been added to the database yet. */
function isSavingsTableMissing(err: { message: string; code?: string }): boolean {
  return (err.code === '42P01' || err.code === 'PGRST205') && /savings/.test(err.message);
}

/** Friendlier message when the Supabase upgrade script hasn't been run yet. */
function dbErrorMessage(err: { message: string; code?: string }): string {
  if (isSavingsTableMissing(err)) return SAVINGS_HINT;
  if (/whatsapp_group_link/.test(err.message)) return GROUP_LINK_HINT;
  if (/qr_code/.test(err.message)) return MULTI_CLASS_HINT;
  if (/student_whatsapp/.test(err.message)) return STUDENT_PHONE_HINT;
  if (err.code === '42703' || err.code === '23514' || err.code === '42P01' || err.code === 'PGRST205' || /cancelled_classes/.test(err.message) || /daily_fee|"kind"|"name"|'fee'|"fee"/.test(err.message)) {
    return UPGRADE_HINT;
  }
  return err.message;
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useClassStore(isAuthenticated: boolean) {
  const [classes, setClasses] = useState<ClassGroup[]>(() =>
    isSupabaseConfigured ? DEFAULT_CLASSES : readLS(STORAGE_KEYS.classes, DEFAULT_CLASSES)
  );
  const [students, setStudents] = useState<Student[]>(() =>
    isSupabaseConfigured ? [] : readLS(STORAGE_KEYS.students, [])
  );
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() =>
    isSupabaseConfigured ? [] : readLS(STORAGE_KEYS.attendance, [])
  );
  const [payments, setPayments] = useState<PaymentRecord[]>(() =>
    isSupabaseConfigured ? [] : readLS(STORAGE_KEYS.payments, [])
  );
  const [cancelled, setCancelled] = useState<CancelledClass[]>(() =>
    isSupabaseConfigured ? [] : readLS(STORAGE_KEYS.cancelled, [])
  );
  const [savings, setSavings] = useState<SavingRecord[]>(() =>
    isSupabaseConfigured ? [] : readLS(STORAGE_KEYS.savings, [])
  );
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  // Persist to localStorage in Local Mode
  useEffect(() => {
    if (!isSupabaseConfigured) writeLS(STORAGE_KEYS.classes, classes);
  }, [classes]);

  useEffect(() => {
    if (!isSupabaseConfigured) writeLS(STORAGE_KEYS.students, students);
  }, [students]);

  useEffect(() => {
    if (!isSupabaseConfigured) writeLS(STORAGE_KEYS.attendance, attendance);
  }, [attendance]);

  useEffect(() => {
    if (!isSupabaseConfigured) writeLS(STORAGE_KEYS.payments, payments);
  }, [payments]);

  useEffect(() => {
    if (!isSupabaseConfigured) writeLS(STORAGE_KEYS.cancelled, cancelled);
  }, [cancelled]);

  useEffect(() => {
    if (!isSupabaseConfigured) writeLS(STORAGE_KEYS.savings, savings);
  }, [savings]);

  // Load everything from Supabase when configured & authenticated
  const refreshFromSupabase = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [clsRes, stuRes, attRes, payRes, canRes, savRes] = await Promise.all([
        supabase.from('classes').select('*').order('town').order('grade'),
        supabase.from('students').select('*').order('name'),
        supabase.from('attendance').select('*'),
        supabase.from('payments').select('*'),
        // Table added by the upgrade script; the app keeps working without it.
        supabase.from('cancelled_classes').select('*'),
        supabase.from('savings').select('*'),
      ]);

      if (clsRes.error) throw clsRes.error;
      if (stuRes.error) throw stuRes.error;
      if (attRes.error) throw attRes.error;
      if (payRes.error) throw payRes.error;

      setClasses(clsRes.data && clsRes.data.length > 0 ? orderClasses(clsRes.data as ClassGroup[]) : DEFAULT_CLASSES);
      setStudents((stuRes.data as Student[]) ?? []);
      setAttendance((attRes.data as AttendanceRecord[]) ?? []);
      setPayments((payRes.data as PaymentRecord[]) ?? []);
      setCancelled(canRes.error ? [] : ((canRes.data as CancelledClass[]) ?? []));
      setSavings((savRes.data as SavingRecord[]) ?? []);
      // Without the table there are no savings yet; any other error must not look like Rs. 0.
      if (savRes.error && !isSavingsTableMissing(savRes.error)) {
        setError(`Savings could not be loaded: ${savRes.error.message}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data from Supabase');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshFromSupabase();
  }, [refreshFromSupabase]);

  const updateClassFee = useCallback(async (classId: string, monthlyFee: number) => {
    setClasses((prev) =>
      prev.map((c) => (c.id === classId ? { ...c, monthly_fee: monthlyFee } : c))
    );
    if (isSupabaseConfigured && supabase) {
      const { error: err } = await supabase
        .from('classes')
        .update({ monthly_fee: monthlyFee })
        .eq('id', classId);
      if (err) setError(err.message);
    }
  }, []);

  /** Creates a class at an institute, or an Individual / Group class. Returns it, or null if saving failed. */
  const addClass = useCallback(
    async (cls: ClassGroup): Promise<ClassGroup | null> => {
      if (isSupabaseConfigured && supabase) {
        const { error: err } = await supabase.from('classes').insert(cls);
        if (err) {
          setError(dbErrorMessage(err));
          return null;
        }
      }
      setClasses((prev) => orderClasses([...prev, cls]));
      return cls;
    },
    []
  );

  const updateClass = useCallback(
    async (
      classId: string,
      patch: Partial<Pick<ClassGroup, 'name' | 'subject' | 'subject_si' | 'daily_fee' | 'monthly_fee' | 'whatsapp_group_link'>>
    ) => {
      setClasses((prev) => prev.map((c) => (c.id === classId ? { ...c, ...patch } : c)));
      if (isSupabaseConfigured && supabase) {
        const { error: err } = await supabase.from('classes').update(patch).eq('id', classId);
        if (err) setError(dbErrorMessage(err));
      }
    },
    []
  );

  /** Deletes a class and (by cascade) its students, attendance and payments. */
  const deleteClass = useCallback(
    async (classId: string) => {
      const studentIds = new Set(students.filter((st) => st.class_id === classId).map((st) => st.id));
      setClasses((prev) => prev.filter((c) => c.id !== classId));
      setStudents((prev) => prev.filter((st) => st.class_id !== classId));
      setAttendance((prev) => prev.filter((a) => !studentIds.has(a.student_id)));
      setPayments((prev) => prev.filter((p) => !studentIds.has(p.student_id)));
      setCancelled((prev) => prev.filter((c) => c.class_id !== classId));
      if (isSupabaseConfigured && supabase) {
        const { error: err } = await supabase.from('classes').delete().eq('id', classId);
        if (err) setError(err.message);
      }
    },
    [students]
  );

  // Codes given out since the page opened, so adding several students in a row never repeats one.
  const issuedCodes = useRef<string[]>([]);
  const nextStudentCode = useCallback(
    (cls: ClassGroup, alsoUsed: string[] = []) =>
      generateStudentCode(cls, [
        ...students.flatMap((s) => [s.student_code, cardCode(s)]),
        ...issuedCodes.current,
        ...alsoUsed,
      ]),
    [students]
  );

  const addStudent = useCallback(
    async (input: {
      name: string;
      class_id: string;
      student_whatsapp?: string;
      parent_whatsapp: string;
      fee_type: FeeType;
    }): Promise<Student | null> => {
      const cls = classes.find((c) => c.id === input.class_id);
      if (!cls) return null;
      const studentPhone = input.student_whatsapp?.trim() ?? '';

      const studentCode = nextStudentCode(cls);

      if (isSupabaseConfigured && supabase) {
        const { data, error: err } = await supabase
          .from('students')
          .insert({
            student_code: studentCode,
            name: input.name.trim(),
            class_id: input.class_id,
            // Left out when empty, so adding keeps working before the database upgrade.
            ...(studentPhone ? { student_whatsapp: studentPhone } : {}),
            parent_whatsapp: input.parent_whatsapp.trim(),
            fee_type: input.fee_type,
            active: true,
          })
          .select()
          .single();

        if (err) {
          setError(dbErrorMessage(err));
          return null;
        }
        const created = data as Student;
        issuedCodes.current.push(studentCode);
        setStudents((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
        return created;
      }

      const created: Student = {
        id: makeId(),
        student_code: studentCode,
        name: input.name.trim(),
        class_id: input.class_id,
        student_whatsapp: studentPhone,
        parent_whatsapp: input.parent_whatsapp.trim(),
        fee_type: input.fee_type,
        active: true,
        created_at: new Date().toISOString(),
      };
      issuedCodes.current.push(studentCode);
      setStudents((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      return created;
    },
    [classes, nextStudentCode]
  );

  /**
   * Puts students who are already in the system in another class, keeping their QR code.
   * Students already in that class are skipped. Returns the new rows, or null if saving failed.
   */
  const enrolStudents = useCallback(
    async (
      entries: Array<{ student: Student; fee_type: FeeType }>,
      classId: string
    ): Promise<Student[] | null> => {
      const cls = classes.find((c) => c.id === classId);
      if (!cls) return null;

      const codes: string[] = [];
      const rows = entries
        .filter(({ student }) => !enrolmentsOf(student, students).some((e) => e.class_id === classId))
        .map(({ student, fee_type }) => {
          const code = nextStudentCode(cls, codes);
          codes.push(code);
          return {
            student_code: code,
            qr_code: cardCode(student),
            name: student.name,
            class_id: classId,
            ...(student.student_whatsapp ? { student_whatsapp: student.student_whatsapp } : {}),
            parent_whatsapp: student.parent_whatsapp,
            fee_type,
            active: true,
          };
        });
      if (rows.length === 0) return [];

      let created: Student[];
      if (isSupabaseConfigured && supabase) {
        // Rows with different keys in one insert would save the missing number as null.
        const { data, error: err } = await supabase
          .from('students')
          .insert(rows, { defaultToNull: false })
          .select();
        if (err) {
          setError(dbErrorMessage(err));
          return null;
        }
        created = data as Student[];
      } else {
        const now = new Date().toISOString();
        created = rows.map((r) => ({ ...r, id: makeId(), created_at: now }));
      }
      issuedCodes.current.push(...codes);
      setStudents((prev) => [...prev, ...created].sort((a, b) => a.name.localeCompare(b.name)));
      return created;
    },
    [classes, students, nextStudentCode]
  );

  /**
   * Joins two entries of the same student. The older entry's QR code becomes the shared one,
   * the other keeps working, and attendance and payments stay with their classes.
   */
  const joinStudents = useCallback(
    async (a: Student, b: Student): Promise<boolean> => {
      const rows = [...enrolmentsOf(a, students), ...enrolmentsOf(b, students)];
      const oldest = rows.reduce((x, y) => (y.created_at < x.created_at ? y : x));
      const code = cardCode(oldest);
      const ids = rows.map((r) => r.id);
      if (isSupabaseConfigured && supabase) {
        const { error: err } = await supabase.from('students').update({ qr_code: code }).in('id', ids);
        if (err) {
          setError(dbErrorMessage(err));
          return false;
        }
      }
      setStudents((prev) => prev.map((s) => (ids.includes(s.id) ? { ...s, qr_code: code } : s)));
      return true;
    },
    [students]
  );

  const updateStudent = useCallback(
    async (
      studentId: string,
      patch: Partial<Pick<Student, 'name' | 'class_id' | 'student_whatsapp' | 'parent_whatsapp' | 'fee_type' | 'active'>>
    ) => {
      // Name and phone numbers belong to the student, so they change in all their classes.
      const { class_id: _class, fee_type: _fee, active: _active, ...details } = patch;
      const target = students.find((s) => s.id === studentId);
      const otherIds = target
        ? enrolmentsOf(target, students).map((s) => s.id).filter((id) => id !== studentId)
        : [];
      setStudents((prev) =>
        prev
          .map((s) => {
            if (s.id === studentId) return { ...s, ...patch };
            return otherIds.includes(s.id) ? { ...s, ...details } : s;
          })
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      if (isSupabaseConfigured && supabase) {
        const { error: err } = await supabase.from('students').update(patch).eq('id', studentId);
        if (err) {
          setError(dbErrorMessage(err));
          return;
        }
        if (otherIds.length > 0 && Object.keys(details).length > 0) {
          const { error: err2 } = await supabase.from('students').update(details).in('id', otherIds);
          if (err2) setError(dbErrorMessage(err2));
        }
      }
    },
    [students]
  );

  const deleteStudent = useCallback(async (studentId: string) => {
    setStudents((prev) => prev.filter((s) => s.id !== studentId));
    setAttendance((prev) => prev.filter((a) => a.student_id !== studentId));
    setPayments((prev) => prev.filter((p) => p.student_id !== studentId));
    if (isSupabaseConfigured && supabase) {
      const { error: err } = await supabase.from('students').delete().eq('id', studentId);
      if (err) setError(err.message);
    }
  }, []);

  const markAttendance = useCallback(
    async (
      studentId: string,
      classId: string,
      date: string,
      status: AttendanceStatus,
      via: MarkedVia = 'tap',
      fee?: number | null
    ) => {
      const nowIso = new Date().toISOString();
      // Only private classes store a day fee; leaving the field out for others keeps
      // working before the database upgrade script has been run.
      const feePatch = fee === undefined ? {} : { fee: status === 'present' ? fee : null };
      setAttendance((prev) => {
        const idx = prev.findIndex((a) => a.student_id === studentId && a.date === date);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            class_id: classId,
            status,
            marked_via: via,
            marked_at: nowIso,
            ...feePatch,
          };
          return updated;
        }
        return [
          ...prev,
          {
            id: makeId(),
            student_id: studentId,
            class_id: classId,
            date,
            status,
            marked_via: via,
            marked_at: nowIso,
            ...feePatch,
          },
        ];
      });

      if (isSupabaseConfigured && supabase) {
        const { error: err } = await supabase.from('attendance').upsert(
          {
            student_id: studentId,
            class_id: classId,
            date,
            status,
            marked_via: via,
            marked_at: nowIso,
            ...feePatch,
          },
          { onConflict: 'student_id,date' }
        );
        if (err) setError(dbErrorMessage(err));
      }
    },
    []
  );

  const clearAttendance = useCallback(async (studentId: string, date: string) => {
    setAttendance((prev) => prev.filter((a) => !(a.student_id === studentId && a.date === date)));
    if (isSupabaseConfigured && supabase) {
      const { error: err } = await supabase
        .from('attendance')
        .delete()
        .eq('student_id', studentId)
        .eq('date', date);
      if (err) setError(err.message);
    }
  }, []);

  const recordPayment = useCallback(
    async (
      studentId: string,
      classId: string,
      month: string,
      amount: number,
      cardType: FeeType,
      note = ''
    ) => {
      const paidAt = getTodayISO();
      setPayments((prev) => {
        const idx = prev.findIndex((p) => p.student_id === studentId && p.month === month);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], amount, card_type: cardType, paid_at: paidAt, note };
          return updated;
        }
        return [
          ...prev,
          {
            id: makeId(),
            student_id: studentId,
            class_id: classId,
            month,
            amount,
            card_type: cardType,
            paid_at: paidAt,
            note,
          },
        ];
      });

      if (isSupabaseConfigured && supabase) {
        const { error: err } = await supabase.from('payments').upsert(
          {
            student_id: studentId,
            class_id: classId,
            month,
            amount,
            card_type: cardType,
            paid_at: paidAt,
            note,
          },
          { onConflict: 'student_id,month' }
        );
        if (err) setError(err.message);
      }
    },
    []
  );

  const removePayment = useCallback(async (studentId: string, month: string) => {
    setPayments((prev) => prev.filter((p) => !(p.student_id === studentId && p.month === month)));
    if (isSupabaseConfigured && supabase) {
      const { error: err } = await supabase
        .from('payments')
        .delete()
        .eq('student_id', studentId)
        .eq('month', month);
      if (err) setError(err.message);
    }
  }, []);

  /** Marks a class as not held on a date. */
  const cancelClass = useCallback(async (classId: string, date: string, reason = '') => {
    const rec: CancelledClass = { id: makeId(), class_id: classId, date, reason };
    setCancelled((prev) => [...prev.filter((c) => !(c.class_id === classId && c.date === date)), rec]);
    if (isSupabaseConfigured && supabase) {
      const { error: err } = await supabase
        .from('cancelled_classes')
        .upsert({ class_id: classId, date, reason }, { onConflict: 'class_id,date' });
      if (err) {
        setCancelled((prev) => prev.filter((c) => !(c.class_id === classId && c.date === date)));
        setError(dbErrorMessage(err));
        return false;
      }
    }
    return true;
  }, []);

  /** Undo "not held". */
  const restoreClass = useCallback(async (classId: string, date: string) => {
    setCancelled((prev) => prev.filter((c) => !(c.class_id === classId && c.date === date)));
    if (isSupabaseConfigured && supabase) {
      const { error: err } = await supabase
        .from('cancelled_classes')
        .delete()
        .eq('class_id', classId)
        .eq('date', date);
      if (err) setError(dbErrorMessage(err));
    }
  }, []);

  /** Puts part of a section's income for a month (or class day) into savings. Returns false if saving failed. */
  const addSaving = useCallback(
    async (town: Town, month: string, amount: number): Promise<boolean> => {
      const row = { town, month, amount, saved_at: getTodayISO() };
      let created: SavingRecord = { ...row, id: makeId() };
      if (isSupabaseConfigured && supabase) {
        const { data, error: err } = await supabase.from('savings').insert(row).select().single();
        if (err) {
          setError(dbErrorMessage(err));
          return false;
        }
        created = data as SavingRecord;
      }
      setSavings((prev) => [...prev, created]);
      return true;
    },
    []
  );

  const removeSaving = useCallback(async (id: string): Promise<boolean> => {
    if (isSupabaseConfigured && supabase) {
      const { error: err } = await supabase.from('savings').delete().eq('id', id);
      if (err) {
        setError(dbErrorMessage(err));
        return false;
      }
    }
    setSavings((prev) => prev.filter((s) => s.id !== id));
    return true;
  }, []);

  const loadSampleStudents = useCallback(async () => {
    const samples: Array<{ name: string; class_id: string; student_whatsapp?: string; parent_whatsapp: string; fee_type: FeeType }> = [
      { name: 'Kasun Perera', class_id: 'ja-ela-g10', parent_whatsapp: '0771234567', fee_type: 'full' },
      { name: 'Nethmi Silva', class_id: 'ja-ela-g10', parent_whatsapp: '0712345678', fee_type: 'half' },
      { name: 'Dinuka Fernando', class_id: 'ja-ela-g12', parent_whatsapp: '0763456789', fee_type: 'full' },
      { name: 'Tharushi Jayasinghe', class_id: 'ja-ela-g12', parent_whatsapp: '0779876543', fee_type: 'free' },
      { name: 'Sithum Bandara', class_id: 'welipillewa-g9', parent_whatsapp: '0704567890', fee_type: 'full' },
      { name: 'Hiruni Wijesekara', class_id: 'welipillewa-g11', parent_whatsapp: '0755678901', fee_type: 'full' },
    ];
    for (const s of samples) {
      await addStudent(s);
    }
  }, [addStudent]);

  return {
    classes,
    students,
    attendance,
    payments,
    cancelled,
    savings,
    loading,
    error,
    setError,
    refreshFromSupabase,
    updateClassFee,
    addClass,
    updateClass,
    deleteClass,
    addStudent,
    enrolStudents,
    joinStudents,
    updateStudent,
    deleteStudent,
    markAttendance,
    clearAttendance,
    recordPayment,
    removePayment,
    cancelClass,
    restoreClass,
    addSaving,
    removeSaving,
    loadSampleStudents,
  };
}
