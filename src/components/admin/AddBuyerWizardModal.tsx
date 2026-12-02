import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Minus,
  Monitor,
  Play,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { createAdminBuyer, getKioskLaunchUrl } from '../../api/client';
import { AdminBuyer, AdminKiosk } from '../../types';
import { StatusBadge } from '../common/StatusBadge';

type WizardStep = 1 | 2 | 3 | 'review' | 'success';
type KioskMode = 'provision' | 'existing';
type KioskFilter = 'available' | 'all';

interface DedicatedKioskDraft {
  id: string;
  name: string;
  city: string;
  address: string;
}

interface BuyerInfoState {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  username: string;
  companyName: string;
  phone: string;
}

interface PasswordState {
  password: string;
  confirmPassword: string;
}

interface Step1Errors {
  firstName?: string;
  lastName?: string;
  email?: string;
  username?: string;
  phone?: string;
}

interface AddBuyerWizardModalProps {
  open: boolean;
  buyers: AdminBuyer[];
  kiosks: AdminKiosk[];
  onClose: () => void;
  onCreated: (buyer: AdminBuyer, message: string) => Promise<void> | void;
}

const MIN_PASSWORD_LENGTH = 6;
const MIN_DEDICATED_KIOSKS = 1;
const MAX_DEDICATED_KIOSKS = 20;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const KIOSK_ID_PATTERN = /^[A-Z0-9_-]+$/;

const STEPS: ReadonlyArray<{ id: 1 | 2 | 3; label: string }> = [
  { id: 1, label: 'Buyer Information' },
  { id: 2, label: 'Assign Kiosk' },
  { id: 3, label: 'Password Setup' },
];

const INITIAL_BUYER_INFO: BuyerInfoState = {
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  username: '',
  companyName: '',
  phone: '',
};

const INITIAL_PASSWORD: PasswordState = {
  password: '',
  confirmPassword: '',
};

const emptyDedicatedKiosk = (): DedicatedKioskDraft => ({
  id: '',
  name: '',
  city: 'Zamboanga City',
  address: '',
});

function clampKioskCount(value: number): number {
  if (!Number.isFinite(value)) return MIN_DEDICATED_KIOSKS;
  return Math.min(MAX_DEDICATED_KIOSKS, Math.max(MIN_DEDICATED_KIOSKS, Math.floor(value)));
}

function resizeDedicatedKiosks(prev: DedicatedKioskDraft[], count: number): DedicatedKioskDraft[] {
  if (prev.length === count) return prev;
  if (prev.length > count) return prev.slice(0, count);
  return [...prev, ...Array.from({ length: count - prev.length }, emptyDedicatedKiosk)];
}

const baseInputClass =
  'mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 outline-none transition';

function inputClass(state: 'default' | 'error' | 'valid' = 'default'): string {
  if (state === 'error') {
    return `${baseInputClass} border-rose-300 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/10`;
  }
  if (state === 'valid') {
    return `${baseInputClass} border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10`;
  }
  return `${baseInputClass} border-neutral-200 focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10`;
}

export const AddBuyerWizardModal: React.FC<AddBuyerWizardModalProps> = ({
  open,
  buyers,
  kiosks,
  onClose,
  onCreated,
}) => {
  const [step, setStep] = useState<WizardStep>(1);

  // Step 1: Buyer Information
  const [info, setInfo] = useState<BuyerInfoState>(INITIAL_BUYER_INFO);
  const [step1Errors, setStep1Errors] = useState<Step1Errors>({});

  // Step 2: Assign Kiosk (defaults to Assign / Add New Kiosk)
  const [kioskMode, setKioskMode] = useState<KioskMode>('provision');
  const [kioskFilter, setKioskFilter] = useState<KioskFilter>('available');
  const [kioskSearch, setKioskSearch] = useState<string>('');
  const [selectedKioskIds, setSelectedKioskIds] = useState<string[]>([]);
  const [kioskCount, setKioskCount] = useState<number>(1);
  const [kioskCountInput, setKioskCountInput] = useState<string>('1');
  const [dedicatedKiosks, setDedicatedKiosks] = useState<DedicatedKioskDraft[]>(() => [
    emptyDedicatedKiosk(),
  ]);
  const [kioskError, setKioskError] = useState<string | null>(null);

  // Step 3: Password Setup (optional, real-time validation)
  const [passwordState, setPasswordState] = useState<PasswordState>(INITIAL_PASSWORD);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [passwordSubmitAttempted, setPasswordSubmitAttempted] = useState<boolean>(false);

  // Submission & confirmation state
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    buyer: AdminBuyer;
    message: string;
    usedPassword: boolean;
  } | null>(null);

  const resetWizard = () => {
    setStep(1);
    setInfo(INITIAL_BUYER_INFO);
    setStep1Errors({});
    setKioskMode('provision');
    setKioskFilter('available');
    setKioskSearch('');
    setSelectedKioskIds([]);
    setKioskCount(1);
    setKioskCountInput('1');
    setDedicatedKiosks([emptyDedicatedKiosk()]);
    setKioskError(null);
    setPasswordState(INITIAL_PASSWORD);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setPasswordSubmitAttempted(false);
    setSubmitting(false);
    setSubmitError(null);
    setCreatedResult(null);
  };

  useEffect(() => {
    if (open) {
      resetWizard();
    }
  }, [open]);

  // Allow Escape key to dismiss modal when not actively submitting
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  const fullName = useMemo(
    () =>
      [info.firstName, info.middleName, info.lastName]
        .map((part) => part.trim())
        .filter(Boolean)
        .join(' '),
    [info.firstName, info.middleName, info.lastName]
  );

  // Real-time password validation (optional: both blank => valid, sends setup email)
  const passwordValidation = useMemo(() => {
    const { password, confirmPassword } = passwordState;
    const isEnteringPassword = password.length > 0 || confirmPassword.length > 0;
    const hasNonWhitespace = password.trim().length > 0;
    const lengthOk = password.length >= MIN_PASSWORD_LENGTH && hasNonWhitespace;
    const matches =
      password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;

    let passwordError: string | null = null;
    let confirmError: string | null = null;

    if (isEnteringPassword) {
      if (password.length === 0) {
        passwordError = 'Enter a password or clear both fields to use email setup.';
      } else if (!hasNonWhitespace) {
        passwordError = 'Password cannot contain only spaces.';
      } else if (password.length < MIN_PASSWORD_LENGTH) {
        const remaining = MIN_PASSWORD_LENGTH - password.length;
        passwordError = `Must be at least ${MIN_PASSWORD_LENGTH} characters (${remaining} more needed).`;
      }

      if (confirmPassword.length === 0) {
        if (passwordSubmitAttempted || lengthOk) {
          confirmError = 'Re-enter the password to confirm.';
        }
      } else if (confirmPassword !== password) {
        confirmError = 'Passwords do not match.';
      }
    }

    const isValid = !isEnteringPassword || (lengthOk && matches);

    return {
      isEnteringPassword,
      hasNonWhitespace,
      lengthOk,
      matches,
      passwordError,
      confirmError,
      isValid,
    };
  }, [passwordState, passwordSubmitAttempted]);

  const availableKiosks = useMemo(() => kiosks.filter((k) => !k.owner), [kiosks]);
  const assignedKiosksCount = kiosks.length - availableKiosks.length;

  const filteredKiosks = useMemo(() => {
    const query = kioskSearch.trim().toLowerCase();
    return kiosks
      .filter((k) => {
        if (kioskFilter === 'available' && k.owner) return false;
        if (!query) return true;
        const hay = `${k.id} ${k.name} ${k.city} ${k.address} ${k.location} ${k.owner?.fullName || ''}`.toLowerCase();
        return hay.includes(query);
      })
      .sort((a, b) => {
        if (!a.owner && b.owner) return -1;
        if (a.owner && !b.owner) return 1;
        return a.id.localeCompare(b.id);
      });
  }, [kiosks, kioskFilter, kioskSearch]);

  const selectedKiosks = useMemo(
    () =>
      selectedKioskIds
        .map((id) => kiosks.find((k) => k.id === id))
        .filter((k): k is AdminKiosk => Boolean(k && !k.owner)),
    [selectedKioskIds, kiosks]
  );

  // Drop any selected kiosk if its owner changed after a background refresh
  useEffect(() => {
    setSelectedKioskIds((prev) => {
      const valid = prev.filter((id) => {
        const match = kiosks.find((k) => k.id === id);
        return Boolean(match && !match.owner);
      });
      return valid.length === prev.length ? prev : valid;
    });
  }, [kiosks]);

  if (!open) return null;

  const updateInfo = (field: keyof BuyerInfoState, value: string) => {
    setInfo((prev) => ({ ...prev, [field]: value }));
    if (field in step1Errors) {
      setStep1Errors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const updatePasswordField = (field: keyof PasswordState, value: string) => {
    setPasswordState((prev) => ({ ...prev, [field]: value }));
  };

  const clearPasswordFields = () => {
    setPasswordState(INITIAL_PASSWORD);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setPasswordSubmitAttempted(false);
  };

  const validateBuyerInfo = (): boolean => {
    const errors: Step1Errors = {};
    const first = info.firstName.trim();
    const last = info.lastName.trim();
    const emailClean = info.email.trim().toLowerCase();
    const usernameClean = info.username.trim().toLowerCase();
    const phoneClean = info.phone.trim();

    if (!first) errors.firstName = 'First name is required.';
    if (!last) errors.lastName = 'Last name is required.';

    if (!emailClean) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_PATTERN.test(emailClean)) {
      errors.email = 'Enter a valid email address.';
    } else if (buyers.some((b) => b.email.toLowerCase() === emailClean)) {
      errors.email = 'A buyer account with this email already exists.';
    }

    if (usernameClean) {
      if (usernameClean.length < 3) {
        errors.username = 'Username must be at least 3 characters.';
      } else if (!USERNAME_PATTERN.test(usernameClean)) {
        errors.username = 'Use only letters, numbers, dots, dashes, or underscores.';
      } else if (buyers.some((b) => b.username.toLowerCase() === usernameClean)) {
        errors.username = 'This username is already taken.';
      }
    }

    if (phoneClean) {
      const digits = phoneClean.replace(/\D/g, '');
      if (digits.length < 7) {
        errors.phone = 'Enter a valid phone number (at least 7 digits).';
      }
    }

    setStep1Errors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateKioskAssignment = (): boolean => {
    setKioskError(null);

    if (kioskMode === 'existing') {
      if (selectedKiosks.length === 0) {
        setKioskError(
          availableKiosks.length > 0
            ? 'Select at least one available kiosk to assign, or switch to Add New Kiosk.'
            : 'No unassigned kiosks are available. Switch to Add New Kiosk to create one.'
        );
        return false;
      }

      const assignedConflict = selectedKiosks.find((k) => Boolean(k.owner));
      if (assignedConflict) {
        setKioskError(
          `Kiosk ${assignedConflict.id} is already assigned to ${assignedConflict.owner?.fullName}. Select an unassigned kiosk.`
        );
        return false;
      }
      return true;
    }

    // Add New Kiosk validation: prevent invalid characters or duplicate Kiosk IDs
    const existingIds = new Set(kiosks.map((k) => k.id.toUpperCase()));
    const seenDraftIds = new Set<string>();

    for (let i = 0; i < dedicatedKiosks.length; i++) {
      const customId = dedicatedKiosks[i].id.trim().toUpperCase();
      if (!customId) continue;

      if (!KIOSK_ID_PATTERN.test(customId)) {
        setKioskError(
          `Kiosk #${i + 1} ID can only contain letters, numbers, hyphens, and underscores.`
        );
        return false;
      }
      if (existingIds.has(customId)) {
        setKioskError(
          `Kiosk ID "${customId}" is already registered. Choose a different ID or leave it blank to auto-generate.`
        );
        return false;
      }
      if (seenDraftIds.has(customId)) {
        setKioskError(`Duplicate Kiosk ID "${customId}" entered for Kiosk #${i + 1}.`);
        return false;
      }
      seenDraftIds.add(customId);
    }

    return true;
  };

  const validatePasswordStep = (): boolean => {
    if (!passwordValidation.isEnteringPassword) {
      setPasswordSubmitAttempted(false);
      return true;
    }
    setPasswordSubmitAttempted(true);
    return passwordValidation.isValid;
  };

  const toggleKiosk = (kiosk: AdminKiosk) => {
    if (kiosk.owner) return;
    setKioskError(null);
    setSelectedKioskIds((prev) =>
      prev.includes(kiosk.id) ? prev.filter((id) => id !== kiosk.id) : [...prev, kiosk.id]
    );
  };

  const applyKioskCount = (next: number) => {
    const count = clampKioskCount(next);
    setKioskCount(count);
    setKioskCountInput(String(count));
    setDedicatedKiosks((prev) => resizeDedicatedKiosks(prev, count));
    setKioskError(null);
  };

  const handleKioskCountInput = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '').slice(0, 3);
    setKioskCountInput(digits);
    if (digits !== '') applyKioskCount(Number(digits));
  };

  const updateDedicatedKiosk = (
    index: number,
    field: keyof DedicatedKioskDraft,
    value: string
  ) => {
    setDedicatedKiosks((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
    setKioskError(null);
  };

  const removeDedicatedKiosk = (index: number) => {
    if (dedicatedKiosks.length <= MIN_DEDICATED_KIOSKS) return;
    const next = dedicatedKiosks.filter((_, idx) => idx !== index);
    setDedicatedKiosks(next);
    setKioskCount(next.length);
    setKioskCountInput(String(next.length));
    setKioskError(null);
  };

  const handleContinue = () => {
    if (step === 1) {
      if (validateBuyerInfo()) setStep(2);
    } else if (step === 2) {
      if (validateKioskAssignment()) setStep(3);
    } else if (step === 3) {
      if (validatePasswordStep()) {
        setSubmitError(null);
        setStep('review');
      }
    }
  };

  const handleBack = () => {
    if (submitting) return;
    setSubmitError(null);
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
    else if (step === 'review') setStep(3);
  };

  const handleStepClick = (target: 1 | 2 | 3) => {
    if (submitting || step === 'success') return;
    const currentNum = step === 'review' ? 4 : step;
    if (target < currentNum) {
      setSubmitError(null);
      setStep(target);
    }
  };

  const handleSubmit = async () => {
    if (!validateBuyerInfo()) {
      setStep(1);
      return;
    }
    if (!validateKioskAssignment()) {
      setStep(2);
      return;
    }
    if (!validatePasswordStep()) {
      setStep(3);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const isProvisioning = kioskMode === 'provision';
      const hasDirectPassword = passwordValidation.isEnteringPassword && passwordValidation.isValid;
      const dedicatedList = isProvisioning
        ? dedicatedKiosks.map((k) => ({
            id: k.id.trim().toUpperCase() || undefined,
            name: k.name.trim() || undefined,
            city: k.city.trim() || undefined,
            address: k.address.trim() || undefined,
          }))
        : [];

      const res = await createAdminBuyer({
        fullName,
        email: info.email.trim(),
        username: info.username.trim() || undefined,
        ...(hasDirectPassword ? { password: passwordState.password } : {}),
        phone: info.phone.trim(),
        companyName: info.companyName.trim(),
        kioskIds: isProvisioning ? [] : selectedKiosks.map((k) => k.id),
        allowTransfer: false,
        createDedicatedKiosk: isProvisioning,
        ...(isProvisioning
          ? { kioskCount: dedicatedList.length, dedicatedKiosks: dedicatedList }
          : {}),
      });

      const confirmationMessage =
        res.message ||
        (hasDirectPassword
          ? `Buyer account created for ${fullName} and activated for mobile sign-in.`
          : `Buyer account created for ${fullName}. An invitation email with password setup instructions was sent to ${info.email.trim()}.`);

      setCreatedResult({
        buyer: res.buyer,
        message: confirmationMessage,
        usedPassword: hasDirectPassword,
      });
      setStep('success');
      await onCreated(res.buyer, confirmationMessage);
    } catch (err: any) {
      setSubmitError(err?.message || 'Could not complete buyer registration. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 'review') {
      void handleSubmit();
    } else if (step !== 'success') {
      handleContinue();
    }
  };

  const currentStepNumber = step === 'review' || step === 'success' ? 4 : step;

  const idBase = (info.username || fullName)
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 12);

  const passwordInputVisualState: 'default' | 'error' | 'valid' =
    !passwordValidation.isEnteringPassword
      ? 'default'
      : passwordValidation.passwordError
      ? 'error'
      : passwordValidation.lengthOk
      ? 'valid'
      : 'default';

  const confirmInputVisualState: 'default' | 'error' | 'valid' =
    !passwordValidation.isEnteringPassword
      ? 'default'
      : passwordValidation.confirmError
      ? 'error'
      : passwordValidation.matches && passwordValidation.lengthOk
      ? 'valid'
      : 'default';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-buyer-wizard-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl"
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-neutral-100 px-6 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2
                id="add-buyer-wizard-title"
                className="font-display text-lg font-bold text-neutral-950"
              >
                {step === 'success' ? 'Buyer Registered' : 'Add Buyer'}
              </h2>
              {step !== 'success' && (
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  {step === 'review' ? 'Final Review' : `Step ${step} of 3`}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-neutral-500">
              {step === 1 && 'Enter the buyer’s personal and account details.'}
              {step === 2 && 'Add a new kiosk to assign or select from available registered kiosks.'}
              {step === 3 && 'Optionally set a password now, or let the buyer set one via email.'}
              {step === 'review' && 'Review all details below before creating the buyer account.'}
              {step === 'success' &&
                (createdResult?.usedPassword
                  ? 'The buyer account is active and ready to sign in.'
                  : 'Account created and password setup link sent via email.')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close"
            className="-mr-1.5 rounded-full p-1.5 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Connected Numbered-Circle Progress Bar (Green Highlighted) */}
        {step !== 'success' && (
          <div
            className="shrink-0 border-b border-neutral-100 bg-neutral-50/60 px-6 py-4"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={3}
            aria-valuenow={step === 'review' ? 3 : step}
            aria-label="Buyer registration progress"
          >
            <div className="relative">
              {/* Two horizontal connecting segments running behind step circles */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-4 right-[16.6667%] left-[16.6667%] flex h-[2px]"
              >
                <div
                  className={`h-full flex-1 transition-colors duration-300 ${
                    currentStepNumber >= 2 ? 'bg-emerald-600' : 'bg-neutral-200'
                  }`}
                />
                <div
                  className={`h-full flex-1 transition-colors duration-300 ${
                    currentStepNumber >= 3 ? 'bg-emerald-600' : 'bg-neutral-200'
                  }`}
                />
              </div>

              <ol className="relative z-10 grid grid-cols-3" aria-label="Registration steps">
                {STEPS.map((item) => {
                  const isCompleted = currentStepNumber > item.id;
                  const isCurrent = step === item.id;
                  const canJumpBack = isCompleted && !submitting;

                  return (
                    <li key={item.id} className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => handleStepClick(item.id)}
                        disabled={!canJumpBack}
                        className={`group flex flex-col items-center text-center transition ${
                          canJumpBack ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition-all duration-200 ${
                            isCurrent
                              ? 'bg-emerald-600 text-white ring-2 ring-emerald-600 ring-offset-2 ring-offset-neutral-50'
                              : isCompleted
                              ? 'bg-emerald-600 text-white shadow-[0_0_0_3px_#fafafa]'
                              : 'border border-neutral-300 bg-white text-neutral-500 shadow-[0_0_0_3px_#fafafa]'
                          }`}
                        >
                          {isCompleted ? <Check className="h-4 w-4" /> : item.id}
                        </span>
                        <span
                          className={`mt-2 text-xs transition ${
                            isCurrent
                              ? 'font-semibold text-neutral-950'
                              : isCompleted
                              ? 'font-medium text-emerald-700 group-hover:text-emerald-900'
                              : 'font-medium text-neutral-500'
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        )}

        {/* Modal Body + Footer */}
        <form onSubmit={handleFormSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {/* STEP 1: Buyer Information (Horizontal Rows in Stacked Vertical Boxes) */}
            {step === 1 && (
              <div key="step-1" className="animate-kix-step space-y-4">
                <div className="rounded-xl border border-neutral-200 bg-neutral-50/40 p-4 space-y-3">
                  <h3 className="text-xs font-semibold text-neutral-900">Personal Details</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="wizard-first-name"
                        className="block text-xs font-medium text-neutral-700"
                      >
                        First Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="wizard-first-name"
                        type="text"
                        autoFocus
                        autoComplete="given-name"
                        value={info.firstName}
                        onChange={(e) => updateInfo('firstName', e.target.value)}
                        placeholder="Clara"
                        aria-invalid={Boolean(step1Errors.firstName)}
                        className={inputClass(step1Errors.firstName ? 'error' : 'default')}
                      />
                      {step1Errors.firstName && (
                        <p className="mt-1 text-[11px] text-rose-600">{step1Errors.firstName}</p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="wizard-middle-name"
                        className="block text-xs font-medium text-neutral-700"
                      >
                        Middle Name <span className="font-normal text-neutral-400">(opt)</span>
                      </label>
                      <input
                        id="wizard-middle-name"
                        type="text"
                        autoComplete="additional-name"
                        value={info.middleName}
                        onChange={(e) => updateInfo('middleName', e.target.value)}
                        placeholder="Santos"
                        className={inputClass('default')}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="wizard-last-name"
                        className="block text-xs font-medium text-neutral-700"
                      >
                        Last Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="wizard-last-name"
                        type="text"
                        autoComplete="family-name"
                        value={info.lastName}
                        onChange={(e) => updateInfo('lastName', e.target.value)}
                        placeholder="Reyes"
                        aria-invalid={Boolean(step1Errors.lastName)}
                        className={inputClass(step1Errors.lastName ? 'error' : 'default')}
                      />
                      {step1Errors.lastName && (
                        <p className="mt-1 text-[11px] text-rose-600">{step1Errors.lastName}</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-neutral-200 bg-neutral-50/40 p-4 space-y-3">
                  <h3 className="text-xs font-semibold text-neutral-900">Account &amp; Contact</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="wizard-email"
                        className="block text-xs font-medium text-neutral-700"
                      >
                        Email Address <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="wizard-email"
                        type="email"
                        autoComplete="email"
                        value={info.email}
                        onChange={(e) => updateInfo('email', e.target.value)}
                        placeholder="clara@partner.ph"
                        aria-invalid={Boolean(step1Errors.email)}
                        className={inputClass(step1Errors.email ? 'error' : 'default')}
                      />
                      {step1Errors.email && (
                        <p className="mt-1 text-[11px] text-rose-600">{step1Errors.email}</p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="wizard-username"
                        className="block text-xs font-medium text-neutral-700"
                      >
                        Username <span className="font-normal text-neutral-400">(optional)</span>
                      </label>
                      <input
                        id="wizard-username"
                        type="text"
                        autoComplete="off"
                        value={info.username}
                        onChange={(e) => updateInfo('username', e.target.value)}
                        placeholder="clarareyes"
                        aria-invalid={Boolean(step1Errors.username)}
                        className={`${inputClass(step1Errors.username ? 'error' : 'default')} font-mono`}
                      />
                      {step1Errors.username ? (
                        <p className="mt-1 text-[11px] text-rose-600">{step1Errors.username}</p>
                      ) : (
                        <p className="mt-1 text-[11px] text-neutral-400">
                          Auto-generated if left blank.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="wizard-company"
                        className="block text-xs font-medium text-neutral-700"
                      >
                        Company / Business{' '}
                        <span className="font-normal text-neutral-400">(optional)</span>
                      </label>
                      <input
                        id="wizard-company"
                        type="text"
                        autoComplete="organization"
                        value={info.companyName}
                        onChange={(e) => updateInfo('companyName', e.target.value)}
                        placeholder="e.g. Zamboanga Shoe Care Co."
                        className={inputClass('default')}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="wizard-phone"
                        className="block text-xs font-medium text-neutral-700"
                      >
                        Phone Number <span className="font-normal text-neutral-400">(optional)</span>
                      </label>
                      <input
                        id="wizard-phone"
                        type="tel"
                        autoComplete="tel"
                        value={info.phone}
                        onChange={(e) => updateInfo('phone', e.target.value)}
                        placeholder="+63 917 000 0000"
                        aria-invalid={Boolean(step1Errors.phone)}
                        className={inputClass(step1Errors.phone ? 'error' : 'default')}
                      />
                      {step1Errors.phone && (
                        <p className="mt-1 text-[11px] text-rose-600">{step1Errors.phone}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Assign Kiosk (Default: Assign / Add New Kiosk) */}
            {step === 2 && (
              <div key="step-2" className="animate-kix-step space-y-4">
                {kioskError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{kioskError}</span>
                  </div>
                )}

                {/* Mode Switcher — Assign / Add New Kiosk first & default */}
                <div className="grid grid-cols-2 rounded-lg border border-neutral-200 bg-neutral-100/80 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setKioskMode('provision');
                      setKioskError(null);
                    }}
                    className={`rounded-md px-3 py-1.5 font-medium transition ${
                      kioskMode === 'provision'
                        ? 'bg-white text-neutral-950 shadow-2xs'
                        : 'text-neutral-500 hover:text-neutral-800'
                    }`}
                  >
                    Assign / Add New Kiosk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setKioskMode('existing');
                      setKioskError(null);
                    }}
                    className={`rounded-md px-3 py-1.5 font-medium transition ${
                      kioskMode === 'existing'
                        ? 'bg-white text-neutral-950 shadow-2xs'
                        : 'text-neutral-500 hover:text-neutral-800'
                    }`}
                  >
                    Registered Kiosks ({availableKiosks.length} available)
                  </button>
                </div>

                {kioskMode === 'provision' ? (
                  /* Default: Assign / Add New Kiosk(s) — Boxed 2x2 Layout */
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/70 px-4 py-3">
                      <div>
                        <label
                          htmlFor="wizard-kiosk-count"
                          className="block text-xs font-semibold text-neutral-900"
                        >
                          Number of Kiosks to Assign
                        </label>
                        <p className="text-[11px] text-neutral-500">
                          New terminal{kioskCount > 1 ? 's' : ''} will be registered and assigned to{' '}
                          <span className="font-medium text-neutral-700">
                            {fullName || 'this buyer'}
                          </span>
                          .
                        </p>
                      </div>
                      <div className="inline-flex items-center overflow-hidden rounded-full border border-neutral-200 bg-white">
                        <button
                          type="button"
                          onClick={() => applyKioskCount(kioskCount - 1)}
                          disabled={kioskCount <= MIN_DEDICATED_KIOSKS}
                          aria-label="Fewer kiosks"
                          className="flex h-8 w-8 items-center justify-center text-neutral-700 transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:text-neutral-300"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          id="wizard-kiosk-count"
                          type="text"
                          inputMode="numeric"
                          value={kioskCountInput}
                          onChange={(e) => handleKioskCountInput(e.target.value)}
                          onBlur={() =>
                            applyKioskCount(Number(kioskCountInput) || MIN_DEDICATED_KIOSKS)
                          }
                          className="h-8 w-12 border-x border-neutral-200 bg-white text-center text-sm font-semibold text-neutral-950 outline-none focus:bg-neutral-50"
                        />
                        <button
                          type="button"
                          onClick={() => applyKioskCount(kioskCount + 1)}
                          disabled={kioskCount >= MAX_DEDICATED_KIOSKS}
                          aria-label="More kiosks"
                          className="flex h-8 w-8 items-center justify-center text-neutral-700 transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:text-neutral-300"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-72 space-y-3 overflow-y-auto pr-0.5">
                      {dedicatedKiosks.map((kioskItem, index) => {
                        const suffix = String(index + 1).padStart(2, '0');
                        return (
                          <div
                            key={index}
                            className="rounded-xl border border-neutral-200 bg-neutral-50/40 p-4 space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[10px] font-semibold text-white">
                                  {index + 1}
                                </span>
                                <span className="text-xs font-semibold text-neutral-900">
                                  New Kiosk #{index + 1}
                                  {index === 0 && dedicatedKiosks.length > 1 ? ' (Primary)' : ''}
                                </span>
                              </div>
                              {dedicatedKiosks.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeDedicatedKiosk(index)}
                                  aria-label={`Remove kiosk #${index + 1}`}
                                  className="rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="block text-xs font-medium text-neutral-700">
                                  Kiosk ID{' '}
                                  <span className="font-normal text-neutral-400">(auto if blank)</span>
                                </label>
                                <input
                                  type="text"
                                  value={kioskItem.id}
                                  onChange={(e) =>
                                    updateDedicatedKiosk(index, 'id', e.target.value)
                                  }
                                  placeholder={
                                    idBase ? `KIOSK-${idBase}-${suffix}` : `KIOSK-OWNER-${suffix}`
                                  }
                                  className={`${inputClass('default')} font-mono text-xs uppercase`}
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-neutral-700">
                                  Display Name
                                </label>
                                <input
                                  type="text"
                                  value={kioskItem.name}
                                  onChange={(e) =>
                                    updateDedicatedKiosk(index, 'name', e.target.value)
                                  }
                                  placeholder={
                                    fullName
                                      ? `${fullName} — Station ${index + 1}`
                                      : `Station ${index + 1}`
                                  }
                                  className={inputClass('default')}
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="block text-xs font-medium text-neutral-700">
                                  City
                                </label>
                                <input
                                  type="text"
                                  value={kioskItem.city}
                                  onChange={(e) =>
                                    updateDedicatedKiosk(index, 'city', e.target.value)
                                  }
                                  placeholder="Zamboanga City"
                                  className={inputClass('default')}
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-neutral-700">
                                  Address / Branch
                                </label>
                                <input
                                  type="text"
                                  value={kioskItem.address}
                                  onChange={(e) =>
                                    updateDedicatedKiosk(index, 'address', e.target.value)
                                  }
                                  placeholder={`Commercial Station ${index + 1}`}
                                  className={inputClass('default')}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* Secondary Tab: Select from Available Registered Kiosks */
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative min-w-[200px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                        <input
                          type="text"
                          value={kioskSearch}
                          onChange={(e) => setKioskSearch(e.target.value)}
                          placeholder="Search by kiosk ID, name, or location..."
                          className="w-full rounded-lg border border-neutral-200 bg-white py-2 pr-3 pl-8.5 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none transition focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10"
                        />
                      </div>

                      <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setKioskFilter('available')}
                          className={`rounded-md px-2.5 py-1 font-medium transition ${
                            kioskFilter === 'available'
                              ? 'bg-neutral-950 text-white'
                              : 'text-neutral-600 hover:text-neutral-950'
                          }`}
                        >
                          Available ({availableKiosks.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setKioskFilter('all')}
                          className={`rounded-md px-2.5 py-1 font-medium transition ${
                            kioskFilter === 'all'
                              ? 'bg-neutral-950 text-white'
                              : 'text-neutral-600 hover:text-neutral-950'
                          }`}
                        >
                          All ({kiosks.length})
                        </button>
                      </div>
                    </div>

                    <div className="max-h-56 overflow-y-auto rounded-xl border border-neutral-200 bg-neutral-50/40 p-2 space-y-1.5">
                      {filteredKiosks.length === 0 ? (
                        <div className="px-4 py-8 text-center">
                          <p className="text-xs font-medium text-neutral-700">
                            {kioskSearch.trim()
                              ? 'No registered kiosks match your search.'
                              : availableKiosks.length === 0
                              ? 'All registered kiosks are currently assigned.'
                              : 'No registered kiosks found.'}
                          </p>
                          <p className="mt-1 text-[11px] text-neutral-500">
                            {availableKiosks.length === 0 && !kioskSearch.trim()
                              ? `${assignedKiosksCount} registered kiosk(s) already have an owner. Switch to Assign / Add New Kiosk to register a dedicated unit.`
                              : 'Try clearing the search query or switching to All kiosks.'}
                          </p>
                          {availableKiosks.length === 0 && !kioskSearch.trim() && (
                            <button
                              type="button"
                              onClick={() => {
                                setKioskMode('provision');
                                setKioskError(null);
                              }}
                              className="mt-3 rounded-full border border-neutral-300 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-800 hover:border-neutral-950"
                            >
                              Assign / Add New Kiosk
                            </button>
                          )}
                        </div>
                      ) : (
                        filteredKiosks.map((kiosk) => {
                          const isAssigned = Boolean(kiosk.owner);
                          const isSelected = selectedKioskIds.includes(kiosk.id);

                          return (
                            <label
                              key={kiosk.id}
                              aria-disabled={isAssigned}
                              className={`flex items-start gap-3 rounded-lg border p-3 text-xs transition ${
                                isAssigned
                                  ? 'cursor-not-allowed border-neutral-200/80 bg-neutral-50/90 opacity-65'
                                  : isSelected
                                  ? 'cursor-pointer border-emerald-600 bg-white ring-1 ring-emerald-600'
                                  : 'cursor-pointer border-neutral-200 bg-white hover:border-neutral-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                disabled={isAssigned}
                                onChange={() => toggleKiosk(kiosk)}
                                className="mt-0.5 h-4 w-4 rounded border-neutral-300 accent-emerald-600 focus:ring-emerald-600 disabled:cursor-not-allowed"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="font-mono text-[11px] font-semibold text-neutral-950">
                                      {kiosk.id}
                                    </span>
                                    <StatusBadge status={kiosk.status} type="kiosk" size="sm" />
                                  </div>
                                  {isAssigned ? (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-600">
                                      <Lock className="h-2.5 w-2.5" />
                                      Assigned to {kiosk.owner?.fullName}
                                    </span>
                                  ) : isSelected ? (
                                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                                      Selected
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-medium text-emerald-700">
                                      Available
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 truncate font-medium text-neutral-900">
                                  {kiosk.name}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                                  {[kiosk.address || kiosk.location, kiosk.city]
                                    .filter(Boolean)
                                    .join(' · ') || 'Location pending setup'}
                                </p>
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>

                    {selectedKiosks.length > 0 && (
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-neutral-800">
                            Selected for Assignment ({selectedKiosks.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedKioskIds([])}
                            className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900"
                          >
                            Clear selection
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {selectedKiosks.map((kiosk) => (
                            <div
                              key={kiosk.id}
                              className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <Monitor className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                                  <span className="font-semibold text-neutral-950 truncate">
                                    {kiosk.name}
                                  </span>
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-500">
                                  <span className="font-mono text-neutral-700">{kiosk.id}</span>
                                  <span>·</span>
                                  <span className="truncate">
                                    {[kiosk.address || kiosk.location, kiosk.city]
                                      .filter(Boolean)
                                      .join(', ') || 'Location pending'}
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleKiosk(kiosk)}
                                aria-label={`Remove ${kiosk.id}`}
                                className="shrink-0 rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-neutral-500">
                      Already-assigned kiosks are locked to prevent duplicate assignments.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* STEP 3: Password Setup (Optional with Real-Time Validation, Boxed Horizontal+Vertical) */}
            {step === 3 && (
              <div key="step-3" className="animate-kix-step space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 px-4 py-3 text-xs text-neutral-600">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                  <div>
                    <p className="font-medium text-neutral-900">
                      Password is optional for {fullName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-500">
                      Leave both fields blank to send a setup link to{' '}
                      <span className="font-mono text-neutral-700">
                        {info.email.trim().toLowerCase()}
                      </span>{' '}
                      so the buyer can set their own password.
                    </p>
                  </div>
                </div>

                {/* Boxed Password Credentials Section */}
                <div className="rounded-xl border border-neutral-200 bg-neutral-50/40 p-4 space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="wizard-password"
                        className="block text-xs font-medium text-neutral-700"
                      >
                        Password <span className="font-normal text-neutral-400">(optional)</span>
                      </label>
                      <div className="relative">
                        <input
                          id="wizard-password"
                          type={showPassword ? 'text' : 'password'}
                          autoFocus
                          autoComplete="new-password"
                          value={passwordState.password}
                          onChange={(e) => updatePasswordField('password', e.target.value)}
                          placeholder={`Min. ${MIN_PASSWORD_LENGTH} characters`}
                          aria-invalid={Boolean(passwordValidation.passwordError)}
                          className={`${inputClass(passwordInputVisualState)} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute top-1/2 right-2 mt-0.5 -translate-y-1/2 rounded p-1 text-neutral-400 transition hover:text-neutral-700"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {passwordValidation.passwordError ? (
                        <p className="mt-1 text-[11px] text-rose-600">
                          {passwordValidation.passwordError}
                        </p>
                      ) : passwordValidation.isEnteringPassword && passwordValidation.lengthOk ? (
                        <p className="mt-1 text-[11px] text-emerald-700">
                          Password length looks good.
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="wizard-confirm-password"
                        className="block text-xs font-medium text-neutral-700"
                      >
                        Confirm Password{' '}
                        <span className="font-normal text-neutral-400">
                          {passwordValidation.isEnteringPassword ? '(required)' : '(optional)'}
                        </span>
                      </label>
                      <div className="relative">
                        <input
                          id="wizard-confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={passwordState.confirmPassword}
                          onChange={(e) => updatePasswordField('confirmPassword', e.target.value)}
                          placeholder="Re-enter password"
                          aria-invalid={Boolean(passwordValidation.confirmError)}
                          className={`${inputClass(confirmInputVisualState)} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={
                            showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                          }
                          className="absolute top-1/2 right-2 mt-0.5 -translate-y-1/2 rounded p-1 text-neutral-400 transition hover:text-neutral-700"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {passwordValidation.confirmError ? (
                        <p className="mt-1 text-[11px] text-rose-600">
                          {passwordValidation.confirmError}
                        </p>
                      ) : passwordValidation.matches && passwordValidation.lengthOk ? (
                        <p className="mt-1 text-[11px] text-emerald-700">Passwords match.</p>
                      ) : null}
                    </div>
                  </div>

                  {/* Real-Time Password Validation Bar */}
                  <div className="rounded-lg border border-neutral-200 bg-white p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-neutral-700">
                        {passwordValidation.isEnteringPassword
                          ? 'Real-time password check'
                          : 'Email invitation mode'}
                      </p>
                      {passwordValidation.isEnteringPassword && (
                        <button
                          type="button"
                          onClick={clearPasswordFields}
                          className="text-[11px] font-medium text-neutral-500 hover:text-neutral-950"
                        >
                          Clear &amp; use email invite
                        </button>
                      )}
                    </div>

                    {passwordValidation.isEnteringPassword ? (
                      <ul className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                        <li className="flex items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                              passwordValidation.lengthOk
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-rose-300 bg-rose-50 text-rose-600'
                            }`}
                          >
                            {passwordValidation.lengthOk ? (
                              <Check className="h-2.5 w-2.5" />
                            ) : (
                              <X className="h-2.5 w-2.5" />
                            )}
                          </span>
                          <span
                            className={
                              passwordValidation.lengthOk ? 'text-emerald-800' : 'text-rose-700'
                            }
                          >
                            At least {MIN_PASSWORD_LENGTH} characters
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                              passwordValidation.matches
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : passwordState.confirmPassword.length > 0 ||
                                  passwordSubmitAttempted
                                ? 'border-rose-300 bg-rose-50 text-rose-600'
                                : 'border-neutral-300 bg-white text-transparent'
                            }`}
                          >
                            {passwordValidation.matches ? (
                              <Check className="h-2.5 w-2.5" />
                            ) : passwordState.confirmPassword.length > 0 ||
                              passwordSubmitAttempted ? (
                              <X className="h-2.5 w-2.5" />
                            ) : null}
                          </span>
                          <span
                            className={
                              passwordValidation.matches
                                ? 'text-emerald-800'
                                : passwordState.confirmPassword.length > 0 ||
                                  passwordSubmitAttempted
                                ? 'text-rose-700'
                                : 'text-neutral-500'
                            }
                          >
                            Passwords match
                          </span>
                        </li>
                      </ul>
                    ) : (
                      <p className="text-xs text-neutral-500 leading-relaxed">
                        No password entered. Continuing will email an activation link to{' '}
                        <span className="font-medium text-neutral-700">
                          {info.email.trim().toLowerCase()}
                        </span>{' '}
                        so the buyer can set up their own password.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* FINAL REVIEW */}
            {step === 'review' && (
              <div key="step-review" className="animate-kix-step space-y-3.5">
                {submitError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* 1. Buyer Information */}
                <div className="rounded-xl border border-neutral-200 bg-white">
                  <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-2.5">
                    <h3 className="text-xs font-semibold text-neutral-900">
                      1. Buyer Information
                    </h3>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setStep(1)}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-900 disabled:opacity-40"
                    >
                      Edit
                    </button>
                  </div>
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 px-4 py-3 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-[11px] text-neutral-400">Full Name</dt>
                      <dd className="mt-0.5 font-medium text-neutral-950">{fullName}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-400">Email Address</dt>
                      <dd className="mt-0.5 truncate font-medium text-neutral-900">
                        {info.email.trim().toLowerCase()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-400">Username</dt>
                      <dd className="mt-0.5 font-mono text-neutral-800">
                        {info.username.trim()
                          ? `@${info.username.trim().toLowerCase()}`
                          : 'Auto-generated from email'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-400">Company &amp; Phone</dt>
                      <dd className="mt-0.5 text-neutral-800">
                        {[info.companyName.trim() || 'Independent', info.phone.trim()]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* 2. Kiosk Assignment */}
                <div className="rounded-xl border border-neutral-200 bg-white">
                  <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-2.5">
                    <h3 className="text-xs font-semibold text-neutral-900">
                      2. Kiosk Assignment
                    </h3>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setStep(2)}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-900 disabled:opacity-40"
                    >
                      Edit
                    </button>
                  </div>
                  <div className="px-4 py-3 space-y-2">
                    {kioskMode === 'existing' ? (
                      selectedKiosks.map((kiosk) => (
                        <div
                          key={kiosk.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50/60 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] font-semibold text-neutral-950">
                                {kiosk.id}
                              </span>
                              <span className="truncate font-medium text-neutral-800">
                                {kiosk.name}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                              {[kiosk.address || kiosk.location, kiosk.city]
                                .filter(Boolean)
                                .join(' · ') || 'Location pending setup'}
                            </p>
                          </div>
                          <StatusBadge status={kiosk.status} type="kiosk" size="sm" />
                        </div>
                      ))
                    ) : (
                      dedicatedKiosks.map((draft, index) => {
                        const suffix = String(index + 1).padStart(2, '0');
                        const previewId =
                          draft.id.trim().toUpperCase() ||
                          (idBase
                            ? `KIOSK-${idBase}-${suffix} (auto)`
                            : `Auto-generated #${index + 1}`);
                        const previewName =
                          draft.name.trim() ||
                          `KixCleen Vendo — ${fullName}${dedicatedKiosks.length > 1 ? ` — Station ${index + 1}` : ' Branch'}`;
                        return (
                          <div
                            key={index}
                            className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50/60 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] font-semibold text-neutral-950">
                                  {previewId}
                                </span>
                                <span className="truncate font-medium text-neutral-800">
                                  {previewName}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                                {[
                                  draft.address.trim() || `Commercial Station ${index + 1}`,
                                  draft.city.trim() || 'Zamboanga City',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                              New Unit
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 3. Password & Account Setup */}
                <div className="rounded-xl border border-neutral-200 bg-white">
                  <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-2.5">
                    <h3 className="text-xs font-semibold text-neutral-900">
                      3. Password &amp; Account Setup
                    </h3>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setStep(3)}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-900 disabled:opacity-40"
                    >
                      Edit
                    </button>
                  </div>
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 px-4 py-3 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-[11px] text-neutral-400">Password</dt>
                      <dd className="mt-0.5">
                        {passwordValidation.isEnteringPassword ? (
                          <span className="font-mono text-neutral-900">
                            {'•'.repeat(Math.min(passwordState.password.length, 14))}{' '}
                            <span className="font-sans text-[11px] text-neutral-400">
                              ({passwordState.password.length} characters)
                            </span>
                          </span>
                        ) : (
                          <span className="font-medium text-neutral-700">
                            Set via email invitation
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-400">Account Status</dt>
                      <dd className="mt-0.5">
                        {passwordValidation.isEnteringPassword ? (
                          <span className="font-medium text-emerald-700">
                            Active on creation
                          </span>
                        ) : (
                          <span className="font-medium text-amber-700">
                            Invited (setup email sent)
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}

            {/* SUCCESS CONFIRMATION */}
            {step === 'success' && createdResult && (
              <div key="step-success" className="animate-kix-step space-y-4 py-1">
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-950">
                      Buyer account created successfully
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-800">{createdResult.message}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-neutral-200 bg-white">
                  <div className="border-b border-neutral-100 px-4 py-2.5 text-xs font-semibold text-neutral-900">
                    Registered Account Summary
                  </div>
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 px-4 py-3 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-[11px] text-neutral-400">Buyer Name</dt>
                      <dd className="mt-0.5 font-semibold text-neutral-950">
                        {createdResult.buyer.fullName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-400">Account Status</dt>
                      <dd className="mt-0.5">
                        <StatusBadge
                          status={createdResult.usedPassword ? 'active' : 'invited'}
                          type="account"
                          size="sm"
                        />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-400">Email</dt>
                      <dd className="mt-0.5 text-neutral-800">{createdResult.buyer.email}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-400">Username</dt>
                      <dd className="mt-0.5 font-mono text-neutral-900">
                        @{createdResult.buyer.username}
                      </dd>
                    </div>
                  </dl>
                </div>

                {createdResult.buyer.assignedKiosks.length > 0 && (
                  <div className="rounded-xl border border-neutral-200 bg-white">
                    <div className="border-b border-neutral-100 px-4 py-2.5 text-xs font-semibold text-neutral-900">
                      Assigned Kiosk{createdResult.buyer.assignedKiosks.length > 1 ? 's' : ''} (
                      {createdResult.buyer.assignedKiosks.length})
                    </div>
                    <div className="space-y-2 px-4 py-3">
                      {createdResult.buyer.assignedKiosks.map((k) => {
                        const launchUrl = getKioskLaunchUrl(k.id, k.launcherUrl);
                        return (
                          <div
                            key={k.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50/70 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-mono text-[11px] font-semibold text-neutral-950">
                                {k.id}
                              </span>
                              <p className="truncate text-[11px] text-neutral-600">{k.name}</p>
                            </div>
                            <a
                              href={launchUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100"
                            >
                              <Play className="h-2.5 w-2.5 fill-emerald-600 text-emerald-600" />
                              Launch
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-neutral-100 bg-neutral-50/60 px-6 py-4">
            {step === 'success' ? (
              <>
                <button
                  type="button"
                  onClick={resetWizard}
                  className="rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50"
                >
                  Register Another Buyer
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-neutral-950 px-5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800"
                >
                  Done
                </button>
              </>
            ) : (
              <>
                <div>
                  {step === 1 ? (
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50"
                    >
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleBack}
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {step !== 1 && (
                    <button
                      type="button"
                      onClick={onClose}
                      disabled={submitting}
                      className="rounded-full px-3 py-2 text-xs font-medium text-neutral-500 transition hover:text-neutral-900 disabled:opacity-40"
                    >
                      Cancel
                    </button>
                  )}

                  {step === 'review' ? (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Creating Buyer...
                        </>
                      ) : (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Create Buyer
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={
                        step === 3 &&
                        passwordValidation.isEnteringPassword &&
                        !passwordValidation.isValid
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {step === 3 ? 'Review & Continue' : 'Continue'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
