package posts

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"

	"gopress/internal/model"
	"gopress/internal/platform/cache"
	"gopress/internal/platform/database"
	"gopress/internal/platform/markdown"
	"gopress/internal/platform/textutil"
)

var (
	ErrNotFound        = errors.New("post not found")
	ErrConflict        = errors.New("post slug already exists")
	ErrInvalid         = errors.New("invalid post input")
	ErrNotTrashed      = errors.New("post is not in trash")
	ErrInvalidCategory = errors.New("category does not exist")
	ErrInvalidTags     = errors.New("one or more tags do not exist")
)

// StatusTrash is a virtual list filter: it selects soft-deleted posts instead
// of a stored status value.
const StatusTrash = "trash"

type Service struct {
	db       *gorm.DB
	markdown *markdown.Renderer
	cache    *cache.Cache
}

type ListParams struct {
	Page     int
	PageSize int
	Keyword  string
	Category string
	Tag      string
	Status   string
}

type CreateInput struct {
	Title       string     `json:"title" binding:"required,max=255"`
	Slug        string     `json:"slug" binding:"omitempty,max=191"`
	Excerpt     string     `json:"excerpt"`
	ContentMD   string     `json:"content_md" binding:"required"`
	CoverImage  string     `json:"cover_image" binding:"omitempty,max=500"`
	CategoryID  *uint      `json:"category_id"`
	TagIDs      []uint     `json:"tag_ids"`
	Status      string     `json:"status" binding:"omitempty,oneof=draft published"`
	PublishedAt *time.Time `json:"published_at"`
}

type NullableUint struct {
	Set   bool
	Value *uint
}

func (n *NullableUint) UnmarshalJSON(data []byte) error {
	n.Set = true
	if string(data) == "null" {
		n.Value = nil
		return nil
	}
	var value uint
	if err := json.Unmarshal(data, &value); err != nil {
		return err
	}
	if value == 0 {
		return errors.New("category_id must be greater than zero")
	}
	n.Value = &value
	return nil
}

type UpdateInput struct {
	Title       *string      `json:"title" binding:"omitempty,max=255"`
	Slug        *string      `json:"slug" binding:"omitempty,max=191"`
	Excerpt     *string      `json:"excerpt"`
	ContentMD   *string      `json:"content_md"`
	CoverImage  *string      `json:"cover_image" binding:"omitempty,max=500"`
	CategoryID  NullableUint `json:"category_id"`
	TagIDs      []uint       `json:"tag_ids"`
	Status      *string      `json:"status" binding:"omitempty,oneof=draft published"`
	PublishedAt *time.Time   `json:"published_at"`
}

func NewService(db *gorm.DB, renderer *markdown.Renderer, publicCache *cache.Cache) *Service {
	return &Service{db: db, markdown: renderer, cache: publicCache}
}

func (s *Service) List(ctx context.Context, params ListParams, publicOnly bool) ([]model.Post, int64, error) {
	query := s.db.WithContext(ctx).Model(&model.Post{})
	if publicOnly {
		query = published(query, time.Now())
	} else {
		switch params.Status {
		case StatusTrash:
			query = query.Unscoped().Where("posts.deleted_at IS NOT NULL")
		case model.StatusDraft, model.StatusPublished:
			query = query.Where("posts.status = ?", params.Status)
		}
	}
	query = applyFilters(query, params)

	var total int64
	if err := query.Distinct("posts.id").Count(&total).Error; err != nil {
		return nil, 0, err
	}
	items := make([]model.Post, 0, params.PageSize)
	result := query.Select("posts.*").Scopes(withPreloads)
	switch {
	case publicOnly:
		result = result.Order("posts.published_at DESC").Order("posts.id DESC")
	case params.Status == StatusTrash:
		result = result.Order("posts.deleted_at DESC").Order("posts.id DESC")
	default:
		result = result.Order("posts.updated_at DESC").Order("posts.id DESC")
	}
	offset := (params.Page - 1) * params.PageSize
	if err := result.Offset(offset).Limit(params.PageSize).Find(&items).Error; err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (s *Service) Archive(ctx context.Context) ([]model.ArchiveYear, error) {
	var posts []model.Post
	err := published(s.db.WithContext(ctx).Model(&model.Post{}), time.Now()).
		Select("id", "slug", "title", "published_at", "category_id").
		Preload("Category").
		Preload("Tags", func(db *gorm.DB) *gorm.DB {
			return db.Order("tags.name ASC")
		}).
		Order("posts.published_at DESC").
		Order("posts.id DESC").
		Find(&posts).Error
	if err != nil {
		return nil, err
	}
	years := make([]model.ArchiveYear, 0)
	index := make(map[int]int)
	for _, post := range posts {
		if post.PublishedAt == nil {
			continue
		}
		year := post.PublishedAt.Year()
		position, ok := index[year]
		if !ok {
			years = append(years, model.ArchiveYear{
				Year: year, Posts: make([]model.ArchivePost, 0),
			})
			position = len(years) - 1
			index[year] = position
		}
		years[position].Posts = append(years[position].Posts, model.ToArchivePost(post))
		years[position].Count = len(years[position].Posts)
	}
	return years, nil
}

func applyFilters(query *gorm.DB, params ListParams) *gorm.DB {
	if keyword := strings.TrimSpace(params.Keyword); keyword != "" {
		keyword = "%" + escapeLike(keyword) + "%"
		query = query.Where(
			"(posts.title LIKE ? OR posts.excerpt LIKE ? OR posts.content_md LIKE ?)",
			keyword, keyword, keyword,
		)
	}
	if category := strings.TrimSpace(params.Category); category != "" {
		query = query.Joins("JOIN categories ON categories.id = posts.category_id").
			Where("categories.slug = ?", category)
	}
	if tag := strings.TrimSpace(params.Tag); tag != "" {
		query = query.Joins("JOIN post_tags ON post_tags.post_id = posts.id").
			Joins("JOIN tags ON tags.id = post_tags.tag_id").
			Where("tags.slug = ?", tag)
	}
	return query
}

func escapeLike(value string) string {
	replacer := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return replacer.Replace(value)
}

func published(query *gorm.DB, now time.Time) *gorm.DB {
	return query.Where(
		"posts.status = ? AND posts.published_at IS NOT NULL AND posts.published_at <= ?",
		model.StatusPublished, now,
	)
}

func withPreloads(query *gorm.DB) *gorm.DB {
	return query.Preload("Author").Preload("Category").Preload("Tags", func(db *gorm.DB) *gorm.DB {
		return db.Order("tags.name ASC")
	})
}

func (s *Service) PublicDetail(ctx context.Context, slug string) (model.Post, error) {
	var post model.Post
	err := published(s.db.WithContext(ctx).Model(&model.Post{}), time.Now()).
		Where("posts.slug = ?", slug).Scopes(withPreloads).First(&post).Error
	return post, normalizeNotFound(err)
}

// Neighbors returns the newer (prev) and older (next) published posts without
// relying on the first page of the list endpoint.
func (s *Service) Neighbors(ctx context.Context, post model.Post) (*model.Post, *model.Post, error) {
	if post.PublishedAt == nil {
		return nil, nil, nil
	}
	now := time.Now()
	find := func(direction string, order string) (*model.Post, error) {
		var neighbor model.Post
		query := published(s.db.WithContext(ctx).Model(&model.Post{}), now).
			Select("id", "slug", "title", "published_at").
			Where("(posts.published_at, posts.id) "+direction+" (?, ?)", *post.PublishedAt, post.ID).
			Order("posts.published_at " + order).
			Order("posts.id " + order).
			Limit(1)
		if err := query.First(&neighbor).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, nil
			}
			return nil, err
		}
		return &neighbor, nil
	}

	prev, err := find(">", "ASC")
	if err != nil {
		return nil, nil, err
	}
	next, err := find("<", "DESC")
	if err != nil {
		return nil, nil, err
	}
	return prev, next, nil
}

func (s *Service) AdminDetail(ctx context.Context, id uint) (model.Post, error) {
	return s.load(ctx, id)
}

func (s *Service) Related(ctx context.Context, slug string) ([]model.Post, error) {
	post, err := s.PublicDetail(ctx, slug)
	if err != nil {
		return nil, err
	}
	tagIDs := make([]uint, 0, len(post.Tags))
	for _, tag := range post.Tags {
		tagIDs = append(tagIDs, tag.ID)
	}
	items := make([]model.Post, 0)
	if post.CategoryID == nil && len(tagIDs) == 0 {
		return items, nil
	}

	conditions := make([]string, 0, 2)
	arguments := make([]any, 0, 2)
	if post.CategoryID != nil {
		conditions = append(conditions, "posts.category_id = ?")
		arguments = append(arguments, *post.CategoryID)
	}
	if len(tagIDs) > 0 {
		subquery := s.db.Table("post_tags").Select("post_id").Where("tag_id IN ?", tagIDs)
		conditions = append(conditions, "posts.id IN (?)")
		arguments = append(arguments, subquery)
	}
	query := published(s.db.WithContext(ctx).Model(&model.Post{}), time.Now()).
		Where("posts.id <> ?", post.ID).Where(strings.Join(conditions, " OR "), arguments...)
	if err := query.Scopes(withPreloads).Order("posts.published_at DESC").Limit(4).Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (s *Service) Create(ctx context.Context, authorID uint, input CreateInput) (model.Post, error) {
	title := strings.TrimSpace(input.Title)
	if title == "" || strings.TrimSpace(input.ContentMD) == "" {
		return model.Post{}, ErrInvalid
	}
	slug, err := s.makeSlug(ctx, title, input.Slug, 0)
	if err != nil {
		return model.Post{}, err
	}
	if err := s.validateReferences(ctx, input.CategoryID, input.TagIDs); err != nil {
		return model.Post{}, err
	}
	contentHTML, err := s.markdown.Render(input.ContentMD)
	if err != nil {
		return model.Post{}, err
	}
	status := input.Status
	if status == "" {
		status = model.StatusDraft
	}
	publishedAt := input.PublishedAt
	if status == model.StatusPublished && publishedAt == nil {
		now := time.Now()
		publishedAt = &now
	}
	excerpt := strings.TrimSpace(input.Excerpt)
	if excerpt == "" {
		excerpt = s.markdown.Excerpt(input.ContentMD, 200)
	}
	post := model.Post{
		Title: title, Slug: slug, Excerpt: excerpt, ContentMD: input.ContentMD,
		ContentHTML: contentHTML, CoverImage: strings.TrimSpace(input.CoverImage),
		Status: status, PublishedAt: publishedAt, AuthorID: authorID, CategoryID: input.CategoryID,
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&post).Error; err != nil {
			return err
		}
		if input.TagIDs != nil {
			var tags []model.Tag
			if len(input.TagIDs) > 0 {
				if err := tx.Where("id IN ?", input.TagIDs).Find(&tags).Error; err != nil {
					return err
				}
			}
			if err := tx.Model(&post).Association("Tags").Replace(tags); err != nil {
				return err
			}
		}
		return nil
	})
	if database.IsDuplicate(err) {
		return model.Post{}, ErrConflict
	}
	if err != nil {
		return model.Post{}, err
	}
	s.invalidate(ctx)
	return s.load(ctx, post.ID)
}

func (s *Service) Update(ctx context.Context, id uint, input UpdateInput) (model.Post, error) {
	post, err := s.load(ctx, id)
	if err != nil {
		return model.Post{}, err
	}
	if input.Title != nil {
		post.Title = strings.TrimSpace(*input.Title)
		if post.Title == "" {
			return model.Post{}, ErrInvalid
		}
	}
	if input.Slug != nil {
		post.Slug, err = s.makeSlug(ctx, post.Title, *input.Slug, post.ID)
		if err != nil {
			return model.Post{}, err
		}
	}
	if input.CategoryID.Set {
		if input.CategoryID.Value != nil {
			if err := s.validateReferences(ctx, input.CategoryID.Value, nil); err != nil {
				return model.Post{}, err
			}
		}
		post.CategoryID = input.CategoryID.Value
	}
	if input.TagIDs != nil {
		if err := s.validateReferences(ctx, nil, input.TagIDs); err != nil {
			return model.Post{}, err
		}
	}
	if input.ContentMD != nil {
		if strings.TrimSpace(*input.ContentMD) == "" {
			return model.Post{}, ErrInvalid
		}
		post.ContentMD = *input.ContentMD
		post.ContentHTML, err = s.markdown.Render(post.ContentMD)
		if err != nil {
			return model.Post{}, err
		}
	}
	if input.Excerpt != nil {
		post.Excerpt = strings.TrimSpace(*input.Excerpt)
		if post.Excerpt == "" {
			post.Excerpt = s.markdown.Excerpt(post.ContentMD, 200)
		}
	}
	if input.CoverImage != nil {
		post.CoverImage = strings.TrimSpace(*input.CoverImage)
	}
	if input.Status != nil {
		post.Status = *input.Status
	}
	if input.PublishedAt != nil {
		post.PublishedAt = input.PublishedAt
	}
	if post.Status == model.StatusPublished && post.PublishedAt == nil {
		now := time.Now()
		post.PublishedAt = &now
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&model.Post{}).Where("id = ?", post.ID).Updates(map[string]any{
			"title": post.Title, "slug": post.Slug, "excerpt": post.Excerpt,
			"content_md": post.ContentMD, "content_html": post.ContentHTML,
			"cover_image": post.CoverImage, "status": post.Status,
			"published_at": post.PublishedAt, "category_id": post.CategoryID,
		}).Error; err != nil {
			return err
		}
		if input.TagIDs != nil {
			var tags []model.Tag
			if len(input.TagIDs) > 0 {
				if err := tx.Where("id IN ?", input.TagIDs).Find(&tags).Error; err != nil {
					return err
				}
			}
			if err := tx.Model(&post).Association("Tags").Replace(tags); err != nil {
				return err
			}
		}
		return nil
	})
	if database.IsDuplicate(err) {
		return model.Post{}, ErrConflict
	}
	if err != nil {
		return model.Post{}, err
	}
	s.invalidate(ctx)
	return s.load(ctx, post.ID)
}

func (s *Service) SetStatus(ctx context.Context, id uint, status string) (model.Post, error) {
	if status != model.StatusDraft && status != model.StatusPublished {
		return model.Post{}, ErrInvalid
	}
	post, err := s.load(ctx, id)
	if err != nil {
		return model.Post{}, err
	}
	post.Status = status
	if status == model.StatusPublished && post.PublishedAt == nil {
		now := time.Now()
		post.PublishedAt = &now
	}
	if err := s.db.WithContext(ctx).Model(&model.Post{}).Where("id = ?", id).
		Updates(map[string]any{"status": post.Status, "published_at": post.PublishedAt}).Error; err != nil {
		return model.Post{}, err
	}
	s.invalidate(ctx)
	return s.load(ctx, id)
}

func (s *Service) Delete(ctx context.Context, id uint) error {
	result := s.db.WithContext(ctx).Delete(&model.Post{}, id)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrNotFound
	}
	s.invalidate(ctx)
	return nil
}

func (s *Service) Restore(ctx context.Context, id uint) (model.Post, error) {
	result := s.db.WithContext(ctx).Unscoped().Model(&model.Post{}).
		Where("id = ? AND deleted_at IS NOT NULL", id).Update("deleted_at", nil)
	if result.Error != nil {
		return model.Post{}, result.Error
	}
	if result.RowsAffected == 0 {
		return model.Post{}, ErrNotFound
	}
	s.invalidate(ctx)
	return s.load(ctx, id)
}

// Purge permanently removes a post that is already in the recycle bin. The
// deleted_at guard prevents an accidental hard delete of live content.
func (s *Service) Purge(ctx context.Context, id uint) error {
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var post model.Post
		if err := tx.Unscoped().First(&post, id).Error; err != nil {
			return normalizeNotFound(err)
		}
		if !post.DeletedAt.Valid {
			return ErrNotTrashed
		}
		if err := tx.Where("post_id = ?", id).Delete(&model.PostTag{}).Error; err != nil {
			return err
		}
		return tx.Unscoped().Where("id = ?", id).Delete(&model.Post{}).Error
	})
	if err == nil {
		s.invalidate(ctx)
	}
	return err
}

type BatchInput struct {
	Action string `json:"action" binding:"required,oneof=publish draft delete restore purge"`
	IDs    []uint `json:"ids" binding:"required,min=1,max=100,dive,gt=0"`
}

// Batch applies one action to up to 100 selected posts. Publish only fills in
// published_at when it is missing, so editing a scheduled post through the
// batch bar does not silently publish it early.
func (s *Service) Batch(ctx context.Context, input BatchInput) (int64, error) {
	ids := uniqueIDs(input.IDs)
	if len(ids) == 0 {
		return 0, ErrInvalid
	}
	var affected int64
	switch input.Action {
	case "publish":
		result := s.db.WithContext(ctx).Model(&model.Post{}).Where("id IN ?", ids).Updates(map[string]any{
			"status":       model.StatusPublished,
			"published_at": gorm.Expr("COALESCE(published_at, ?)", time.Now()),
		})
		if result.Error != nil {
			return 0, result.Error
		}
		affected = result.RowsAffected
	case "draft":
		result := s.db.WithContext(ctx).Model(&model.Post{}).Where("id IN ?", ids).
			Update("status", model.StatusDraft)
		if result.Error != nil {
			return 0, result.Error
		}
		affected = result.RowsAffected
	case "delete":
		result := s.db.WithContext(ctx).Where("id IN ?", ids).Delete(&model.Post{})
		if result.Error != nil {
			return 0, result.Error
		}
		affected = result.RowsAffected
	case "restore":
		result := s.db.WithContext(ctx).Unscoped().Model(&model.Post{}).
			Where("id IN ? AND deleted_at IS NOT NULL", ids).Update("deleted_at", nil)
		if result.Error != nil {
			return 0, result.Error
		}
		affected = result.RowsAffected
	case "purge":
		err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
			if err := tx.Where("post_id IN (?)", tx.Unscoped().Model(&model.Post{}).
				Select("id").Where("id IN ? AND deleted_at IS NOT NULL", ids)).
				Delete(&model.PostTag{}).Error; err != nil {
				return err
			}
			result := tx.Unscoped().Where("id IN ? AND deleted_at IS NOT NULL", ids).Delete(&model.Post{})
			if result.Error != nil {
				return result.Error
			}
			affected = result.RowsAffected
			return nil
		})
		if err != nil {
			return 0, err
		}
	default:
		return 0, ErrInvalid
	}
	if affected > 0 {
		s.invalidate(ctx)
	}
	return affected, nil
}

func (s *Service) makeSlug(ctx context.Context, title, value string, excludeID uint) (string, error) {
	if strings.TrimSpace(value) == "" {
		value = title
	}
	slug := textutil.Slugify(value)
	if slug == "" {
		return "", fmt.Errorf("%w: slug cannot be empty", ErrInvalid)
	}
	// Include soft-deleted rows: uq_posts_slug still covers recycled posts, so
	// checking the default scope would pass preflight and then fail on insert.
	query := s.db.WithContext(ctx).Unscoped().Model(&model.Post{}).Where("slug = ?", slug)
	if excludeID > 0 {
		query = query.Where("id <> ?", excludeID)
	}
	var count int64
	if err := query.Count(&count).Error; err != nil {
		return "", err
	}
	if count > 0 {
		return "", ErrConflict
	}
	return slug, nil
}

func (s *Service) validateReferences(ctx context.Context, categoryID *uint, tagIDs []uint) error {
	if categoryID != nil {
		if *categoryID == 0 {
			return ErrInvalidCategory
		}
		var count int64
		if err := s.db.WithContext(ctx).Model(&model.Category{}).Where("id = ?", *categoryID).Count(&count).Error; err != nil {
			return err
		}
		if count == 0 {
			return ErrInvalidCategory
		}
	}
	if len(tagIDs) > 0 {
		var count int64
		if err := s.db.WithContext(ctx).Model(&model.Tag{}).Where("id IN ?", tagIDs).Distinct("id").Count(&count).Error; err != nil {
			return err
		}
		if count != int64(len(uniqueIDs(tagIDs))) {
			return ErrInvalidTags
		}
	}
	return nil
}

func uniqueIDs(values []uint) []uint {
	seen := make(map[uint]struct{}, len(values))
	result := make([]uint, 0, len(values))
	for _, value := range values {
		if value == 0 {
			continue
		}
		if _, ok := seen[value]; !ok {
			seen[value] = struct{}{}
			result = append(result, value)
		}
	}
	return result
}

func (s *Service) load(ctx context.Context, id uint) (model.Post, error) {
	var post model.Post
	err := s.db.WithContext(ctx).Scopes(withPreloads).First(&post, id).Error
	return post, normalizeNotFound(err)
}

func normalizeNotFound(err error) error {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrNotFound
	}
	return err
}

func (s *Service) invalidate(ctx context.Context) {
	_ = s.cache.BumpVersion(ctx)
}
