package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"testing"
)

func uploadTestFile(t *testing.T, app *testApp, headers map[string]string, filename, mime string, data []byte) (int, map[string]any) {
	t.Helper()
	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	part, err := writer.CreatePart(textproto.MIMEHeader{
		"Content-Disposition": {fmt.Sprintf(`form-data; name="file"; filename="%s"`, filename)},
		"Content-Type":        {mime},
	})
	if err != nil {
		t.Fatalf("create form part: %v", err)
	}
	if _, err := part.Write(data); err != nil {
		t.Fatalf("write form part: %v", err)
	}
	if err := writer.Close(); err != nil {
		t.Fatalf("close multipart writer: %v", err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/v1/admin/media/upload", &buf)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	app.router.ServeHTTP(rec, req)
	payload := map[string]any{}
	_ = json.Unmarshal(rec.Body.Bytes(), &payload)
	return rec.Code, payload
}

func TestMediaUploadSearchAndReferenceProtection(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	auth := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	// 非图片/音频文件必须被拒绝（后端按魔数嗅探，不信任声明的 Content-Type）。
	status, _ := uploadTestFile(t, app, auth, "notes.txt", "image/png", []byte("plain text disguised as png"))
	if status != http.StatusBadRequest {
		t.Fatalf("non-image upload must return 400, got %d", status)
	}

	png1 := append([]byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a}, make([]byte, 64)...)
	status, p1 := uploadTestFile(t, app, auth, "cover-alpha.png", "image/png", png1)
	if status != http.StatusCreated {
		t.Fatalf("png upload failed: %d %v", status, p1)
	}
	status, p2 := uploadTestFile(t, app, auth, "bg-beta.png", "image/png", png1)
	if status != http.StatusCreated {
		t.Fatalf("second png upload failed: %d %v", status, p2)
	}
	id1 := p1["data"].(map[string]any)["id"].(string)
	url1 := p1["data"].(map[string]any)["url"].(string)
	id2 := p2["data"].(map[string]any)["id"].(string)

	// 关键字搜索过滤文件名。
	status, list := app.request(t, http.MethodGet, "/api/v1/admin/media?keyword=cover-alpha", nil, auth)
	if status != http.StatusOK {
		t.Fatalf("list media failed: %d", status)
	}
	data := list["data"].(map[string]any)
	if data["total"].(float64) != 1 {
		t.Fatalf("expected exactly 1 media match, got %v", data)
	}
	items := data["items"].([]any)
	if items[0].(map[string]any)["filename"].(string) != "cover-alpha.png" {
		t.Fatalf("unexpected media item returned: %v", items[0])
	}

	// 未被引用的文件可直接删除。
	status, _ = app.request(t, http.MethodDelete, "/api/v1/admin/media/"+id2, nil, auth)
	if status != http.StatusOK {
		t.Fatalf("unreferenced media delete failed: %d", status)
	}

	// 引用保护：文章引用图片后默认禁止删除，force=true 才允许强删。
	status, _ = app.request(t, http.MethodPost, "/api/v1/admin/posts", map[string]any{
		"title": "媒体引用测试", "content": "![封面](" + url1 + ")",
	}, auth)
	if status != http.StatusCreated {
		t.Fatalf("create referencing post failed: %d", status)
	}
	status, _ = app.request(t, http.MethodDelete, "/api/v1/admin/media/"+id1, nil, auth)
	if status != http.StatusConflict {
		t.Fatalf("referenced media delete without force should be 409, got %d", status)
	}
	status, _ = app.request(t, http.MethodDelete, "/api/v1/admin/media/"+id1+"?force=true", nil, auth)
	if status != http.StatusOK {
		t.Fatalf("force delete media failed: %d", status)
	}

	// 旧构建 SSE 遗留的 URL query token 鉴权必须失效。
	req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/media?token="+token, nil)
	rec := httptest.NewRecorder()
	app.router.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("query token must not authenticate, got %d", rec.Code)
	}
}
