import React from 'react';
import { isWhatsAppGroupLink } from '../utils/whatsapp';

interface Props {
  value: string;
  onChange: (value: string) => void;
}

/** Input for a class's WhatsApp group invite link, with a short how-to. */
export const GroupLinkField: React.FC<Props> = ({ value, onChange }) => {
  const looksWrong = value.trim() !== '' && !isWhatsAppGroupLink(value);
  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
        WhatsApp group link
      </label>
      <input
        type="text"
        inputMode="url"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://chat.whatsapp.com/..."
        className={`w-full px-3.5 py-3 rounded-xl border bg-slate-50 focus:bg-surface outline-none text-sm ${
          looksWrong ? 'border-amber-400 focus:border-amber-500' : 'border-slate-200 focus:border-blue-500'
        }`}
      />
      <p className={`text-[11px] mt-1 ${looksWrong ? 'text-amber-700' : 'text-slate-500'}`}>
        {looksWrong
          ? 'This does not look like a group invite link. It should start with https://chat.whatsapp.com/'
          : 'In WhatsApp, open the group > group name > Invite via link > Copy link, then paste it here. New students get it in one tap.'}
      </p>
    </div>
  );
};
