import { useState } from 'react';
import { AlertTriangle, Loader2, ZoomIn } from 'lucide-react';

const ICONS = { loading: Loader2, error: AlertTriangle, hint: ZoomIn };

/** A short line of guidance at the bottom of the map. Fades out when there is nothing to say. */
export default function StatusPill({ message, tone = 'hint' }) {
  // Keep the last message on screen while the pill fades out.
  const [shown, setShown] = useState({ message, tone });
  if (message && (message !== shown.message || tone !== shown.tone)) setShown({ message, tone });
  const Icon = ICONS[shown.tone] ?? ZoomIn;

  return (
    <p className="status" role="status" data-tone={shown.tone} data-visible={message ? true : undefined}>
      {shown.message && <Icon size={15} strokeWidth={2} aria-hidden="true" className="status-icon" />}
      {shown.message}
    </p>
  );
}
