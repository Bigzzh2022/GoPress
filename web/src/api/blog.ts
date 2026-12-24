import {
  createComment,
  fetchArchives,
  fetchCategories,
  fetchComments,
  fetchCommentsConfig,
  fetchPost,
  fetchPosts,
  fetchProfile,
  fetchRelated,
  fetchSettings,
  fetchTags,
} from '../lib/api';

// 公开站点的数据访问统一走 lib/api.ts（axios + Zod + 新接口契约）。
export const blogApi = {
  posts: fetchPosts,
  post: fetchPost,
  related: fetchRelated,
  categories: fetchCategories,
  tags: fetchTags,
  archives: fetchArchives,
  profile: fetchProfile,
  settings: fetchSettings,
  comments: fetchComments,
  createComment,
  commentsConfig: fetchCommentsConfig,
};
