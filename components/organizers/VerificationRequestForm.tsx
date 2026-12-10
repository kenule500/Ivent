"use client";

import { FormEvent, useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { Loader2, LockKeyhole } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  PROFILE_LIMITS,
  validateVerificationRequest,
  type OrganizerFieldErrors,
  type VerificationRequestInput,
} from "@/lib/organizerProfile";

type FormValues = {
  legalName: string;
  businessEmail: string;
  businessUrl: string;
  evidenceNote: string;
};

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

export function VerificationRequestForm({ onSubmitted }: { onSubmitted?: () => void }) {
  const [values, setValues] = useState<FormValues>({
    legalName: "",
    businessEmail: "",
    businessUrl: "",
    evidenceNote: "",
  });
  const [errors, setErrors] = useState<OrganizerFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submit = useMutation(api.organizerVerification.submit);

  const update = (field: keyof FormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(null);
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const candidate: VerificationRequestInput = {
      legalName: values.legalName,
      businessEmail: values.businessEmail,
      businessUrl: values.businessUrl || undefined,
      evidenceNote: values.evidenceNote,
    };
    const result = validateVerificationRequest(candidate);
    if (!result.ok) {
      setErrors(result.errors);
      setFormError("Fix the highlighted fields before submitting.");
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      await submit(result.value);
      toast.success("Verification request submitted.");
      onSubmitted?.();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not submit the request.";
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <div className="flex gap-3 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
        <LockKeyhole aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <p>These details are visible only to you and platform reviewers. They never appear on your public profile.</p>
      </div>

      {formError ? (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {formError}
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="verification-legal-name">Legal or registered business name</Label>
          <Input
            id="verification-legal-name"
            value={values.legalName}
            onChange={(event) => update("legalName", event.target.value)}
            maxLength={PROFILE_LIMITS.legalNameMax}
            aria-invalid={Boolean(errors.legalName)}
            aria-describedby={errors.legalName ? "verification-legal-name-error" : undefined}
            required
          />
          <FieldError id="verification-legal-name-error" message={errors.legalName} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="verification-business-email">Business email</Label>
          <Input
            id="verification-business-email"
            type="email"
            inputMode="email"
            value={values.businessEmail}
            onChange={(event) => update("businessEmail", event.target.value)}
            maxLength={PROFILE_LIMITS.businessEmailMax}
            aria-invalid={Boolean(errors.businessEmail)}
            aria-describedby={errors.businessEmail ? "verification-business-email-error" : undefined}
            required
          />
          <FieldError id="verification-business-email-error" message={errors.businessEmail} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="verification-business-url">Business website (optional)</Label>
        <Input
          id="verification-business-url"
          type="url"
          inputMode="url"
          placeholder="https://example.com"
          value={values.businessUrl}
          onChange={(event) => update("businessUrl", event.target.value)}
          aria-invalid={Boolean(errors.businessUrl)}
          aria-describedby={errors.businessUrl ? "verification-business-url-error" : undefined}
        />
        <FieldError id="verification-business-url-error" message={errors.businessUrl} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="verification-evidence">Evidence note</Label>
        <Textarea
          id="verification-evidence"
          value={values.evidenceNote}
          onChange={(event) => update("evidenceNote", event.target.value)}
          rows={6}
          maxLength={PROFILE_LIMITS.evidenceMax}
          aria-invalid={Boolean(errors.evidenceNote)}
          aria-describedby={errors.evidenceNote ? "verification-evidence-error" : "verification-evidence-help"}
          required
        />
        <div className="flex justify-between gap-3">
          <FieldError id="verification-evidence-error" message={errors.evidenceNote} />
          <p id="verification-evidence-help" className="ml-auto text-xs text-muted-foreground">
            {values.evidenceNote.length}/{PROFILE_LIMITS.evidenceMax}
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          Tell the reviewer what you operate and how they can confirm it. Include a registration or listing reference if you have one.
        </p>
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {isSubmitting ? "Submitting…" : "Submit for review"}
      </Button>
    </form>
  );
}
