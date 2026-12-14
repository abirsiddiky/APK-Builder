package icon

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"path/filepath"
	"strings"
	"testing"
)

func makeTestPNG(t *testing.T, w, h int, c color.NRGBA) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.SetNRGBA(x, y, c)
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("failed to encode test png: %v", err)
	}
	return buf.Bytes()
}

func makeTestJPEG(t *testing.T, w, h int, c color.RGBA) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.SetRGBA(x, y, c)
		}
	}
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: 90}); err != nil {
		t.Fatalf("failed to encode test jpeg: %v", err)
	}
	return buf.Bytes()
}

func TestValidateAndDecode_ValidPNGAndJPEG(t *testing.T) {
	pngBytes := makeTestPNG(t, 512, 512, color.NRGBA{R: 56, G: 189, B: 248, A: 255})
	decoded, err := ValidateAndDecode(pngBytes)
	if err != nil {
		t.Fatalf("expected valid 512x512 PNG, got error: %v", err)
	}
	if decoded.ContentType != "image/png" || decoded.Width != 512 || decoded.Height != 512 {
		t.Fatalf("unexpected decoded metadata: %+v", decoded)
	}

	jpgBytes := makeTestJPEG(t, 1024, 768, color.RGBA{R: 20, G: 180, B: 100, A: 255})
	decodedJpg, err := ValidateAndDecode(jpgBytes)
	if err != nil {
		t.Fatalf("expected valid 1024x768 JPEG, got error: %v", err)
	}
	if decodedJpg.ContentType != "image/jpeg" || decodedJpg.Width != 1024 || decodedJpg.Height != 768 {
		t.Fatalf("unexpected decoded JPEG metadata: %+v", decodedJpg)
	}
}

func TestValidateAndDecode_RejectsInvalidAndLimits(t *testing.T) {
	// 1. Plain text disguised as image
	if _, err := ValidateAndDecode([]byte("not an image at all, just plain text bytes")); err == nil {
		t.Fatal("expected error for plain text bytes")
	}

	// 2. Too small (< 512x512)
	smallPNG := makeTestPNG(t, 256, 256, color.NRGBA{R: 255, G: 0, B: 0, A: 255})
	if _, err := ValidateAndDecode(smallPNG); err == nil || !strings.Contains(err.Error(), "too small") {
		t.Fatalf("expected too-small error, got: %v", err)
	}

	// 3. Exceeds max 5 MB
	oversized := make([]byte, MaxIconBytes+10)
	copy(oversized, []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'})
	if _, err := ValidateAndDecode(oversized); err == nil || !strings.Contains(err.Error(), "5 MB") {
		t.Fatalf("expected 5 MB limit error, got: %v", err)
	}

	// 4. Exceeds max pixel dimensions (decompression bomb protection)
	hugePNG := makeTestPNG(t, 4200, 512, color.NRGBA{R: 10, G: 20, B: 30, A: 255})
	if _, err := ValidateAndDecode(hugePNG); err == nil || !strings.Contains(err.Error(), "exceed maximum") {
		t.Fatalf("expected max dimension error, got: %v", err)
	}
}

func TestGenerateAllAssets_ExactSizesAndSafeZone(t *testing.T) {
	// 1024x1024 opaque blue image with transparent 20px border to verify transparency preservation
	src := image.NewNRGBA(image.Rect(0, 0, 1024, 1024))
	for y := 20; y < 1004; y++ {
		for x := 20; x < 1004; x++ {
			src.SetNRGBA(x, y, color.NRGBA{R: 30, G: 144, B: 255, A: 255})
		}
	}

	assets, bgHex, err := GenerateAllAssets(src, GenerateOptions{
		CropMode:  CropModeCenter,
		BgColor:   "#1a2b3c",
		IconName:  "ic_launcher",
		RoundName: "ic_launcher_round",
	})
	if err != nil {
		t.Fatalf("GenerateAllAssets failed: %v", err)
	}
	if bgHex != "#1A2B3C" {
		t.Fatalf("expected normalized #1A2B3C, got %s", bgHex)
	}

	// 5 legacy + 5 round + 5 foreground + 2 adaptive XML = 17 assets
	if len(assets) != 17 {
		t.Fatalf("expected 17 generated assets, got %d", len(assets))
	}

	byRel := make(map[string]GeneratedAsset, len(assets))
	for _, a := range assets {
		byRel[filepath.ToSlash(a.RelPath)] = a
	}

	expectedLegacy := map[string]int{
		"mipmap-mdpi/ic_launcher.png":    48,
		"mipmap-hdpi/ic_launcher.png":    72,
		"mipmap-xhdpi/ic_launcher.png":   96,
		"mipmap-xxhdpi/ic_launcher.png":  144,
		"mipmap-xxxhdpi/ic_launcher.png": 192,
	}
	for rel, wantPx := range expectedLegacy {
		a, ok := byRel[rel]
		if !ok {
			t.Fatalf("missing expected legacy asset %s", rel)
		}
		img, err := png.Decode(bytes.NewReader(a.Data))
		if err != nil {
			t.Fatalf("failed to decode %s: %v", rel, err)
		}
		if img.Bounds().Dx() != wantPx || img.Bounds().Dy() != wantPx {
			t.Fatalf("%s: expected %dx%d, got %dx%d", rel, wantPx, wantPx, img.Bounds().Dx(), img.Bounds().Dy())
		}
	}

	expectedRound := map[string]int{
		"mipmap-mdpi/ic_launcher_round.png":    48,
		"mipmap-hdpi/ic_launcher_round.png":    72,
		"mipmap-xhdpi/ic_launcher_round.png":   96,
		"mipmap-xxhdpi/ic_launcher_round.png":  144,
		"mipmap-xxxhdpi/ic_launcher_round.png": 192,
	}
	for rel, wantPx := range expectedRound {
		a, ok := byRel[rel]
		if !ok {
			t.Fatalf("missing expected round asset %s", rel)
		}
		img, err := png.Decode(bytes.NewReader(a.Data))
		if err != nil {
			t.Fatalf("failed to decode %s: %v", rel, err)
		}
		if img.Bounds().Dx() != wantPx || img.Bounds().Dy() != wantPx {
			t.Fatalf("%s: expected %dx%d, got %dx%d", rel, wantPx, wantPx, img.Bounds().Dx(), img.Bounds().Dy())
		}
		// Corner pixel must be fully transparent due to circular mask
		_, _, _, cornerAlpha := img.At(0, 0).RGBA()
		if cornerAlpha != 0 {
			t.Fatalf("%s: expected transparent corner pixel (0), got alpha %d", rel, cornerAlpha)
		}
		// Center pixel must remain opaque
		_, _, _, centerAlpha := img.At(wantPx/2, wantPx/2).RGBA()
		if centerAlpha == 0 {
			t.Fatalf("%s: expected opaque center pixel", rel)
		}
	}

	expectedFg := map[string]int{
		"mipmap-mdpi/ic_launcher_foreground.png":    108,
		"mipmap-hdpi/ic_launcher_foreground.png":    162,
		"mipmap-xhdpi/ic_launcher_foreground.png":   216,
		"mipmap-xxhdpi/ic_launcher_foreground.png":  324,
		"mipmap-xxxhdpi/ic_launcher_foreground.png": 432,
	}
	for rel, wantPx := range expectedFg {
		a, ok := byRel[rel]
		if !ok {
			t.Fatalf("missing expected foreground asset %s", rel)
		}
		img, err := png.Decode(bytes.NewReader(a.Data))
		if err != nil {
			t.Fatalf("failed to decode %s: %v", rel, err)
		}
		if img.Bounds().Dx() != wantPx || img.Bounds().Dy() != wantPx {
			t.Fatalf("%s: expected %dx%d, got %dx%d", rel, wantPx, wantPx, img.Bounds().Dx(), img.Bounds().Dy())
		}
		// Outer padding outside 66dp safe zone must be transparent
		_, _, _, edgeAlpha := img.At(2, 2).RGBA()
		if edgeAlpha != 0 {
			t.Fatalf("%s: expected transparent padding outside safe zone, got alpha %d", rel, edgeAlpha)
		}
		// Center inside safe zone must be opaque
		_, _, _, centerAlpha := img.At(wantPx/2, wantPx/2).RGBA()
		if centerAlpha == 0 {
			t.Fatalf("%s: expected opaque center inside safe zone", rel)
		}
	}

	xmlAsset, ok := byRel["mipmap-anydpi-v26/ic_launcher.xml"]
	if !ok {
		t.Fatal("missing mipmap-anydpi-v26/ic_launcher.xml")
	}
	xmlStr := string(xmlAsset.Data)
	if !strings.Contains(xmlStr, `@color/ic_launcher_background`) || !strings.Contains(xmlStr, `@mipmap/ic_launcher_foreground`) {
		t.Fatalf("unexpected adaptive XML content:\n%s", xmlStr)
	}
}

func TestPrepareSquareBase_NonSquareCropVsFit(t *testing.T) {
	// 1000x500 wide red rectangle
	src := image.NewNRGBA(image.Rect(0, 0, 1000, 500))
	for y := 0; y < 500; y++ {
		for x := 0; x < 1000; x++ {
			src.SetNRGBA(x, y, color.NRGBA{R: 255, G: 0, B: 0, A: 255})
		}
	}

	cropped := PrepareSquareBase(src, CropModeCenter, color.NRGBA{R: 0, G: 255, B: 0, A: 255})
	if cropped.Bounds().Dx() != 500 || cropped.Bounds().Dy() != 500 {
		t.Fatalf("expected 500x500 center crop, got %dx%d", cropped.Bounds().Dx(), cropped.Bounds().Dy())
	}
	if cropped.NRGBAAt(0, 0).R != 255 {
		t.Fatalf("expected cropped top-left to be red, got %+v", cropped.NRGBAAt(0, 0))
	}

	fitted := PrepareSquareBase(src, CropModeFit, color.NRGBA{R: 0, G: 255, B: 0, A: 255})
	if fitted.Bounds().Dx() != 1000 || fitted.Bounds().Dy() != 1000 {
		t.Fatalf("expected 1000x1000 fitted square, got %dx%d", fitted.Bounds().Dx(), fitted.Bounds().Dy())
	}
	// Top-left padding should be green fit background
	topLeft := fitted.NRGBAAt(10, 10)
	if topLeft.G != 255 || topLeft.R != 0 {
		t.Fatalf("expected green fit background at top-left, got %+v", topLeft)
	}
	// Center should be red source image
	center := fitted.NRGBAAt(500, 500)
	if center.R != 255 {
		t.Fatalf("expected red source at center, got %+v", center)
	}
}

func TestStore_SaveConsumeCleanup(t *testing.T) {
	tmp := t.TempDir()
	store, err := NewStore(tmp)
	if err != nil {
		t.Fatalf("NewStore failed: %v", err)
	}

	pngBytes := makeTestPNG(t, 512, 512, color.NRGBA{R: 12, G: 34, B: 56, A: 255})
	uploaded, err := store.SaveUpload(bytes.NewReader(pngBytes), "my_logo.png")
	if err != nil {
		t.Fatalf("SaveUpload failed: %v", err)
	}
	if uploaded.ID == "" || uploaded.Width != 512 || uploaded.Height != 512 {
		t.Fatalf("unexpected uploaded icon: %+v", uploaded)
	}

	buildIconDir := filepath.Join(tmp, "build-1", "icon")
	consumedPath, err := store.ConsumeTo(uploaded.ID, buildIconDir)
	if err != nil {
		t.Fatalf("ConsumeTo failed: %v", err)
	}
	if !strings.HasSuffix(consumedPath, "source.png") {
		t.Fatalf("expected source.png path, got %s", consumedPath)
	}
	// Staging entry should now be deleted
	if _, err := store.GetPath(uploaded.ID); err == nil {
		t.Fatal("expected staged icon to be removed after ConsumeTo")
	}
}
