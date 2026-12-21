import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  UserPlus,
  X,
} from 'lucide-react';
import type { AppRole, AppUser } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatRoleLabel } from '../lib/formatters.ts';

interface AdminUsersViewProps {
  currentUser: AppUser;
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({ currentUser }) => {
  const [staffUsers, setStaffUsers] = useState<AppUser[]>([]);
  const [newUser, setNewUser] = useState({
    name: '',
    username: '',
    email: '',
    password: '',
    role: 'ADMIN_TU' as AppRole,
    department: 'Tata Usaha',
  });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Modal for editing user email/username/password
  const [editUser, setEditUser] = useState<AppUser | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    username: '',
    email: '',
    department: '',
    role: 'ADMIN_TU' as AppRole,
    password: '',
  });
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const resp = await authFetch('/api/admin/users');
      if (resp.ok) {
        const data = await resp.json();
        setStaffUsers(data.users ?? []);
      }
    } catch {
      setError('Gagal memuat daftar pengguna.');
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const flash = (msg: string) => {
    setNotice(msg);
    setError('');
    setTimeout(() => setNotice(''), 4000);
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (newUser.password && newUser.password.length < 8) {
      setError('Kata sandi minimal 8 karakter.');
      return;
    }
    const resp = await authFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(newUser),
    });
    const data = await resp.json();
    if (!resp.ok) {
      setError(data.error || 'Gagal menambah pengguna.');
      return;
    }
    setNewUser({
      name: '',
      username: '',
      email: '',
      password: '',
      role: 'ADMIN_TU',
      department: 'Tata Usaha',
    });
    flash('Akun pengguna berhasil dibuat dan siap digunakan untuk login.');
    await loadUsers();
  };

  const openEditModal = (u: AppUser) => {
    setEditUser(u);
    setEditForm({
      name: u.name,
      username: u.username ?? '',
      email: u.email,
      department: u.department,
      role: u.role,
      password: '',
    });
    setError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    if (editForm.password && editForm.password.length < 8) {
      setError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const resp = await authFetch(`/api/admin/users/${editUser.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Gagal memperbarui pengguna.');
        return;
      }
      setEditUser(null);
      flash(
        editForm.password
          ? `Akun ${editForm.name} dan kata sandinya berhasil diperbarui.`
          : `Data akun ${editForm.name} berhasil diperbarui.`,
      );
      await loadUsers();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleUserActive = async (u: AppUser) => {
    const resp = await authFetch(`/api/admin/users/${u.id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...u, isActive: !u.isActive }),
    });
    if (resp.ok) {
      flash(`Status akun ${u.name} diperbarui.`);
      await loadUsers();
    }
  };

  const inputClass =
    'min-h-[42px] rounded-lg border border-[#CBD5CE] bg-white px-3 text-sm text-[#16231F] focus:border-[#0B3F30] focus:outline-none';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#0B3F30]">
          Manajemen Akun &amp; Kata Sandi
        </h2>
        <p className="text-sm text-[#52615C]">
          Kelola username, kata sandi, email, dan hak akses untuk Super Admin, Kepala Sekolah,
          dan Petugas TU.
        </p>
      </div>

      {/* Create New User Form */}
      <form
        onSubmit={handleAddUser}
        className="space-y-4 rounded-2xl border border-[#E2E7E3] bg-white p-5"
      >
        <p className="text-sm font-semibold text-[#0B3F30]">Tambah Akun Baru</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input
            type="text"
            required
            value={newUser.name}
            onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
            placeholder="Nama lengkap"
            className={inputClass}
          />
          <input
            type="text"
            value={newUser.username}
            onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
            placeholder="Username login (mis. tu2)"
            className={`${inputClass} font-mono`}
          />
          <input
            type="email"
            required
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
            placeholder="Email (wajib)"
            className={inputClass}
          />
          <input
            type="password"
            value={newUser.password}
            onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            placeholder="Kata sandi (min. 8 karakter)"
            className={inputClass}
          />
          <select
            value={newUser.role}
            onChange={(e) => setNewUser({ ...newUser, role: e.target.value as AppRole })}
            className={inputClass}
          >
            <option value="ADMIN_TU">Admin / Petugas TU</option>
            <option value="KEPALA_SEKOLAH">Kepala Sekolah</option>
            <option value="SUPER_ADMIN">Super Admin</option>
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              value={newUser.department}
              onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
              placeholder="Bagian/Unit"
              className={`${inputClass} flex-1 min-w-0`}
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#0B3F30] px-4 text-sm font-semibold text-white hover:bg-[#135D47] cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Tambah</span>
            </button>
          </div>
        </div>
      </form>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-[#0B3F30]/25 bg-[#E9F2EE] px-4 py-3 text-sm font-medium text-[#0B3F30]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Users Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E7E3] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E7E3] bg-[#F5F8F6] text-xs font-semibold text-[#52615C]">
                <th className="px-4 py-3">Nama &amp; Bagian</th>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Peran</th>
                <th className="px-4 py-3">Kata Sandi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E7E3]">
              {staffUsers.map((u) => (
                <tr key={u.id} className="hover:bg-[#FAFBF9]">
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#16231F]">{u.name}</p>
                    <p className="text-xs text-[#52615C]">{u.department}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0B3F30]">
                    {u.username ? `@${u.username}` : '-'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#52615C]">{u.email}</td>
                  <td className="px-4 py-3 text-xs font-medium text-[#16231F]">
                    {formatRoleLabel(u.role)}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    {u.hasPassword ? (
                      <span className="text-[#0B3F30]">Sudah Diatur</span>
                    ) : (
                      <span className="text-[#B45309]">Belum Diatur</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    {u.isActive ? (
                      <span className="text-[#0B3F30]">Aktif</span>
                    ) : (
                      <span className="text-[#B91C1C]">Nonaktif</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#0B3F30]/35 bg-[#E9F2EE] px-2.5 py-1.5 text-xs font-semibold text-[#0B3F30] hover:bg-[#D7E8E1] cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{u.hasPassword ? 'Edit / Reset Sandi' : 'Atur Sandi'}</span>
                      </button>
                      {u.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => void handleToggleUserActive(u)}
                          className="rounded-lg border border-[#CBD5CE] px-2.5 py-1.5 text-xs font-medium text-[#52615C] hover:bg-[#F1F5F2] cursor-pointer"
                        >
                          {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit / Set Password Modal */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06241B]/60 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl border border-[#E2E7E3] bg-white p-6"
          >
            <div className="flex items-center justify-between border-b border-[#E2E7E3] pb-3">
              <h3 className="font-display text-lg font-semibold text-[#0B3F30]">
                Kelola Akun: {editUser.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="rounded-lg p-1 text-[#52615C] hover:bg-[#F1F5F2] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-medium text-[#52615C]">
                Nama Lengkap
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Username Login
                <input
                  type="text"
                  value={editForm.username}
                  onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                  placeholder="mis. kepsek / petugastu"
                  className={`${inputClass} mt-1 w-full font-mono`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Email
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Peran
                <select
                  value={editForm.role}
                  disabled={editUser.id === currentUser.id}
                  onChange={(e) =>
                    setEditForm({ ...editForm, role: e.target.value as AppRole })
                  }
                  className={`${inputClass} mt-1 w-full`}
                >
                  <option value="SUPER_ADMIN">Super Admin</option>
                  <option value="ADMIN_TU">Admin / Petugas TU</option>
                  <option value="KEPALA_SEKOLAH">Kepala Sekolah</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Kata Sandi Baru{' '}
                <span className="font-normal text-[#7D8C86]">
                  ({editUser.hasPassword ? 'kosongkan jika tidak diubah' : 'min. 8 karakter'})
                </span>
                <input
                  type="password"
                  value={editForm.password}
                  onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                  placeholder="Minimal 8 karakter"
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="rounded-xl border border-[#CBD5CE] px-4 py-2 text-sm font-medium text-[#16231F] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0B3F30] px-5 py-2 text-sm font-semibold text-white hover:bg-[#135D47] cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
