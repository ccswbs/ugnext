import { Layout, LayoutContent } from "@uoguelph/react-components/layout";
import { Header } from "@/components/server/header";
import { Typography } from "@uoguelph/react-components/typography";
import { Footer } from "@uoguelph/react-components/footer";
import { Metadata } from "next";
import { Grid } from "@uoguelph/react-components/grid";
import {
  getGeneralAdmissionRequirementPageContent,
  getUndergraduateAdmissionLocations,
  getUndergraduateAdmissionPrimaryNavigation,
  getUndergraduateAdmissionStudentTypes,
} from "@/data/drupal/undergraduate-admission-requirements";
import UndergraduateAdmissionRequirementsForm from "@/components/client/programs/undergraduate/undergraduate-admission-requirements-form";
import { getUndergraduateMajors } from "@/data/drupal/undergraduate-program";
import { UndergraduateAdmissionRequirementsSidebar } from "@/components/client/programs/undergraduate/undergraduate-admission-requirements-sidebar";
import { CustomFooter } from "@/components/server/custom-footer";
import React from "react";

export const dynamic = "force-dynamic"; // REMOVE BEFORE MERGING

export const metadata: Metadata = {
  title: "Undergraduate Admission Requirements",
};

export default async function ProgramsUndergraduateRequirements() {
  const studentTypes = await getUndergraduateAdmissionStudentTypes();
  const locations = await getUndergraduateAdmissionLocations();
  const programs = await getUndergraduateMajors();
  const { sidebar } = await getGeneralAdmissionRequirementPageContent();
  const primaryNavigation = await getUndergraduateAdmissionPrimaryNavigation();

  return (
    <Layout>
      <Header primaryNavigation={primaryNavigation}></Header>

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
