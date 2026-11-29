import { useState } from 'react';

/** A short line of guidance at the bottom of the map. Fades out when there is nothing to say. */
export default function StatusPill({ message }) {
  // Keep the last message on screen while the pill fades out.
  const [shown, setShown] = useState(message);
  if (message && message !== shown) setShown(message);

  return (
    <p className="status" role="status" data-visible={message ? true : undefined}>
      {shown}
    </p>
  );
}
