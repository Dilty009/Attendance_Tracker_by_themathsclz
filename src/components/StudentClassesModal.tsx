import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { ClassGroup, FeeType, Student } from '../types';
import { classLongLabel, isPrivateClass } from '../utils/classes';
import { cardCode, enrolmentsOf } from '../utils/people';

interface Props {
  student: Student;
  classes: ClassGroup[];
  students: Student[];
  /** Returns false when saving failed. */
  onAdd: (classId: string, feeType: FeeType) => Promise<boolean>;
  onChangeFeeType: (studentId: string, feeType: FeeType) => Promise<void>;
  onRemove: (enrolment: Student) => Promise<void>;
  onClose: () => void;
}

const FEE_OPTIONS: Array<{ value: FeeType; label: string }> = [
  { value: 'full', label: 'Full Fee' },
  { value: 'half', label: 'Half Card' },
  { value: 'free', label: 'Free Card' },
];

const selectClass =
  'px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:border-blue-500';

function classPrice(c: ClassGroup): string {
  return isPrivateClass(c)
    ? `Rs. ${(c.daily_fee ?? 0).toLocaleString()}/day`
    : `Rs. ${c.monthly_fee.toLocaleString()}/mo`;
}

/** All the classes one student attends, with the fee card for each. */
export const StudentClassesModal: React.FC<Props> = ({
  student,
  classes,
  students,
  onAdd,
  onChangeFeeType,
  onRemove,
  onClose,
}) => {
  const [classId, setClassId] = useState('');
  const [feeType, setFeeType] = useState<FeeType>(student.fee_type);
  const [saving, setSaving] = useState(false);

  const enrolments = enrolmentsOf(student, students);
  const available = classes.filter((c) => enrolments.every((e) => e.class_id !== c.id));

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId) return;
    setSaving(true);
    const ok = await onAdd(classId, feeType);
    setSaving(false);
    setClassId('');
    // Closed on failure so the error message behind this sheet can be read.
    if (!ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl safe-bottom">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900 truncate">{student.name}</h3>
            <p className="text-xs text-slate-500">
              One QR code for all classes · <span className="font-mono">{cardCode(student)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full bg-slate-100 text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <ul className="space-y-2">
            {enrolments.map((e) => {
              const cls = classes.find((c) => c.id === e.class_id);
              if (!cls) return null;
              return (
                <li key={e.id} className="rounded-2xl border border-slate-200 p-3">
                  <div className="text-sm font-bold text-slate-900">{classLongLabel(cls)}</div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="flex-1 text-xs text-slate-500">{classPrice(cls)}</span>
                    <select
                      value={e.fee_type}
                      onChange={(ev) => onChangeFeeType(e.id, ev.target.value as FeeType)}
                      aria-label={`Fee card for ${classLongLabel(cls)}`}
                      className={selectClass}
                    >
                      {FEE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    {enrolments.length > 1 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onRemove(e);
                        }}
                        aria-label={`Remove from ${classLongLabel(cls)}`}
                        className="p-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 active:scale-95 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <form onSubmit={handleAdd} className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Add to another class
            </h4>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              aria-label="Class to add"
              className={`w-full ${selectClass}`}
            >
              <option value="">Choose a class</option>
              {available.map((c) => (
                <option key={c.id} value={c.id}>
                  {classLongLabel(c)} ({classPrice(c)})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              {FEE_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => setFeeType(o.value)}
                  aria-pressed={feeType === o.value}
                  className={`py-2.5 rounded-xl border text-xs font-semibold transition ${
                    feeType === o.value
                      ? 'bg-contrast border-contrast text-on-contrast'
                      : 'bg-surface border-slate-200 text-slate-700'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={!classId || saving}
              className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Saving...' : 'Add to class'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
