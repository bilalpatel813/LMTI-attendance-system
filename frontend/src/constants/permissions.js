export const PERMISSIONS = {
  admin: [
    'dashboard.view',
    'student.view',
    'student.create',
    'student.edit',
    'student.delete',
    'student.export',
    'trade.view',
    'trade.create',
    'trade.edit',
    'trade.delete',
    'holiday.view',
    'holiday.create',
    'holiday.delete',
    'teacher.view',
    'teacher.create',
    'teacher.edit',
    'teacher.delete',
    'request.view',
    'profile.edit'
  ],
  principal: [
    'dashboard.view',
    'student.view',
    'student.export',
    'trade.view',
    'holiday.view',
    'teacher.view',
    'teacher.create',
    'teacher.edit',
    'teacher.delete',
    'request.view',
    'request.approve',
    'request.reject',
    'profile.edit'
  ],
  teacher: [
    'dashboard.view',
    'student.view',
    'student.export',
    'trade.view',
    'holiday.view',
    'request.create',
    'request.view',
    'profile.edit'
  ],
  student: ['dashboard.view', 'student.viewOwn', 'trade.view', 'holiday.view', 'profile.edit']
};

export const canDo = (role, permission) =>
  !!role && (PERMISSIONS[role] || []).includes(permission);
