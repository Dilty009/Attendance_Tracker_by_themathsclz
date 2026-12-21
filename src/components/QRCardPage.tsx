import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { downloadQrCard, QrCard, renderQrCard } from '../utils/qrCard';

/** Public page opened from the WhatsApp message: shows one student's QR card, no sign-in. */
export const QRCardPage: React.FC<{ card: QrCard }> = ({ card }) => {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let cancelled = false;
    renderQrCard(card).then((url) => {
      if (!cancelled) setDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [card]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-5 bg-gradient-to-b from-neutral-950 via-neutral-900 to-red-950 px-5 py-8 safe-top safe-bottom">
      {dataUrl && (
        <>
          <img
            src={dataUrl}
            alt={`QR card of ${card.name}`}
            className="w-full max-w-[340px] rounded-3xl shadow-2xl"
          />
          <button
            type="button"
            onClick={() => downloadQrCard(card, dataUrl)}
            className="w-full max-w-[340px] flex items-center justify-center gap-2 py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-md transition"
          >
            <Download className="w-4 h-4" />
            QR එක save කරගන්න
          </button>
          <p className="max-w-[340px] text-center text-xs text-neutral-300">
            Save වෙන්නේ නැත්නම් screenshot එකක් ගන්න. පන්තියට එන විට මේ QR එක පෙන්වන්න.
          </p>
        </>
      )}
    </div>
  );
};
