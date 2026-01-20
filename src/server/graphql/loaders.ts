import DataLoader from 'dataloader';
import { RelationshipTypes } from '../../types/relationships';
import {
  getRelatedNodes,
  getRelatedNodesWithProperties,
  RelationshipDirection,
  RelatedNodeWithProperties,
} from '../data/relationships';
import { NodeRecord } from '../data/mappers';

interface RelationConfig {
  sourceLabel: string;
  targetLabel: string;
  relType: string;
  direction: RelationshipDirection;
}

function createRelationshipLoader(config: RelationConfig) {
  return new DataLoader<string, NodeRecord[]>(async (ids) => {
    const map = await getRelatedNodes(config, ids as string[]);
    return ids.map((id) => map.get(id) || []);
  });
}

function createRelationshipLoaderWithProperties(config: RelationConfig) {
  return new DataLoader<string, RelatedNodeWithProperties[]>(async (ids) => {
    const map = await getRelatedNodesWithProperties(config, ids as string[]);
    return ids.map((id) => map.get(id) || []);
  });
}

export function createLoaders() {
  return {
    domainPatterns: createRelationshipLoader({
      sourceLabel: 'Domain',
      targetLabel: 'GraphPattern',
      relType: RelationshipTypes.HAS_PATTERN,
      direction: 'outgoing',
    }),
    domainTasks: createRelationshipLoader({
      sourceLabel: 'Domain',
      targetLabel: 'ReasoningTask',
      relType: RelationshipTypes.REQUIRES_TASK,
      direction: 'outgoing',
    }),
    domainSubdomains: createRelationshipLoader({
      sourceLabel: 'Domain',
      targetLabel: 'Subdomain',
      relType: RelationshipTypes.PART_OF,
      direction: 'incoming',
    }),
    subdomainDomain: createRelationshipLoader({
      sourceLabel: 'Subdomain',
      targetLabel: 'Domain',
      relType: RelationshipTypes.PART_OF,
      direction: 'outgoing',
    }),
    layoutSupportsTasks: createRelationshipLoader({
      sourceLabel: 'Layout',
      targetLabel: 'ReasoningTask',
      relType: RelationshipTypes.SUPPORTS_TASK,
      direction: 'outgoing',
    }),
    layoutSupportsTasksWithMeta: createRelationshipLoaderWithProperties({
      sourceLabel: 'Layout',
      targetLabel: 'ReasoningTask',
      relType: RelationshipTypes.SUPPORTS_TASK,
      direction: 'outgoing',
    }),
    layoutObscuresTasks: createRelationshipLoader({
      sourceLabel: 'Layout',
      targetLabel: 'ReasoningTask',
      relType: RelationshipTypes.OBSCURES_TASK,
      direction: 'outgoing',
    }),
    layoutObscuresTasksWithMeta: createRelationshipLoaderWithProperties({
      sourceLabel: 'Layout',
      targetLabel: 'ReasoningTask',
      relType: RelationshipTypes.OBSCURES_TASK,
      direction: 'outgoing',
    }),
    layoutWorksWithPatterns: createRelationshipLoader({
      sourceLabel: 'Layout',
      targetLabel: 'GraphPattern',
      relType: RelationshipTypes.WORKS_WITH,
      direction: 'outgoing',
    }),
    layoutIncompatibleWithPatterns: createRelationshipLoader({
      sourceLabel: 'Layout',
      targetLabel: 'GraphPattern',
      relType: RelationshipTypes.INCOMPATIBLE_WITH,
      direction: 'outgoing',
    }),
    layoutRequiresConstraints: createRelationshipLoader({
      sourceLabel: 'Layout',
      targetLabel: 'Constraint',
      relType: RelationshipTypes.REQUIRES_CONSTRAINT,
      direction: 'outgoing',
    }),
    layoutCausesFailure: createRelationshipLoader({
      sourceLabel: 'Layout',
      targetLabel: 'FailureMode',
      relType: RelationshipTypes.CAN_CAUSE,
      direction: 'outgoing',
    }),
    patternCausesFailure: createRelationshipLoader({
      sourceLabel: 'GraphPattern',
      targetLabel: 'FailureMode',
      relType: RelationshipTypes.PATTERN_CAN_CAUSE,
      direction: 'outgoing',
    }),
    failureCausedByPatterns: createRelationshipLoader({
      sourceLabel: 'FailureMode',
      targetLabel: 'GraphPattern',
      relType: RelationshipTypes.PATTERN_CAN_CAUSE,
      direction: 'incoming',
    }),
    patternConstraints: createRelationshipLoader({
      sourceLabel: 'GraphPattern',
      targetLabel: 'Constraint',
      relType: RelationshipTypes.HAS_CONSTRAINT,
      direction: 'outgoing',
    }),
    patternDomains: createRelationshipLoader({
      sourceLabel: 'GraphPattern',
      targetLabel: 'Domain',
      relType: RelationshipTypes.HAS_PATTERN,
      direction: 'incoming',
    }),
    patternLayouts: createRelationshipLoader({
      sourceLabel: 'GraphPattern',
      targetLabel: 'Layout',
      relType: RelationshipTypes.WORKS_WITH,
      direction: 'incoming',
    }),
    taskSupportingLayouts: createRelationshipLoader({
      sourceLabel: 'ReasoningTask',
      targetLabel: 'Layout',
      relType: RelationshipTypes.SUPPORTS_TASK,
      direction: 'incoming',
    }),
    taskObscuringLayouts: createRelationshipLoader({
      sourceLabel: 'ReasoningTask',
      targetLabel: 'Layout',
      relType: RelationshipTypes.OBSCURES_TASK,
      direction: 'incoming',
    }),
    taskRequiredByDomains: createRelationshipLoader({
      sourceLabel: 'ReasoningTask',
      targetLabel: 'Domain',
      relType: RelationshipTypes.REQUIRES_TASK,
      direction: 'incoming',
    }),
    constraintPatterns: createRelationshipLoader({
      sourceLabel: 'Constraint',
      targetLabel: 'GraphPattern',
      relType: RelationshipTypes.HAS_CONSTRAINT,
      direction: 'incoming',
    }),
    constraintLayouts: createRelationshipLoader({
      sourceLabel: 'Constraint',
      targetLabel: 'Layout',
      relType: RelationshipTypes.REQUIRES_CONSTRAINT,
      direction: 'incoming',
    }),
    constraintFailureModes: createRelationshipLoader({
      sourceLabel: 'Constraint',
      targetLabel: 'FailureMode',
      relType: RelationshipTypes.VIOLATES_CONSTRAINT,
      direction: 'incoming',
    }),
    failureViolatesConstraint: createRelationshipLoader({
      sourceLabel: 'FailureMode',
      targetLabel: 'Constraint',
      relType: RelationshipTypes.VIOLATES_CONSTRAINT,
      direction: 'outgoing',
    }),
    failureCausedByLayouts: createRelationshipLoader({
      sourceLabel: 'FailureMode',
      targetLabel: 'Layout',
      relType: RelationshipTypes.CAN_CAUSE,
      direction: 'incoming',
    }),
    galleryRecommendedDomains: createRelationshipLoader({
      sourceLabel: 'GalleryItem',
      targetLabel: 'Domain',
      relType: RelationshipTypes.RECOMMENDED_FOR_DOMAIN,
      direction: 'outgoing',
    }),
    domainRecommendedGallery: createRelationshipLoader({
      sourceLabel: 'Domain',
      targetLabel: 'GalleryItem',
      relType: RelationshipTypes.RECOMMENDED_FOR_DOMAIN,
      direction: 'incoming',
    }),
  };
}
