/**
 * The scorekeeper page has no site header, banner or footer: the match timer
 * fills the whole screen, often on a projector.
 */
export default function ScorekeeperLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="club flex-1">
      {children}
    </main>
  );
}
