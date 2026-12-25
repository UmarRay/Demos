export const PERMISSIONS = [
  'sales', // customers, appointments and quotes the person owns
  'sales.all', // the same for the whole company
  'costs', // cost and margin
  'orders', // production board and factory sheets
  'catalog', // products, prices, suppliers
  'reports',
  'admin', // users, settings, activity log
] as const
export type Permission = (typeof PERMISSIONS)[number]

export const ROLES = {
  owner: ['sales', 'sales.all', 'costs', 'orders', 'catalog', 'reports', 'admin'],
  manager: ['sales', 'sales.all', 'costs', 'orders', 'catalog', 'reports'],
  sales: ['sales'],
  workshop: ['orders'],
  platform: [], // runs the platform itself, belongs to no company
} satisfies Record<string, Permission[]>
export type Role = keyof typeof ROLES
export const can = (role: Role, p: Permission) => (ROLES[role] as Permission[]).includes(p)
