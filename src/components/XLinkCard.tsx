import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ACTIVE_EVENT, isDrivingNow, readActive } from "@/lib/active-trip";
import { browserMode, openInBrowser } from "@/lib/inapp-browser";

/**
 * Just a button to X: in the installed app it opens in the app's own window, isolated from
 * Chrome's cookies; on the web, in a new tab. Closed while driving.
 */
export function XLinkCard() {
  const [driving, setDriving] = useState(false);
  useEffect(() => {
    const check = () => setDriving(isDrivingNow(readActive()));
    check();
    const timer = window.setInterval(check, 5000);
    window.addEventListener(ACTIVE_EVENT, check);
    window.addEventListener("storage", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(ACTIVE_EVENT, check);
      window.removeEventListener("storage", check);
    };
  }, []);

  // Known only in the browser, after the first render (the bridge is not there on the server).
  const [mode, setMode] = useState<"inapp" | "needs-update" | "tab">("tab");
  useEffect(() => setMode(browserMode()), []);

  if (driving) return null;

  const open = async () => {
    // Read it again at the tap: the card may not have caught up with a trip that just started.
    if (isDrivingNow(readActive())) return;
    const result = await openInBrowser();
    if (result === "needs-update")
      toast.error("האפליקציה המותקנת ישנה. התקן את הגרסה החדשה כדי לפתוח את X בתוכה.");
    else if (result === "failed") toast.error("לא הצלחנו לפתוח את X");
  };

  return (
    <Card>
      <CardContent className="space-y-1 p-4">
        <Button
          className="h-12 w-full gap-2 font-bold"
          onClick={() => void open()}
          variant="secondary"
        >
          <ExternalLink className="h-4 w-4" />
          פתח את X
        </Button>
        {mode === "needs-update" && (
          <p className="text-center text-xs text-muted-foreground">
            האפליקציה המותקנת ישנה; עדכון יוסיף חלון נפרד בתוך האפליקציה.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
