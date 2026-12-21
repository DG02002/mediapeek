import { TurnstileWidget } from "~/components/turnstile-widget"
import { Button } from "~/components/ui/button"
import { Dialog, DialogPopup, DialogHeader, DialogTitle, DialogDescription, DialogPanel } from "~/components/ui/dialog"
import type { TurnstileVerification } from "~/modules/analysis/use-turnstile-verification"

interface TurnstileTokenDialogProps {
  readonly verification: TurnstileVerification
  readonly onCancel?: () => void
  readonly onError?: () => void
  readonly onVerified?: (token: string) => void
}

export const TurnstileTokenDialog = ({ verification, onCancel, onError, onVerified }: TurnstileTokenDialogProps) => {
  if (!verification.enabled) return null
  const { inputRef, widgetRef, isOpen, setIsOpen, settle } = verification
  const clearInput = () => {
    if (inputRef.current) {
      inputRef.current.value = ""
    }
  }
  const verify = (token: string) => {
    if (inputRef.current) {
      inputRef.current.value = token
    }
    settle(token)
    setIsOpen(false)
    onVerified?.(token)
  }
  return (
    <>
      <input type="hidden" name="cf-turnstile-response" ref={inputRef} />
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open)
          if (!open) {
            settle(null)
            onCancel?.()
          }
        }}
      >
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>Verify Before Analysis</DialogTitle>
            <DialogDescription>Analysis is waiting for the security check.</DialogDescription>
          </DialogHeader>
          <DialogPanel>
            {import.meta.env.DEV &&
            import.meta.env.VITE_DEV_SEED === "1" &&
            verification.siteKey === "seed-challenge" ? (
              <Button onClick={() => verify("offline")}>Complete simulated verification</Button>
            ) : (
              <TurnstileWidget
                siteKey={verification.siteKey}
                ref={widgetRef}
                onVerify={verify}
                onError={() => {
                  clearInput()
                  settle(null)
                  setIsOpen(false)
                  onError?.()
                }}
                onExpire={() => {
                  clearInput()
                  settle(null)
                }}
              />
            )}
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </>
  )
}
