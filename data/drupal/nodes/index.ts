import type { ContentNodeClass, ContentNodeData } from "@/data/drupal/nodes/content-node";
import { BasicPageNode } from "@/data/drupal/basic-page";

/**
 * Every content node class, keyed by its GraphQL typename.
 */
export const CONTENT_NODES = {
  [BasicPageNode.typename]: BasicPageNode,
} as const;

export type ContentNodeTypename = keyof typeof CONTENT_NODES;

/**
 * Returns the content node class for a typename, or `undefined` if that type hasn't been moved to a class yet.
 */
export function getContentNode(typename: string): ContentNodeClass<ContentNodeData> | undefined {
  return (CONTENT_NODES as Record<string, ContentNodeClass<any>>)[typename];
}
