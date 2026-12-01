import type { ContentNodeClass, ContentNodeData, PageNodeClass } from "@/data/drupal/nodes/content-node";
import { BasicPageNode } from "@/data/drupal/basic-page";
import { NewsNode } from "@/data/drupal/news";
import { ProfileNode } from "@/data/drupal/profile";
import { LegacyNewsNode } from "@/data/drupal/legacy-news";
import { CustomFooterNode } from "@/data/drupal/custom-footer";
import { TestimonialNode } from "@/data/drupal/testimonial";
import { UndergraduateRequirementNode } from "@/data/drupal/undergraduate-admission-requirements";

/**
 * Node classes for types with their own page, keyed by GraphQL typename.
 */
export const PAGE_NODES = {
  [BasicPageNode.typename]: BasicPageNode,
  [NewsNode.typename]: NewsNode,
  [ProfileNode.typename]: ProfileNode,
  [LegacyNewsNode.typename]: LegacyNewsNode,
} as const;

/**
 * Every node class, keyed by GraphQL typename. Includes types only shown inside other pages, like custom footers.
 */
export const CONTENT_NODES = {
  ...PAGE_NODES,
  [CustomFooterNode.typename]: CustomFooterNode,
  [TestimonialNode.typename]: TestimonialNode,
  [UndergraduateRequirementNode.typename]: UndergraduateRequirementNode,
} as const;

export type ContentNodeTypename = keyof typeof CONTENT_NODES;

/**
 * Returns the node class for a typename, or `undefined` if that type hasn't been moved to a class yet.
 */
export function getContentNode(typename: string): ContentNodeClass<ContentNodeData> | undefined {
  return (CONTENT_NODES as Record<string, ContentNodeClass<any>>)[typename];
}

/**
 * Returns the node class for a typename with its own page, or `undefined` if there is none.
 */
export function getPageNode(typename: string): PageNodeClass<ContentNodeData> | undefined {
  return (PAGE_NODES as Record<string, PageNodeClass<any>>)[typename];
}
