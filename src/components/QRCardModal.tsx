import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Share2, X } from 'lucide-react';
import { ClassGroup, Student } from '../types';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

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

      const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const RED = '#dc2626';
      const BLACK = '#0a0a0a';

      // White card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Black brand header
      ctx.fillStyle = BLACK;
      ctx.fillRect(0, 0, width, 170);
      // Red accent stripe
      ctx.fillStyle = RED;
      ctx.fillRect(0, 170, width, 10);

      // Logo (white version) on the header
      const logo = await loadImage('/logo-white.png').catch(() => null);
      if (cancelled) return;
      const logoH = 110;
      if (logo) {
        const logoW = (logo.width / logo.height) * logoH;
        ctx.drawImage(logo, 40, 30, logoW, logoH);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 40px ${font}`;
      ctx.fillText('THE MATHS CLASS', 140, 84);
      ctx.fillStyle = RED;
      ctx.font = `700 24px ${font}`;
      ctx.fillText('#themathsclz', 140, 122);

      // Class line
      ctx.textAlign = 'center';
      ctx.fillStyle = '#525252';
      ctx.font = `600 24px ${font}`;
      ctx.fillText(
        `${classGroup.town} • Grade ${classGroup.grade} ${classGroup.subject}`,
        width / 2,
        228
      );

      // Generate QR into offscreen canvas
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, student.student_code, {
        width: 360,
        margin: 1,
        color: {
          dark: BLACK,
          light: '#ffffff',
        },
      });

      if (cancelled) return;

      // QR inside a thin red frame
      const qrX = (width - 360) / 2;
      const qrY = 256;
      ctx.strokeStyle = RED;
      ctx.lineWidth = 4;
      roundRect(ctx, qrX - 16, qrY - 16, 392, 392, 24);
      ctx.stroke();
      ctx.drawImage(qrCanvas, qrX, qrY, 360, 360);

      // Student Name
      ctx.fillStyle = BLACK;
      ctx.font = `800 38px ${font}`;
      ctx.fillText(student.name, width / 2, 700, width - 60);

      // Student Code pill
      ctx.fillStyle = '#fef2f2';
      roundRect(ctx, width / 2 - 140, 722, 280, 52, 26);
      ctx.fill();
      ctx.fillStyle = RED;
      ctx.font = `bold 28px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(student.student_code, width / 2, 758);

      // Black footer
      ctx.fillStyle = BLACK;
      ctx.fillRect(0, height - 48, width, 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 19px ${font}`;
      ctx.fillText('CLASS ATTENDANCE ID  •  Show this QR when you arrive', width / 2, height - 17);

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
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-surface rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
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

        <div className="p-4 grid grid-cols-2 gap-2.5 bg-surface border-t border-slate-100">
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
