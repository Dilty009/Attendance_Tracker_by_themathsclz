import React, { useState } from 'react';
import { Trash2, UsersRound, X } from 'lucide-react';
import { ClassGroup, Subject } from '../types';
import { makePrivateClassId } from '../utils/classes';

interface Props {
  /** Class to edit; omit to create a new one. */
  existing?: ClassGroup;
  /** Pre-filled name, e.g. from a calendar event title. */
  presetName?: string;
  onSave: (cls: ClassGroup) => Promise<boolean>;
  onDelete?: (cls: ClassGroup) => Promise<void>;
  onClose: () => void;
}

const SUBJECT_SI: Record<Subject, string> = {
  Mathematics: 'ගණිතය',
  'Combined Mathematics': 'සංයුක්ත ගණිතය',
};

export const PrivateClassModal: React.FC<Props> = ({
  existing,
  presetName = '',
  onSave,
  onDelete,
  onClose,
}) => {
  const [name, setName] = useState(existing?.name ?? presetName);
  const [subject, setSubject] = useState<Subject>(
    existing?.subject ?? (/\bcm\d|combined|a\/?l/i.test(presetName) ? 'Combined Mathematics' : 'Mathematics')
  );
  const [rate, setRate] = useState(String(existing?.hourly_rate ?? ''));
  const [hours, setHours] = useState(String(existing?.default_hours ?? 2));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const base: ClassGroup = existing ?? {
      id: makePrivateClassId(name),
      town: 'Private',
      town_si: 'පුද්ගලික',
      grade: 0,
      subject,
      subject_si: SUBJECT_SI[subject],
      monthly_fee: 0,
      kind: 'private',
    };
    const ok = await onSave({
      ...base,
      name: name.trim(),
      subject,
      subject_si: SUBJECT_SI[subject],
      hourly_rate: Math.max(0, Math.round(Number(rate) || 0)),
      default_hours: Math.max(0.25, Number(hours) || 1),
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden safe-bottom">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-red-50 text-red-700 flex items-center justify-center">
              <UsersRound className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-bold text-slate-900">
                {existing ? 'Edit Class' : 'New Individual / Group Class'}
              </h3>
              <p className="text-xs text-slate-500">Charged by the hour</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Class name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ayashi G11 or GROUP CS - CM27"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-base"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Use the same name as in your calendar, so it links automatically.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Subject
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['Mathematics', 'Combined Mathematics'] as Subject[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubject(s)}
                  className={`py-2.5 rounded-xl border text-sm font-semibold transition ${
                    subject === s
                      ? 'bg-contrast border-contrast text-on-contrast'
                      : 'bg-surface border-slate-200 text-slate-700'
                  }`}
                >
                  {s === 'Mathematics' ? 'Maths' : 'Combined Maths'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Rs. per hour
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder="1500"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-base font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Usual hours
              </label>
              <input
                type="number"
                inputMode="decimal"
                min={0.25}
                step={0.25}
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-base font-bold"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 -mt-2">
            Hours come from the calendar event when there is one; otherwise the usual hours are used.
            Each student pays hours attended × rate per month.
          </p>

          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm disabled:opacity-50"
          >
            {saving ? 'Saving...' : existing ? 'Save Changes' : 'Create Class'}
          </button>

          {existing && onDelete && (
            <button
              type="button"
              onClick={async () => {
                if (!confirmDelete) return setConfirmDelete(true);
                await onDelete(existing);
                onClose();
              }}
              className={`w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 border ${
                confirmDelete
                  ? 'bg-red-600 border-red-600 text-white'
                  : 'border-slate-200 text-red-700 hover:bg-red-50'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {confirmDelete
                ? 'Tap again to delete the class and its students'
                : 'Delete class'}
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
