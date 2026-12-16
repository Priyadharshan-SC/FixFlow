import { ACTIVITY_ACTIONS } from '../constants/activity.constants.js';
import {
  ISSUE_PRIORITY_RANK,
  buildPaginationMeta,
  validateStatusTransition,
} from '../constants/issue.constants.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Comment } from '../models/Comment.js';
import { Issue, formatPublicIssue } from '../models/Issue.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { generateIssueId } from '../utils/issueId.js';
import { escapeRegex } from '../utils/regex.js';
import {
  bindSession,
  createTransactionRunner,
  extractEntityId,
  toObjectIdIfValid,
} from '../utils/transaction.js';
import { createActivityService } from './activity.service.js';

const MAX_ISSUE_ID_RETRIES = 5;
const POPULATE_FIELDS = [
  { path: 'reporter', select: 'name role' },
  { path: 'assignee', select: 'name role' },
];

function isDuplicateIssueIdError(err) {
  const code = err?.code ?? err?.cause?.code ?? err?.errorResponse?.code;
  if (code !== 11000) {
    return false;
  }
  const keyPattern = err?.keyPattern ?? err?.cause?.keyPattern ?? {};
  if ('issueId' in keyPattern) {
    return true;
  }
  return String(err?.message ?? '').includes('issueId');
}

async function populateIssueDocument(IssueModel, doc) {
  if (!doc) {
    return null;
  }
  if (typeof doc.populate === 'function') {
    await doc.populate(POPULATE_FIELDS);
    return doc;
  }
  if (typeof IssueModel.populate === 'function') {
    return IssueModel.populate(doc, POPULATE_FIELDS);
  }
  return doc;
}

async function findIssuePopulatedInSession(IssueModel, id, session) {
  let query = bindSession(IssueModel.findById(id), session);
  if (query && typeof query.populate === 'function') {
    query = query.populate('reporter', 'name role').populate('assignee', 'name role');
  }
  return query;
}

function buildIssueFilter({ query, actor }) {
  const conditions = [];

  if (query.status) {
    conditions.push({ status: query.status });
  }
  if (query.priority) {
    conditions.push({ priority: query.priority });
  }
  if (query.assignee === 'unassigned') {
    conditions.push({ assignee: null });
  } else if (query.assignee) {
    conditions.push({ assignee: toObjectIdIfValid(query.assignee) });
  } else if (query.assignedToMe === true) {
    conditions.push({ assignee: toObjectIdIfValid(actor.id) });
  }

  if (query.reporter) {
    conditions.push({ reporter: toObjectIdIfValid(query.reporter) });
  } else if (query.reportedByMe === true) {
    conditions.push({ reporter: toObjectIdIfValid(actor.id) });
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const issueIdRegex = /^ff-/i.test(query.search)
      ? new RegExp(`^${escaped}`, 'i')
      : new RegExp(escaped, 'i');

    conditions.push({
      $or: [
        { issueId: issueIdRegex },
        { title: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
      ],
    });
  }

  if (conditions.length === 0) {
    return {};
  }
  if (conditions.length === 1) {
    return conditions[0];
  }
  return { $and: conditions };
}

/**
 * Create the issue service with dependency injection and multi-document transactional
 * activity logging + related-record cleanup.
 */
export function createIssueService({
  IssueModel = Issue,
  UserModel = User,
  CommentModel = Comment,
  ActivityLogModel = ActivityLog,
  generateIdFn = generateIssueId,
  runTransactionFn = createTransactionRunner(),
  activityService = createActivityService({ ActivityLogModel, IssueModel, UserModel }),
  afterDeleteWriteFn,
} = {}) {
  async function createIssue({ title, description, priority, actor }) {
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    const reporterId = toObjectIdIfValid(actor.id);

    for (let attempt = 0; attempt < MAX_ISSUE_ID_RETRIES; attempt += 1) {
      const issueId = generateIdFn();
      try {
        const publicIssue = await runTransactionFn(async (session) => {
          const createdResult = await IssueModel.create(
            [
              {
                issueId,
                title: cleanTitle,
                description: cleanDescription,
                priority,
                status: 'open',
                reporter: reporterId,
                assignee: null,
                resolvedAt: null,
              },
            ],
            { session },
          );
          const created = Array.isArray(createdResult) ? createdResult[0] : createdResult;

          await activityService.recordActivity({
            issue: created._id,
            issueId: created.issueId,
            actor: reporterId,
            action: ACTIVITY_ACTIONS.ISSUE_CREATED,
            changes: [
              { field: 'status', previousValue: null, newValue: 'open' },
              { field: 'priority', previousValue: null, newValue: created.priority },
            ],
            session,
          });

          const populated = await findIssuePopulatedInSession(IssueModel, created._id, session);
          return formatPublicIssue(populated ?? (await populateIssueDocument(IssueModel, created)));
        });

        return publicIssue;
      } catch (err) {
        if (isDuplicateIssueIdError(err)) {
          continue;
        }
        throw err;
      }
    }

    throw new ApiError(500, 'Failed to generate a unique issue identifier');
  }

  async function listIssues({ query, actor }) {
    const { page, limit, sortBy, sortOrder } = query;
    const skip = (page - 1) * limit;
    const direction = sortOrder === 'asc' ? 1 : -1;
    const filter = buildIssueFilter({ query, actor });

    let items;
    let totalItems;

    if (sortBy === 'priority') {
      const pipeline = [
        { $match: filter },
        {
          $addFields: {
            priorityRank: {
              $switch: {
                branches: Object.entries(ISSUE_PRIORITY_RANK).map(([key, rank]) => ({
                  case: { $eq: ['$priority', key] },
                  then: rank,
                })),
                default: 0,
              },
            },
          },
        },
        { $sort: { priorityRank: direction, _id: direction } },
        { $skip: skip },
        { $limit: limit },
      ];

      const [rawDocs, count] = await Promise.all([
        IssueModel.aggregate(pipeline),
        IssueModel.countDocuments(filter),
      ]);

      items = await populateIssueDocument(IssueModel, rawDocs);
      totalItems = count;
    } else {
      const sortSpec = { [sortBy]: direction, _id: direction };
      [items, totalItems] = await Promise.all([
        IssueModel.find(filter)
          .sort(sortSpec)
          .skip(skip)
          .limit(limit)
          .populate('reporter', 'name role')
          .populate('assignee', 'name role'),
        IssueModel.countDocuments(filter),
      ]);
    }

    return {
      issues: items.map(formatPublicIssue),
      pagination: buildPaginationMeta(page, limit, totalItems),
    };
  }

  async function getIssueById({ id }) {
    const issue = await IssueModel.findById(id)
      .populate('reporter', 'name role')
      .populate('assignee', 'name role');

    if (!issue) {
      throw new ApiError(404, 'Issue not found');
    }

    return formatPublicIssue(issue);
  }

  async function updateIssue({ id, updates, actor }) {
    const actorObjectId = toObjectIdIfValid(actor.id);

    return runTransactionFn(async (session) => {
      const existing = await bindSession(IssueModel.findById(id), session);
      if (!existing) {
        throw new ApiError(404, 'Issue not found');
      }

      if (actor.role === 'developer') {
        if (updates.priority !== undefined) {
          throw new ApiError(403, 'Developers cannot modify issue priority after creation');
        }
        if (String(extractEntityId(existing.reporter)) !== String(actor.id)) {
          throw new ApiError(403, 'Developers can only edit their own issues');
        }
        if (existing.status !== 'open') {
          throw new ApiError(403, 'Developers can only edit open issues');
        }
      }

      const updateFields = {};
      if (updates.title !== undefined) {
        updateFields.title = updates.title.trim();
      }
      if (updates.description !== undefined) {
        updateFields.description = updates.description.trim();
      }
      if (updates.priority !== undefined) {
        updateFields.priority = updates.priority;
      }

      const condition =
        actor.role === 'admin'
          ? { _id: id }
          : { _id: id, reporter: actorObjectId, status: 'open' };

      const updated = await IssueModel.findOneAndUpdate(
        condition,
        { $set: updateFields },
        { session, returnDocument: 'after', runValidators: true },
      )
        .populate('reporter', 'name role')
        .populate('assignee', 'name role');

      if (!updated) {
        const current = await bindSession(IssueModel.findById(id), session);
        if (!current) {
          throw new ApiError(404, 'Issue not found');
        }
        throw new ApiError(409, 'Issue state changed concurrently before edit could be applied');
      }

      const detailChanges = [];
      if (updates.title !== undefined && existing.title !== updated.title) {
        detailChanges.push({
          field: 'title',
          previousValue: existing.title,
          newValue: updated.title,
        });
      }
      if (updates.description !== undefined && existing.description !== updated.description) {
        detailChanges.push({
          field: 'description',
          previousValue: existing.description,
          newValue: updated.description,
        });
      }

      if (detailChanges.length > 0) {
        await activityService.recordActivity({
          issue: updated._id,
          issueId: updated.issueId,
          actor: actorObjectId,
          action: ACTIVITY_ACTIONS.ISSUE_UPDATED,
          changes: detailChanges,
          session,
        });
      }

      if (updates.priority !== undefined && existing.priority !== updated.priority) {
        await activityService.recordActivity({
          issue: updated._id,
          issueId: updated.issueId,
          actor: actorObjectId,
          action: ACTIVITY_ACTIONS.PRIORITY_CHANGED,
          changes: [
            {
              field: 'priority',
              previousValue: existing.priority,
              newValue: updated.priority,
            },
          ],
          session,
        });
      }

      return formatPublicIssue(updated);
    });
  }

  async function assignIssue({ id, assigneeId, actor }) {
    if (actor.role !== 'admin') {
      throw new ApiError(403, 'Only administrators can assign or unassign issues');
    }

    const actorObjectId = toObjectIdIfValid(actor.id);

    return runTransactionFn(async (session) => {
      const existing = await bindSession(IssueModel.findById(id), session);
      if (!existing) {
        throw new ApiError(404, 'Issue not found');
      }

      if (existing.status === 'resolved') {
        throw new ApiError(409, 'Resolved issues cannot be reassigned until reopened');
      }

      const previousAssigneeId = extractEntityId(existing.assignee);

      if (assigneeId === null) {
        if (existing.status === 'in_progress') {
          throw new ApiError(409, 'In-progress issues cannot be left unassigned');
        }
        if (previousAssigneeId == null) {
          const populated = await findIssuePopulatedInSession(IssueModel, existing._id, session);
          return formatPublicIssue(populated ?? (await populateIssueDocument(IssueModel, existing)));
        }

        const unassigned = await IssueModel.findOneAndUpdate(
          { _id: id, status: 'open' },
          { $set: { assignee: null } },
          { session, returnDocument: 'after', runValidators: true },
        )
          .populate('reporter', 'name role')
          .populate('assignee', 'name role');

        if (!unassigned) {
          const current = await bindSession(IssueModel.findById(id), session);
          if (!current) {
            throw new ApiError(404, 'Issue not found');
          }
          throw new ApiError(409, 'Issue status changed concurrently before unassignment');
        }

        await activityService.recordActivity({
          issue: unassigned._id,
          issueId: unassigned.issueId,
          actor: actorObjectId,
          action: ACTIVITY_ACTIONS.ISSUE_UNASSIGNED,
          changes: [
            {
              field: 'assignee',
              previousValue: String(previousAssigneeId),
              newValue: null,
            },
          ],
          session,
        });

        return formatPublicIssue(unassigned);
      }

      const targetDeveloper = await bindSession(
        UserModel.findById(assigneeId).select('name role'),
        session,
      );
      if (!targetDeveloper) {
        throw new ApiError(404, 'Assignee user not found');
      }
      if (targetDeveloper.role !== 'developer') {
        throw new ApiError(400, 'Issues can only be assigned to users with the developer role');
      }

      if (previousAssigneeId && String(previousAssigneeId) === String(targetDeveloper._id)) {
        const populated = await findIssuePopulatedInSession(IssueModel, existing._id, session);
        return formatPublicIssue(populated ?? (await populateIssueDocument(IssueModel, existing)));
      }

      const assigned = await IssueModel.findOneAndUpdate(
        { _id: id, status: { $in: ['open', 'in_progress'] } },
        { $set: { assignee: targetDeveloper._id } },
        { session, returnDocument: 'after', runValidators: true },
      )
        .populate('reporter', 'name role')
        .populate('assignee', 'name role');

      if (!assigned) {
        const current = await bindSession(IssueModel.findById(id), session);
        if (!current) {
          throw new ApiError(404, 'Issue not found');
        }
        throw new ApiError(409, 'Issue status changed concurrently before assignment');
      }

      const action = previousAssigneeId
        ? ACTIVITY_ACTIONS.ISSUE_REASSIGNED
        : ACTIVITY_ACTIONS.ISSUE_ASSIGNED;

      await activityService.recordActivity({
        issue: assigned._id,
        issueId: assigned.issueId,
        actor: actorObjectId,
        action,
        changes: [
          {
            field: 'assignee',
            previousValue: previousAssigneeId ? String(previousAssigneeId) : null,
            newValue: String(targetDeveloper._id),
          },
        ],
        session,
      });

      return formatPublicIssue(assigned);
    });
  }

  async function updateIssueStatus({ id, status: nextStatus, actor }) {
    const actorObjectId = toObjectIdIfValid(actor.id);

    return runTransactionFn(async (session) => {
      const existing = await bindSession(IssueModel.findById(id), session);
      if (!existing) {
        throw new ApiError(404, 'Issue not found');
      }

      const { noOp } = validateStatusTransition({
        currentStatus: existing.status,
        nextStatus,
        actorRole: actor.role,
        actorId: actor.id,
        assigneeId: extractEntityId(existing.assignee),
      });

      if (noOp) {
        const populated = await findIssuePopulatedInSession(IssueModel, existing._id, session);
        return formatPublicIssue(populated ?? (await populateIssueDocument(IssueModel, existing)));
      }

      const condition = {
        _id: id,
        status: existing.status,
      };

      if (actor.role === 'developer') {
        condition.assignee = actorObjectId;
      } else if (nextStatus === 'in_progress') {
        condition.assignee = { $ne: null };
      }

      const updateFields = { status: nextStatus };
      if (nextStatus === 'resolved') {
        updateFields.resolvedAt = new Date();
      } else if (existing.status === 'resolved' && nextStatus === 'open') {
        updateFields.resolvedAt = null;
      }

      const updated = await IssueModel.findOneAndUpdate(
        condition,
        { $set: updateFields },
        { session, returnDocument: 'after', runValidators: true },
      )
        .populate('reporter', 'name role')
        .populate('assignee', 'name role');

      if (!updated) {
        const current = await bindSession(IssueModel.findById(id), session);
        if (!current) {
          throw new ApiError(404, 'Issue not found');
        }
        throw new ApiError(409, 'Issue state changed concurrently before status transition');
      }

      const action =
        existing.status === 'resolved' && nextStatus === 'open'
          ? ACTIVITY_ACTIONS.ISSUE_REOPENED
          : ACTIVITY_ACTIONS.STATUS_CHANGED;

      await activityService.recordActivity({
        issue: updated._id,
        issueId: updated.issueId,
        actor: actorObjectId,
        action,
        changes: [
          {
            field: 'status',
            previousValue: existing.status,
            newValue: nextStatus,
          },
        ],
        session,
      });

      return formatPublicIssue(updated);
    });
  }

  async function deleteIssue({ id, actor }) {
    if (actor.role !== 'admin') {
      throw new ApiError(403, 'Only administrators can delete issues');
    }

    const actorObjectId = toObjectIdIfValid(actor.id);

    return runTransactionFn(async (session) => {
      const deleted = await IssueModel.findOneAndDelete({ _id: id }, { session });
      if (!deleted) {
        throw new ApiError(404, 'Issue not found');
      }

      await CommentModel.deleteMany({ issue: deleted._id }, { session });

      if (typeof afterDeleteWriteFn === 'function') {
        await afterDeleteWriteFn({ deleted, session });
      }

      // Preserve historical ActivityLog entries and append a minimal deletion record
      await activityService.recordActivity({
        issue: deleted._id,
        issueId: deleted.issueId,
        actor: actorObjectId,
        action: ACTIVITY_ACTIONS.ISSUE_DELETED,
        changes: [],
        session,
      });

      return {
        id: String(deleted._id),
        issueId: deleted.issueId,
      };
    });
  }

  return {
    createIssue,
    listIssues,
    getIssueById,
    updateIssue,
    assignIssue,
    updateIssueStatus,
    deleteIssue,
  };
}
