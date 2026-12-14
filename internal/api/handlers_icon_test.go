package api

import (
	"bytes"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"apkbuilder/internal/auth"
	"apkbuilder/internal/builder"
	"apkbuilder/internal/icon"
	"apkbuilder/internal/keystore"
)

func buildTestPNGBytes(t *testing.T, w, h int) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.SetNRGBA(x, y, color.NRGBA{R: 56, G: 189, B: 248, A: 255})
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func makeMultipartIconReq(t *testing.T, filename string, payload []byte, token string) *http.Request {
	t.Helper()
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	fw, err := mw.CreateFormFile("icon", filename)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fw.Write(payload); err != nil {
		t.Fatal(err)
	}
	if err := mw.Close(); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/build/icon", &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+token)
	return req
}

func TestHandleIconUpload_ValidAndInvalid(t *testing.T) {
	tmp := t.TempDir()
	const token = "test-admin-token-123456"

	tm, err := auth.NewTokenManager(tmp, token)
	if err != nil {
		t.Fatal(err)
	}
	rl := auth.NewRateLimiter(10, time.Minute, time.Minute)
	km, err := keystore.NewManager(tmp, "")
	if err != nil {
		t.Fatal(err)
	}
	is, err := icon.NewStore(tmp)
	if err != nil {
		t.Fatal(err)
	}
	runner, err := builder.NewRunner(tmp, "", "", 10, is)
	if err != nil {
		t.Fatal(err)
	}
	st := NewSystemTracker(60)
	router, err := SetupRouter(tm, rl, km, is, runner, st)
	if err != nil {
		t.Fatal(err)
	}

	// 1. Valid 512x512 PNG succeeds
	w := httptest.NewRecorder()
	router.ServeHTTP(w, makeMultipartIconReq(t, "logo.png", buildTestPNGBytes(t, 512, 512), token))
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid PNG, got %d: %s", w.Code, w.Body.String())
	}
	var resp struct {
		ID          string `json:"id"`
		ContentType string `json:"content_type"`
		Width       int    `json:"width"`
		Height      int    `json:"height"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if resp.ID == "" || resp.ContentType != "image/png" || resp.Width != 512 || resp.Height != 512 {
		t.Fatalf("unexpected upload response: %+v", resp)
	}

	// 2. Spoofed .png extension with plain text bytes must be rejected by byte sniffing
	wFake := httptest.NewRecorder()
	router.ServeHTTP(wFake, makeMultipartIconReq(t, "spoofed.png", []byte("<html>not a png</html>"), token))
	if wFake.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for spoofed PNG, got %d: %s", wFake.Code, wFake.Body.String())
	}

	// 3. Too-small 200x200 PNG must be rejected
	wSmall := httptest.NewRecorder()
	router.ServeHTTP(wSmall, makeMultipartIconReq(t, "tiny.png", buildTestPNGBytes(t, 200, 200), token))
	if wSmall.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for tiny PNG, got %d: %s", wSmall.Code, wSmall.Body.String())
	}

	// 4. Delete staged icon succeeds
	delReq := httptest.NewRequest(http.MethodDelete, "/api/build/icon/"+resp.ID, nil)
	delReq.Header.Set("Authorization", "Bearer "+token)
	wDel := httptest.NewRecorder()
	router.ServeHTTP(wDel, delReq)
	if wDel.Code != http.StatusOK {
		t.Fatalf("expected 200 for delete, got %d: %s", wDel.Code, wDel.Body.String())
	}
}
