/** The website URL of a help topic, grouped as in the Help dialog. */
import { helpTopics } from './content';
import type { HelpGroupId, HelpTopicId } from './types';

export function helpGroupOf(topicId: HelpTopicId): HelpGroupId {
  return helpTopics.find((topic) => topic.id === topicId)?.group ?? 'start';
}

export function helpPath(topicId: HelpTopicId): string {
  return `/help/${helpGroupOf(topicId)}/${topicId}`;
}
