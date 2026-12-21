import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, ShieldCheck, Users, BookOpen, ScrollText } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useToast } from '../hooks/useToast';
import { StatusBadge } from '../components/UI';

export function AdminPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState<'users' | 'courses' | 'audit'>('users');
  const [search, setSearch] = useState('');

  const { data: usersData } = useQuery({
    queryKey: ['admin-users', search],
    queryFn: () => apiRequest(`/admin/users${search ? `?search=${encodeURIComponent(search)}` : ''}`),
    enabled: tab === 'users',
  });

  const { data: coursesData } = useQuery({
    queryKey: ['admin-courses'],
    queryFn: () => apiRequest('/admin/courses'),
    enabled: tab === 'courses',
  });

  const { data: auditData } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () => apiRequest('/admin/audit-logs'),
    enabled: tab === 'audit',
  });

  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      apiRequest(`/admin/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),
    onSuccess: () => {
      toast('User role updated', 'success');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed', 'error'),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiRequest(`/admin/users/${id}/active`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
    onSuccess: () => {
      toast('User status updated', 'success');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed', 'error'),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-brand-600" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Admin Console</h1>
          <p className="text-sm text-slate-500">Manage users, roles, platform courses, and security audit logs.</p>
        </div>
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800 pb-px">
        {([
          { id: 'users', label: 'Users', icon: <Users className="h-4 w-4" /> },
          { id: 'courses', label: 'All Courses', icon: <BookOpen className="h-4 w-4" /> },
          { id: 'audit', label: 'Audit Log', icon: <ScrollText className="h-4 w-4" /> },
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition ${
              tab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-slate-500'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <div className="card space-y-4">
          <div className="relative max-w-sm">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
            <input className="input pl-9" placeholder="Search users by name or email..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(usersData?.users ?? []).map((u: any) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4 font-medium">{u.name}</td>
                    <td className="py-2.5 pr-4 text-slate-500">{u.email}</td>
                    <td className="py-2.5 pr-4">
                      <select
                        className="input py-1 text-xs w-32"
                        value={u.role}
                        onChange={(e) => changeRole.mutate({ id: u.id, role: e.target.value })}
                      >
                        <option value="STUDENT">STUDENT</option>
                        <option value="INSTRUCTOR">INSTRUCTOR</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge status={u.is_active ? 'APPROVED' : 'REJECTED'} />
                    </td>
                    <td className="py-2.5">
                      <button
                        className="btn-secondary text-xs py-1 px-2.5"
                        onClick={() => toggleActive.mutate({ id: u.id, isActive: !u.is_active })}
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'courses' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Title</th>
                <th className="py-2 pr-4">Instructor</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Materials</th>
                <th className="py-2">Enrollments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(coursesData?.courses ?? []).map((c: any) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-4 font-medium">{c.title}</td>
                  <td className="py-2.5 pr-4 text-slate-500">{c.instructor_name}</td>
                  <td className="py-2.5 pr-4"><StatusBadge status={c.status} /></td>
                  <td className="py-2.5 pr-4">{c.material_count}</td>
                  <td className="py-2.5">{c.enrollment_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Time (UTC)</th>
                <th className="py-2 pr-4">Actor</th>
                <th className="py-2 pr-4">Action</th>
                <th className="py-2 pr-4">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(auditData?.logs ?? []).map((l: any) => (
                <tr key={l.id}>
                  <td className="py-2 pr-4 text-xs font-mono text-slate-500">{new Date(l.created_at).toISOString().slice(0, 19).replace('T', ' ')}</td>
                  <td className="py-2 pr-4">{l.actor_email ?? 'system'}</td>
                  <td className="py-2 pr-4 font-semibold text-xs">{l.action}</td>
                  <td className="py-2 pr-4 text-xs text-slate-500">{l.entity_type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
