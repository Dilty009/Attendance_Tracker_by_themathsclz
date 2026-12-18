import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Share2, X } from 'lucide-react';
import { ClassGroup, Student } from '../types';

interface QRCardModalProps {
  student: Student;
  classGroup: ClassGroup;
  onClose: () => void;
}

export const QRCardModal: React.FC<QRCardModalProps> = ({ student, classGroup, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const drawCard = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = 640;
      const height = 840;
      canvas.width = width;
      canvas.height = height;

      // White card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Top header banner
      const grad = ctx.createLinearGradient(0, 0, width, 180);
      grad.addColorStop(0, classGroup.grade >= 12 ? '#4338ca' : '#1d4ed8');
      grad.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, 180);

      // Header text
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CLASS ATTENDANCE ID', width / 2, 76);

      ctx.fillStyle = '#bfdbfe';
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `${classGroup.town} • Grade ${classGroup.grade} ${classGroup.subject}`,
        width / 2,
        124
      );

      // Generate QR into offscreen canvas
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, student.student_code, {
        width: 400,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      });

      if (cancelled) return;

      // Draw QR centered
      ctx.drawImage(qrCanvas, (width - 400) / 2, 220, 400, 400);

      // Student Name
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
      ctx.fillText(student.name, width / 2, 680);

      // Student Code pill
      ctx.fillStyle = '#eff6ff';
      ctx.fillRect(width / 2 - 140, 706, 280, 56);
      ctx.fillStyle = '#1d4ed8';
      ctx.font = 'bold 30px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(student.student_code, width / 2, 744);

      // Footer
      ctx.fillStyle = '#64748b';
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('Show this QR code when arriving at class', width / 2, 804);

      setDataUrl(canvas.toDataURL('image/png'));
    };

    drawCard();
    return () => {
      cancelled = true;
    };
  }, [student, classGroup]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.download = `${student.student_code}-${student.name.replace(/\s+/g, '_')}.png`;
    link.href = dataUrl;
    link.click();
  };

  const handleShare = async () => {
    if (!dataUrl) return;
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `${student.student_code}-QR.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `${student.name} - Class QR Card`,
          text: `${student.name} (${classGroup.town_si} ${classGroup.grade} ශ්‍රේණිය ${classGroup.subject_si}) - පන්ති පැමිණීමේ QR කාඩ්පත.`,
          files: [file],
        });
        return;
      }
    } catch {
      // user cancelled or unsupported
    }
    handleDownload();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-slate-900">Student QR ID Card</h3>
            <p className="text-xs text-slate-500">{student.student_code}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center bg-slate-50">
          <canvas
            ref={canvasRef}
            className="w-full max-w-[270px] rounded-2xl shadow-md border border-slate-200"
          />
        </div>

        <div className="p-4 grid grid-cols-2 gap-2.5 bg-white border-t border-slate-100">
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition"
          >
            <Download className="w-4 h-4" />
            <span>Save Image</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm transition"
          >
            <Share2 className="w-4 h-4" />
            <span>Share QR</span>
          </button>
        </div>
      </div>
    </div>
  );
};
