import { handleGraphQLError, query } from "@/lib/apollo";
import { gql } from "@/lib/graphql";
import type {
  AdmissionLocationFragment,
  UndergraduateAdmissionRequirementFragment,
  UndergraduateAdmissionStudentTypeFragment,
  UndergraduateAdmissionRequirementSectionFragment,
  UndergraduateAdmissionLocationsQueryVariables,
} from "@/lib/graphql/types";
import type { TermAdmissionLocation } from "@/lib/graphql/schema-types";
import { getRoute } from "@/data/drupal/route";
import { UndergraduateProgram } from "@/data/drupal/undergraduate-program";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { getPrimaryNavigation } from "@/data/drupal/primary-navigation";
import { cacheLife, cacheTag } from "next/cache";
import { ContentNode, type ContentNodeClass } from "@/data/drupal/nodes/content-node";

export type UndergraduateAdmissionStudentType = UndergraduateAdmissionStudentTypeFragment;

export async function getUndergraduateAdmissionStudentTypes() {
  const { data, error } = await query({
    query: gql(/* gql */ `
      query UndergraduateAdmissionStudentTypes {
        termUndergraduateStudentTypes(first: 100) {
          nodes {
            __typename
            ...UndergraduateAdmissionStudentType
          }
        }
      }
    `),
  });

  if (error) {
    handleGraphQLError(error);
  }

  if (!data) {
    return [];
  }

  return data.termUndergraduateStudentTypes.nodes as UndergraduateAdmissionStudentType[];
}

export async function getUndergraduateAdmissionStudentTypeByPath(path: string) {
  const route = await getRoute(path);

  if (!route) {
    return null;
  }

  if (route.__typename !== "RouteInternal") {
    return null;
  }

  if (!route.entity) {
    return null;
  }

  if (route.entity.__typename !== "TermUndergraduateStudentType") {
    return null;
  }

  return route.entity as UndergraduateAdmissionStudentType;
}

export type UndergraduateAdmissionLocationType = "domestic" | "international" | "curriculum";

export type UndergraduateAdmissionLocation = AdmissionLocationFragment & {
  type: UndergraduateAdmissionLocationType;
};

export async function getUndergraduateAdmissionLocations() {
  const locationsQuery = gql(/* gql */ `
    query UndergraduateAdmissionLocations($after: Cursor = "") {
      termAdmissionLocations(first: 100, after: $after) {
        nodes {
          __typename
          ...AdmissionLocation
        }
        pageInfo {
          endCursor
          hasNextPage
        }
      }
    }
  `);

  let cursor: string | null = "";
  let hasNextPage = true;
  const locations: UndergraduateAdmissionLocation[] = [];

  while (hasNextPage) {
    const variables: UndergraduateAdmissionLocationsQueryVariables = { after: cursor };
    const { data, error } = await query({
      query: locationsQuery,
      variables,
    });

    if (error) {
      handleGraphQLError(error);
    }

    if (data) {
      const values = data.termAdmissionLocations.nodes
        .filter(
          (node) => node.name != "Provinces and Territories" && node.name != "Curriculums" && node.name != "Countries"
        )
        .map((node) => ({
          ...node,
          type: node.type as UndergraduateAdmissionLocationType,
        }));

      locations.push(...values);
      hasNextPage = data.termAdmissionLocations.pageInfo.hasNextPage;
      cursor = data.termAdmissionLocations.pageInfo.endCursor;
    } else {
      hasNextPage = false;
      console.warn("Undergraduate Requirement Locations: failed to retrieve all locations, showing partial results.");
    }
  }

  return locations.toSorted((a, b) => a.weight - b.weight);
}

export async function getUndergraduateAdmissionLocationByPath(path: string) {
  const route = await getRoute(path);

  if (!route) {
    return null;
  }

  if (route.__typename !== "RouteInternal") {
    return null;
  }

  if (!route.entity) {
    return null;
  }

  if (route.entity.__typename !== "TermAdmissionLocation") {
    return null;
  }

  return route.entity as UndergraduateAdmissionLocation;
}

export const UNDERGRADUATE_ADMISSION_REQUIREMENT_SIDEBAR_BUTTON_FRAGMENT = gql(/* gql */ `
  fragment UndergraduateAdmissionRequirementSidebarButton on ParagraphUndergradReqSidebarButton {
    __typename
    id
    link {
      title
      url
    }
    fontAwesomeIcon
  }
`);

export const UNDERGRADUATE_ADMISSION_REQUIREMENT_SECTION_FRAGMENT = gql(/* gql */ `
  fragment UndergraduateAdmissionRequirementSection on ParagraphUndergradReqsSection {
    __typename
    type {
      ... on TermUndergradReqSecType {
        name
        weight
        parent {
          __typename
          ... on TermUndergradReqSecType {
            name
            weight
          }
        }
      }
    }
    overrides
    content {
      processed
    }
  }
`);

export const UNDERGRADUATE_ADMISSION_REQUIREMENT_FRAGMENT = gql(/* gql */ `
  fragment UndergraduateAdmissionRequirement on NodeUndergraduateRequirement {
    __typename
    id
    title
    path
    status
    type {
      __typename
    }
    location {
      __typename
    }
    program {
      __typename
    }
    sidebar {
      ...UndergraduateAdmissionRequirementSidebarButton
    }
    sections {
      ...UndergraduateAdmissionRequirementSection
    }
  }
`);

export type UndergraduateAdmissionRequirement = UndergraduateAdmissionRequirementFragment & {
  rank: number;
};

export type UndergraduateAdmissionRequirementSidebar = NonNullable<UndergraduateAdmissionRequirement["sidebar"]>;
export type UndergraduateAdmissionRequirementSection = {
  title: string;
  content: string;
  weight: number;
  subSections: UndergraduateAdmissionRequirementSection[];
};

/** The undergraduate admission primary navigation, shown on every requirements page. */
export const UNDERGRADUATE_ADMISSION_PRIMARY_NAVIGATION_ID = "499";

/**
 * Undergraduate admission requirements (`NodeUndergraduateRequirement`). They have no page of their own. Each
 * requirements page combines every requirement matching a student type, location and program.
 */
export class UndergraduateRequirementNode extends ContentNode {
  static readonly typename = "NodeUndergraduateRequirement";

  /**
   * Fetches a requirement by its node id, without caching, and ranks it: the more specific a requirement, the lower its
   * rank. In draft mode, fetches the latest revision and includes unpublished requirements.
   */
  static async load(id: string): Promise<UndergraduateAdmissionRequirement | null> {
    const showUnpublished = await showUnpublishedContent();

    const { data, error } = await query({
      query: gql(/* gql */ `
        query UndergraduateAdmissionRequirement($id: ID!, $revision: ID!) {
          nodeUndergraduateRequirement(id: $id, revision: $revision) {
            ...UndergraduateAdmissionRequirement
          }
        }
      `),
      variables: {
        id: id,
        revision: showUnpublished ? "latest" : "current",
      },
    });

    if (error) {
      handleGraphQLError(error);
    }

    const requirement = data?.nodeUndergraduateRequirement;

    if (!requirement) {
      return null;
    }

    if (!requirement.status && !showUnpublished) {
      return null;
    }

    let rank = 0;

    for (const value of [requirement.type, requirement.location, requirement.program]) {
      if (value === null) {
        rank += 2;
      }

      if (Array.isArray(value) && value.length > 1) {
        rank += 1;
      }
    }

    return { ...requirement, rank };
  }

  /**
   * Cached `load`, tagged with the requirement's tag (e.g. `NodeUndergraduateRequirement-123`). In draft mode the
   * cache is bypassed.
   */
  static async fetch(id: string): Promise<UndergraduateAdmissionRequirement | null> {
    "use cache";

    const requirement = await UndergraduateRequirementNode.load(id);

    if (!requirement) {
      // Covers missing requirements, unpublished requirements and Drupal errors. Keep these briefly so a requirement
      // that is published or recovers shows up soon, even without a revalidation.
      cacheTag(ContentNode.getEntityCacheTag(UndergraduateRequirementNode.typename, id));
      cacheLife("minutes");
      return null;
    }

    cacheTag(...UndergraduateRequirementNode.getCacheTags(requirement));
    return requirement;
  }

  /**
   * The cached content of a requirements page: the sidebar, sections and source requirements combined from every
   * requirement matching the given student type, location and program. With no filters, returns the general
   * requirements.
   */
  static async getPageContent({
    studentType,
    location,
    program,
  }: {
    studentType?: UndergraduateAdmissionStudentType;
    location?: UndergraduateAdmissionLocation;
    program?: UndergraduateProgram;
  } = {}) {
    return getRequirementPageContent(
      studentType ? { id: studentType.id, name: studentType.name } : null,
      location?.name ?? null,
      program?.id ?? null
    );
  }

  /**
   * The requirement's own tag, e.g. `NodeUndergraduateRequirement-123`.
   */
  static getCacheTags(requirement: UndergraduateAdmissionRequirement) {
    return [ContentNode.getEntityCacheTag(requirement.__typename, requirement.id)];
  }

  /**
   * The tags to revalidate when a requirement changes: its own tag, which every page built from it carries, plus a tag
   * that reaches the pages it should now be part of.
   *
   * Every page lookup has a program and a student type, so a requirement for a program refreshes that program's pages
   * (`NodeUndergraduateRequirement:NodeUndergraduateProgram-12`), else one for a student type refreshes that type's
   * pages. A requirement for neither applies broadly, so it refreshes every requirements page through the
   * `NodeUndergraduateRequirement` list tag. Locations aren't used, since they can match through parent terms.
   *
   * This can still miss a page, e.g. when a requirement moves between programs. The draft mode "Rebuild All
   * Requirements Pages" button revalidates the list tag to cover that.
   */
  static async getRevalidationTags(id: string) {
    const typename = UndergraduateRequirementNode.typename;
    const tags = [ContentNode.getEntityCacheTag(typename, id)];

    const { data, error } = await query({
      query: gql(/* gql */ `
        query UndergraduateRequirementRevalidationTerms($id: ID!) {
          nodeUndergraduateRequirement(id: $id) {
            type {
              __typename
              id
            }
            program {
              __typename
              ... on NodeUndergraduateProgram {
                id
              }
            }
          }
        }
      `),
      variables: { id },
    });

    if (error) {
      console.error(`GraphQL Error: failed to retrieve terms for undergraduate requirement ${id}:\n\t${error}\n`);
    }

    const requirement = data?.nodeUndergraduateRequirement;

    if (!requirement) {
      // Deleted, or Drupal failed. Refresh every requirements page to be safe.
      return [...tags, typename];
    }

    const programs = (requirement.program ?? []).filter((program) => "id" in program);

    if (programs.length > 0) {
      return [...tags, ...ContentNode.termTags(programs, typename)];
    }

    if (requirement.type && requirement.type.length > 0) {
      return [...tags, ...ContentNode.termTags(requirement.type, typename)];
    }

    return [...tags, typename];
  }
}

UndergraduateRequirementNode satisfies ContentNodeClass<UndergraduateAdmissionRequirement>;

/**
 * The node ids of requirements matching the filters, without caching.
 */
async function getRequirementIDs(studentType: string | null, location: string | null, program: string | null) {
  const { data, error } = await query({
    query: gql(/* gql */ `
      query UndergraduateAdmissionRequirementsIDs($studentType: String, $location: String, $program: Float) {
        undergraduateAdmissionRequirements(
          filter: { student_type: $studentType, location: $location, program: $program }
        ) {
          results {
            ... on NodeUndergraduateRequirement {
              id
            }
          }
        }
      }
    `),
    variables: {
      studentType,
      location,
      program: program ? Number.parseFloat(program) : null,
    },
  });

  if (error) {
    handleGraphQLError(error);
  }

  return (
    data?.undergraduateAdmissionRequirements?.results
      .map((result) => (result.__typename === "NodeUndergraduateRequirement" ? result.id : null))
      .filter((id) => id !== null) ?? []
  );
}

/**
 * Cached page content for `UndergraduateRequirementNode.getPageContent`.
 *
 * Tagged with each requirement's own tag (through `fetch`), a scoped tag for the student type and program (e.g.
 * `NodeUndergraduateRequirement:NodeUndergraduateProgram-12`) so new requirements for them show up, and the
 * `NodeUndergraduateRequirement` list tag, which refreshes every requirements page.
 */
async function getRequirementPageContent(
  studentType: { id: string; name: string } | null,
  location: string | null,
  program: string | null
) {
  "use cache";

  const typename = UndergraduateRequirementNode.typename;

  cacheTag(
    typename,
    ...ContentNode.termTags(
      [
        ...(studentType ? [{ __typename: "TermUndergraduateStudentType", id: studentType.id }] : []),
        ...(program ? [{ __typename: "NodeUndergraduateProgram", id: program }] : []),
      ],
      typename
    )
  );

  const ids = await getRequirementIDs(studentType?.name ?? null, location, program);
  const requirements = (await Promise.all(ids.map((id) => UndergraduateRequirementNode.fetch(id))))
    .filter((requirement) => requirement !== null)
    .sort((a, b) => a.rank - b.rank);

  const paths: { title: string; url: string }[] = [];
  const sidebarTitles = new Set<string>();
  const sidebar: UndergraduateAdmissionRequirementSidebar = [];
  const sectionsMap = new Map<
    string,
    (UndergraduateAdmissionRequirementSectionFragment & { requirementIndex: number; sectionIndex: number })[]
  >();

  for (const [requirementIndex, requirement] of requirements.entries()) {
    paths.push({
      title: requirement.title,
      url: `${process.env.NEXT_PUBLIC_DRUPAL_BASE_URL}${requirement.path}`,
    });

    // Only include the higher ranking sidebar buttons if there is multiple with the same title.
    if (requirement.sidebar && requirement.sidebar.length > 0) {
      for (const button of requirement.sidebar) {
        if (button.link.title && !sidebarTitles.has(button.link.title)) {
          sidebar.push(button);
          sidebarTitles.add(button.link.title);
        }
      }
    }

    if (requirement.sections && requirement.sections.length > 0) {
      for (const [sectionIndex, section] of requirement.sections.entries()) {
        const type = section.type.name;

        if (!sectionsMap.has(type)) {
          sectionsMap.set(type, []);
        }

        sectionsMap.get(type)?.push({ ...section, requirementIndex, sectionIndex });
      }
    }
  }

  const sectionsByType = new Map<string, UndergraduateAdmissionRequirementSection>();

  for (const entry of sectionsMap.entries()) {
    const overrideIndex = entry[1].findIndex((section) => section.overrides === true);

    const reducedSections = overrideIndex === -1 ? entry[1] : entry[1].slice(0, overrideIndex + 1);

    // Keep subsections of the same type in Drupal order within each requirement, with base requirements first.
    const orderedSections =
      entry[1][0].type.parent?.__typename === "TermUndergradReqSecType"
        ? reducedSections.toSorted((a, b) => b.requirementIndex - a.requirementIndex || a.sectionIndex - b.sectionIndex)
        : reducedSections.toReversed();

    const content = orderedSections.map((section) => (section.content?.processed as string) ?? "").join("");

    sectionsByType.set(entry[0], {
      title: entry[0],
      content: content,
      weight: entry[1][0].type.weight,
      subSections: [],
    });
  }

  const subsectionTitles = new Set<string>();

  for (const [type, sectionGroup] of sectionsMap) {
    const parent = sectionGroup[0].type.parent;

    if (parent?.__typename !== "TermUndergradReqSecType") {
      continue;
    }

    let parentSection = sectionsByType.get(parent.name);

    if (!parentSection) {
      parentSection = {
        title: parent.name,
        content: "",
        weight: parent.weight,
        subSections: [],
      };
      sectionsByType.set(parent.name, parentSection);
    }

    const section = sectionsByType.get(type);

    if (section) {
      parentSection.subSections.push(section);
      subsectionTitles.add(type);
    }
  }

  const sections = Array.from(sectionsByType.values());

  for (const section of sections) {
    section.subSections.sort((a, b) => a.weight - b.weight);
  }

  return {
    sidebar: sidebar,
    paths: paths,
    sections: sections.filter((section) => !subsectionTitles.has(section.title)).sort((a, b) => a.weight - b.weight),
  };
}

export async function getUndergraduateAdmissionPrimaryNavigation() {
  return await getPrimaryNavigation(UNDERGRADUATE_ADMISSION_PRIMARY_NAVIGATION_ID);
}
