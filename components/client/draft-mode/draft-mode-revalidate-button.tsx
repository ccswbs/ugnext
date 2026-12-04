"use client";

import { createPortal } from "react-dom";
import { Button } from "@uoguelph/react-components/button";
import { useEffect, useState } from "react";
import { toast } from "@uoguelph/react-components/toaster";

/**
 * A button in the draft mode banner that revalidates a cache tag, refreshing every page that carries it.
 */
export function DraftModeRevalidateButton({
  tag,
  label,
  successMessage,
}: {
  tag: string;
  label: string;
  successMessage: string;
}) {
  const [containerExists, setContainerExists] = useState<boolean>(false);
  const [revalidating, setRevalidating] = useState(false);

  const revalidate = async () => {
    setRevalidating(true);
    const res = await fetch(`/api/revalidate?tags=${encodeURIComponent(tag)}`);

    if (res.ok) {
      toast.success(successMessage);
    } else {
      toast.error("Failed to rebuild pages.");
    }

    setRevalidating(false);
  };

  useEffect(() => {
    setContainerExists(Boolean(document.getElementById("uofg-draft-mode-banner-extra-buttons")));
  }, []);

  return (
    <>
      {containerExists &&
        createPortal(
          <Button color="yellow" className="p-2" onClick={revalidate} disabled={revalidating} as="button">
            {label}
          </Button>,
          // @ts-expect-error We check the element exists in the useEffect, so this will never be null but TypeScript doesn't know that
          document.getElementById("uofg-draft-mode-banner-extra-buttons")
        )}
    </>
  );
}
