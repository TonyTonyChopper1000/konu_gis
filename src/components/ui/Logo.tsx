/** The KONU wordmark, traced from the supplied logo. The door in the N opens on hover. */
export function Logo({ className = 'h-6' }: { className?: string }) {
  return (
    <svg viewBox="22 34 1142 264" className={className} role="img" aria-label="KONU" fill="var(--logo)">
      <path d="M24 35h74v98L210 36l48 52-82 78 82 77-48 53-112-94v95H24z" />
      <path fillRule="evenodd" d="M434 35c78 0 139 58 139 131s-61 132-139 132-139-59-139-132S356 35 434 35zm0 72c-36 0-63 25-63 59s27 58 63 58 63-24 63-58-27-59-63-59z" />
      <path d="M609 35h258v262h-79V96l-100 14v187h-79z" /><circle cx="762" cy="201" r="11" />
      <path d="M906 35h77v130c0 31 21 52 51 52s50-21 50-52V35h78v130c0 77-52 132-128 132S906 242 906 165z" />
    </svg>
  );
}
export const Door = () => <span className="door" aria-hidden="true"><i /></span>;
