import { cacheLife, cacheTag } from "next/cache";
import { gql } from "@/lib/graphql";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { getClient, handleGraphQLError } from "@/lib/apollo";

export const IMAGE_FRAGMENT = gql(/* gql */ `
  fragment Image on MediaImage {
    __typename
    image {
      height
      alt
      width
      url
    }
  }
`);

export const VIDEO_FRAGMENT = gql(/* gql */ `
  fragment Video on MediaVideo {
    __typename
    video {
      name
      url
      mime
    }
  }
`);

export const AUDIO_FRAGMENT = gql(/* gql */ `
  fragment Audio on MediaAudio {
    __typename
    name
    audio {
      name
      url
      mime
    }
  }
`);

export const REMOTE_VIDEO_FRAGMENT = gql(/* gql */ `
  fragment RemoteVideo on MediaRemoteVideo {
    __typename
    height
    width
    url
    name
    cc {
      url
      name
    }
    transcript {
      name
      url
    }
  }
`);

/**
 * The file URL for a media entity by id, or `null` if there's none. Cached and tagged with the media's tag (e.g.
 * `MediaImage-12`), so revalidating the media refreshes it. Misses are kept briefly, so new media shows up soon.
 */
export async function getMediaPathById(id: string) {
  "use cache";

  const showUnpublished = await showUnpublishedContent();
  const { data, error } = await getClient().query({
    query: gql(/* gql */ `
      query MediaPath($id: ID!, $revision: ID = "current") {
        mediaFile(id: $id, revision: $revision) {
          file {
            url
          }
        }
        mediaImage(id: $id, revision: $revision) {
          image {
            url
          }
        }
        mediaRemoteVideo(id: $id, revision: $revision) {
          url
        }
      }
    `),
    variables: {
      id: id,
      revision: showUnpublished ? "latest" : "current",
    },
  });

  // Throw rather than return null: a null result 404s the media URL, and that miss would be cached whenever Drupal is unavailable.
  if (error) {
    handleGraphQLError(error);
  }

  if (data?.mediaFile) {
    cacheTag(`MediaFile-${id}`);
    return data.mediaFile.file.url;
  }

  if (data?.mediaImage) {
    cacheTag(`MediaImage-${id}`);
    return data.mediaImage.image.url;
  }

  if (data?.mediaRemoteVideo) {
    cacheTag(`MediaRemoteVideo-${id}`);
    return data.mediaRemoteVideo.url;
  }

  cacheTag(`MediaFile-${id}`, `MediaImage-${id}`, `MediaRemoteVideo-${id}`);
  cacheLife("minutes");
  return null;
}
