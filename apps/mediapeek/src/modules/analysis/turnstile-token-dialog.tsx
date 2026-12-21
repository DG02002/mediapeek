import { TurnstileWidget } from "~/components/turnstile-widget"
import {
  AlertDialog,
  AlertDialogPopup,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogClose,
  AlertDialogFooter,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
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
      <AlertDialog
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open)
          if (!open) {
            settle(null)
            onCancel?.()
          }
        }}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>Verify Before Analysis</AlertDialogTitle>
            <AlertDialogDescription>Analysis is waiting for the security check.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="min-h-0 overflow-auto px-6 pb-6">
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
          </div>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button type="button" variant="ghost" />}>Cancel</AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  )
}
