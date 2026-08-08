import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";

export function InstallAppButton() {
  const { canInstall, isIosSafari, promptInstall } = useInstallPrompt();
  const [iosOpen, setIosOpen] = useState(false);

  if (!canInstall && !isIosSafari) return null;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => (isIosSafari ? setIosOpen(true) : promptInstall())}
        title="Install APM HRMS on this device"
      >
        <Download className="h-4 w-4" />
        <span className="hidden sm:inline">Install app</span>
      </Button>

      <Dialog open={iosOpen} onOpenChange={setIosOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add APM HRMS to Home Screen</DialogTitle>
            <DialogDescription>
              In Safari, tap the <strong>Share</strong> button, then choose
              <strong> Add to Home Screen</strong>. The app will open in its own
              window like a native app.
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </>
  );
}
