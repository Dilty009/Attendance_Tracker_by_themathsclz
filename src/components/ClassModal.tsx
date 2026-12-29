import React, { useState } from 'react';
import { Building2, Trash2, UsersRound, X } from 'lucide-react';
import { ClassGroup, Subject, Town } from '../types';
import { INSTITUTE_FEE_PERCENT, SECTIONS, classTitle, makeClassId } from '../utils/classes';
import { normalizeGroupLink } from '../utils/whatsapp';
import { GroupLinkField } from './GroupLinkField';

interface Props {
  /** Section the class belongs to: decides if it is charged per month or per class day. */
  town: Town;
  classes: ClassGroup[];
  /** Class to edit; omit to create a new one. */
  existing?: ClassGroup;
  /** Pre-filled name, e.g. from a calendar event title. */
  presetName?: string;
  onSave: (cls: ClassGroup) => Promise<boolean>;
  onDelete?: (cls: ClassGroup) => Promise<void>;
  onClose: () => void;
}

const TOWN_SI: Record<Town, string> = {
  'Ja-Ela': 'ජා-ඇළ',
  Welipillewa: 'වැලිපිල්ලෑව',
  Private: 'පුද්ගලික',
};

const SUBJECT_SI: Record<Subject, string> = {
  Mathematics: 'ගණිතය',
  'Combined Mathematics': 'සංයුක්ත ගණිතය',
};

export const ClassModal: React.FC<Props> = ({
  town,
  classes,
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
  const isPrivate = town === 'Private';
  const [fee, setFee] = useState(
    String((isPrivate ? existing?.daily_fee : existing?.monthly_fee) ?? '')
  );
  const [groupLink, setGroupLink] = useState(existing?.whatsapp_group_link ?? '');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Two classes with one name at an institute could not be told apart in lists and messages.
  const nameKey = name.trim().toLowerCase().replace(/\s+/g, ' ');
  const nameTaken =
    !isPrivate &&
    classes.some(
      (c) => c.town === town && c.id !== existing?.id && classTitle(c).toLowerCase() === nameKey
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || nameTaken) return;
    setSaving(true);
    const base: ClassGroup = existing ?? {
      id: makeClassId(town, name),
      town,
      town_si: TOWN_SI[town],
      grade: 0,
      subject,
      subject_si: SUBJECT_SI[subject],
      monthly_fee: 0,
      kind: isPrivate ? 'private' : 'institute',
    };
    const amount = Math.max(0, Math.round(Number(fee) || 0));
    const link = normalizeGroupLink(groupLink) || null;
    const ok = await onSave({
      ...base,
      name: name.trim(),
      subject,
      subject_si: SUBJECT_SI[subject],
      ...(isPrivate ? { daily_fee: amount } : { monthly_fee: amount }),
      // Left out when there is none, so creating keeps working before the database upgrade.
      ...(!isPrivate && (link || existing?.whatsapp_group_link) ? { whatsapp_group_link: link } : {}),
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] overflow-y-auto safe-bottom">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-red-50 text-red-700 flex items-center justify-center">
              {isPrivate ? <UsersRound className="w-5 h-5" /> : <Building2 className="w-5 h-5" />}
            </span>
            <div>
              <h3 className="font-bold text-slate-900">
                {existing ? 'Rename / Edit Class' : isPrivate ? 'New Individual / Group Class' : 'New Class'}
              </h3>
              <p className="text-xs text-slate-500">
                {isPrivate
                  ? 'Charged per class day'
                  : `${SECTIONS[town].title} (${SECTIONS[town].subtitle}) · Charged per month`}
              </p>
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
              placeholder={isPrivate ? 'e.g. Ayashi G11 or GROUP CS - CM27' : 'e.g. Grade 11 Geometry'}
              maxLength={isPrivate ? undefined : 40}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-base"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              {existing
                ? "Renaming keeps this class linked to its calendar events."
                : "Use the same name as in your calendar, so it links automatically."}
            </p>
            {nameTaken && (
              <p className="text-xs font-semibold text-red-700 mt-1">
                {SECTIONS[town].title} already has a class with this name.
              </p>
            )}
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

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              {isPrivate ? 'Fee per class day (Rs.)' : 'Full monthly fee (Rs.) *'}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={100}
              required={!isPrivate}
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              placeholder="e.g. 2500"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-base font-bold"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              {isPrivate
                ? 'The amount agreed with parents for one class day. You can change it for a single day on the Attendance screen. Monthly fee = the fees of the days the student attended.'
                : `${SECTIONS[town].title} keeps ${INSTITUTE_FEE_PERCENT[town]}%, the same as its other classes.`}
            </p>
          </div>

          {!isPrivate && <GroupLinkField value={groupLink} onChange={setGroupLink} />}

          <button
            type="submit"
            disabled={saving || !name.trim() || nameTaken}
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
