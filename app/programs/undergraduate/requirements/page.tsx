import { Layout } from "@uoguelph/react-components/layout";
import { Header } from "@/components/server/header";
import { LayoutContent } from "@uoguelph/react-components/layout";
import { Typography } from "@uoguelph/react-components/typography";
import { Footer } from "@uoguelph/react-components/footer";
import { Metadata } from "next";
import { Grid } from "@uoguelph/react-components/grid";
import {
  getUndergraduateAdmissionLocations as getUndergraduateAdmissionLocationsDrupal,
  getUndergraduateAdmissionPrimaryNavigation,
  getUndergraduateAdmissionStudentTypes,
  UndergraduateRequirementNode,
} from "@/data/drupal/undergraduate-admission-requirements";
import { getUndergraduateAdmissionLocations as getUndergraduateAdmissionLocationYaml } from "@/data/yaml/programs/undergraduate";
import UndergraduateAdmissionRequirementsForm from "@/components/client/programs/undergraduate/undergraduate-admission-requirements-form";
import { getUndergraduateMajors } from "@/data/drupal/undergraduate-program";
import { UndergraduateAdmissionRequirementsSidebar } from "@/components/client/programs/undergraduate/undergraduate-admission-requirements-sidebar";
import { slugify } from "@/lib/string-utils";
import { CustomFooter } from "@/components/server/custom-footer";
import React from "react";
import { ContentNode } from "@/data/drupal/nodes/content-node";
import { cacheTag } from "next/cache";
import { DraftModeSiteButton } from "@/components/client/draft-mode/draft-mode-site-button";
import { DraftModeRevalidateButton } from "@/components/client/draft-mode/draft-mode-revalidate-button";

async function getUndergraduateAdmissionLocations() {
  const locationsDrupal = await getUndergraduateAdmissionLocationsDrupal();
  const locationsYaml = await getUndergraduateAdmissionLocationYaml();
  const locations = [...locationsDrupal];

  const drupalSlugs = new Set(locationsDrupal.map((location) => slugify(location.name)));

  for (const locationYaml of locationsYaml) {
    if (!drupalSlugs.has(slugify(locationYaml.name))) {
      locations.push(locationYaml);
    }
  }

  return locations;
}

export const metadata: Metadata = {
  title: "Undergraduate Admission Requirements",
};

// Cached and tagged with the lists the form offers (student types, locations and programs), the general requirements
// the sidebar comes from (through `getPageContent`), and the admission primary navigation.
export default async function ProgramsUndergraduateRequirements() {
  "use cache";

  cacheTag("TermUndergraduateStudentType", "TermAdmissionLocation", "NodeUndergraduateProgram");

  const studentTypes = await getUndergraduateAdmissionStudentTypes();
  const locations = await getUndergraduateAdmissionLocations();
  const programs = await getUndergraduateMajors();
  const { sidebar } = await UndergraduateRequirementNode.getPageContent();
  const primaryNavigation = await getUndergraduateAdmissionPrimaryNavigation();
  cacheTag(...ContentNode.primaryNavigationTags(primaryNavigation));

  return (
    <Layout>
      <Header primaryNavigation={primaryNavigation}></Header>

      {primaryNavigation && <DraftModeSiteButton primaryNavigation={primaryNavigation} />}
      <DraftModeRevalidateButton
        tag={UndergraduateRequirementNode.typename}
        label="Rebuild All Requirements Pages"
        successMessage="Rebuilt all undergraduate admission requirements pages successfully!"
      />

      <LayoutContent>
        <Grid
          template={{
            base: ["minmax(0, 1fr)"],
            md: ["minmax(0, 9fr)", "minmax(0, 3fr)"],
          }}
          gap={{
            x: 10,
            y: 0,
          }}
        >
          <div>
            <Typography type="h1" as="h1" className="block mb-4">
              Undergraduate Admission Requirements
            </Typography>

            <UndergraduateAdmissionRequirementsForm
              studentTypes={studentTypes}
              locations={locations}
              programs={programs}
              isDomesticOnly // Remove when international admission requirements are ready.
            />
          </div>

          <UndergraduateAdmissionRequirementsSidebar sidebar={sidebar} />
        </Grid>
      </LayoutContent>

      {primaryNavigation?.customFooter && <CustomFooter id={primaryNavigation.customFooter.id} />}

      <Footer></Footer>
    </Layout>
  );
}
