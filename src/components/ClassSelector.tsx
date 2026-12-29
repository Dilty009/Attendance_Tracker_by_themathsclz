import React from 'react';
import { Building2, Pencil, Plus, UsersRound } from 'lucide-react';
import { ClassGroup, Town } from '../types';
import { SECTIONS, SECTION_ORDER, isAddedInstituteClass, isPrivateClass } from '../utils/classes';

interface ClassSelectorProps {
  classes: ClassGroup[];
  selectedTown: Town;
  onSelectTown: (town: Town) => void;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  studentCounts?: Record<string, number>;
  /** Shows a "New class" button in every section. */
  onAddClass?: (town: Town) => void;
  /** Shows a rename / edit button next to the chosen class, if the teacher added it. */
  onEditClass?: (classId: string) => void;
}

export const ClassSelector: React.FC<ClassSelectorProps> = ({
  classes,
  selectedTown,
  onSelectTown,
  selectedClassId,
  onSelectClassId,
  studentCounts = {},
  onAddClass,
  onEditClass,
}) => {
  const townClasses = classes.filter((c) => c.town === selectedTown);
  const isPrivateSection = selectedTown === 'Private';

  const handleTownChange = (town: Town) => {
    onSelectTown(town);
    const firstInTown = classes.find((c) => c.town === town);
    if (firstInTown) onSelectClassId(firstInTown.id);
  };

  return (
    <div className="space-y-2.5">
      {/* Section switch: SIP College / Bright Way / Individual & Group */}
      <div className="grid grid-cols-3 gap-1 bg-slate-200/80 p-1 rounded-2xl md:max-w-xl">
        {SECTION_ORDER.map((town) => {
          const active = selectedTown === town;
          const section = SECTIONS[town];
          const Icon = town === 'Private' ? UsersRound : Building2;
          return (
            <button
              key={town}
              type="button"
              onClick={() => handleTownChange(town)}
              className={`flex flex-col items-center justify-center px-1 py-1.5 rounded-xl transition min-w-0 ${
                active ? 'bg-surface shadow-sm' : 'hover:bg-white/40 dark:hover:bg-white/5'
              }`}
            >
              <span
                className={`flex items-center gap-1 text-[13px] font-bold leading-tight max-w-full ${
                  active ? 'text-red-700' : 'text-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{town === 'Private' ? 'Individual' : section.title}</span>
              </span>
              <span className="text-[10px] font-medium text-slate-500 leading-tight truncate max-w-full">
                {town === 'Private' ? '& Group' : section.subtitle}
              </span>
            </button>
          );
        })}
      </div>

      {/* Class pills */}
      <div className="flex gap-2 overflow-x-auto md:flex-wrap md:overflow-visible no-scrollbar pb-1">
        {townClasses.map((cls) => {
          const active = cls.id === selectedClassId;
          const isAL = cls.subject === 'Combined Mathematics';
          const priv = isPrivateClass(cls);
          const count = studentCounts[cls.id] ?? 0;
          return (
            <React.Fragment key={cls.id}>
            <button
              type="button"
              onClick={() => onSelectClassId(cls.id)}
              className={`shrink-0 px-3.5 py-2 rounded-2xl border text-left transition active:scale-95 ${
                active
                  ? 'bg-contrast border-contrast text-on-contrast shadow-md shadow-black/15'
                  : 'bg-surface border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold max-w-[11rem] truncate">
                  {cls.name || `Gr ${cls.grade}`}
                </span>
                {count > 0 && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      active ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </div>
              <div
                className={`text-[10px] font-medium ${
                  active ? 'opacity-70' : isAL || priv ? 'text-red-600' : 'text-slate-400'
                }`}
              >
                {priv
                  ? `Rs. ${(cls.daily_fee ?? 0).toLocaleString()}/day`
                  : isAL
                    ? 'Combined Maths'
                    : 'Maths'}
              </div>
            </button>
            {(priv || isAddedInstituteClass(cls)) && active && onEditClass && (
              <button
                type="button"
                onClick={() => onEditClass(cls.id)}
                aria-label={`Rename or edit ${cls.name}`}
                title="Rename / edit class"
                className="shrink-0 self-stretch px-3 rounded-2xl border border-slate-200 bg-surface text-slate-600 hover:text-red-700 hover:border-red-300 flex items-center gap-1.5 text-xs font-bold transition active:scale-95"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            </React.Fragment>
          );
        })}

        {onAddClass && (
          <button
            type="button"
            onClick={() => onAddClass(selectedTown)}
            className="shrink-0 px-3.5 py-2 rounded-2xl border border-dashed border-slate-300 text-slate-600 hover:border-red-300 hover:text-red-700 flex items-center gap-1.5 text-sm font-bold transition active:scale-95"
          >
            <Plus className="w-4 h-4" />
            New class
          </button>
        )}
      </div>

      {isPrivateSection && townClasses.length === 0 && (
        <p className="text-xs text-slate-500 px-1">
          No individual or group classes yet. Tap <b>New class</b>, or link an event from your
          calendar.
        </p>
      )}
    </div>
  );
};
