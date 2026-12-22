import React, { useEffect, useState } from 'react';
import { Download, MessageCircle, Share2, X } from 'lucide-react';
import { Student } from '../types';
import { Receipt, renderReceipt } from '../utils/receipt';
import { openWhatsAppChat, parentPhone } from '../utils/whatsapp';

interface ReceiptModalProps {
  student: Student;
  receipt: Receipt;
  onClose: () => void;
}

/**
 * Shows a fee receipt and sends it as an image. A WhatsApp link can open the right chat but
 * can't carry an image, so the receipt is copied first and pasted in the chat. The share
 * sheet attaches the image itself, but there the contact is picked by hand.
 */
export const ReceiptModal: React.FC<ReceiptModalProps> = ({ student, receipt, onClose }) => {
  // Drawn before any tap: iPhone only allows copying and sharing directly after one.
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [message, setMessage] = useState('');
  const phone = parentPhone(student);
  const toStudent = !student.parent_whatsapp.trim();

  useEffect(() => {
    let cancelled = false;
    let url = '';
    renderReceipt(receipt)
      .then((file) => {
        if (cancelled) return;
        url = URL.createObjectURL(file);
        setImage({ file, url });
      })
      .catch(() => {
        if (!cancelled) setMessage('The receipt image could not be created. Close this and try again.');
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [receipt]);

  const handleCopyAndOpen = async () => {
    if (!image) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image.file })]);
    } catch {
      setMessage('This device did not allow copying the image. Use Share Image instead.');
      return;
    }
    setMessage('Receipt copied. Hold the message box in the chat, tap Paste, then send.');
    openWhatsAppChat(phone);
  };

  const handleDownload = () => {
    if (!image) return;
    const link = document.createElement('a');
    link.download = image.file.name;
    link.href = image.url;
    link.click();
  };

  const handleShare = async () => {
    if (!image) return;
    // Only the file: with text added, some apps on iPhone drop the image or the text.
    const data = { files: [image.file] };
    if (!navigator.canShare?.(data)) {
      handleDownload();
      return;
    }
    try {
      await navigator.share(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return; // closed by the user
      setMessage('Sharing did not work. Use Save Image instead.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm max-h-full flex flex-col bg-surface rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900">Payment Receipt</h3>
            <p className="text-xs text-slate-500 truncate">
              {student.name} · Rs. {receipt.amount.toLocaleString()}
            </p>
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

        <div className="p-5 flex-1 min-h-0 overflow-y-auto bg-slate-50">
          {image && (
            <img
              src={image.url}
              alt={`Payment receipt of ${student.name}`}
              className="w-full max-w-[270px] mx-auto rounded-2xl shadow-md border border-slate-200"
            />
          )}
        </div>

        <div className="p-4 grid grid-cols-2 gap-2.5 bg-surface border-t border-slate-100">
          {phone && (
            <button
              type="button"
              onClick={handleCopyAndOpen}
              disabled={!image}
              className="col-span-2 flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm transition disabled:opacity-50"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{toStudent ? "Copy & open student's chat" : "Copy & open parent's chat"}</span>
            </button>
          )}
          <p role="status" className="col-span-2 text-xs text-slate-500 text-center">
            {message ||
              (phone
                ? 'This copies the receipt. In the chat, hold the message box, tap Paste and send.'
                : 'No phone number saved. Edit the student to add one, or share the image.')}
          </p>
          <button
            type="button"
            onClick={handleShare}
            disabled={!image}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Image</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!image}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Save Image</span>
          </button>
        </div>
      </div>
    </div>
  );
};
