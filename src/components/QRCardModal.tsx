import React, { useEffect, useMemo, useState } from 'react';
import { Download, MessageCircle, Share2, X } from 'lucide-react';
import { ClassGroup, Student } from '../types';
import { classDescriptorSi } from '../utils/classes';
import { downloadQrCard, qrCardFor, qrCardUrl, renderQrCard } from '../utils/qrCard';
import { buildQrCardMessage, openWhatsApp, studentPhone } from '../utils/whatsapp';

interface QRCardModalProps {
  student: Student;
  classGroup: ClassGroup;
  onClose: () => void;
}

export const QRCardModal: React.FC<QRCardModalProps> = ({ student, classGroup, onClose }) => {
  const card = useMemo(() => qrCardFor(student, classGroup), [student, classGroup]);
  const [dataUrl, setDataUrl] = useState<string>('');
  const phone = studentPhone(student);
  const toParent = !student.student_whatsapp?.trim();

  useEffect(() => {
    let cancelled = false;
    renderQrCard(card).then((url) => {
      if (!cancelled) setDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [card]);

  const handleDownload = () => {
    if (dataUrl) downloadQrCard(card, dataUrl);
  };

  const handleSend = () => {
    openWhatsApp(phone, buildQrCardMessage(student, classGroup, qrCardUrl(card)));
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
          text: `${student.name} (${classDescriptorSi(classGroup)}) - පන්ති පැමිණීමේ QR කාඩ්පත.`,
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
          {dataUrl && (
            <img
              src={dataUrl}
              alt={`QR card of ${student.name}`}
              className="w-full max-w-[270px] rounded-2xl shadow-md border border-slate-200"
            />
          )}
        </div>

        <div className="p-4 grid grid-cols-2 gap-2.5 bg-surface border-t border-slate-100">
          {phone ? (
            <button
              type="button"
              onClick={handleSend}
              className="col-span-2 flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{toParent ? 'Send QR to parent' : 'Send QR to student'}</span>
            </button>
          ) : (
            <p className="col-span-2 text-xs text-slate-500 text-center">
              No phone number saved. Edit the student to add one, or share the image.
            </p>
          )}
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
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Image</span>
          </button>
        </div>
      </div>
    </div>
  );
};
