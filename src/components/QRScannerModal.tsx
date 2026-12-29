import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CheckCircle2, CreditCard, Keyboard, X, AlertCircle } from 'lucide-react';
import { classShortLabel, isPrivateClass, isWaived } from '../utils/classes';
import { findByCode } from '../utils/people';
import { AttendanceRecord, ClassGroup, FeeType, PaymentRecord, Student } from '../types';

interface QRScannerModalProps {
  students: Student[];
  classes: ClassGroup[];
  payments: PaymentRecord[];
  attendance: AttendanceRecord[];
  selectedClassId: string;
  date: string;
  month: string;
  /** Payment key for a class on this date (month, or the day for Individual & Group). */
  paymentKeyFor: (cls: ClassGroup) => string;
  /** Fee to collect now for a student. */
  feeDueFor: (student: Student, cls: ClassGroup) => number;
  onMarkPresent: (student: Student) => Promise<void>;
  onQuickPay: (student: Student, cls: ClassGroup, amount: number, cardType: FeeType) => Promise<void>;
  onClose: () => void;
}

interface ScanFeedback {
  type: 'success' | 'error' | 'choose';
  message: string;
  /** The student's classes to pick from, when none of them is the open class. */
  options?: Array<{ student: Student; cls: ClassGroup }>;
  student?: Student;
  cls?: ClassGroup;
  isPaid?: boolean;
  /** The month was marked "no fee", but the student is here now. */
  waived?: boolean;
  expectedFee?: number;
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch {
    // ignore audio errors
  }
}

export const QRScannerModal: React.FC<QRScannerModalProps> = ({
  students,
  classes,
  payments,
  attendance,
  selectedClassId,
  date,
  month,
  paymentKeyFor,
  feeDueFor,
  onMarkPresent,
  onQuickPay,
  onClose,
}) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [showManual, setShowManual] = useState(false);

  const openClass = classes.find((c) => c.id === selectedClassId);

  const handleCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;

    const now = Date.now();
    if (lastScannedRef.current.code === code && now - lastScannedRef.current.time < 2800) {
      return;
    }
    lastScannedRef.current = { code, time: now };

    const enrolments = findByCode(code, students);
    if (enrolments.length === 0) {
      setFeedback({
        type: 'error',
        message: `Unknown QR code: "${code}"`,
      });
      return;
    }

    // One QR for all of a student's classes: the open class is the one being marked.
    const inOpenClass = enrolments.find((s) => s.class_id === selectedClassId);
    if (!inOpenClass && enrolments.length > 1) {
      setFeedback({
        type: 'choose',
        message: `Not in ${openClass ? classShortLabel(openClass) : 'this class'}. Mark present in:`,
        student: enrolments[0],
        options: enrolments.flatMap((student) => {
          const cls = classes.find((c) => c.id === student.class_id);
          return cls ? [{ student, cls }] : [];
        }),
      });
      return;
    }
    await markPresent(inOpenClass ?? enrolments[0]);
  };

  const markPresent = async (student: Student) => {
    const cls = classes.find((c) => c.id === student.class_id);
    await onMarkPresent(student);
    playBeep();

    const key = cls ? paymentKeyFor(cls) : month;
    const paidRecord = payments.find((p) => p.student_id === student.id && p.month === key);
    const expectedFee = cls ? feeDueFor(student, cls) : 0;
    const waived = isWaived(paidRecord);
    const isPaid = (Boolean(paidRecord) && !waived) || student.fee_type === 'free';

    const classWarning =
      student.class_id !== selectedClassId && cls
        ? ` (Enrolled in ${classShortLabel(cls)})`
        : '';

    setFeedback({
      type: 'success',
      message: `Marked Present${classWarning}`,
      student,
      cls,
      isPaid,
      waived,
      expectedFee,
    });
  };

  useEffect(() => {
    const regionId = 'qr-reader-region';
    let mounted = true;
    const qr = new Html5Qrcode(regionId);
    scannerRef.current = qr;

    qr.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 230, height: 230 } },
      (decodedText) => {
        if (mounted) handleCode(decodedText);
      },
      () => {
        // ignore per-frame decode errors
      }
    ).catch((err) => {
      if (mounted) {
        setCameraError(
          typeof err === 'string'
            ? err
            : 'Camera access unavailable. Make sure you are on HTTPS and allowed camera access in Safari.'
        );
      }
    });

    return () => {
      mounted = false;
      // stop() throws when the camera never started (e.g. permission denied).
      if (scannerRef.current?.isScanning) {
        scannerRef.current
          .stop()
          .then(() => scannerRef.current?.clear())
          .catch(() => {
            // ignore cleanup errors
          });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleCode(manualCode);
    setManualCode('');
  };

  const handleQuickPayClick = async () => {
    if (!feedback?.student || !feedback.cls) return;
    const amount = feedback.expectedFee ?? 0;
    await onQuickPay(feedback.student, feedback.cls, amount, feedback.student.fee_type);
    setFeedback((prev) => (prev ? { ...prev, isPaid: true } : null));
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950/95 backdrop-blur-xs flex flex-col justify-between safe-top safe-bottom">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-5 py-4 text-white">
        <div className="flex items-center gap-2.5">
          <Camera className="w-5 h-5 text-blue-400" />
          <div>
            <h3 className="font-bold text-base leading-tight">QR Attendance Scanner</h3>
            <p className="text-xs text-neutral-400">
              {openClass ? `${classShortLabel(openClass)} · ` : ''}
              {date}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Camera Viewport */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center [justify-content:safe_center] px-5">
        <div className="w-full max-w-sm shrink-0 rounded-3xl overflow-hidden bg-black border-2 border-white/15 shadow-2xl relative">
          <div id="qr-reader-region" className="w-full min-h-[290px]" />
          {cameraError && (
            <div className="p-5 text-center text-white space-y-2">
              <AlertCircle className="w-9 h-9 text-amber-400 mx-auto" />
              <p className="text-sm font-semibold">Camera Not Ready</p>
              <p className="text-xs text-neutral-300">{cameraError}</p>
            </div>
          )}
        </div>

        {/* Last Scan Result Banner, above the camera so it is never cut off on a small screen */}
        {feedback && (
          <div
            className={`order-first mb-4 w-full max-w-sm shrink-0 rounded-2xl p-4 shadow-lg border ${
              feedback.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/50 text-white'
                : feedback.type === 'choose'
                ? 'bg-neutral-900 border-amber-400/50 text-white'
                : 'bg-red-950/90 border-red-500/50 text-white'
            }`}
          >
            <div className="flex items-start gap-3">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle
                  className={`w-6 h-6 shrink-0 mt-0.5 ${feedback.type === 'choose' ? 'text-amber-400' : 'text-red-400'}`}
                />
              )}
              <div className="flex-1 min-w-0">
                {feedback.student ? (
                  <>
                    <div className="font-bold text-base truncate">{feedback.student.name}</div>
                    <div className="text-xs text-white/80 mt-0.5">{feedback.message}</div>
                    {feedback.options ? (
                      <div className="mt-2.5 space-y-2">
                        {feedback.options.map((o) => (
                          <button
                            key={o.student.id}
                            type="button"
                            onClick={() => markPresent(o.student)}
                            className="w-full min-h-11 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-bold text-left active:scale-95 transition"
                          >
                            {classShortLabel(o.cls)}
                          </button>
                        ))}
                      </div>
                    ) : (
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      {feedback.isPaid ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                          {feedback.cls && isPrivateClass(feedback.cls) ? "Today's fee" : `${month} Fee`}: PAID ✓
                        </span>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-red-500/25 text-white/80 border border-red-400/40">
                            {feedback.cls && isPrivateClass(feedback.cls) ? "Today's fee" : `${month} Fee`}: {feedback.waived ? 'MARKED NO FEE' : 'UNPAID'} (Rs. {feedback.expectedFee?.toLocaleString()})
                          </span>
                          <button
                            type="button"
                            onClick={handleQuickPayClick}
                            className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-400 text-neutral-950 active:scale-95 transition"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            Mark Paid
                          </button>
                        </>
                      )}
                    </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm font-medium">{feedback.message}</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Manual Code Entry Fallback */}
      <div className="px-5 pb-6 pt-3">
        {showManual ? (
          <form onSubmit={handleManualSubmit} className="max-w-sm mx-auto flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Enter code (e.g. JE10-001)"
              className="flex-1 px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-neutral-400 text-sm uppercase outline-none focus:border-blue-400"
            />
            <button
              type="submit"
              className="px-4 py-3 rounded-xl bg-blue-600 text-white font-semibold text-sm"
            >
              Mark
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowManual(true)}
            className="mx-auto flex items-center gap-2 text-xs font-medium text-neutral-300 hover:text-white py-2 px-4 rounded-xl bg-white/10"
          >
            <Keyboard className="w-4 h-4" />
            <span>Type Student Code Manually</span>
          </button>
        )}
      </div>
    </div>
  );
};
