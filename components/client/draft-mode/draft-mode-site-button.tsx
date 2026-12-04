"use client";

import { DraftModeRevalidateButton } from "@/components/client/draft-mode/draft-mode-revalidate-button";

/**
 * Draft mode banner button that rebuilds every page in a primary navigation, by revalidating its tag (e.g.
 * `TermPrimaryNavigation-5`).
 */
export function DraftModeSiteButton({
  primaryNavigation,
}: {
  primaryNavigation: { __typename: string; id: string; name: string };
}) {
  return (
    <DraftModeRevalidateButton
      tag={`${primaryNavigation.__typename}-${primaryNavigation.id}`}
      label={`Rebuild All ${primaryNavigation.name} Pages`}
      successMessage={`Rebuilt all ${primaryNavigation.name} pages successfully!`}
    />
  );
}
