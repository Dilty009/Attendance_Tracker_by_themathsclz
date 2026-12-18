import React from 'react';
import { MapPin } from 'lucide-react';
import { ClassGroup, Town } from '../types';

interface ClassSelectorProps {
  classes: ClassGroup[];
  selectedTown: Town;
  onSelectTown: (town: Town) => void;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  studentCounts?: Record<string, number>;
}

export const ClassSelector: React.FC<ClassSelectorProps> = ({
  classes,
  selectedTown,
  onSelectTown,
  selectedClassId,
  onSelectClassId,
  studentCounts = {},
}) => {
  const townClasses = classes.filter((c) => c.town === selectedTown);

  const handleTownChange = (town: Town) => {
    onSelectTown(town);
    const firstInTown = classes.find((c) => c.town === town);
    if (firstInTown) onSelectClassId(firstInTown.id);
  };

  return (
    <div className="space-y-2.5">
      {/* Town Segmented Control (iOS style) */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-200/80 p-1 rounded-2xl md:max-w-md">
        {(['Ja-Ela', 'Welipillewa'] as Town[]).map((town) => {
          const active = selectedTown === town;
          return (
            <button
              key={town}
              type="button"
              onClick={() => handleTownChange(town)}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                active
                  ? 'bg-surface text-red-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{town}</span>
            </button>
          );
        })}
      </div>

      {/* Horizontal Grade Pills */}
      <div className="flex gap-2 overflow-x-auto md:flex-wrap md:overflow-visible no-scrollbar pb-1">
        {townClasses.map((cls) => {
          const active = cls.id === selectedClassId;
          const isAL = cls.grade >= 12;
          const count = studentCounts[cls.id] ?? 0;
          return (
            <button
              key={cls.id}
              type="button"
              onClick={() => onSelectClassId(cls.id)}
              className={`shrink-0 px-3.5 py-2 rounded-2xl border text-left transition active:scale-95 ${
                active
                  ? isAL
                    ? 'bg-contrast border-contrast text-on-contrast shadow-md shadow-black/15'
                    : 'bg-contrast border-contrast text-on-contrast shadow-md shadow-black/15'
                  : 'bg-surface border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold">Gr {cls.grade}</span>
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
                  active ? 'opacity-70' : isAL ? 'text-red-600' : 'text-slate-400'
                }`}
              >
                {isAL ? 'Combined Maths' : 'Maths'}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
