import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Power, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  createAdminSuperAdmin,
  deleteAdminSuperAdmin,
  fetchAdminSuperAdmins,
  toggleAdminSuperAdminStatus,
  updateAdminSuperAdmin,
} from '../../api/client';
import { AdminSuperAdmin } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { useAuth } from '../../context/AuthContext';
import { useAdminRefresh, useAdminSearch } from '../../hooks/useAdminShell';

type StatusFilter = 'all' | 'active' | 'deactivated';

interface SuperAdminForm {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  username: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

const EMPTY_FORM: SuperAdminForm = {
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  username: '',
  phone: '',
  password: '',
  confirmPassword: '',
};

const MIN_PASSWORD_LENGTH = 6;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputClass =
  'mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none transition focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10';
const labelClass = 'block text-[11px] font-medium text-neutral-700';

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const SuperAdminManagementPage: React.FC = () => {
  const { user } = useAuth();
  const [superAdmins, setSuperAdmins] = useState<AdminSuperAdmin[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<AdminSuperAdmin | null>(null);
  const [form, setForm] = useState<SuperAdminForm>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const [confirmStatus, setConfirmStatus] = useState<AdminSuperAdmin | null>(null);
  const [toggling, setToggling] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<AdminSuperAdmin | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminSuperAdmins();
      if (res.success) setSuperAdmins(res.superAdmins);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Could not load Super Admin accounts.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useAdminSearch(setSearch);
  useAdminRefresh(loadData);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeCount = superAdmins.filter((a) => a.isActive).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return superAdmins.filter((a) => {
      if (statusFilter === 'active' && !a.isActive) return false;
      if (statusFilter === 'deactivated' && a.isActive) return false;
      if (!q) return true;
      return [a.fullName, a.email, a.username, a.phone].some((v) => (v || '').toLowerCase().includes(q));
    });
  }, [superAdmins, search, statusFilter]);

  const setField = (field: keyof SuperAdminForm, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const openCreateModal = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowPassword(false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (admin: AdminSuperAdmin) => {
    setEditing(admin);
    setForm({
      firstName: admin.firstName,
      middleName: admin.middleName,
      lastName: admin.lastName,
      email: admin.email,
      username: admin.username,
      phone: admin.phone,
      password: '',
      confirmPassword: '',
    });
    setShowPassword(false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setIsModalOpen(false);
  };

  const validateForm = (): string | null => {
    if (!form.firstName.trim()) return 'First name is required.';
    if (!form.lastName.trim()) return 'Last name is required.';
    if (!form.email.trim()) return 'Email address is required.';
    if (!EMAIL_PATTERN.test(form.email.trim())) return 'Please enter a valid email address.';
    if (form.username.trim() && !/^[a-zA-Z0-9._-]+$/.test(form.username.trim())) {
      return 'Username can only contain letters, numbers, dots, dashes and underscores.';
    }
    if (!editing && !form.password) return 'Password is required for a new Super Admin.';
    if (form.password) {
      if (form.password.length < MIN_PASSWORD_LENGTH) {
        return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
      }
      if (form.password !== form.confirmPassword) return 'Password and Confirm Password do not match.';
    }
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateForm();
    if (error) {
      setFormError(error);
      return;
    }
    setFormError(null);
    setSaving(true);

    const payload = {
      firstName: form.firstName.trim(),
      middleName: form.middleName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      username: form.username.trim() || undefined,
      phone: form.phone.trim(),
      ...(form.password ? { password: form.password } : {}),
    };

    try {
      const res = editing
        ? await updateAdminSuperAdmin(editing.id, payload)
        : await createAdminSuperAdmin(payload);
      setIsModalOpen(false);
      setFeedback({
        type: 'success',
        message: editing
          ? res.message
          : `${res.message} They can now sign in at /admin/login as @${res.superAdmin.username}.`,
      });
      await loadData();
    } catch (err: any) {
      setFormError(err.message || 'Could not save the Super Admin account.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!confirmStatus) return;
    setToggling(true);
    try {
      const res = await toggleAdminSuperAdminStatus(confirmStatus.id, !confirmStatus.isActive);
      setFeedback({ type: 'success', message: res.message });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Could not change the account status.' });
    } finally {
      setToggling(false);
      setConfirmStatus(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      const res = await deleteAdminSuperAdmin(confirmDelete.id);
      setFeedback({ type: 'success', message: res.message });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Could not delete the Super Admin account.' });
    } finally {
      setDeleting(false);
      setConfirmDelete(null);
    }
  };

  /** Why an action is blocked for this row (signed-in account / last active admin), or null. */
  const lockReason = (admin: AdminSuperAdmin, action: 'deactivate' | 'delete'): string | null => {
    if (admin.id === user?.id) {
      return action === 'delete'
        ? 'You cannot delete the account you are signed in with.'
        : 'You cannot deactivate the account you are signed in with.';
    }
    if (admin.isActive && activeCount <= 1) return 'At least one active Super Admin account is required.';
    return null;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-neutral-950">Super Admins</h1>
          <p className="mt-0.5 text-xs text-neutral-500">
            Create and manage the accounts that can sign in to this Web Admin portal.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Super Admin
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="text-neutral-400 hover:text-neutral-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, username, or phone..."
            className="w-full rounded-xl border border-neutral-200 bg-white py-2 pr-4 pl-10 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-hidden"
          />
        </div>

        <select
          aria-label="Filter by account status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 focus:border-neutral-950 focus:outline-hidden"
        >
          <option value="all">All ({superAdmins.length})</option>
          <option value="active">Active ({activeCount})</option>
          <option value="deactivated">Deactivated ({superAdmins.length - activeCount})</option>
        </select>
      </div>

      {/* Super Admins Table */}
      <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/60 text-neutral-400">
                <th className="px-5 py-3 font-medium">Super Admin</th>
                <th className="px-4 py-3 font-medium">Email &amp; Phone</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading && superAdmins.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-neutral-400">
                    Loading...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-neutral-400">
                    No Super Admin accounts found.
                  </td>
                </tr>
              ) : (
                filtered.map((admin) => {
                  const isYou = admin.id === user?.id;
                  const deactivateLock = admin.isActive ? lockReason(admin, 'deactivate') : null;
                  const deleteLock = lockReason(admin, 'delete');
                  return (
                    <tr key={admin.id} className="hover:bg-neutral-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-600">
                            <ShieldCheck className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-1.5 font-semibold text-neutral-950">
                              {admin.fullName}
                              {isYou && (
                                <span className="rounded-full bg-neutral-950 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="font-mono text-[11px] text-neutral-400">@{admin.username}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-neutral-800">{admin.email}</p>
                        <p className="text-[11px] text-neutral-400">{admin.phone || 'No phone'}</p>
                      </td>

                      <td className="px-4 py-3.5">
                        <StatusBadge status={admin.isActive ? 'active' : 'deactivated'} type="account" size="sm" />
                      </td>

                      <td className="px-4 py-3.5 text-neutral-500">{formatDate(admin.createdAt)}</td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(admin)}
                            className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmStatus(admin)}
                            disabled={Boolean(deactivateLock)}
                            title={deactivateLock ?? undefined}
                            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                              admin.isActive
                                ? 'border-amber-200 bg-amber-50/70 text-amber-800 enabled:hover:bg-amber-100'
                                : 'border-emerald-200 bg-emerald-50/70 text-emerald-800 enabled:hover:bg-emerald-100'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                            {admin.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(admin)}
                            disabled={Boolean(deleteLock)}
                            title={deleteLock ?? undefined}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50/70 px-3 py-1 text-xs font-medium text-rose-700 transition enabled:hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Super Admin Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSave}
            className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-neutral-100 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-neutral-950">
                  {editing ? 'Edit Super Admin' : 'Add Super Admin'}
                </h3>
                <p className="mt-0.5 text-xs text-neutral-500">
                  {editing
                    ? `Update ${editing.fullName}'s profile and login details.`
                    : 'Create a new account that can sign in to the Web Admin portal.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="sa-first" className={labelClass}>
                    First Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="sa-first"
                    type="text"
                    value={form.firstName}
                    onChange={(e) => setField('firstName', e.target.value)}
                    placeholder="Juan"
                    autoFocus
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="sa-middle" className={labelClass}>
                    Middle Name <span className="font-normal text-neutral-400">(optional)</span>
                  </label>
                  <input
                    id="sa-middle"
                    type="text"
                    value={form.middleName}
                    onChange={(e) => setField('middleName', e.target.value)}
                    placeholder="Santos"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="sa-last" className={labelClass}>
                    Last Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="sa-last"
                    type="text"
                    value={form.lastName}
                    onChange={(e) => setField('lastName', e.target.value)}
                    placeholder="Dela Cruz"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sa-email" className={labelClass}>
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <input
                  id="sa-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                  placeholder="name@kixcleen.com"
                  autoComplete="off"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sa-username" className={labelClass}>
                    Username{' '}
                    {!editing && <span className="font-normal text-neutral-400">(optional)</span>}
                  </label>
                  <input
                    id="sa-username"
                    type="text"
                    value={form.username}
                    onChange={(e) => setField('username', e.target.value)}
                    placeholder={editing ? '' : 'Auto from email if empty'}
                    autoComplete="off"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="sa-phone" className={labelClass}>
                    Phone / Mobile Number <span className="font-normal text-neutral-400">(optional)</span>
                  </label>
                  <input
                    id="sa-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    placeholder="+63 917 000 0000"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sa-password" className={labelClass}>
                      Password {!editing && <span className="text-rose-500">*</span>}
                    </label>
                    <div className="relative">
                      <input
                        id="sa-password"
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        onChange={(e) => setField('password', e.target.value)}
                        placeholder={editing ? 'Leave blank to keep' : `At least ${MIN_PASSWORD_LENGTH} characters`}
                        autoComplete="new-password"
                        className={`${inputClass} pr-9`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-2 mt-0.5 -translate-y-1/2 rounded p-1 text-neutral-400 hover:text-neutral-700"
                      >
                        {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="sa-confirm" className={labelClass}>
                      Confirm Password {!editing && <span className="text-rose-500">*</span>}
                    </label>
                    <input
                      id="sa-confirm"
                      type={showPassword ? 'text' : 'password'}
                      value={form.confirmPassword}
                      onChange={(e) => setField('confirmPassword', e.target.value)}
                      placeholder="Repeat password"
                      autoComplete="new-password"
                      className={inputClass}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-neutral-500">
                  {editing
                    ? 'Leave blank to keep the current password.'
                    : `The new Super Admin signs in at /admin/login with this email or username and password.`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-neutral-100 px-6 py-4">
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Super Admin'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmStatus)}
        title={confirmStatus?.isActive ? 'Deactivate Super Admin?' : 'Activate Super Admin?'}
        description={
          confirmStatus?.isActive
            ? `${confirmStatus.fullName} (@${confirmStatus.username}) will be signed out and can no longer sign in to the Web Admin portal until reactivated.`
            : `${confirmStatus?.fullName ?? ''} (@${confirmStatus?.username ?? ''}) will be able to sign in to the Web Admin portal again.`
        }
        confirmLabel={confirmStatus?.isActive ? 'Deactivate' : 'Activate'}
        variant={confirmStatus?.isActive ? 'warning' : 'primary'}
        loading={toggling}
        onConfirm={handleConfirmToggle}
        onCancel={() => setConfirmStatus(null)}
      />

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="Delete Super Admin?"
        description={`This permanently deletes ${confirmDelete?.fullName ?? ''} (${confirmDelete?.email ?? ''}). This cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};

export default SuperAdminManagementPage;
