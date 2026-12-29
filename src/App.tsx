import React, { useEffect, useState } from 'react';
import {
  CalendarCheck,
  LayoutDashboard,
  LogOut,
  Users,
  Wallet,
} from 'lucide-react';
import { AttendanceView } from './components/AttendanceView';
import { DashboardView } from './components/DashboardView';
import { IncomeView } from './components/IncomeView';
import { LoginScreen } from './components/LoginScreen';
import { PaymentsView } from './components/PaymentsView';
import { SavingsView } from './components/SavingsView';
import { StudentsView } from './components/StudentsView';
import { ThemeToggle } from './components/ThemeToggle';
import { useClassStore } from './hooks/useClassStore';
import { useTheme } from './hooks/useTheme';
import { useCalendarSchedule } from './hooks/useCalendarSchedule';
import { CalendarSettingsModal } from './components/CalendarSettingsModal';
import { ClassModal } from './components/ClassModal';
import { ClassGroup } from './types';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { TabKey, Town } from './types';

export function App() {
  const [authChecked, setAuthChecked] = useState(!isSupabaseConfigured);
  const [isAuthenticated, setIsAuthenticated] = useState(!isSupabaseConfigured);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [selectedTown, setSelectedTown] = useState<Town>('Ja-Ela');
  const [selectedClassId, setSelectedClassId] = useState<string>('ja-ela-g10');
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setIsAuthenticated(Boolean(data.session));
      setAuthChecked(true);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(Boolean(session));
    });
    return () => subscription.unsubscribe();
  }, []);

  const store = useClassStore(isAuthenticated);
  const schedule = useCalendarSchedule(store.classes);
  const [calendarOpen, setCalendarOpen] = useState(false);
  // Create a class in a section (town), or edit one the teacher added. linkTitle = calendar event to link it to.
  const [classEditor, setClassEditor] = useState<
    null | { classId?: string; town?: Town; presetName?: string; linkTitle?: string }
  >(null);
  const editingClass = classEditor?.classId
    ? store.classes.find((c) => c.id === classEditor.classId)
    : undefined;

  const handleSaveClass = async (cls: ClassGroup): Promise<boolean> => {
    if (editingClass) {
      // Renamed: keep the calendar events with the old name linked to this class.
      const oldName = editingClass.name?.trim();
      if (oldName && cls.name && oldName !== cls.name) {
        const usesOldName = schedule.sessions.some(
          (s) => s.classId === cls.id && s.title.trim().toLowerCase() === oldName.toLowerCase()
        );
        if (usesOldName) schedule.linkTitle(oldName, cls.id);
      }
      await store.updateClass(cls.id, {
        name: cls.name,
        subject: cls.subject,
        subject_si: cls.subject_si,
        ...(cls.town === 'Private'
          ? { daily_fee: cls.daily_fee }
          : { monthly_fee: cls.monthly_fee }),
        // Only sent when changed, so other edits keep working before the database upgrade.
        ...((cls.whatsapp_group_link ?? null) !== (editingClass.whatsapp_group_link ?? null)
          ? { whatsapp_group_link: cls.whatsapp_group_link }
          : {}),
      });
      return true;
    }
    const created = await store.addClass(cls);
    if (!created) return false;
    if (classEditor?.linkTitle) schedule.linkTitle(classEditor.linkTitle, created.id);
    setSelectedTown(created.town);
    setSelectedClassId(created.id);
    return true;
  };

  const openNewClass = (town: Town) => setClassEditor({ town });

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  // Set when the teacher opens a specific class from Home, so Attendance keeps it.
  const [keepSelection, setKeepSelection] = useState(false);

  // Section whose paid / unpaid list is open on Home.
  const [incomeTown, setIncomeTown] = useState<Town | null>(null);
  // Total Savings page on Home. A section opened from it goes back to it.
  const [savingsOpen, setSavingsOpen] = useState(false);
  // Month to show when Fees is opened from that list.
  const [feesMonth, setFeesMonth] = useState<string | undefined>();

  const handleNavigate = (tab: TabKey) => {
    setKeepSelection(false);
    setIncomeTown(null);
    setSavingsOpen(false);
    setFeesMonth(undefined);
    setActiveTab(tab);
  };

  const handleJumpToClass = (town: Town, classId: string, tab: TabKey, month?: string) => {
    setKeepSelection(true);
    setFeesMonth(month);
    setSelectedTown(town);
    setSelectedClassId(classId);
    setActiveTab(tab);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-app">
        <img src="/logo-black.png" alt="" className="h-14 w-auto animate-pulse dark:hidden" />
        <img src="/logo-white.png" alt="" className="h-14 w-auto animate-pulse hidden dark:block" />
        <div className="text-sm font-semibold text-slate-500">Loading...</div>
      </div>
    );
  }

  if (isSupabaseConfigured && !isAuthenticated) {
    return (
      <LoginScreen
        onLoginSuccess={() => setIsAuthenticated(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'dashboard', label: 'Home', icon: <LayoutDashboard className="w-5 h-5" /> },
    { key: 'attendance', label: 'Attendance', icon: <CalendarCheck className="w-5 h-5" /> },
    { key: 'payments', label: 'Fees', icon: <Wallet className="w-5 h-5" /> },
    { key: 'students', label: 'Students', icon: <Users className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-app flex flex-col max-w-lg md:max-w-none mx-auto shadow-xl shadow-slate-200/60 md:shadow-none dark:shadow-none">
      {/* Sticky Header: black brand bar with logo + red accent line */}
      <header className="sticky top-0 z-30 bg-neutral-950 text-white safe-top shadow-lg shadow-black/20">
        <div className="flex items-center justify-between gap-3 px-4 md:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo-white.png" alt="The Maths Class logo" className="h-10 w-auto shrink-0" />
            <div className="min-w-0">
              <h1 className="text-[17px] font-extrabold leading-tight tracking-tight truncate">
                The Maths Class
              </h1>
              <p className="text-[11px] font-medium leading-tight text-white/60 truncate">
                <span className="text-red-500 font-semibold">#themathsclz</span> · Attendance Tracker
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            {isSupabaseConfigured && (
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign Out"
                aria-label="Sign out"
                className="h-9 w-9 flex items-center justify-center rounded-full border border-white/15 bg-white/10 hover:bg-white/20 text-white transition active:scale-95"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        <div className="h-[3px] bg-gradient-to-r from-[#c8102e] via-[#e11d48] to-[#c8102e]" />
      </header>

      <div className="flex-1 md:flex">
      {/* Side navigation (iPad / larger screens) */}
      <aside className="hidden md:flex md:flex-col md:sticky md:top-[67px] md:self-start md:h-[calc(100dvh-67px)] md:w-24 lg:w-60 shrink-0 border-r border-slate-200 bg-surface px-3 py-5 gap-1.5">
        {navItems.map((item) => {
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNavigate(item.key)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col lg:flex-row items-center gap-1 lg:gap-3 px-2 lg:px-4 py-3 rounded-2xl text-[11px] lg:text-sm font-bold transition active:scale-95 ${
                active
                  ? 'bg-red-50 text-red-700'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </aside>

      <div className="flex-1 min-w-0">
      {/* Error Toast */}
      {store.error && (
        <div className="mx-4 md:mx-auto md:max-w-5xl mt-3 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
          <span>{store.error}</span>
          <button
            type="button"
            onClick={() => store.setError(null)}
            className="font-bold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 px-4 md:px-8 pt-4 md:pt-6 pb-28 md:pb-10 md:max-w-5xl md:mx-auto">
        {store.loading ? (
          <div className="py-20 flex flex-col items-center gap-3 text-sm font-semibold text-slate-500">
            <span className="h-8 w-8 rounded-full border-[3px] border-slate-200 border-t-red-600 animate-spin" />
            Syncing class data...
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && incomeTown && (
              <IncomeView
                town={incomeTown}
                classes={store.classes}
                students={store.students}
                attendance={store.attendance}
                payments={store.payments}
                savings={store.savings}
                onAddSaving={store.addSaving}
                onRemoveSaving={store.removeSaving}
                onBack={() => setIncomeTown(null)}
                backLabel={savingsOpen ? 'Back to Total Savings' : 'Back to Home'}
                onOpenFees={(classId, month) =>
                  handleJumpToClass(incomeTown, classId, 'payments', month)
                }
              />
            )}

            {activeTab === 'dashboard' && !incomeTown && savingsOpen && (
              <SavingsView
                savings={store.savings}
                onBack={() => setSavingsOpen(false)}
                onOpenSection={setIncomeTown}
              />
            )}

            {activeTab === 'dashboard' && !incomeTown && !savingsOpen && (
              <DashboardView
                classes={store.classes}
                students={store.students}
                attendance={store.attendance}
                payments={store.payments}
                cancelled={store.cancelled}
                onJumpToClass={handleJumpToClass}
                savings={store.savings}
                onOpenIncome={setIncomeTown}
                onOpenSavings={() => setSavingsOpen(true)}
                onLoadSamples={store.loadSampleStudents}
                schedule={schedule}
                onOpenCalendarSettings={() => setCalendarOpen(true)}
                onAddClass={openNewClass}
              />
            )}

            {activeTab === 'attendance' && (
              <AttendanceView
                classes={store.classes}
                students={store.students}
                attendance={store.attendance}
                payments={store.payments}
                selectedTown={selectedTown}
                onSelectTown={setSelectedTown}
                selectedClassId={selectedClassId}
                onSelectClassId={setSelectedClassId}
                onMarkAttendance={store.markAttendance}
                onClearAttendance={store.clearAttendance}
                onRecordPayment={store.recordPayment}
                schedule={schedule}
                onOpenCalendarSettings={() => setCalendarOpen(true)}
                onAddClass={openNewClass}
                onEditClass={(classId) => setClassEditor({ classId })}
                onRemovePayment={store.removePayment}
                cancelled={store.cancelled}
                onCancelClass={store.cancelClass}
                onRestoreClass={store.restoreClass}
                keepSelection={keepSelection}
              />
            )}

            {activeTab === 'payments' && (
              <PaymentsView
                initialMonth={feesMonth}
                classes={store.classes}
                students={store.students}
                payments={store.payments}
                selectedTown={selectedTown}
                onSelectTown={setSelectedTown}
                selectedClassId={selectedClassId}
                onSelectClassId={setSelectedClassId}
                onRecordPayment={store.recordPayment}
                onRemovePayment={store.removePayment}
                attendance={store.attendance}
                onAddClass={openNewClass}
                onEditClass={(classId) => setClassEditor({ classId })}
              />
            )}

            {activeTab === 'students' && (
              <StudentsView
                classes={store.classes}
                students={store.students}
                selectedTown={selectedTown}
                onSelectTown={setSelectedTown}
                selectedClassId={selectedClassId}
                onSelectClassId={setSelectedClassId}
                onAddStudent={store.addStudent}
                onEnrolStudents={store.enrolStudents}
                onJoinStudents={store.joinStudents}
                onUpdateStudent={store.updateStudent}
                onDeleteStudent={store.deleteStudent}
                onUpdateClassFee={store.updateClassFee}
                onRenameClass={(classId, name) => store.updateClass(classId, { name })}
                onUpdateClassGroupLink={(classId, link) =>
                  store.updateClass(classId, { whatsapp_group_link: link })
                }
                onAddClass={openNewClass}
                onEditClass={(classId) => setClassEditor({ classId })}
              />
            )}
          </>
        )}
      </main>
      </div>
      </div>

      {calendarOpen && (
        <CalendarSettingsModal
          schedule={schedule}
          classes={store.classes}
          onClose={() => setCalendarOpen(false)}
          onCreateClassFromTitle={(title) => setClassEditor({ town: 'Private', presetName: title, linkTitle: title })}
        />
      )}

      {classEditor && (
        <ClassModal
          town={editingClass?.town ?? classEditor.town ?? 'Private'}
          classes={store.classes}
          existing={editingClass}
          presetName={classEditor.presetName}
          onSave={handleSaveClass}
          onDelete={async (cls) => {
            await store.deleteClass(cls.id);
            const others = store.classes.filter((c) => c.id !== cls.id);
            const fallback = others.find((c) => c.town === cls.town) ?? others[0];
            if (fallback) {
              setSelectedTown(fallback.town);
              setSelectedClassId(fallback.id);
            }
          }}
          onClose={() => setClassEditor(null)}
        />
      )}

      {/* Fixed Bottom Tab Bar (iPhone-friendly) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 max-w-lg mx-auto bg-surface/95 backdrop-blur-md border-t border-slate-200 safe-bottom">
        <div className="grid grid-cols-4 gap-1 px-2 py-2">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavigate(item.key)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center min-h-[52px] rounded-2xl transition active:scale-95 ${
                  active
                    ? 'bg-red-50 text-red-700'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.icon}
                <span className="text-[11px] font-bold mt-0.5">{item.label}</span>
                {active && <span className="mt-0.5 h-1 w-1 rounded-full bg-red-600" />}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
