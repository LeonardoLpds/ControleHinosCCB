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

type RolePredicate = (role: Role | null | undefined) => boolean;

/** The role rules every capability derives from. */
const roleRules = {
  write: (role: Role | null | undefined): boolean => role === 'write' || role === 'admin',
  admin: (role: Role | null | undefined): boolean => role === 'admin',
} satisfies Record<string, RolePredicate>;

/**
 * Single source for the permissions the UI gates: one name per capability,
 * each pointing at the role rule that allows it (ADR 0005).
 */
export const capabilities = {
  canWrite: roleRules.write,
  canRemovePerformance: roleRules.write,
  canMarkForRehearsal: roleRules.write,
  canRemoveService: roleRules.admin,
  canManageMembers: roleRules.admin,
} satisfies Record<string, RolePredicate>;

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
  if (capabilities.canWrite(role)) items.push('launch');
  items.push('history', 'rehearsal', 'analytics');
  if (capabilities.canManageMembers(role)) items.push('invite', 'members');
  else items.push('request-access');
  items.push('account', 'leave');
  return items;
}
