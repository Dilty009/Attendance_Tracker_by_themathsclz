import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ClassGroup, Student } from '../types';
import { classShortLabel } from '../utils/classes';
import { cardCode, DuplicatePair } from '../utils/people';
import { phoneContacts } from '../utils/whatsapp';

const DISMISSED_KEY = 'classtrack_not_duplicates_v1';

/** Pairs the teacher said are different students, remembered on this device. */
export function useDismissedPairs(): { dismissed: string[]; dismiss: (key: string) => void } {
  const [dismissed, setDismissed] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as string[];
    } catch {
      return [];
    }
  });
  const dismiss = (key: string) => {
    const next = [...dismissed, key];
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };
  return { dismissed, dismiss };
}

interface Props {
  pairs: DuplicatePair[];
  classes: ClassGroup[];
  onJoin: (a: Student, b: Student) => Promise<boolean>;
  onDismiss: (key: string) => void;
  onClose: () => void;
}

/** Entries that look like the same student added again for a second class. */
export const DuplicatesModal: React.FC<Props> = ({ pairs, classes, onJoin, onDismiss, onClose }) => {
  const [saving, setSaving] = useState(false);

  const handleJoin = async (pair: DuplicatePair) => {
    setSaving(true);
    const ok = await onJoin(pair.a[0], pair.b[0]);
    setSaving(false);
    // Closed on failure so the error message behind this sheet can be read.
    if (!ok || pairs.length === 1) onClose();
  };

  const entry = (rows: Student[]) => (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <div className="text-sm font-bold text-slate-900">{rows[0].name}</div>
      <div className="text-[11px] text-slate-500 mt-0.5">
        <span className="font-mono">{cardCode(rows[0])}</span>
        {' · '}
        {rows
          .flatMap((r) => classes.find((c) => c.id === r.class_id) ?? [])
          .map(classShortLabel)
          .join(', ')}
      </div>
      <div className="text-[11px] text-slate-500">
        {phoneContacts(rows[0])
          .map((c) => c.phone)
          .join(' · ') || 'No phone number'}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl safe-bottom">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900">Same student added twice?</h3>
            <p className="text-xs text-slate-500">
              Joining keeps all attendance and payments. Both old QR codes keep working.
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
        <ul className="p-5 space-y-3">
          {pairs.map((p) => (
            <li key={p.key} className="rounded-2xl border border-slate-200 p-3 space-y-2">
              {entry(p.a)}
              {entry(p.b)}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onDismiss(p.key);
                    if (pairs.length === 1) onClose();
                  }}
                  className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Different students
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleJoin(p)}
                  className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold disabled:opacity-50"
                >
                  Same student · Join
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
