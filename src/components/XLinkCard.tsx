import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ACTIVE_EVENT, isDrivingNow, readActive } from "@/lib/active-trip";

/**
 * Just a link to X, in the regular browser (no in-app window, no address bar — that
 * whole feature was tried and removed twice). Closed while driving, like the browser card was.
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

  if (driving) return null;

  return (
    <Card>
      <CardContent className="p-4">
        <Button asChild variant="secondary" className="h-12 w-full gap-2 font-bold">
          <a href="https://x.com/" target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4" />
            פתח את X
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}
