/** Re-mounted on every navigation inside the site, so each page eases in like a native screen. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
