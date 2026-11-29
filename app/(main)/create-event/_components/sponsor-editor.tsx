"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConvexQuery } from "@/hooks/useConvexQuery";

export interface SponsorValue {
  name: string;
  logo?: string;
}

export const MAX_SPONSORS = 6;
export const MAX_SPONSOR_NAME = 60;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ACCEPTED_LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

interface SponsorEditorProps {
  value: SponsorValue[];
  onChange: (next: SponsorValue[]) => void;
  /** Array-level message from the form schema (too many sponsors). */
  error?: string;
  /** Per-row name errors, aligned with `value`. */
  nameErrors?: Array<string | undefined>;
  /** Mints a Convex upload URL; the editor posts the file itself. */
  getUploadUrl: () => Promise<string>;
}

function LogoPreview({ logo, name }: { logo?: string; name: string }) {
  const { data: url } = useConvexQuery(
    api.events.getImageUrl,
    logo ? { imageSource: logo } : "skip"
  );

  if (!logo) {
    return (
      <span className="text-xs text-muted-foreground" aria-hidden="true">
        No logo
      </span>
    );
  }

  if (!url) {
    return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />;
  }

  return (
    // Plain <img>: logo URLs live on the deployment host, which the Next image
    // loader does not allow (next.config.ts lists Unsplash only).
    <img
      src={url}
      alt={`${name.trim() || "Sponsor"} logo preview`}
      width={40}
      height={40}
      className="h-10 w-10 rounded object-contain"
    />
  );
}

export function SponsorEditor({
  value,
  onChange,
  error,
  nameErrors,
  getUploadUrl,
}: SponsorEditorProps) {
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileTarget, setFileTarget] = useState<number | null>(null);

  const update = (index: number, patch: Partial<SponsorValue>) => {
    onChange(value.map((sponsor, i) => (i === index ? { ...sponsor, ...patch } : sponsor)));
  };

  const addSponsor = () => {
    if (value.length >= MAX_SPONSORS) {
      toast.error(`An event can list at most ${MAX_SPONSORS} sponsors.`);
      return;
    }
    onChange([...value, { name: "" }]);
  };

  const removeSponsor = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  const chooseLogo = (index: number) => {
    setFileTarget(index);
    fileInput.current?.click();
  };

  const uploadLogo = async (index: number, file: File) => {
    if (!ACCEPTED_LOGO_TYPES.includes(file.type)) {
      toast.error("Choose a PNG, JPEG, or WebP logo.");
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      toast.error("Logos must be 2 MB or smaller.");
      return;
    }

    setUploadingIndex(index);

    try {
      const uploadUrl = await getUploadUrl();
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!response.ok) throw new Error("Upload failed. Please try again.");

      const result = (await response.json()) as { storageId?: string };
      if (!result.storageId) throw new Error("Upload failed. Please try again.");

      update(index, { logo: result.storageId });
    } catch (uploadError) {
      toast.error(
        uploadError instanceof Error ? uploadError.message : "Could not upload the logo."
      );
    } finally {
      setUploadingIndex(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label className="text-sm">Sponsors (optional)</Label>
          <p className="text-xs text-muted-foreground">
            Up to {MAX_SPONSORS}. Names appear under each logo on the event page.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addSponsor}
          disabled={value.length >= MAX_SPONSORS}
        >
          <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
          Add sponsor
        </Button>
      </div>

      {value.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          No sponsors added. The event page hides this section when the list is empty.
        </p>
      ) : (
        <ul className="space-y-3">
          {value.map((sponsor, index) => (
            <li
              key={index}
              className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-start"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded border bg-muted/40">
                  {uploadingIndex === index ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogoPreview logo={sponsor.logo} name={sponsor.name} />
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => chooseLogo(index)}
                  disabled={uploadingIndex !== null}
                  aria-label={`Upload logo for sponsor ${index + 1}`}
                >
                  <ImagePlus className="mr-1 h-4 w-4" aria-hidden="true" />
                  {sponsor.logo ? "Replace" : "Add logo"}
                </Button>
              </div>

              <div className="flex-1 space-y-1">
                <Label htmlFor={`sponsor-name-${index}`} className="sr-only">
                  Sponsor {index + 1} name
                </Label>
                <Input
                  id={`sponsor-name-${index}`}
                  placeholder="Sponsor name"
                  maxLength={MAX_SPONSOR_NAME}
                  value={sponsor.name}
                  onChange={(event) => update(index, { name: event.target.value })}
                  aria-invalid={Boolean(nameErrors?.[index])}
                />
                {nameErrors?.[index] ? (
                  <p className="text-sm text-red-400">{nameErrors[index]}</p>
                ) : null}
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeSponsor(index)}
                aria-label={`Remove sponsor ${index + 1}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {error ? <p className="text-sm text-red-400">{error}</p> : null}

      <input
        ref={fileInput}
        type="file"
        accept={ACCEPTED_LOGO_TYPES.join(",")}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          const index = fileTarget;
          event.target.value = "";
          setFileTarget(null);
          if (file && index !== null) void uploadLogo(index, file);
        }}
      />
    </div>
  );
}
