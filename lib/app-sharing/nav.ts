/** Client-safe nav helpers for the "Shared with me" sidebar entry. */
export const SHARED_WITH_ME_HREF = "/shared";

export function isSharedWithMePath(pathname: string): boolean {
  return (
    pathname === SHARED_WITH_ME_HREF ||
    pathname.startsWith(`${SHARED_WITH_ME_HREF}/`)
  );
}
