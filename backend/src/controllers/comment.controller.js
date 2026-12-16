import { ApiResponse } from '../utils/ApiResponse.js';

/**
 * Create HTTP handlers for issue comments.
 */
export function createCommentController({ commentService }) {
  async function addComment(req, res) {
    const comment = await commentService.addComment({
      id: req.params.id,
      content: req.body.content,
      actor: req.user,
    });
    const response = new ApiResponse(201, { comment }, 'Comment added successfully');
    return res.status(201).json(response.toJSON());
  }

  async function listComments(req, res) {
    const result = await commentService.listComments({
      id: req.params.id,
      query: req.query,
    });
    const response = new ApiResponse(200, result, 'Comments retrieved successfully');
    return res.status(200).json(response.toJSON());
  }

  return {
    addComment,
    listComments,
  };
}
