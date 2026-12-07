export type Role = 'read' | 'write' | 'admin';

export const appRouteNames = ['launch', 'history', 'rehearsal', 'analytics'] as const;
export type AppRouteName = (typeof appRouteNames)[number];

export type DrawerItemKey =
  | 'launch'
  | 'history'
  | 'rehearsal'
  | 'analytics'
  | 'invite'
  | 'members'
  | 'request-access'
  | 'account'
  | 'leave';

export const roleLabels: Record<Role, string> = {
  read: 'Leitura',
  write: 'Escrita',
  admin: 'Admin',
};

export function roleLabel(role: Role): string {
  return roleLabels[role];
}

/** Members who can register, edit and mark performances. */
export function canWrite(role: Role | null | undefined): boolean {
  return role === 'write' || role === 'admin';
}

/** Members who manage invitations, members and the congregation itself. */
export function isAdmin(role: Role | null | undefined): boolean {
  return role === 'admin';
}

export function appRoute(name: AppRouteName): `/(app)/${AppRouteName}` {
  return `/(app)/${name}`;
}

/**
 * Accepts both the grouped href form (/(app)/launch) and the URL pathname the
 * app sees on web (/launch).
 */
export function appRouteName(pathname: string): AppRouteName | null {
  const name = pathname.replace(/^\/\(app\)/, '').replace(/^\//, '').replace(/\/$/, '');
  return (appRouteNames as readonly string[]).includes(name) ? (name as AppRouteName) : null;
}

export function isAppPath(pathname: string): boolean {
  return /^\/?\(app\)(\/|$)/.test(pathname) || appRouteName(pathname) !== null;
}

/** First screen for the member after auth + membership resolve. */
export function initialRoute(role: Role | null | undefined): string {
  if (!role) return '/';
  return role === 'read' ? appRoute('history') : appRoute('launch');
}

/**
 * Returns the redirect target when the role cannot open the path, or null when
 * access is allowed.
 */
export function resolveAccess(role: Role | null | undefined, pathname: string): string | null {
  if (!isAppPath(pathname)) return null;
  if (!role) return '/';
  if (role === 'read' && appRouteName(pathname) === 'launch') return appRoute('history');
  return null;
}

/** Drawer entries visible for the member role, in visual order. */
export function drawerItems(role: Role | null | undefined): DrawerItemKey[] {
  if (!role) return [];
  const items: DrawerItemKey[] = [];
  if (canWrite(role)) items.push('launch');
  items.push('history', 'rehearsal', 'analytics');
  if (isAdmin(role)) items.push('invite', 'members');
  else items.push('request-access');
  items.push('account', 'leave');
  return items;
}
