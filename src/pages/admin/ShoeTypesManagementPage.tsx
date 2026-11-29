import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Link2, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  createAdminShoeType,
  deleteAdminShoeType,
  fetchAdminShoeTypes,
  toggleAdminShoeTypeStatus,
  updateAdminShoeType,
} from '../../api/client';
import { ShoeType } from '../../types';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { SHOE_IMAGE_PRESETS, shoeImageFor } from '../../components/admin/hardware';
import { useAdminRefresh } from '../../hooks/useAdminShell';

interface FormState {
  name: string;
  description: string;
  badge: string;
  materialCareNote: string;
  sortOrder: string;
  isActive: boolean;
  imageKey: string | null;
  imageUrl: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  description: '',
  badge: '',
  materialCareNote: '',
  sortOrder: '',
  isActive: true,
  imageKey: 'synthetic',
  imageUrl: '/shoes/synthetic.png',
};

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** Downscale an uploaded image to max 640px and re-encode it so it fits in the API request. */
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('That file is not a supported image.'));
      img.onload = () => {
        const scale = Math.min(1, 640 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Image processing is not available in this browser.'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        // WebP keeps transparent cutouts small; fall back to PNG where WebP is not supported
        let url = canvas.toDataURL('image/webp', 0.82);
        if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/png');
        resolve(url);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const ShoeTypesManagementPage: React.FC = () => {
  const [shoeTypes, setShoeTypes] = useState<ShoeType[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ShoeType | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [imageTab, setImageTab] = useState<'preset' | 'url' | 'upload'>('preset');
  const [processingImage, setProcessingImage] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ShoeType | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminShoeTypes();
      setShoeTypes(res.shoeTypes || []);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Could not load shoe types.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useAdminRefresh(load);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalOpen, saving]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, sortOrder: String(shoeTypes.reduce((m, s) => Math.max(m, s.sortOrder), 0) + 1) });
    setImageTab('preset');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (s: ShoeType) => {
    setEditing(s);
    const isPreset = SHOE_IMAGE_PRESETS.some((p) => p.url === s.imageUrl);
    setForm({
      name: s.name,
      description: s.description,
      badge: s.badge,
      materialCareNote: s.materialCareNote,
      sortOrder: String(s.sortOrder),
      isActive: s.isActive,
      imageKey: s.imageKey,
      imageUrl: s.imageUrl || '',
    });
    setImageTab(!s.imageUrl || isPreset ? 'preset' : s.imageUrl.startsWith('data:') ? 'upload' : 'url');
    setFormError(null);
    setModalOpen(true);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setFormError('Please choose an image under 8 MB.');
      return;
    }
    setProcessingImage(true);
    setFormError(null);
    try {
      const dataUrl = await compressImage(file);
      setForm((f) => ({ ...f, imageUrl: dataUrl, imageKey: null }));
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setProcessingImage(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Enter a name for the shoe type.');
      return;
    }
    const sort = form.sortOrder.trim() === '' ? undefined : Number(form.sortOrder);
    if (sort !== undefined && !Number.isFinite(sort)) {
      setFormError('Sort order must be a number.');
      return;
    }
    setSaving(true);
    setFormError(null);
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      badge: form.badge.trim(),
      materialCareNote: form.materialCareNote.trim(),
      isActive: form.isActive,
      sortOrder: sort,
      imageKey: form.imageKey,
      imageUrl: form.imageUrl.trim() || null,
    };
    try {
      if (editing) {
        await updateAdminShoeType(editing.id, payload);
        setFeedback({ type: 'success', message: `"${payload.name}" was updated.` });
      } else {
        await createAdminShoeType(payload);
        setFeedback({ type: 'success', message: `"${payload.name}" was added. It now shows on the kiosk and landing page.` });
      }
      setModalOpen(false);
      await load();
    } catch (err: any) {
      setFormError(err.message || 'Could not save the shoe type.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (s: ShoeType) => {
    setTogglingId(s.id);
    try {
      const res = await toggleAdminShoeTypeStatus(s.id, !s.isActive);
      setShoeTypes((list) => list.map((item) => (item.id === s.id ? res.shoeType : item)));
      setFeedback({ type: 'success', message: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Could not change the status.' });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res = await deleteAdminShoeType(pendingDelete.id);
      setFeedback({ type: 'success', message: res.message });
      setPendingDelete(null);
      await load();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Could not delete the shoe type.' });
    } finally {
      setDeleting(false);
    }
  };

  const activeCount = shoeTypes.filter((s) => s.isActive).length;
  const inputCls =
    'w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-neutral-950 focus:ring-4 focus:ring-neutral-950/5';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-white/80 p-5">
        <div>
          <p className="text-sm font-semibold text-[#111827]">
            {activeCount} active of {shoeTypes.length} shoe types
          </p>
          <p className="text-xs text-[#6B7280]">
            Changes go live on the Customer Kiosk and the public landing page right away.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white transition hover:bg-black"
        >
          <Plus className="h-4 w-4" />
          Add Shoe Type
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 text-xs ${
            feedback.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss" className="opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading && shoeTypes.length === 0 ? (
        <div className="flex h-48 items-center justify-center rounded-[24px] bg-white/70 text-xs text-neutral-500">Loading shoe types...</div>
      ) : shoeTypes.length === 0 ? (
        <div className="rounded-[24px] bg-white/80 p-10 text-center text-sm text-neutral-500">
          No shoe types yet. Add one to show it on the kiosk.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {shoeTypes.map((s) => (
            <article key={s.id} className={`flex flex-col overflow-hidden rounded-[24px] bg-white transition ${s.isActive ? '' : 'opacity-70'}`}>
              <div className="relative flex h-44 items-center justify-center bg-gradient-to-b from-[#F4F5F6] to-[#ECEEEF] p-4">
                <img src={shoeImageFor(s)} alt={s.name} className="h-full w-full object-contain" loading="lazy" />
                <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#6B7280]">
                  #{s.sortOrder}
                </span>
                {s.badge && (
                  <span className="absolute right-3 top-3 rounded-full bg-[#111827] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                    {s.badge}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-display text-base font-semibold text-[#111827]">{s.name}</h3>
                <p className="mt-0.5 text-xs text-[#6B7280]">{s.description || 'No description'}</p>
                {s.materialCareNote && <p className="mt-2 text-[11px] leading-relaxed text-[#9CA3AF]">{s.materialCareNote}</p>}

                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#374151]">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={s.isActive}
                      aria-label={`${s.name} active`}
                      disabled={togglingId === s.id}
                      onClick={() => handleToggle(s)}
                      className={`relative h-5 w-9 rounded-full transition ${s.isActive ? 'bg-emerald-500' : 'bg-neutral-300'} disabled:opacity-60`}
                    >
                      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${s.isActive ? 'left-[18px]' : 'left-0.5'}`} />
                    </button>
                    {s.isActive ? 'Active' : 'Inactive'}
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(s)}
                      aria-label={`Edit ${s.name}`}
                      className="rounded-full p-2 text-[#4B5563] transition hover:bg-[#F3F4F6] hover:text-[#111827]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(s)}
                      aria-label={`Delete ${s.name}`}
                      className="rounded-full p-2 text-rose-500 transition hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shoe-type-modal-title"
            className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-neutral-100 px-6 py-4">
              <div>
                <h2 id="shoe-type-modal-title" className="font-display text-lg font-semibold text-neutral-950">
                  {editing ? 'Edit Shoe Type' : 'Add Shoe Type'}
                </h2>
                <p className="text-xs text-neutral-500">For future hardware upgrades. Shown on the kiosk when active.</p>
              </div>
              <button type="button" onClick={() => !saving && setModalOpen(false)} aria-label="Close" className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
              <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 md:grid-cols-[220px_minmax(0,1fr)]">
                {/* Image picker */}
                <div>
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Image</span>
                  <div className="flex h-44 items-center justify-center rounded-2xl bg-gradient-to-b from-[#F4F5F6] to-[#ECEEEF] p-3">
                    {form.imageUrl ? (
                      <img src={form.imageUrl} alt="Selected shoe" className="h-full w-full object-contain" />
                    ) : (
                      <ImagePlus className="h-8 w-8 text-neutral-400" />
                    )}
                  </div>
                  <div className="mt-3 flex rounded-full bg-neutral-100 p-1 text-[11px] font-semibold" role="tablist" aria-label="Image source">
                    {([
                      ['preset', 'Preset'],
                      ['url', 'URL'],
                      ['upload', 'Upload'],
                    ] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={imageTab === id}
                        onClick={() => setImageTab(id)}
                        className={`flex-1 rounded-full py-1 transition ${imageTab === id ? 'bg-white text-neutral-950 shadow-sm' : 'text-neutral-500'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {imageTab === 'preset' && (
                    <div className="mt-3 grid grid-cols-4 gap-2">
                      {SHOE_IMAGE_PRESETS.map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, imageUrl: p.url, imageKey: p.key }))}
                          aria-label={`Use ${p.label} image`}
                          aria-pressed={form.imageUrl === p.url}
                          className={`aspect-square rounded-xl border-2 bg-neutral-50 p-1 transition ${form.imageUrl === p.url ? 'border-neutral-950' : 'border-transparent hover:border-neutral-300'}`}
                        >
                          <img src={p.url} alt="" className="h-full w-full object-contain" />
                        </button>
                      ))}
                    </div>
                  )}
                  {imageTab === 'url' && (
                    <label className="mt-3 block">
                      <span className="sr-only">Image URL</span>
                      <span className="relative block">
                        <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                        <input
                          type="url"
                          value={form.imageUrl.startsWith('data:') ? '' : form.imageUrl}
                          onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value, imageKey: null }))}
                          placeholder="https://example.com/shoe.png"
                          className={`${inputCls} pl-9`}
                        />
                      </span>
                    </label>
                  )}
                  {imageTab === 'upload' && (
                    <div className="mt-3">
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        onChange={(e) => handleFile(e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        disabled={processingImage}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-300 px-3 py-3 text-xs font-medium text-neutral-700 transition hover:border-neutral-950 disabled:opacity-60"
                      >
                        <Upload className="h-4 w-4" />
                        {processingImage ? 'Compressing...' : 'Choose PNG, JPG or WEBP'}
                      </button>
                      <p className="mt-1.5 text-[11px] text-neutral-400">Resized to 640px so it loads fast on the kiosk.</p>
                    </div>
                  )}
                </div>

                {/* Fields */}
                <div className="space-y-4">
                  {formError && (
                    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                      {formError}
                    </div>
                  )}
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Name *</span>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="e.g. Hiking Boots"
                      className={inputCls}
                      maxLength={100}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Description</span>
                    <input
                      value={form.description}
                      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                      placeholder="Example footwear, e.g. trail boots, work boots"
                      className={inputCls}
                      maxLength={255}
                    />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_110px]">
                    <label className="block">
                      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Badge label</span>
                      <input
                        value={form.badge}
                        onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))}
                        placeholder="e.g. Gentle Mist Care"
                        className={inputCls}
                        maxLength={60}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Sort order</span>
                      <input
                        type="number"
                        value={form.sortOrder}
                        onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
                        className={inputCls}
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Material care note</span>
                    <textarea
                      value={form.materialCareNote}
                      onChange={(e) => setForm((f) => ({ ...f, materialCareNote: e.target.value }))}
                      rows={3}
                      placeholder="How the mist and warm air treat this material"
                      className={`${inputCls} resize-none`}
                      maxLength={255}
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-neutral-700">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                      className="h-4 w-4 rounded border-neutral-300 accent-neutral-950"
                    />
                    Active (show on the kiosk and landing page)
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-neutral-100 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="rounded-full border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:border-neutral-950"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || processingImage}
                  className="rounded-full bg-neutral-950 px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Shoe Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete shoe type?"
        description={
          pendingDelete
            ? `"${pendingDelete.name}" will be removed from the Customer Kiosk and the landing page. Past orders keep their shoe type name. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
