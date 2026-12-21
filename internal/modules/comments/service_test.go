package comments

import (
	"encoding/json"
	"strings"
	"testing"

	"gopress/internal/model"
)

// The public frontend expects snake_case keys from the comment list endpoint.
// Without explicit JSON tags Go emits Items/Total/..., which crashes the post
// detail page when it reads data.items.length.
func TestListResultJSONShape(t *testing.T) {
	payload, err := json.Marshal(ListResult{
		Items:        []model.CommentDTO{},
		Total:        0,
		CommentCount: 0,
		Page:         1,
		PageSize:     20,
		TotalPages:   0,
	})
	if err != nil {
		t.Fatalf("marshal list result: %v", err)
	}
	body := string(payload)
	for _, key := range []string{"items", "total", "comment_count", "page", "page_size", "total_pages"} {
		if !strings.Contains(body, `"`+key+`"`) {
			t.Errorf("missing JSON key %q in %s", key, body)
		}
	}
	if strings.Contains(body, `"Items"`) {
		t.Errorf("unexpected Go field name in JSON: %s", body)
	}
}
