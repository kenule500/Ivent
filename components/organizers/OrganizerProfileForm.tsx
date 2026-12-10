"use client";

import { FormEvent, useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  PROFILE_LIMITS,
  validateOrganizerProfile,
  type OrganizerFieldErrors,
  type OrganizerProfileInput,
} from "@/lib/organizerProfile";

type FormValues = {
  displayName: string;
  slug: string;
  bio: string;
  logoUrl: string;
  websiteUrl: string;
  city: string;
  country: string;
  contactEmail: string;
};

function initialValues(initial?: OrganizerProfileInput): FormValues {
  return {
    displayName: initial?.displayName ?? "",
    slug: initial?.slug ?? "",
    bio: initial?.bio ?? "",
    logoUrl: initial?.logoUrl ?? "",
    websiteUrl: initial?.websiteUrl ?? "",
    city: initial?.location?.city ?? "",
    country: initial?.location?.country ?? "",
    contactEmail: initial?.contactEmail ?? "",
  };
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

export function OrganizerProfileForm({
  initial,
  slugLocked,
  onSaved,
}: {
  initial?: OrganizerProfileInput;
  slugLocked: boolean;
  onSaved?: () => void;
}) {
  const [values, setValues] = useState<FormValues>(() => initialValues(initial));
  const [errors, setErrors] = useState<OrganizerFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const save = useMutation(api.organizerProfiles.upsert);

  const update = (field: keyof FormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(null);
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const candidate: OrganizerProfileInput = {
      displayName: values.displayName,
      slug: values.slug,
      bio: values.bio,
      logoUrl: values.logoUrl || undefined,
      websiteUrl: values.websiteUrl || undefined,
      contactEmail: values.contactEmail || undefined,
      location:
        values.city.trim() || values.country.trim()
          ? { city: values.city, country: values.country }
          : undefined,
    };
    const result = validateOrganizerProfile(candidate);
    if (!result.ok) {
      setErrors(result.errors);
      setFormError("Fix the highlighted fields before saving.");
      return;
    }

    setIsSaving(true);
    setFormError(null);
    try {
      await save(result.value);
      toast.success("Organizer profile saved.");
      onSaved?.();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save the profile.";
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {formError ? (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {formError}
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-display-name">Display name</Label>
          <Input
            id="profile-display-name"
            value={values.displayName}
            onChange={(event) => update("displayName", event.target.value)}
            maxLength={PROFILE_LIMITS.displayNameMax}
            aria-invalid={Boolean(errors.displayName)}
            aria-describedby={errors.displayName ? "profile-display-name-error" : undefined}
            required
          />
          <FieldError id="profile-display-name-error" message={errors.displayName} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="profile-slug">Profile URL</Label>
          <div className="flex items-center rounded-lg border border-input bg-transparent pl-3 focus-within:border-ring">
            <span className="text-sm text-muted-foreground">/organizers/</span>
            <Input
              id="profile-slug"
              value={values.slug}
              onChange={(event) => update("slug", event.target.value.toLowerCase())}
              maxLength={PROFILE_LIMITS.slugMax}
              disabled={slugLocked}
              aria-invalid={Boolean(errors.slug)}
              aria-describedby={errors.slug ? "profile-slug-error" : "profile-slug-help"}
              className="border-0 bg-transparent focus-visible:ring-0"
              required
            />
          </div>
          {errors.slug ? (
            <FieldError id="profile-slug-error" message={errors.slug} />
          ) : (
            <p id="profile-slug-help" className="text-sm text-muted-foreground">
              {slugLocked
                ? "Your URL is permanent because the profile has been published."
                : "Lowercase letters, numbers, and hyphens. It cannot change after your first publish."}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="profile-bio">Bio</Label>
        <Textarea
          id="profile-bio"
          value={values.bio}
          onChange={(event) => update("bio", event.target.value)}
          rows={5}
          maxLength={PROFILE_LIMITS.bioMax}
          aria-invalid={Boolean(errors.bio)}
          aria-describedby={errors.bio ? "profile-bio-error" : "profile-bio-help"}
        />
        <div className="flex justify-between gap-3">
          <FieldError id="profile-bio-error" message={errors.bio} />
          <p id="profile-bio-help" className="ml-auto text-xs text-muted-foreground">
            {values.bio.length}/{PROFILE_LIMITS.bioMax}
          </p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-logo">Logo URL</Label>
          <Input
            id="profile-logo"
            type="url"
            inputMode="url"
            placeholder="https://example.com/logo.png"
            value={values.logoUrl}
            onChange={(event) => update("logoUrl", event.target.value)}
            aria-invalid={Boolean(errors.logoUrl)}
            aria-describedby={errors.logoUrl ? "profile-logo-error" : "profile-logo-help"}
          />
          <FieldError id="profile-logo-error" message={errors.logoUrl} />
          <p id="profile-logo-help" className="text-sm text-muted-foreground">
            Must be a public HTTPS image URL.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="profile-website">Website</Label>
          <Input
            id="profile-website"
            type="url"
            inputMode="url"
            placeholder="https://example.com"
            value={values.websiteUrl}
            onChange={(event) => update("websiteUrl", event.target.value)}
            aria-invalid={Boolean(errors.websiteUrl)}
            aria-describedby={errors.websiteUrl ? "profile-website-error" : undefined}
          />
          <FieldError id="profile-website-error" message={errors.websiteUrl} />
        </div>
      </div>

      <fieldset className="space-y-3 rounded-xl border p-4">
        <legend className="px-1 text-sm font-medium">Location</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="profile-city">City</Label>
            <Input
              id="profile-city"
              value={values.city}
              onChange={(event) => update("city", event.target.value)}
              maxLength={PROFILE_LIMITS.locationMax}
              aria-invalid={Boolean(errors.city)}
              aria-describedby={errors.city ? "profile-city-error" : undefined}
            />
            <FieldError id="profile-city-error" message={errors.city} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-country">Country</Label>
            <Input
              id="profile-country"
              value={values.country}
              onChange={(event) => update("country", event.target.value)}
              maxLength={PROFILE_LIMITS.locationMax}
              aria-invalid={Boolean(errors.country)}
              aria-describedby={errors.country ? "profile-country-error" : undefined}
            />
            <FieldError id="profile-country-error" message={errors.country} />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Enter both fields, or leave both blank to hide your location.
        </p>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="profile-contact-email">Public contact email</Label>
        <Input
          id="profile-contact-email"
          type="email"
          inputMode="email"
          placeholder="hello@example.com"
          value={values.contactEmail}
          onChange={(event) => update("contactEmail", event.target.value)}
          maxLength={PROFILE_LIMITS.contactEmailMax}
          aria-invalid={Boolean(errors.contactEmail)}
          aria-describedby={errors.contactEmail ? "profile-contact-error" : "profile-contact-help"}
        />
        <FieldError id="profile-contact-error" message={errors.contactEmail} />
        <p id="profile-contact-help" className="text-sm text-muted-foreground">
          Shown on your public profile. Your sign-in email is never shown.
        </p>
      </div>

      <Button type="submit" disabled={isSaving}>
        {isSaving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {isSaving ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}
