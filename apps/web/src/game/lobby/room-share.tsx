import { copyTextToClipboard } from "#/lib/clipboard";
import { useHydrated } from "@tanstack/react-router";
import { toast } from "#/components/ui/toast";
import { useEffect, useState } from "react";
import ChevronDownIcon from "@hugeicons/core-free-icons/ChevronDownIcon";
import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import CopyLinkIcon from "@hugeicons/core-free-icons/CopyLinkIcon";
import QrCodeIcon from "@hugeicons/core-free-icons/QrCodeIcon";
import Share08Icon from "@hugeicons/core-free-icons/Share08Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "#/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "#/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { Spinner } from "#/components/ui/spinner";
import { roomShareUrl } from "#/lib/room-code";
import { m } from "#/paraglide/messages.js";

async function copyText(text: string, successMessage: string) {
  try {
    await copyTextToClipboard(text);
    toast.success(successMessage);
  } catch {
    toast.error(m.clipboard_copy_failed());
  }
}

function InviteCode({ code }: { code: string }) {
  const [qr, setQR] = useState<{ size: number; path: string } | null | "failed">(null);

  useEffect(() => {
    let active = true;
    // Keep room addresses on this device and keep the encoder out of the main bundle.
    void import("qrcode-generator")
      .then(({ default: encode }) => {
        if (!active) return;
        const matrix = encode(0, "M");
        matrix.addData(roomShareUrl(code));
        matrix.make();
        const size = matrix.getModuleCount();
        let path = "";
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            if (!matrix.isDark(y, x)) continue;
            const start = x;
            while (x + 1 < size && matrix.isDark(y, x + 1)) x++;
            path += "M" + start + " " + y + "h" + (x - start + 1) + "v1H" + start + "z";
          }
        }
        setQR({ size, path });
      })
      .catch(() => {
        if (active) setQR("failed");
      });
    return () => {
      active = false;
    };
  }, [code]);

  if (qr === "failed") return <p role="alert">{m.qr_failed()}</p>;
  // A fixed white four-module quiet zone keeps the code readable in both themes.
  return (
    <div className="mx-auto grid aspect-square w-full max-w-[min(16rem,48dvh)] place-items-center rounded-2xl bg-white text-scrim">
      {qr ? (
        <svg
          role="img"
          aria-label={m.invite_qr_label({ code })}
          shapeRendering="crispEdges"
          viewBox={`-4 -4 ${qr.size + 8} ${qr.size + 8}`}
          className="size-full"
        >
          <path d={qr.path} fill="currentColor" />
        </svg>
      ) : (
        <Spinner className="size-6" aria-label={m.loading()} />
      )}
    </div>
  );
}

export function RoomShare({ code }: { code: string }) {
  const copyLink = () => copyText(roomShareUrl(code), m.room_link_copied());
  const [showQR, setShowQR] = useState(false);
  const [open, setOpen] = useState(false);
  const native = useHydrated() && typeof navigator.share === "function";
  async function share() {
    try {
      await navigator.share({ title: m.app_name(), url: roomShareUrl(code) });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setOpen(true);
    }
  }
  const label = (
    <>
      <HugeiconsIcon icon={Share08Icon} strokeWidth={2} data-icon="inline-start" />
      {m.share()}
    </>
  );
  return (
    <div className="flex gap-1">
      {native ? (
        <Button type="button" variant="outline" onClick={() => void share()}>
          {label}
        </Button>
      ) : null}
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size={native ? "icon" : "default"}
              aria-label={native ? m.share_options() : undefined}
            />
          }
        >
          {native ? null : label}
          <HugeiconsIcon
            icon={ChevronDownIcon}
            strokeWidth={2}
            data-icon={native ? undefined : "inline-end"}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={() => setShowQR(true)}>
            <HugeiconsIcon icon={QrCodeIcon} strokeWidth={2} />
            {m.show_qr()}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void copyText(code, m.room_code_copied())}>
            <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} />
            {m.copy_code()}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void copyLink()}>
            <HugeiconsIcon icon={CopyLinkIcon} strokeWidth={2} />
            {m.copy_link()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={showQR} onOpenChange={setShowQR}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{m.scan_invite()}</DialogTitle>
            <DialogDescription>{m.scan_invite_hint()}</DialogDescription>
          </DialogHeader>
          {showQR ? <InviteCode key={code} code={code} /> : null}
          <p className="text-center text-2xl font-extrabold tracking-widest tabular-nums">{code}</p>
          <Button size="lg" onClick={() => void copyLink()}>
            <HugeiconsIcon icon={CopyLinkIcon} />
            {m.copy_link()}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
