import { cacheTag } from "next/cache";
import { handleGraphQLError, query } from "@/lib/apollo";
import { gql } from "@/lib/graphql";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import type {
  UndergraduateProgramsQuery,
  UndergraduateProgramsQueryVariables,
  UndergraduateProgramFragment,
  UndergraduateProgramTypeFragment,
} from "@/lib/graphql/types";
import { getRoute } from "@/data/drupal/route";

export type UndergraduateProgramType = UndergraduateProgramTypeFragment;
export type UndergraduateProgram = Omit<UndergraduateProgramFragment, "tags"> & {
  tags: string[];
};

function parse(degree: UndergraduateProgramFragment) {
  return {
    ...degree,
    tags: degree?.tags?.map((tag) => tag.name) ?? [],
  } as UndergraduateProgram;
}

/**
 * Every undergraduate program type. Cached and tagged with the `TermUndergraduateProgramType` list tag.
 */
export async function getUndergraduateProgramTypes() {
  "use cache";
  cacheTag("TermUndergraduateProgramType");

  const { data, error } = await query({
    query: gql(/* gql */ `
      query UndergraduateProgramTypes {
        termUndergraduateProgramTypes(first: 100) {
          nodes {
            ...UndergraduateProgramType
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

  return data.termUndergraduateProgramTypes.nodes;
}

export const UNDERGRADUATE_PROGRAM = gql(/* gql */ `
  fragment UndergraduateProgram on NodeUndergraduateProgram {
    __typename
    id
    title
    status
    acronym
    url {
      url
    }
    degree {
      id
      title
      url {
        url
      }
    }
    path
    type {
      ...UndergraduateProgramType
    }
    tags {
      ...UndergraduateProgramSearchTag
    }
  }
`);

async function getDraftUndergraduatePrograms() {
  const programsQuery = gql(/* gql */ `
    query DraftUndergraduatePrograms($pageSize: Int = 100, $page: Int = 0) {
      latestContentRevisions(filter: { type: "undergraduate_program" }, pageSize: $pageSize, page: $page) {
        pageInfo {
          total
        }
        results {
          __typename
          ...UndergraduateProgram
        }
      }
    }
  `);

  const programs: UndergraduateProgramsQuery["nodeUndergraduatePrograms"]["nodes"] = [];
  const pageSize = 100;
  let page = 0;
  let total = 1;

  while (page < total) {
    const { data, error } = await query({
      query: programsQuery,
      variables: {
        pageSize,
        page,
      },
    });

    if (error) {
      handleGraphQLError(error);
    }

    for (const program of data?.latestContentRevisions?.results ?? []) {
      if (program.__typename === "NodeUndergraduateProgram") {
        programs.push(program);
      }
    }

    total = Math.ceil((data?.latestContentRevisions?.pageInfo?.total ?? 0) / pageSize);
    page++;
  }

  return programs.map(parse);
}

async function getPublishedUndergraduatePrograms() {
  const programsQuery = gql(/* gql */ `
    query UndergraduatePrograms($after: Cursor = "") {
      nodeUndergraduatePrograms(after: $after, first: 100) {
        nodes {
          ...UndergraduateProgram
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `);

  let cursor: string | null = "";
  let hasNextPage = true;
  const programs: UndergraduateProgramsQuery["nodeUndergraduatePrograms"]["nodes"] = [];

  while (hasNextPage) {
    const variables: UndergraduateProgramsQueryVariables = { after: cursor };
    const { data, error } = await query({
      query: programsQuery,
      variables,
    });

    if (error) {
      handleGraphQLError(error);
    }

    if (data) {
      programs.push(...data.nodeUndergraduatePrograms.nodes);
      cursor = data.nodeUndergraduatePrograms.pageInfo.endCursor;
      hasNextPage = data.nodeUndergraduatePrograms.pageInfo.hasNextPage;
    } else {
      hasNextPage = false;
      console.warn("Undergraduate Programs: failed to retrieve all programs, showing partial results");
    }
  }

  return programs.filter((program) => program.status).map(parse);
}

/**
 * Every published undergraduate program (and unpublished ones in draft mode). Cached and tagged with the list tags of
 * programs and of the degrees and terms they show, so saving any of them refreshes the list.
 */
export async function getUndergraduatePrograms() {
  "use cache";
  cacheTag(
    "NodeUndergraduateProgram",
    "NodeUndergraduateDegree",
    "TermUndergraduateProgramType",
    "TermUndergraduateProgramSearchTag"
  );

  if (await showUnpublishedContent()) {
    return await getDraftUndergraduatePrograms();
  }

  return await getPublishedUndergraduatePrograms();
}

export async function getUndergraduateMajors() {
  const programs = await getUndergraduatePrograms();

  if (!programs) {
    return [];
  }

  return programs
    .filter((program) => program.type.some((type) => type.name.toLowerCase() === "major"))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function getUndergraduateProgramByPath(path: string) {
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

  if (route.entity.__typename !== "NodeUndergraduateProgram") {
    return null;
  }

  return getUndergraduateProgram(route.entity.id);
}

/**
 * An undergraduate program by node id, or `null` if it's missing or unpublished (outside draft mode). Cached and
 * tagged with the program's tag, e.g. `NodeUndergraduateProgram-12`.
 */
async function getUndergraduateProgram(id: string) {
  "use cache";
  cacheTag(`NodeUndergraduateProgram-${id}`);

  const showUnpublished = await showUnpublishedContent();

  const { data, error } = await query({
    query: gql(/* gql */ `
      query UndergraduateProgramByID($id: ID!, $revision: ID = "latest") {
        nodeUndergraduateProgram(id: $id, revision: $revision) {
          ...UndergraduateProgram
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

  const program = data?.nodeUndergraduateProgram;

  if (!program || (!program.status && !showUnpublished)) {
    return null;
  }

  return parse(program);
}
