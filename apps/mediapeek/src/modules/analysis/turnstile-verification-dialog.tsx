import type { Ref } from "react"

import { Modal } from "~/components/controls"
import { TurnstileWidget } from "~/components/turnstile-widget"
import type { TurnstileWidgetHandle } from "~/components/turnstile-widget"

interface TurnstileVerificationDialogProps {
  readonly siteKey: string
  readonly open: boolean
  readonly widgetRef: Ref<TurnstileWidgetHandle>
  readonly onOpenChange: (open: boolean) => void
  readonly onVerify: (token: string) => void
  readonly onError: () => void
  readonly onExpire: () => void
}

export const TurnstileVerificationDialog = ({
  open,
  siteKey,
  widgetRef,
  onOpenChange,
  onVerify,
  onError,
  onExpire,
}: TurnstileVerificationDialogProps) => (
  <Modal open={open} onOpenChange={onOpenChange} title="Verify Before Analysis">
    <p>Complete the security check to continue.</p>{" "}
    <div className="flex min-h-16.25 justify-center">
      {import.meta.env.DEV && import.meta.env.VITE_DEV_SEED === "1" && siteKey === "seed-challenge" ? (
        <button type="button" onClick={() => onVerify("offline")}>
          Complete simulated verification
        </button>
      ) : (
        <TurnstileWidget siteKey={siteKey} ref={widgetRef} onVerify={onVerify} onError={onError} onExpire={onExpire} />
      )}
    </div>
  </Modal>
)
