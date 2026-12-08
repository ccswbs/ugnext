import { Layout } from "@uoguelph/react-components/layout";
import { Header } from "@/components/server/header";
import { LayoutContent } from "@uoguelph/react-components/layout";
import { Typography } from "@uoguelph/react-components/typography";
import { Footer } from "@uoguelph/react-components/footer";
import { Metadata, ResolvingMetadata } from "next";
import {
  getUndergraduateAdmissionLocationByPath,
  getUndergraduateAdmissionPrimaryNavigation,
  getUndergraduateAdmissionStudentTypeByPath,
  UndergraduateAdmissionLocation,
  UndergraduateAdmissionStudentType,
  UndergraduateRequirementNode,
} from "@/data/drupal/undergraduate-admission-requirements";
import {
  UNDERGRADUATE_ADMISSION_LOCATIONS_NODE_PATH,
  UNDERGRADUATE_ADMISSION_STUDENT_TYPE_NODE_PATH,
  UNDERGRADUATE_PROGRAMS_NODE_PATH,
} from "@/lib/undergraduate-admission-requirements";
import { notFound, redirect } from "next/navigation";
import { getUndergraduateProgramByPath, UndergraduateProgram } from "@/data/drupal/undergraduate-program";
import { Grid } from "@uoguelph/react-components/grid";
import { Link as LinkComponent } from "@uoguelph/react-components/link";
import { UndergraduateAdmissionRequirementsSidebar } from "@/components/client/programs/undergraduate/undergraduate-admission-requirements-sidebar";
import { List, ListItem } from "@uoguelph/react-components/list";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import React, { Suspense } from "react";
import { Divider } from "@uoguelph/react-components/divider";
import { UndergraduateAdmissionRequirementsSections } from "@/components/client/programs/undergraduate/undergraduate-admission-requirements-sections";
import { getUndergraduateAdmissionLocations as getUndergraduateAdmissionLocationsYaml } from "@/data/yaml/programs/undergraduate";
import { slugify } from "@/lib/string-utils";
import { CustomFooter } from "@/components/server/custom-footer";
import { ContentNode } from "@/data/drupal/nodes/content-node";
import { cacheTag } from "next/cache";
import { DraftModeSiteButton } from "@/components/client/draft-mode/draft-mode-site-button";
import { DraftModeRevalidateButton } from "@/components/client/draft-mode/draft-mode-revalidate-button";
import Loading from "@/app/loading";

type Props = {
  params: Promise<{ slug: string[] }>;
};

// With Cache Components, generateStaticParams must return at least one param so Next.js can validate the route at build
// time. The placeholder isn't a student type, so it renders the 404 page. Every other path is rendered on demand.
const PLACEHOLDER_PARAMS = [{ slug: ["__placeholder__"] }];

export async function generateStaticParams() {
  // Static exports don't use Cache Components, so an empty list is allowed there.
  return process.env.NEXT_STATIC_OUTPUT === "true" ? [] : PLACEHOLDER_PARAMS;
}

async function slugToData(slug: string[]) {
  const studentType = await getUndergraduateAdmissionStudentTypeByPath(
    `${UNDERGRADUATE_ADMISSION_STUDENT_TYPE_NODE_PATH}${slug[0]}`
  );

  if (!studentType) {
    notFound();
  }

  let location = await getUndergraduateAdmissionLocationByPath(
    `${UNDERGRADUATE_ADMISSION_LOCATIONS_NODE_PATH}${slug[1]}`
  );

  if (!location) {
    const locationsYaml = await getUndergraduateAdmissionLocationsYaml();
    const fallback = locationsYaml.find((l) => {
      return slugify(l.name) === slug[1];
    });

    if (fallback) {
      location = fallback;
    } else {
      notFound();
    }
  }

  const program = await getUndergraduateProgramByPath(`${UNDERGRADUATE_PROGRAMS_NODE_PATH}${slug[2]}`);

  if (!program) {
    notFound();
  }

  return {
    studentType,
    location,
    program,
  };
}

function PageTitle({
  studentType,
  location,
  program,
}: {
  studentType: UndergraduateAdmissionStudentType;
  location: UndergraduateAdmissionLocation;
  program: UndergraduateProgram;
}) {
  return (
    <div className="flex flex-col">
      <Typography type="h2" as="h1" className="flex flex-col text-black mb-0 gap-2">
        <span className="font-serif">{program.title} Admission Requirements</span>

        <Typography type="h5" as="span" className="m-0">
          Applicant Type: {studentType.name}
        </Typography>
        <Typography type="h5" as="span" className="m-0">
          Curriculum: {location.name}
        </Typography>
      </Typography>
    </div>
  );
}

export async function generateMetadata({ params }: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const { slug } = await params;
  const { studentType, location, program } = await slugToData(slug);

  return {
    title: `${program.title} Admission Requirements for ${studentType.name} Applicants in ${location.name}`,
  };
}

// params is read inside Suspense so Next.js can prerender a shell for this route and serve it instantly. The rendered
// page is then cached for that URL.
export default function ProgramsUndergraduateRequirementsContent({ params }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <RequirementsPageContent params={params} />
    </Suspense>
  );
}

async function RequirementsPageContent({ params }: Props) {
  const { slug } = await params;
  const { studentType, location, program } = await slugToData(slug);

  // DVM Redirect
  if (Array.isArray(program.degree) && program.degree.some((degree) => degree.id === "5225")) {
    redirect("/ovc/dvm-program-application/");
  }

  return <RequirementsPage studentType={studentType} location={location} program={program} />;
}

/**
 * Renders a requirements page. The output is cached and tagged with the requirements it combines (through
 * `getPageContent`), the student type, location and program it's for, and the admission primary navigation.
 */
async function RequirementsPage({
  studentType,
  location,
  program,
}: {
  studentType: UndergraduateAdmissionStudentType;
  location: UndergraduateAdmissionLocation;
  program: UndergraduateProgram;
}) {
  "use cache";

  // Locations without a path come from YAML rather than Drupal, so they have no tag and don't filter requirements.
  const drupalLocation = location.path ? location : undefined;

  cacheTag(
    ContentNode.getEntityCacheTag(studentType.__typename, studentType.id),
    ContentNode.getEntityCacheTag(program.__typename, program.id),
    ...(drupalLocation ? [ContentNode.getEntityCacheTag(drupalLocation.__typename, drupalLocation.id)] : [])
  );

  const showPaths = await showUnpublishedContent();
  const { sidebar, sections, paths } = await UndergraduateRequirementNode.getPageContent({
    studentType,
    location: drupalLocation,
    program,
  });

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

      <LayoutContent className="pb-8">
        <Grid
          template={{
            base: ["minmax(0, 1fr)"],
            md: ["minmax(0, 9fr)", "minmax(0, 3fr)"],
          }}
          gap={{
            x: 30,
            y: 0,
          }}
        >
          <div>
            <PageTitle studentType={studentType} location={location} program={program} />

            {sections.length <= 0 ? (
              <Typography type="body" as="p">
                Please contact{" "}
                <LinkComponent href="/admission/undergraduate/contact">Undergraduate Admission Services</LinkComponent>{" "}
                for more information on how to apply.
              </Typography>
            ) : (
              <UndergraduateAdmissionRequirementsSections
                sections={sections}
                program={program}
                studentType={studentType}
                location={location}
              />
            )}
          </div>

          <UndergraduateAdmissionRequirementsSidebar
            sidebar={sidebar}
            program={program}
            studentType={studentType}
            location={location}
          />
        </Grid>

        {showPaths && (
          <div>
            <Divider />

            <Typography type="h4" as="h2" className="mt-0">
              The following Undergraduate Admission Requirements were used to build this page
            </Typography>

            <List as="ol">
              {paths.map((path) => (
                <ListItem key={path.url}>
                  <LinkComponent href={path.url}>{path.title}</LinkComponent>
                </ListItem>
              ))}
            </List>
          </div>
        )}
      </LayoutContent>

      {primaryNavigation?.customFooter && <CustomFooter id={primaryNavigation.customFooter.id} />}

      <Footer></Footer>
    </Layout>
  );
}
