"use client";

import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import { Check, Copy, Loader2, Mail, Send } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ASSIGNABLE_EVENT_ROLES,
  EVENT_ROLE_DESCRIPTIONS,
  EVENT_ROLE_LABELS,
  inviteFormSchema,
  type AssignableEventRole,
} from "@/lib/event-team";

interface InviteDialogProps {
  eventId: Id<"events">;
  eventTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface InviteResult {
  url: string;
  emailSent: boolean;
}

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

export function InviteDialog({
  eventId,
  eventTitle,
  open,
  onOpenChange,
}: InviteDialogProps) {
  const createInvite = useAction(api.eventTeamNode.createInvite);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AssignableEventRole>("co_organizer");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<InviteResult | null>(null);
  const [copied, setCopied] = useState(false);

  const reset = () => {
    setEmail("");
    setRole("co_organizer");
    setFieldErrors({});
    setResult(null);
    setCopied(false);
    setIsSubmitting(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && isSubmitting) return;
    if (!next) reset();
    onOpenChange(next);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = inviteFormSchema.safeParse({ email, role });
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        errors[String(issue.path[0])] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const response = await createInvite({
        eventId,
        email: parsed.data.email,
        role: parsed.data.role,
      });
      setResult({ url: response.url, emailSent: response.emailSent });
      toast.success(
        response.emailSent
          ? "Invitation sent"
          : "Invitation created, but the email could not be sent"
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create invitation."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    const ok = await copyText(result.url);
    setCopied(ok);
    if (ok) toast.success("Invite link copied");
    else toast.error("Could not copy. Select the link and copy it manually.");
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a teammate</DialogTitle>
          <DialogDescription>
            Give someone a role on <span className="font-medium text-foreground">{eventTitle}</span>.
            They will get a single-use link by email.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm">
              <p className="flex items-center gap-2 font-medium">
                {result.emailSent ? (
                  <Mail className="size-4 text-emerald-500" />
                ) : (
                  <Send className="size-4 text-amber-500" />
                )}
                {result.emailSent
                  ? "Invitation email sent"
                  : "Email not sent - share this link manually"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                For privacy, this link is shown only once. It expires in 7 days.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="invite-link">Invite link</Label>
              <div className="flex gap-2">
                <Input
                  id="invite-link"
                  readOnly
                  value={result.url}
                  onFocus={(event) => event.currentTarget.select()}
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => void handleCopy()}
                  aria-label="Copy invite link"
                >
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="invite-email">Email address</Label>
              <Input
                id="invite-email"
                type="email"
                autoComplete="email"
                placeholder="teammate@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                disabled={isSubmitting}
                autoFocus
              />
              {fieldErrors.email && (
                <p className="text-xs text-destructive">{fieldErrors.email}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="invite-role">Role</Label>
              <Select
                value={role}
                onValueChange={(value) => {
                  if (value) setRole(value as AssignableEventRole);
                }}
                disabled={isSubmitting}
              >
                <SelectTrigger id="invite-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ASSIGNABLE_EVENT_ROLES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {EVENT_ROLE_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {EVENT_ROLE_DESCRIPTIONS[role]}
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="gap-2">
                {isSubmitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                Send invitation
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
