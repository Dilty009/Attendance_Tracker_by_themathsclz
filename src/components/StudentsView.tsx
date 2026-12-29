import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  Layers,
  MessageCircle,
  Phone,
  Plus,
  QrCode,
  Search,
  Settings2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { calculateExpectedFee } from '../data/defaultClasses';
import { classLongLabel, classShortLabel, isAddedInstituteClass, isPrivateClass } from '../utils/classes';
import { cardCode, enrolmentsOf, findDuplicates, homeEnrolment } from '../utils/people';
import { ClassGroup, FeeType, Student, Town } from '../types';
import { ClassSelector } from './ClassSelector';
import { QRCardModal } from './QRCardModal';
import { DuplicatesModal, useDismissedPairs } from './DuplicatesModal';
import { ExistingStudentsModal } from './ExistingStudentsModal';
import { GroupLinkField } from './GroupLinkField';
import { StudentClassesModal } from './StudentClassesModal';
import {
  buildGroupInviteMessage,
  normalizeGroupLink,
  openWhatsApp,
  PhoneContact,
  phoneContacts,
} from '../utils/whatsapp';

interface StudentsViewProps {
  classes: ClassGroup[];
  students: Student[];
  selectedTown: Town;
  onSelectTown: (town: Town) => void;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  onAddStudent: (input: {
    name: string;
    class_id: string;
    student_whatsapp?: string;
    parent_whatsapp: string;
    fee_type: FeeType;
  }) => Promise<Student | null>;
  /** Puts students from other classes in a class, keeping their QR code. Null if saving failed. */
  onEnrolStudents: (
    entries: Array<{ student: Student; fee_type: FeeType }>,
    classId: string
  ) => Promise<Student[] | null>;
  /** Joins two entries of the same student. */
  onJoinStudents: (a: Student, b: Student) => Promise<boolean>;
  onUpdateStudent: (
    studentId: string,
    patch: Partial<Pick<Student, 'name' | 'class_id' | 'student_whatsapp' | 'parent_whatsapp' | 'fee_type'>>
  ) => Promise<void>;
  onDeleteStudent: (studentId: string) => Promise<void>;
  onUpdateClassFee: (classId: string, monthlyFee: number) => Promise<void>;
  /** Renames an institute class; null goes back to "Grade 13". */
  onRenameClass: (classId: string, name: string | null) => Promise<void>;
  onUpdateClassGroupLink: (classId: string, link: string | null) => Promise<void>;
  onAddClass: (town: Town) => void;
  onEditClass: (classId: string) => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  classes,
  students,
  selectedTown,
  onSelectTown,
  selectedClassId,
  onSelectClassId,
  onAddStudent,
  onEnrolStudents,
  onJoinStudents,
  onUpdateStudent,
  onDeleteStudent,
  onUpdateClassFee,
  onRenameClass,
  onUpdateClassGroupLink,
  onAddClass,
  onEditClass,
}) => {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [qrStudent, setQrStudent] = useState<Student | null>(null);
  const [pickingExisting, setPickingExisting] = useState(false);
  // Student whose list of classes is open
  const [classesOfId, setClassesOfId] = useState<string | null>(null);
  const [reviewingDuplicates, setReviewingDuplicates] = useState(false);
  const [editingFee, setEditingFee] = useState(false);
  const [feeInput, setFeeInput] = useState('');
  const [classNameInput, setClassNameInput] = useState('');
  const [groupLinkInput, setGroupLinkInput] = useState('');
  // Sheet for sending the class's WhatsApp group link: after adding a student, or from their card.
  const [sendSheet, setSendSheet] = useState<{ student: Student; isNew: boolean } | null>(null);
  const [sentTo, setSentTo] = useState<PhoneContact['who'][]>([]);

  // Form state
  const [name, setName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [feeType, setFeeType] = useState<FeeType>('full');
  const [formClassId, setFormClassId] = useState(selectedClassId);
  const [saving, setSaving] = useState(false);

  const currentClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? classes[0],
    [classes, selectedClassId]
  );

  const studentCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of students) {
      map[s.class_id] = (map[s.class_id] ?? 0) + 1;
    }
    return map;
  }, [students]);

  const classStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (s.class_id !== selectedClassId) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.student_code.toLowerCase().includes(q) ||
        cardCode(s).toLowerCase().includes(q) ||
        s.parent_whatsapp.includes(q) ||
        (s.student_whatsapp ?? '').includes(q)
      );
    });
  }, [students, selectedClassId, search]);

  const { dismissed, dismiss } = useDismissedPairs();
  const duplicates = useMemo(
    () => findDuplicates(students).filter((p) => !dismissed.includes(p.key)),
    [students, dismissed]
  );

  const otherClassesOf = (s: Student): ClassGroup[] =>
    enrolmentsOf(s, students)
      .filter((e) => e.id !== s.id)
      .flatMap((e) => classes.find((c) => c.id === e.class_id) ?? []);

  const classesOf = students.find((s) => s.id === classesOfId);
  const editingOtherIds = editingStudent ? otherClassesOf(editingStudent).map((c) => c.id) : [];
  const qrHome = qrStudent ? homeEnrolment(qrStudent, students) : null;

  const openAddModal = () => {
    setEditingStudent(null);
    setName('');
    setStudentPhone('');
    setParentPhone('');
    setFeeType('full');
    setFormClassId(selectedClassId);
    setShowForm(true);
  };

  const openEditModal = (s: Student) => {
    setEditingStudent(s);
    setName(s.name);
    setStudentPhone(s.student_whatsapp ?? '');
    setParentPhone(s.parent_whatsapp);
    setFeeType(s.fee_type);
    setFormClassId(s.class_id);
    setShowForm(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (editingStudent) {
        await onUpdateStudent(editingStudent.id, {
          name: name.trim(),
          // Only sent when changed, so other edits keep working before the database upgrade.
          ...(studentPhone.trim() !== (editingStudent.student_whatsapp ?? '')
            ? { student_whatsapp: studentPhone.trim() }
            : {}),
          parent_whatsapp: parentPhone.trim(),
          fee_type: feeType,
          class_id: formClassId,
        });
      } else {
        const created = await onAddStudent({
          name: name.trim(),
          student_whatsapp: studentPhone.trim(),
          parent_whatsapp: parentPhone.trim(),
          fee_type: feeType,
          class_id: formClassId,
        });
        if (created) openSendSheet(created, true);
      }
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s: Student) => {
    const others = otherClassesOf(s);
    const cls = classes.find((c) => c.id === s.class_id);
    const question =
      others.length > 0
        ? `Remove ${s.name} from ${cls ? classShortLabel(cls) : 'this class'}? Their attendance and payments in this class will be removed. They stay in ${others.map(classShortLabel).join(', ')} with the same QR code.`
        : `Remove ${s.name} (${cardCode(s)})? This will also remove their history.`;
    if (window.confirm(question)) {
      await onDeleteStudent(s.id);
    }
  };

  const openFeeEditor = () => {
    if (isPrivateClass(currentClass) || isAddedInstituteClass(currentClass)) {
      onEditClass(currentClass.id);
      return;
    }
    setClassNameInput(currentClass.name ?? '');
    setFeeInput(String(currentClass.monthly_fee));
    setGroupLinkInput(currentClass.whatsapp_group_link ?? '');
    setEditingFee(true);
  };

  const saveClassFee = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(feeInput, 10);
    if (!isNaN(num) && num >= 0) {
      if (num !== currentClass.monthly_fee) await onUpdateClassFee(currentClass.id, num);
      const newName = classNameInput.trim();
      if (newName !== (currentClass.name ?? '')) await onRenameClass(currentClass.id, newName || null);
      const link = normalizeGroupLink(groupLinkInput);
      if (link !== (currentClass.whatsapp_group_link ?? '')) {
        await onUpdateClassGroupLink(currentClass.id, link || null);
      }
      setEditingFee(false);
    }
  };

  const openSendSheet = (student: Student, isNew: boolean) => {
    setSentTo([]);
    setSendSheet({ student, isNew });
  };

  const sendGroupLink = (s: Student, contact: PhoneContact) => {
    const cls = classes.find((c) => c.id === s.class_id);
    if (!cls?.whatsapp_group_link) return;
    openWhatsApp(contact.phone, buildGroupInviteMessage(s, cls));
  };

  /** WhatsApp opens one chat per tap, so with two numbers the user picks each in turn. */
  const handleGroupLinkTap = (s: Student) => {
    const contacts = phoneContacts(s);
    if (contacts.length === 1) sendGroupLink(s, contacts[0]);
    else openSendSheet(s, false);
  };

  const sheetStudent = sendSheet?.student;
  const sheetClass = sheetStudent ? classes.find((c) => c.id === sheetStudent.class_id) : undefined;
  const sheetContacts = sheetStudent ? phoneContacts(sheetStudent) : [];

  const feeBadge = (type: FeeType) => {
    if (type === 'free') {
      return (
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
          Free Card
        </span>
      );
    }
    if (type === 'half') {
      return (
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
          Half Card
        </span>
      );
    }
    return (
      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
        Full Fee
      </span>
    );
  };

  // Nothing to show yet in this section (e.g. no Individual & Group classes)
  if (!classes.some((c) => c.town === selectedTown) || currentClass?.town !== selectedTown) {
    return (
      <div className="space-y-4">
      <ClassSelector
        classes={classes}
        selectedTown={selectedTown}
        onSelectTown={onSelectTown}
        selectedClassId={selectedClassId}
        onSelectClassId={onSelectClassId}
        studentCounts={studentCounts}
        onAddClass={onAddClass}
        onEditClass={onEditClass}
      />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ClassSelector
        classes={classes}
        selectedTown={selectedTown}
        onSelectTown={onSelectTown}
        selectedClassId={selectedClassId}
        onSelectClassId={onSelectClassId}
        studentCounts={studentCounts}
        onAddClass={onAddClass}
        onEditClass={onEditClass}
      />

      {/* Class Summary Bar + Monthly Fee Setting */}
      <div className="bg-surface rounded-2xl border border-slate-200/80 p-3.5 flex items-center justify-between shadow-xs">
        <div>
          <div className="text-sm font-bold text-slate-900">
            {classLongLabel(currentClass)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {isPrivateClass(currentClass) ? (
              <>
                Per day:{' '}
                <span className="font-semibold text-slate-800">
                  Rs. {(currentClass.daily_fee ?? 0).toLocaleString()}
                </span>
              </>
            ) : (
              <>
                Monthly Fee:{' '}
                <span className="font-semibold text-slate-800">
                  Rs. {currentClass.monthly_fee.toLocaleString()}
                </span>
              </>
            )}
            {' · '}
            {studentCounts[currentClass.id] ?? 0} students
          </div>
          {!isPrivateClass(currentClass) && (
          <div className="text-[11px] mt-1 flex items-center gap-1">
            <MessageCircle className="w-3 h-3 text-emerald-600" />
            {currentClass.whatsapp_group_link ? (
              <span className="text-emerald-700 font-semibold">WhatsApp group link added</span>
            ) : (
              <button type="button" onClick={openFeeEditor} className="text-slate-500 underline">
                Add WhatsApp group link
              </button>
            )}
          </div>
          )}
        </div>
        <button
          type="button"
          onClick={openFeeEditor}
          className="flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-2 rounded-xl transition"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>Edit Class</span>
        </button>
      </div>

      {/* Search + Add Student */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, phone..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-surface border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
          />
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-semibold text-sm shadow-sm transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add</span>
        </button>
      </div>

      {duplicates.length > 0 && (
        <button
          type="button"
          onClick={() => setReviewingDuplicates(true)}
          className="w-full flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-left"
        >
          <Users className="w-5 h-5 text-amber-800 shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-bold text-amber-900">
              {duplicates.length === 1
                ? '1 student may be added twice'
                : `${duplicates.length} students may be added twice`}
            </span>
            <span className="block text-xs text-amber-800">
              Join the two entries so one QR code works in both classes.
            </span>
          </span>
          <span className="text-xs font-bold text-amber-900 underline shrink-0">Review</span>
        </button>
      )}

      {/* Student Cards */}
      {classStudents.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <UserPlus className="w-10 h-10 text-slate-300 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-slate-700">No students in this class yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Tap "Add" above to enroll a student and generate their QR code.
          </p>
          {students.length > 0 && (
            <button
              type="button"
              onClick={() => setPickingExisting(true)}
              className="mt-4 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold active:scale-95 transition"
            >
              Choose students from other classes
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-2.5 md:grid-cols-2">
          {classStudents.map((s) => {
            const priv = isPrivateClass(currentClass);
            const expected = calculateExpectedFee(
              priv ? currentClass.daily_fee ?? 0 : currentClass.monthly_fee,
              s.fee_type
            );
            return (
              <div
                key={s.id}
                className="bg-surface rounded-2xl border border-slate-200/80 p-3.5 shadow-xs flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 text-sm truncate">{s.name}</span>
                    {feeBadge(s.fee_type)}
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-slate-500 mt-1 flex-wrap">
                    <span className="font-mono font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                      {cardCode(s)}
                    </span>
                    <span>Rs. {expected.toLocaleString()}/{priv ? 'day' : 'mo'}</span>
                    {s.student_whatsapp && (
                      <span className="flex items-center gap-1 text-slate-500">
                        <Phone className="w-3 h-3" />
                        Student {s.student_whatsapp}
                      </span>
                    )}
                    {s.parent_whatsapp && (
                      <span className="flex items-center gap-1 text-slate-500">
                        <Phone className="w-3 h-3" />
                        Parent {s.parent_whatsapp}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setClassesOfId(s.id)}
                    className="mt-1.5 -ml-1.5 px-1.5 py-1.5 rounded-lg flex items-center gap-1 text-left text-[11px] font-semibold text-red-700 hover:bg-red-50 transition"
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    {otherClassesOf(s).length > 0
                      ? `Also in ${otherClassesOf(s).map(classShortLabel).join(', ')}`
                      : 'Add to another class'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isPrivateClass(currentClass) && currentClass.whatsapp_group_link && phoneContacts(s).length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleGroupLinkTap(s)}
                      title="Send WhatsApp group link"
                      aria-label="Send WhatsApp group link"
                      className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 active:scale-95 transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setQrStudent(s)}
                    title="Show QR Card"
                    className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 active:scale-95 transition"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(s)}
                    title="Edit Student"
                    className="p-2.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 active:scale-95 transition"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(s)}
                    title="Delete Student"
                    className="p-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 active:scale-95 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Student Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden safe-bottom">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">
                {editingStudent ? 'Edit Student' : 'Add New Student'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-2 rounded-full bg-slate-100 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="p-5 space-y-4">
              {!editingStudent && students.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setPickingExisting(true);
                  }}
                  className="w-full flex items-center gap-3 rounded-2xl border border-slate-200 px-3.5 py-3 text-left hover:border-red-300 transition"
                >
                  <Users className="w-5 h-5 text-red-700 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900">
                      Already in another class?
                    </span>
                    <span className="block text-xs text-slate-500">
                      Choose them here. They keep the same QR code.
                    </span>
                  </span>
                </button>
              )}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Student Full Name *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Kasun Perera"
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Class
                </label>
                <select
                  value={formClassId}
                  onChange={(e) => setFormClassId(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-sm"
                >
                  {classes.filter((c) => !editingOtherIds.includes(c.id)).map((c) => (
                    <option key={c.id} value={c.id}>
                      {classLongLabel(c)}
                      {isPrivateClass(c) ? ` (Rs. ${c.daily_fee ?? 0}/day)` : ` (Rs. ${c.monthly_fee})`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="studentPhone"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Student's WhatsApp <span className="normal-case font-normal">(optional)</span>
                </label>
                <input
                  id="studentPhone"
                  type="tel"
                  value={studentPhone}
                  onChange={(e) => setStudentPhone(e.target.value)}
                  placeholder="0771234567"
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-sm"
                />
                <p className="text-[11px] text-slate-400 mt-1">Gets the QR card and the class group link.</p>
              </div>

              <div>
                <label
                  htmlFor="parentPhone"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Parent's WhatsApp <span className="normal-case font-normal">(optional)</span>
                </label>
                <input
                  id="parentPhone"
                  type="tel"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="0771234567"
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-surface focus:border-blue-500 outline-none text-sm"
                />
                <p className="text-[11px] text-slate-400 mt-1">Gets absent alerts, payment receipts, fee reminders and the class group link. If only one number is saved, everything goes to that one.</p>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Fee Card Type
                  {editingOtherIds.length > 0 && (
                    <span className="normal-case font-normal"> (this class only)</span>
                  )}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'full', label: 'Full Fee' },
                      { value: 'half', label: 'Half Card' },
                      { value: 'free', label: 'Free Card' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFeeType(opt.value)}
                      className={`py-2.5 rounded-xl border text-xs font-semibold transition ${
                        feeType === opt.value
                          ? 'bg-contrast border-contrast text-on-contrast shadow-xs'
                          : 'bg-surface border-slate-200 text-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-md transition disabled:opacity-60"
              >
                {saving ? 'Saving...' : editingStudent ? 'Save Changes' : 'Add Student'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Class Monthly Fee Modal */}
      {editingFee && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-surface rounded-3xl shadow-2xl p-5">
            <h3 className="font-bold text-slate-900">Edit Class</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {classLongLabel(currentClass)}
            </p>
            <form onSubmit={saveClassFee} className="mt-4 space-y-4">
              <div>
                <label htmlFor="className" className="block text-xs font-semibold text-slate-500 mb-1">
                  Class name (optional)
                </label>
                <input
                  id="className"
                  type="text"
                  maxLength={40}
                  value={classNameInput}
                  onChange={(e) => setClassNameInput(e.target.value)}
                  placeholder={`Grade ${currentClass.grade}`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base font-bold outline-none focus:border-blue-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Shown in the app, on QR cards and in WhatsApp messages. Leave empty to use
                  Grade {currentClass.grade}.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Full Monthly Fee (Rs.)
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  required
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base font-bold outline-none focus:border-blue-500"
                />
              </div>
              <GroupLinkField value={groupLinkInput} onChange={setGroupLinkInput} />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEditingFee(false)}
                  className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send the class's WhatsApp group link to the student and parent */}
      {sendSheet && sheetStudent && sheetClass && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 safe-bottom space-y-4">
            <div className="flex items-start gap-3">
              <span className="h-10 w-10 shrink-0 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                {sendSheet.isNew ? <CheckCircle2 className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
              </span>
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900">
                  {sendSheet.isNew ? `${sheetStudent.name} added` : sheetStudent.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {cardCode(sheetStudent)} · {classLongLabel(sheetClass)}
                </p>
              </div>
            </div>

            {isPrivateClass(sheetClass) ? null : !sheetClass.whatsapp_group_link ? (
              <p className="text-sm text-slate-600">
                Add this class's WhatsApp group link (Edit Class) to send it to new students in one tap.
              </p>
            ) : sheetContacts.length === 0 ? (
              <p className="text-sm text-slate-600">
                No phone number was entered, so the group link can't be sent. Edit the student to
                add one.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">Send WhatsApp group link to</p>
                {sheetContacts.map((contact) => {
                  const sent = sentTo.includes(contact.who);
                  return (
                    <button
                      key={contact.who}
                      type="button"
                      onClick={() => {
                        sendGroupLink(sheetStudent, contact);
                        setSentTo((prev) => (prev.includes(contact.who) ? prev : [...prev, contact.who]));
                      }}
                      className={`w-full py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition ${
                        sent
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md'
                      }`}
                    >
                      {sent ? <CheckCircle2 className="w-4 h-4" /> : <MessageCircle className="w-4 h-4" />}
                      {contact.who === 'student' ? 'Student' : 'Parent'} · {contact.phone}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setQrStudent(sheetStudent)}
                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <QrCode className="w-4 h-4" />
                QR card
              </button>
              <button
                type="button"
                onClick={() => setSendSheet(null)}
                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {pickingExisting && (
        <ExistingStudentsModal
          classGroup={currentClass}
          classes={classes}
          students={students}
          onAdd={async (picked) => {
            const created = await onEnrolStudents(
              picked.map((student) => ({ student, fee_type: student.fee_type })),
              currentClass.id
            );
            if (!created) return false;
            // One student: offer the class's WhatsApp group link, as for a new student.
            if (created.length === 1) openSendSheet(created[0], true);
            return true;
          }}
          onClose={() => setPickingExisting(false)}
        />
      )}

      {classesOf && (
        <StudentClassesModal
          student={classesOf}
          classes={classes}
          students={students}
          onAdd={async (classId, fee_type) => {
            const created = await onEnrolStudents([{ student: classesOf, fee_type }], classId);
            return created !== null;
          }}
          onChangeFeeType={(id, fee_type) => onUpdateStudent(id, { fee_type })}
          onRemove={handleDelete}
          onClose={() => setClassesOfId(null)}
        />
      )}

      {reviewingDuplicates && (
        <DuplicatesModal
          pairs={duplicates}
          classes={classes}
          onJoin={onJoinStudents}
          onDismiss={dismiss}
          onClose={() => setReviewingDuplicates(false)}
        />
      )}

      {/* Student QR Card Modal */}
      {qrHome && (
        <QRCardModal
          student={qrHome}
          classGroup={classes.find((c) => c.id === qrHome.class_id) ?? currentClass}
          onClose={() => setQrStudent(null)}
        />
      )}
    </div>
  );
};
