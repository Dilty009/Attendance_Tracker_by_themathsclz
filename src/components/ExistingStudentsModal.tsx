import React, { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { ClassGroup, Student } from '../types';
import { classLongLabel, classShortLabel } from '../utils/classes';
import { cardCode, groupPeople } from '../utils/people';

interface Props {
  /** Class to add the students to. */
  classGroup: ClassGroup;
  classes: ClassGroup[];
  students: Student[];
  /** Returns false when saving failed. */
  onAdd: (students: Student[]) => Promise<boolean>;
  onClose: () => void;
}

/** Picks students who are already in other classes, one or many at a time. */
export const ExistingStudentsModal: React.FC<Props> = ({
  classGroup,
  classes,
  students,
  onAdd,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [fromClassId, setFromClassId] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const people = useMemo(
    () => groupPeople(students).filter((rows) => rows.every((r) => r.class_id !== classGroup.id)),
    [students, classGroup.id]
  );
  const fromClasses = classes.filter((c) =>
    people.some((rows) => rows.some((r) => r.class_id === c.id))
  );

  const q = search.trim().toLowerCase();
  const visible = people.filter(
    (rows) =>
      (!fromClassId || rows.some((r) => r.class_id === fromClassId)) &&
      (!q ||
        rows.some((r) =>
          [r.name, r.student_code, cardCode(r), r.parent_whatsapp, r.student_whatsapp ?? ''].some((v) =>
            v.toLowerCase().includes(q)
          )
        ))
  );

  const toggle = (code: string) =>
    setPicked((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));

  const handleAdd = async () => {
    setSaving(true);
    const chosen = people.filter((rows) => picked.includes(cardCode(rows[0]))).map((rows) => rows[0]);
    await onAdd(chosen);
    setSaving(false);
    // Closed on failure too, so the error message behind this sheet can be read.
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md h-[85dvh] flex flex-col bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden safe-bottom">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900">Add from other classes</h3>
            <p className="text-xs text-slate-500 truncate">To {classLongLabel(classGroup)}</p>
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

        <div className="px-5 pt-4 pb-3 space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, phone..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-surface focus:border-blue-500 outline-none"
            />
          </div>
          <select
            value={fromClassId}
            onChange={(e) => setFromClassId(e.target.value)}
            aria-label="Show students from"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none"
          >
            <option value="">All classes</option>
            {fromClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {classShortLabel(c)}
              </option>
            ))}
          </select>
        </div>

        <ul className="flex-1 overflow-y-auto border-y border-slate-100 divide-y divide-slate-100">
          {visible.length === 0 && (
            <li className="p-8 text-center text-sm text-slate-500">No students found</li>
          )}
          {visible.map((rows) => {
            const code = cardCode(rows[0]);
            const on = picked.includes(code);
            const labels = rows.flatMap((r) => {
              const c = classes.find((x) => x.id === r.class_id);
              return c ? [classShortLabel(c)] : [];
            });
            return (
              <li key={code}>
                <button
                  type="button"
                  onClick={() => toggle(code)}
                  aria-pressed={on}
                  className={`w-full flex items-center gap-3 px-5 py-3 text-left transition ${on ? 'bg-red-50' : ''}`}
                >
                  <span
                    className={`h-6 w-6 shrink-0 rounded-lg border flex items-center justify-center ${
                      on ? 'bg-red-600 border-red-600 text-white' : 'border-slate-300'
                    }`}
                  >
                    {on && <Check className="w-4 h-4 stroke-[3]" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900 truncate">
                      {rows[0].name}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      <span className="font-mono">{code}</span> · {labels.join(', ')}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="p-5 pt-3">
          <p className="text-[11px] text-slate-500 mb-2.5">
            They keep the same QR code and fee card (full, half or free). To change the fee card
            for this class, edit the student here afterwards.
          </p>
          <button
            type="button"
            disabled={picked.length === 0 || saving}
            onClick={handleAdd}
            className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm disabled:opacity-50"
          >
            {saving
              ? 'Saving...'
              : picked.length === 0
                ? 'Choose students'
                : `Add ${picked.length} ${picked.length === 1 ? 'student' : 'students'}`}
          </button>
        </div>
      </div>
    </div>
  );
};
