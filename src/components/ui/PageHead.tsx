import { Logo } from './Logo';
/** Header for pages opened from a link, without the search underneath. */
export const PageHead = () => <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-page px-4 lg:px-8"><a href="/search" className="group flex h-11 items-center" aria-label="KONU home"><Logo className="h-5" /></a><a href="/search" className="btn btn-plain">Search on the map</a></header>;
