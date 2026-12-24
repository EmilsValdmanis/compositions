import { useId, useState, useTransition } from "react";
import { guestNameSchema } from "@compositions/protocol/http";
import Login01Icon from "@hugeicons/core-free-icons/Login01Icon";
import UserCircleIcon from "@hugeicons/core-free-icons/UserCircleIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "#/components/ui/toast";
import { Spinner } from "#/components/ui/spinner";
import { Button } from "#/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "#/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages.js";
import { localizeHref } from "#/paraglide/runtime.js";

export default function SignInButton({ returnTo }: { returnTo?: string }) {
  const id = useId();
  const [isPending, startTransition] = useTransition();
  const [guestOpen, setGuestOpen] = useState(false);
  const [error, setError] = useState("");

  function signIn(name?: string) {
    startTransition(async () => {
      try {
        if (name) {
          const result = await authClient.signInAsGuest(name, localizeHref(returnTo ?? "/"));
          if (result === "limited") setError(m.error_rate_limit_exceeded());
        } else {
          await authClient.signInWithGoogle(returnTo);
        }
      } catch {
        if (name) setError(m.error_sign_in_start());
        else toast.error(m.error_sign_in_start());
      }
    });
  }

  return (
    <div className="grid gap-3">
      <Button onClick={() => signIn()} disabled={isPending} size="hero">
        {isPending && !guestOpen ? (
          <>
            <Spinner data-icon="inline-start" /> {m.authenticating()}
          </>
        ) : (
          <>
            {m.sign_in_google()} <HugeiconsIcon icon={Login01Icon} />
          </>
        )}
      </Button>
      <Dialog
        open={guestOpen}
        onOpenChange={(open) => {
          if (!isPending) {
            setGuestOpen(open);
            setError("");
          }
        }}
      >
        <DialogTrigger render={<Button disabled={isPending} size="lg" variant="raised" />}>
          <HugeiconsIcon icon={UserCircleIcon} />
          {m.play_as_guest()}
        </DialogTrigger>
        <DialogContent
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain"
          showCloseButton={!isPending}
        >
          <DialogHeader>
            <DialogTitle>{m.play_as_guest()}</DialogTitle>
            <DialogDescription>{m.guest_hint()}</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (isPending) return;
              const parsed = guestNameSchema.safeParse(
                new FormData(event.currentTarget).get("name"),
              );
              if (!parsed.success) {
                setError(m.invalid_guest_name());
                return;
              }
              setError("");
              signIn(parsed.data);
            }}
          >
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor={id}>{m.guest_name()}</FieldLabel>
              <Input
                id={id}
                name="name"
                disabled={isPending}
                maxLength={guestNameSchema.maxLength ?? undefined}
                autoComplete="nickname"
                autoCapitalize="words"
                spellCheck={false}
                aria-invalid={!!error}
                aria-describedby={error ? id + "-error" : undefined}
                onChange={() => setError("")}
              />
              {error ? <FieldError id={id + "-error"}>{error}</FieldError> : null}
            </Field>
            <Button type="submit" size="lg" disabled={isPending}>
              {isPending ? <Spinner /> : null}
              {isPending ? m.authenticating() : m.continue()}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
