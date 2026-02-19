export type Role = 'operator' | 'node';

export interface RolePermissions {
  canChat: boolean;
  canManageConfig: boolean;
  canManageAgents: boolean;
  canManageCron: boolean;
  canManageDevices: boolean;
  canExecuteTools: boolean;
  canViewLogs: boolean;
}

const ROLE_PERMISSIONS: Record<Role, RolePermissions> = {
  operator: {
    canChat: true,
    canManageConfig: true,
    canManageAgents: true,
    canManageCron: true,
    canManageDevices: true,
    canExecuteTools: true,
    canViewLogs: true,
  },
  node: {
    canChat: true,
    canManageConfig: false,
    canManageAgents: false,
    canManageCron: false,
    canManageDevices: false,
    canExecuteTools: false,
    canViewLogs: false,
  },
};

export function getPermissions(role: Role): RolePermissions {
  return ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.node;
}

export function hasPermission(role: Role, permission: keyof RolePermissions): boolean {
  return getPermissions(role)[permission];
}
