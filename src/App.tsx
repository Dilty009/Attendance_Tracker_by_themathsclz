import React, { useEffect, useState } from 'react';
import {
  CalendarCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Users,
  Wallet,
} from 'lucide-react';
import { AttendanceView } from './components/AttendanceView';
import { DashboardView } from './components/DashboardView';
import { LoginScreen } from './components/LoginScreen';
import { PaymentsView } from './components/PaymentsView';
import { StudentsView } from './components/StudentsView';
import { useClassStore } from './hooks/useClassStore';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { TabKey, Town } from './types';

export function App() {
  const [authChecked, setAuthChecked] = useState(!isSupabaseConfigured);
  const [isAuthenticated, setIsAuthenticated] = useState(!isSupabaseConfigured);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [selectedTown, setSelectedTown] = useState<Town>('Ja-Ela');
  const [selectedClassId, setSelectedClassId] = useState<string>('ja-ela-g10');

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

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  const handleJumpToClass = (town: Town, classId: string, tab: TabKey) => {
    setSelectedTown(town);
    setSelectedClassId(classId);
    setActiveTab(tab);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-sm font-semibold text-slate-500">Loading...</div>
      </div>
    );
  }

  if (isSupabaseConfigured && !isAuthenticated) {
    return <LoginScreen onLoginSuccess={() => setIsAuthenticated(true)} />;
  }

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'dashboard', label: 'Home', icon: <LayoutDashboard className="w-5 h-5" /> },
    { key: 'attendance', label: 'Attendance', icon: <CalendarCheck className="w-5 h-5" /> },
    { key: 'payments', label: 'Fees', icon: <Wallet className="w-5 h-5" /> },
    { key: 'students', label: 'Students', icon: <Users className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col max-w-lg mx-auto shadow-xl shadow-slate-200/60">
      {/* Sticky iOS-style Header */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-blue-900 to-indigo-900 text-white px-4 py-3.5 safe-top shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight">Maths Class Tracker</h1>
              <p className="text-[11px] text-blue-200 leading-tight">
                Ja-Ela & Welipillewa
              </p>
            </div>
          </div>

          {isSupabaseConfigured && (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Error Toast */}
      {store.error && (
        <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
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
      <main className="flex-1 px-4 pt-4 pb-24">
        {store.loading ? (
          <div className="py-16 text-center text-sm font-semibold text-slate-500">
            Syncing class data...
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <DashboardView
                classes={store.classes}
                students={store.students}
                attendance={store.attendance}
                payments={store.payments}
                onJumpToClass={handleJumpToClass}
                onLoadSamples={store.loadSampleStudents}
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
              />
            )}

            {activeTab === 'payments' && (
              <PaymentsView
                classes={store.classes}
                students={store.students}
                payments={store.payments}
                selectedTown={selectedTown}
                onSelectTown={setSelectedTown}
                selectedClassId={selectedClassId}
                onSelectClassId={setSelectedClassId}
                onRecordPayment={store.recordPayment}
                onRemovePayment={store.removePayment}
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
                onUpdateStudent={store.updateStudent}
                onDeleteStudent={store.deleteStudent}
                onUpdateClassFee={store.updateClassFee}
              />
            )}
          </>
        )}
      </main>

      {/* Fixed Bottom Tab Bar (iPhone-friendly) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 max-w-lg mx-auto bg-white/95 backdrop-blur-md border-t border-slate-200 safe-bottom">
        <div className="grid grid-cols-4 px-2 py-1.5">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
                  active ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <div className={active ? 'scale-105 transition' : ''}>{item.icon}</div>
                <span className="text-[11px] font-semibold mt-0.5">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
